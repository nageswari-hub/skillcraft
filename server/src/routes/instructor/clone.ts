import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

router.post('/courses/:id/clone', (req: AuthRequest, res, next) => {
  const sourceId = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(sourceId)) {
    res.status(400).json({ error: 'Invalid course ID.' });
    return;
  }

  const owner = req.user!.id;
  db.exec('BEGIN IMMEDIATE');
  try {
    // Only copy blueprint fields. The standard creation route also launches a cohort.
    const copy = db.prepare(`
      INSERT INTO courses (title, slug, category, level, description, instructor_id, thumbnail_color, is_draft)
      SELECT title || ' Copy', slug || '-copy-' || ?, category, level, description, ?, thumbnail_color, 1
      FROM courses WHERE id = ? AND instructor_id = ?
      RETURNING id, title
    `).get(randomUUID(), owner, sourceId, owner) as { id: number; title: string } | undefined;
    if (!copy) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    db.prepare(`
      INSERT INTO instructor_course_meta (course_id, syllabus, learning_outcomes, prerequisites)
      SELECT ?, syllabus, learning_outcomes, prerequisites FROM instructor_course_meta WHERE course_id = ?
    `).run(copy.id, sourceId);
    db.prepare(`
      INSERT INTO modules (course_id, sort_order, title, lesson_type, duration_min, unlock_day, summary, content_url)
      SELECT ?, sort_order, title, lesson_type, duration_min, unlock_day, summary, content_url
      FROM modules WHERE course_id = ? ORDER BY sort_order, id
    `).run(copy.id, sourceId);

    db.exec('COMMIT');
    res.status(201).json({ courseId: copy.id, title: copy.title, status: 'draft' });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

const draftDetails = z.object({
  title: z.string().trim().min(3),
  description: z.string().trim().min(10),
}).strict();

router.patch('/courses/:id/draft', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const details = draftDetails.safeParse(req.body);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id) || !details.success) {
    res.status(400).json({ error: 'Invalid draft, title or description.' });
    return;
  }
  const result = db.prepare(`
    UPDATE courses SET title = ?, description = ?
    WHERE id = ? AND instructor_id = ? AND is_draft = 1
  `).run(details.data.title, details.data.description, id, req.user!.id);
  if (!result.changes) {
    res.status(404).json({ error: 'Draft not found.' });
    return;
  }
  res.json({ ok: true });
});

export default router;
