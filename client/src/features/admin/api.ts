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

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function fetchAuditLogs(params: { action?: string; q?: string; page?: number; pageSize?: number } = {}): Promise<{
  logs: AuditLogEntry[];
  actions: string[];
  pagination: PaginationMeta;
}> {
  const qs = new URLSearchParams();
  if (params.action) qs.set('action', params.action);
  if (params.q) qs.set('q', params.q);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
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

export interface CourseApproval {
  course_id: number;
  title: string;
  category: string;
  level: string;
  instructor_name: string;
  module_count: number;
  cohort_count: number;
  status: 'pending' | 'approved' | 'changes_requested';
  reviewer_notes: string;
  reviewed_by: string;
  reviewed_at: string | null;
}

export function fetchCourseApprovals(): Promise<{ approvals: CourseApproval[] }> {
  return apiFetch('/api/admin/approvals');
}

export function reviewCourseApproval(
  courseId: number,
  status: 'pending' | 'approved' | 'changes_requested',
  reviewer_notes: string
): Promise<{ ok: boolean; status: string }> {
  return apiFetch(`/api/admin/approvals/${courseId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reviewer_notes }),
  });
}

export interface InstructorKyc {
  instructor_id: number;
  name: string;
  email: string;
  avatar_initials: string;
  courses_count: number;
  verified: number;
  badge_label: string;
  kyc_notes: string;
  verified_by: string;
  verified_at: string | null;
}

export function fetchInstructorKyc(): Promise<{ instructors: InstructorKyc[] }> {
  return apiFetch('/api/admin/kyc');
}

export function updateInstructorKyc(
  instructorId: number,
  payload: { verified: boolean; badge_label: string; kyc_notes: string }
): Promise<{ ok: boolean; verified: boolean }> {
  return apiFetch(`/api/admin/kyc/${instructorId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: 'student' | 'instructor' | 'admin';
  enrollments_count: number;
  courses_count: number;
  suspended: number;
  suspension_reason: string;
}

export function fetchManagedUsers(page = 1, pageSize = 10): Promise<{
  users: ManagedUser[];
  pagination: PaginationMeta;
}> {
  return apiFetch(`/api/admin/users?page=${page}&pageSize=${pageSize}`);
}

export function updateUserRoleStatus(
  userId: number,
  payload: { role?: 'student' | 'instructor' | 'admin'; suspended?: boolean; reason?: string }
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/users/${userId}/role-status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export interface TimelineEvent {
  type: string;
  title: string;
  detail: string;
  timestamp: string;
}

export function fetchUserTimeline(userId: number): Promise<{
  user: ManagedUser & { bio: string; created_at: string };
  events: TimelineEvent[];
}> {
  return apiFetch(`/api/admin/users/${userId}/timeline`);
}

export interface PromoScopeRow {
  promo_id: number;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  active: number;
  scope_type: 'global' | 'course' | 'cohort';
  scope_id: number;
  course_title: string | null;
  cohort_title: string | null;
}

export function fetchPromoScopes(): Promise<{ scopes: PromoScopeRow[] }> {
  return apiFetch('/api/admin/promos/scopes');
}

export function updatePromoScope(
  promoId: number,
  scope_type: 'global' | 'course' | 'cohort',
  scope_id: number
): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/promos/${promoId}/scope`, {
    method: 'PUT',
    body: JSON.stringify({ scope_type, scope_id }),
  });
}

export function generateBulkPromos(payload: {
  prefix: string;
  count: number;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  max_uses: number;
  expires_at: string;
}): Promise<{ codes: string[]; csv: string }> {
  return apiFetch('/api/admin/promos/bulk', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface PromoRedemption {
  enrollment_id: number;
  student_name: string;
  student_email: string;
  course_title: string;
  cohort_title: string;
  gross_cents: number;
  discount_cents: number;
  net_cents: number;
  enrolled_at: string;
}

export function fetchPromoRedemptions(promoId: number): Promise<{
  promo: { id: number; code: string; used_count: number; max_uses: number };
  redemptions: PromoRedemption[];
}> {
  return apiFetch(`/api/admin/promos/${promoId}/redemptions`);
}

export interface RefundRecord {
  id: number;
  enrollment_id: number;
  student_name: string;
  student_email: string;
  course_title: string;
  cohort_title: string;
  refund_cents: number;
  instructor_clawback_cents: number;
  platform_clawback_cents: number;
  reason: string;
  processed_by: string;
  processed_at: string;
}

export interface RefundableEnrollment {
  enrollment_id: number;
  student_name: string;
  course_title: string;
  cohort_title: string;
  net_cents: number;
}

export function fetchRefunds(): Promise<{
  refunds: RefundRecord[];
  refundable: RefundableEnrollment[];
}> {
  return apiFetch('/api/admin/refunds');
}

export function processRefund(payload: {
  enrollment_id: number;
  refund_dollars?: number;
  reason: string;
}): Promise<{ id: number }> {
  return apiFetch('/api/admin/refunds', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface FeeTier {
  id: number;
  scope_type: 'default' | 'instructor' | 'course';
  scope_id: number;
  tier_name: string;
  fee_percent: number;
  updated_by: string;
  updated_at: string;
  instructor_name: string | null;
  course_title: string | null;
}

export function fetchFeeTiers(): Promise<{ tiers: FeeTier[] }> {
  return apiFetch('/api/admin/fee-tiers');
}

export function saveFeeTier(payload: {
  scope_type: 'default' | 'instructor' | 'course';
  scope_id: number;
  tier_name: string;
  fee_percent: number;
}): Promise<{ ok: boolean }> {
  return apiFetch('/api/admin/fee-tiers', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteFeeTier(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/fee-tiers/${id}`, { method: 'DELETE' });
}

export function batchPayPayouts(payoutIds: number[]): Promise<{ updated_count: number; csv: string }> {
  return apiFetch('/api/admin/payouts/batch-pay', {
    method: 'POST',
    body: JSON.stringify({ payout_ids: payoutIds }),
  });
}

export async function downloadPayoutsAchCsv(): Promise<string> {
  const token = localStorage.getItem('skillcraft_token');
  const res = await fetch('/api/admin/payouts/export.csv', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to export ACH CSV');
  return res.text();
}

export interface PayoutHold {
  id: number;
  payout_id: number;
  on_hold: number;
  reason: string;
  flagged_by: string;
  updated_at: string;
}

export function fetchPayoutHolds(): Promise<{ holds: PayoutHold[] }> {
  return apiFetch('/api/admin/payouts/holds');
}

export function togglePayoutHold(
  payoutId: number,
  on_hold: boolean,
  reason: string
): Promise<{ ok: boolean; on_hold: boolean }> {
  return apiFetch(`/api/admin/payouts/${payoutId}/hold`, {
    method: 'PUT',
    body: JSON.stringify({ on_hold, reason }),
  });
}

export interface LedgerSummary {
  gross_cents: number;
  discount_cents: number;
  net_cents: number;
  refund_cents: number;
  net_platform_fee_cents: number;
  net_instructor_share_cents: number;
  paid_out_cents: number;
  pending_payout_cents: number;
}

export interface LedgerCohortRow {
  cohort_id: number;
  cohort_title: string;
  course_title: string;
  instructor_name: string;
  enrollments_count: number;
  gross_cents: number;
  discount_cents: number;
  net_cents: number;
  refund_cents: number;
  net_platform_fee_cents: number;
  net_instructor_cents: number;
}

export function fetchAdminLedger(page = 1, pageSize = 10): Promise<{
  summary: LedgerSummary;
  rows: LedgerCohortRow[];
  pagination: PaginationMeta;
}> {
  return apiFetch(`/api/admin/ledger?page=${page}&pageSize=${pageSize}`);
}

export interface CertBranding {
  id: number;
  issuer_title: string;
  signatory_name: string;
  signatory_role: string;
  accent_hex: string;
  seal_text: string;
  updated_by: string;
  updated_at: string;
}

export function fetchCertBranding(): Promise<{ branding: CertBranding }> {
  return apiFetch('/api/admin/certs/branding');
}

export function saveCertBranding(payload: {
  issuer_title: string;
  signatory_name: string;
  signatory_role: string;
  accent_hex: string;
  seal_text: string;
}): Promise<{ branding: CertBranding }> {
  return apiFetch('/api/admin/certs/branding', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export interface CertEvent {
  id: number;
  cert_code: string;
  action: 'revoked' | 'reinstated';
  reason: string;
  actor_name: string;
  created_at: string;
}

export function fetchCertEvents(): Promise<{ events: CertEvent[] }> {
  return apiFetch('/api/admin/certs/events');
}

export function updateCertStatusWithReason(
  certCode: string,
  status: 'valid' | 'revoked',
  reason: string
): Promise<{ ok: boolean; status: string }> {
  return apiFetch(`/api/admin/certs/${encodeURIComponent(certCode)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason }),
  });
}

export interface ModerationReport {
  id: number;
  content_type: 'comment' | 'peer_review' | 'submission' | 'announcement';
  content_id: string;
  excerpt: string;
  reporter_name: string;
  reason: string;
  status: 'open' | 'hidden' | 'dismissed';
  resolution_note: string;
  resolved_by: string;
  created_at: string;
  resolved_at: string | null;
}

export function fetchModerationReports(status: 'open' | 'all' = 'all'): Promise<{ reports: ModerationReport[] }> {
  return apiFetch(`/api/admin/moderation?status=${status}`);
}

export function resolveModerationReport(
  id: number,
  status: 'hidden' | 'dismissed',
  resolution_note: string
): Promise<{ ok: boolean; status: string }> {
  return apiFetch(`/api/admin/moderation/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, resolution_note }),
  });
}

export interface PlatformBanner {
  id: number;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'maintenance';
  active: number;
  cta_label: string;
  created_by: string;
  created_at: string;
}

export function fetchBanners(): Promise<{ banners: PlatformBanner[] }> {
  return apiFetch('/api/admin/banners');
}

export function createBanner(payload: {
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'maintenance';
  cta_label: string;
}): Promise<{ id: number }> {
  return apiFetch('/api/admin/banners', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleBanner(id: number): Promise<{ ok: boolean; active: boolean }> {
  return apiFetch(`/api/admin/banners/${id}/toggle`, { method: 'PATCH' });
}

export function deleteBanner(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/banners/${id}`, { method: 'DELETE' });
}

export interface AdminWebhook {
  id: number;
  url: string;
  event_topic: string;
  secret_preview: string;
  active: number;
  created_at: string;
}

export interface WebhookDelivery {
  id: number;
  webhook_id: number;
  webhook_url: string;
  event_topic: string;
  status_code: number;
  response_ms: number;
  payload_preview: string;
  delivered_at: string;
}

export function fetchWebhooks(): Promise<{ webhooks: AdminWebhook[]; deliveries: WebhookDelivery[] }> {
  return apiFetch('/api/admin/webhooks');
}

export function createWebhook(url: string, event_topic: string): Promise<{ id: number; secret_preview: string }> {
  return apiFetch('/api/admin/webhooks', {
    method: 'POST',
    body: JSON.stringify({ url, event_topic }),
  });
}

export function testWebhook(id: number): Promise<{ ok: boolean; status_code: number; response_ms: number }> {
  return apiFetch(`/api/admin/webhooks/${id}/test`, { method: 'POST' });
}

export function deleteWebhook(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/webhooks/${id}`, { method: 'DELETE' });
}

export interface AdminApiKey {
  id: number;
  label: string;
  key_prefix: string;
  scopes: string;
  active: number;
  created_by: string;
  created_at: string;
  revoked_at: string | null;
}

export function fetchApiKeys(): Promise<{ keys: AdminApiKey[] }> {
  return apiFetch('/api/admin/api-keys');
}

export function createApiKey(label: string, scopes: string): Promise<{ id: number; key_prefix: string; secret: string }> {
  return apiFetch('/api/admin/api-keys', {
    method: 'POST',
    body: JSON.stringify({ label, scopes }),
  });
}

export function revokeApiKey(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/api-keys/${id}/revoke`, { method: 'PATCH' });
}

export interface FeatureFlag {
  id: number;
  flag_key: string;
  label: string;
  description: string;
  enabled: number;
  updated_by: string;
  updated_at: string;
}

export function fetchFeatureFlags(): Promise<{ flags: FeatureFlag[] }> {
  return apiFetch('/api/admin/feature-flags');
}

export function toggleFeatureFlag(id: number): Promise<{ ok: boolean; enabled: boolean }> {
  return apiFetch(`/api/admin/feature-flags/${id}/toggle`, { method: 'PATCH' });
}

export interface DbTableSummary {
  name: string;
  rows: number;
}

export function fetchBackupSummary(): Promise<{
  tables: DbTableSummary[];
  size_bytes: number;
  generated_at: string;
}> {
  return apiFetch('/api/admin/backup/summary');
}

export async function downloadDbSnapshot(): Promise<string> {
  const token = localStorage.getItem('skillcraft_token');
  const res = await fetch('/api/admin/backup/snapshot', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to export database snapshot');
  return res.text();
}

export async function downloadUserGdprJson(userId: number): Promise<string> {
  const token = localStorage.getItem('skillcraft_token');
  const res = await fetch(`/api/admin/users/${userId}/export.json`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Failed to export GDPR user package');
  return res.text();
}

export interface PlatformGuardrails {
  min_price_cents: number;
  max_price_cents: number;
  min_capacity: number;
  max_capacity: number;
  max_discount_percent: number;
  updated_by: string;
  updated_at: string;
}

export function fetchGuardrails(): Promise<{
  guardrails: PlatformGuardrails;
  violations: Array<{ cohort_id: number; cohort_title: string; course_title: string; price_cents: number; capacity: number }>;
}> {
  return apiFetch('/api/admin/guardrails');
}

export function saveGuardrails(payload: {
  min_price_dollars: number;
  max_price_dollars: number;
  min_capacity: number;
  max_capacity: number;
  max_discount_percent: number;
}): Promise<{ ok: boolean }> {
  return apiFetch('/api/admin/guardrails', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export interface GradingSlaPending {
  submission_id: number;
  submitted_at: string;
  hours_pending: number;
  overdue: boolean;
  student_name: string;
  assignment_title: string;
  cohort_title: string;
  course_title: string;
  instructor_id: number;
  instructor_name: string;
}

export interface InstructorSlaStat {
  instructor_id: number;
  instructor_name: string;
  pending_count: number;
  overdue_count: number;
  avg_turnaround_hours: number | null;
}

export function fetchGradingSla(thresholdHours = 72): Promise<{
  threshold_hours: number;
  pending: GradingSlaPending[];
  instructor_stats: InstructorSlaStat[];
}> {
  return apiFetch(`/api/admin/sla/grading?thresholdHours=${thresholdHours}`);
}

export interface AdminEmailLog {
  id: number;
  recipient_email: string;
  subject: string;
  template_key: string;
  body_html: string;
  status: string;
  sent_at: string;
}

export function fetchEmailLogs(): Promise<{ emails: AdminEmailLog[]; templates: string[] }> {
  return apiFetch('/api/admin/emails');
}

export function sendTestEmail(recipient_email: string, template_key: string): Promise<{ id: number }> {
  return apiFetch('/api/admin/emails/test', {
    method: 'POST',
    body: JSON.stringify({ recipient_email, template_key }),
  });
}

export interface AdminSearchResult {
  users: Array<{ id: number; name: string; email: string; role: string }>;
  cohorts: Array<{ id: number; title: string; status: string; course_title: string }>;
  certs: Array<{ cert_code: string; student_name: string; course_title: string; status: string }>;
  promos: Array<{ id: number; code: string; discount_type: string; discount_value: number; active: number }>;
}

export function searchAdminRecords(q: string): Promise<AdminSearchResult> {
  return apiFetch(`/api/admin/search?q=${encodeURIComponent(q)}`);
}

export async function downloadAdminCsv(kind: 'users' | 'ledger' | 'promos'): Promise<void> {
  const token = localStorage.getItem('skillcraft_token');
  const res = await fetch(`/api/admin/exports/${kind}.csv`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Failed to export ${kind} CSV`);
  const csv = await res.text();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `skillcraft-${kind}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
