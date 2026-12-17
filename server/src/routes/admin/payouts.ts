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

  const heldRows = db.prepare('SELECT payout_id FROM admin_payout_holds WHERE on_hold = 1').all() as Array<{
    payout_id: number;
  }>;
  const heldSet = new Set(heldRows.map((h) => h.payout_id));
  const payableIds = ids.filter((id) => !heldSet.has(id));
  const skippedHeld = ids.length - payableIds.length;

  const updateStmt = db.prepare("UPDATE payouts SET status = 'paid', processed_at = datetime('now') WHERE id = ? AND status != 'paid'");
  let updatedCount = 0;
  for (const id of payableIds) {
    const info = updateStmt.run(id);
    updatedCount += Number(info.changes);
  }

  const settledRows =
    payableIds.length > 0
      ? db
          .prepare(
            `SELECT p.*, u.name as instructor_name, u.email as instructor_email
             FROM payouts p
             JOIN users u ON u.id = p.instructor_id
             WHERE p.id IN (${payableIds.map(() => '?').join(',')})
             ORDER BY p.id ASC`
          )
          .all(...payableIds)
      : [];

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'PAYOUT_BATCH_PAID',
    targetType: 'payout',
    targetId: payableIds.join(',') || 'none',
    details: { updated_count: updatedCount, skipped_held: skippedHeld },
  });

  res.json({ updated_count: updatedCount, skipped_held: skippedHeld, csv: buildAchCsv(settledRows) });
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

router.get('/holds', (_req, res) => {
  const holds = db.prepare('SELECT * FROM admin_payout_holds WHERE on_hold = 1').all();
  res.json({ holds });
});

router.put('/:id/hold', (req: AuthRequest, res) => {
  const payoutId = Number(req.params.id);
  const onHold = Boolean(req.body?.on_hold);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (onHold && !reason) {
    res.status(400).json({ error: 'Provide a compliance reason when placing a hold' });
    return;
  }

  db.prepare(
    `INSERT INTO admin_payout_holds (payout_id, on_hold, reason, flagged_by, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(payout_id)
     DO UPDATE SET on_hold = excluded.on_hold, reason = excluded.reason, flagged_by = excluded.flagged_by, updated_at = datetime('now')`
  ).run(payoutId, onHold ? 1 : 0, reason, req.user!.name);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: onHold ? 'PAYOUT_HOLD_PLACED' : 'PAYOUT_HOLD_RELEASED',
    targetType: 'payout',
    targetId: payoutId,
    details: { reason },
  });

  res.json({ ok: true, on_hold: onHold });
});

export default router;
