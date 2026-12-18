import { useEffect, useState } from 'react';
import { apiFetch, formatDateTime } from '../../../lib/api';

type Workshop = { id: number; title: string; scheduled_at: string; status: string };
type Summary = {
  totalResponses: number;
  averageRating: number | null;
  csat: number | null;
  distribution: Record<number, number>;
  comments: { rating: number; feedback: string; created_at: string }[];
};
const stars = [5, 4, 3, 2, 1];
const select = 'max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

export function FeedbackSummary({ sessions }: { sessions: Workshop[] }) {
  const [selected, setSelected] = useState<number>();
  const completed = sessions.filter(s => s.status === 'completed');
  const session = completed.find(s => s.id === selected) ?? completed[0];
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-slate-900">Feedback Summary</h3>
        {session && <select aria-label="Feedback session" className={select} value={session.id}
          onChange={event => setSelected(Number(event.target.value))}>
          {completed.map(s => <option key={s.id} value={s.id}>{s.title} &middot; {formatDateTime(s.scheduled_at)}</option>)}
        </select>}
      </div>
      {session ? <SessionSummary key={session.id} id={session.id} /> : <p>No completed workshops yet.</p>}
    </section>
  );
}

function SessionSummary({ id }: { id: number }) {
  const [summary, setSummary] = useState<Summary>();
  const [rating, setRating] = useState(0);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Summary>(`/api/instructor/sessions/${id}/feedback-summary`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setSummary(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [id, revision]);

  if (error) return <p role="alert" className="text-red-700">{error}{' '}
    <button type="button" className="font-semibold" onClick={() => { setError(''); setRevision(n => n + 1); }}>Retry</button>
  </p>;
  if (!summary) return <p role="status">Loading workshop feedback...</p>;
  if (!summary.totalResponses) return <p>No ratings submitted for this workshop yet.</p>;
  const comments = summary.comments.filter(c => !rating || c.rating === rating);
  return <>
    <dl className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl bg-indigo-50 p-3"><dt>Average rating</dt>
        <dd className="text-xl font-bold text-indigo-800">{summary.averageRating} / 5 &#9733;</dd></div>
      <div className="rounded-xl bg-slate-50 p-3"><dt>Total responses</dt>
        <dd className="text-xl font-bold">{summary.totalResponses}</dd></div>
      <div className="rounded-xl bg-emerald-50 p-3"><dt>CSAT (4 or 5 stars)</dt>
        <dd className="text-xl font-bold text-emerald-800">{summary.csat}%</dd></div>
    </dl>
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-2">
        <h4 className="font-semibold">Rating distribution</h4>
        {stars.map(n => <div key={n} className="flex items-center gap-3">
          <span>{n} &#9733;</span>
          <progress aria-label={n + ' stars'} className="h-3 min-w-0 flex-1 accent-indigo-600"
            max={summary.totalResponses} value={summary.distribution[n]} />
          <span>{summary.distribution[n]}</span>
        </div>)}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold">Student comments</h4>
          <select aria-label="Filter comments by rating" className={select} value={rating}
            onChange={event => setRating(Number(event.target.value))}>
            <option value={0}>All ratings</option>
            {stars.map(n => <option key={n} value={n}>{n} {n === 1 ? 'star' : 'stars'}</option>)}
          </select>
        </div>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {!comments.length && <p>No comments for this selection.</p>}
          {comments.map((comment, i) => <blockquote key={i} className="rounded-lg bg-slate-50 p-3">
            <div className="text-xs text-slate-500">{comment.rating} &#9733; &middot; {formatDateTime(comment.created_at.replace(' ', 'T') + 'Z')}</div>
            <p className="mt-1 whitespace-pre-wrap break-words">{comment.feedback}</p>
          </blockquote>)}
        </div>
      </div>
    </div>
  </>;
}
