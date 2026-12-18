import { Router } from 'express';
import { z } from 'zod';
import { courseAccess } from './teachingAssistants.js';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';
import { readRubric, rubricVersion as versionOf } from './rubrics.js';

const router = Router();
const grade = z.object({
  scores: z.array(z.object({
    criterionId: z.number().int().positive().safe(),
    score: z.number().finite().nonnegative(),
  }).strict()).min(1),
  feedback: z.string().trim().max(10000),
  submittedAt: z.string().optional(),
  rubricVersion: z.string().optional(),
}).strict();

router.post('/submissions/:id/rubric-grade', (req: AuthRequest, res, next) => {
  const id = Number(req.params.id);
  const input = grade.safeParse(req.body);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id) || !input.success) {
    res.status(400).json({ error: 'Invalid submission, scores or feedback.' });
    return;
  }
  const { scores, feedback, submittedAt, rubricVersion } = input.data;
  const values = new Map(scores.map(row => [row.criterionId, row.score]));
  const owner = req.user!.id;
  function reject(status: number, error: string) {
    db.exec('ROLLBACK');
    res.status(status).json({ error });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const submission = db.prepare(`
      SELECT s.assignment_id, s.status, s.submitted_at FROM submissions s
      JOIN assignments a ON a.id = s.assignment_id
      JOIN cohorts ch ON ch.id = a.cohort_id JOIN courses c ON c.id = ch.course_id
      JOIN enrollments e ON e.cohort_id = ch.id AND e.student_id = s.student_id
      JOIN users u ON u.id = s.student_id AND u.role = 'student'
      WHERE s.id = ? AND ${courseAccess('grading')}
    `).get(id, owner);
    if (!submission) return reject(404, 'Eligible submission not found.');
    if (submission.status !== 'submitted' || (submittedAt && submission.submitted_at !== submittedAt)) {
      return reject(409, 'Submission changed or already reviewed. Refresh the queue.');
    }
    const rows = readRubric(Number(submission.assignment_id));
    if (!rows.length || rows.reduce((sum, r) => sum + Math.round(Number(r.weight) * 100), 0) !== 10000) {
      return reject(409, 'Save a complete rubric with 100% weight before grading.');
    }
    if (rubricVersion !== undefined && rubricVersion !== versionOf(rows)) {
      return reject(409, 'The rubric changed. Reopen the drawer to review it.');
    }
    if (values.size !== scores.length || rows.length !== scores.length) {
      return reject(400, 'Score each criterion exactly once.');
    }

    // Snapshot the scoring basis so subsequent rubric edits do not erase the breakdown.
    db.prepare('DELETE FROM instructor_rubric_scores WHERE submission_id = ?').run(id);
    const insert = db.prepare(`
      INSERT INTO instructor_rubric_scores (submission_id, criterion_id, criteria, weight, max_pts, score)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    let weighted = 0;
    for (const row of rows) {
      const score = values.get(Number(row.id));
      const max = Number(row.max_pts);
      if (score === undefined || score > max || max <= 0) {
        return reject(400, `Enter a score between 0 and ${max} for ${row.criteria}.`);
      }
      weighted += (score / max) * Number(row.weight);
      insert.run(id, row.id, row.criteria, row.weight, row.max_pts, score);
    }
    const finalScore = Math.round(weighted * 100) / 100;
    db.prepare(`
      UPDATE submissions SET instructor_score = ?, instructor_feedback = ?, reviewed_by = ?,
        reviewed_at = datetime('now'), status = 'reviewed' WHERE id = ?
    `).run(finalScore, feedback, owner, id);
    db.exec('COMMIT');
    res.json({ score: finalScore });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

export default router;
