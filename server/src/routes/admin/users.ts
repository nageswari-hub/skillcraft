import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.avatar_initials, u.created_at,
              (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) as enrollments_count,
              (SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id) as courses_count,
              COALESCE(s.suspended, 0) as suspended,
              COALESCE(s.reason, '') as suspension_reason
       FROM users u
       LEFT JOIN admin_user_status s ON s.user_id = u.id
       ORDER BY u.id ASC`
    )
    .all();
  res.json({ users });
});

router.patch('/:id/role-status', (req: AuthRequest, res) => {
  const targetId = Number(req.params.id);
  const role = req.body?.role;
  const suspended = req.body?.suspended;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (targetId === req.user!.id && suspended === true) {
    res.status(400).json({ error: 'You cannot suspend your own active admin account' });
    return;
  }

  if (role !== undefined) {
    if (!['student', 'instructor', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
  }

  if (suspended !== undefined) {
    const suspInt = suspended ? 1 : 0;
    db.prepare(
      `INSERT INTO admin_user_status (user_id, suspended, reason, updated_by, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id)
       DO UPDATE SET suspended = excluded.suspended, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = datetime('now')`
    ).run(targetId, suspInt, reason, req.user!.name);
  }

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'USER_ROLE_STATUS_UPDATED',
    targetType: 'user',
    targetId,
    details: { role, suspended, reason },
  });

  res.json({ ok: true });
});

export default router;
