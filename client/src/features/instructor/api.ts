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

export interface DripPreview {
  cohortId: number;
  startDate: string;
  nextRelease: string | null;
  weeks: Array<{
    week: number;
    startDate: string;
    endDate: string;
    modules: Array<{ id: number; title: string; unlock_day: number; releaseDate: string; unlocked: boolean }>;
  }>;
}

export function fetchDripPreview(cohortId: number, signal: AbortSignal) {
  return apiFetch<DripPreview>(`/api/instructor/cohorts/${cohortId}/drip-preview`, { signal });
}
