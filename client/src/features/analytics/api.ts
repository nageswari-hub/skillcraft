import { apiFetch } from '../../lib/api';

export interface AnalyticsV2HealthResponse {
  success: boolean;
  module: string;
  message: string;
}

export interface AnalyticsV2Health extends AnalyticsV2HealthResponse {
  domain?: string;
  version?: string;
  timestamp: string;
}

export interface AnalyticsFilterParams {
  startDate?: string;
  endDate?: string;
  courseId?: number;
  cohortId?: number;
}

export interface AnalyticsOverviewMetrics {
  totalLearners: number;
  totalCourses: number;
  totalEnrollments: number;
  completedEnrollments: number;
  netRevenueCents: number;
}

export interface AnalyticsV2OverviewResponse {
  success: boolean;
  overview: AnalyticsOverviewMetrics;
  dateRange: {
    startDate?: string;
    endDate?: string;
  };
}

export interface CohortOption {
  id: number;
  course_id: number;
  cohort_number: number;
  title: string;
}

export interface CourseOption {
  id: number;
  title: string;
  cohorts: CohortOption[];
}

export async function fetchAnalyticsV2Health(): Promise<AnalyticsV2Health> {
  return apiFetch<AnalyticsV2Health>('/api/analytics/v2/health');
}

export async function fetchAnalyticsV2Overview(
  filters: AnalyticsFilterParams = {}
): Promise<AnalyticsV2OverviewResponse> {
  const params = new URLSearchParams();
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  if (filters.courseId !== undefined) params.set('courseId', String(filters.courseId));
  if (filters.cohortId !== undefined) params.set('cohortId', String(filters.cohortId));

  const qs = params.toString();
  const path = qs ? `/api/analytics/v2/overview?${qs}` : '/api/analytics/v2/overview';
  return apiFetch<AnalyticsV2OverviewResponse>(path);
}

export async function fetchAnalyticsFilterOptions(): Promise<CourseOption[]> {
  const data = await apiFetch<{ courses: CourseOption[] }>('/api/courses');
  return data.courses ?? [];
}
