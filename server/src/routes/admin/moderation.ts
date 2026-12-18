import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const reports =
    status === 'open'
      ? db.prepare("SELECT * FROM admin_moderation_reports WHERE status = 'open' ORDER BY id DESC").all()
      : db
          .prepare(
            "SELECT * FROM admin_moderation_reports ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC"
          )
          .all();
  res.json({ reports });
});

router.post('/', (req: AuthRequest, res) => {
  const contentType = req.body?.content_type;
  const contentId = String(req.body?.content_id ?? '').trim();
  const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt.trim() : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!['comment', 'peer_review', 'submission', 'announcement'].includes(contentType) || !contentId || !excerpt || !reason) {
    res.status(400).json({ error: 'content_type, content_id, excerpt, and reason are required' });
    return;
  }

  const info = db
    .prepare(
      'INSERT INTO admin_moderation_reports (content_type, content_id, excerpt, reporter_name, reason) VALUES (?, ?, ?, ?, ?)'
    )
    .run(contentType, contentId, excerpt, req.user!.name, reason);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.patch('/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status;
  const resolutionNote = typeof req.body?.resolution_note === 'string' ? req.body.resolution_note.trim() : '';

  if (!['hidden', 'dismissed'].includes(status)) {
    res.status(400).json({ error: 'status must be hidden or dismissed' });
    return;
  }

  const info = db
    .prepare(
      `UPDATE admin_moderation_reports
       SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = datetime('now')
       WHERE id = ?`
    )
    .run(status, resolutionNote || `Marked ${status}`, req.user!.name, id);

  if (Number(info.changes) === 0) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: status === 'hidden' ? 'MODERATION_CONTENT_HIDDEN' : 'MODERATION_REPORT_DISMISSED',
    targetType: 'moderation_report',
    targetId: id,
    details: { resolution_note: resolutionNote },
  });

  res.json({ ok: true, status });
});

export default router;
