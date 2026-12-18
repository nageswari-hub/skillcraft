import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/sessions/:id/qa';
const changes = z.object({
  questionId: z.number().int().positive().safe(),
  pinned: z.boolean().optional(),
  answered: z.boolean().optional(),
}).strict().refine(value => value.pinned !== undefined || value.answered !== undefined);

// The student migration can be deployed independently. Only interpolate allowlisted names.
function commentSource() {
  const columns = new Set(db.prepare('PRAGMA table_info(student_module_comments)').all().map(c => c.name));
  const text = ['comment_text', 'content', 'body', 'comment', 'message', 'text'].find(key => columns.has(key));
  if (!text || !['id', 'module_id', 'student_id', 'created_at'].every(key => columns.has(key))) return null;
  const filters = [
    columns.has('cohort_id') && 'q.cohort_id = s.cohort_id',
    columns.has('session_id') && 'q.session_id = s.id',
    columns.has('parent_id') && 'q.parent_id IS NULL',
    columns.has('is_question') && 'q.is_question = 1',
    columns.has('is_deleted') && 'q.is_deleted = 0',
    columns.has('deleted_at') && 'q.deleted_at IS NULL',
  ].filter(Boolean);
  return `
    SELECT q.id, q.${text} AS question, q.created_at AS createdAt, u.name AS studentName
    FROM live_sessions s
    JOIN cohorts ch ON ch.id = s.cohort_id
    JOIN modules m ON m.id = s.module_id AND m.course_id = ch.course_id
    JOIN student_module_comments q ON q.module_id = m.id
    JOIN users u ON u.id = q.student_id AND u.role = 'student'
    JOIN enrollments e ON e.student_id = u.id AND e.cohort_id = s.cohort_id
    WHERE s.id = ? ${filters.map(filter => 'AND ' + filter).join(' ')}
  `;
}

router.use(path, (req: AuthRequest, res, next) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  const session = db.prepare(`
    SELECT s.module_id FROM live_sessions s
    JOIN cohorts ch ON ch.id = s.cohort_id JOIN courses c ON c.id = ch.course_id
    WHERE s.id = ? AND c.instructor_id = ?
  `).get(id, req.user!.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  if (!session.module_id) {
    if (req.method === 'GET') res.json({ questions: [], pendingCount: 0, linked: false });
    else res.status(404).json({ error: 'No module linked to this session.' });
    return;
  }
  const source = commentSource();
  if (!source) {
    res.status(503).json({ error: 'Student module comments are unavailable. Try again after the student comments integration is installed.' });
    return;
  }
  res.locals.source = source;
  next();
});

router.get(path, (req, res) => {
  const id = Number(req.params.id);
  const questions = db.prepare(`
    SELECT q.*, COALESCE(a.pinned, 0) AS pinned, COALESCE(a.answered, 0) AS answered
    FROM (${res.locals.source}) q
    LEFT JOIN instructor_qa_status a ON a.session_id = ? AND a.question_id = q.id
    ORDER BY pinned DESC, q.createdAt ASC, q.id ASC
  `).all(id, id).map(row => ({ ...row, pinned: !!row.pinned, answered: !!row.answered }));
  res.json({ questions, pendingCount: questions.filter(q => !q.answered).length, linked: true });
});

router.patch(path, (req, res) => {
  const parsed = changes.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a question ID and a pinned or answered flag.' });
    return;
  }
  const { questionId, pinned, answered } = parsed.data;
  const id = Number(req.params.id);
  const pin = pinned === undefined ? null : Number(pinned);
  const answer = answered === undefined ? null : Number(answered);
  // Validate membership in the same statement as the write and preserve untouched flags.
  const result = db.prepare(`
    INSERT INTO instructor_qa_status (session_id, question_id, pinned, answered)
    SELECT ?, q.id, COALESCE(?, 0), COALESCE(?, 0)
    FROM (${res.locals.source}) q WHERE q.id = ?
    ON CONFLICT(session_id, question_id) DO UPDATE SET
      pinned = COALESCE(?, pinned), answered = COALESCE(?, answered), updated_at = CURRENT_TIMESTAMP
    RETURNING pinned, answered
  `).get(id, pin, answer, id, questionId, pin, answer);
  if (!result) {
    res.status(404).json({ error: 'Question not found in this workshop.' });
    return;
  }
  res.json({ questionId, pinned: !!result.pinned, answered: !!result.answered });
});

export default router;
