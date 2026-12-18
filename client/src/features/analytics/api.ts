import { apiFetch } from '../../lib/api';

export interface CohortDeltaMetric {
  absolute: number;
  percent: number | null;
}

export interface CohortDeltaEntry {
  cohortId: number;
  courseId: number;
  courseTitle: string;
  cohortNumber: number;
  title: string;
  startDate: string;
  status: string;
  metrics: {
    enrollmentCount: number;
    completedCount: number;
    completionRate: number;
    netRevenueCents: number;
  };
  previousCohortId: number | null;
  deltas: {
    enrollmentCount: CohortDeltaMetric;
    completedCount: CohortDeltaMetric;
    completionRate: CohortDeltaMetric;
    netRevenueCents: CohortDeltaMetric;
  } | null;
}

export interface CohortDeltasResponse {
  success: boolean;
  cohorts: CohortDeltaEntry[];
}

export async function fetchAnalyticsV2CohortDeltas(): Promise<CohortDeltasResponse> {
  return apiFetch<CohortDeltasResponse>('/api/analytics/v2/cohort-deltas');
}
