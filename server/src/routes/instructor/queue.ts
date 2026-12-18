import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';
import { invalid, pageQuery, pagination, validId } from './validation.js';
import { courseAccess } from './teachingAssistants.js';
import { duplicateReport } from './duplicates.js';

const router = Router();
const query = pageQuery.extend({
  status: z.enum(['submitted', 'reviewed']).optional(),
  duplicates: z.enum(['true', 'false']).optional(),
});

router.get('/assignments', (req: AuthRequest, res) => {
  const assignments = db.prepare(`
    SELECT a.id, a.title, a.due_date, a.cohort_id, a.max_score,
           ch.title cohort_title, c.title course_title
    FROM assignments a JOIN cohorts ch ON ch.id = a.cohort_id JOIN courses c ON c.id = ch.course_id
    WHERE c.instructor_id = ? ORDER BY a.due_date, a.id
  `).all(req.user!.id);
  res.json({ assignments });
});

router.get('/assignments/:id/submissions', (req: AuthRequest, res) => {
  if (!validId(req.params.id)) {
    invalid(res, 'Invalid assignment ID.');
    return;
  }
  const parsed = query.safeParse(req.query);
  if (!parsed.success) {
    invalid(res, parsed.error);
    return;
  }
  const id = Number(req.params.id);
  const access = db.prepare(`
    SELECT c.instructor_id FROM assignments a JOIN cohorts ch ON ch.id = a.cohort_id
    JOIN courses c ON c.id = ch.course_id WHERE a.id = ? AND ${courseAccess('grading')}
  `).get(id, req.user!.id);
  const { search, status, duplicates } = parsed.data;
  if (!access || (duplicates === 'true' && access.instructor_id !== req.user!.id)) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }

  let source = 'FROM submissions s JOIN users u ON u.id = s.student_id WHERE s.assignment_id = ?';
  const args: (string | number)[] = [id];
  if (status) {
    source += ' AND s.status = ?';
    args.push(status);
  }
  if (search) {
    source += ' AND (instr(lower(u.name), lower(?)) OR instr(lower(s.submission_url), lower(?)))';
    args.push(search, search);
  }
  if (duplicates === 'true') {
    const ids = duplicateReport(id).groups.flatMap(g => g.submissions.map(row => row.submissionId));
    source += ' AND s.id IN (SELECT value FROM json_each(?))';
    args.push(JSON.stringify(ids));
  }
  const total = Number(db.prepare('SELECT COUNT(*) total ' + source).get(...args)!.total);
  const meta = pagination(parsed.data, total);
  const rows = db.prepare(`
    SELECT s.id, u.name student_name, s.submission_url, s.notes, s.submitted_at,
           s.instructor_score, s.instructor_feedback, s.status
    ${source} ORDER BY s.submitted_at DESC, s.id DESC LIMIT ? OFFSET ?
  `).all(...args, meta.limit, (meta.page - 1) * meta.limit);

  const reviews = new Map<number, unknown[]>();
  if (rows.length) {
    const peers = db.prepare(`
      SELECT p.submission_id, p.id, u.name reviewer_name, p.rating, p.score, p.feedback
      FROM peer_reviews p JOIN users u ON u.id = p.reviewer_id
      WHERE p.submission_id IN (SELECT value FROM json_each(?)) ORDER BY p.created_at DESC, p.id DESC
    `).all(JSON.stringify(rows.map(row => row.id)));
    for (const peer of peers) {
      const key = Number(peer.submission_id);
      if (!reviews.has(key)) reviews.set(key, []);
      reviews.get(key)!.push(peer);
    }
  }
  res.set('Cache-Control', 'no-store').json({
    submissions: rows.map(row => ({ ...row, peer_reviews: reviews.get(Number(row.id)) ?? [] })),
    pagination: meta,
  });
});

export default router;
