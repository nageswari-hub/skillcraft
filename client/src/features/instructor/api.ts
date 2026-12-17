import { apiFetch } from '../../lib/api';

export function fetchInstructorHealth(signal?: AbortSignal) {
  return apiFetch<{ ok: boolean; domain: string }>('/api/instructor/health', { signal });
}
