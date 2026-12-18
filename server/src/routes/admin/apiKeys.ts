import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const keys = db
    .prepare(
      'SELECT id, label, key_prefix, scopes, active, created_by, created_at, revoked_at FROM admin_api_keys ORDER BY id DESC'
    )
    .all();
  res.json({ keys });
});

router.post('/', (req: AuthRequest, res) => {
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  const scopes = typeof req.body?.scopes === 'string' ? req.body.scopes.trim() : 'read:analytics';
  if (!label) {
    res.status(400).json({ error: 'API key label is required' });
    return;
  }

  const rawSecret = `sk_sc_${crypto.randomBytes(16).toString('hex')}`;
  const keyPrefix = rawSecret.slice(0, 12);
  const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');

  const info = db
    .prepare('INSERT INTO admin_api_keys (label, key_prefix, key_hash, scopes, active, created_by) VALUES (?, ?, ?, ?, 1, ?)')
    .run(label, keyPrefix, keyHash, scopes, req.user!.name);

  const id = Number(info.lastInsertRowid);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'API_KEY_CREATED',
    targetType: 'api_key',
    targetId: id,
    details: { label, key_prefix: keyPrefix, scopes },
  });

  res.status(201).json({ id, key_prefix: keyPrefix, secret: rawSecret });
});

router.patch('/:id/revoke', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const info = db
    .prepare("UPDATE admin_api_keys SET active = 0, revoked_at = datetime('now') WHERE id = ? AND active = 1")
    .run(id);
  if (Number(info.changes) === 0) {
    res.status(404).json({ error: 'Active API key not found' });
    return;
  }
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'API_KEY_REVOKED',
    targetType: 'api_key',
    targetId: id,
  });
  res.json({ ok: true });
});

export default router;
