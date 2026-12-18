import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

const walletSchema = z.object({
  codes: z.array(z.string().trim().toUpperCase().min(1).max(64)).max(20),
}).strict().superRefine(({ codes }, context) => {
  if (new Set(codes).size !== codes.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['codes'], message: 'Promo codes must be unique' });
  }
});

function getOrCreateReferral(studentId: number) {
  const findReferral = db.prepare(
    'SELECT referral_code, saved_promo_codes FROM student_referrals WHERE student_id = ?'
  );
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = findReferral.get(studentId) as
      | { referral_code: string; saved_promo_codes: string }
      | undefined;
    if (existing) return existing;

    const code = `SKILL-${randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare(
      'INSERT OR IGNORE INTO student_referrals (student_id, referral_code) VALUES (?, ?)'
    ).run(studentId, code);
  }
  throw new Error('Unable to generate a unique referral code');
}

router.get('/', (req: AuthRequest, res) => {
  const referral = getOrCreateReferral(req.user!.id);
  const savedPromoCodes = z.array(z.string()).parse(JSON.parse(referral.saved_promo_codes));
  res.json({ referral_code: referral.referral_code, saved_promo_codes: savedPromoCodes });
});

router.put('/wallet', (req: AuthRequest, res) => {
  const parsed = walletSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid promo wallet' });
    return;
  }

  const { codes } = parsed.data;
  if (codes.length > 0) {
    const placeholders = codes.map(() => '?').join(', ');
    const activeCodes = db
      .prepare(
        `SELECT code FROM promo_codes
         WHERE code IN (${placeholders}) AND active = 1 AND used_count < max_uses
           AND expires_at >= date('now')`
      )
      .all(...codes) as Array<{ code: string }>;
    if (activeCodes.length !== codes.length) {
      res.status(400).json({ error: 'One or more promo codes are unavailable' });
      return;
    }
  }

  const referral = getOrCreateReferral(req.user!.id);
  db.prepare(
    `UPDATE student_referrals
     SET saved_promo_codes = ?, updated_at = datetime('now')
     WHERE student_id = ?`
  ).run(JSON.stringify(codes), req.user!.id);
  res.json({ referral_code: referral.referral_code, saved_promo_codes: codes });
});

export default router;
