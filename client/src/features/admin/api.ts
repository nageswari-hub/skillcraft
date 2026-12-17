import { apiFetch } from '../../lib/api';

export interface AdminHealthResponse {
  ok: boolean;
  domain: string;
  version: string;
  timestamp: string;
}

export interface AuditLogEntry {
  id: number;
  actor_id: number;
  actor_name: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  created_at: string;
}

export function fetchAdminHealth(): Promise<AdminHealthResponse> {
  return apiFetch<AdminHealthResponse>('/api/admin/health');
}

export function fetchAuditLogs(params: { action?: string; q?: string } = {}): Promise<{
  logs: AuditLogEntry[];
  actions: string[];
}> {
  const qs = new URLSearchParams();
  if (params.action) qs.set('action', params.action);
  if (params.q) qs.set('q', params.q);
  const query = qs.toString();
  return apiFetch(`/api/admin/audit-logs${query ? `?${query}` : ''}`);
}

export function recordAuditNote(payload: {
  action: string;
  target_type: string;
  target_id: string;
  details?: Record<string, unknown>;
}): Promise<{ ok: boolean }> {
  return apiFetch('/api/admin/audit-logs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
