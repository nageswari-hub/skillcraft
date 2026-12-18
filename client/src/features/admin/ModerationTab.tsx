import React, { useEffect, useState } from 'react';
import { Flag } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { fetchModerationReports, ModerationReport, resolveModerationReport } from './api';

export const ModerationTab: React.FC = () => {
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [filter, setFilter] = useState<'all' | 'open'>('all');
  const [notes, setNotes] = useState<Record<number, string>>({});

  const load = async () => {
    const res = await fetchModerationReports(filter);
    setReports(res.reports);
  };

  useEffect(() => {
    void load();
  }, [filter]);

  const handleResolve = async (id: number, status: 'hidden' | 'dismissed') => {
    await resolveModerationReport(id, status, notes[id] ?? '');
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
          <Flag className="h-4 w-4 text-rose-600" />
          Content Moderation & Reports Queue
        </div>
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              filter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            All Reports
          </button>
          <button
            type="button"
            onClick={() => setFilter('open')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              filter === 'open' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Open Only
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {reports.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No moderation reports in this view.
          </div>
        ) : (
          reports.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                    {r.content_type} #{r.content_id}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      r.status === 'open'
                        ? 'bg-rose-100 text-rose-800'
                        : r.status === 'hidden'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Reported by {r.reporter_name} · {formatDateTime(r.created_at)}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-800">
                "{r.excerpt}"
              </div>
              <div className="text-xs text-rose-700 font-semibold">Reason: {r.reason}</div>

              {r.status === 'open' ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <input
                    placeholder="Resolution note..."
                    value={notes[r.id] ?? ''}
                    onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleResolve(r.id, 'hidden')}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Hide Content
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolve(r.id, 'dismissed')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    Dismiss Report
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Resolved by {r.resolved_by} ({r.resolution_note})
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
