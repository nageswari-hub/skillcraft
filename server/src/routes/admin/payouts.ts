import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

function buildAchCsv(rows: Array<Record<string, unknown>>): string {
  const header = 'payout_id,instructor_name,instructor_email,method,amount_usd,status,reference_note,requested_at,processed_at';
  const lines = rows.map((r) => {
    const amt = (Number(r.amount_cents) / 100).toFixed(2);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    return [
      r.id,
      esc(r.instructor_name),
      esc(r.instructor_email),
      esc(r.method),
      amt,
      r.status,
      esc(r.reference_note),
      esc(r.requested_at),
      esc(r.processed_at),
    ].join(',');
  });
  return [header, ...lines].join('\n');
}

router.post('/batch-pay', (req: AuthRequest, res) => {
  const ids = Array.isArray(req.body?.payout_ids)
    ? (req.body.payout_ids as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  if (ids.length === 0) {
    res.status(400).json({ error: 'Select at least one payout to settle' });
    return;
  }

  const updateStmt = db.prepare("UPDATE payouts SET status = 'paid', processed_at = datetime('now') WHERE id = ? AND status != 'paid'");
  let updatedCount = 0;
  for (const id of ids) {
    const info = updateStmt.run(id);
    updatedCount += Number(info.changes);
  }

  const placeholders = ids.map(() => '?').join(',');
  const settledRows = db
    .prepare(
      `SELECT p.*, u.name as instructor_name, u.email as instructor_email
       FROM payouts p
       JOIN users u ON u.id = p.instructor_id
       WHERE p.id IN (${placeholders})
       ORDER BY p.id ASC`
    )
    .all(...ids);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'PAYOUT_BATCH_PAID',
    targetType: 'payout',
    targetId: ids.join(','),
    details: { updated_count: updatedCount },
  });

  res.json({ updated_count: updatedCount, csv: buildAchCsv(settledRows) });
});

router.get('/export.csv', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, u.name as instructor_name, u.email as instructor_email
       FROM payouts p
       JOIN users u ON u.id = p.instructor_id
       ORDER BY p.requested_at DESC`
    )
    .all();

  const csv = buildAchCsv(rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="skillcraft-ach-payouts.csv"');
  res.send(csv);
});

export default router;
