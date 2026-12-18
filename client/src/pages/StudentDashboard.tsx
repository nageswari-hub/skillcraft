import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Lock,
  Radio,
  FileText,
  Award,
  Tag,
  Download,
  ExternalLink,
  MessageSquarePlus,
  ThumbsUp,
  ShoppingBag,
  Sparkles,
  Calendar,
  QrCode,
} from 'lucide-react';
import { apiFetch, formatDate, formatDateTime, formatUSD, User } from '../lib/api';
import { StudentHealthBadge } from '../features/student/StudentHealthBadge';
import { StudentTabShell } from '../features/student/StudentTabShell';
import { StudyNotesSection } from '../features/student/StudyNotesSection';
import { DripCountdownChip, ExportCalendarButton } from '../features/student/DripCountdownChip';
import { StudentProfileCard } from '../features/student/StudentProfileCard';
import { StudentCohortPeerDirectory } from '../features/student/StudentCohortPeerDirectory';
import { ModuleDiscussion } from '../features/student/ModuleDiscussion';
import { StudentStreakCard } from '../features/student/StudentStreakCard';
import { SessionReplayBookmarks } from '../features/student/SessionReplayBookmarks';
import {
  downloadStudentInvoicePdf,
  deleteStudentAssignmentDraft,
  fetchStudentAssignmentDrafts,
  fetchStudentPeerQueue,
  fetchStudentReviewVotes,
  fetchStudentSubmissionLinks,
  fetchStudentReferralWallet,
  fetchStudentTransferRequests,
  fetchStudentWaitlist,
  fetchStudentRsvps,
  joinStudentWaitlist,
  leaveStudentWaitlist,
  notifyStudentActivityChanged,
  requestStudentTransfer,
  replaceStudentSubmissionLinks,
  saveStudentAssignmentDraft,
  saveStudentPromoWallet,
  toggleStudentReviewVote,
  updateStudentRsvp,
} from '../features/student/api';
import type {
  StudentAssignmentDraft,
  StudentPeerQueueItem,
  StudentReferralWallet,
  StudentReviewVote,
  StudentSubmissionLink,
  StudentTransferRequest,
} from '../features/student/api';
import type { StudentSessionRsvp } from '../features/student/api';

interface DripModule {
  id: number;
  sort_order: number;
  title: string;
  lesson_type: string;
  duration_min: number;
  unlock_day: number;
  unlock_date: string;
  unlocked: boolean;
  completed: boolean;
  summary: string;
}

interface Enrollment {
  id: number;
  cohort_id: number;
  cohort_title: string;
  cohort_number: number;
  course_title: string;
  category: string;
  level: string;
  thumbnail_color: string;
  instructor_name: string;
  start_date: string;
  end_date: string;
  schedule_label: string;
  cohort_status: string;
  gross_cents: number;
  discount_cents: number;
  net_cents: number;
  promo_code: string | null;
  enrolled_at: string | null;
  progress_pct: number;
  completed_count: number;
  total_modules: number;
  unlocked_count: number;
  cert_code: string | null;
  modules: DripModule[];
}

interface LiveSession {
  id: number;
  cohort_id: number;
  title: string;
  cohort_title: string;
  course_title: string;
  scheduled_at: string;
  duration_min: number;
  meeting_url: string;
  status: 'scheduled' | 'live' | 'completed';
  is_checked_in: number;
  attended_count: number;
  enrolled_count: number;
}

interface PeerReview {
  id: number;
  reviewer_id: number;
  reviewer_name: string;
  rating: number;
  score: number;
  feedback: string;
}

interface PeerRubric {
  clarity: number;
  code: number;
  docs: number;
  impact: number;
}

interface PeerReviewForm extends PeerRubric {
  feedback: string;
}

const DEFAULT_PEER_REVIEW: PeerReviewForm = {
  clarity: 3,
  code: 3,
  docs: 3,
  impact: 3,
  feedback: '',
};

function calculatePeerScore(rubric: PeerRubric): number {
  return (rubric.clarity + rubric.code + rubric.docs + rubric.impact) * 5;
}

const PEER_RUBRIC_FIELDS: Array<{ key: keyof PeerRubric; label: string }> = [
  { key: 'clarity', label: 'Clarity' },
  { key: 'code', label: 'Code quality' },
  { key: 'docs', label: 'Documentation' },
  { key: 'impact', label: 'Impact' },
];

interface Submission {
  id: number;
  student_id: number;
  student_name: string;
  submission_url: string;
  notes: string;
  instructor_score: number | null;
  instructor_feedback: string;
  status: string;
  peer_reviews: PeerReview[];
}

interface Assignment {
  id: number;
  cohort_title: string;
  course_title: string;
  title: string;
  description: string;
  due_date: string;
  max_score: number;
  peer_reviews_required: number;
  my_submission: Submission | null;
  submissions: Submission[];
}

interface Certificate {
  cert_code: string;
  course_title: string;
  cohort_title: string;
  student_name: string;
  instructor_name: string;
  completion_score: number;
  attendance_rate: number;
  issued_at: string;
  status: string;
}

interface CatalogCourse {
  id: number;
  title: string;
  category: string;
  level: string;
  description: string;
  instructor_name: string;
  thumbnail_color: string;
  cohorts: Array<{
    id: number;
    cohort_number: number;
    title: string;
    start_date: string;
    end_date: string;
    price_cents: number;
    capacity: number;
    enrolled_count: number;
    status: string;
    schedule_label: string;
    is_enrolled: boolean;
  }>;
  modules: Array<{ id: number; title: string; unlock_day: number; lesson_type: string }>;
}

interface Props {
  user: User | null;
  onSwitchRole: (role: 'student' | 'instructor' | 'admin') => Promise<void>;
}

const AVAILABLE_PROMOS = [
  { code: 'EARLY25', label: '25% off' },
  { code: 'CRAFT50', label: '$50 off' },
];

export const StudentDashboard: React.FC<Props> = ({ user, onSwitchRole }) => {
  const [tab, setTab] = useState<'cohorts' | 'sessions' | 'assignments' | 'certificates' | 'notes' | 'catalog'>('cohorts');
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [rsvps, setRsvps] = useState<Record<number, StudentSessionRsvp>>({});
  const [rsvpSaving, setRsvpSaving] = useState<number | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [peerQueue, setPeerQueue] = useState<StudentPeerQueueItem[]>([]);
  const [guidedReview, setGuidedReview] = useState<StudentPeerQueueItem | null>(null);
  const [peerReviewSubmitting, setPeerReviewSubmitting] = useState(false);
  const [reviewVotes, setReviewVotes] = useState<Record<number, StudentReviewVote>>({});
  const [voteSaving, setVoteSaving] = useState<number | null>(null);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [catalog, setCatalog] = useState<CatalogCourse[]>([]);
  const [waitlistedCohorts, setWaitlistedCohorts] = useState<Record<number, true>>({});
  const [waitlistSaving, setWaitlistSaving] = useState<number | null>(null);
  const [transferRequests, setTransferRequests] = useState<Record<number, StudentTransferRequest>>({});
  const [transferSaving, setTransferSaving] = useState<number | null>(null);
  const [billingOpen, setBillingOpen] = useState<number | null>(null);
  const [invoiceDownloading, setInvoiceDownloading] = useState<number | null>(null);
  const [referralWallet, setReferralWallet] = useState<StudentReferralWallet | null>(null);
  const [promoWalletSaving, setPromoWalletSaving] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Check-in inputs keyed by session id
  const [checkinCodes, setCheckinCodes] = useState<Record<number, string>>({});
  const [qrCheckinSession, setQrCheckinSession] = useState<number | null>(null);
  const [qrPayload, setQrPayload] = useState('');
  const [qrSubmitting, setQrSubmitting] = useState(false);
  const [qrError, setQrError] = useState('');
  // Assignment submission state
  const [submitForm, setSubmitForm] = useState<Record<number, { url: string; notes: string }>>({});
  const [draftStatus, setDraftStatus] = useState<Record<number, string>>({});
  const savedDrafts = useRef<Record<number, string>>({});
  const [submissionLinks, setSubmissionLinks] = useState<Record<number, StudentSubmissionLink[]>>({});
  const [assignmentSaving, setAssignmentSaving] = useState<number | null>(null);
  const nextSubmissionLinkId = useRef(-1);
  // Peer review state keyed by submission id
  const [peerForm, setPeerForm] = useState<Record<number, PeerReviewForm>>({});
  // Checkout promo modal state
  const [checkoutCohort, setCheckoutCohort] = useState<{
    id: number;
    courseTitle: string;
    cohortTitle: string;
    priceCents: number;
  } | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoPreview, setPromoPreview] = useState<{
    valid: boolean;
    discount_cents: number;
    final_cents: number;
    code: string;
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [enrRes, sesRes, asgRes, certRes, catRes, rsvpRes, draftRes, linkRes, queueRes, voteRes, waitlistRes, transferRes, referralRes] = await Promise.all([
        apiFetch<{ enrollments: Enrollment[] }>('/api/courses/enrollments/my'),
        apiFetch<{ sessions: LiveSession[] }>('/api/sessions'),
        apiFetch<{ assignments: Assignment[] }>('/api/assignments'),
        apiFetch<{ certificates: Certificate[] }>('/api/certificates'),
        apiFetch<{ courses: CatalogCourse[] }>('/api/courses'),
        fetchStudentRsvps(),
        fetchStudentAssignmentDrafts(),
        fetchStudentSubmissionLinks(),
        fetchStudentPeerQueue(),
        fetchStudentReviewVotes(),
        fetchStudentWaitlist(),
        fetchStudentTransferRequests(),
        fetchStudentReferralWallet(),
      ]);
      setEnrollments(enrRes.enrollments);
      setSessions(sesRes.sessions);
      setAssignments(asgRes.assignments);
      setPeerQueue(queueRes.queue);
      setReviewVotes(Object.fromEntries(voteRes.votes.map((vote) => [vote.review_id, vote])));
      setCertificates(certRes.certificates);
      setCatalog(catRes.courses);
      const waitlisted: Record<number, true> = {};
      for (const entry of waitlistRes.waitlist) waitlisted[entry.cohort_id] = true;
      setWaitlistedCohorts(waitlisted);
      const latestTransferRequests: Record<number, StudentTransferRequest> = {};
      for (const request of transferRes.requests) {
        if (!latestTransferRequests[request.source_enrollment_id]) {
          latestTransferRequests[request.source_enrollment_id] = request;
        }
      }
      setTransferRequests(latestTransferRequests);
      setReferralWallet(referralRes);
      setRsvps(Object.fromEntries(rsvpRes.rsvps.map((rsvp) => [rsvp.session_id, rsvp])));
      const linksByAssignment: Record<number, StudentSubmissionLink[]> = {};
      for (const link of linkRes.links) {
        (linksByAssignment[link.assignment_id] ??= []).push(link);
      }
      setSubmissionLinks(linksByAssignment);
      const draftsById = new Map<number, StudentAssignmentDraft>(
        draftRes.drafts.map((draft) => [draft.assignment_id, draft])
      );
      setSubmitForm((current) => {
        const next = { ...current };
        for (const assignment of asgRes.assignments) {
          if (assignment.my_submission) {
            delete next[assignment.id];
            delete savedDrafts.current[assignment.id];
            continue;
          }
          const draft = draftsById.get(assignment.id);
          if (draft) {
            const form = { url: draft.submission_url, notes: draft.notes };
            next[assignment.id] = form;
            savedDrafts.current[assignment.id] = JSON.stringify(form);
          }
        }
        return next;
      });
      setDraftStatus((current) => {
        const next = { ...current };
        for (const assignment of asgRes.assignments) {
          if (assignment.my_submission) delete next[assignment.id];
          else if (draftsById.has(assignment.id)) next[assignment.id] = 'Draft saved';
        }
        return next;
      });
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) void loadAll();
  }, [user?.id]);

  useEffect(() => {
    const timers: number[] = [];
    for (const assignment of assignments) {
      if (assignment.my_submission) continue;
      const form = submitForm[assignment.id];
      if (!form) continue;
      const contentKey = JSON.stringify(form);
      if (savedDrafts.current[assignment.id] === contentKey) continue;
      const hasContent = Boolean(form.url.trim() || form.notes.trim());
      if (!hasContent && savedDrafts.current[assignment.id] === undefined) continue;

      const timer = window.setTimeout(async () => {
        setDraftStatus((current) => ({ ...current, [assignment.id]: 'Saving draft...' }));
        try {
          if (hasContent) {
            await saveStudentAssignmentDraft(assignment.id, form.url, form.notes);
          } else {
            await deleteStudentAssignmentDraft(assignment.id);
          }
          savedDrafts.current[assignment.id] = contentKey;
          setDraftStatus((current) => ({
            ...current,
            [assignment.id]: hasContent ? 'Draft saved' : 'Draft cleared',
          }));
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Failed to save assignment draft';
          setDraftStatus((current) => ({ ...current, [assignment.id]: `Draft save failed: ${message}` }));
        }
      }, 3000);
      timers.push(timer);
    }

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [assignments, submitForm]);

  if (!user) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <h2 className="text-xl font-bold mb-2">Student Dashboard</h2>
        <p className="text-slate-600 mb-4">Sign in as a demo student to explore cohorts, drip schedules, and check-ins.</p>
        <button
          onClick={() => onSwitchRole('student')}
          className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-semibold cursor-pointer"
        >
          Enter Student Demo
        </button>
      </div>
    );
  }

  const toggleModule = async (enrollmentId: number, moduleId: number) => {
    try {
      await apiFetch(`/api/courses/enrollments/${enrollmentId}/modules/${moduleId}/toggle`, { method: 'POST' });
      notifyStudentActivityChanged();
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  const handleCheckin = async (sessionId: number) => {
    const code = checkinCodes[sessionId] || '';
    try {
      const res = await apiFetch<{ message: string }>(`/api/sessions/${sessionId}/checkin`, {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      notifyStudentActivityChanged();
      setBanner({ type: 'ok', text: res.message });
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  const handleQrCheckin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (qrCheckinSession === null) return;
    setQrSubmitting(true);
    setQrError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/student/checkin-qr', {
        method: 'POST',
        body: JSON.stringify({ payload: qrPayload.trim(), session_id: qrCheckinSession }),
      });
      notifyStudentActivityChanged();
      setBanner({ type: 'ok', text: res.message });
      setQrCheckinSession(null);
      setQrPayload('');
      await loadAll();
    } catch (e) {
      setQrError((e as Error).message);
    } finally {
      setQrSubmitting(false);
    }
  };

  const handleRsvp = async (sessionId: number, update: { attending?: boolean; remind_me?: boolean }) => {
    setRsvpSaving(sessionId);
    try {
      const { rsvp } = await updateStudentRsvp(sessionId, update);
      setRsvps((current) => ({ ...current, [sessionId]: rsvp }));
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setRsvpSaving(null);
    }
  };

  const handleAssignmentSubmit = async (assignmentId: number) => {
    const form = submitForm[assignmentId];
    if (!form?.url.trim()) {
      setBanner({ type: 'err', text: 'Please enter a GitHub or live project URL' });
      return;
    }
    const links = submissionLinks[assignmentId] || [];
    if (links.some((link) => !link.url.trim())) {
      setBanner({ type: 'err', text: 'Complete or remove each submission attachment before submitting' });
      return;
    }
    setAssignmentSaving(assignmentId);
    try {
      await replaceStudentSubmissionLinks(
        assignmentId,
        links.map(({ link_type, url }) => ({ link_type, url: url.trim() }))
      );
      await apiFetch(`/api/assignments/${assignmentId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ submission_url: form.url, notes: form.notes || '' }),
      });
      setSubmitForm((current) => {
        const next = { ...current };
        delete next[assignmentId];
        return next;
      });
      delete savedDrafts.current[assignmentId];
      setDraftStatus((current) => {
        const next = { ...current };
        delete next[assignmentId];
        return next;
      });
      try {
        await deleteStudentAssignmentDraft(assignmentId);
      } catch (e) {
        setBanner({
          type: 'err',
          text: `Assignment submitted, but draft cleanup failed: ${(e as Error).message}`,
        });
        await loadAll();
        return;
      }
      notifyStudentActivityChanged();
      setBanner({ type: 'ok', text: 'Assignment submitted for instructor & peer review!' });
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setAssignmentSaving(null);
    }
  };

  const handlePeerReview = async (submissionId: number) => {
    const form = peerForm[submissionId] || DEFAULT_PEER_REVIEW;
    if (!form?.feedback.trim()) {
      setBanner({ type: 'err', text: 'Please write constructive peer review feedback' });
      return;
    }
    setPeerReviewSubmitting(true);
    try {
      await apiFetch(`/api/assignments/submissions/${submissionId}/peer-review`, {
        method: 'POST',
        body: JSON.stringify({
          rating: Math.round((form.clarity + form.code + form.docs + form.impact) / 4),
          score: calculatePeerScore(form),
          feedback: form.feedback,
          rubric: {
            clarity: form.clarity,
            code: form.code,
            docs: form.docs,
            impact: form.impact,
          },
        }),
      });
      setGuidedReview(null);
      notifyStudentActivityChanged();
      setBanner({ type: 'ok', text: 'Peer review recorded!' });
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setPeerReviewSubmitting(false);
    }
  };

  const updatePeerRubric = (submissionId: number, field: keyof PeerRubric, value: number) => {
    setPeerForm((current) => ({
      ...current,
      [submissionId]: {
        ...DEFAULT_PEER_REVIEW,
        ...current[submissionId],
        [field]: value,
      },
    }));
  };

  const updatePeerFeedback = (submissionId: number, feedback: string) => {
    setPeerForm((current) => ({
      ...current,
      [submissionId]: {
        ...DEFAULT_PEER_REVIEW,
        ...current[submissionId],
        feedback,
      },
    }));
  };

  const handleReviewVote = async (reviewId: number) => {
    setVoteSaving(reviewId);
    try {
      const vote = await toggleStudentReviewVote(reviewId);
      setReviewVotes((current) => ({ ...current, [reviewId]: vote }));
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setVoteSaving(null);
    }
  };

  const handleClaimCertificate = async (enrollmentId: number) => {
    try {
      const res = await apiFetch<{ certificate: Certificate }>('/api/certificates/issue', {
        method: 'POST',
        body: JSON.stringify({ enrollment_id: enrollmentId }),
      });
      setBanner({ type: 'ok', text: `Certificate issued: ${res.certificate.cert_code}` });
      setTab('certificates');
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  const handleInvoiceDownload = async (enrollmentId: number) => {
    setInvoiceDownloading(enrollmentId);
    try {
      await downloadStudentInvoicePdf(enrollmentId);
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setInvoiceDownloading(null);
    }
  };

  const handleValidatePromo = async (promoToApply?: string) => {
    if (!checkoutCohort) return;
    const code = (promoToApply ?? promoCode).trim().toUpperCase();
    if (!code) {
      setBanner({ type: 'err', text: 'Enter or choose a promo code first' });
      return;
    }
    try {
      const res = await apiFetch<{
        valid: boolean;
        code: string;
        discount_cents: number;
        final_cents: number;
      }>('/api/promos/validate', {
        method: 'POST',
        body: JSON.stringify({ code, price_cents: checkoutCohort.priceCents }),
      });
      setPromoCode(res.code);
      setPromoPreview(res);
      setBanner({ type: 'ok', text: `Promo ${res.code} applied!` });
    } catch (e) {
      setPromoPreview(null);
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  const handlePromoWalletToggle = async (code: string) => {
    if (!referralWallet) return;
    setPromoWalletSaving(code);
    try {
      const saved = referralWallet.saved_promo_codes.includes(code);
      const codes = saved
        ? referralWallet.saved_promo_codes.filter((item) => item !== code)
        : [...referralWallet.saved_promo_codes, code];
      const wallet = await saveStudentPromoWallet(codes);
      setReferralWallet(wallet);
      setBanner({ type: 'ok', text: saved ? `${code} removed from your promo wallet.` : `${code} saved to your promo wallet.` });
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setPromoWalletSaving(null);
    }
  };

  const handleCopyReferralCode = async () => {
    if (!referralWallet) return;
    try {
      await navigator.clipboard.writeText(referralWallet.referral_code);
      setBanner({ type: 'ok', text: 'Referral code copied.' });
    } catch {
      setBanner({
        type: 'err',
        text: `Could not copy automatically. Select and copy ${referralWallet.referral_code}.`,
      });
    }
  };

  const handleEnroll = async () => {
    if (!checkoutCohort) return;
    try {
      await apiFetch(`/api/courses/cohorts/${checkoutCohort.id}/enroll`, {
        method: 'POST',
        body: JSON.stringify({ promoCode: promoPreview?.code || promoCode || undefined }),
      });
      setBanner({ type: 'ok', text: `Enrolled in ${checkoutCohort.cohortTitle}!` });
      setCheckoutCohort(null);
      setPromoCode('');
      setPromoPreview(null);
      setTab('cohorts');
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  const handleWaitlistToggle = async (cohortId: number) => {
    setWaitlistSaving(cohortId);
    try {
      if (waitlistedCohorts[cohortId]) {
        await leaveStudentWaitlist(cohortId);
        setBanner({ type: 'ok', text: 'You left the cohort waitlist.' });
      } else {
        await joinStudentWaitlist(cohortId);
        setBanner({ type: 'ok', text: 'You joined the cohort waitlist.' });
      }
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setWaitlistSaving(null);
    }
  };

  const handleDeferralRequest = async (enrollmentId: number) => {
    setTransferSaving(enrollmentId);
    try {
      const request = await requestStudentTransfer(enrollmentId);
      setBanner({
        type: 'ok',
        text: `Deferral request sent for ${request.target_cohort_title}.`,
      });
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    } finally {
      setTransferSaving(null);
    }
  };

  const liveSessionsCount = sessions.filter((s) => s.status === 'live').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Student Learning Dashboard</h1>
            <StudentHealthBadge />
          </div>
          <p className="text-sm text-slate-600">
            Track your drip curriculum, check into live workshops, peer-review projects, and download verified credentials.
          </p>
        </div>
        <button
          onClick={() => setTab('catalog')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <ShoppingBag className="h-4 w-4" />
          Browse & Enroll Cohorts
        </button>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between ${
            banner.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="text-xs underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Enrolled Cohorts</div>
          <div className="text-2xl font-bold mt-1">{enrollments.length}</div>
          <div className="text-xs text-slate-500 mt-1">Active & completed tracks</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Live Workshops Now</div>
          <div className="text-2xl font-bold mt-1 text-rose-600 flex items-center gap-2">
            {liveSessionsCount}
            {liveSessionsCount > 0 && <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping" />}
          </div>
          <div className="text-xs text-slate-500 mt-1">Use code LIVE26 in Check-In</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Assignments</div>
          <div className="text-2xl font-bold mt-1">{assignments.length}</div>
          <div className="text-xs text-slate-500 mt-1">Peer + Instructor graded</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Verified Certificates</div>
          <div className="text-2xl font-bold mt-1 text-emerald-600">{certificates.length}</div>
          <div className="text-xs text-slate-500 mt-1">QR + PDF verifiable</div>
        </div>
      </div>

      <StudentProfileCard user={user} />
      <StudentStreakCard />

      {/* Sub-navigation Tabs */}
      <StudentTabShell
        tabs={[
          { id: 'cohorts', label: 'My Cohorts & Drip Schedule', icon: BookOpen },
          { id: 'sessions', label: `Live Check-In (${sessions.length})`, icon: Radio },
          { id: 'assignments', label: `Assignments & Peer Review (${assignments.length})`, icon: FileText },
          { id: 'certificates', label: `Certificates (${certificates.length})`, icon: Award },
          { id: 'notes', label: 'Study Notes', icon: Sparkles },
          { id: 'catalog', label: 'Cohort Catalog & Promos', icon: Tag },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      >

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          Loading student workspace...
        </div>
      ) : (
        <>
          {/* TAB 1: Cohorts & Drip Schedule */}
          {tab === 'cohorts' && (
            <div className="space-y-6">
              {enrollments.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                  <p className="text-slate-600 mb-3">You are not enrolled in any cohort yet.</p>
                  <button
                    onClick={() => setTab('catalog')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
                  >
                    Explore Cohort Catalog
                  </button>
                </div>
              ) : (
                enrollments.map((enr) => (
                  <div key={enr.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                    <div
                      className="p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                      style={{ background: `linear-gradient(135deg, ${enr.thumbnail_color}, #0f172a)` }}
                    >
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/80 mb-1">
                          <span>{enr.category}</span>
                          <span>·</span>
                          <span>{enr.cohort_title}</span>
                          <span className="px-2 py-0.5 rounded-full bg-white/20 text-white">{enr.cohort_status}</span>
                        </div>
                        <h2 className="text-xl font-bold">{enr.course_title}</h2>
                        <div className="text-xs text-white/85 mt-1 flex flex-wrap gap-3">
                          <span>Instructor: {enr.instructor_name}</span>
                          <span>·</span>
                          <span>{enr.schedule_label}</span>
                          <span>·</span>
                          <span>
                            {formatDate(enr.start_date)} – {formatDate(enr.end_date)}
                          </span>
                        </div>
                      </div>
                      <div className="bg-white/10 backdrop-blur rounded-xl p-3.5 min-w-[200px]">
                        <div className="flex justify-between text-xs font-semibold mb-1.5">
                          <span>Drip Progress</span>
                          <span>{enr.progress_pct}%</span>
                        </div>
                        <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 rounded-full transition-all"
                            style={{ width: `${enr.progress_pct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-white/80 mt-1.5">
                          {enr.completed_count}/{enr.total_modules} modules done · {enr.unlocked_count} unlocked
                        </div>
                        {!enr.cert_code && enr.progress_pct >= 50 && (
                          <button
                            onClick={() => handleClaimCertificate(enr.id)}
                            className="mt-2.5 w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition cursor-pointer"
                          >
                            Claim Verified Certificate
                          </button>
                        )}
                        {enr.cert_code && (
                          <Link
                            to={`/verify/${enr.cert_code}`}
                            className="mt-2.5 block text-center w-full py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold"
                          >
                            View Cert ({enr.cert_code})
                          </Link>
                        )}
                        {enr.cohort_status !== 'completed' && (
                          transferRequests[enr.id]?.status === 'pending' ? (
                            <p className="mt-2.5 text-center text-xs font-semibold text-white/90">
                              Deferral requested: {transferRequests[enr.id].target_cohort_title}
                            </p>
                          ) : (
                            <button
                              type="button"
                              disabled={transferSaving === enr.id}
                              onClick={() => void handleDeferralRequest(enr.id)}
                              className="mt-2.5 w-full rounded-lg border border-white/50 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {transferSaving === enr.id ? 'Sending request...' : 'Request deferral to next cohort'}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="border-b border-slate-200 px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          aria-expanded={billingOpen === enr.id}
                          aria-controls={`billing-${enr.id}`}
                          onClick={() => setBillingOpen((current) => current === enr.id ? null : enr.id)}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-4 w-4" />
                          Billing & Receipts
                        </button>
                        <StudentCohortPeerDirectory cohortId={enr.cohort_id} cohortTitle={enr.cohort_title} />
                      </div>
                      {billingOpen === enr.id && (
                        <div id={`billing-${enr.id}`} className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <div className="grid gap-2 text-sm sm:grid-cols-2">
                            <span className="text-slate-500">Enrollment #{enr.id}</span>
                            <span className="text-slate-700">Date: {formatDate(enr.enrolled_at)}</span>
                            <span className="text-slate-500">Tuition: {formatUSD(enr.gross_cents)}</span>
                            <span className="text-slate-500">
                              Discount{enr.promo_code ? ` (${enr.promo_code})` : ''}: -{formatUSD(enr.discount_cents)}
                            </span>
                            <span className="font-bold text-slate-900">
                              Amount recorded: {formatUSD(enr.net_cents)}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={invoiceDownloading === enr.id}
                            onClick={() => void handleInvoiceDownload(enr.id)}
                            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <Download className="h-4 w-4" />
                            {invoiceDownloading === enr.id ? 'Preparing PDF...' : 'Download receipt PDF'}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Drip Curriculum Schedule
                        </h3>
                        <ExportCalendarButton />
                      </div>
                      <div className="divide-y divide-slate-100">
                        {enr.modules.map((m) => (
                          <div
                            key={m.id}
                            className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              !m.unlocked ? 'opacity-60' : ''
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <button
                                disabled={!m.unlocked}
                                onClick={() => toggleModule(enr.id, m.id)}
                                className={`mt-0.5 h-6 w-6 rounded-full flex items-center justify-center shrink-0 transition ${
                                  !m.unlocked
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                    : m.completed
                                      ? 'bg-emerald-600 text-white cursor-pointer'
                                      : 'border-2 border-slate-300 hover:border-indigo-600 text-transparent cursor-pointer'
                                }`}
                                title={m.unlocked ? 'Toggle module completion' : `Locked until ${m.unlock_date}`}
                              >
                                {!m.unlocked ? <Lock className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-4 w-4" />}
                              </button>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-sm text-slate-900">{m.title}</span>
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 capitalize font-medium">
                                    {m.lesson_type} · {m.duration_min}m
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">{m.summary}</p>
                                {m.unlocked && <ModuleDiscussion moduleId={m.id} cohortId={enr.cohort_id} />}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-xs flex-wrap">
                              <DripCountdownChip unlockDate={m.unlock_date} unlocked={m.unlocked} />
                              {!m.unlocked && (
                                <span className="text-slate-500">
                                  {formatDate(m.unlock_date)} (Day {m.unlock_day})
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: Live Sessions & Check-In */}
          {tab === 'sessions' && (
            <div className="grid gap-4">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className={`bg-white rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    s.status === 'live' ? 'border-rose-300 ring-2 ring-rose-100' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {s.status === 'live' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-600 text-white">
                          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                          LIVE NOW
                        </span>
                      )}
                      {s.status === 'scheduled' && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                          Upcoming
                        </span>
                      )}
                      {s.status === 'completed' && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                          Completed
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-500">
                        {s.course_title} · {s.cohort_title}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{s.title}</h3>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                      <span>{formatDateTime(s.scheduled_at)}</span>
                      <span>·</span>
                      <span>{s.duration_min} mins</span>
                      <span>·</span>
                      <span>
                        Attendance: {s.attended_count}/{s.enrolled_count} checked in
                      </span>
                    </div>
                    {s.status === 'completed' && (
                      <SessionReplayBookmarks
                        sessionId={s.id}
                        meetingUrl={s.meeting_url}
                        durationMin={s.duration_min}
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {s.status === 'scheduled' && new Date(s.scheduled_at).getTime() > Date.now() && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          aria-pressed={Boolean(rsvps[s.id]?.attending)}
                          disabled={rsvpSaving === s.id}
                          onClick={() =>
                            void handleRsvp(s.id, { attending: !rsvps[s.id]?.attending })
                          }
                          className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                            rsvps[s.id]?.attending
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                          } disabled:opacity-50`}
                        >
                          {rsvps[s.id]?.attending ? 'Attending' : 'Attend'}
                        </button>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <input
                            type="checkbox"
                            checked={Boolean(rsvps[s.id]?.remind_me)}
                            disabled={!rsvps[s.id]?.attending || rsvpSaving === s.id}
                            onChange={(e) => void handleRsvp(s.id, { remind_me: e.target.checked })}
                          />
                          Remind me
                        </label>
                      </div>
                    )}
                    {s.is_checked_in ? (
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-semibold border border-emerald-200">
                        <CheckCircle2 className="h-4 w-4" />
                        Checked In
                      </span>
                    ) : s.status === 'live' ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Code (e.g. LIVE26)"
                          value={checkinCodes[s.id] || ''}
                          onChange={(e) => setCheckinCodes({ ...checkinCodes, [s.id]: e.target.value })}
                          className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase w-40 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          onClick={() => handleCheckin(s.id)}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition cursor-pointer"
                        >
                          Check In Live
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQrCheckinSession(s.id);
                            setQrPayload('');
                            setQrError('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <QrCode className="h-4 w-4" />
                          Scan / Paste QR
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 italic">
                        {s.status === 'scheduled' ? 'Check-in opens when instructor goes live' : 'Session ended'}
                      </span>
                    )}
                    <a
                      href={s.meeting_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      Workshop Room
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: Assignments & Peer Review */}
          {tab === 'assignments' && (
            <div className="space-y-6">
              {peerQueue.length > 0 && (
                <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="font-bold text-indigo-950">Guided peer review queue</div>
                    <p className="mt-1 text-sm text-indigo-800">
                      {peerQueue.filter((item) => item.peer_review_count < 2).length} submission(s) have fewer
                      than 2 reviews. Start with {peerQueue[0].student_name} on {peerQueue[0].assignment_title}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGuidedReview(peerQueue[0])}
                    className="shrink-0 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"
                  >
                    Review next peer
                  </button>
                </div>
              )}
              {assignments.map((a) => (
                <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-indigo-600 uppercase">
                        {a.course_title} · {a.cohort_title}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">{a.title}</h3>
                      <p className="text-sm text-slate-600 mt-1">{a.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-slate-500">Due {formatDate(a.due_date)}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Max {a.max_score} pts · {a.peer_reviews_required} peer reviews req.
                      </div>
                    </div>
                  </div>

                  {/* My Submission */}
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Your Submission
                    </div>
                    {a.my_submission ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <a
                            href={a.my_submission.submission_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                          >
                            {a.my_submission.submission_url}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              a.my_submission.status === 'reviewed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {a.my_submission.status === 'reviewed'
                              ? `Graded: ${a.my_submission.instructor_score}/${a.max_score}`
                              : 'Awaiting Instructor Review'}
                          </span>
                        </div>
                        {(submissionLinks[a.id] || []).length > 0 && (
                          <div aria-label="Submission attachments" className="flex flex-wrap gap-2">
                            {(submissionLinks[a.id] || []).map((link) => (
                              <a
                                key={link.id}
                                href={link.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                              >
                                {link.link_type === 'github' ? 'GitHub' : link.link_type === 'loom' ? 'Loom' : 'Figma'}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                            {guidedReview && (
                              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                                <section
                                  role="dialog"
                                  aria-modal="true"
                                  aria-labelledby="guided-peer-review-title"
                                  className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
                                >
                                  <div className="flex items-start justify-between gap-4">
                                    <div>
                                      <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Guided peer review</p>
                                      <h2 id="guided-peer-review-title" className="mt-1 text-xl font-bold text-slate-900">
                                        {guidedReview.assignment_title}
                                      </h2>
                                      <p className="mt-1 text-sm text-slate-600">
                                        Review {guidedReview.student_name} · {guidedReview.peer_review_count} existing review(s)
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      aria-label="Close guided peer review"
                                      onClick={() => setGuidedReview(null)}
                                      className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                                    >
                                      Close
                                    </button>
                                  </div>
                                  <div className="mt-5 space-y-4">
                                    <div className="rounded-xl bg-slate-50 p-4">
                                      <a
                                        href={guidedReview.submission_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="break-all text-sm font-semibold text-indigo-700 hover:underline"
                                      >
                                        Open project submission
                                        <ExternalLink className="ml-1 inline h-3.5 w-3.5" />
                                      </a>
                                      {guidedReview.notes && (
                                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{guidedReview.notes}</p>
                                      )}
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                      {PEER_RUBRIC_FIELDS.map(({ key, label }) => {
                                        const value = peerForm[guidedReview.submission_id]?.[key] ?? DEFAULT_PEER_REVIEW[key];
                                        return (
                                          <label key={key} className="space-y-1 text-sm font-semibold text-slate-700">
                                            <span className="flex items-center justify-between">
                                              {label}
                                              <span className="text-xs font-medium text-slate-500">{value}/5</span>
                                            </span>
                                            <input
                                              type="range"
                                              min={1}
                                              max={5}
                                              step={1}
                                              value={value}
                                              aria-label={`${label} rating`}
                                              onChange={(event) =>
                                                updatePeerRubric(
                                                  guidedReview.submission_id,
                                                  key,
                                                  Number(event.target.value)
                                                )
                                              }
                                              className="w-full accent-indigo-600"
                                            />
                                          </label>
                                        );
                                      })}
                                    </div>
                                    <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-900">
                                      Auto-computed score: {calculatePeerScore(
                                        peerForm[guidedReview.submission_id] || DEFAULT_PEER_REVIEW
                                      )}/100
                                    </p>
                                    <label className="block space-y-1 text-sm font-semibold text-slate-700">
                                      Constructive feedback
                                      <textarea
                                        rows={4}
                                        value={peerForm[guidedReview.submission_id]?.feedback || ''}
                                        onChange={(event) =>
                                          updatePeerFeedback(guidedReview.submission_id, event.target.value)
                                        }
                                        placeholder="Share a helpful strength and one actionable suggestion..."
                                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-normal"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      disabled={peerReviewSubmitting}
                                      onClick={() => void handlePeerReview(guidedReview.submission_id)}
                                      className="w-full rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      {peerReviewSubmitting ? 'Submitting review...' : 'Submit peer review'}
                                    </button>
                                  </div>
                                </section>
                              </div>
                            )}
                          </div>
                        )}
                        {a.my_submission.notes && <p className="text-xs text-slate-600">{a.my_submission.notes}</p>}
                        {a.my_submission.instructor_feedback && (
                          <div className="mt-2 p-3 rounded-lg bg-white border border-emerald-200 text-xs text-slate-700">
                            <strong className="text-emerald-700">Instructor Feedback: </strong>
                            {a.my_submission.instructor_feedback}
                          </div>
                        )}
                        {a.my_submission.peer_reviews.length > 0 && (
                          <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Peer feedback received
                            </div>
                            {a.my_submission.peer_reviews.map((review) => {
                              const vote = reviewVotes[review.id];
                              const helpfulCount = vote?.helpful_count ?? 0;
                              const hasVoted = vote?.voted ?? false;
                              return (
                                <div key={review.id} className="rounded-xl border border-slate-200 bg-white p-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-800">
                                      {review.reviewer_name} · {review.rating}/5 · {review.score}/100
                                    </span>
                                    <button
                                      type="button"
                                      aria-pressed={hasVoted}
                                      aria-label={`${hasVoted ? 'Remove helpful vote' : 'Mark review helpful'} (${helpfulCount} helpful votes)`}
                                      disabled={voteSaving === review.id}
                                      onClick={() => void handleReviewVote(review.id)}
                                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-50 ${
                                        hasVoted
                                          ? 'bg-indigo-100 text-indigo-800'
                                          : 'bg-slate-100 text-slate-700 hover:bg-indigo-50'
                                      }`}
                                    >
                                      <ThumbsUp className="h-3.5 w-3.5" />
                                      Helpful · {helpfulCount}
                                    </button>
                                  </div>
                                  <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">{review.feedback}</p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-3 gap-2">
                        <input
                          type="url"
                          placeholder="GitHub / Demo URL (https://...)"
                          value={submitForm[a.id]?.url || ''}
                          onChange={(e) =>
                            setSubmitForm((current) => ({
                              ...current,
                              [a.id]: { url: e.target.value, notes: current[a.id]?.notes || '' },
                            }))
                          }
                          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Implementation notes..."
                          value={submitForm[a.id]?.notes || ''}
                          onChange={(e) =>
                            setSubmitForm((current) => ({
                              ...current,
                              [a.id]: { url: current[a.id]?.url || '', notes: e.target.value },
                            }))
                          }
                          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                        />
                        <div className="sm:col-span-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">Optional link attachments</span>
                            <button
                              type="button"
                              disabled={(submissionLinks[a.id] || []).length >= 20}
                              onClick={() =>
                                setSubmissionLinks((current) => ({
                                  ...current,
                                  [a.id]: [
                                    ...(current[a.id] || []),
                                    {
                                      id: nextSubmissionLinkId.current--,
                                      assignment_id: a.id,
                                      link_type: 'github',
                                      url: '',
                                    },
                                  ],
                                }))
                              }
                              className="text-xs font-semibold text-indigo-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              + Add GitHub, Loom, or Figma link
                            </button>
                          </div>
                          {(submissionLinks[a.id] || []).map((link, index) => (
                            <div key={link.id} className="grid sm:grid-cols-[8rem_1fr_auto] gap-2">
                              <select
                                aria-label={`Attachment ${index + 1} type`}
                                value={link.link_type}
                                onChange={(event) => {
                                  const type = event.target.value;
                                  if (type !== 'github' && type !== 'loom' && type !== 'figma') return;
                                  setSubmissionLinks((current) => ({
                                    ...current,
                                    [a.id]: (current[a.id] || []).map((item) =>
                                      item.id === link.id ? { ...item, link_type: type } : item
                                    ),
                                  }));
                                }}
                                className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm"
                              >
                                <option value="github">GitHub</option>
                                <option value="loom">Loom</option>
                                <option value="figma">Figma</option>
                              </select>
                              <input
                                type="url"
                                aria-label={`${link.link_type} attachment URL`}
                                placeholder="https://..."
                                value={link.url}
                                onChange={(event) =>
                                  setSubmissionLinks((current) => ({
                                    ...current,
                                    [a.id]: (current[a.id] || []).map((item) =>
                                      item.id === link.id ? { ...item, url: event.target.value } : item
                                    ),
                                  }))
                                }
                                className="min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                              />
                              <button
                                type="button"
                                aria-label={`Remove ${link.link_type} attachment`}
                                onClick={() =>
                                  setSubmissionLinks((current) => ({
                                    ...current,
                                    [a.id]: (current[a.id] || []).filter((item) => item.id !== link.id),
                                  }))
                                }
                                className="rounded-xl px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                        <button
                          onClick={() => handleAssignmentSubmit(a.id)}
                          disabled={assignmentSaving === a.id}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {assignmentSaving === a.id ? 'Submitting...' : 'Submit Project'}
                        </button>
                        {draftStatus[a.id] && (
                          <span
                            role={draftStatus[a.id].startsWith('Draft save failed:') ? 'alert' : 'status'}
                            className={`text-xs ${
                              draftStatus[a.id].startsWith('Draft save failed:')
                                ? 'text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {draftStatus[a.id]}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Peer Submissions to Review */}
                  {a.submissions.filter((s) => s.student_id !== user.id).length > 0 && (
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Cohort Peer Submissions (Review Peers)
                      </div>
                      <div className="grid md:grid-cols-2 gap-3">
                        {a.submissions
                          .filter((s) => s.student_id !== user.id)
                          .map((sub) => {
                            const alreadyReviewed = sub.peer_reviews.some((pr) => pr.reviewer_id === user.id);
                            return (
                              <div key={sub.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-sm text-slate-900">{sub.student_name}</span>
                                  <span className="text-xs text-slate-500">
                                    {sub.peer_reviews.length} peer review(s)
                                  </span>
                                </div>
                                <a
                                  href={sub.submission_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-indigo-600 hover:underline break-all flex items-center gap-1"
                                >
                                  {sub.submission_url}
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                                <p className="text-xs text-slate-600">{sub.notes}</p>
                                {!alreadyReviewed ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setGuidedReview({
                                        submission_id: sub.id,
                                        assignment_id: a.id,
                                        assignment_title: a.title,
                                        due_date: a.due_date,
                                        max_score: a.max_score,
                                        student_id: sub.student_id,
                                        student_name: sub.student_name,
                                        submission_url: sub.submission_url,
                                        notes: sub.notes,
                                        submitted_at: '',
                                        peer_review_count: sub.peer_reviews.length,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                                  >
                                    <MessageSquarePlus className="h-3.5 w-3.5" />
                                    Start guided review
                                  </button>
                                ) : (
                                  <div className="text-xs font-semibold text-emerald-700">
                                    ✓ You peer-reviewed this submission
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: Certificates */}
          {tab === 'certificates' && (
            <div className="grid md:grid-cols-2 gap-6">
              {certificates.length === 0 ? (
                <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
                  Complete at least 50% of a cohort's modules to claim your verifiable QR + PDF certificate.
                </div>
              ) : (
                certificates.map((cert) => (
                  <div
                    key={cert.cert_code}
                    className="bg-white rounded-2xl border-2 border-indigo-200 p-6 flex flex-col justify-between shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase">
                          {cert.status} Credential
                        </span>
                        <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg">
                          {cert.cert_code}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900">{cert.course_title}</h3>
                      <p className="text-sm text-slate-600">{cert.cohort_title}</p>
                      <div className="grid grid-cols-3 gap-2 my-4 p-3 rounded-xl bg-slate-50 border border-slate-100 text-center">
                        <div>
                          <div className="text-[11px] text-slate-500">Score</div>
                          <div className="font-bold text-sm">{cert.completion_score}/100</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Attendance</div>
                          <div className="font-bold text-sm">{cert.attendance_rate}%</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Issued</div>
                          <div className="font-bold text-sm">{formatDate(cert.issued_at)}</div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`/api/certificates/${cert.cert_code}/pdf?origin=${encodeURIComponent(window.location.origin)}`}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                      >
                        <Download className="h-4 w-4" />
                        Download PDF + QR
                      </a>
                      <Link
                        to={`/verify/${cert.cert_code}`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
                      >
                        Verify Page
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 5: Study Notes & Bookmarks */}
          {tab === 'notes' && (
            <StudyNotesSection
              modules={enrollments.flatMap((e) =>
                e.modules.map((m) => ({
                  id: m.id,
                  title: m.title,
                  course_title: e.course_title,
                }))
              )}
            />
          )}

          {/* TAB 6: Catalog & Promo Checkout */}
          {tab === 'catalog' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                      Share your referral code
                    </div>
                    <p className="mt-1 text-sm text-slate-600">Invite a friend to SkillCraft with your personal code.</p>
                    <code className="mt-2 inline-block rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-sm font-bold text-slate-900">
                      {referralWallet?.referral_code || 'Generating your code...'}
                    </code>
                  </div>
                  <button
                    type="button"
                    disabled={!referralWallet}
                    onClick={() => void handleCopyReferralCode()}
                    className="rounded-xl border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                  >
                    Copy referral code
                  </button>
                </div>
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Saved promo wallet
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_PROMOS.map((promo) => {
                      const saved = referralWallet?.saved_promo_codes.includes(promo.code) ?? false;
                      return (
                        <button
                          key={promo.code}
                          type="button"
                          aria-pressed={saved}
                          disabled={!referralWallet || promoWalletSaving === promo.code}
                          onClick={() => void handlePromoWalletToggle(promo.code)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                            saved
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-indigo-50'
                          }`}
                        >
                          {promoWalletSaving === promo.code
                            ? 'Saving...'
                            : `${saved ? 'Remove' : 'Save'} ${promo.code} · ${promo.label}`}
                        </button>
                      );
                    })}
                  </div>
                  {referralWallet?.saved_promo_codes.length === 0 && (
                    <p className="mt-2 text-xs text-slate-500">Save a promo here to apply it with one click at checkout.</p>
                  )}
                </div>
              </div>
              <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-100">
                    <Sparkles className="h-4 w-4" />
                    Recurring Cohorts Open for Enrollment
                  </div>
                  <div className="text-lg font-bold mt-0.5">
                    Use promo codes <code className="bg-white/20 px-1.5 py-0.5 rounded">EARLY25</code> (25% off) or{' '}
                    <code className="bg-white/20 px-1.5 py-0.5 rounded">CRAFT50</code> ($50 off) at checkout
                  </div>
                </div>
              </div>

              <div className="grid gap-6">
                {catalog.map((course) => (
                  <div key={course.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-indigo-600 uppercase">
                          {course.category} · {course.level} · Led by {course.instructor_name}
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mt-0.5">{course.title}</h3>
                        <p className="text-sm text-slate-600 mt-1">{course.description}</p>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-3">
                      {course.cohorts.map((ch) => (
                        <div
                          key={ch.id}
                          className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between bg-slate-50/70"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-bold text-sm text-slate-900">{ch.title}</span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                  ch.status === 'active'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : ch.status === 'upcoming'
                                      ? 'bg-indigo-100 text-indigo-800'
                                      : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {ch.status}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {formatDate(ch.start_date)} – {formatDate(ch.end_date)}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">{ch.schedule_label}</div>
                            <div className="text-xs text-slate-600 mt-2 font-medium">
                              Seats: {ch.enrolled_count}/{ch.capacity} ·{' '}
                              <span className="font-bold text-slate-900">{formatUSD(ch.price_cents)}</span>
                            </div>
                          </div>
                          <div className="mt-3">
                            {ch.is_enrolled ? (
                              <span className="block text-center py-2 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                                ✓ Enrolled
                              </span>
                            ) : ch.status === 'completed' ? (
                              <span className="block text-center py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-semibold">
                                Cohort Completed
                              </span>
                            ) : ch.enrolled_count >= ch.capacity ? (
                              <button
                                type="button"
                                disabled={waitlistSaving === ch.id}
                                onClick={() => void handleWaitlistToggle(ch.id)}
                                className={`w-full py-2 rounded-xl text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                  waitlistedCohorts[ch.id]
                                    ? 'border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                                    : 'bg-amber-500 text-white hover:bg-amber-600'
                                }`}
                              >
                                {waitlistSaving === ch.id
                                  ? 'Updating waitlist...'
                                  : waitlistedCohorts[ch.id]
                                    ? 'Leave Waitlist'
                                    : 'Join Waitlist'}
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  setCheckoutCohort({
                                    id: ch.id,
                                    courseTitle: course.title,
                                    cohortTitle: ch.title,
                                    priceCents: ch.price_cents,
                                  });
                                  setPromoCode('');
                                  setPromoPreview(null);
                                }}
                                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                              >
                                Enroll with Promo Code
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Checkout Modal */}
      {checkoutCohort && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Cohort Enrollment Checkout</h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-indigo-600">{checkoutCohort.courseTitle}</div>
              <div className="font-bold text-slate-900">{checkoutCohort.cohortTitle}</div>
              <div className="text-sm text-slate-600 mt-1">Tuition: {formatUSD(checkoutCohort.priceCents)}</div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 uppercase">Promo Code (Optional)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. EARLY25 or CRAFT50"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm uppercase"
                />
                <button
                  onClick={() => void handleValidatePromo()}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {(referralWallet?.saved_promo_codes.length ?? 0) > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-slate-500">Apply a saved promo:</span>
                  {referralWallet?.saved_promo_codes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => void handleValidatePromo(code)}
                      className="rounded-lg bg-emerald-50 px-3 py-1.5 font-mono text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                    >
                      Apply {code}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {promoPreview && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div className="flex justify-between">
                  <span>Original Price</span>
                  <span>{formatUSD(checkoutCohort.priceCents)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Discount ({promoPreview.code})</span>
                  <span>-{formatUSD(promoPreview.discount_cents)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-slate-900 pt-1 border-t border-emerald-200">
                  <span>Total Due</span>
                  <span>{formatUSD(promoPreview.final_cents)}</span>
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setCheckoutCohort(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleEnroll}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Confirm Enrollment
              </button>
            </div>
          </div>
        </div>
      )}
      {qrCheckinSession !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-qr-checkin-title"
            onSubmit={handleQrCheckin}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-indigo-600" />
              <h3 id="student-qr-checkin-title" className="text-lg font-bold text-slate-900">
                Workshop QR Check-In
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              Paste the JSON payload from the live workshop QR code.
            </p>
            <label className="sr-only" htmlFor="student-qr-payload">QR payload</label>
            <textarea
              id="student-qr-payload"
              required
              rows={4}
              maxLength={2048}
              value={qrPayload}
              onChange={(e) => setQrPayload(e.target.value)}
              placeholder='{"type":"skillcraft-checkin","sessionId":1,"code":"LIVE26"}'
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            {qrError && <p role="alert" className="text-sm text-rose-700">{qrError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setQrCheckinSession(null)}
                disabled={qrSubmitting}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={qrSubmitting || !qrPayload.trim()}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {qrSubmitting ? 'Checking in...' : 'Verify & Check In'}
              </button>
            </div>
          </form>
        </div>
      )}
      </StudentTabShell>
    </div>
  );
};
