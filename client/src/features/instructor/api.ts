import { apiFetch } from '../../lib/api';

export interface CourseMeta {
  syllabus: string;
  learning_outcomes: string;
  prerequisites: string;
}

export function fetchCourseMeta(id: number) {
  return apiFetch<CourseMeta>(`/api/instructor/courses/${id}/meta`);
}

export function saveCourseMeta(id: number, { syllabus, learning_outcomes, prerequisites }: CourseMeta) {
  return apiFetch<CourseMeta>(`/api/instructor/courses/${id}/meta`, {
    method: 'PUT',
    body: JSON.stringify({ syllabus, learning_outcomes, prerequisites }),
  });
}

export function fetchInstructorHealth(signal?: AbortSignal) {
  return apiFetch<{ ok: boolean; domain: string }>('/api/instructor/health', { signal });
}
