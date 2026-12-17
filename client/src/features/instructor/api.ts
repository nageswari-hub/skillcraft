import { apiFetch } from '../../lib/api';

export function updateModuleSchedule(courseId: number, changes: { moduleIds?: number[]; shiftDays?: number }) {
  return apiFetch<{ ok: boolean }>(`/api/instructor/courses/${courseId}/reorder`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
}

export function fetchInstructorHealth(signal?: AbortSignal) {
  return apiFetch<{ ok: boolean; domain: string }>('/api/instructor/health', { signal });
}
