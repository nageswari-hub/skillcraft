import { apiFetch } from '../../lib/api';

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

export interface RetentionMatrixResponse {
  success: boolean;
  cohorts: CohortRetentionRow[];
}

export async function fetchAnalyticsV2RetentionMatrix(): Promise<RetentionMatrixResponse> {
  return apiFetch<RetentionMatrixResponse>('/api/analytics/v2/retentionmatrix');
}
