import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, requireRole('admin', 'instructor'), (_req, res) => {
  const promos = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
  res.json({ promos });
});

router.post('/validate', (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const priceCents = Number(req.body?.price_cents ?? 0);

  if (!code) {
    res.status(400).json({ valid: false, error: 'Enter a promo code' });
    return;
  }

  const promo = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(code) as
    | {
        id: number;
        code: string;
        discount_type: string;
        discount_value: number;
        max_uses: number;
        used_count: number;
        active: number;
        expires_at: string;
      }
    | undefined;

  const today = new Date().toISOString().slice(0, 10);
  if (!promo || !promo.active || promo.used_count >= promo.max_uses || promo.expires_at < today) {
    res.status(400).json({ valid: false, error: 'Promo code is invalid, inactive, or expired' });
    return;
  }

  const discountCents =
    promo.discount_type === 'percent'
      ? Math.round((priceCents * promo.discount_value) / 100)
      : Math.min(priceCents, promo.discount_value);

  res.json({
    valid: true,
    code: promo.code,
    discount_type: promo.discount_type,
    discount_value: promo.discount_value,
    discount_cents: discountCents,
    final_cents: Math.max(0, priceCents - discountCents),
  });
});

const createPromoSchema = z.object({
  code: z.string().min(3).max(24),
  discount_type: z.enum(['percent', 'fixed']),
  discount_value: z.number().int().min(1),
  max_uses: z.number().int().min(1).default(100),
  expires_at: z.string().min(8),
});

router.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const parsed = createPromoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid promo code payload' });
    return;
  }
  const d = parsed.data;
  const normalizedCode = d.code.trim().toUpperCase();
  const valueToStore = d.discount_type === 'fixed' ? d.discount_value * 100 : Math.min(100, d.discount_value);

  try {
    const info = db
      .prepare(
        'INSERT INTO promo_codes (code, discount_type, discount_value, max_uses, active, expires_at) VALUES (?, ?, ?, ?, 1, ?)'
      )
      .run(normalizedCode, d.discount_type, valueToStore, d.max_uses, d.expires_at);
    res.status(201).json({ id: Number(info.lastInsertRowid), code: normalizedCode });
  } catch {
    res.status(409).json({ error: 'Promo code already exists' });
  }
});

router.patch('/:id/toggle', requireAuth, requireRole('admin'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT active FROM promo_codes WHERE id = ?').get(id) as { active: number } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Promo not found' });
    return;
  }
  const next = row.active ? 0 : 1;
  db.prepare('UPDATE promo_codes SET active = ? WHERE id = ?').run(next, id);
  res.json({ ok: true, active: Boolean(next) });
});

export default router;
