import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const admission = z.object({
  studentId: z.number().int().positive().safe(),
  overrideCapacity: z.boolean().default(false),
  confirmedCapacity: z.number().int().nonnegative().safe().optional(),
}).strict();

function cohortInfo(id: number, owner: number) {
  return db.prepare(`
    SELECT ch.capacity, ch.price_cents, ch.status,
      (SELECT COUNT(*) FROM enrollments WHERE cohort_id = ch.id) AS enrolled
    FROM cohorts ch JOIN courses c ON c.id = ch.course_id
    WHERE ch.id = ? AND c.instructor_id = ?
  `).get(id, owner) as { capacity: number; price_cents: number; status: string; enrolled: number } | undefined;
}

// Member 1 owns the queue. Only read it, excluding students already admitted.
function waitingStudents(id: number) {
  const columns = new Set(db.prepare('PRAGMA table_info(student_waitlists)').all().map(c => c.name));
  const timestamp = ['created_at', 'joined_at', 'registered_at', 'waitlisted_at'].find(key => columns.has(key));
  if (!timestamp || !columns.has('student_id') || !columns.has('cohort_id')) return null;
  const position = columns.has('position') ? 'MIN(w.position),' : '';
  const active = columns.has('status') ? "AND LOWER(w.status) IN ('waiting','waitlisted','pending','active')" : '';
  return db.prepare(`
    SELECT u.id AS studentId, u.name, MIN(w.${timestamp}) AS registeredAt
    FROM student_waitlists w JOIN users u ON u.id = w.student_id AND u.role = 'student'
    WHERE w.cohort_id = ? ${active}
      AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.cohort_id = w.cohort_id AND e.student_id = u.id)
    GROUP BY u.id ORDER BY ${position} registeredAt, u.id
  `).all(id).map((row, index) => ({ ...row, studentId: Number(row.studentId), position: index + 1 }));
}

const route = router.route('/cohorts/:id/promote-waitlist');
route.all((req, res, next) => {
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(Number(req.params.id))) {
    res.status(400).json({ error: 'Invalid cohort ID.' });
    return;
  }
  next();
});

route.get((req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const cohort = cohortInfo(id, req.user!.id);
  if (!cohort) {
    res.status(404).json({ error: 'Cohort not found.' });
    return;
  }
  const students = waitingStudents(id);
  res.json({
    capacity: cohort.capacity, enrolled: cohort.enrolled,
    availableSeats: Math.max(0, cohort.capacity - cohort.enrolled),
    completed: cohort.status === 'completed', students, waitlistCount: students?.length ?? null,
  });
});

route.post((req: AuthRequest, res, next) => {
  const parsed = admission.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid admission request.' });
    return;
  }
  const id = Number(req.params.id);
  const { studentId, overrideCapacity, confirmedCapacity } = parsed.data;
  function reject(status: number, error: string) {
    db.exec('ROLLBACK');
    res.status(status).json({ error });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const cohort = cohortInfo(id, req.user!.id);
    if (!cohort) return reject(404, 'Cohort not found.');
    if (cohort.status === 'completed') return reject(409, 'This cohort has ended.');
    const students = waitingStudents(id);
    if (!students) return reject(503, 'Waitlist integration is unavailable.');
    if (!students.some(student => student.studentId === studentId)) {
      return reject(409, 'Student is already enrolled or no longer waiting.');
    }
    if (cohort.enrolled >= cohort.capacity) {
      if (!overrideCapacity || confirmedCapacity !== cohort.capacity || cohort.enrolled !== cohort.capacity) {
        return reject(409, 'No seats available. Refresh and confirm the new capacity.');
      }
      db.prepare('UPDATE cohorts SET capacity = capacity + 1 WHERE id = ?').run(id);
    }

    // Match standard enrollment without a promo code. Never accept amounts from the caller.
    const gross = cohort.price_cents;
    const fee = Math.round(gross * 0.15);
    const result = db.prepare(`
      INSERT INTO enrollments (cohort_id, student_id, gross_cents, discount_cents, net_cents,
        platform_fee_cents, instructor_net_cents, status)
      VALUES (?, ?, ?, 0, ?, ?, ?, 'active')
    `).run(id, studentId, gross, gross, fee, gross - fee);
    db.exec('COMMIT');
    res.status(201).json({ enrollmentId: Number(result.lastInsertRowid) });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

export default router;
