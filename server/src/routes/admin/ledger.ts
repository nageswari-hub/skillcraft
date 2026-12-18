import { Router } from 'express';
import { db } from '../../db.js';

const router = Router();

router.get('/', (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 10)));
  const offset = (page - 1) * pageSize;

  const total = (db.prepare('SELECT COUNT(*) as cnt FROM cohorts').get() as { cnt: number }).cnt;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const totals = db
    .prepare(
      `SELECT COALESCE(SUM(gross_cents), 0) as gross_cents,
              COALESCE(SUM(discount_cents), 0) as discount_cents,
              COALESCE(SUM(net_cents), 0) as net_cents,
              COALESCE(SUM(platform_fee_cents), 0) as platform_fee_cents,
              COALESCE(SUM(instructor_net_cents), 0) as instructor_net_cents
       FROM enrollments`
    )
    .get() as Record<string, number>;

  const refundTotals = db
    .prepare(
      `SELECT COALESCE(SUM(refund_cents), 0) as refund_cents,
              COALESCE(SUM(instructor_clawback_cents), 0) as instructor_clawback_cents,
              COALESCE(SUM(platform_clawback_cents), 0) as platform_clawback_cents
       FROM admin_refunds`
    )
    .get() as Record<string, number>;

  const payoutTotals = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_cents ELSE 0 END), 0) as paid_out_cents,
              COALESCE(SUM(CASE WHEN status IN ('pending', 'approved') THEN amount_cents ELSE 0 END), 0) as pending_payout_cents
       FROM payouts`
    )
    .get() as Record<string, number>;

  const rows = db
    .prepare(
      `SELECT ch.id as cohort_id, ch.title as cohort_title, c.title as course_title, u.name as instructor_name,
              COUNT(e.id) as enrollments_count,
              COALESCE(SUM(e.gross_cents), 0) as gross_cents,
              COALESCE(SUM(e.discount_cents), 0) as discount_cents,
              COALESCE(SUM(e.net_cents), 0) as net_cents,
              COALESCE(SUM(r.refund_cents), 0) as refund_cents,
              COALESCE(SUM(e.platform_fee_cents), 0) - COALESCE(SUM(r.platform_clawback_cents), 0) as net_platform_fee_cents,
              COALESCE(SUM(e.instructor_net_cents), 0) - COALESCE(SUM(r.instructor_clawback_cents), 0) as net_instructor_cents
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       JOIN users u ON u.id = c.instructor_id
       LEFT JOIN enrollments e ON e.cohort_id = ch.id
       LEFT JOIN admin_refunds r ON r.enrollment_id = e.id
       GROUP BY ch.id
       ORDER BY ch.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(pageSize, offset);

  const summary = {
    gross_cents: totals.gross_cents,
    discount_cents: totals.discount_cents,
    net_cents: totals.net_cents,
    refund_cents: refundTotals.refund_cents,
    net_platform_fee_cents: totals.platform_fee_cents - refundTotals.platform_clawback_cents,
    net_instructor_share_cents: totals.instructor_net_cents - refundTotals.instructor_clawback_cents,
    paid_out_cents: payoutTotals.paid_out_cents,
    pending_payout_cents: payoutTotals.pending_payout_cents,
  };

  res.json({ summary, rows, pagination: { page, pageSize, total, totalPages } });
});

export default router;
