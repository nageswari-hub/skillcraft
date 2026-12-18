import { randomBytes } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const create = z.object({
  cohortId: z.number().int().positive().safe(),
  campaignName: z.string().trim().min(1).max(120),
}).strict();
const change = z.object({ status: z.enum(['active', 'inactive']) }).strict();

const eligible = `c.is_draft = 0 AND ch.status IN ('active','upcoming')
  AND ch.end_date >= date('now')
  AND ch.capacity > (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = ch.id)`;
const links = `FROM instructor_campaign_links l
  JOIN cohorts ch ON ch.id = l.cohort_id
  JOIN courses c ON c.id = ch.course_id AND c.instructor_id = l.instructor_id`;

router.get('/campaign-links', (req: AuthRequest, res) => {
  const campaigns = db.prepare(`
    SELECT l.*, c.title AS course_title, ch.title AS cohort_title, (${eligible}) AS eligible
    ${links} WHERE l.instructor_id = ? ORDER BY l.id DESC
  `).all(req.user!.id).map(row => ({
    ...row, eligible: !!row.eligible,
    path: `/api/instructor/campaign-links/visit/${row.tracking_code}`,
    // Checkout stores discount codes only. Cohort totals cannot establish attribution.
    enrollments: null, conversionRate: null,
  }));
  const cohorts = db.prepare(`
    SELECT ch.id, c.title AS course_title, ch.title AS cohort_title, ch.start_date
    FROM cohorts ch JOIN courses c ON c.id = ch.course_id
    WHERE c.instructor_id = ? AND ${eligible} ORDER BY ch.start_date, ch.id
  `).all(req.user!.id);
  res.set('Cache-Control', 'no-store').json({ campaigns, cohorts });
});

router.post('/campaign-links', (req: AuthRequest, res) => {
  const parsed = create.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a cohort and enter a campaign name of 1-120 characters.' });
    return;
  }
  const { cohortId, campaignName } = parsed.data;
  const code = randomBytes(18).toString('hex');
  const row = db.prepare(`
    INSERT INTO instructor_campaign_links (instructor_id, cohort_id, campaign_name, tracking_code)
    SELECT c.instructor_id, ch.id, ?, ? FROM cohorts ch JOIN courses c ON c.id = ch.course_id
    WHERE ch.id = ? AND c.instructor_id = ? AND ${eligible} RETURNING *
  `).get(campaignName, code, cohortId, req.user!.id);
  if (!row) {
    res.status(404).json({ error: 'No eligible cohort found. Refresh the available cohorts.' });
    return;
  }
  res.status(201).json({ campaign: { ...row, path: `/api/instructor/campaign-links/visit/${code}` } });
});

router.patch('/campaign-links/:id', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = change.safeParse(req.body);
  if (!parsed.success || !/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid campaign ID or status.' });
    return;
  }
  const { status } = parsed.data;
  const row = db.prepare(`
    UPDATE instructor_campaign_links SET status = ?
    WHERE id = (SELECT l.id ${links} WHERE l.id = ? AND l.instructor_id = ?
      AND (? = 'inactive' OR (${eligible}))) RETURNING id, status
  `).get(status, id, req.user!.id, status);
  if (!row) {
    res.status(404).json({ error: 'Campaign unavailable or cohort no longer eligible.' });
    return;
  }
  res.json(row);
});

function escapeText(value: unknown) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Only the public landing page is registered before instructor authentication.
export function visitCampaign(req: Request, res: Response) {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' });
  const row = db.prepare(`
    SELECT l.id, ch.id AS cohort_id, c.title AS course, ch.title AS cohort, ch.start_date, ch.end_date
    ${links} WHERE l.tracking_code = ? AND l.status = 'active' AND ${eligible}
  `).get(String(req.params.code));
  if (!row) {
    res.status(404).type('text').send('This cohort link is unavailable.');
    return;
  }
  if (req.method === 'GET' && !/prefetch/i.test(req.get('Sec-Purpose') || req.get('Purpose') || '')) {
    db.prepare('UPDATE instructor_campaign_links SET clicks = clicks + 1 WHERE id = ?').run(row.id);
  }
  res.type('html').send(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>SkillCraft | Cohort</title>
    <style>body{margin:0;background:#f8fafc;color:#0f172a;font:16px/1.6 system-ui}
    main{margin:10vh auto;max-width:32rem;padding:2rem;background:white;border:1px solid #e2e8f0;border-radius:1rem;overflow-wrap:anywhere}
    strong{color:#4f46e5}a{display:inline-block;background:#4f46e5;color:white;padding:.7rem 1rem;border-radius:.7rem;text-decoration:none}</style>
    <main><strong>SkillCraft</strong><h1>${escapeText(row.course)}</h1>
    <h2>${escapeText(row.cohort)}</h2><p>${escapeText(row.start_date)} to ${escapeText(row.end_date)}</p>
    <p>Choose this cohort in the student dashboard to enroll.</p>
    <a href="/dashboard/student?cohortId=${Number(row.cohort_id)}">Open student dashboard</a></main></html>`);
}

export default router;
