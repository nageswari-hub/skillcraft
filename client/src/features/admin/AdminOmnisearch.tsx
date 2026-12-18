import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { AdminSearchResult, searchAdminRecords } from './api';

type AdminTab = 'payouts' | 'promos' | 'cohorts' | 'certs' | 'users' | 'audit' | 'refunds' | 'moderation' | 'system';

interface Props {
  onNavigateTab: (tab: AdminTab) => void;
}

export const AdminOmnisearch: React.FC<Props> = ({ onNavigateTab }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AdminSearchResult | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      searchAdminRecords(trimmed).then(setResults);
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const total =
    (results?.users.length ?? 0) +
    (results?.cohorts.length ?? 0) +
    (results?.certs.length ?? 0) +
    (results?.promos.length ?? 0);

  return (
    <div className="relative">
      <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-300 px-3 py-2 shadow-xs">
        <Search className="h-4 w-4 text-slate-400 shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Admin Omnisearch: jump to users, cohorts, certs (SC-2026-...), or promos..."
          className="flex-1 text-sm focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults(null);
            }}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {results && (
        <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-slate-200 shadow-xl z-30 p-4 space-y-3 max-h-80 overflow-y-auto">
          {total === 0 ? (
            <div className="text-xs text-slate-500 text-center py-2">No matching records for "{query}".</div>
          ) : (
            <>
              {results.users.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Users</div>
                  {results.users.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab('users');
                        setResults(null);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs flex justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-slate-900">
                        {u.name} ({u.email})
                      </span>
                      <span className="uppercase text-indigo-700 font-bold">{u.role}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.cohorts.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Cohorts</div>
                  {results.cohorts.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab('cohorts');
                        setResults(null);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs flex justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-slate-900">
                        {ch.title} · {ch.course_title}
                      </span>
                      <span className="uppercase text-emerald-700 font-bold">{ch.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.certs.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Certificates</div>
                  {results.certs.map((c) => (
                    <button
                      key={c.cert_code}
                      type="button"
                      onClick={() => {
                        onNavigateTab('certs');
                        setResults(null);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs flex justify-between cursor-pointer"
                    >
                      <span className="font-mono font-bold text-indigo-700">
                        {c.cert_code} · {c.student_name}
                      </span>
                      <span className="uppercase text-slate-600">{c.status}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.promos.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Promo Codes</div>
                  {results.promos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab('promos');
                        setResults(null);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-50 text-xs flex justify-between cursor-pointer"
                    >
                      <span className="font-mono font-bold text-slate-900">{p.code}</span>
                      <span className="text-emerald-700 font-semibold">{p.active ? 'ACTIVE' : 'PAUSED'}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
