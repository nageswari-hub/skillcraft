import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/branding', (_req, res) => {
  const branding = db.prepare('SELECT * FROM admin_cert_branding WHERE id = 1').get();
  res.json({ branding });
});

router.put('/branding', (req: AuthRequest, res) => {
  const issuerTitle = typeof req.body?.issuer_title === 'string' ? req.body.issuer_title.trim() : '';
  const signatoryName = typeof req.body?.signatory_name === 'string' ? req.body.signatory_name.trim() : '';
  const signatoryRole = typeof req.body?.signatory_role === 'string' ? req.body.signatory_role.trim() : '';
  const accentHex = typeof req.body?.accent_hex === 'string' ? req.body.accent_hex.trim() : '#4f46e5';
  const sealText = typeof req.body?.seal_text === 'string' ? req.body.seal_text.trim() : '';

  if (!issuerTitle || !signatoryName || !signatoryRole) {
    res.status(400).json({ error: 'issuer_title, signatory_name, and signatory_role are required' });
    return;
  }

  db.prepare(
    `UPDATE admin_cert_branding
     SET issuer_title = ?, signatory_name = ?, signatory_role = ?, accent_hex = ?, seal_text = ?, updated_by = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(issuerTitle, signatoryName, signatoryRole, accentHex || '#4f46e5', sealText || 'VERIFIED CREDENTIAL', req.user!.name);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'CERT_BRANDING_UPDATED',
    targetType: 'certificate_template',
    targetId: 'default',
    details: { issuer_title: issuerTitle, signatory_name: signatoryName, accent_hex: accentHex },
  });

  const branding = db.prepare('SELECT * FROM admin_cert_branding WHERE id = 1').get();
  res.json({ branding });
});

router.get('/events', (_req, res) => {
  const events = db.prepare('SELECT * FROM admin_cert_events ORDER BY id DESC LIMIT 100').all();
  res.json({ events });
});

router.patch('/:certCode/status', (req: AuthRequest, res) => {
  const certCode = String(req.params.certCode).trim().toUpperCase();
  const status = req.body?.status;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!['valid', 'revoked'].includes(status)) {
    res.status(400).json({ error: 'status must be valid or revoked' });
    return;
  }
  if (!reason) {
    res.status(400).json({ error: 'A reason is required to revoke or reinstate a certificate' });
    return;
  }

  const info = db.prepare('UPDATE certificates SET status = ? WHERE cert_code = ?').run(status, certCode);
  if (Number(info.changes) === 0) {
    res.status(404).json({ error: 'Certificate not found' });
    return;
  }

  const actionLabel = status === 'revoked' ? 'revoked' : 'reinstated';
  db.prepare('INSERT INTO admin_cert_events (cert_code, action, reason, actor_name) VALUES (?, ?, ?, ?)').run(
    certCode,
    actionLabel,
    reason,
    req.user!.name
  );

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: status === 'revoked' ? 'CERT_REVOKED' : 'CERT_REINSTATED',
    targetType: 'certificate',
    targetId: certCode,
    details: { reason },
  });

  res.json({ ok: true, status });
});

export default router;
