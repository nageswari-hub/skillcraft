import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  type FeedbackMacro, type FeedbackMacroInput, fetchFeedbackMacros, saveFeedbackMacro, deleteFeedbackMacro,
} from '../api';

const presets = ['Excellent Work', 'Needs Improvement', 'Code Quality', 'Incomplete Submission'];
const field = 'block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs';
type Draft = FeedbackMacroInput & { id?: number };

export function FeedbackMacros({ feedback, onChange }: { feedback: string; onChange: (text: string) => void }) {
  const [items, setItems] = useState<FeedbackMacro[]>();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetchFeedbackMacros(controller.signal)
      .then(data => { if (!controller.signal.aborted) setItems(data.macros); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [retry]);

  const categories = [...new Set([...presets, ...(items ?? []).map(item => item.category)])];
  const term = query.trim().toLowerCase();
  const visible = items?.filter(item => (!filter || item.category === filter) &&
    [item.title, item.feedback_text, item.category].some(text => text.toLowerCase().includes(term)));

  function edit(value?: Draft) {
    setError('');
    setNotice('');
    setDraft(value);
  }

  function insert(item: FeedbackMacro) {
    const next = feedback + (feedback && !feedback.endsWith('\n') ? '\n' : '') + item.feedback_text;
    setNotice('');
    if (next.length > 10000) {
      setError('This snippet would exceed the 10,000-character feedback limit.');
      return;
    }
    setError('');
    onChange(next);
    setNotice('Snippet inserted.');
  }

  async function mutate(remove?: FeedbackMacro) {
    if (!items || busy) return;
    if (remove && !window.confirm(`Delete "${remove.title}" from your snippets?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (remove) {
        await deleteFeedbackMacro(remove.id);
        setItems(items.filter(item => item.id !== remove.id));
        setNotice('Snippet deleted.');
      } else if (draft) {
        const { title, feedback_text, category, id } = draft;
        const { macro } = await saveFeedbackMacro({ title, feedback_text, category }, id);
        setItems(id ? items.map(item => item.id === id ? macro : item) : [macro, ...items]);
        setQuery('');
        setFilter('');
        setDraft(undefined);
        setNotice(id ? 'Snippet updated.' : 'Snippet created.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
      onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold text-slate-900">Feedback Macros</h4>
        {items && !draft && (
          <button type="button" className="font-semibold text-indigo-700"
            onClick={() => edit({ title: '', feedback_text: '', category: filter || presets[0] })}>+ Create snippet</button>
        )}
      </div>
      {draft ? (
        <div className="space-y-2">
          <label className="block">Title
            <input className={field} maxLength={100} value={draft.title}
              onChange={e => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="block">Category
            <select className={field} value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })}>
              {categories.map(c => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">Feedback text
            <textarea className={field} maxLength={10000} rows={4} value={draft.feedback_text}
              onChange={e => setDraft({ ...draft, feedback_text: e.target.value })} />
          </label>
          <div className="flex items-center gap-3">
            <button type="button" disabled={!draft.title.trim() || !draft.feedback_text.trim()} onClick={() => mutate()}
              className="rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white disabled:opacity-50">
              {busy ? 'Saving...' : draft.id ? 'Save changes' : 'Save snippet'}
            </button>
            <button type="button" onClick={() => edit()}>Cancel</button>
          </div>
        </div>
      ) : items ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <input className={field} type="search" placeholder="Search snippets" aria-label="Search snippets"
              value={query} onChange={e => setQuery(e.target.value)} />
            <select className={field} aria-label="Filter snippets by category" value={filter}
              onChange={e => setFilter(e.target.value)}>
              <option value="">All categories</option>
              {categories.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {!items.length ? <p>Create a snippet to reuse feedback across submissions.</p>
            : !visible?.length ? <p>No matching snippets.</p> : (
              <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                {visible.map(item => (
                  <div key={item.id} className="inline-flex max-w-full items-center rounded-full border border-indigo-200 bg-white pr-1">
                    <button type="button" title={item.feedback_text} onClick={() => insert(item)}
                      className="truncate rounded-l-full bg-indigo-50 px-3 py-2 font-semibold text-indigo-700 hover:bg-indigo-100">
                      {item.title}
                    </button>
                    <button type="button" aria-label={`Edit ${item.title}`} onClick={() => edit(item)}
                      className="p-1.5 hover:text-indigo-700"><Pencil size={13} /></button>
                    <button type="button" aria-label={`Delete ${item.title}`} onClick={() => mutate(item)}
                      className="p-1.5 hover:text-rose-700"><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            )}
        </>
      ) : !error && <p role="status">Loading snippets...</p>}
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-rose-700">{error}{' '}
        {!items && <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button>}
      </p>}
    </fieldset>
  );
}
