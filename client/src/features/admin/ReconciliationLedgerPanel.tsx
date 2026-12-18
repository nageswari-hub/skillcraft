import React, { useEffect, useState } from 'react';
import { Download, Scale } from 'lucide-react';
import { formatUSD } from '../../lib/api';
import { downloadAdminCsv, fetchAdminLedger, LedgerCohortRow, LedgerSummary, PaginationMeta } from './api';
import { PaginationBar } from './PaginationBar';

export const ReconciliationLedgerPanel: React.FC = () => {
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [rows, setRows] = useState<LedgerCohortRow[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, pageSize: 5, total: 0, totalPages: 1 });

  useEffect(() => {
    fetchAdminLedger(page, 5).then((res) => {
      setSummary(res.summary);
      setRows(res.rows);
      if (res.pagination) setPagination(res.pagination);
    });
  }, [page]);

  if (!summary) return null;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Scale className="h-4 w-4 text-indigo-600" />
          Platform Financial Reconciliation Ledger
        </h3>
        <div className="flex flex-wrap gap-3 text-xs">
          <span>
            Gross: <strong>{formatUSD(summary.gross_cents)}</strong>
          </span>
          <span className="text-amber-700">
            Promos: <strong>-{formatUSD(summary.discount_cents)}</strong>
          </span>
          <span className="text-rose-700">
            Refunds: <strong>-{formatUSD(summary.refund_cents)}</strong>
          </span>
          <span className="text-indigo-700">
            Net Platform Fee: <strong>{formatUSD(summary.net_platform_fee_cents)}</strong>
          </span>
          <span className="text-emerald-700">
            Paid Out: <strong>{formatUSD(summary.paid_out_cents)}</strong>
          </span>
          <button
            type="button"
            onClick={() => void downloadAdminCsv('ledger')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="h-3 w-3" /> Export Ledger CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Cohort</th>
              <th className="px-4 py-3">Instructor</th>
              <th className="px-4 py-3">Sales</th>
              <th className="px-4 py-3">Gross</th>
              <th className="px-4 py-3">Discounts</th>
              <th className="px-4 py-3">Refunds</th>
              <th className="px-4 py-3">Platform Net</th>
              <th className="px-4 py-3">Instructor Net</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.cohort_id}>
                <td className="px-5 py-2.5">
                  <div className="font-semibold text-slate-900">{r.cohort_title}</div>
                  <div className="text-[11px] text-slate-500">{r.course_title}</div>
                </td>
                <td className="px-4 py-2.5 text-slate-700">{r.instructor_name}</td>
                <td className="px-4 py-2.5">{r.enrollments_count}</td>
                <td className="px-4 py-2.5">{formatUSD(r.gross_cents)}</td>
                <td className="px-4 py-2.5 text-amber-700">-{formatUSD(r.discount_cents)}</td>
                <td className="px-4 py-2.5 text-rose-700">-{formatUSD(r.refund_cents)}</td>
                <td className="px-4 py-2.5 font-bold text-indigo-700">{formatUSD(r.net_platform_fee_cents)}</td>
                <td className="px-4 py-2.5 font-bold text-emerald-700">{formatUSD(r.net_instructor_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PaginationBar
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        onPageChange={(next) => setPage(next)}
      />
    </div>
  );
};
