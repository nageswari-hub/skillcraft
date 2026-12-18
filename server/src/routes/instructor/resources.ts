import { Router } from 'express';
import { resource, validId, invalid } from './validation.js';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/sessions/:id/resources';
router.use(path, (req: AuthRequest, res, next) => {
  if (!validId(String(req.params.id))) {
    invalid(res, 'Invalid session ID.');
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
    invalid(res, 'Invalid resource ID.');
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
    invalid(res, parsed.error);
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
    invalid(res, parsed.error);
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
