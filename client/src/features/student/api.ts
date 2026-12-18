import { apiFetch, getStoredAuth } from '../../lib/api';

export async function downloadStudentInvoicePdf(enrollmentId: number): Promise<void> {
  const { token } = getStoredAuth();
  if (!token) throw new Error('Sign in to download your tuition receipt.');

  const response = await fetch(`/api/student/invoices/${enrollmentId}/pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error || `Could not download receipt (${response.status}).`);
  }
  if (!response.headers.get('content-type')?.includes('application/pdf')) {
    throw new Error('The receipt download did not return a PDF.');
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `skillcraft-tuition-receipt-${enrollmentId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export interface StudentHealthResponse {
  ok: boolean;
  domain: string;
  version: string;
  timestamp: string;
}

export interface StudentProfile {
  learning_goal: string;
  weekly_goal_hours: number;
  weekly_progress_hours: number;
  peer_directory_opt_in: boolean;
}

export interface StudentCohortPeer {
  id: number;
  name: string;
  avatar_initials: string;
}

export function fetchStudentCohortPeers(cohortId: number): Promise<{ peers: StudentCohortPeer[] }> {
  return apiFetch<{ peers: StudentCohortPeer[] }>(`/api/student/cohort/${cohortId}/peers`);
}

export interface StudentActivityDay {
  date: string;
  label: string;
  xp: number;
  actions: number;
  active: boolean;
}

export interface StudentStreakSummary {
  current_streak: number;
  best_streak: number;
  total_xp: number;
  days: StudentActivityDay[];
}

export interface StudentSessionRsvp {
  session_id: number;
  attending: number;
  remind_me: number;
}

export interface StudentPeerQueueItem {
  submission_id: number;
  assignment_id: number;
  assignment_title: string;
  due_date: string;
  max_score: number;
  student_id: number;
  student_name: string;
  submission_url: string;
  notes: string;
  submitted_at: string;
  peer_review_count: number;
}

export function fetchStudentPeerQueue(): Promise<{ queue: StudentPeerQueueItem[] }> {
  return apiFetch<{ queue: StudentPeerQueueItem[] }>('/api/student/peer-queue');
}

export interface StudentReviewVote {
  review_id: number;
  helpful_count: number;
  voted: boolean;
}

export function fetchStudentReviewVotes(): Promise<{ votes: StudentReviewVote[] }> {
  return apiFetch<{ votes: StudentReviewVote[] }>('/api/student/review-votes');
}

export function toggleStudentReviewVote(
  reviewId: number
): Promise<StudentReviewVote> {
  return apiFetch<StudentReviewVote>(`/api/student/review-votes/${reviewId}`, {
    method: 'POST',
  });
}

export interface StudentWaitlistEntry {
  cohort_id: number;
  created_at: string;
}

export function fetchStudentWaitlist(): Promise<{ waitlist: StudentWaitlistEntry[] }> {
  return apiFetch<{ waitlist: StudentWaitlistEntry[] }>('/api/student/waitlist');
}

export function joinStudentWaitlist(cohortId: number): Promise<{ ok: boolean; cohort_id: number }> {
  return apiFetch<{ ok: boolean; cohort_id: number }>(`/api/student/waitlist/${cohortId}`, {
    method: 'POST',
  });
}

export function leaveStudentWaitlist(cohortId: number): Promise<{ ok: boolean; cohort_id: number }> {
  return apiFetch<{ ok: boolean; cohort_id: number }>(`/api/student/waitlist/${cohortId}`, {
    method: 'DELETE',
  });
}

export interface StudentTransferRequest {
  id: number;
  source_enrollment_id: number;
  source_cohort_id: number;
  source_cohort_title: string;
  target_cohort_id: number | null;
  target_cohort_title: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requested_at: string;
}

export function fetchStudentTransferRequests(): Promise<{ requests: StudentTransferRequest[] }> {
  return apiFetch<{ requests: StudentTransferRequest[] }>('/api/student/transfers');
}

export function requestStudentTransfer(
  enrollmentId: number,
  reason = ''
): Promise<Pick<StudentTransferRequest, 'id' | 'source_cohort_id' | 'source_cohort_title' | 'target_cohort_id' | 'target_cohort_title' | 'status'>> {
  return apiFetch(
    `/api/student/transfers/${enrollmentId}`,
    {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }
  );
}

export interface StudentReferralWallet {
  referral_code: string;
  saved_promo_codes: string[];
}

export function fetchStudentReferralWallet(): Promise<StudentReferralWallet> {
  return apiFetch<StudentReferralWallet>('/api/student/referrals');
}

export function saveStudentPromoWallet(codes: string[]): Promise<StudentReferralWallet> {
  return apiFetch<StudentReferralWallet>('/api/student/referrals/wallet', {
    method: 'PUT',
    body: JSON.stringify({ codes }),
  });
}

export interface StudentSessionBookmark {
  id: number;
  session_id: number;
  timestamp_seconds: number;
  note: string;
  created_at: string;
  updated_at: string;
}

export function fetchStudentSessionBookmarks(
  sessionId: number
): Promise<{ bookmarks: StudentSessionBookmark[] }> {
  return apiFetch<{ bookmarks: StudentSessionBookmark[] }>(
    `/api/student/sessions/${sessionId}/bookmarks`
  );
}

export function createStudentSessionBookmark(
  sessionId: number,
  timestamp_seconds: number,
  note: string
): Promise<{ bookmark: StudentSessionBookmark }> {
  return apiFetch<{ bookmark: StudentSessionBookmark }>(`/api/student/sessions/${sessionId}/bookmarks`, {
    method: 'POST',
    body: JSON.stringify({ timestamp_seconds, note }),
  });
}

export function updateStudentSessionBookmark(
  sessionId: number,
  bookmarkId: number,
  timestamp_seconds: number,
  note: string
): Promise<{ bookmark: StudentSessionBookmark }> {
  return apiFetch<{ bookmark: StudentSessionBookmark }>(
    `/api/student/sessions/${sessionId}/bookmarks/${bookmarkId}`,
    {
      method: 'PUT',
      body: JSON.stringify({ timestamp_seconds, note }),
    }
  );
}

export function deleteStudentSessionBookmark(
  sessionId: number,
  bookmarkId: number
): Promise<{ ok: boolean; id: number }> {
  return apiFetch<{ ok: boolean; id: number }>(
    `/api/student/sessions/${sessionId}/bookmarks/${bookmarkId}`,
    { method: 'DELETE' }
  );
}

export interface StudentAssignmentDraft {
  assignment_id: number;
  submission_url: string;
  notes: string;
  updated_at: string;
}

export type StudentSubmissionLinkType = 'github' | 'loom' | 'figma';

export interface StudentSubmissionLink {
  id: number;
  assignment_id: number;
  link_type: StudentSubmissionLinkType;
  url: string;
}

export function fetchStudentSubmissionLinks(): Promise<{ links: StudentSubmissionLink[] }> {
  return apiFetch<{ links: StudentSubmissionLink[] }>('/api/student/submission-links');
}

export function replaceStudentSubmissionLinks(
  assignmentId: number,
  links: Array<Pick<StudentSubmissionLink, 'link_type' | 'url'>>
): Promise<{ links: StudentSubmissionLink[] }> {
  return apiFetch<{ links: StudentSubmissionLink[] }>(
    `/api/student/submission-links/${assignmentId}`,
    {
      method: 'PUT',
      body: JSON.stringify({ links }),
    }
  );
}

export function fetchStudentAssignmentDrafts(): Promise<{ drafts: StudentAssignmentDraft[] }> {
  return apiFetch<{ drafts: StudentAssignmentDraft[] }>('/api/student/assignment-drafts');
}

export function saveStudentAssignmentDraft(
  assignmentId: number,
  submissionUrl: string,
  notes: string
): Promise<{ draft: StudentAssignmentDraft }> {
  return apiFetch<{ draft: StudentAssignmentDraft }>('/api/student/assignment-drafts', {
    method: 'PUT',
    body: JSON.stringify({
      assignment_id: assignmentId,
      submission_url: submissionUrl,
      notes,
    }),
  });
}

export function deleteStudentAssignmentDraft(assignmentId: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/student/assignment-drafts/${assignmentId}`, {
    method: 'DELETE',
  });
}

export function fetchStudentRsvps(): Promise<{ rsvps: StudentSessionRsvp[] }> {
  return apiFetch<{ rsvps: StudentSessionRsvp[] }>('/api/student/rsvp');
}

export function updateStudentRsvp(
  sessionId: number,
  update: { attending?: boolean; remind_me?: boolean }
): Promise<{ rsvp: StudentSessionRsvp }> {
  return apiFetch<{ rsvp: StudentSessionRsvp }>('/api/student/rsvp', {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, ...update }),
  });
}

export function fetchStudentStreak(): Promise<StudentStreakSummary> {
  return apiFetch<StudentStreakSummary>('/api/student/streak');
}

export function notifyStudentActivityChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('student-activity-updated'));
  }
}

export function fetchStudentProfile(): Promise<{ profile: StudentProfile }> {
  return apiFetch<{ profile: StudentProfile }>('/api/student/profile');
}

export function updateStudentProfile(profile: StudentProfile): Promise<{ profile: StudentProfile }> {
  return apiFetch<{ profile: StudentProfile }>('/api/student/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export interface StudentModuleComment {
  id: number;
  student_id: number;
  student_name: string;
  parent_id: number | null;
  comment_text: string;
  created_at: string;
}

export interface StudentModuleThread extends StudentModuleComment {
  replies: StudentModuleComment[];
}

export function fetchStudentModuleComments(
  moduleId: number,
  cohortId: number
): Promise<{ comments: StudentModuleThread[] }> {
  const query = new URLSearchParams({ cohort_id: String(cohortId) });
  return apiFetch<{ comments: StudentModuleThread[] }>(
    `/api/student/modules/${moduleId}/comments?${query.toString()}`
  );
}

export function createStudentModuleComment(
  moduleId: number,
  cohortId: number,
  commentText: string,
  parentId?: number
): Promise<{ id: number }> {
  return apiFetch<{ id: number }>(`/api/student/modules/${moduleId}/comments`, {
    method: 'POST',
    body: JSON.stringify({
      cohort_id: cohortId,
      comment_text: commentText,
      ...(parentId === undefined ? {} : { parent_id: parentId }),
    }),
  });
}

export function fetchStudentHealth(): Promise<StudentHealthResponse> {
  return apiFetch<StudentHealthResponse>('/api/student/health');
}

export interface StudentNote {
  id: number;
  student_id: number;
  module_id: number;
  module_title: string;
  note_title: string;
  note_content: string;
  is_bookmarked: number;
  created_at: string;
  updated_at: string;
}

export interface NoteModuleOption {
  id: number;
  title: string;
  course_title?: string;
}

export function fetchStudentNotes(params?: {
  bookmarked?: boolean;
  q?: string;
  module_id?: number;
}): Promise<{ notes: StudentNote[] }> {
  const qs = new URLSearchParams();
  if (params?.bookmarked) qs.set('bookmarked', '1');
  if (params?.q?.trim()) qs.set('q', params.q.trim());
  if (params?.module_id) qs.set('module_id', String(params.module_id));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<{ notes: StudentNote[] }>(`/api/student/notes${suffix}`);
}

export function createStudentNote(payload: {
  module_id: number;
  note_title: string;
  note_content: string;
  is_bookmarked?: boolean;
}): Promise<{ note: StudentNote }> {
  return apiFetch<{ note: StudentNote }>('/api/student/notes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateStudentNote(
  id: number,
  payload: {
    module_id?: number;
    note_title: string;
    note_content: string;
    is_bookmarked?: boolean;
  }
): Promise<{ note: StudentNote }> {
  return apiFetch<{ note: StudentNote }>(`/api/student/notes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteStudentNote(id: number): Promise<{ ok: boolean; id: number }> {
  return apiFetch<{ ok: boolean; id: number }>(`/api/student/notes/${id}`, {
    method: 'DELETE',
  });
}

export function toggleStudentNoteBookmark(
  id: number,
  is_bookmarked?: boolean
): Promise<{ note: StudentNote }> {
  return apiFetch<{ note: StudentNote }>(`/api/student/notes/${id}/bookmark`, {
    method: 'PATCH',
    body: JSON.stringify(is_bookmarked === undefined ? {} : { is_bookmarked }),
  });
}

export async function downloadStudentCalendarIcs(): Promise<void> {
  const token = localStorage.getItem('skillcraft_token');
  const res = await fetch('/api/student/calendar.ics', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Failed to export drip calendar');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'skillcraft-drip-schedule.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
