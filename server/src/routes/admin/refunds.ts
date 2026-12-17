import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const refunds = db
    .prepare(
      `SELECT r.*, u.name as student_name, u.email as student_email,
              ch.title as cohort_title, c.title as course_title, e.net_cents
       FROM admin_refunds r
       JOIN enrollments e ON e.id = r.enrollment_id
       JOIN users u ON u.id = e.student_id
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       ORDER BY r.processed_at DESC`
    )
    .all();

  const refundable = db
    .prepare(
      `SELECT e.id as enrollment_id, e.net_cents, e.enrolled_at,
              u.name as student_name, ch.title as cohort_title, c.title as course_title
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       LEFT JOIN admin_refunds r ON r.enrollment_id = e.id
       WHERE r.id IS NULL AND e.net_cents > 0
       ORDER BY e.enrolled_at DESC`
    )
    .all();

  res.json({ refunds, refundable });
});

router.post('/', (req: AuthRequest, res) => {
  const enrollmentId = Number(req.body?.enrollment_id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  const enr = db.prepare('SELECT id, net_cents FROM enrollments WHERE id = ?').get(enrollmentId) as
    | { id: number; net_cents: number }
    | undefined;
  if (!enr) {
    res.status(404).json({ error: 'Enrollment not found' });
    return;
  }

  const existing = db.prepare('SELECT id FROM admin_refunds WHERE enrollment_id = ?').get(enrollmentId);
  if (existing) {
    res.status(409).json({ error: 'This enrollment has already been refunded' });
    return;
  }

  const requestedCents =
    req.body?.refund_dollars !== undefined && req.body?.refund_dollars !== ''
      ? Math.round(Number(req.body.refund_dollars) * 100)
      : enr.net_cents;

  if (Number.isNaN(requestedCents) || requestedCents <= 0 || requestedCents > enr.net_cents) {
    res.status(400).json({ error: 'Refund amount must be between $0.01 and net paid amount' });
    return;
  }

  const platformClawback = Math.round(requestedCents * 0.15);
  const instructorClawback = requestedCents - platformClawback;

  const info = db
    .prepare(
      `INSERT INTO admin_refunds (enrollment_id, refund_cents, instructor_clawback_cents, platform_clawback_cents, reason, processed_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(enrollmentId, requestedCents, instructorClawback, platformClawback, reason || 'Admin-approved refund', req.user!.name);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'REFUND_PROCESSED',
    targetType: 'enrollment',
    targetId: enrollmentId,
    details: { refund_cents: requestedCents, instructor_clawback_cents: instructorClawback, reason },
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

export default router;
