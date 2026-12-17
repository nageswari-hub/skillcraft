import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/sessions/:id/resources';
const resource = z.object({
  title: z.string().trim().min(1).max(200),
  resource_type: z.enum(['recording', 'slides']),
  url: z.string().trim().max(4096).url(),
}).strict().refine(data => {
  try {
    const url = new URL(data.url);
    return /^https?:\/\/[^\s/]/i.test(data.url) && !/\s/.test(data.url) &&
      !url.username && !url.password &&
      (data.resource_type === 'recording' || /\.pdf$/i.test(url.pathname));
  } catch {
    return false;
  }
}, 'Use an HTTP or HTTPS link without credentials. Slide links must end in .pdf before any query string.');

function validId(value: string) {
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

router.use(path, (req: AuthRequest, res, next) => {
  if (!validId(String(req.params.id))) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  const owned = db.prepare(`
    SELECT 1 FROM live_sessions s
    JOIN cohorts ch ON ch.id = s.cohort_id
    JOIN courses c ON c.id = ch.course_id
    WHERE s.id = ? AND c.instructor_id = ?
  `).get(Number(req.params.id), req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  next();
});

router.param('resourceId', (_req, res, next, id) => {
  if (!validId(id)) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }
  next();
});

router.get(path, (req, res) => {
  const resources = db.prepare('SELECT * FROM instructor_session_resources WHERE session_id = ? ORDER BY id DESC')
    .all(Number(req.params.id));
  res.json({ resources });
});

router.post(path, (req, res) => {
  const parsed = resource.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { title, resource_type, url } = parsed.data;
  const row = db.prepare(`
    INSERT INTO instructor_session_resources (session_id, title, resource_type, url)
    VALUES (?, ?, ?, ?) RETURNING *
  `).get(Number(req.params.id), title, resource_type, url);
  res.status(201).json({ resource: row });
});

router.put(`${path}/:resourceId`, (req, res) => {
  const parsed = resource.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0].message });
    return;
  }
  const { title, resource_type, url } = parsed.data;
  const row = db.prepare(`
    UPDATE instructor_session_resources SET title = ?, resource_type = ?, url = ?
    WHERE id = ? AND session_id = ? RETURNING *
  `).get(title, resource_type, url, Number(req.params.resourceId), Number(req.params.id));
  if (!row) {
    res.status(404).json({ error: 'Resource not found.' });
    return;
  }
  res.json({ resource: row });
});

router.delete(`${path}/:resourceId`, (req, res) => {
  const result = db.prepare('DELETE FROM instructor_session_resources WHERE id = ? AND session_id = ?')
    .run(Number(req.params.resourceId), Number(req.params.id));
  if (!result.changes) {
    res.status(404).json({ error: 'Resource not found.' });
    return;
  }
  res.json({ ok: true });
});

export default router;
