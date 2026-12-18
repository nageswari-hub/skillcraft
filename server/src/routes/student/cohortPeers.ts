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

router.get('/:cohortId/peers', (req: AuthRequest, res) => {
  const cohortId = parseId(req.params.cohortId);
  if (!cohortId) {
    res.status(400).json({ error: 'Invalid cohort ID' });
    return;
  }

  const enrolled = db
    .prepare('SELECT 1 FROM enrollments WHERE cohort_id = ? AND student_id = ?')
    .get(cohortId, req.user!.id);
  if (!enrolled) {
    res.status(404).json({ error: 'Enrolled cohort not found' });
    return;
  }

  const peers = db
    .prepare(
      `SELECT u.id, u.name, u.avatar_initials
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
       JOIN student_profiles p ON p.student_id = e.student_id
       WHERE e.cohort_id = ? AND e.student_id != ? AND p.peer_directory_opt_in = 1
       ORDER BY u.name COLLATE NOCASE, u.id`
    )
    .all(cohortId, req.user!.id);
  res.json({ peers });
});

export default router;
