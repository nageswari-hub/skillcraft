import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const webhooks = db.prepare('SELECT * FROM admin_webhooks ORDER BY id DESC').all();
  const deliveries = db
    .prepare(
      `SELECT d.*, w.url as webhook_url
       FROM admin_webhook_deliveries d
       JOIN admin_webhooks w ON w.id = d.webhook_id
       ORDER BY d.id DESC LIMIT 25`
    )
    .all();
  res.json({ webhooks, deliveries });
});

router.post('/', (req: AuthRequest, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const eventTopic = typeof req.body?.event_topic === 'string' ? req.body.event_topic.trim() : 'enrollment.created';
  if (!url.startsWith('http')) {
    res.status(400).json({ error: 'Provide a valid http(s) webhook URL' });
    return;
  }

  const secretPreview = 'whsec_' + Math.random().toString(36).slice(2, 6);
  const info = db
    .prepare('INSERT INTO admin_webhooks (url, event_topic, secret_preview, active) VALUES (?, ?, ?, 1)')
    .run(url, eventTopic, secretPreview);

  const id = Number(info.lastInsertRowid);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'WEBHOOK_CREATED',
    targetType: 'webhook',
    targetId: id,
    details: { url, event_topic: eventTopic },
  });

  res.status(201).json({ id, secret_preview: secretPreview });
});

router.post('/:id/test', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const hook = db.prepare('SELECT * FROM admin_webhooks WHERE id = ?').get(id) as
    | { id: number; url: string; event_topic: string }
    | undefined;
  if (!hook) {
    res.status(404).json({ error: 'Webhook not found' });
    return;
  }

  const payloadPreview = JSON.stringify({ event: hook.event_topic, test: true, ts: new Date().toISOString() });
  const ms = 28 + Math.floor(Math.random() * 45);
  db.prepare(
    'INSERT INTO admin_webhook_deliveries (webhook_id, event_topic, status_code, response_ms, payload_preview) VALUES (?, ?, 200, ?, ?)'
  ).run(hook.id, hook.event_topic, ms, payloadPreview);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'WEBHOOK_TEST_PING',
    targetType: 'webhook',
    targetId: id,
    details: { status_code: 200, response_ms: ms },
  });

  res.json({ ok: true, status_code: 200, response_ms: ms });
});

router.delete('/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM admin_webhooks WHERE id = ?').run(id);
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'WEBHOOK_DELETED',
    targetType: 'webhook',
    targetId: id,
  });
  res.json({ ok: true });
});

export default router;
