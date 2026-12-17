import React, { useState } from 'react';
import { CheckCheck, Download } from 'lucide-react';
import { formatDate, formatUSD } from '../../lib/api';
import { batchPayPayouts, downloadPayoutsAchCsv } from './api';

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
  const [notice, setNotice] = useState<string | null>(null);

  const unpaidIds = payouts.filter((p) => p.status !== 'paid').map((p) => p.id);

  const toggleOne = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAllUnpaid = () => {
    if (selected.length === unpaidIds.length && unpaidIds.length > 0) setSelected([]);
    else setSelected(unpaidIds);
  };

  const handleBatchPay = async () => {
    if (selected.length === 0) return;
    const res = await batchPayPayouts(selected);
    triggerCsvDownload(res.csv, `skillcraft-batch-ach-${Date.now()}.csv`);
    setNotice(`Settled ${res.updated_count} payout(s) & exported ACH CSV`);
    setSelected([]);
    await onRefresh();
  };

  const handleExportAll = async () => {
    const csv = await downloadPayoutsAchCsv();
    triggerCsvDownload(csv, 'skillcraft-ach-payouts.csv');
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
              onClick={() => void handleBatchPay()}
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
                  checked={unpaidIds.length > 0 && selected.length === unpaidIds.length}
                  onChange={toggleAllUnpaid}
                  disabled={unpaidIds.length === 0}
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
            {payouts.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    disabled={p.status === 'paid'}
                    checked={selected.includes(p.id)}
                    onChange={() => toggleOne(p.id)}
                  />
                </td>
                <td className="px-4 py-3">
                  <div className="font-semibold">{p.instructor_name}</div>
                  <div className="text-xs text-slate-500">{p.method}</div>
                </td>
                <td className="px-4 py-3 text-slate-600">{p.reference_note}</td>
                <td className="px-4 py-3 font-bold">{formatUSD(p.amount_cents)}</td>
                <td className="px-4 py-3 text-slate-500">{formatDate(p.requested_at)}</td>
                <td className="px-4 py-3">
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
                      onClick={() => void onProcessPayout(p.id, 'approved')}
                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                  )}
                  {p.status !== 'paid' && (
                    <button
                      onClick={() => void onProcessPayout(p.id, 'paid')}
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
  );
};
