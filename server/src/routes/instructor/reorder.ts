import { Router } from 'express';
import { changes, validId, invalid } from './validation.js';
import { courseAccess } from './teachingAssistants.js';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
router.patch('/courses/:id/reorder', (req: AuthRequest, res, next) => {
  const courseId = Number(req.params.id);
  const input = changes.safeParse(req.body);
  if (!validId(req.params.id)) {
    invalid(res, 'Invalid course ID.');
    return;
  }

  if (!input.success) {
    invalid(res, input.error);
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
      invalid(res, 'Include every module in this course exactly once.', 'moduleIds');
      return;
    }
    if (rows.some(row => row.unlock_day + shiftDays < 0 || row.unlock_day + shiftDays > 180)) {
      db.exec('ROLLBACK');
      invalid(res, 'All unlock days must stay between 0 and 180.', 'shiftDays');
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
