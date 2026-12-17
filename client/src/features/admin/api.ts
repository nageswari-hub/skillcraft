import { apiFetch } from '../../lib/api';

export interface AdminHealthResponse {
  ok: boolean;
  domain: string;
  version: string;
  timestamp: string;
}

export function fetchAdminHealth(): Promise<AdminHealthResponse> {
  return apiFetch<AdminHealthResponse>('/api/admin/health');
}
