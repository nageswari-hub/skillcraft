import { Router } from 'express';
import { db } from '../../db.js';

const router = Router();

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

router.get('/users.csv', (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, COALESCE(s.suspended, 0) as suspended, u.created_at
       FROM users u
       LEFT JOIN admin_user_status s ON s.user_id = u.id
       ORDER BY u.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const csv = toCsv(
    ['id', 'name', 'email', 'role', 'suspended', 'created_at'],
    users.map((u) => [u.id, u.name, u.email, u.role, Boolean(u.suspended), u.created_at])
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="skillcraft-users.csv"');
  res.send(csv);
});

router.get('/ledger.csv', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT ch.id as cohort_id, ch.title as cohort_title, c.title as course_title, u.name as instructor_name,
              COUNT(e.id) as sales,
              ROUND(COALESCE(SUM(e.gross_cents), 0) / 100.0, 2) as gross_usd,
              ROUND(COALESCE(SUM(e.discount_cents), 0) / 100.0, 2) as discount_usd,
              ROUND(COALESCE(SUM(r.refund_cents), 0) / 100.0, 2) as refund_usd,
              ROUND((COALESCE(SUM(e.platform_fee_cents), 0) - COALESCE(SUM(r.platform_clawback_cents), 0)) / 100.0, 2) as platform_net_usd,
              ROUND((COALESCE(SUM(e.instructor_net_cents), 0) - COALESCE(SUM(r.instructor_clawback_cents), 0)) / 100.0, 2) as instructor_net_usd
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       JOIN users u ON u.id = c.instructor_id
       LEFT JOIN enrollments e ON e.cohort_id = ch.id
       LEFT JOIN admin_refunds r ON r.enrollment_id = e.id
       GROUP BY ch.id
       ORDER BY ch.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const csv = toCsv(
    ['cohort_id', 'cohort_title', 'course_title', 'instructor', 'sales', 'gross_usd', 'discount_usd', 'refund_usd', 'platform_net_usd', 'instructor_net_usd'],
    rows.map((r) => [r.cohort_id, r.cohort_title, r.course_title, r.instructor_name, r.sales, r.gross_usd, r.discount_usd, r.refund_usd, r.platform_net_usd, r.instructor_net_usd])
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="skillcraft-ledger.csv"');
  res.send(csv);
});

router.get('/promos.csv', (_req, res) => {
  const promos = db
    .prepare(
      `SELECT p.id, p.code, p.discount_type, p.discount_value, p.used_count, p.max_uses, p.active, p.expires_at,
              COALESCE(s.scope_type, 'global') as scope_type
       FROM promo_codes p
       LEFT JOIN admin_promo_scopes s ON s.promo_id = p.id
       ORDER BY p.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const csv = toCsv(
    ['id', 'code', 'discount_type', 'discount_value', 'used_count', 'max_uses', 'active', 'scope_type', 'expires_at'],
    promos.map((p) => [p.id, p.code, p.discount_type, p.discount_value, p.used_count, p.max_uses, Boolean(p.active), p.scope_type, p.expires_at])
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="skillcraft-promos.csv"');
  res.send(csv);
});

export default router;
