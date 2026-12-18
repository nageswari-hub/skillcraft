import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const guardrails = db.prepare('SELECT * FROM admin_guardrails WHERE id = 1').get() as {
    min_price_cents: number;
    max_price_cents: number;
    min_capacity: number;
    max_capacity: number;
    max_discount_percent: number;
  };

  const violations = db
    .prepare(
      `SELECT ch.id as cohort_id, ch.title as cohort_title, c.title as course_title, ch.price_cents, ch.capacity
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       WHERE ch.price_cents < ? OR ch.price_cents > ? OR ch.capacity < ? OR ch.capacity > ?`
    )
    .all(guardrails.min_price_cents, guardrails.max_price_cents, guardrails.min_capacity, guardrails.max_capacity);

  res.json({ guardrails, violations });
});

router.put('/', (req: AuthRequest, res) => {
  const minPrice = Math.max(0, Math.round(Number(req.body?.min_price_dollars ?? 49) * 100));
  const maxPrice = Math.max(minPrice, Math.round(Number(req.body?.max_price_dollars ?? 2500) * 100));
  const minCap = Math.max(1, Number(req.body?.min_capacity ?? 10));
  const maxCap = Math.max(minCap, Number(req.body?.max_capacity ?? 100));
  const maxDisc = Math.min(100, Math.max(1, Number(req.body?.max_discount_percent ?? 50)));

  db.prepare(
    `UPDATE admin_guardrails
     SET min_price_cents = ?, max_price_cents = ?, min_capacity = ?, max_capacity = ?, max_discount_percent = ?, updated_by = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(minPrice, maxPrice, minCap, maxCap, maxDisc, req.user!.name);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'GUARDRAILS_UPDATED',
    targetType: 'guardrails',
    targetId: '1',
    details: { minPrice, maxPrice, minCap, maxCap, maxDisc },
  });

  res.json({ ok: true });
});

export default router;
