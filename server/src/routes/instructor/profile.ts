import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

function link(domain?: string) {
  return z.string().trim().max(2048).refine(value => {
    if (!value) return true;
    if (!/^https?:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return false;
    try {
      const url = new URL(value);
      return !url.username && !url.password && (!domain ||
        (url.hostname === domain || url.hostname === 'www.' + domain) && !url.port);
    } catch {
      return false;
    }
  }, 'Use a valid HTTP or HTTPS URL' + (domain ? ' on ' + domain : '') + '.');
}

const profile = z.object({
  bio: z.string().trim().max(2000),
  headline: z.string().trim().max(150),
  expertise: z.string().trim().max(500),
  qualifications: z.string().trim().max(1000),
  certifications: z.array(z.string().trim().min(1).max(160)).max(20),
  linkedin: link('linkedin.com'),
  github: link('github.com'),
  portfolio: link(),
}).strict();

function readProfile(id: number) {
  const row = db.prepare(`
    SELECT u.name, COALESCE(u.bio, '') bio, COALESCE(p.headline, '') headline,
      COALESCE(p.expertise, '') expertise, COALESCE(p.qualifications, '') qualifications,
      COALESCE(p.certifications, '[]') certifications, COALESCE(p.linkedin, '') linkedin,
      COALESCE(p.github, '') github, COALESCE(p.portfolio, '') portfolio
    FROM users u LEFT JOIN instructor_public_profiles p ON p.instructor_id = u.id
    WHERE u.id = ? AND u.role = 'instructor'
  `).get(id);
  return row && { ...row, certifications: JSON.parse(String(row.certifications)) };
}

router.get('/', (req: AuthRequest, res) => {
  const data = readProfile(req.user!.id);
  if (!data) res.status(404).json({ error: 'Instructor not found.' });
  else res.json(data);
});

router.put('/', (req: AuthRequest, res) => {
  const parsed = profile.safeParse(req.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    res.status(400).json({ error: [issue.path.join('.'), issue.message].filter(Boolean).join(': ') });
    return;
  }
  const id = req.user!.id;
  const p = parsed.data;
  db.exec('BEGIN IMMEDIATE');
  try {
    // Course listings use users.bio. Keep that field and the public card in sync.
    const result = db.prepare("UPDATE users SET bio = ? WHERE id = ? AND role = 'instructor'").run(p.bio, id);
    if (!result.changes) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Instructor not found.' });
      return;
    }
    db.prepare(`
      INSERT INTO instructor_public_profiles
        (instructor_id, headline, expertise, qualifications, certifications, linkedin, github, portfolio)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(instructor_id) DO UPDATE SET
        headline = excluded.headline, expertise = excluded.expertise, qualifications = excluded.qualifications,
        certifications = excluded.certifications, linkedin = excluded.linkedin,
        github = excluded.github, portfolio = excluded.portfolio
    `).run(id, p.headline, p.expertise, p.qualifications, JSON.stringify(p.certifications), p.linkedin, p.github, p.portfolio);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json(readProfile(id));
});

export default router;
