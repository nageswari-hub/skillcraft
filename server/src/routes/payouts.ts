import { Router } from 'express';
import { db } from '../db.js';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

function getInstructorBalances(instructorId: number) {
  const sales = db
    .prepare(
      `SELECT COALESCE(SUM(e.gross_cents), 0) as gross_cents,
              COALESCE(SUM(e.discount_cents), 0) as discount_cents,
              COALESCE(SUM(e.net_cents), 0) as net_cents,
              COALESCE(SUM(e.platform_fee_cents), 0) as platform_fee_cents,
              COALESCE(SUM(e.instructor_net_cents), 0) as instructor_net_cents,
              COUNT(e.id) as total_enrollments
       FROM enrollments e
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       WHERE c.instructor_id = ?`
    )
    .get(instructorId) as Record<string, number>;

  const paidRow = db
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) as total FROM payouts WHERE instructor_id = ? AND status = 'paid'")
    .get(instructorId) as { total: number };

  const pendingRow = db
    .prepare("SELECT COALESCE(SUM(amount_cents), 0) as total FROM payouts WHERE instructor_id = ? AND status IN ('pending', 'approved')")
    .get(instructorId) as { total: number };

  const availableCents = Math.max(0, sales.instructor_net_cents - paidRow.total - pendingRow.total);

  return {
    ...sales,
    paid_cents: paidRow.total,
    pending_cents: pendingRow.total,
    available_cents: availableCents,
  };
}

router.get('/', requireAuth, requireRole('instructor', 'admin'), (req: AuthRequest, res) => {
  if (req.user!.role === 'instructor') {
    const summary = getInstructorBalances(req.user!.id);
    const payouts = db
      .prepare('SELECT * FROM payouts WHERE instructor_id = ? ORDER BY requested_at DESC')
      .all(req.user!.id);
    res.json({ summary, payouts });
    return;
  }

  const payouts = db
    .prepare(
      `SELECT p.*, u.name as instructor_name, u.email as instructor_email
       FROM payouts p
       JOIN users u ON u.id = p.instructor_id
       ORDER BY p.requested_at DESC`
    )
    .all();

  const instructors = db.prepare("SELECT id, name, email FROM users WHERE role = 'instructor'").all() as Array<{
    id: number;
    name: string;
    email: string;
  }>;
  const instructorSummaries = instructors.map((inst) => ({
    ...inst,
    ...getInstructorBalances(inst.id),
  }));

  res.json({ payouts, instructorSummaries });
});

router.post('/request', requireAuth, requireRole('instructor'), (req: AuthRequest, res) => {
  const amountDollars = Number(req.body?.amount_dollars ?? 0);
  const method = typeof req.body?.method === 'string' ? req.body.method : 'Bank Transfer (ACH)';
  const referenceNote = typeof req.body?.reference_note === 'string' ? req.body.reference_note : 'Creator Payout Request';

  const amountCents = Math.round(amountDollars * 100);
  if (amountCents < 1000) {
    res.status(400).json({ error: 'Minimum payout request is $10.00' });
    return;
  }

  const balances = getInstructorBalances(req.user!.id);
  if (amountCents > balances.available_cents) {
    res.status(400).json({ error: 'Requested amount exceeds available balance' });
    return;
  }

  const info = db
    .prepare('INSERT INTO payouts (instructor_id, amount_cents, status, method, reference_note) VALUES (?, ?, ?, ?, ?)')
    .run(req.user!.id, amountCents, 'pending', method, referenceNote);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.patch('/:id/process', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status;
  if (!['approved', 'paid'].includes(status)) {
    res.status(400).json({ error: 'Status must be approved or paid' });
    return;
  }
  db.prepare('UPDATE payouts SET status = ?, processed_at = datetime(\'now\') WHERE id = ?').run(status, id);
  res.json({ ok: true, status });
});

export default router;
