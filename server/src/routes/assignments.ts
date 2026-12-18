import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { recordStudentActivity } from '../studentActivity.js';

const router = Router();

const peerRubricSchema = z.object({
  clarity: z.number().int().min(1).max(5),
  code: z.number().int().min(1).max(5),
  docs: z.number().int().min(1).max(5),
  impact: z.number().int().min(1).max(5),
}).strict();

router.get('/', requireAuth, (req: AuthRequest, res) => {
  let query = `
    SELECT a.*, ch.title as cohort_title, ch.cohort_number, c.title as course_title, c.instructor_id
    FROM assignments a
    JOIN cohorts ch ON ch.id = a.cohort_id
    JOIN courses c ON c.id = ch.course_id
  `;
  const params: Array<string | number> = [];

  if (req.user!.role === 'student') {
    query += ' WHERE EXISTS(SELECT 1 FROM enrollments e WHERE e.cohort_id = a.cohort_id AND e.student_id = ?)';
    params.push(req.user!.id);
  } else if (req.user!.role === 'instructor') {
    query += ' WHERE c.instructor_id = ?';
    params.push(req.user!.id);
  }
  query += ' ORDER BY a.due_date ASC';

  const assignments = db.prepare(query).all(...params) as Array<Record<string, unknown>>;

  const enriched = assignments.map((a) => {
    const submissions = db
      .prepare(
        `SELECT s.*, u.name as student_name, u.avatar_initials as student_initials
         FROM submissions s
         JOIN users u ON u.id = s.student_id
         WHERE s.assignment_id = ?
         ORDER BY s.submitted_at DESC`
      )
      .all(Number(a.id)) as Array<Record<string, unknown>>;

    const submissionsWithReviews = submissions.map((sub) => {
      const peerReviews = db
        .prepare(
          `SELECT pr.*, u.name as reviewer_name, u.avatar_initials as reviewer_initials
           FROM peer_reviews pr
           JOIN users u ON u.id = pr.reviewer_id
           WHERE pr.submission_id = ?
           ORDER BY pr.created_at DESC`
        )
        .all(Number(sub.id));
      return {
        ...sub,
        peer_reviews: peerReviews,
      };
    });

    const mySubmission = submissionsWithReviews.find((s) => Number((s as Record<string, unknown>).student_id) === req.user!.id) ?? null;

    return {
      ...a,
      my_submission: mySubmission,
      submissions: submissionsWithReviews,
    };
  });

  res.json({ assignments: enriched });
});

const createAssignmentSchema = z.object({
  cohort_id: z.number().int(),
  module_id: z.number().int().nullable().optional(),
  title: z.string().min(3),
  description: z.string().min(5),
  due_date: z.string().min(8),
  max_score: z.number().int().min(10).max(1000).default(100),
  peer_reviews_required: z.number().int().min(0).max(5).default(2),
});

router.post('/', requireAuth, requireRole('instructor', 'admin'), (req, res) => {
  const parsed = createAssignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assignment payload' });
    return;
  }
  const d = parsed.data;
  const info = db
    .prepare(
      'INSERT INTO assignments (cohort_id, module_id, title, description, due_date, max_score, peer_reviews_required) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(d.cohort_id, d.module_id ?? null, d.title, d.description, d.due_date, d.max_score, d.peer_reviews_required);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.post('/:id/submit', requireAuth, (req: AuthRequest, res) => {
  const assignmentId = Number(req.params.id);
  const submissionUrl = typeof req.body?.submission_url === 'string' ? req.body.submission_url.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  if (!submissionUrl) {
    res.status(400).json({ error: 'Submission URL or link is required' });
    return;
  }

  db.prepare(
    `INSERT INTO submissions (assignment_id, student_id, submission_url, notes, status)
     VALUES (?, ?, ?, ?, 'submitted')
     ON CONFLICT(assignment_id, student_id)
     DO UPDATE SET submission_url = excluded.submission_url, notes = excluded.notes, submitted_at = datetime('now'), status = 'submitted'`
  ).run(assignmentId, req.user!.id, submissionUrl, notes);

  recordStudentActivity(req.user!.id, 'assignment_submitted', assignmentId);
  res.status(201).json({ ok: true });
});

router.post('/submissions/:id/review', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  const submissionId = Number(req.params.id);
  const score = Number(req.body?.score);
  const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';

  if (Number.isNaN(score) || score < 0 || score > 100) {
    res.status(400).json({ error: 'Score must be between 0 and 100' });
    return;
  }

  db.prepare(
    `UPDATE submissions
     SET instructor_score = ?, instructor_feedback = ?, reviewed_by = ?, reviewed_at = datetime('now'), status = 'reviewed'
     WHERE id = ?`
  ).run(score, feedback, req.user!.id, submissionId);

  res.json({ ok: true });
});

router.post('/submissions/:id/peer-review', requireAuth, (req: AuthRequest, res) => {
  const submissionId = Number(req.params.id);
  const sub = db.prepare('SELECT id, student_id FROM submissions WHERE id = ?').get(submissionId) as
    | { id: number; student_id: number }
    | undefined;
  if (!sub) {
    res.status(404).json({ error: 'Submission not found' });
    return;
  }
  if (sub.student_id === req.user!.id) {
    res.status(400).json({ error: 'You cannot peer-review your own submission' });
    return;
  }

  let rubric: z.infer<typeof peerRubricSchema> | null = null;
  if (req.body?.rubric !== undefined) {
    const parsedRubric = peerRubricSchema.safeParse(req.body.rubric);
    if (!parsedRubric.success) {
      res.status(400).json({ error: parsedRubric.error.issues[0]?.message || 'Invalid peer rubric' });
      return;
    }
    rubric = parsedRubric.data;
  }

  const rubricTotal = rubric ? rubric.clarity + rubric.code + rubric.docs + rubric.impact : 0;
  const rating = rubric
    ? Math.round(rubricTotal / 4)
    : Math.min(5, Math.max(1, Number(req.body?.rating ?? 5)));
  const score = rubric
    ? rubricTotal * 5
    : Math.min(100, Math.max(0, Number(req.body?.score ?? 90)));
  const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';
  if (!feedback) {
    res.status(400).json({ error: 'Please write constructive peer feedback' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO peer_reviews (submission_id, reviewer_id, rating, score, feedback)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(submission_id, reviewer_id)
       DO UPDATE SET rating = excluded.rating, score = excluded.score, feedback = excluded.feedback, created_at = datetime('now')`
    ).run(submissionId, req.user!.id, rating, score, feedback);
    if (rubric) {
      db.prepare(
        `INSERT INTO student_peer_rubrics (submission_id, reviewer_id, clarity, code, docs, impact)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(submission_id, reviewer_id) DO UPDATE SET
           clarity = excluded.clarity,
           code = excluded.code,
           docs = excluded.docs,
           impact = excluded.impact,
           updated_at = datetime('now')`
      ).run(submissionId, req.user!.id, rubric.clarity, rubric.code, rubric.docs, rubric.impact);
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }

  recordStudentActivity(req.user!.id, 'peer_reviewed', submissionId);
  res.status(201).json({ ok: true });
});

export default router;
