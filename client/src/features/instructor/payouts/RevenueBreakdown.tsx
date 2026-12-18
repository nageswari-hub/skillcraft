import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatUSD } from '../../../lib/api';
import { fetchRevenueBreakdown, type RevenueBreakdownData, type RevenueFilters } from '../api';

interface Props {
  courses: Array<{ id: number; title: string; cohorts: Array<{ id: number; title: string }> }>;
}

const initial: RevenueFilters = { courseId: '', cohortId: '', startDate: '', endDate: '' };
const control = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal';

export function RevenueBreakdown({ courses }: Props) {
  const [filters, setFilters] = useState(initial);
  const [data, setData] = useState<RevenueBreakdownData>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const invalid = !!filters.endDate && filters.startDate > filters.endDate;
  const available = courses.filter(c => !filters.courseId || String(c.id) === filters.courseId);

  useEffect(() => {
    setData(undefined);
    setError('');
    if (invalid) return;
    const controller = new AbortController();
    fetchRevenueBreakdown(filters, controller.signal)
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [filters, invalid, revision]);

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900">Revenue Breakdown</h3>
        <button type="button" className="text-xs font-semibold text-indigo-700" onClick={() => setFilters(initial)}>Clear filters</button>
      </div>
      <div className="grid gap-3 text-xs font-semibold sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-0">Course
          <select className={control} value={filters.courseId}
            onChange={e => setFilters({ ...filters, courseId: e.target.value, cohortId: '' })}>
            <option value="">All courses</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <label className="min-w-0">Cohort
          <select className={control} value={filters.cohortId} onChange={e => setFilters({ ...filters, cohortId: e.target.value })}>
            <option value="">All cohorts</option>
            {available.map(c => <optgroup key={c.id} label={c.title}>
              {c.cohorts.map(ch => <option key={ch.id} value={ch.id}>{ch.title}</option>)}
            </optgroup>)}
          </select>
        </label>
        <label className="min-w-0">Enrolled from
          <input type="date" className={control} value={filters.startDate} onChange={e => setFilters({ ...filters, startDate: e.target.value })} />
        </label>
        <label className="min-w-0">Enrolled through
          <input type="date" className={control} value={filters.endDate} onChange={e => setFilters({ ...filters, endDate: e.target.value })} />
        </label>
      </div>
      {invalid ? <p role="alert" className="text-rose-700">Choose an end date on or after the start date.</p>
        : error ? <p role="alert" className="text-rose-700">{error}{' '}
          <button type="button" className="underline" onClick={() => setRevision(n => n + 1)}>Retry</button>
        </p>
        : !data ? <p role="status">Loading revenue...</p>
        : !data.rows.length ? <p>No enrollments match these filters.</p> : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['Total net revenue', formatUSD(data.totals.netCents)],
                ['Paid enrollments', String(data.totals.paidEnrollments)],
                ['Instructor share', formatUSD(data.totals.instructorCents)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-indigo-50 p-4">
                  <p className="text-xs font-semibold uppercase text-indigo-700">{label}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-indigo-950">{value}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              USD, by enrollment date (UTC). Paid enrollments include positive charges later refunded.
              Net revenue deducts discounts and recorded refunds. Instructor share also reflects platform fees.
            </p>
            <h4 className="font-semibold text-slate-900">Net revenue by cohort</h4>
            <div className="max-h-80 overflow-y-auto">
              <ResponsiveContainer width="100%" height={Math.max(120, data.rows.length * 44 + 40)}>
                <BarChart layout="vertical" data={data.rows} margin={{ top: 0, right: 32, left: 0, bottom: 4 }}>
                  <CartesianGrid horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" tickFormatter={formatUSD} tick={{ fontSize: 11 }} minTickGap={18} />
                  <YAxis type="category" dataKey="cohortId" width={100} tick={{ fontSize: 11 }}
                    tickFormatter={id => `Cohort #${id}`} />
                  <Tooltip formatter={value => formatUSD(Number(value))} labelFormatter={id => {
                    const row = data.rows.find(r => r.cohortId === Number(id));
                    return row ? `${row.courseName} / ${row.cohortName}` : String(id);
                  }} />
                  <Bar dataKey="netCents" name="Net revenue" fill="#4f46e5" barSize={20} radius={4} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-right text-xs tabular-nums">
                <caption className="p-3 text-left text-sm font-semibold text-slate-900">Revenue by Cohort</caption>
                <thead className="bg-slate-50">
                  <tr><th className="p-3 text-left">Course / Cohort</th>
                    {['Paid', 'Gross', 'Discounts', 'Refunds', 'Net revenue', 'Instructor share'].map(label =>
                      <th key={label} className="whitespace-nowrap p-3">{label}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map(row => (
                    <tr key={row.cohortId}>
                      <th className="min-w-44 p-3 text-left">{row.courseName}
                        <span className="block font-normal text-slate-500">#{row.cohortId} &middot; {row.cohortName}</span>
                      </th>
                      <td className="p-3">{row.paidEnrollments}</td>
                      <td className="p-3">{formatUSD(row.grossCents)}</td>
                      <td className="p-3">{formatUSD(row.discountCents)}</td>
                      <td className="p-3">{formatUSD(row.refundCents)}</td>
                      <td className="p-3 font-semibold">{formatUSD(row.netCents)}</td>
                      <td className="p-3">{formatUSD(row.instructorCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
    </section>
  );
}
