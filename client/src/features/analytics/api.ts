import { apiFetch } from '../../lib/api';

export interface AnalyticsV2Health {
  ok: boolean;
  domain: string;
  version: string;
  timestamp: string;
}

export async function fetchAnalyticsV2Health(): Promise<AnalyticsV2Health> {
  return apiFetch<AnalyticsV2Health>('/api/analytics/v2/health');
}
