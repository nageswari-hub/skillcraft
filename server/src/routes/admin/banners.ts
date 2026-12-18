import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const banners = db.prepare('SELECT * FROM admin_banners ORDER BY active DESC, id DESC').all();
  res.json({ banners });
});

router.post('/', (req: AuthRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const severity = ['info', 'warning', 'maintenance'].includes(req.body?.severity) ? req.body.severity : 'info';
  const ctaLabel = typeof req.body?.cta_label === 'string' ? req.body.cta_label.trim() : '';

  if (!title || !message) {
    res.status(400).json({ error: 'title and message are required' });
    return;
  }

  const info = db
    .prepare('INSERT INTO admin_banners (title, message, severity, active, cta_label, created_by) VALUES (?, ?, ?, 1, ?, ?)')
    .run(title, message, severity, ctaLabel, req.user!.name);

  const id = Number(info.lastInsertRowid);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'BANNER_CREATED',
    targetType: 'banner',
    targetId: id,
    details: { title, severity },
  });

  res.status(201).json({ id });
});

router.patch('/:id/toggle', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT active FROM admin_banners WHERE id = ?').get(id) as { active: number } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Banner not found' });
    return;
  }
  const next = row.active ? 0 : 1;
  db.prepare('UPDATE admin_banners SET active = ? WHERE id = ?').run(next, id);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: next ? 'BANNER_ACTIVATED' : 'BANNER_PAUSED',
    targetType: 'banner',
    targetId: id,
  });
  res.json({ ok: true, active: Boolean(next) });
});

router.delete('/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM admin_banners WHERE id = ?').run(id);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'BANNER_DELETED',
    targetType: 'banner',
    targetId: id,
  });
  res.json({ ok: true });
});

export default router;
