import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

router.get('/cohorts/:id/at-risk', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid cohort ID.' });
    return;
  }
  const cohort = db.prepare(`
    SELECT ch.course_id FROM cohorts ch JOIN courses c ON c.id = ch.course_id
    WHERE ch.id = ? AND c.instructor_id = ?
  `).get(id, req.user!.id);
  if (!cohort) {
    res.status(404).json({ error: 'Cohort not found.' });
    return;
  }

  // Aggregate progress before counting sessions so attendance cannot multiply module totals.
  const students = db.prepare(`
    WITH progress AS (
      SELECT e.student_id, e.enrolled_at, e.cohort_id, COUNT(*) AS total, COUNT(mp.id) AS done
      FROM enrollments e
      JOIN modules m ON m.course_id = ?
      LEFT JOIN module_progress mp ON mp.enrollment_id = e.id AND mp.module_id = m.id AND mp.completed = 1
      WHERE e.cohort_id = ?
      GROUP BY e.id
      HAVING COUNT(mp.id) * 100 < COUNT(*) * 40
    )
    SELECT p.student_id AS studentId, u.name,
      ROUND(100.0 * p.done / p.total, 2) AS progressPct,
      p.total - p.done AS incompleteModules,
      (SELECT COUNT(*) FROM live_sessions s
       LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = p.student_id
       LEFT JOIN instructor_attendance_overrides o ON o.session_id = s.id AND o.student_id = p.student_id
       WHERE s.cohort_id = p.cohort_id AND s.status = 'completed'
         AND datetime(s.scheduled_at) >= datetime(p.enrolled_at)
         AND COALESCE(a.status, 'absent') <> 'present'
         AND COALESCE(o.excused, a.status = 'excused', 0) = 0
      ) AS missedSessions
    FROM progress p JOIN users u ON u.id = p.student_id AND u.role = 'student'
    ORDER BY progressPct, u.name, u.id
  `).all(cohort.course_id, id);
  res.set('Cache-Control', 'no-store').json({ cohortId: id, total: students.length, students });
});

export default router;
