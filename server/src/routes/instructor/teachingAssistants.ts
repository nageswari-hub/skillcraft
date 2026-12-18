import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

// Bind the authenticated user ID. Resolve grants from the resource's course on every request.
export function courseAccess(permission: 'grading' | 'attendance' | 'management') {
  return `? IN (SELECT c.instructor_id UNION ALL
    SELECT ta.user_id FROM instructor_tas ta JOIN users delegate ON delegate.id = ta.user_id
    WHERE ta.course_id = c.id AND delegate.role = 'instructor'
      AND ta.invitation_status = 'accepted' AND json_extract(ta.permissions, '$.${permission}') = 1)`;
}

const router = Router();
const path = '/courses/:id/teaching-assistants';
const settings = z.object({
  assigned_role: z.enum(['Co-Instructor', 'Teaching Assistant']),
  permissions: z.object({
    grading: z.boolean(), attendance: z.boolean(), management: z.boolean(),
  }).strict(),
}).strict();
const invitation = settings.extend({ email: z.string().trim().max(254).email() });
const idSchema = z.string().regex(/^[1-9]\d*$/).transform(Number).refine(Number.isSafeInteger);

router.get('/teaching-invitations', (req: AuthRequest, res) => {
  const rows = db.prepare(`
    SELECT t.*, c.title, u.name FROM instructor_tas t JOIN courses c ON c.id = t.course_id
    JOIN users u ON u.id = c.instructor_id WHERE t.user_id = ? ORDER BY t.id DESC
  `).all(req.user!.id);
  res.json(rows.map(row => ({ ...row, permissions: JSON.parse(String(row.permissions)) })));
});

router.patch(path + '/:memberId/respond', (req: AuthRequest, res) => {
  const action = z.object({ accept: z.boolean() }).strict().safeParse(req.body);
  const course = idSchema.safeParse(req.params.id);
  const member = idSchema.safeParse(req.params.memberId);
  if (!action.success || !course.success || !member.success) {
    res.status(400).json({ error: 'Invalid invitation response.' });
    return;
  }
  const sql = action.data.accept ? "UPDATE instructor_tas SET invitation_status = 'accepted'" : 'DELETE FROM instructor_tas';
  const result = db.prepare(sql + " WHERE course_id = ? AND id = ? AND user_id = ? AND invitation_status = 'pending'")
    .run(course.data, member.data, req.user!.id);
  if (!result.changes) res.status(404).json({ error: 'Invitation no longer available.' });
  else res.json({ ok: true });
});

router.use(path, (req: AuthRequest, res, next) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: 'Invalid course ID.' });
    return;
  }
  if (!db.prepare('SELECT 1 FROM courses WHERE id = ? AND instructor_id = ?').get(id.data, req.user!.id)) {
    res.status(404).json({ error: 'Course not found.' });
    return;
  }
  next();
});

router.get(path, (req, res) => {
  const rows = db.prepare(`SELECT t.*, u.name, u.email FROM instructor_tas t JOIN users u ON u.id = t.user_id
    WHERE t.course_id = ? ORDER BY t.id DESC`).all(Number(req.params.id));
  res.json(rows.map(row => ({ ...row, permissions: JSON.parse(String(row.permissions)) })));
});

router.post(path, (req: AuthRequest, res) => {
  const input = invitation.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: 'Provide a valid email, role and permissions.' });
    return;
  }
  const { email, assigned_role, permissions } = input.data;
  const users = db.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE AND role = 'instructor'").all(email);
  if (users.length !== 1 || users[0].id === req.user!.id) {
    res.status(400).json({ error: 'Use another registered instructor account.' });
    return;
  }
  const result = db.prepare(`INSERT INTO instructor_tas (course_id, user_id, assigned_role, permissions)
    VALUES (?, ?, ?, ?) ON CONFLICT(course_id, user_id) DO NOTHING`)
    .run(Number(req.params.id), users[0].id, assigned_role, JSON.stringify(permissions));
  if (!result.changes) res.status(409).json({ error: 'This member is already invited or assigned.' });
  else res.status(201).json({ id: result.lastInsertRowid });
});

router.route(path + '/:memberId')
  .all((req, res, next) => {
    if (!idSchema.safeParse(req.params.memberId).success) res.status(400).json({ error: 'Invalid member ID.' });
    else next();
  })
  .patch((req, res) => {
    const input = settings.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: 'Invalid role or permissions.' });
      return;
    }
    const result = db.prepare('UPDATE instructor_tas SET assigned_role = ?, permissions = ? WHERE course_id = ? AND id = ?')
      .run(input.data.assigned_role, JSON.stringify(input.data.permissions), Number(req.params.id), Number(req.params.memberId));
    if (!result.changes) res.status(404).json({ error: 'Member not found.' });
    else res.json({ ok: true });
  })
  .delete((req, res) => {
    const result = db.prepare('DELETE FROM instructor_tas WHERE course_id = ? AND id = ?')
      .run(Number(req.params.id), Number(req.params.memberId));
    if (!result.changes) res.status(404).json({ error: 'Member not found.' });
    else res.json({ ok: true });
  });

export default router;
