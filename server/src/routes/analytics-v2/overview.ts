import { Router, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { db } from '../../db.js';
import {
  validateDateRange,
  type AnalyticsDateRange,
  type AnalyticsDateRangeRequest,
} from './dateRangeMiddleware.js';

export interface OverviewMetrics {
  totalLearners: number;
  totalCourses: number;
  totalEnrollments: number;
  completedEnrollments: number;
  netRevenueCents: number;
}

function buildDateFilter(column: string, dateRange: AnalyticsDateRange): {
  clause: string;
  params: string[];
} {
  const conditions: string[] = [];
  const params: string[] = [];

  if (dateRange.startDate) {
    conditions.push(`datetime(${column}) >= datetime(?)`);
    params.push(dateRange.startDate);
  }
  if (dateRange.endDate) {
    conditions.push(`datetime(${column}) <= datetime(?)`);
    params.push(dateRange.endDate);
  }

  return {
    clause: conditions.length > 0 ? conditions.join(' AND ') : '1=1',
    params,
  };
}

export function getOverviewData(
  database: DatabaseSync,
  dateRange: AnalyticsDateRange = {}
): OverviewMetrics {
  const userFilter = buildDateFilter('created_at', dateRange);
  const courseFilter = buildDateFilter('created_at', dateRange);
  const enrollmentFilter = buildDateFilter('enrolled_at', dateRange);

  const learnersRow = database
    .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'student' AND ${userFilter.clause}`)
    .get(...userFilter.params) as { cnt: number };

  const coursesRow = database
    .prepare(`SELECT COUNT(*) as cnt FROM courses WHERE ${courseFilter.clause}`)
    .get(...courseFilter.params) as { cnt: number };

  const enrollmentsRow = database
    .prepare(
      `SELECT COUNT(*) as total_enrollments,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) as completed_enrollments,
              COALESCE(SUM(net_cents), 0) as net_revenue_cents
       FROM enrollments
       WHERE ${enrollmentFilter.clause}`
    )
    .get(...enrollmentFilter.params) as {
    total_enrollments: number;
    completed_enrollments: number;
    net_revenue_cents: number;
  };

  return {
    totalLearners: learnersRow.cnt,
    totalCourses: coursesRow.cnt,
    totalEnrollments: enrollmentsRow.total_enrollments,
    completedEnrollments: enrollmentsRow.completed_enrollments,
    netRevenueCents: enrollmentsRow.net_revenue_cents,
  };
}

const router = Router();

router.get('/overview', validateDateRange, (req: AnalyticsDateRangeRequest, res: Response) => {
  const dateRange = req.analyticsDateRange ?? {};
  const overview = getOverviewData(db, dateRange);

  res.json({
    success: true,
    overview,
    dateRange,
  });
});

export default router;
