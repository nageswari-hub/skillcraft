import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const draftSchema = z.object({
  assignment_id: z.number().int().positive(),
  submission_url: z.string().trim().max(2048),
  notes: z.string().trim().max(5000),
}).strict();

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

router.get('/', (req: AuthRequest, res) => {
  const drafts = db
    .prepare(
      `SELECT d.assignment_id, d.submission_url, d.notes, d.updated_at
       FROM student_assignment_drafts d
       JOIN assignments a ON a.id = d.assignment_id
       JOIN enrollments e ON e.cohort_id = a.cohort_id AND e.student_id = d.student_id
       WHERE d.student_id = ?
       ORDER BY d.updated_at DESC`
    )
    .all(req.user!.id);
  res.json({ drafts });
});

router.put('/', (req: AuthRequest, res) => {
  const parsed = draftSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assignment draft' });
    return;
  }

  const { assignment_id: assignmentId, submission_url: submissionUrl, notes } = parsed.data;
  const assignment = db
    .prepare(
      `SELECT a.id
       FROM assignments a
       JOIN enrollments e ON e.cohort_id = a.cohort_id AND e.student_id = ?
       WHERE a.id = ?`
    )
    .get(req.user!.id, assignmentId);
  if (!assignment) {
    res.status(404).json({ error: 'Enrolled assignment not found' });
    return;
  }

  db.prepare(
    `INSERT INTO student_assignment_drafts (student_id, assignment_id, submission_url, notes)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(student_id, assignment_id) DO UPDATE SET
       submission_url = excluded.submission_url,
       notes = excluded.notes,
       updated_at = datetime('now')`
  ).run(req.user!.id, assignmentId, submissionUrl, notes);

  const draft = db
    .prepare(
      `SELECT assignment_id, submission_url, notes, updated_at
       FROM student_assignment_drafts
       WHERE student_id = ? AND assignment_id = ?`
    )
    .get(req.user!.id, assignmentId);
  res.json({ draft });
});

router.delete('/:assignmentId', (req: AuthRequest, res) => {
  const assignmentId = parseId(req.params.assignmentId);
  if (!assignmentId) {
    res.status(400).json({ error: 'Invalid assignment ID' });
    return;
  }

  const result = db
    .prepare('DELETE FROM student_assignment_drafts WHERE student_id = ? AND assignment_id = ?')
    .run(req.user!.id, assignmentId);
  res.json({ ok: true, assignment_id: assignmentId });
});

export default router;
