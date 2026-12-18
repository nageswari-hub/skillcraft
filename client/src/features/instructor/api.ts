import { apiFetch, getStoredAuth } from '../../lib/api';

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

export interface ResourceInput {
  title: string;
  resource_type: 'recording' | 'slides';
  url: string;
}

export interface SessionResource extends ResourceInput {
  id: number;
  session_id: number;
  created_at: string;
}

const resourcePath = (sessionId: number) => `/api/instructor/sessions/${sessionId}/resources`;

export function fetchResources(sessionId: number, signal: AbortSignal) {
  return apiFetch<{ resources: SessionResource[] }>(resourcePath(sessionId), { signal });
}

export function saveResource(sessionId: number, input: ResourceInput, id?: number) {
  return apiFetch<{ resource: SessionResource }>(resourcePath(sessionId) + (id ? `/${id}` : ''), {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteResource(sessionId: number, id: number) {
  return apiFetch(resourcePath(sessionId) + `/${id}`, { method: 'DELETE' });
}

export function rotateCheckinCode(sessionId: number) {
  return apiFetch<{ checkin_code: string; checkin_rotated_at: string }>(
    `/api/instructor/sessions/${sessionId}/rotate-code`,
    { method: 'POST' }
  );
}

export interface PollInput {
  type: 'multiple_choice' | 'pulse';
  question: string;
  options: string[];
}

export interface WorkshopPoll extends Omit<PollInput, 'options'> {
  id: number;
  status: 'draft' | 'active' | 'closed';
  totalVotes: number;
  participation: number;
  options: Array<{ label: string; count: number; percentage: number }>;
}

const pollPath = (id: number) => `/api/instructor/sessions/${id}/polls`;

export function fetchPolls(id: number, signal: AbortSignal) {
  return apiFetch<{ polls: WorkshopPoll[]; eligible: number }>(pollPath(id), { signal });
}

export function createPoll(id: number, poll: PollInput) {
  return apiFetch(pollPath(id), { method: 'POST', body: JSON.stringify(poll) });
}

export function changePoll(id: number, pollId: number, action: 'launch' | 'close') {
  return apiFetch(`${pollPath(id)}/${pollId}/${action}`, { method: 'POST' });
}

export interface WorkshopQuestion {
  id: number;
  studentName: string;
  question: string;
  createdAt: string;
  pinned: boolean;
  answered: boolean;
}

export function fetchWorkshopQA(id: number, signal: AbortSignal) {
  return apiFetch<{ questions: WorkshopQuestion[]; pendingCount: number; linked: boolean }>(
    `/api/instructor/sessions/${id}/qa`, { signal }
  );
}

export function moderateQuestion(id: number, questionId: number, change: { pinned?: boolean; answered?: boolean }) {
  return apiFetch<{ questionId: number; pinned: boolean; answered: boolean }>(
    `/api/instructor/sessions/${id}/qa`, { method: 'PATCH', body: JSON.stringify({ questionId, ...change }) }
  );
}

async function downloadReport(path: string, filename: string, mime: string, label: string) {
  const { token } = getStoredAuth();
  if (!token) throw new Error(`Sign in to download ${label}.`);
  const response = await fetch(path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok || !response.headers.get('content-type')?.includes(mime)) {
    throw new Error(`Could not download ${label}. Please retry.`);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function downloadAttendance(sessionId: number) {
  return downloadReport(`/api/instructor/sessions/${sessionId}/export.csv`,
    `attendance-${sessionId}.csv`, 'text/csv', 'attendance');
}

export function downloadPayoutStatement(id: number) {
  return downloadReport(`/api/instructor/payouts/${id}/statement.pdf`,
    `skillcraft-payout-${id}.pdf`, 'application/pdf', 'the payout statement');
}

export interface AtRiskReport {
  cohortId: number;
  total: number;
  students: Array<{
    studentId: number;
    name: string;
    progressPct: number;
    missedSessions: number;
    incompleteModules: number;
  }>;
}

export function fetchAtRisk(id: number, signal: AbortSignal) {
  return apiFetch<AtRiskReport>(`/api/instructor/cohorts/${id}/at-risk`, { signal });
}

export interface AnnouncementInput {
  title: string;
  message: string;
  pinned: boolean;
}

export interface Announcement extends AnnouncementInput {
  id: number;
  cohort_id: number;
  instructor_id: number;
  created_at: string;
}

const announcementPath = (id: number) => `/api/instructor/cohorts/${id}/announcements`;

export function fetchAnnouncements(id: number, signal: AbortSignal) {
  return apiFetch<{ announcements: Announcement[] }>(announcementPath(id), { signal });
}

export function postAnnouncement(id: number, input: AnnouncementInput) {
  return apiFetch<{ announcement: Announcement }>(announcementPath(id), {
    method: 'POST', body: JSON.stringify(input),
  });
}

export function editAnnouncement(id: number, postId: number, changes: Partial<AnnouncementInput>) {
  return apiFetch<{ announcement: Announcement }>(`${announcementPath(id)}/${postId}`, {
    method: 'PATCH', body: JSON.stringify(changes),
  });
}

export function deleteAnnouncement(id: number, postId: number) {
  return apiFetch(`${announcementPath(id)}/${postId}`, { method: 'DELETE' });
}

export interface RubricCriterion {
  id?: number;
  criteria: string;
  description: string;
  weight: number;
  max_pts: number;
}

const rubricPath = (id: number) => `/api/instructor/assignments/${id}/rubrics`;

export function fetchRubric(id: number) {
  return apiFetch<{ criteria: (RubricCriterion & { id: number })[]; version: string }>(rubricPath(id));
}

export function saveRubric(id: number, criteria: RubricCriterion[], existing = false) {
  return apiFetch<{ criteria: RubricCriterion[] }>(rubricPath(id), {
    method: existing ? 'PUT' : 'POST', body: JSON.stringify({ criteria }),
  });
}

export function deleteRubric(id: number) {
  return apiFetch(rubricPath(id), { method: 'DELETE' });
}

export function saveRubricGrade(id: number, grade: {
  scores: Array<{ criterionId: number; score: number }>;
  feedback: string;
  submittedAt: string;
  rubricVersion: string;
}) {
  return apiFetch<{ score: number }>(`/api/instructor/submissions/${id}/rubric-grade`, {
    method: 'POST', body: JSON.stringify(grade),
  });
}

export interface PeerPair {
  reviewerId: number;
  reviewerName: string;
  revieweeId: number;
  revieweeName: string;
  submissionId: number;
}

export interface PeerPlan {
  eligibleCount: number;
  required: number;
  pairs: PeerPair[];
  preview: PeerPair[];
  version: string;
}

const peerPath = (id: number) => `/api/instructor/assignments/${id}/assign-peers`;

export function fetchPeerPlan(id: number, signal: AbortSignal) {
  return apiFetch<PeerPlan>(peerPath(id), { signal });
}

export function assignPeers(id: number, version: string) {
  return apiFetch<{ added: number }>(peerPath(id), {
    method: 'POST', body: JSON.stringify({ version }),
  });
}

export interface DuplicateReport {
  duplicateCount: number;
  groups: Array<{
    normalizedUrl: string;
    submissions: Array<{ submissionId: number; studentName: string; url: string }>;
  }>;
}

export function detectDuplicates(id: number) {
  return apiFetch<DuplicateReport>(`/api/instructor/assignments/${id}/duplicates`);
}

export interface FeedbackMacroInput {
  title: string;
  feedback_text: string;
  category: string;
}

export interface FeedbackMacro extends FeedbackMacroInput {
  id: number;
  created_at: string;
}

const macroPath = '/api/instructor/feedback-macros';

export function fetchFeedbackMacros(signal: AbortSignal) {
  return apiFetch<{ macros: FeedbackMacro[] }>(macroPath, { signal });
}

export function saveFeedbackMacro(input: FeedbackMacroInput, id?: number) {
  return apiFetch<{ macro: FeedbackMacro }>(id ? `${macroPath}/${id}` : macroPath, {
    method: id ? 'PUT' : 'POST', body: JSON.stringify(input),
  });
}

export function deleteFeedbackMacro(id: number) {
  return apiFetch(`${macroPath}/${id}`, { method: 'DELETE' });
}

export interface CampaignLinks {
  cohorts: Array<{ id: number; course_title: string; cohort_title: string; start_date: string }>;
  campaigns: Array<{
    id: number;
    campaign_name: string;
    course_title: string;
    cohort_title: string;
    path: string;
    status: 'active' | 'inactive';
    eligible: boolean;
    clicks: number;
    enrollments: number | null;
    conversionRate: number | null;
  }>;
}

const campaignPath = '/api/instructor/campaign-links';

export function fetchCampaignLinks(signal: AbortSignal) {
  return apiFetch<CampaignLinks>(campaignPath, { signal });
}

export function createCampaignLink(cohortId: number, campaignName: string) {
  return apiFetch(campaignPath, { method: 'POST', body: JSON.stringify({ cohortId, campaignName }) });
}

export function setCampaignStatus(id: number, status: 'active' | 'inactive') {
  return apiFetch(`${campaignPath}/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
}

export interface RevenueFilters {
  courseId: string;
  cohortId: string;
  startDate: string;
  endDate: string;
}

interface RevenueTotals {
  paidEnrollments: number;
  grossCents: number;
  discountCents: number;
  refundCents: number;
  netCents: number;
  instructorCents: number;
}

export interface RevenueBreakdownData {
  currency: 'USD';
  totals: RevenueTotals;
  rows: Array<RevenueTotals & {
    courseId: number;
    courseName: string;
    cohortId: number;
    cohortName: string;
  }>;
}

export function fetchRevenueBreakdown(filters: RevenueFilters, signal: AbortSignal) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return apiFetch<RevenueBreakdownData>(`/api/instructor/revenue/breakdown?${query}`, { signal });
}

export type PayoutMethod = 'ach' | 'stripe';
export interface PayoutSetting {
  method: PayoutMethod;
  maskedAccount: string;
  preferred: boolean;
  verificationStatus: 'unverified' | 'pending' | 'verified' | 'failed';
  updatedAt: string;
}

type MethodChange =
  | { method: 'ach'; providerReference: string; last4: string }
  | { method: 'stripe'; providerReference: string }
  | { method: PayoutMethod; preferred: true };

const methodsPath = '/api/instructor/payout-methods';

export function fetchPayoutMethods(signal: AbortSignal) {
  return apiFetch<{ methods: PayoutSetting[] }>(methodsPath, { signal, cache: 'no-store' });
}

export function updatePayoutMethod(change: MethodChange) {
  return apiFetch<{ methods: PayoutSetting[] }>(methodsPath, {
    method: 'PUT', body: JSON.stringify(change),
  });
}

export interface TaxProfileFields {
  legalEntityName: string;
  businessType: 'individual' | 'business';
  billingAddress: string;
  country: string;
  invoiceEmail: string;
}

export interface TaxProfile extends TaxProfileFields {
  maskedTaxNumber: string;
}

export function fetchTaxProfile(signal: AbortSignal) {
  return apiFetch<{ profile: TaxProfile | null }>('/api/instructor/tax-profile', { signal, cache: 'no-store' });
}

export function saveTaxProfile(input: TaxProfileFields & { taxRegistrationNumber?: string }) {
  return apiFetch<{ profile: TaxProfile }>('/api/instructor/tax-profile', {
    method: 'PUT', body: JSON.stringify(input),
  });
}
