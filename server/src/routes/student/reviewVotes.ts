import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

router.get('/', (req: AuthRequest, res) => {
  const rows = db
    .prepare(
      `SELECT pr.id AS review_id,
              (SELECT COUNT(*) FROM student_review_votes v WHERE v.review_id = pr.id) AS helpful_count,
              EXISTS(
                SELECT 1 FROM student_review_votes mine
                WHERE mine.review_id = pr.id AND mine.voter_id = ?
              ) AS voted
       FROM peer_reviews pr
       JOIN submissions s ON s.id = pr.submission_id
       WHERE s.student_id = ? AND pr.reviewer_id != ?
       ORDER BY pr.created_at DESC, pr.id DESC`
    )
    .all(req.user!.id, req.user!.id, req.user!.id) as Array<{
      review_id: number;
      helpful_count: number;
      voted: number;
    }>;
  const votes = rows.map((vote) => ({ ...vote, voted: Boolean(vote.voted) }));
  res.json({ votes });
});

router.post('/:reviewId', (req: AuthRequest, res) => {
  const reviewId = parseId(req.params.reviewId);
  if (!reviewId) {
    res.status(400).json({ error: 'Invalid peer review ID' });
    return;
  }

  const review = db
    .prepare(
      `SELECT pr.id
       FROM peer_reviews pr
       JOIN submissions s ON s.id = pr.submission_id
       WHERE pr.id = ? AND s.student_id = ? AND pr.reviewer_id != ?`
    )
    .get(reviewId, req.user!.id, req.user!.id);
  if (!review) {
    res.status(404).json({ error: 'Received peer review not found' });
    return;
  }

  let voted = false;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db
      .prepare('SELECT 1 FROM student_review_votes WHERE review_id = ? AND voter_id = ?')
      .get(reviewId, req.user!.id);
    if (existing) {
      db.prepare('DELETE FROM student_review_votes WHERE review_id = ? AND voter_id = ?')
        .run(reviewId, req.user!.id);
    } else {
      db.prepare('INSERT INTO student_review_votes (review_id, voter_id) VALUES (?, ?)')
        .run(reviewId, req.user!.id);
      voted = true;
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }

  const count = db
    .prepare('SELECT COUNT(*) AS helpful_count FROM student_review_votes WHERE review_id = ?')
    .get(reviewId) as { helpful_count: number };
  res.json({ review_id: reviewId, helpful_count: count.helpful_count, voted });
});

export default router;
