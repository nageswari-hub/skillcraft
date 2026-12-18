import { Router } from 'express';
import { db } from '../../db.js';

const router = Router();

router.get('/grading', (req, res) => {
  const thresholdHours = Math.max(1, Number(req.query.thresholdHours ?? 72));

  const pending = db
    .prepare(
      `SELECT s.id as submission_id, s.submitted_at,
              ROUND((julianday('now') - julianday(s.submitted_at)) * 24, 1) as hours_pending,
              stu.name as student_name,
              a.title as assignment_title,
              ch.title as cohort_title,
              c.title as course_title,
              inst.id as instructor_id,
              inst.name as instructor_name
       FROM submissions s
       JOIN users stu ON stu.id = s.student_id
       JOIN assignments a ON a.id = s.assignment_id
       JOIN cohorts ch ON ch.id = a.cohort_id
       JOIN courses c ON c.id = ch.course_id
       JOIN users inst ON inst.id = c.instructor_id
       WHERE s.status = 'submitted'
       ORDER BY hours_pending DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const enriched = pending.map((row) => ({
    ...row,
    overdue: Number(row.hours_pending) >= thresholdHours,
  }));

  const instructorStats = db
    .prepare(
      `SELECT inst.id as instructor_id, inst.name as instructor_name,
              SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END) as pending_count,
              SUM(CASE WHEN s.status = 'submitted' AND (julianday('now') - julianday(s.submitted_at)) * 24 >= ? THEN 1 ELSE 0 END) as overdue_count,
              ROUND(AVG(CASE WHEN s.reviewed_at IS NOT NULL THEN (julianday(s.reviewed_at) - julianday(s.submitted_at)) * 24 END), 1) as avg_turnaround_hours
       FROM users inst
       LEFT JOIN courses c ON c.instructor_id = inst.id
       LEFT JOIN cohorts ch ON ch.course_id = c.id
       LEFT JOIN assignments a ON a.cohort_id = ch.id
       LEFT JOIN submissions s ON s.assignment_id = a.id
       WHERE inst.role = 'instructor'
       GROUP BY inst.id
       ORDER BY overdue_count DESC, pending_count DESC`
    )
    .all(thresholdHours);

  res.json({ threshold_hours: thresholdHours, pending: enriched, instructor_stats: instructorStats });
});

export default router;
