import { createHash } from 'node:crypto';
import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/assignments/:id/assign-peers';

interface Pair {
  reviewerId: number;
  reviewerName: string;
  revieweeId: number;
  revieweeName: string;
  submissionId: number;
}

function plan(id: number, owner: number) {
  const assignment = db.prepare(`
    SELECT a.cohort_id, a.peer_reviews_required FROM assignments a
    JOIN cohorts ch ON ch.id = a.cohort_id JOIN courses c ON c.id = ch.course_id
    WHERE a.id = ? AND c.instructor_id = ?
  `).get(id, owner);
  if (!assignment) return null;

  const students = db.prepare(`
    SELECT u.id, u.name, s.id AS submissionId FROM submissions s
    JOIN users u ON u.id = s.student_id AND u.role = 'student'
    JOIN enrollments e ON e.student_id = u.id AND e.cohort_id = ? AND e.status = 'active'
    WHERE s.assignment_id = ? AND s.status IN ('submitted', 'reviewed') AND trim(s.submission_url) <> ''
    ORDER BY u.id
  `).all(assignment.cohort_id, id) as { id: number; name: string; submissionId: number }[];

  // A completed review can predate the matcher. Count it once even if a pair also exists.
  const pairs = db.prepare(`
    WITH existing AS (
      SELECT reviewer_id, submission_id FROM instructor_peer_pairs WHERE assignment_id = ?
      UNION
      SELECT r.reviewer_id, r.submission_id FROM peer_reviews r
      JOIN submissions s ON s.id = r.submission_id WHERE s.assignment_id = ?
    )
    SELECT r.id AS reviewerId, r.name AS reviewerName, u.id AS revieweeId, u.name AS revieweeName,
           s.id AS submissionId
    FROM existing p JOIN submissions s ON s.id = p.submission_id
    JOIN users r ON r.id = p.reviewer_id JOIN users u ON u.id = s.student_id
    ORDER BY r.id, u.id
  `).all(id, id) as unknown as Pair[];

  const assigned = new Map<number, Set<number>>();
  for (const pair of pairs) {
    const targets = assigned.get(pair.reviewerId) ?? new Set<number>();
    targets.add(pair.revieweeId);
    assigned.set(pair.reviewerId, targets);
  }
  const required = Number(assignment.peer_reviews_required);
  const preview: Pair[] = [];
  students.forEach((reviewer, index) => {
    const prior = assigned.get(reviewer.id);
    let remaining = required - (prior?.size ?? 0);
    // Offsets 1 through n-1 visit each other submission exactly once, even for odd n.
    for (let offset = 1; offset < students.length && remaining > 0; offset++) {
      const target = students[(index + offset) % students.length];
      if (prior?.has(target.id)) continue;
      preview.push({
        reviewerId: reviewer.id, reviewerName: reviewer.name,
        revieweeId: target.id, revieweeName: target.name, submissionId: target.submissionId,
      });
      remaining--;
    }
  });
  const version = createHash('sha256').update(JSON.stringify([students, required, pairs])).digest('hex');
  return { eligibleCount: students.length, required, pairs, preview, version };
}

router.use(path, (req, res, next) => {
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(Number(req.params.id))) {
    res.status(400).json({ error: 'Invalid assignment ID.' });
    return;
  }
  next();
});

router.get(path, (req: AuthRequest, res) => {
  const result = plan(Number(req.params.id), req.user!.id);
  if (!result) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  res.set('Cache-Control', 'no-store').json(result);
});

router.post(path, (req: AuthRequest, res, next) => {
  const id = Number(req.params.id);
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = plan(id, req.user!.id);
    if (!result) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    if (req.body?.version !== result.version || !result.preview.length) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'Refresh the matches and confirm the current preview before saving.' });
      return;
    }
    const insert = db.prepare(`
      INSERT INTO instructor_peer_pairs (assignment_id, reviewer_id, reviewee_id, submission_id)
      VALUES (?, ?, ?, ?)
    `);
    for (const pair of result.preview) {
      insert.run(id, pair.reviewerId, pair.revieweeId, pair.submissionId);
    }
    db.exec('COMMIT');
    res.status(201).json({ added: result.preview.length });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

export default router;
