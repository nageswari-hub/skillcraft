import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

router.get('/', (req: AuthRequest, res) => {
  const queue = db
    .prepare(
      `SELECT s.id AS submission_id, s.assignment_id, a.title AS assignment_title,
              a.due_date, a.max_score, s.student_id, u.name AS student_name,
              s.submission_url, s.notes, s.submitted_at,
              (SELECT COUNT(*) FROM peer_reviews pr WHERE pr.submission_id = s.id) AS peer_review_count
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       JOIN enrollments e ON e.cohort_id = a.cohort_id AND e.student_id = ?
       JOIN users u ON u.id = s.student_id
       WHERE s.student_id != ?
         AND NOT EXISTS (
           SELECT 1 FROM peer_reviews mine
           WHERE mine.submission_id = s.id AND mine.reviewer_id = ?
         )
       ORDER BY CASE WHEN peer_review_count < 2 THEN 0 ELSE 1 END,
                peer_review_count ASC, s.submitted_at ASC, s.id ASC
       LIMIT 50`
    )
    .all(req.user!.id, req.user!.id, req.user!.id);

  res.json({ queue });
});

export default router;
