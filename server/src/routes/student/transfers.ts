import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const requestSchema = z.object({
  reason: z.string().trim().max(1000).default(''),
}).strict();

function parseId(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

router.get('/', (req: AuthRequest, res) => {
  const requests = db
    .prepare(
      `SELECT r.id, r.source_enrollment_id, r.source_cohort_id, source.title AS source_cohort_title,
              r.target_cohort_id, target.title AS target_cohort_title, r.reason, r.status, r.requested_at
       FROM student_transfer_requests r
       JOIN cohorts source ON source.id = r.source_cohort_id
       LEFT JOIN cohorts target ON target.id = r.target_cohort_id
       WHERE r.student_id = ?
       ORDER BY r.requested_at DESC, r.id DESC`
    )
    .all(req.user!.id);
  res.json({ requests });
});

router.post('/:enrollmentId', (req: AuthRequest, res) => {
  const enrollmentId = parseId(req.params.enrollmentId);
  if (!enrollmentId) {
    res.status(400).json({ error: 'Invalid enrollment ID' });
    return;
  }
  const parsed = requestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transfer request' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const source = db
      .prepare(
        `SELECT e.id, e.status AS enrollment_status, ch.id AS cohort_id, ch.course_id,
                ch.cohort_number, ch.title AS source_cohort_title, ch.start_date, ch.status AS cohort_status
         FROM enrollments e
         JOIN cohorts ch ON ch.id = e.cohort_id
         WHERE e.id = ? AND e.student_id = ?`
      )
      .get(enrollmentId, req.user!.id) as
      | {
          id: number;
          enrollment_status: string;
          cohort_id: number;
          course_id: number;
          cohort_number: number;
          source_cohort_title: string;
          start_date: string;
          cohort_status: string;
        }
      | undefined;
    if (!source || source.enrollment_status !== 'active' || source.cohort_status === 'completed') {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Active cohort enrollment not found' });
      return;
    }

    const pending = db
      .prepare(
        `SELECT id FROM student_transfer_requests
         WHERE source_enrollment_id = ? AND status = 'pending'`
      )
      .get(enrollmentId);
    if (pending) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'A deferral request is already pending for this enrollment' });
      return;
    }

    const target = db
      .prepare(
        `SELECT ch.id, ch.title
         FROM cohorts ch
         WHERE ch.course_id = ? AND ch.status = 'upcoming' AND ch.start_date > ?
           AND NOT EXISTS (
             SELECT 1 FROM enrollments e WHERE e.cohort_id = ch.id AND e.student_id = ?
           )
         ORDER BY ch.start_date ASC, ch.cohort_number ASC, ch.id ASC
         LIMIT 1`
      )
      .get(source.course_id, source.start_date, req.user!.id) as { id: number; title: string } | undefined;
    if (!target) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'No eligible upcoming cohort is available for deferral' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO student_transfer_requests
          (student_id, source_enrollment_id, source_cohort_id, target_cohort_id, reason)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(req.user!.id, enrollmentId, source.cohort_id, target.id, parsed.data.reason);
    db.exec('COMMIT');
    res.status(201).json({
      id: Number(result.lastInsertRowid),
      source_cohort_id: source.cohort_id,
      source_cohort_title: source.source_cohort_title,
      target_cohort_id: target.id,
      target_cohort_title: target.title,
      status: 'pending',
    });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
});

export default router;
