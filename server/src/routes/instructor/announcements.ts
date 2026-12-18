import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/cohorts/:id/announcements';
const fields = z.object({
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(5000),
  pinned: z.boolean().optional(),
}).strict();
const patch = fields.partial().refine(value => Object.keys(value).length > 0);
const validId = (id: string) => /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));

router.use(path, (req: AuthRequest, res, next) => {
  if (!validId(String(req.params.id))) {
    res.status(400).json({ error: 'Invalid cohort ID.' });
    return;
  }
  const owned = db.prepare(`
    SELECT 1 FROM cohorts ch JOIN courses c ON c.id = ch.course_id
    WHERE ch.id = ? AND c.instructor_id = ?
  `).get(Number(req.params.id), req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Cohort not found.' });
    return;
  }
  next();
});

router.param('announcementId', (_req, res, next, id) => {
  if (!validId(id)) {
    res.status(400).json({ error: 'Invalid announcement ID.' });
    return;
  }
  next();
});

router.get(path, (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM instructor_announcements WHERE cohort_id = ?
    ORDER BY pinned DESC, created_at DESC, id DESC
  `).all(Number(req.params.id));
  res.json({ announcements: rows.map(row => ({ ...row, pinned: !!row.pinned })) });
});

router.post(path, (req: AuthRequest, res) => {
  const parsed = fields.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a title (1-160 characters) and message (1-5000 characters).' });
    return;
  }
  const { title, message, pinned = false } = parsed.data;
  const row = db.prepare(`
    INSERT INTO instructor_announcements (cohort_id, instructor_id, title, message, pinned)
    VALUES (?, ?, ?, ?, ?) RETURNING *
  `).get(Number(req.params.id), req.user!.id, title, message, Number(pinned));
  res.status(201).json({ announcement: { ...row, pinned } });
});

router.patch(`${path}/:announcementId`, (req: AuthRequest, res) => {
  const parsed = patch.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid title, message or pin status.' });
    return;
  }
  const { title, message, pinned } = parsed.data;
  const row = db.prepare(`
    UPDATE instructor_announcements
    SET title = COALESCE(?, title), message = COALESCE(?, message), pinned = COALESCE(?, pinned)
    WHERE id = ? AND cohort_id = ? AND instructor_id = ? RETURNING *
  `).get(title ?? null, message ?? null, pinned === undefined ? null : Number(pinned),
    Number(req.params.announcementId), Number(req.params.id), req.user!.id);
  if (!row) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }
  res.json({ announcement: { ...row, pinned: !!row.pinned } });
});

router.delete(`${path}/:announcementId`, (req: AuthRequest, res) => {
  const result = db.prepare(`
    DELETE FROM instructor_announcements WHERE id = ? AND cohort_id = ? AND instructor_id = ?
  `).run(Number(req.params.announcementId), Number(req.params.id), req.user!.id);
  if (!result.changes) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }
  res.json({ ok: true });
});

export default router;
