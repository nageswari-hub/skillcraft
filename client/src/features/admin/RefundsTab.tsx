import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { formatDateTime, formatUSD } from '../../lib/api';
import { fetchRefunds, processRefund, RefundableEnrollment, RefundRecord } from './api';

export const RefundsTab: React.FC = () => {
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [refundable, setRefundable] = useState<RefundableEnrollment[]>([]);
  const [enrollmentId, setEnrollmentId] = useState<number>(0);
  const [amountDollars, setAmountDollars] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await fetchRefunds();
    setRefunds(res.refunds);
    setRefundable(res.refundable);
    if (res.refundable.length > 0 && !enrollmentId) {
      setEnrollmentId(res.refundable[0].enrollment_id);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await processRefund({
        enrollment_id: enrollmentId,
        refund_dollars: amountDollars ? Number(amountDollars) : undefined,
        reason,
      });
      setAmountDollars('');
      setReason('');
      setEnrollmentId(0);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <RotateCcw className="h-4 w-4 text-rose-600" />
          Process Refund & Instructor Clawback
        </h3>
        {error && <div className="text-xs font-semibold text-rose-700 bg-rose-50 p-2.5 rounded-lg">{error}</div>}
        <div className="grid sm:grid-cols-4 gap-3">
          <select
            value={enrollmentId}
            onChange={(e) => setEnrollmentId(Number(e.target.value))}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-sm"
          >
            {refundable.length === 0 && <option value={0}>No refundable enrollments</option>}
            {refundable.map((r) => (
              <option key={r.enrollment_id} value={r.enrollment_id}>
                #{r.enrollment_id} · {r.student_name} · {r.cohort_title} ({formatUSD(r.net_cents)})
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Partial $ (blank = full)"
            value={amountDollars}
            onChange={(e) => setAmountDollars(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <button
            type="submit"
            disabled={!enrollmentId}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-40"
          >
            Issue Refund
          </button>
        </div>
        <input
          required
          placeholder="Refund reason (e.g. Duplicate enrollment / Cohort schedule conflict)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 font-bold text-sm">
          Processed Refunds & Clawbacks ({refunds.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Student & Cohort</th>
                <th className="px-6 py-3">Refunded</th>
                <th className="px-6 py-3">Instructor Clawback (85%)</th>
                <th className="px-6 py-3">Platform Clawback (15%)</th>
                <th className="px-6 py-3">Reason</th>
                <th className="px-6 py-3">Processed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-6 text-center text-slate-500 text-xs">
                    No refunds processed yet.
                  </td>
                </tr>
              ) : (
                refunds.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-3">
                      <div className="font-semibold">{r.student_name}</div>
                      <div className="text-xs text-slate-500">{r.cohort_title}</div>
                    </td>
                    <td className="px-6 py-3 font-bold text-rose-700">{formatUSD(r.refund_cents)}</td>
                    <td className="px-6 py-3 text-slate-700">{formatUSD(r.instructor_clawback_cents)}</td>
                    <td className="px-6 py-3 text-slate-700">{formatUSD(r.platform_clawback_cents)}</td>
                    <td className="px-6 py-3 text-xs text-slate-600">{r.reason}</td>
                    <td className="px-6 py-3 text-xs text-slate-500">{formatDateTime(r.processed_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
