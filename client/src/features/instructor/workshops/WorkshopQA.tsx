import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Pin, X } from 'lucide-react';
import { formatDateTime } from '../../../lib/api';
import { fetchWorkshopQA, moderateQuestion } from '../api';

const filters = ['All', 'Unanswered', 'Answered', 'Pinned'] as const;

export function WorkshopQA({ sessionId, title }: { sessionId: number; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<typeof filters[number]>('All');
  const [queue, setQueue] = useState<Awaited<ReturnType<typeof fetchWorkshopQA>>>();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState<number>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setError('');
    setQueue(undefined);
    fetchWorkshopQA(sessionId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setQueue(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [sessionId, open, revision]);

  async function update(id: number, change: { pinned?: boolean; answered?: boolean }) {
    if (!queue) return;
    setSaving(id);
    setError('');
    try {
      const { pinned, answered } = await moderateQuestion(sessionId, id, change);
      const questions = queue.questions.map(q => q.id === id ? { ...q, pinned, answered } : q)
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
      setQueue({ ...queue, questions, pendingCount: questions.filter(q => !q.answered).length });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(undefined);
    }
  }

  const visible = queue?.questions.filter(q => filter === 'All' || (filter === 'Pinned' ? q.pinned :
    filter === 'Answered' ? q.answered : !q.answered));

  return (
    <>
      <button type="button" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50"
        onClick={() => { setFilter('All'); setOpen(true); dialog.current?.showModal(); }}>
        <MessageCircle className="h-3.5 w-3.5" /> Q&amp;A Moderation
        {queue && <span className="text-indigo-700">({queue.pendingCount} pending)</span>}
      </button>
      <dialog ref={dialog} aria-label="Q&A Moderation" onClose={() => setOpen(false)}
        onCancel={event => { if (saving !== undefined) event.preventDefault(); }}
        className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-full max-w-lg bg-white p-0 text-sm text-slate-700 shadow-xl backdrop:bg-slate-900/40">
        <div className="sticky top-0 space-y-3 border-b border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Q&amp;A Moderation</h3>
              <p className="text-xs text-slate-500">{title}</p>
            </div>
            <button type="button" aria-label="Close drawer" disabled={saving !== undefined} onClick={() => dialog.current?.close()}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex justify-between text-xs font-semibold text-indigo-700">
            <span role="status">{queue && `${queue.pendingCount} pending`}</span>
            <button type="button" disabled={saving !== undefined || (!queue && !error)}
              onClick={() => setRevision(n => n + 1)}>Refresh</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {filters.map(name => (
              <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${name === filter ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>
                {name}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="text-rose-700">{error}</p>}
        </div>
        <div className="space-y-3 p-5">
          {!queue && !error && <p role="status">Loading questions...</p>}
          {queue && !visible?.length && <p>{!queue.linked ? 'No module is linked to this workshop.' :
            queue.questions.length ? 'No questions match this filter.' : 'No questions yet.'}</p>}
          {visible?.map(q => (
            <article key={q.id} className={`space-y-3 rounded-xl border p-4 ${q.pinned ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200'}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {q.pinned && <span className="inline-flex items-center gap-1 font-semibold text-indigo-700"><Pin size={13} /> Pinned</span>}
                <strong>{q.studentName}</strong>
                <span className="text-slate-500">{formatDateTime(q.createdAt)}</span>
                <span className={q.answered ? 'text-emerald-700' : 'text-amber-700'}>{q.answered ? 'Answered' : 'Unanswered'}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-slate-900">{q.question}</p>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                <button type="button" disabled={saving !== undefined} className="text-indigo-700"
                  onClick={() => update(q.id, { pinned: !q.pinned })}>{q.pinned ? 'Unpin' : 'Pin'}</button>
                <button type="button" disabled={saving !== undefined} className="rounded-lg bg-indigo-600 px-3 py-2 text-white disabled:opacity-50"
                  onClick={() => update(q.id, { answered: !q.answered })}>{q.answered ? 'Mark as Unanswered' : 'Mark as Answered'}</button>
                {saving === q.id && <span role="status">Saving...</span>}
              </div>
            </article>
          ))}
        </div>
      </dialog>
    </>
  );
}
