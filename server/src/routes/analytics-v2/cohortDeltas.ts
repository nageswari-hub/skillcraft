import { Router, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../../db.js';

export interface MetricDelta {
  absolute: number;
  percent: number | null;
}

export interface CohortMetrics {
  enrollmentCount: number;
  completedCount: number;
  completionRate: number;
  netRevenueCents: number;
}

export interface CohortDeltaEntry {
  cohortId: number;
  courseId: number;
  courseTitle: string;
  cohortNumber: number;
  title: string;
  startDate: string;
  status: string;
  metrics: CohortMetrics;
  previousCohortId: number | null;
  deltas: {
    enrollmentCount: MetricDelta;
    completedCount: MetricDelta;
    completionRate: MetricDelta;
    netRevenueCents: MetricDelta;
  } | null;
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function computeDelta(current: number, previous: number): MetricDelta {
  const absolute = roundTwo(current - previous);
  if (previous === 0) {
    return {
      absolute,
      percent: current === 0 ? 0 : null,
    };
  }
  return {
    absolute,
    percent: roundTwo(((current - previous) / previous) * 100),
  };
}

export function getCohortDeltasData(database: DatabaseSync): CohortDeltaEntry[] {
  const rows = database
    .prepare(
      `SELECT ch.id as cohort_id,
              ch.course_id,
              c.title as course_title,
              ch.cohort_number,
              ch.title,
              ch.start_date,
              ch.status,
              COUNT(e.id) as enrollment_count,
              COALESCE(SUM(CASE WHEN e.status = 'completed' THEN 1 ELSE 0 END), 0) as completed_count,
              COALESCE(SUM(e.net_cents), 0) as net_revenue_cents
       FROM cohorts ch
       JOIN courses c ON c.id = ch.course_id
       LEFT JOIN enrollments e ON e.cohort_id = ch.id
       GROUP BY ch.id
       ORDER BY ch.course_id ASC, ch.cohort_number ASC, ch.start_date ASC, ch.id ASC`
    )
    .all() as Array<{
    cohort_id: number;
    course_id: number;
    course_title: string;
    cohort_number: number;
    title: string;
    start_date: string;
    status: string;
    enrollment_count: number;
    completed_count: number;
    net_revenue_cents: number;
  }>;

  const previousByCourse = new Map<number, CohortDeltaEntry>();
  const results: CohortDeltaEntry[] = [];

  for (const row of rows) {
    const enrollmentCount = row.enrollment_count;
    const completedCount = row.completed_count;
    const completionRate =
      enrollmentCount > 0 ? roundTwo((completedCount / enrollmentCount) * 100) : 0;

    const metrics: CohortMetrics = {
      enrollmentCount,
      completedCount,
      completionRate,
      netRevenueCents: row.net_revenue_cents,
    };

    const prev = previousByCourse.get(row.course_id) ?? null;

    const entry: CohortDeltaEntry = {
      cohortId: row.cohort_id,
      courseId: row.course_id,
      courseTitle: row.course_title,
      cohortNumber: row.cohort_number,
      title: row.title,
      startDate: row.start_date,
      status: row.status,
      metrics,
      previousCohortId: prev ? prev.cohortId : null,
      deltas: prev
        ? {
            enrollmentCount: computeDelta(metrics.enrollmentCount, prev.metrics.enrollmentCount),
            completedCount: computeDelta(metrics.completedCount, prev.metrics.completedCount),
            completionRate: computeDelta(metrics.completionRate, prev.metrics.completionRate),
            netRevenueCents: computeDelta(metrics.netRevenueCents, prev.metrics.netRevenueCents),
          }
        : null,
    };

    previousByCourse.set(row.course_id, entry);
    results.push(entry);
  }

  return results;
}

const router = Router();

router.get('/cohort-deltas', (_req: Request, res: Response) => {
  const cohorts = getCohortDeltasData(db);
  res.json({
    success: true,
    cohorts,
  });
});

export default router;
