import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();
const path = '/feedback-macros';
const fields = z.object({
  title: z.string().trim().min(1).max(100),
  feedback_text: z.string().trim().min(1).max(10000),
  category: z.string().trim().min(1).max(80),
}).strict();

router.get(path, (req: AuthRequest, res) => {
  const macros = db.prepare('SELECT * FROM instructor_feedback_macros WHERE instructor_id = ? ORDER BY id DESC')
    .all(req.user!.id);
  res.set('Cache-Control', 'no-store').json({ macros });
});

router.param('macroId', (_req, res, next, id) => {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    res.status(400).json({ error: 'Invalid snippet ID.' });
    return;
  }
  next();
});

router.post(path, save);
router.put(`${path}/:macroId`, save);

function save(req: AuthRequest, res: import('express').Response) {
  const input = fields.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: 'Provide a title, category and feedback within the allowed lengths.' });
    return;
  }
  const { title, feedback_text, category } = input.data;
  const create = req.method === 'POST';
  const macro = create
    ? db.prepare(`
        INSERT INTO instructor_feedback_macros (title, feedback_text, category, instructor_id)
        VALUES (?, ?, ?, ?) RETURNING *
      `).get(title, feedback_text, category, req.user!.id)
    : db.prepare(`
        UPDATE instructor_feedback_macros SET title = ?, feedback_text = ?, category = ?
        WHERE instructor_id = ? AND id = ? RETURNING *
      `).get(title, feedback_text, category, req.user!.id, Number(req.params.macroId));
  if (!macro) {
    res.status(404).json({ error: 'Snippet not found.' });
    return;
  }
  res.status(create ? 201 : 200).json({ macro });
}

router.delete(`${path}/:macroId`, (req: AuthRequest, res) => {
  const result = db.prepare('DELETE FROM instructor_feedback_macros WHERE instructor_id = ? AND id = ?')
    .run(req.user!.id, Number(req.params.macroId));
  if (!result.changes) {
    res.status(404).json({ error: 'Snippet not found.' });
    return;
  }
  res.json({ ok: true });
});

export default router;
