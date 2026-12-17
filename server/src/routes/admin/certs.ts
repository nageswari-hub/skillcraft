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

export default router;
