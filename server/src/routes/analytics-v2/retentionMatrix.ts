import { Router, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../../db.js';

export interface WeeklyRetentionBucket {
  week: 'W1' | 'W2' | 'W3' | 'W4';
  retainedLearners: number;
  retentionRate: number;
}

export interface CohortRetentionRow {
  cohortId: number;
  courseId: number;
  courseTitle: string;
  cohortNumber: number;
  title: string;
  startDate: string;
  enrolledLearners: number;
  weeks: WeeklyRetentionBucket[];
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes weekly learner retention (W1-W4) per cohort.
 *
 * Retention event definition:
 * A learner is retained in week W_k if they have at least one live session
 * attendance check-in (`attendance.checked_in_at`) or completed module
 * (`module_progress.completed = 1` with `completed_at`) in that cohort.
 *
 * Week-boundary convention relative to `cohort.start_date`:
 * - W1: [0, 7) days
 * - W2: [7, 14) days
 * - W3: [14, 21) days
 * - W4: [21, 28) days
 */
export function getRetentionMatrixData(database: DatabaseSync): CohortRetentionRow[] {
  const cohorts = database
    .prepare(
      `SELECT ch.id as cohort_id,
              ch.course_id,
              c.title as course_title,
              ch.cohort_number,
              ch.title,
              ch.start_date,
              COUNT(DISTINCT e.student_id) as enrolled_learners
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       LEFT JOIN enrollments e ON e.cohort_id = ch.id
       GROUP BY ch.id
       ORDER BY ch.start_date ASC, ch.id ASC`
    )
    .all() as Array<{
    cohort_id: number;
    course_id: number;
    course_title: string;
    cohort_number: number;
    title: string;
    start_date: string;
    enrolled_learners: number;
  }>;

  const activityStmt = database.prepare(`
    SELECT DISTINCT student_id,
           CAST(floor(julianday(activity_at) - julianday(?)) / 7 AS INTEGER) + 1 as week_num
    FROM (
      SELECT a.student_id as student_id, a.checked_in_at as activity_at
      FROM attendance a
      JOIN live_sessions ls ON ls.id = a.session_id
      WHERE ls.cohort_id = ? AND a.checked_in_at IS NOT NULL

      UNION ALL

      SELECT e.student_id as student_id, mp.completed_at as activity_at
      FROM module_progress mp
      JOIN enrollments e ON e.id = mp.enrollment_id
      WHERE e.cohort_id = ? AND mp.completed = 1 AND mp.completed_at IS NOT NULL
    )
    WHERE julianday(activity_at) >= julianday(?)
      AND julianday(activity_at) < julianday(?, '+28 days')
  `);

  const weekLabels: Array<'W1' | 'W2' | 'W3' | 'W4'> = ['W1', 'W2', 'W3', 'W4'];

  return cohorts.map((ch) => {
    const activityRows = activityStmt.all(
      ch.start_date,
      ch.cohort_id,
      ch.cohort_id,
      ch.start_date,
      ch.start_date
    ) as Array<{ student_id: number; week_num: number }>;

    const weekSets = new Map<number, Set<number>>([
      [1, new Set()],
      [2, new Set()],
      [3, new Set()],
      [4, new Set()],
    ]);

    for (const row of activityRows) {
      const set = weekSets.get(row.week_num);
      if (set) {
        set.add(row.student_id);
      }
    }

    const weeks: WeeklyRetentionBucket[] = weekLabels.map((label, idx) => {
      const retainedLearners = weekSets.get(idx + 1)?.size ?? 0;
      const retentionRate =
        ch.enrolled_learners > 0
          ? roundTwo((retainedLearners / ch.enrolled_learners) * 100)
          : 0;
      return {
        week: label,
        retainedLearners,
        retentionRate,
      };
    });

    return {
      cohortId: ch.cohort_id,
      courseId: ch.course_id,
      courseTitle: ch.course_title,
      cohortNumber: ch.cohort_number,
      title: ch.title,
      startDate: ch.start_date,
      enrolledLearners: ch.enrolled_learners,
      weeks,
    };
  });
}

const router = Router();

router.get('/retentionmatrix', (_req: Request, res: Response) => {
  const cohorts = getRetentionMatrixData(db);
  res.json({
    success: true,
    cohorts,
  });
});

export default router;
