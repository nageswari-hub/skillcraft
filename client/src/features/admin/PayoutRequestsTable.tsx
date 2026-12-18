import React, { useEffect, useState } from 'react';
import { CheckCheck, Download, ShieldAlert } from 'lucide-react';
import { formatDate, formatUSD } from '../../lib/api';
import { batchPayPayouts, downloadPayoutsAchCsv, fetchPayoutHolds, PayoutHold, togglePayoutHold } from './api';
import { ConfirmActionDialog } from './ConfirmActionDialog';

export interface PayoutRow {
  id: number;
  instructor_name: string;
  instructor_email: string;
  amount_cents: number;
  status: 'pending' | 'approved' | 'paid';
  method: string;
  reference_note: string;
  requested_at: string;
}

interface Props {
  payouts: PayoutRow[];
  onProcessPayout: (id: number, status: 'approved' | 'paid') => Promise<void>;
  onRefresh: () => Promise<void>;
}

function triggerCsvDownload(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const PayoutRequestsTable: React.FC<Props> = ({ payouts, onProcessPayout, onRefresh }) => {
  const [selected, setSelected] = useState<number[]>([]);
  const [holds, setHolds] = useState<Record<number, PayoutHold>>({});
  const [holdModalId, setHoldModalId] = useState<number | null>(null);
  const [holdReason, setHoldReason] = useState('');
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadHolds = async () => {
    const res = await fetchPayoutHolds();
    const map: Record<number, PayoutHold> = {};
    for (const h of res.holds) map[h.payout_id] = h;
    setHolds(map);
  };

  useEffect(() => {
    void loadHolds();
  }, []);

  const payableIds = payouts.filter((p) => p.status !== 'paid' && !holds[p.id]).map((p) => p.id);

  const toggleOne = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAllUnpaid = () => {
    if (selected.length === payableIds.length && payableIds.length > 0) setSelected([]);
    else setSelected(payableIds);
  };

  const handleBatchPay = async () => {
    if (selected.length === 0) return;
    const res = await batchPayPayouts(selected);
    if (res.csv) triggerCsvDownload(res.csv, `skillcraft-batch-ach-${Date.now()}.csv`);
    setNotice(`Settled ${res.updated_count} payout(s)`);
    setSelected([]);
    await onRefresh();
  };

  const handleExportAll = async () => {
    const csv = await downloadPayoutsAchCsv();
    triggerCsvDownload(csv, 'skillcraft-ach-payouts.csv');
  };

  const handlePlaceHold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdModalId) return;
    await togglePayoutHold(holdModalId, true, holdReason);
    setSelected((prev) => prev.filter((x) => x !== holdModalId));
    setHoldModalId(null);
    setHoldReason('');
    setNotice(`Placed compliance hold on payout #${holdModalId}`);
    await loadHolds();
  };

  const handleReleaseHold = async (payoutId: number) => {
    await togglePayoutHold(payoutId, false, 'Released by admin');
    setNotice(`Released compliance hold on payout #${payoutId}`);
    await loadHolds();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="font-bold text-sm">Payout Requests</span>
          {notice && <span className="text-xs font-semibold text-emerald-700">{notice}</span>}
        </div>
        <div className="flex items-center gap-2">
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmBatchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Batch Mark Paid & Export CSV ({selected.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleExportAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export ACH CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 w-8">
                <input
                  type="checkbox"
                  checked={payableIds.length > 0 && selected.length === payableIds.length}
                  onChange={toggleAllUnpaid}
                  disabled={payableIds.length === 0}
                />
              </th>
              <th className="px-4 py-3">Instructor</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Requested</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-6 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payouts.map((p) => {
              const hold = holds[p.id];
              return (
                <tr key={p.id} className={hold ? 'bg-amber-50/40' : ''}>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      disabled={p.status === 'paid' || Boolean(hold)}
                      checked={selected.includes(p.id)}
                      onChange={() => toggleOne(p.id)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{p.instructor_name}</div>
                    <div className="text-xs text-slate-500">{p.method}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{p.reference_note}</div>
                    {hold && <div className="text-xs font-semibold text-amber-700 mt-0.5">Hold: {hold.reason}</div>}
                  </td>
                  <td className="px-4 py-3 font-bold">{formatUSD(p.amount_cents)}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(p.requested_at)}</td>
                  <td className="px-4 py-3 space-x-1">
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
                    {hold && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 text-rose-800">
                        ON HOLD
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right space-x-2">
                    {p.status !== 'paid' && !hold && (
                      <button
                        type="button"
                        onClick={() => {
                          setHoldModalId(p.id);
                          setHoldReason('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-semibold cursor-pointer"
                      >
                        <ShieldAlert className="h-3 w-3" /> Hold
                      </button>
                    )}
                    {hold && (
                      <button
                        type="button"
                        onClick={() => void handleReleaseHold(p.id)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Release Hold
                      </button>
                    )}
                    {p.status === 'pending' && !hold && (
                      <button
                        onClick={() => void onProcessPayout(p.id, 'approved')}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {p.status !== 'paid' && !hold && (
                      <button
                        onClick={() => void onProcessPayout(p.id, 'paid')}
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {holdModalId && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handlePlaceHold} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h4 className="font-bold text-base text-slate-900">Place Compliance Hold · Payout #{holdModalId}</h4>
            <input
              required
              placeholder="Compliance note (e.g. Awaiting W-9 tax form / KYC check)"
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setHoldModalId(null)}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Hold
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmActionDialog
        open={confirmBatchOpen}
        title={`Settle ${selected.length} Payout(s) & Export ACH CSV?`}
        description="This immediately marks all selected non-held payouts as PAID and records an immutable audit event."
        confirmLabel="Confirm Batch Settlement"
        onCancel={() => setConfirmBatchOpen(false)}
        onConfirm={() => {
          setConfirmBatchOpen(false);
          void handleBatchPay();
        }}
      />
    </div>
  );
};
