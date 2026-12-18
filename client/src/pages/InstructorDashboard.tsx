import { PageControls, usePages } from '../features/instructor/PageControls';
import { TaxProfileCard } from '../features/instructor/payouts/TaxProfileCard';
import { StatementButton } from '../features/instructor/payouts/StatementButton';
import { PayoutMethodSettings } from '../features/instructor/payouts/PayoutMethodSettings';
import { RevenueBreakdown } from '../features/instructor/payouts/RevenueBreakdown';
import { PromotionalLinks } from '../features/instructor/payouts/PromotionalLinks';
import { PeerReviewMatcher } from '../features/instructor/grading/PeerReviewMatcher';
import { RubricGradingDrawer } from '../features/instructor/grading/RubricGradingDrawer';
import { DuplicateCheck } from '../features/instructor/grading/DuplicateCheck';
import { Announcements } from '../features/instructor/cohorts/Announcements';
import { AssignmentRubric, RubricFields, rubricError } from '../features/instructor/grading/RubricBuilder';
import { saveRubric, type RubricCriterion } from '../features/instructor/api';
import { SessionResources } from '../features/instructor/workshops/SessionResources';
import { AtRiskStudents } from '../features/instructor/cohorts/AtRiskStudents';
import { WorkshopQA } from '../features/instructor/workshops/WorkshopQA';
import { LivePolls } from '../features/instructor/workshops/LivePolls';
import { FeedbackSummary } from '../features/instructor/workshops/FeedbackSummary';
import { InstructorProfile } from '../features/instructor/InstructorProfile';
import React, { useEffect, useState } from 'react';
import { WaitlistPanel } from '../features/instructor/cohorts/WaitlistPanel';
import { BatchCertificates } from '../features/instructor/cohorts/BatchCertificates';
import { BatchGenerator } from '../features/instructor/cohorts/BatchGenerator';
import { DripTimeline } from '../features/instructor/cohorts/DripTimeline';
import { SyllabusEditor } from '../features/instructor/courses/SyllabusEditor';
import { TeachingAssistants } from '../features/instructor/courses/TeachingAssistants';
import { downloadAttendance, rotateCheckinCode, cloneCourse, updateDraft, fetchInstructorHealth, updateModuleSchedule } from '../features/instructor/api';
import {
  Layers,
  Plus,
  Radio,
  Users,
  CheckSquare,
  DollarSign,
  UserRound,
  QrCode,
  Play,
  Square,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
} from 'lucide-react';
import { apiFetch, formatDate, formatDateTime, formatUSD, User } from '../lib/api';

interface Course {
  is_draft: number;
  id: number;
  title: string;
  category: string;
  level: string;
  description: string;
  instructor_id: number;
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
  }>;
  modules: Array<{
    id: number;
    sort_order: number;
    title: string;
    lesson_type: string;
    duration_min: number;
    unlock_day: number;
    summary: string;
  }>;
}

interface Session {
  id: number;
  cohort_id: number;
  title: string;
  cohort_title: string;
  course_title: string;
  scheduled_at: string;
  duration_min: number;
  checkin_code: string;
  checkin_rotated_at: string | null;
  status: 'scheduled' | 'live' | 'completed';
  attended_count: number;
  enrolled_count: number;
}

interface RosterStudent {
  student_id: number;
  name: string;
  email: string;
  avatar_initials: string;
  attendance_status: string | null;
  checked_in_at: string | null;
  method: string | null;
}

interface Assignment {
  id: number;
  cohort_id: number;
  cohort_title: string;
  course_title: string;
  title: string;
  due_date: string;
  max_score: number;
  submissions: Array<{
    id: number;
    student_name: string;
    submission_url: string;
    submitted_at: string;
    notes: string;
    instructor_score: number | null;
    instructor_feedback: string;
    status: string;
    peer_reviews: Array<{ id: number; reviewer_name: string; rating: number; score: number; feedback: string }>;
  }>;
}

interface PayoutSummary {
  gross_cents: number;
  discount_cents: number;
  net_cents: number;
  platform_fee_cents: number;
  instructor_net_cents: number;
  paid_cents: number;
  pending_cents: number;
  available_cents: number;
  total_enrollments: number;
}

interface Payout {
  id: number;
  amount_cents: number;
  status: string;
  method: string;
  reference_note: string;
  requested_at: string;
  processed_at: string | null;
}

interface Props {
  user: User | null;
  onSwitchRole: (role: 'student' | 'instructor' | 'admin') => Promise<void>;
}

export const InstructorDashboard: React.FC<Props> = ({ user, onSwitchRole }) => {
  const [tab, setTab] = useState<'builder' | 'sessions' | 'reviews' | 'payouts' | 'profile'>('builder');
  const [batchCourse, setBatchCourse] = useState<number | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [payoutSummary, setPayoutSummary] = useState<PayoutSummary | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<Record<string, boolean>>({});
  const pending = React.useRef(new Set<string>());
  const showError = (key: string, message: string) => setFormErrors(errors => ({ ...errors, [key]: message }));
  const inlineError = (key: string) => formErrors[key] && (
    <p role="alert" className="text-sm font-medium text-rose-700">{formErrors[key]}</p>
  );

  async function submitForm(key: string, validation: string, save: () => Promise<void>) {
    if (pending.current.has(key)) return;
    showError(key, validation);
    if (validation) return;
    pending.current.add(key);
    setSubmitting(prev => ({ ...prev, [key]: true }));
    try {
      await save();
    } catch (err) {
      showError(key, (err as Error).message);
    } finally {
      pending.current.delete(key);
      setSubmitting(prev => ({ ...prev, [key]: false }));
    }
  }

  function cohortError(c: { title: string; start_date: string; end_date: string; price_dollars: number }) {
    if (!c?.title.trim()) return 'Enter a cohort title.';
    if (!c.start_date || !c.end_date || c.end_date <= c.start_date) return 'Choose an end date after the start date.';
    if (!Number.isFinite(c.price_dollars) || c.price_dollars < 0) return 'Enter a nonnegative price.';
    return '';
  }

  // Forms
  const [newCourse, setNewCourse] = useState({
    title: '',
    category: 'AI Engineering',
    level: 'Intermediate',
    description: '',
    cohort_title: 'Cohort #1 · Launch Studio',
    start_date: '2027-01-15',
    end_date: '2027-02-15',
    price_dollars: 399,
    capacity: 35,
  });

  const [newModule, setNewModule] = useState<
    Record<number, { title: string; lesson_type: string; duration_min: number; unlock_day: number; summary: string }>
  >({});
  const [newCohort, setNewCohort] = useState<
    Record<number, { title: string; start_date: string; end_date: string; price_dollars: number }>
  >({});
  const [newSession, setNewSession] = useState({
    cohort_id: 0,
    title: '',
    scheduled_at: '2026-12-20T19:00',
    duration_min: 75,
    status: 'live' as 'scheduled' | 'live',
  });
  const [qrModal, setQrModal] = useState<{ title: string; code: string; qrDataUrl: string } | null>(null);
  const [activeRoster, setActiveRoster] = useState<{ sessionId: number; title: string } | null>(
    null
  );
  const [gradeForm, setGradeForm] = useState<Record<number, { score: number; feedback: string }>>({});
  const [newAssignment, setNewAssignment] = useState({
    cohort_id: 0,
    title: '',
    description: '',
    due_date: '2026-12-28',
  });
  const [payoutMethod, setPayoutMethod] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutNote, setPayoutNote] = useState('Monthly Cohort Settlement');

  const isInstructorOrAdmin = user?.role === 'instructor' || user?.role === 'admin';

  const loadAll = async () => {
    try {
      const [cRes, sRes, pRes] = await Promise.all([
        apiFetch<{ courses: Course[] }>('/api/courses'),
        apiFetch<{ sessions: Session[] }>('/api/sessions'),
        apiFetch<{ summary?: PayoutSummary; payouts: Payout[] }>('/api/payouts'),
      ]);
      const mine = user?.role === 'admin' ? cRes.courses : cRes.courses.filter((c) => c.instructor_id === user?.id);
      setCourses(mine);
      setSessions(sRes.sessions);
      if (pRes.summary) setPayoutSummary(pRes.summary);
      setPayouts(pRes.payouts);

      const firstCohortId = mine[0]?.cohorts[0]?.id ?? 0;
      if (firstCohortId && !newSession.cohort_id) {
        setNewSession((prev) => ({ ...prev, cohort_id: firstCohortId }));
        setNewAssignment((prev) => ({ ...prev, cohort_id: firstCohortId }));
      }
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  const [apiStatus, setApiStatus] = useState('Checking…');

  useEffect(() => {
    const controller = new AbortController();
    fetchInstructorHealth(controller.signal)
      .then(({ ok, domain }) => setApiStatus(ok && domain === 'instructor' ? 'Connected' : 'Unavailable'))
      .catch(() => {
        if (!controller.signal.aborted) setApiStatus('Unavailable');
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (user && isInstructorOrAdmin) {
      const timer = setTimeout(() => void loadAll(), 0);
      return () => clearTimeout(timer);
    }
  }, [user?.id, user?.role]);

  const [assignmentRevision, refreshAssignments] = React.useReducer(n => n + 1, 0);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  useEffect(() => {
    if (tab !== 'reviews' || !isInstructorOrAdmin) return;
    const controller = new AbortController();
    const path = user?.role === 'instructor' ? '/api/instructor/assignments' : '/api/assignments';
    setAssignmentLoading(true);
    setAssignmentError('');
    const timer = setTimeout(() => {
      apiFetch<{ assignments: Assignment[] }>(path, { signal: controller.signal })
        .then(data => { if (!controller.signal.aborted) setAssignments(data.assignments); })
        .catch(err => { if (!controller.signal.aborted) setAssignmentError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setAssignmentLoading(false); });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [tab, user?.id, user?.role, assignmentRevision, isInstructorOrAdmin]);

  const [copying, setCopying] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState<number | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const duplicateCourse = async (course: Course) => {
    if (!window.confirm(`Duplicate "${course.title}" as a draft? Only the blueprint and modules will be copied. The draft may appear in the course catalog.`)) return;
    setCopying(course.id);
    try {
      const copy = await cloneCourse(course.id);
      setBanner({ type: 'ok', text: `Created draft "${copy.title}".` });
      await loadAll();
      setEditingDraft(copy.courseId);
      requestAnimationFrame(() => document.getElementById(`course-${copy.courseId}`)?.scrollIntoView());
    } catch (error) {
      setBanner({ type: 'err', text: (error as Error).message });
    } finally {
      setCopying(null);
    }
  };

  const saveDraft = async (event: React.FormEvent<HTMLFormElement>, id: number) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSavingDraft(true);
    try {
      await updateDraft(id, String(data.get('title')), String(data.get('description')));
      setEditingDraft(null);
      setBanner({ type: 'ok', text: 'Draft changes saved.' });
      await loadAll();
    } catch (error) {
      setBanner({ type: 'err', text: (error as Error).message });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = !newCourse.title.trim() || !newCourse.category.trim() || !newCourse.description.trim()
      ? 'Enter a course title, category and description.'
      : !Number.isSafeInteger(newCourse.capacity) || newCourse.capacity < 5
        ? 'Capacity must be a whole number of at least 5.'
        : cohortError({ ...newCourse, title: newCourse.cohort_title });
    await submitForm('course', validation, async () => {
      await apiFetch('/api/courses', { method: 'POST', body: JSON.stringify(newCourse) });
      setBanner({ type: 'ok', text: `Created course "${newCourse.title}" with initial cohort!` });
      setNewCourse({ ...newCourse, title: '', description: '' });
      await loadAll();
    });
  };

  const handleAddModule = async (courseId: number) => {
    const m = newModule[courseId];
    const validation = !m?.title.trim() ? 'Enter a module title.'
      : !Number.isInteger(m.unlock_day) || m.unlock_day < 0 || m.unlock_day > 180
        ? 'Unlock day must be a whole number from 0 to 180.' : '';
    await submitForm('module-' + courseId, validation, async () => {
      await apiFetch(`/api/courses/${courseId}/modules`, { method: 'POST', body: JSON.stringify(m) });
      setBanner({ type: 'ok', text: `Added drip module "${m.title}" (unlocks Day ${m.unlock_day})` });
      setNewModule({ ...newModule, [courseId]: { title: '', lesson_type: 'workshop', duration_min: 60, unlock_day: 7, summary: '' } });
      await loadAll();
    });
  };

  const handleAddRecurringCohort = async (courseId: number) => {
    const c = newCohort[courseId];
    const validation = cohortError(c);
    await submitForm('cohort-' + courseId, validation, async () => {
      await apiFetch(`/api/courses/${courseId}/cohorts`, { method: 'POST', body: JSON.stringify(c) });
      setBanner({ type: 'ok', text: `Launched recurring cohort "${c.title}"!` });
      await loadAll();
    });
  };

  const [savingSchedule, setSavingSchedule] = useState<number | null>(null);
  const [scheduleMessage, setScheduleMessage] = useState<{ id: number; error: boolean; text: string } | null>(null);

  const changeSchedule = async (id: number, changes: { moduleIds?: number[]; shiftDays?: number }) => {
    if (savingSchedule !== null) return;
    const previous = courses.find(course => course.id === id)?.modules;
    const setOrder = (modules: Course['modules']) => setCourses(current =>
      current.map(course => course.id === id ? { ...course, modules } : course));
    if (changes.moduleIds && previous) {
      const byId = new Map(previous.map(module => [module.id, module]));
      setOrder(changes.moduleIds.map(moduleId => byId.get(moduleId)!));
    }
    setSavingSchedule(id);
    setScheduleMessage(null);
    try {
      await updateModuleSchedule(id, changes);
      await loadAll();
      setScheduleMessage({ id, error: false, text: changes.moduleIds ? 'Module order saved.' : 'Drip schedule shifted.' });
    } catch (error) {
      if (changes.moduleIds && previous) setOrder(previous);
      setScheduleMessage({ id, error: true, text: (error as Error).message });
    } finally {
      setSavingSchedule(null);
    }
  };

  const moveModule = (course: Course, index: number, direction: number) => {
    const moduleIds = course.modules.map(m => m.id);
    const target = index + direction;
    [moduleIds[index], moduleIds[target]] = [moduleIds[target], moduleIds[index]];
    void changeSchedule(course.id, { moduleIds });
  };

  const handleDeleteModule = async (moduleId: number) => {
    await apiFetch(`/api/courses/modules/${moduleId}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = !newSession.cohort_id || !newSession.title.trim()
      ? 'Choose a cohort and enter a workshop title.' : '';
    await submitForm('session', validation, async () => {
      await apiFetch<{ checkin_code: string }>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify(newSession),
      });
      setBanner({ type: 'ok', text: `Live session created!` });
      setNewSession({ ...newSession, title: '' });
      await loadAll();
    });
  };

  const handleSessionStatus = async (id: number, status: 'scheduled' | 'live' | 'completed') => {
    await apiFetch(`/api/sessions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await loadAll();
  };

  const [codeAction, setCodeAction] = useState<{ id: number; action: 'rotate' | 'copy' | 'qr' } | null>(null);
  const [codeNotice, setCodeNotice] = useState<{ id: number; error: boolean; text: string } | null>(null);

  const handleCode = async (s: Session, action: 'rotate' | 'copy' | 'qr') => {
    if (codeAction) return;
    setCodeAction({ id: s.id, action });
    setCodeNotice(null);
    try {
      if (action === 'qr') {
        const res = await apiFetch<{ qrDataUrl: string; checkin_code: string }>(`/api/sessions/${s.id}/qr`);
        setQrModal({ title: s.title, code: res.checkin_code, qrDataUrl: res.qrDataUrl });
        return;
      }
      if (action === 'copy') {
        await navigator.clipboard.writeText(s.checkin_code);
        setCodeNotice({ id: s.id, error: false, text: 'Code copied.' });
        return;
      }
      const updated = await rotateCheckinCode(s.id);
      setSessions(current => current.map(row => row.id === s.id ? { ...row, ...updated } : row));
      setQrModal(null);
      setCodeNotice({ id: s.id, error: false, text: 'Code rotated. The previous code has expired.' });
    } catch (err) {
      const text = action === 'copy' ? 'Clipboard unavailable. Select and copy the code manually.' : (err as Error).message;
      setCodeNotice({ id: s.id, error: true, text });
    } finally {
      setCodeAction(null);
    }
  };

  const [rosterBusy, setRosterBusy] = useState(false);
  const [rosterNotice, setRosterNotice] = useState<{ error: boolean; text: string } | null>(null);
  const rosterPath = (id: number) => user?.role === 'instructor'
    ? `/api/instructor/sessions/${id}/roster` : `/api/sessions/${id}/roster`;

  const rosterPage = usePages<{
    roster: RosterStudent[];
    summary?: { present: number; absent: number; excused: number; enrolled: number };
  }>(activeRoster ? rosterPath(activeRoster.sessionId) : undefined);
  const rosterRows = rosterPage.data?.roster ?? [];
  useEffect(() => {
    const data = rosterPage.data;
    if (!data || !activeRoster) return;
    const attended = data.summary?.present ?? data.roster.filter(r => r.attendance_status === 'present').length;
    const enrolled = data.summary?.enrolled ?? data.roster.length;
    setSessions(current => current.map(s => s.id === activeRoster.sessionId
      ? { ...s, attended_count: attended, enrolled_count: enrolled } : s));
  }, [rosterPage.data, activeRoster]);

  const openRoster = (s: Session) => {
    rosterPage.reset();
    setRosterNotice(null);
    setActiveRoster({ sessionId: s.id, title: s.title });
  };

  const rosterAction = async (action: 'export' | 'manual' | 'excused', row?: RosterStudent) => {
    if (!activeRoster || rosterBusy) return;
    const { sessionId } = activeRoster;
    setRosterBusy(true);
    setRosterNotice(null);
    try {
      if (action === 'export') {
        await downloadAttendance(sessionId);
        setRosterNotice({ error: false, text: 'CSV download started.' });
        return;
      }
      if (!row) return;
      if (action === 'excused') {
        await apiFetch(`/api/instructor/sessions/${sessionId}/excused?compact=true`, {
          method: 'PATCH',
          body: JSON.stringify({ studentId: row.student_id, excused: row.attendance_status !== 'excused' }),
        });
      } else {
        await apiFetch(`/api/sessions/${sessionId}/attendance`, {
          method: 'POST',
          body: JSON.stringify({ student_id: row.student_id, present: row.attendance_status !== 'present' }),
        });
      }
      rosterPage.refresh();
      setRosterNotice({ error: false, text: `Attendance updated for ${row.name}.` });
    } catch (err) {
      setRosterNotice({ error: true, text: (err as Error).message });
    } finally {
      setRosterBusy(false);
    }
  };

  const handleGradeSubmission = async (sub: Assignment['submissions'][number], refresh: () => void) => {
    const submissionId = sub.id;
    const g = gradeForm[submissionId] ?? { score: sub.instructor_score ?? 92, feedback: sub.instructor_feedback ?? '' };
    if (pending.current.has('grade-' + submissionId)) return;
    pending.current.add('grade-' + submissionId);
    try {
      await apiFetch(`/api/assignments/submissions/${submissionId}/review`, {
        method: 'POST',
        body: JSON.stringify({ score: g.score, feedback: g.feedback }),
      });
      setBanner({ type: 'ok', text: 'Grade saved.' });
      if (user?.role === 'instructor') refresh();
      else refreshAssignments();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
    } finally {
      pending.current.delete('grade-' + submissionId);
    }
  };

  const [criteria, setCriteria] = useState<RubricCriterion[]>([]);
  const [pendingAssignment, setPendingAssignment] = useState<number>();
  const [creating, setCreating] = useState(false);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating || (criteria.length && rubricError(criteria))) return;
    showError('assignment', '');
    if (!pendingAssignment && (!newAssignment.cohort_id || !newAssignment.title.trim() ||
      !newAssignment.description.trim() || !newAssignment.due_date)) {
      showError('assignment', 'Choose a cohort and due date, and enter a title and instructions.');
      return;
    }
    setCreating(true);
    let id = pendingAssignment;
    try {
      if (!id) {
        const created = await apiFetch<{ id: number }>('/api/assignments', { method: 'POST', body: JSON.stringify(newAssignment) });
        id = created.id;
      }
      if (criteria.length) await saveRubric(id, criteria);
      setBanner({ type: 'ok', text: `Created assignment "${newAssignment.title}"${criteria.length ? ' and saved rubric' : ''}.` });
      setPendingAssignment(undefined);
      setCriteria([]);
      setNewAssignment({ ...newAssignment, title: '', description: '' });
      refreshAssignments();
    } catch (err) {
      if (id) setPendingAssignment(id);
      showError('assignment', (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutMethod) return;
    try {
      await apiFetch('/api/payouts/request', {
        method: 'POST',
        body: JSON.stringify({ amount_dollars: Number(payoutAmount), reference_note: payoutNote, method: payoutMethod }),
      });
      setBanner({ type: 'ok', text: 'Payout request submitted to Platform Admin!' });
      setPayoutAmount('');
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
    }
  };

  const allCohorts = React.useMemo(() =>
    courses.flatMap(c => c.cohorts.map(ch => ({ ...ch, courseTitle: c.title }))), [courses]);

  if (!user || !isInstructorOrAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Instructor Studio Dashboard</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Switch to the Instructor role to build courses & drip schedules, host live workshop check-ins, grade assignments, and request revenue payouts.
        </p>
        <button
          onClick={() => onSwitchRole('instructor')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
        >
          Switch to Demo Instructor (Elena Rostova)
        </button>
      </div>
    );
  }



  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Instructor Studio Dashboard</h1>
        <p className="text-sm text-slate-600">
          Build courses with recurring cohorts & drip schedules, run live check-ins, review submissions, and withdraw earnings.
        </p>
        <p role="status" className="mt-1 text-xs text-slate-500">Instructor API: {apiStatus}</p>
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'builder', label: 'Course & Drip Builder', icon: Layers },
          { id: 'sessions', label: 'Live Workshop Check-In', icon: Radio },
          { id: 'reviews', label: 'Assignment & Review Queue', icon: CheckSquare },
          { id: 'payouts', label: 'Revenue & Payouts', icon: DollarSign },
          ...(user?.role === 'instructor' ? [{ id: 'profile', label: 'Instructor Profile', icon: UserRound }] : []),
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                tab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && user?.role === 'instructor' && <InstructorProfile key={user.id} />}

      {/* TAB 1: Course & Drip Builder */}
      {tab === 'builder' && (
        <div className="space-y-6">
          {user?.role === 'instructor' && <AtRiskStudents courses={courses} />}
          <form noValidate onSubmit={handleCreateCourse} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <fieldset className="space-y-3" disabled={submitting.course}>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-600" />
              Create New Cohort Course
            </h2>
            <div className="grid md:grid-cols-3 gap-3">
              <input
                required
                placeholder="Course Title (e.g. LLM Ops Mastery)"
                value={newCourse.title}
                onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                required
                placeholder="Category"
                value={newCourse.category}
                onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                required
                placeholder="Initial Cohort Title"
                value={newCourse.cohort_title}
                onChange={(e) => setNewCourse({ ...newCourse, cohort_title: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="grid md:grid-cols-4 gap-3">
              <input
                type="date"
                value={newCourse.start_date}
                onChange={(e) => setNewCourse({ ...newCourse, start_date: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="date"
                value={newCourse.end_date}
                onChange={(e) => setNewCourse({ ...newCourse, end_date: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="number"
                placeholder="Price USD"
                value={newCourse.price_dollars}
                onChange={(e) => setNewCourse({ ...newCourse, price_dollars: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="number"
                placeholder="Capacity"
                value={newCourse.capacity}
                onChange={(e) => setNewCourse({ ...newCourse, capacity: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex gap-3">
              <input
                required
                placeholder="Course description..."
                value={newCourse.description}
                onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit" disabled={submitting.course}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Create Course
              </button>
            </div>
            </fieldset>
            {inlineError('course')}
          </form>

          {user?.role === 'instructor' && <TeachingAssistants />}
          {courses.map((course) => (
            <div key={course.id} id={`course-${course.id}`} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-indigo-600 uppercase">
                    {course.category} · {course.level}
                  </span>
                  <h3 className="text-xl font-bold text-slate-900">{course.title}</h3>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {course.cohorts.length} recurring cohort(s) · {course.modules.length} drip module(s)
                </span>
              </div>

              {user?.role === 'instructor' && (
                <>
                  <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
                    {course.is_draft === 1 && (
                      <>
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">Draft</span>
                        <button type="button" disabled={savingDraft} className="text-indigo-700"
                          onClick={() => setEditingDraft(course.id)}>Edit draft</button>
                      </>
                    )}
                    <button type="button" disabled={copying !== null || savingDraft}
                      onClick={() => duplicateCourse(course)}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">
                      {copying === course.id ? 'Duplicating...' : 'Duplicate Course Blueprint'}
                    </button>
                  </div>
                  {course.is_draft === 1 && editingDraft === course.id && (
                    <form onSubmit={event => saveDraft(event, course.id)} className="space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
                      <label className="block font-medium">Course title
                        <input name="title" required minLength={3} defaultValue={course.title}
                          className="mt-1 w-full rounded-lg border border-slate-200 p-2" />
                      </label>
                      <label className="block font-medium">Description
                        <textarea name="description" required minLength={10} defaultValue={course.description}
                          className="mt-1 w-full rounded-lg border border-slate-200 p-2" />
                      </label>
                      <button disabled={savingDraft} className="mr-3 rounded-lg bg-indigo-600 px-3 py-2 text-white">
                        {savingDraft ? 'Saving...' : 'Save draft'}
                      </button>
                      <button type="button" disabled={savingDraft} onClick={() => setEditingDraft(null)}>Cancel</button>
                    </form>
                  )}
                  <SyllabusEditor courseId={course.id} />
                  <TeachingAssistants courseId={course.id} />
                </>
              )}

              {/* Recurring Cohorts */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase text-slate-500">Recurring Cohorts</div>
                  {user?.role === 'instructor' && (
                    <button type="button" onClick={() => setBatchCourse(course.id)}
                      className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                      Generate Recurring Cohorts
                    </button>
                  )}
                </div>
                {batchCourse === course.id && (
                  <BatchGenerator courses={courses} initialCourse={course.id} onClose={() => setBatchCourse(null)}
                    onCreated={count => {
                      setBatchCourse(null);
                      setBanner({ type: 'ok', text: `Created ${count} recurring cohort${count === 1 ? '' : 's'}.` });
                      void loadAll();
                    }} />
                )}
                <div className="grid md:grid-cols-3 gap-2.5">
                  {course.cohorts.map((ch) => (
                    <div key={ch.id} className="bg-white rounded-xl border border-slate-200 p-3 text-xs">
                      <div className="font-bold text-slate-900">{ch.title}</div>
                      <div className="text-slate-500 mt-0.5">
                        {formatDate(ch.start_date)} – {formatDate(ch.end_date)}
                      </div>
                      <div className="flex justify-between mt-2 font-semibold">
                        <span>
                          {ch.enrolled_count}/{ch.capacity} seats
                        </span>
                        <span className="uppercase text-indigo-700">{ch.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid sm:grid-cols-6 gap-2 pt-2">
                  <input
                    placeholder="Next Cohort Title"
                    value={newCohort[course.id]?.title || ''}
                    onChange={(e) =>
                      setNewCohort({
                        ...newCohort,
                        [course.id]: {
                          title: e.target.value,
                          start_date: newCohort[course.id]?.start_date ?? '2027-02-01',
                          end_date: newCohort[course.id]?.end_date ?? '2027-03-01',
                          price_dollars: newCohort[course.id]?.price_dollars ?? 449,
                        },
                      })
                    }
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="date"
                    value={newCohort[course.id]?.start_date ?? '2027-02-01'}
                    onChange={(e) =>
                      setNewCohort({
                        ...newCohort,
                        [course.id]: {
                          title: newCohort[course.id]?.title || '',
                          start_date: e.target.value,
                          end_date: newCohort[course.id]?.end_date ?? '2027-03-01',
                          price_dollars: newCohort[course.id]?.price_dollars ?? 449,
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input type="date" aria-label="Cohort end date"
                    value={newCohort[course.id]?.end_date ?? '2027-03-01'}
                    onChange={e => setNewCohort({ ...newCohort, [course.id]: {
                      title: newCohort[course.id]?.title ?? '',
                      start_date: newCohort[course.id]?.start_date ?? '2027-02-01',
                      price_dollars: newCohort[course.id]?.price_dollars ?? 449,
                      end_date: e.target.value,
                    } })}
                    className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                  <input
                    type="number"
                    placeholder="Price $"
                    value={newCohort[course.id]?.price_dollars ?? 449}
                    onChange={(e) =>
                      setNewCohort({
                        ...newCohort,
                        [course.id]: {
                          title: newCohort[course.id]?.title || '',
                          start_date: newCohort[course.id]?.start_date ?? '2027-02-01',
                          end_date: newCohort[course.id]?.end_date ?? '2027-03-01',
                          price_dollars: Number(e.target.value),
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting['cohort-' + course.id]}
                    onClick={() => handleAddRecurringCohort(course.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    + Add Cohort
                  </button>
                </div>
                {inlineError('cohort-' + course.id)}
                {user?.role === 'instructor' && <Announcements cohorts={course.cohorts} />}
                {user?.role === 'instructor' && <WaitlistPanel cohorts={course.cohorts} onAdmitted={loadAll} />}
                {user?.role === 'instructor' && <BatchCertificates cohorts={course.cohorts} />}
                {user?.role === 'instructor' && <DripTimeline cohorts={course.cohorts} modules={course.modules} />}
              </div>

              {/* Drip Modules */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-slate-500">Drip Schedule Modules</div>
                {user?.role === 'instructor' && course.modules.length > 0 && (
                  <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={event => {
                    event.preventDefault();
                    const shiftDays = Number(new FormData(event.currentTarget).get('shiftDays'));
                    if (!shiftDays) {
                      setScheduleMessage({ id: course.id, error: true, text: 'Enter a positive or negative number of days.' });
                      return;
                    }
                    void changeSchedule(course.id, { shiftDays });
                  }}>
                    <label className="text-slate-600">
                      Shift all modules by
                      <input name="shiftDays" type="number" required step="1" min="-180" max="180"
                        placeholder="+/-" className="mx-2 w-20 rounded-lg border border-slate-200 p-2" />
                      days
                    </label>
                    <button disabled={savingSchedule !== null}
                      className="rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-50">Apply shift</button>
                    {savingSchedule === course.id && <span role="status">Saving...</span>}
                    {scheduleMessage?.id === course.id && (
                      <span role="status" className={scheduleMessage.error ? 'text-red-700' : 'text-emerald-700'}>
                        {scheduleMessage.text}
                      </span>
                    )}
                  </form>
                )}
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {course.modules.map((m, index) => (
                    <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div className="flex-1">
                        <span className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded mr-2">
                          Day +{m.unlock_day}
                        </span>
                        <span className="font-semibold text-slate-900">{m.title}</span>
                        <span className="text-xs text-slate-500 ml-2 capitalize">
                          ({m.lesson_type} · {m.duration_min}m)
                        </span>
                      </div>
                      {user?.role === 'instructor' && (
                        <div className="flex text-indigo-700">
                          <button type="button" aria-label={`Move ${m.title} up`} className="p-1.5 disabled:opacity-25"
                            disabled={index === 0 || savingSchedule !== null} onClick={() => moveModule(course, index, -1)}>
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button type="button" aria-label={`Move ${m.title} down`} className="p-1.5 disabled:opacity-25"
                            disabled={index === course.modules.length - 1 || savingSchedule !== null}
                            onClick={() => moveModule(course, index, 1)}>
                            <ArrowDown className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                      <button
                        disabled={savingSchedule !== null}
                        onClick={() => handleDeleteModule(m.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete module"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="grid sm:grid-cols-6 gap-2 pt-1">
                  <input
                    placeholder="New Drip Module Title"
                    value={newModule[course.id]?.title || ''}
                    onChange={(e) =>
                      setNewModule({
                        ...newModule,
                        [course.id]: {
                          title: e.target.value,
                          lesson_type: newModule[course.id]?.lesson_type || 'workshop',
                          duration_min: newModule[course.id]?.duration_min || 60,
                          unlock_day: newModule[course.id]?.unlock_day ?? 7,
                          summary: newModule[course.id]?.summary || '',
                        },
                      })
                    }
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <select
                    value={newModule[course.id]?.lesson_type || 'workshop'}
                    onChange={(e) =>
                      setNewModule({
                        ...newModule,
                        [course.id]: {
                          title: newModule[course.id]?.title || '',
                          lesson_type: e.target.value,
                          duration_min: newModule[course.id]?.duration_min || 60,
                          unlock_day: newModule[course.id]?.unlock_day ?? 7,
                          summary: newModule[course.id]?.summary || '',
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                  >
                    <option value="workshop">Workshop</option>
                    <option value="video">Video</option>
                    <option value="project">Project</option>
                    <option value="reading">Reading</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Unlock Day"
                    value={newModule[course.id]?.unlock_day ?? 7}
                    onChange={(e) =>
                      setNewModule({
                        ...newModule,
                        [course.id]: {
                          title: newModule[course.id]?.title || '',
                          lesson_type: newModule[course.id]?.lesson_type || 'workshop',
                          duration_min: newModule[course.id]?.duration_min || 60,
                          unlock_day: Number(e.target.value),
                          summary: newModule[course.id]?.summary || '',
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    placeholder="Summary"
                    value={newModule[course.id]?.summary || ''}
                    onChange={(e) =>
                      setNewModule({
                        ...newModule,
                        [course.id]: {
                          title: newModule[course.id]?.title || '',
                          lesson_type: newModule[course.id]?.lesson_type || 'workshop',
                          duration_min: newModule[course.id]?.duration_min || 60,
                          unlock_day: newModule[course.id]?.unlock_day ?? 7,
                          summary: e.target.value,
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    disabled={submitting['module-' + course.id]}
                    onClick={() => handleAddModule(course.id)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    + Add Drip Module
                  </button>
                </div>
                {inlineError('module-' + course.id)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Live Workshop Check-In Console */}
      {tab === 'sessions' && (
        <div className="space-y-6">
          <form noValidate onSubmit={handleCreateSession} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <fieldset className="space-y-3" disabled={submitting.session}>
            <h2 className="text-base font-bold text-slate-900">Schedule or Launch Live Workshop</h2>
            <div className="grid sm:grid-cols-5 gap-3">
              <select
                value={newSession.cohort_id}
                onChange={(e) => setNewSession({ ...newSession, cohort_id: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {allCohorts.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.courseTitle.slice(0, 22)} · {ch.title}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Workshop Title"
                value={newSession.title}
                onChange={(e) => setNewSession({ ...newSession, title: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <select
                value={newSession.status}
                onChange={(e) => setNewSession({ ...newSession, status: e.target.value as 'scheduled' | 'live' })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="live">Go Live Immediately</option>
                <option value="scheduled">Schedule Upcoming</option>
              </select>
              <button
                type="submit" disabled={submitting.session}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                Create Session
              </button>
            </div>
            </fieldset>
            {inlineError('session')}
          </form>

          {user?.role === 'instructor' && <FeedbackSummary sessions={sessions} />}
          <div className="grid gap-4">
            {sessions.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold uppercase ${
                        s.status === 'live'
                          ? 'bg-rose-600 text-white'
                          : s.status === 'scheduled'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s.status}
                    </span>
                    <span className="text-slate-500">
                      {s.course_title} · {s.cohort_title}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">{s.title}</h3>
                  <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-3">
                    <span>{formatDateTime(s.scheduled_at)}</span>
                    <span>·</span>
                    <span>
                      Check-In Code: <strong className="font-mono text-indigo-700">{s.checkin_code}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Attendance: {s.attended_count}/{s.enrolled_count}
                    </span>
                  </div>
                  {user?.role === 'instructor' && <SessionResources sessionId={s.id} />}
                  {user?.role === 'instructor' && s.status === 'live' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <button type="button" disabled={!!codeAction} onClick={() => handleCode(s, 'rotate')}
                        className="rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                        {codeAction?.id === s.id && codeAction.action === 'rotate' ? 'Rotating...' : 'Rotate Code'}
                      </button>
                      <button type="button" disabled={!!codeAction} onClick={() => handleCode(s, 'copy')}
                        className="rounded-lg border border-slate-200 px-3 py-2 font-semibold hover:bg-slate-50 disabled:opacity-50">
                        {codeAction?.id === s.id && codeAction.action === 'copy' ? 'Copying...' : 'Copy Code'}
                      </button>
                      <span className="text-slate-500">
                        Last rotation: {s.checkin_rotated_at ? new Date(s.checkin_rotated_at).toLocaleString() : 'Never'}
                      </span>
                    </div>
                  )}
                  {codeNotice?.id === s.id && (
                    <p role="status" className={`mt-2 text-xs ${codeNotice.error ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {codeNotice.text}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {s.status !== 'live' && (
                    <button
                      onClick={() => handleSessionStatus(s.id, 'live')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" /> Go Live
                    </button>
                  )}
                  {s.status === 'live' && (
                    <button
                      onClick={() => handleSessionStatus(s.id, 'completed')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5" /> End Session
                    </button>
                  )}
                  <button
                    disabled={!!codeAction}
                    onClick={() => handleCode(s, 'qr')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" /> Show Check-In QR
                  </button>
                  <button
                    disabled={rosterBusy} onClick={() => openRoster(s)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" /> Roster ({s.attended_count}/{s.enrolled_count})
                  </button>
                  {user?.role === 'instructor' && <WorkshopQA sessionId={s.id} title={s.title} />}
                </div>
                {user?.role === 'instructor' && <LivePolls sessionId={s.id} status={s.status} />}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Assignment & Review Queue */}
      {tab === 'reviews' && (
        <div className="space-y-6">
          <form noValidate onSubmit={handleCreateAssignment} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Create Assignment</h2>
            <div className="grid sm:grid-cols-4 gap-3">
              <select disabled={creating || !!pendingAssignment}
                value={newAssignment.cohort_id}
                onChange={(e) => setNewAssignment({ ...newAssignment, cohort_id: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {allCohorts.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.courseTitle.slice(0, 20)} · {ch.title}
                  </option>
                ))}
              </select>
              <input disabled={creating || !!pendingAssignment}
                required
                placeholder="Assignment Title"
                value={newAssignment.title}
                onChange={(e) => setNewAssignment({ ...newAssignment, title: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input disabled={creating || !!pendingAssignment}
                type="date"
                value={newAssignment.due_date}
                onChange={(e) => setNewAssignment({ ...newAssignment, due_date: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit" disabled={creating || (!!criteria.length && !!rubricError(criteria))}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
              >
                {creating ? 'Saving...' : pendingAssignment ? (criteria.length ? 'Retry Save Rubric' : 'Finish') : criteria.length ? 'Add Assignment & Save Rubric' : 'Add Assignment'}
              </button>
            </div>
            <input
              required
              disabled={creating || !!pendingAssignment} placeholder="Assignment prompt / rubric instructions..."
              value={newAssignment.description}
              onChange={(e) => setNewAssignment({ ...newAssignment, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            {user?.role === 'instructor' && (
              <fieldset disabled={creating} className="space-y-2">
                {pendingAssignment && <p role="alert" className="text-sm text-amber-800">Assignment created. Retry saving the rubric or remove all criteria to finish without it.</p>}
                <RubricFields rows={criteria} onChange={setCriteria} />
              </fieldset>
            )}
            {inlineError('assignment')}
          </form>

          {assignmentLoading && <p role="status">Loading assignments...</p>}
          {assignmentError && <p role="alert" className="text-rose-700">{assignmentError} <button onClick={refreshAssignments}>Retry</button></p>}
          {!assignmentLoading && !assignmentError && !assignments.length && <p>No assignments yet.</p>}
          {!assignmentLoading && !assignmentError && assignments.map((a) => (
            <div key={a.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div>
                <div className="text-xs font-semibold text-indigo-600 uppercase">
                  {a.course_title} · {a.cohort_title}
                </div>
                <h3 className="text-lg font-bold text-slate-900">{a.title}</h3>
              </div>

              {user?.role === 'instructor' && <AssignmentRubric assignmentId={a.id} />}
              {user?.role === 'instructor' && <PeerReviewMatcher assignmentId={a.id} />}
              <div className="space-y-3">
                <DuplicateCheck assignmentId={a.id} submissions={a.submissions ?? []} enabled={user?.role === 'instructor'}>
                  {(sub, flagged, refresh) => (
                    <div key={sub.id} className={`rounded-xl border p-4 space-y-3 ${flagged ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50/50'}`}>
                      {flagged && <span className="inline-block rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">Matching URL &middot; Review suggested</span>}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-sm text-slate-900">{sub.student_name}</span>
                          <a
                            href={sub.submission_url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-3 text-xs text-indigo-600 hover:underline inline-flex items-center gap-1"
                          >
                            {sub.submission_url} <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                        {user?.role === 'instructor' && sub.status === 'submitted' && (
                          <RubricGradingDrawer assignmentId={a.id} title={a.title} submission={sub} onSaved={score => {
                            setGradeForm(current => {
                              const next = { ...current };
                              delete next[sub.id];
                              return next;
                            });
                            setBanner({ type: 'ok', text: `Saved ${score}/100 for ${sub.student_name}.` });
                            refresh();
                          }} />
                        )}
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            sub.status === 'reviewed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {sub.status === 'reviewed' ? `Graded: ${sub.instructor_score}/100` : 'Pending Grade'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{sub.notes}</p>
                      <div className="text-xs text-slate-500">
                        Peer Reviews ({sub.peer_reviews.length}):{' '}
                        {sub.peer_reviews.map((pr) => `${pr.reviewer_name} (${pr.score}/100)`).join(' · ') || 'None yet'}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="Score /100"
                          value={gradeForm[sub.id]?.score ?? sub.instructor_score ?? 92}
                          onChange={(e) =>
                            setGradeForm({
                              ...gradeForm,
                              [sub.id]: {
                                score: Number(e.target.value),
                                feedback: gradeForm[sub.id]?.feedback ?? sub.instructor_feedback ?? '',
                              },
                            })
                          }
                          className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Instructor feedback..."
                          value={gradeForm[sub.id]?.feedback ?? sub.instructor_feedback ?? ''}
                          onChange={(e) =>
                            setGradeForm({
                              ...gradeForm,
                              [sub.id]: {
                                score: gradeForm[sub.id]?.score ?? sub.instructor_score ?? 92,
                                feedback: e.target.value,
                              },
                            })
                          }
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <button
                          onClick={() => handleGradeSubmission(sub, refresh)}
                          className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Save Grade
                        </button>
                      </div>
                    </div>
                  )}
                </DuplicateCheck>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: Instructor Revenue & Payouts */}
      {tab === 'payouts' && (
        <div className="space-y-6">
          {payoutSummary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs font-semibold text-slate-500 uppercase">Net Tuition Sales</div>
                <div className="text-2xl font-bold mt-1">{formatUSD(payoutSummary.net_cents)}</div>
                <div className="text-xs text-slate-500 mt-1">{payoutSummary.total_enrollments} enrollments</div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs font-semibold text-slate-500 uppercase">Instructor Share (85%)</div>
                <div className="text-2xl font-bold mt-1 text-indigo-700">
                  {formatUSD(payoutSummary.instructor_net_cents)}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Platform fee: {formatUSD(payoutSummary.platform_fee_cents)}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-xs font-semibold text-slate-500 uppercase">Paid + Pending</div>
                <div className="text-2xl font-bold mt-1">
                  {formatUSD(payoutSummary.paid_cents + payoutSummary.pending_cents)}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Paid: {formatUSD(payoutSummary.paid_cents)} · Pending: {formatUSD(payoutSummary.pending_cents)}
                </div>
              </div>
              <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-4">
                <div className="text-xs font-semibold text-emerald-700 uppercase">Available to Withdraw</div>
                <div className="text-2xl font-bold mt-1 text-emerald-800">
                  {formatUSD(payoutSummary.available_cents)}
                </div>
                <div className="text-xs text-emerald-700 mt-1">Ready for ACH / Stripe payout</div>
              </div>
            </div>
          )}

          {user.role === 'instructor' && <PayoutMethodSettings key={user.id} onPreferred={setPayoutMethod} />}
          {user.role === 'instructor' && <TaxProfileCard key={user.id} />}
          {user.role === 'instructor' && <RevenueBreakdown courses={courses} />}
          {user.role === 'instructor' && <PromotionalLinks />}

          {user.role === 'instructor' && (
            <form onSubmit={handleRequestPayout} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">Request Revenue Payout</h3>
              <div className="grid sm:grid-cols-4 gap-3">
                <input
                  type="number"
                  min={10}
                  step="1"
                  required
                  placeholder="Amount USD (e.g. 250)"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  placeholder="Reference Note"
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  disabled={!payoutMethod} type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Request Payout
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 font-bold text-sm">Payout Ledger</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Requested</th>
                    <th className="px-6 py-3">Method</th>
                    <th className="px-6 py-3">Note</th>
                    <th className="px-6 py-3">Amount</th>
                    <th className="px-6 py-3">Status</th>
                    {user.role === 'instructor' && <th className="px-6 py-3">Statement</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="px-6 py-3 text-slate-600">{formatDate(p.requested_at)}</td>
                      <td className="px-6 py-3 font-medium">{p.method}</td>
                      <td className="px-6 py-3 text-slate-600">{p.reference_note}</td>
                      <td className="px-6 py-3 font-bold">{formatUSD(p.amount_cents)}</td>
                      <td className="px-6 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                            p.status === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'approved'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      {user.role === 'instructor' && (
                        <td className="px-6 py-3"><StatementButton payoutId={p.id} /></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* QR Check-In Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 text-center space-y-4">
            <h3 className="font-bold text-lg text-slate-900">{qrModal.title}</h3>
            <img src={qrModal.qrDataUrl} alt="Session Check-In QR" className="mx-auto rounded-xl border border-slate-200" />
            <div>
              <div className="text-xs text-slate-500 uppercase font-semibold">Live Check-In Code</div>
              <div className="text-3xl font-mono font-bold text-indigo-700 tracking-widest mt-1">{qrModal.code}</div>
            </div>
            <button
              onClick={() => setQrModal(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Roster Modal */}
      {activeRoster && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center gap-3">
              <h3 className="font-bold text-lg text-slate-900">Attendance Roster &middot; {activeRoster.title}</h3>
              <button disabled={rosterBusy} onClick={() => setActiveRoster(null)} className="text-xs text-slate-500 underline">Close</button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              {(['present', 'absent', 'excused'] as const).map(status => (
                <span key={status} className="capitalize text-slate-600">
                  {status} {rosterPage.data?.summary?.[status] ?? rosterRows.filter(r => (r.attendance_status ?? 'absent') === status).length}
                </span>
              ))}
              {user?.role === 'instructor' && (
                <button disabled={rosterBusy} onClick={() => rosterAction('export')}
                  className="ml-auto rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-50">Export CSV</button>
              )}
            </div>
            {user?.role === 'instructor' && <PageControls label="roster" controls={rosterPage.controls}
              statuses={['present', 'absent', 'excused']} disabled={rosterBusy} />}
            {rosterPage.loading && <p role="status">Loading roster...</p>}
            {rosterPage.error && <p role="alert" className="text-rose-700">{rosterPage.error} <button onClick={rosterPage.refresh}>Retry</button></p>}
            {rosterBusy && <p role="status" className="text-xs text-slate-500">Working...</p>}
            {rosterNotice && <p role="status" className={`text-xs ${rosterNotice.error ? 'text-rose-700' : 'text-emerald-700'}`}>
              {rosterNotice.text}
            </p>}
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {rosterPage.data && !rosterRows.length && <p className="text-sm text-slate-500">No students match this view.</p>}
              {rosterRows.map(r => {
                const present = r.attendance_status === 'present';
                const excused = r.attendance_status === 'excused';
                return (
                  <div key={r.student_id} className="py-3 flex flex-wrap items-center gap-3 text-xs">
                    <div className="mr-auto">
                      <div className="text-sm font-semibold">{r.name}</div>
                      <div className="text-slate-500">{r.email}</div>
                    </div>
                    <span className={`rounded-full px-2 py-1 font-semibold ${present ? 'bg-emerald-100 text-emerald-800' :
                      excused ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                      {present ? `Present (${r.method})` : excused ? 'Excused' : 'Absent'}
                    </span>
                    {!present && user?.role === 'instructor' && (
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={excused} disabled={rosterBusy} aria-label={`Excused for ${r.name}`}
                          onChange={() => rosterAction('excused', r)} className="accent-indigo-600" />
                        Excused
                      </label>
                    )}
                    <button disabled={rosterBusy} onClick={() => rosterAction('manual', r)}
                      className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50">
                      {present ? 'Remove check-in' : 'Mark Present'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
