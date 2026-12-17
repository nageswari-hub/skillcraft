import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tag, DollarSign, Users, Award, ShieldAlert, CheckCircle, Plus, ExternalLink, History, RotateCcw } from 'lucide-react';
import { apiFetch, formatDate, formatUSD, User } from '../lib/api';
import { AdminHealthBadge } from '../features/admin/AdminHealthBadge';
import { AuditLogsTab } from '../features/admin/AuditLogsTab';
import { CourseApprovalsPanel } from '../features/admin/CourseApprovalsPanel';
import { InstructorKycPanel } from '../features/admin/InstructorKycPanel';
import { UsersGovernanceTable } from '../features/admin/UsersGovernanceTable';
import { PromoScopeManager } from '../features/admin/PromoScopeManager';
import { BulkPromoGenerator } from '../features/admin/BulkPromoGenerator';
import { PromoRedemptionsDrawer } from '../features/admin/PromoRedemptionsDrawer';
import { RefundsTab } from '../features/admin/RefundsTab';
import { FeeTiersPanel } from '../features/admin/FeeTiersPanel';

interface PromoCode {
  id: number;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  max_uses: number;
  used_count: number;
  active: number;
  expires_at: string;
}

interface AdminPayout {
  id: number;
  instructor_name: string;
  instructor_email: string;
  amount_cents: number;
  status: 'pending' | 'approved' | 'paid';
  method: string;
  reference_note: string;
  requested_at: string;
}

interface InstructorSummary {
  id: number;
  name: string;
  email: string;
  net_cents: number;
  instructor_net_cents: number;
  paid_cents: number;
  available_cents: number;
  total_enrollments: number;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
  enrollments_count: number;
  courses_count: number;
}

interface CertificateRow {
  cert_code: string;
  student_name: string;
  course_title: string;
  cohort_title: string;
  completion_score: number;
  issued_at: string;
  status: 'valid' | 'revoked';
}

interface CourseRow {
  id: number;
  title: string;
  instructor_name: string;
  cohorts: Array<{
    id: number;
    title: string;
    status: string;
    enrolled_count: number;
    capacity: number;
    start_date: string;
  }>;
}

interface Props {
  user: User | null;
  onSwitchRole: (role: 'student' | 'instructor' | 'admin') => Promise<void>;
}

export const AdminDashboard: React.FC<Props> = ({ user, onSwitchRole }) => {
  const [tab, setTab] = useState<'payouts' | 'promos' | 'cohorts' | 'certs' | 'users' | 'audit' | 'refunds'>('payouts');
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [payouts, setPayouts] = useState<AdminPayout[]>([]);
  const [instructorSummaries, setInstructorSummaries] = useState<InstructorSummary[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [certs, setCerts] = useState<CertificateRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [redemptionPromoId, setRedemptionPromoId] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newPromo, setNewPromo] = useState({
    code: '',
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: 20,
    max_uses: 100,
    expires_at: '2027-06-01',
  });

  const loadAll = async () => {
    try {
      const [prRes, payRes, usrRes, certRes, crsRes] = await Promise.all([
        apiFetch<{ promos: PromoCode[] }>('/api/promos'),
        apiFetch<{ payouts: AdminPayout[]; instructorSummaries: InstructorSummary[] }>('/api/payouts'),
        apiFetch<{ users: AdminUser[] }>('/api/auth/users'),
        apiFetch<{ certificates: CertificateRow[] }>('/api/certificates'),
        apiFetch<{ courses: CourseRow[] }>('/api/courses'),
      ]);
      setPromos(prRes.promos);
      setPayouts(payRes.payouts);
      setInstructorSummaries(payRes.instructorSummaries);
      setUsers(usrRes.users);
      setCerts(certRes.certificates);
      setCourses(crsRes.courses);
    } catch (e) {
      setBanner({ type: 'err', text: (e as Error).message });
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAll();
    }
  }, [user?.id, user?.role]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Platform Admin Dashboard</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Switch to the Platform Admin role to approve instructor revenue payouts, manage promo codes, govern recurring cohorts, and audit credentials.
        </p>
        <button
          onClick={() => onSwitchRole('admin')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
        >
          Switch to Demo Admin (Sophia Chen)
        </button>
      </div>
    );
  }

  const handleProcessPayout = async (id: number, status: 'approved' | 'paid') => {
    await apiFetch(`/api/payouts/${id}/process`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setBanner({ type: 'ok', text: `Payout #${id} marked as ${status.toUpperCase()}` });
    await loadAll();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/promos', { method: 'POST', body: JSON.stringify(newPromo) });
      setBanner({ type: 'ok', text: `Created promo code ${newPromo.code.toUpperCase()}` });
      setNewPromo({ ...newPromo, code: '' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: (err as Error).message });
    }
  };

  const handleTogglePromo = async (id: number) => {
    await apiFetch(`/api/promos/${id}/toggle`, { method: 'PATCH' });
    await loadAll();
  };

  const handleCohortStatus = async (cohortId: number, status: string) => {
    await apiFetch(`/api/courses/cohorts/${cohortId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setBanner({ type: 'ok', text: 'Updated cohort status' });
    await loadAll();
  };

  const handleToggleCertStatus = async (certCode: string, nextStatus: 'valid' | 'revoked') => {
    await apiFetch(`/api/certificates/${certCode}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setBanner({ type: 'ok', text: `Certificate ${certCode} marked ${nextStatus}` });
    await loadAll();
  };

  const pendingPayoutsTotal = payouts
    .filter((p) => p.status !== 'paid')
    .reduce((acc, p) => acc + p.amount_cents, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Platform Admin Dashboard</h1>
          <p className="text-sm text-slate-600">
            Approve instructor payouts, configure promo codes, oversee recurring cohorts, and verify issued credentials.
          </p>
        </div>
        <AdminHealthBadge />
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
          <div className="text-xs font-semibold text-slate-500 uppercase">Pending Payout Queue</div>
          <div className="text-2xl font-bold mt-1 text-amber-600">{formatUSD(pendingPayoutsTotal)}</div>
          <div className="text-xs text-slate-500 mt-1">
            {payouts.filter((p) => p.status === 'pending').length} request(s) awaiting approval
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Active Promo Codes</div>
          <div className="text-2xl font-bold mt-1 text-indigo-700">{promos.filter((p) => p.active).length}</div>
          <div className="text-xs text-slate-500 mt-1">
            {promos.reduce((a, b) => a + b.used_count, 0)} total redemptions
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Platform Users</div>
          <div className="text-2xl font-bold mt-1">{users.length}</div>
          <div className="text-xs text-slate-500 mt-1">Students, Instructors & Admins</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 uppercase">Issued Certificates</div>
          <div className="text-2xl font-bold mt-1 text-emerald-600">{certs.length}</div>
          <div className="text-xs text-slate-500 mt-1">{certs.filter((c) => c.status === 'valid').length} valid</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'payouts', label: 'Instructor Payouts', icon: DollarSign },
          { id: 'promos', label: 'Promo Codes', icon: Tag },
          { id: 'cohorts', label: 'Cohort Governance', icon: CheckCircle },
          { id: 'certs', label: 'Certificate Registry', icon: Award },
          { id: 'users', label: 'Users & Roles', icon: Users },
          { id: 'refunds', label: 'Refunds & Clawbacks', icon: RotateCcw },
          { id: 'audit', label: 'Audit Trail', icon: History },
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

      {/* TAB 1: Payout Approvals */}
      {tab === 'payouts' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            {instructorSummaries.map((inst) => (
              <div key={inst.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold text-slate-900">{inst.name}</div>
                    <div className="text-xs text-slate-500">{inst.email}</div>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
                    {inst.total_enrollments} sales
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-4 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Instructor 85%</div>
                    <div className="font-bold text-sm">{formatUSD(inst.instructor_net_cents)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Paid Out</div>
                    <div className="font-bold text-sm">{formatUSD(inst.paid_cents)}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50">
                    <div className="text-emerald-700">Available</div>
                    <div className="font-bold text-sm text-emerald-800">{formatUSD(inst.available_cents)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 font-bold text-sm">Payout Requests</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Instructor</th>
                    <th className="px-6 py-3">Note</th>
                    <th className="px-6 py-3">Amount</th>
                    <th className="px-6 py-3">Requested</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="px-6 py-3">
                        <div className="font-semibold">{p.instructor_name}</div>
                        <div className="text-xs text-slate-500">{p.method}</div>
                      </td>
                      <td className="px-6 py-3 text-slate-600">{p.reference_note}</td>
                      <td className="px-6 py-3 font-bold">{formatUSD(p.amount_cents)}</td>
                      <td className="px-6 py-3 text-slate-500">{formatDate(p.requested_at)}</td>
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
                      <td className="px-6 py-3 text-right space-x-2">
                        {p.status === 'pending' && (
                          <button
                            onClick={() => handleProcessPayout(p.id, 'approved')}
                            className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {p.status !== 'paid' && (
                          <button
                            onClick={() => handleProcessPayout(p.id, 'paid')}
                            className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <FeeTiersPanel instructors={instructorSummaries} courses={courses} />
        </div>
      )}

      {/* TAB 2: Promo Codes */}
      {tab === 'promos' && (
        <div className="space-y-6">
          <form onSubmit={handleCreatePromo} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-600" />
              Create Promo Code
            </h3>
            <div className="grid sm:grid-cols-5 gap-3">
              <input
                required
                placeholder="CODE (e.g. WINTER20)"
                value={newPromo.code}
                onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value.toUpperCase() })}
                className="px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm uppercase"
              />
              <select
                value={newPromo.discount_type}
                onChange={(e) => setNewPromo({ ...newPromo, discount_type: e.target.value as 'percent' | 'fixed' })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="percent">% Percentage Off</option>
                <option value="fixed">$ Fixed USD Off</option>
              </select>
              <input
                type="number"
                min={1}
                placeholder="Value"
                value={newPromo.discount_value}
                onChange={(e) => setNewPromo({ ...newPromo, discount_value: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="date"
                value={newPromo.expires_at}
                onChange={(e) => setNewPromo({ ...newPromo, expires_at: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Create Promo
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Code</th>
                  <th className="px-6 py-3">Discount</th>
                  <th className="px-6 py-3">Redemptions</th>
                  <th className="px-6 py-3">Expires</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {promos.map((p) => (
                  <tr key={p.id}>
                    <td className="px-6 py-3 font-mono font-bold text-indigo-700">{p.code}</td>
                    <td className="px-6 py-3 font-semibold">
                      {p.discount_type === 'percent' ? `${p.discount_value}% OFF` : `${formatUSD(p.discount_value)} OFF`}
                    </td>
                    <td className="px-6 py-3">
                      {p.used_count} / {p.max_uses}
                    </td>
                    <td className="px-6 py-3 text-slate-500">{formatDate(p.expires_at)}</td>
                    <td className="px-6 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          p.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {p.active ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right space-x-2">
                      <button
                        onClick={() => setRedemptionPromoId(p.id)}
                        className="px-3 py-1 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer"
                      >
                        Redemptions
                      </button>
                      <button
                        onClick={() => handleTogglePromo(p.id)}
                        className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                      >
                        {p.active ? 'Pause' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PromoScopeManager courses={courses} />
          <BulkPromoGenerator onCreated={loadAll} />
        </div>
      )}

      {/* TAB 3: Cohort Governance */}
      {tab === 'cohorts' && (
        <div className="space-y-4">
          <CourseApprovalsPanel />
          {courses.map((crs) => (
            <div key={crs.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="font-bold text-slate-900">
                {crs.title} <span className="text-xs font-normal text-slate-500">by {crs.instructor_name}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {crs.cohorts.map((ch) => (
                  <div key={ch.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold">{ch.title}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        Starts {formatDate(ch.start_date)} · {ch.enrolled_count}/{ch.capacity} enrolled
                      </span>
                    </div>
                    <select
                      value={ch.status}
                      onChange={(e) => handleCohortStatus(ch.id, e.target.value)}
                      className="px-3 py-1 rounded-lg border border-slate-300 text-xs font-semibold"
                    >
                      <option value="upcoming">upcoming</option>
                      <option value="active">active</option>
                      <option value="completed">completed</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: Certificate Registry */}
      {tab === 'certs' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Cert ID</th>
                <th className="px-6 py-3">Student</th>
                <th className="px-6 py-3">Course & Cohort</th>
                <th className="px-6 py-3">Score</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {certs.map((c) => (
                <tr key={c.cert_code}>
                  <td className="px-6 py-3 font-mono font-bold text-indigo-700">
                    <Link to={`/verify/${c.cert_code}`} className="inline-flex items-center gap-1 hover:underline">
                      {c.cert_code} <ExternalLink className="h-3 w-3" />
                    </Link>
                  </td>
                  <td className="px-6 py-3 font-semibold">{c.student_name}</td>
                  <td className="px-6 py-3 text-slate-600">
                    {c.course_title} · {c.cohort_title}
                  </td>
                  <td className="px-6 py-3">{c.completion_score}/100</td>
                  <td className="px-6 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                        c.status === 'valid' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right">
                    <button
                      onClick={() => handleToggleCertStatus(c.cert_code, c.status === 'valid' ? 'revoked' : 'valid')}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {c.status === 'valid' ? 'Revoke' : 'Reinstate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: Users */}
      {tab === 'users' && (
        <div className="space-y-4">
          <InstructorKycPanel />
          <UsersGovernanceTable currentUserId={user.id} />
        </div>
      )}

      {/* TAB 6: Immutable Audit Trail */}
      {tab === 'audit' && <AuditLogsTab />}
      {tab === 'refunds' && <RefundsTab />}
      <PromoRedemptionsDrawer promoId={redemptionPromoId} onClose={() => setRedemptionPromoId(null)} />
    </div>
  );
};
