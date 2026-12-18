import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

type Meta = { page: number; limit: number; total: number; totalPages: number };
type Result<T> = T & { pagination: Meta };

export function usePages<T>(path: string | undefined, extra = '') {
  const [query, setQuery] = useState({ search: '', status: '', page: 1, limit: 25 });
  const [text, setText] = useState('');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Result<T>; error?: string }>();
  const params = new URLSearchParams(extra);
  params.set('limit', String(query.limit));
  params.set('page', String(query.page));
  if (query.search) params.set('search', query.search);
  if (query.status) params.set('status', query.status);
  const url = path && path + '?' + params;
  const key = url + ':' + revision;

  useEffect(() => {
    if (text.trim() === query.search) return;
    const timer = setTimeout(() => setQuery(q => ({ ...q, page: 1, search: text.trim() })), 300);
    return () => clearTimeout(timer);
  }, [text, query.search]);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    // Defer until mount settles so a discarded effect cannot send a second request.
    const timer = setTimeout(() => {
      apiFetch<Result<T>>(url, { signal: controller.signal }).then(data => {
        if (!controller.signal.aborted) setResult({ key, data });
      }).catch(err => {
        if (!controller.signal.aborted) setResult({ key, error: err.message });
      });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url, key]);

  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data, error: current?.error, loading: !!url && !current,
    refresh: () => setRevision(n => n + 1),
    reset: () => { setText(''); setQuery(q => ({ ...q, page: 1, status: '', search: '' })); },
    controls: {
      text, setText, status: query.status, meta: current?.data?.pagination,
      change: (values: Partial<typeof query>) => setQuery(q => ({ ...q, page: 1, ...values })),
    },
  };
}

export function PageControls({ controls, label, statuses, disabled }: {
  controls: ReturnType<typeof usePages>['controls'];
  label: string;
  statuses: string[];
  disabled?: boolean;
}) {
  const { text, setText, status, meta, change } = controls;
  const field = 'min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5';
  return <fieldset disabled={disabled} className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
    <input className={field} aria-label={'Search ' + label} type="search" maxLength={120}
      placeholder={'Search ' + label} value={text} onChange={e => setText(e.target.value)} />
    <select className={field} aria-label={label + ' status'} value={status} onChange={e => change({ status: e.target.value })}>
      <option value="">All statuses</option>
      {statuses.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
    </select>
    {meta && <>
      <select className={field} aria-label={label + ' per page'} value={meta.limit} onChange={e => change({ limit: Number(e.target.value) })}>
        {[10, 25, 50, 100].map(n => <option value={n} key={n}>{n} per page</option>)}
      </select>
      <span className="ml-auto">{meta.total} results {meta.total > 0 && <> &middot; Page {meta.page} of {meta.totalPages}</>}</span>
      <button type="button" className="font-semibold text-indigo-700 disabled:opacity-40"
        disabled={meta.page <= 1} onClick={() => change({ page: meta.page - 1 })}>Previous</button>
      <button type="button" className="font-semibold text-indigo-700 disabled:opacity-40"
        disabled={meta.page >= meta.totalPages} onClick={() => change({ page: meta.page + 1 })}>Next</button>
    </>}
  </fieldset>;
}
