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

export function cloneCourse(id: number) {
  return apiFetch<{ courseId: number; title: string }>(`/api/instructor/courses/${id}/clone`, { method: 'POST' });
}

export function updateDraft(id: number, title: string, description: string) {
  return apiFetch(`/api/instructor/courses/${id}/draft`, {
    method: 'PATCH',
    body: JSON.stringify({ title, description }),
  });
}

export interface CohortBatch {
  courseId: number;
  startDate: string;
  count: number;
  capacity: number;
  frequency: 'monthly' | 'biweekly';
}

export function requestCohortBatch(batch: CohortBatch, preview: boolean) {
  return apiFetch<{
    cohorts: Array<{ title: string; start_date: string; end_date: string }>;
    price_cents: number;
    schedule_label: string;
  }>('/api/instructor/cohorts/batch', { method: 'POST', body: JSON.stringify({ ...batch, preview }) });
}

export interface CohortWaitlist {
  capacity: number;
  enrolled: number;
  availableSeats: number;
  completed: boolean;
  waitlistCount: number | null;
  students: Array<{ studentId: number; name: string; position: number; registeredAt: string }> | null;
}

export function fetchWaitlist(id: number, signal: AbortSignal) {
  return apiFetch<CohortWaitlist>(`/api/instructor/cohorts/${id}/promote-waitlist`, { signal });
}

export function admitStudent(id: number, studentId: number, confirmedCapacity?: number) {
  return apiFetch<{ enrollmentId: number }>(`/api/instructor/cohorts/${id}/promote-waitlist`, {
    method: 'POST',
    body: JSON.stringify({ studentId, overrideCapacity: confirmedCapacity !== undefined, confirmedCapacity }),
  });
}

export function rotateCheckinCode(sessionId: number) {
  return apiFetch<{ checkin_code: string; checkin_rotated_at: string }>(
    `/api/instructor/sessions/${sessionId}/rotate-code`,
    { method: 'POST' }
  );
}
