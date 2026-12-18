import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { TrendingUp, Users, Award, CheckCircle2, DollarSign, Sparkles } from 'lucide-react';
import { apiFetch, User } from '../lib/api';
import { CohortDeltaKpiCards } from '../features/analytics/CohortDeltaKpiCards';

interface AnalyticsPayload {
  kpis: {
    total_enrollments: number;
    net_revenue_dollars: number;
    discount_dollars: number;
    instructor_payout_pool_dollars: number;
    certificates_issued: number;
    active_cohorts: number;
    avg_completion_rate: number;
    avg_attendance_rate: number;
  };
  cohorts: Array<{
    id: number;
    label: string;
    title: string;
    course_title: string;
    status: string;
    enrolled_count: number;
    capacity: number;
    completion_rate: number;
    attendance_rate: number;
    avg_score: number;
    revenue_dollars: number;
  }>;
  dripFunnel: Array<{
    module: string;
    unlock_day: number;
    completed_students: number;
    completion_pct: number;
  }>;
  monthlyRevenue: Array<{
    month: string;
    gross: number;
    discounts: number;
    instructor_net: number;
    platform_fee: number;
  }>;
  reviewStats: {
    total_submissions: number;
    instructor_reviewed: number;
    total_peer_reviews: number;
    avg_instructor_score: number;
  };
  promoPerformance: Array<{
    code: string;
    discount_type: string;
    discount_value: number;
    used_count: number;
    max_uses: number;
    active: number;
  }>;
}

interface Props {
  user: User | null;
}

export const AnalyticsDashboard: React.FC<Props> = ({ user }) => {
  const [cohortFilter, setCohortFilter] = useState<string>('all');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async (cid: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<AnalyticsPayload>(`/api/analytics/overview?cohortId=${cid}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      void fetchAnalytics(cohortFilter);
    }
  }, [user?.id, cohortFilter]);

  if (!user || loading || !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
        Loading cohort progress & revenue analytics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1">
            <Sparkles className="h-3.5 w-3.5" />
            Natural Step Up From Eventora
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Cohort Progress & Revenue Analytics
          </h1>
          <p className="text-sm text-slate-600">
            Compare recurring cohort retention, drip-module completion funnels, live attendance, and instructor payout splits.
          </p>
        </div>

        <select
          value={cohortFilter}
          onChange={(e) => setCohortFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold shadow-sm"
        >
          <option value="all">All Recurring Cohorts</option>
          {data.cohorts.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.course_title.slice(0, 26)} · {c.title}
            </option>
          ))}
        </select>
      </div>

      {/* Recurring Cohort Delta KPI Cards (Analytics v2) */}
      <CohortDeltaKpiCards />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Net Cohort Revenue</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold mt-2">${data.kpis.net_revenue_dollars.toLocaleString()}</div>
          <div className="text-xs text-slate-500 mt-1">
            Instructor pool: ${data.kpis.instructor_payout_pool_dollars.toLocaleString()} · Promos: -$
            {data.kpis.discount_dollars.toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Avg Drip Completion</span>
            <TrendingUp className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold mt-2 text-indigo-700">{data.kpis.avg_completion_rate}%</div>
          <div className="text-xs text-slate-500 mt-1">{data.kpis.total_enrollments} total seat enrollments</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Live Session Attendance</span>
            <Users className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold mt-2 text-amber-600">{data.kpis.avg_attendance_rate}%</div>
          <div className="text-xs text-slate-500 mt-1">{data.kpis.active_cohorts} active cohorts running</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Verified Graduates</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold mt-2 text-emerald-600">{data.kpis.certificates_issued}</div>
          <div className="text-xs text-slate-500 mt-1">
            Avg Score: {data.reviewStats.avg_instructor_score ?? 92}/100 · {data.reviewStats.total_peer_reviews} peer reviews
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-bold text-slate-900">Recurring Cohort Completion vs. Live Attendance (%)</h2>
          <p className="text-xs text-slate-500 mb-4">Tracks learner consistency across recurring cohort editions</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.cohorts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="completion_rate" name="Drip Completion %" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="attendance_rate" name="Live Attendance %" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-bold text-slate-900">Drip Module Completion Funnel (%)</h2>
          <p className="text-xs text-slate-500 mb-4">Module-by-module learner progression by drip unlock day</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.dripFunnel}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="module" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="completion_pct"
                  name="Completion %"
                  stroke="#7c3aed"
                  fill="#ede9fe"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-bold text-slate-900">Monthly Revenue, Promos & Payout Split ($)</h2>
          <p className="text-xs text-slate-500 mb-4">Instructor 85% share, Platform 15% fee, and promo code discounts</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyRevenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="instructor_net" name="Instructor Net (85%)" stackId="a" fill="#4f46e5" />
                <Bar dataKey="platform_fee" name="Platform Fee (15%)" stackId="a" fill="#0ea5e9" />
                <Bar dataKey="discounts" name="Promo Discounts" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Review & Promo Velocity</h2>
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">Assignment Submissions</div>
                <div className="text-lg font-bold">{data.reviewStats.total_submissions}</div>
              </div>
              <CheckCircle2 className="h-5 w-5 text-indigo-600" />
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500">Instructor Graded</div>
                <div className="text-lg font-bold">{data.reviewStats.instructor_reviewed}</div>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                Avg {data.reviewStats.avg_instructor_score ?? 92} pts
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-xs font-bold uppercase text-slate-500 mb-2">Top Promo Codes</div>
              <div className="space-y-1.5">
                {data.promoPerformance.slice(0, 3).map((p) => (
                  <div key={p.code} className="flex justify-between text-xs">
                    <span className="font-mono font-bold text-indigo-700">{p.code}</span>
                    <span className="text-slate-600">
                      {p.used_count}/{p.max_uses} uses
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recurring Cohort Leaderboard */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 font-bold text-sm">
          Recurring Cohort Health Leaderboard
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Course & Cohort</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Enrollment</th>
                <th className="px-6 py-3">Drip Completion</th>
                <th className="px-6 py-3">Live Attendance</th>
                <th className="px-6 py-3">Net Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.cohorts.map((c) => (
                <tr key={c.id}>
                  <td className="px-6 py-3">
                    <div className="font-semibold text-slate-900">{c.title}</div>
                    <div className="text-xs text-slate-500">{c.course_title}</div>
                  </td>
                  <td className="px-6 py-3">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-slate-100 text-slate-700">
                      {c.status}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    {c.enrolled_count} / {c.capacity}
                  </td>
                  <td className="px-6 py-3 font-semibold text-indigo-700">{c.completion_rate}%</td>
                  <td className="px-6 py-3 font-semibold text-emerald-700">{c.attendance_rate}%</td>
                  <td className="px-6 py-3 font-bold">${c.revenue_dollars.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
