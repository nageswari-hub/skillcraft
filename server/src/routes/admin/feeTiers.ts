import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const tiers = db
    .prepare(
      `SELECT ft.*,
              u.name as instructor_name,
              c.title as course_title
       FROM admin_fee_tiers ft
       LEFT JOIN users u ON ft.scope_type = 'instructor' AND u.id = ft.scope_id
       LEFT JOIN courses c ON ft.scope_type = 'course' AND c.id = ft.scope_id
       ORDER BY CASE ft.scope_type WHEN 'default' THEN 0 WHEN 'instructor' THEN 1 ELSE 2 END, ft.id ASC`
    )
    .all();
  res.json({ tiers });
});

router.put('/', (req: AuthRequest, res) => {
  const scopeType = req.body?.scope_type;
  const scopeId = scopeType === 'default' ? 0 : Number(req.body?.scope_id ?? 0);
  const tierName = typeof req.body?.tier_name === 'string' ? req.body.tier_name.trim() : 'Custom Fee Tier';
  const feePercent = Number(req.body?.fee_percent);

  if (!['default', 'instructor', 'course'].includes(scopeType)) {
    res.status(400).json({ error: 'Invalid scope_type' });
    return;
  }
  if (scopeType !== 'default' && scopeId <= 0) {
    res.status(400).json({ error: 'Please choose an instructor or course' });
    return;
  }
  if (Number.isNaN(feePercent) || feePercent < 0 || feePercent > 50) {
    res.status(400).json({ error: 'fee_percent must be between 0 and 50' });
    return;
  }

  db.prepare(
    `INSERT INTO admin_fee_tiers (scope_type, scope_id, tier_name, fee_percent, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(scope_type, scope_id)
     DO UPDATE SET tier_name = excluded.tier_name, fee_percent = excluded.fee_percent, updated_by = excluded.updated_by, updated_at = datetime('now')`
  ).run(scopeType, scopeId, tierName || 'Custom Fee Tier', feePercent, req.user!.name);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'FEE_TIER_UPDATED',
    targetType: scopeType,
    targetId: scopeId,
    details: { tier_name: tierName, fee_percent: feePercent },
  });

  res.json({ ok: true });
});

router.delete('/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT scope_type, scope_id FROM admin_fee_tiers WHERE id = ?').get(id) as
    | { scope_type: string; scope_id: number }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Fee tier not found' });
    return;
  }
  if (row.scope_type === 'default') {
    res.status(400).json({ error: 'Cannot delete the default platform fee tier' });
    return;
  }
  db.prepare('DELETE FROM admin_fee_tiers WHERE id = ?').run(id);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'FEE_TIER_REMOVED',
    targetType: row.scope_type,
    targetId: row.scope_id,
    details: { id },
  });
  res.json({ ok: true });
});

export default router;
