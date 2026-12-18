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
  const waitlist = db
    .prepare('SELECT cohort_id, created_at FROM student_waitlists WHERE student_id = ? ORDER BY created_at, id')
    .all(req.user!.id);
  res.json({ waitlist });
});

router.post('/:cohortId', (req: AuthRequest, res) => {
  const cohortId = parseId(req.params.cohortId);
  if (!cohortId) {
    res.status(400).json({ error: 'Invalid cohort ID' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const cohort = db
      .prepare(
        `SELECT ch.capacity, ch.status,
                (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = ch.id) AS enrolled_count
         FROM cohorts ch
         WHERE ch.id = ?`
      )
      .get(cohortId) as { capacity: number; status: string; enrolled_count: number } | undefined;
    if (!cohort) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Cohort not found' });
      return;
    }

    const enrollment = db
      .prepare('SELECT 1 FROM enrollments WHERE cohort_id = ? AND student_id = ?')
      .get(cohortId, req.user!.id);
    if (enrollment) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'You are already enrolled in this cohort' });
      return;
    }
    if (cohort.status === 'completed' || cohort.enrolled_count < cohort.capacity) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'This cohort is not currently full and open for waitlist enrollment' });
      return;
    }

    const existing = db
      .prepare('SELECT 1 FROM student_waitlists WHERE cohort_id = ? AND student_id = ?')
      .get(cohortId, req.user!.id);
    if (existing) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'You are already on this cohort waitlist' });
      return;
    }

    db.prepare('INSERT INTO student_waitlists (cohort_id, student_id) VALUES (?, ?)')
      .run(cohortId, req.user!.id);
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }

  res.status(201).json({ ok: true, cohort_id: cohortId });
});

router.delete('/:cohortId', (req: AuthRequest, res) => {
  const cohortId = parseId(req.params.cohortId);
  if (!cohortId) {
    res.status(400).json({ error: 'Invalid cohort ID' });
    return;
  }
  db.prepare('DELETE FROM student_waitlists WHERE cohort_id = ? AND student_id = ?')
    .run(cohortId, req.user!.id);
  res.json({ ok: true, cohort_id: cohortId });
});

export default router;
