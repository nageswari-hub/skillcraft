import React, { useEffect, useState } from 'react';
import { History, Plus, Search } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { AuditLogEntry, fetchAuditLogs, PaginationMeta, recordAuditNote } from './api';
import { PaginationBar } from './PaginationBar';

export const AuditLogsTab: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const load = async (targetPage = page) => {
    setLoading(true);
    try {
      const res = await fetchAuditLogs({
        action: actionFilter || undefined,
        q: search || undefined,
        page: targetPage,
        pageSize: 10,
      });
      setLogs(res.logs);
      setActions(res.actions);
      if (res.pagination) setPagination(res.pagination);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
  }, [actionFilter, page]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    await recordAuditNote({
      action: 'GOVERNANCE_NOTE',
      target_type: 'platform',
      target_id: 'audit',
      details: { note: note.trim() },
    });
    setNote('');
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void load()}
              placeholder="Search actor, target ID, or metadata..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          >
            <option value="">All Actions</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            Filter
          </button>
        </div>

        <form onSubmit={handleAddNote} className="flex gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Append governance note..."
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Log Note
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center gap-2 font-bold text-sm">
          <History className="h-4 w-4 text-indigo-600" />
          Immutable Audit Trail ({logs.length})
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit events...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">Actor</th>
                  <th className="px-6 py-3">Action</th>
                  <th className="px-6 py-3">Target</th>
                  <th className="px-6 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-6 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                    <td className="px-6 py-3">
                      <div className="font-semibold text-slate-900">{l.actor_name}</div>
                      <div className="text-xs text-slate-500">{l.actor_email}</div>
                    </td>
                    <td className="px-6 py-3">
                      <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-xs font-mono text-slate-700">
                      {l.target_type}:{l.target_id}
                    </td>
                    <td className="px-6 py-3 text-xs font-mono text-slate-600 max-w-xs truncate">{l.details_json}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={(next) => setPage(next)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
