import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const flags = db.prepare('SELECT * FROM admin_feature_flags ORDER BY id ASC').all();
  res.json({ flags });
});

router.patch('/:id/toggle', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const flag = db.prepare('SELECT id, flag_key, enabled FROM admin_feature_flags WHERE id = ?').get(id) as
    | { id: number; flag_key: string; enabled: number }
    | undefined;
  if (!flag) {
    res.status(404).json({ error: 'Feature flag not found' });
    return;
  }

  const next = flag.enabled ? 0 : 1;
  db.prepare("UPDATE admin_feature_flags SET enabled = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?").run(
    next,
    req.user!.name,
    id
  );

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'FEATURE_FLAG_TOGGLED',
    targetType: 'feature_flag',
    targetId: flag.flag_key,
    details: { enabled: Boolean(next) },
  });

  res.json({ ok: true, enabled: Boolean(next) });
});

export default router;
