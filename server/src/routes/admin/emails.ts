import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

const TEMPLATES: Record<string, { subject: string; body: string }> = {
  enrollment_receipt: {
    subject: 'SkillCraft Enrollment Receipt',
    body: '<h2>Enrollment Confirmed</h2><p>Your cohort seat is reserved. Check your drip schedule in the Student Dashboard.</p>',
  },
  certificate_issued: {
    subject: 'Verifiable Cohort Certificate Issued',
    body: '<h2>Certificate Ready</h2><p>Your verifiable QR + PDF credential is now live in the SkillCraft registry.</p>',
  },
  payout_settled: {
    subject: 'Instructor Revenue Payout Settled',
    body: '<h2>Payout Completed</h2><p>Your cohort payout has been settled via your configured payout rail.</p>',
  },
};

router.get('/', (_req, res) => {
  const emails = db.prepare('SELECT * FROM admin_email_logs ORDER BY id DESC LIMIT 50').all();
  res.json({ emails, templates: Object.keys(TEMPLATES) });
});

router.post('/test', (req: AuthRequest, res) => {
  const recipient = typeof req.body?.recipient_email === 'string' ? req.body.recipient_email.trim() : '';
  const templateKey = typeof req.body?.template_key === 'string' ? req.body.template_key : 'enrollment_receipt';
  const tpl = TEMPLATES[templateKey] ?? TEMPLATES.enrollment_receipt;

  if (!recipient.includes('@')) {
    res.status(400).json({ error: 'Valid recipient_email is required' });
    return;
  }

  const info = db
    .prepare('INSERT INTO admin_email_logs (recipient_email, subject, template_key, body_html, status) VALUES (?, ?, ?, ?, ?)')
    .run(recipient, `[TEST] ${tpl.subject}`, templateKey, tpl.body, 'sent');

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'TEST_EMAIL_LOGGED',
    targetType: 'email',
    targetId: Number(info.lastInsertRowid),
    details: { recipient, template_key: templateKey },
  });

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

export default router;
