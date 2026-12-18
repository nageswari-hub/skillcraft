import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/payout-methods';

// Accept only opaque provider object IDs, never routing numbers, API keys or credentials.
const input = z.union([
  z.object({
    method: z.literal('ach'),
    providerReference: z.string().trim().regex(/^ba_(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{8,64}$/),
    last4: z.string().regex(/^\d{4}$/),
  }).strict(),
  z.object({
    method: z.literal('stripe'),
    providerReference: z.string().trim().regex(/^acct_(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{8,64}$/),
  }).strict(),
  z.object({ method: z.enum(['ach', 'stripe']), preferred: z.literal(true) }).strict(),
]);

function methods(owner: number) {
  return db.prepare(`
    SELECT method, masked_account AS maskedAccount, preferred,
           verification_status AS verificationStatus, updated_at AS updatedAt
    FROM instructor_payout_methods WHERE instructor_id = ? ORDER BY method
  `).all(owner).map(row => ({ ...row, preferred: !!row.preferred }));
}

router.get(path, (req: AuthRequest, res) => {
  res.set('Cache-Control', 'no-store').json({ methods: methods(req.user!.id) });
});

router.put(path, (req: AuthRequest, res, next) => {
  const parsed = input.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid provider ID and, for ACH, exactly four account ending digits.' });
    return;
  }
  const owner = req.user!.id;
  const data = parsed.data;
  db.exec('BEGIN IMMEDIATE');
  try {
    if ('preferred' in data) {
      db.prepare(`
        UPDATE instructor_payout_methods SET preferred = 0, updated_at = CURRENT_TIMESTAMP
        WHERE instructor_id = ? AND preferred = 1
      `).run(owner);
      const result = db.prepare(`
        UPDATE instructor_payout_methods SET preferred = 1, updated_at = CURRENT_TIMESTAMP
        WHERE instructor_id = ? AND method = ?
      `).run(owner, data.method);
      if (!result.changes) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Configure this payout method first.' });
        return;
      }
    } else {
      const masked = data.method === 'ach' ? '**** ' + data.last4 : 'acct_****' + data.providerReference.slice(-4);
      db.prepare(`
        INSERT INTO instructor_payout_methods (instructor_id, method, provider_reference, masked_account)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(instructor_id, method) DO UPDATE SET
          provider_reference = excluded.provider_reference, masked_account = excluded.masked_account,
          verification_status = 'unverified', updated_at = CURRENT_TIMESTAMP
        WHERE provider_reference <> excluded.provider_reference OR masked_account <> excluded.masked_account
      `).run(owner, data.method, data.providerReference, masked);
    }
    const saved = methods(owner);
    db.exec('COMMIT');
    res.set('Cache-Control', 'no-store').json({ methods: saved });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

export default router;
