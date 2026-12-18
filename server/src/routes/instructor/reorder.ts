import { Router } from 'express';
import { z } from 'zod';
import { courseAccess } from './teachingAssistants.js';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const changes = z.object({
  moduleIds: z.array(z.number().int().positive().safe()).min(1).optional(),
  shiftDays: z.number().int().min(-180).max(180).optional(),
}).strict().refine(({ moduleIds, shiftDays }) => moduleIds || shiftDays);

router.patch('/courses/:id/reorder', (req: AuthRequest, res, next) => {
  const courseId = Number(req.params.id);
  const input = changes.safeParse(req.body);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(courseId) || !input.success) {
    res.status(400).json({ error: 'Provide a valid course ID and module order or whole-day shift.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const owned = db.prepare(`SELECT 1 FROM courses c WHERE c.id = ? AND ${courseAccess('management')}`)
      .get(courseId, req.user!.id);
    if (!owned) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Course not found.' });
      return;
    }

    const rows = db.prepare('SELECT id, sort_order, unlock_day FROM modules WHERE course_id = ? ORDER BY sort_order, id')
      .all(courseId) as { id: number; sort_order: number; unlock_day: number }[];
    const byId = new Map(rows.map(row => [row.id, row]));
    const { moduleIds, shiftDays = 0 } = input.data;
    const order = moduleIds ?? rows.map(row => row.id);
    if (!rows.length || order.length !== rows.length || new Set(order).size !== rows.length ||
        order.some(id => !byId.has(id))) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'Include every module in this course exactly once.' });
      return;
    }
    if (rows.some(row => row.unlock_day + shiftDays < 0 || row.unlock_day + shiftDays > 180)) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: 'All unlock days must stay between 0 and 180.' });
      return;
    }

    const update = db.prepare('UPDATE modules SET sort_order = ?, unlock_day = ? WHERE id = ? AND course_id = ?');
    order.forEach((id, index) => {
      const row = byId.get(id)!;
      update.run(moduleIds ? index + 1 : row.sort_order, row.unlock_day + shiftDays, id, courseId);
    });
    db.exec('COMMIT');
    res.json({ ok: true });
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    next(error);
  }
});

export default router;
