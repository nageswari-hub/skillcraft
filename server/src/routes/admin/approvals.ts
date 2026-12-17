import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

router.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id as course_id, c.title, c.category, c.level, u.name as instructor_name,
              (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as module_count,
              (SELECT COUNT(*) FROM cohorts ch WHERE ch.course_id = c.id) as cohort_count,
              COALESCE(a.status, 'pending') as status,
              COALESCE(a.reviewer_notes, '') as reviewer_notes,
              COALESCE(a.reviewed_by, '') as reviewed_by,
              a.reviewed_at
       FROM courses c
       JOIN users u ON u.id = c.instructor_id
       LEFT JOIN admin_course_approvals a ON a.course_id = c.id
       ORDER BY CASE COALESCE(a.status, 'pending') WHEN 'pending' THEN 0 WHEN 'changes_requested' THEN 1 ELSE 2 END, c.id ASC`
    )
    .all();
  res.json({ approvals: rows });
});

router.patch('/:courseId', (req: AuthRequest, res) => {
  const courseId = Number(req.params.courseId);
  const status = req.body?.status;
  const notes = typeof req.body?.reviewer_notes === 'string' ? req.body.reviewer_notes.trim() : '';

  if (!['pending', 'approved', 'changes_requested'].includes(status)) {
    res.status(400).json({ error: 'Invalid approval status' });
    return;
  }

  db.prepare(
    `INSERT INTO admin_course_approvals (course_id, status, reviewer_notes, reviewed_by, reviewed_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(course_id)
     DO UPDATE SET status = excluded.status, reviewer_notes = excluded.reviewer_notes, reviewed_by = excluded.reviewed_by, reviewed_at = datetime('now')`
  ).run(courseId, status, notes, req.user!.name);

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: `COURSE_${status.toUpperCase()}`,
    targetType: 'course',
    targetId: courseId,
    details: { notes },
  });

  res.json({ ok: true, status });
});

export default router;
