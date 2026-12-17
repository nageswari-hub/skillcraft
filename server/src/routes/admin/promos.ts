import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/scopes', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.id as promo_id, p.code, p.discount_type, p.discount_value, p.active,
              COALESCE(s.scope_type, 'global') as scope_type,
              COALESCE(s.scope_id, 0) as scope_id,
              c.title as course_title,
              ch.title as cohort_title
       FROM promo_codes p
       LEFT JOIN admin_promo_scopes s ON s.promo_id = p.id
       LEFT JOIN courses c ON s.scope_type = 'course' AND c.id = s.scope_id
       LEFT JOIN cohorts ch ON s.scope_type = 'cohort' AND ch.id = s.scope_id
       ORDER BY p.id DESC`
    )
    .all();
  res.json({ scopes: rows });
});

router.put('/:promoId/scope', (req: AuthRequest, res) => {
  const promoId = Number(req.params.promoId);
  const scopeType = req.body?.scope_type;
  const scopeId = Number(req.body?.scope_id ?? 0);

  if (!['global', 'course', 'cohort'].includes(scopeType)) {
    res.status(400).json({ error: 'scope_type must be global, course, or cohort' });
    return;
  }
  if (scopeType !== 'global' && scopeId <= 0) {
    res.status(400).json({ error: 'Please select a target course or cohort' });
    return;
  }

  db.prepare(
    `INSERT INTO admin_promo_scopes (promo_id, scope_type, scope_id, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(promo_id)
     DO UPDATE SET scope_type = excluded.scope_type, scope_id = excluded.scope_id, updated_at = datetime('now')`
  ).run(promoId, scopeType, scopeType === 'global' ? 0 : scopeId);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'PROMO_SCOPE_UPDATED',
    targetType: 'promo_code',
    targetId: promoId,
    details: { scope_type: scopeType, scope_id: scopeId },
  });

  res.json({ ok: true });
});

router.post('/validate-scope', (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const cohortId = Number(req.body?.cohort_id ?? 0);
  const promo = db.prepare('SELECT id FROM promo_codes WHERE code = ?').get(code) as { id: number } | undefined;
  if (!promo) {
    res.status(404).json({ eligible: false, reason: 'Promo code not found' });
    return;
  }
  const scope = db
    .prepare('SELECT scope_type, scope_id FROM admin_promo_scopes WHERE promo_id = ?')
    .get(promo.id) as { scope_type: string; scope_id: number } | undefined;

  if (!scope || scope.scope_type === 'global') {
    res.json({ eligible: true, scope_type: 'global' });
    return;
  }
  if (scope.scope_type === 'cohort') {
    const ok = scope.scope_id === cohortId;
    res.json({ eligible: ok, scope_type: 'cohort', reason: ok ? undefined : 'Code restricted to another cohort' });
    return;
  }
  const cohort = db.prepare('SELECT course_id FROM cohorts WHERE id = ?').get(cohortId) as
    | { course_id: number }
    | undefined;
  const ok = Boolean(cohort && cohort.course_id === scope.scope_id);
  res.json({ eligible: ok, scope_type: 'course', reason: ok ? undefined : 'Code restricted to another course' });
});

router.post('/bulk', (req: AuthRequest, res) => {
  const prefix = (typeof req.body?.prefix === 'string' ? req.body.prefix : 'CRAFT')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10) || 'CRAFT';
  const count = Math.min(50, Math.max(1, Number(req.body?.count ?? 5)));
  const discountType = req.body?.discount_type === 'fixed' ? 'fixed' : 'percent';
  const rawVal = Math.max(1, Number(req.body?.discount_value ?? 20));
  const valueToStore = discountType === 'fixed' ? rawVal * 100 : Math.min(100, rawVal);
  const maxUses = Math.max(1, Number(req.body?.max_uses ?? 1));
  const expiresAt = typeof req.body?.expires_at === 'string' && req.body.expires_at ? req.body.expires_at : '2027-06-01';

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const insert = db.prepare(
    'INSERT OR IGNORE INTO promo_codes (code, discount_type, discount_value, max_uses, active, expires_at) VALUES (?, ?, ?, ?, 1, ?)'
  );

  const created: string[] = [];
  let attempts = 0;
  while (created.length < count && attempts < count * 5) {
    attempts++;
    let suffix = '';
    for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    const code = `${prefix}-${suffix}`;
    const info = insert.run(code, discountType, valueToStore, maxUses, expiresAt);
    if (Number(info.changes) > 0) created.push(code);
  }

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'PROMO_BULK_GENERATED',
    targetType: 'promo_code',
    targetId: prefix,
    details: { count: created.length, discount_type: discountType, discount_value: valueToStore },
  });

  const csv = [
    'code,discount_type,discount_value,max_uses,expires_at',
    ...created.map((c) => `${c},${discountType},${valueToStore},${maxUses},${expiresAt}`),
  ].join('\n');

  res.status(201).json({ codes: created, csv });
});

router.get('/:id/redemptions', (req, res) => {
  const promoId = Number(req.params.id);
  const promo = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(promoId) as
    | { id: number; code: string; discount_type: string; discount_value: number; used_count: number; max_uses: number }
    | undefined;
  if (!promo) {
    res.status(404).json({ error: 'Promo code not found' });
    return;
  }

  const redemptions = db
    .prepare(
      `SELECT e.id as enrollment_id, e.gross_cents, e.discount_cents, e.net_cents, e.enrolled_at,
              u.name as student_name, u.email as student_email,
              ch.title as cohort_title, c.title as course_title
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
       JOIN cohorts ch ON ch.id = e.cohort_id
       JOIN courses c ON c.id = ch.course_id
       WHERE e.promo_code = ?
       ORDER BY e.enrolled_at DESC`
    )
    .all(promo.code);

  res.json({ promo, redemptions });
});

export default router;
