import { apiFetch } from '../../lib/api';

export interface DripModuleMetric {
  moduleId: number;
  courseId: number;
  courseTitle: string;
  sortOrder: number;
  title: string;
  unlockDay: number;
  eligibleLearners: number;
  completedLearners: number;
  completionRate: number;
  dropOffCount: number;
  dropOffRate: number;
  avgCompletionDays: number | null;
}

export interface DripVelocityResponse {
  success: boolean;
  modules: DripModuleMetric[];
}

export async function fetchAnalyticsV2DripVelocity(
  courseId?: number
): Promise<DripVelocityResponse> {
  const path =
    courseId !== undefined
      ? `/api/analytics/v2/drip-velocity?courseId=${courseId}`
      : '/api/analytics/v2/drip-velocity';
  return apiFetch<DripVelocityResponse>(path);
}
