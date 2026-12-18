import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/tax-profile';
const input = z.object({
  legalEntityName: z.string().trim().min(1).max(200),
  businessType: z.enum(['individual', 'business']),
  billingAddress: z.string().trim().min(5).max(500),
  country: z.string().trim().min(2).max(100),
  invoiceEmail: z.string().trim().email().max(254),
  taxRegistrationNumber: z.string().trim().max(64).regex(/^[a-zA-Z0-9][a-zA-Z0-9 .\/-]*$/)
    .refine(value => value.replace(/[^a-zA-Z0-9]/g, '').length >= 6).optional(),
}).strict();

// Never put the key in SQLite or the project directory. Production must supply a stable key.
function encryptionKey() {
  const configured = process.env.INSTRUCTOR_TAX_KEY;
  if (configured !== undefined || process.env.NODE_ENV === 'production') {
    if (!configured || !/^[a-fA-F0-9]{64}$/.test(configured)) throw new Error('Tax key unavailable');
    return Buffer.from(configured, 'hex');
  }
  const directory = join(homedir(), '.skillcraft');
  const file = join(directory, 'instructor-tax.key');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  try {
    writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const key = readFileSync(file);
  if (key.length !== 32) throw new Error('Invalid local key');
  return key;
}

function encrypt(owner: number, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(String(owner)));
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

function masked(owner: number, data: Uint8Array) {
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(String(owner)));
  decipher.setAuthTag(data.subarray(12, 28));
  const number = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
  return '**** ' + number.replace(/[^a-zA-Z0-9]/g, '').slice(-4);
}

function readProfile(owner: number) {
  const row = db.prepare(`
    SELECT legal_entity_name AS legalEntityName, business_type AS businessType,
           billing_address AS billingAddress, country, invoice_email AS invoiceEmail,
           tax_registration_encrypted AS encrypted
    FROM instructor_tax_profiles WHERE instructor_id = ?
  `).get(owner);
  if (!row) return null;
  const { encrypted, ...profile } = row;
  return { ...profile, maskedTaxNumber: masked(owner, encrypted as Uint8Array) };
}

router.get(path, (req: AuthRequest, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    res.json({ profile: readProfile(req.user!.id) });
  } catch {
    res.status(503).json({ error: 'Cannot read the tax profile. Check the server encryption key.' });
  }
});

router.put(path, (req: AuthRequest, res) => {
  res.set('Cache-Control', 'no-store');
  const parsed = input.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Check the entity, address, country, invoice email and tax registration format.' });
    return;
  }
  const owner = req.user!.id;
  const { legalEntityName, businessType, billingAddress, country, invoiceEmail, taxRegistrationNumber } = parsed.data;
  try {
    const existing = readProfile(owner);
    if (!taxRegistrationNumber && !existing) {
      res.status(400).json({ error: 'A tax registration number is required for a new profile.' });
      return;
    }
    const values = [legalEntityName, businessType, billingAddress, country, invoiceEmail];
    if (taxRegistrationNumber) {
      db.prepare(`
        INSERT INTO instructor_tax_profiles (legal_entity_name, business_type, billing_address, country,
          invoice_email, instructor_id, tax_registration_encrypted)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(instructor_id) DO UPDATE SET legal_entity_name = excluded.legal_entity_name,
          business_type = excluded.business_type, billing_address = excluded.billing_address,
          country = excluded.country, invoice_email = excluded.invoice_email,
          tax_registration_encrypted = excluded.tax_registration_encrypted, updated_at = CURRENT_TIMESTAMP
      `).run(...values, owner, encrypt(owner, taxRegistrationNumber));
    } else {
      db.prepare(`
        UPDATE instructor_tax_profiles SET legal_entity_name = ?, business_type = ?, billing_address = ?,
          country = ?, invoice_email = ?, updated_at = CURRENT_TIMESTAMP WHERE instructor_id = ?
      `).run(...values, owner);
    }
    res.json({ profile: readProfile(owner) });
  } catch {
    // Do not forward sensitive request or database details to application logs.
    res.status(503).json({ error: 'Could not save the tax profile securely. Check the server configuration.' });
  }
});

export default router;
