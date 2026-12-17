import { useEffect, useRef, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { changePoll, createPoll, fetchPolls, type PollInput, type WorkshopPoll } from '../api';

const blank: PollInput = { type: 'multiple_choice', question: '', options: ['', ''] };
const pulse: PollInput = {
  type: 'pulse', question: 'How are you following along?',
  options: ['Got it', 'Need more time', 'Please explain again'],
};
const button = 'rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';
const field = 'w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';

function PollResults({ poll }: { poll: WorkshopPoll }) {
  const data = poll.options.map((option, index) => ({ ...option, key: String.fromCharCode(65 + index) }));
  return (
    <div className="grid items-center gap-3 sm:grid-cols-2">
      <ul className="space-y-2">
        {data.map(item => (
          <li key={item.key} className="flex justify-between gap-2">
            <span className="break-words min-w-0"><b>{item.key}.</b> {item.label}</span>
            <span className="shrink-0 tabular-nums">{item.count} ({item.percentage}%)</span>
          </li>
        ))}
      </ul>
      <div className="min-w-0" aria-hidden="true">
        <ResponsiveContainer width="100%" height={data.length * 28}>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <XAxis type="number" domain={[0, 100]} hide />
            <YAxis type="category" dataKey="key" width={22} axisLine={false} tickLine={false} />
            <Bar dataKey="percentage" fill="#4f46e5" background={{ fill: '#eef2ff' }}
              barSize={14} radius={4} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function LivePolls({ sessionId, status }: { sessionId: number; status: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(blank);
  const [data, setData] = useState<{ polls: WorkshopPoll[]; eligible: number }>();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!open || busy) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await fetchPolls(sessionId, controller.signal);
        if (controller.signal.aborted) return;
        setData(result);
        setLoadError('');
        if (status === 'live' && result.polls.some(p => p.status === 'active')) {
          timer = setTimeout(load, 5000);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setLoadError((err as Error).message);
        if (status === 'live') timer = setTimeout(load, 5000);
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [sessionId, status, open, busy, revision]);

  async function submit(poll?: WorkshopPoll) {
    const action = poll?.status === 'draft' ? 'launch' : 'close';
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (poll) await changePoll(sessionId, poll.id, action);
      else await createPoll(sessionId, draft);
      dialog.current?.close();
      setNotice(!poll ? 'Poll created.' : action === 'launch' ? 'Poll launched.' : 'Poll closed.');
      setRevision(n => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="w-full border-t border-slate-100 pt-3 text-xs text-slate-700">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-expanded={open} className="font-bold text-indigo-700"
          onClick={() => setOpen(!open)}>Live Polls {open ? '−' : '+'}</button>
        {status !== 'completed' && (
          <button type="button" className={button} disabled={busy} onClick={() => {
            setOpen(true); setDraft(blank); setError(''); setNotice(''); dialog.current?.showModal();
          }}>Create Poll</button>
        )}
      </div>
      {open && (
        <div className="mt-3 space-y-3">
          {notice && <p role="status" className="text-emerald-700">{notice}</p>}
          {error && !dialog.current?.open && <p role="alert" className="text-rose-700">{error}</p>}
          {loadError && <p role="alert" className="text-rose-700">{loadError}{' '}
            <button type="button" className="underline" onClick={() => setRevision(n => n + 1)}>Retry</button>
          </p>}
          {!data && !loadError && <p>Loading polls...</p>}
          {data?.polls.length === 0 && <p>No polls yet.</p>}
          {data?.polls.map(poll => (
            <article key={poll.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold uppercase text-indigo-700">
                    {poll.type === 'pulse' ? 'Pulse check' : 'Multiple choice'} &middot; {poll.status}
                  </span>
                  <h4 className="break-words text-sm font-bold text-slate-900">{poll.question}</h4>
                </div>
                {poll.status === 'draft' && status === 'scheduled' && <span>Go live to launch</span>}
                {(poll.status === 'active' || (poll.status === 'draft' && status === 'live')) && (
                  <button type="button" className={button} disabled={busy} onClick={() => submit(poll)}>
                    {poll.status === 'draft' ? 'Launch Poll' : 'Close Poll'}
                  </button>
                )}
              </div>
              <p>{poll.totalVotes} votes from {data.eligible} eligible students &middot; {poll.participation}% participation</p>
              <PollResults poll={poll} />
            </article>
          ))}
        </div>
      )}
      <dialog ref={dialog} aria-label="Create Poll" onCancel={e => { if (busy) e.preventDefault(); }}
        onClose={() => setError('')} className="m-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-900/40">
        <form className="space-y-4 text-sm" onSubmit={e => { e.preventDefault(); void submit(); }}>
          <h3 className="text-lg font-bold">Create Poll</h3>
          <fieldset disabled={busy} className="space-y-3">
            <label className="block">Poll type
              <select className={field} value={draft.type} onChange={e => setDraft(e.target.value === 'pulse' ? pulse : blank)}>
                <option value="multiple_choice">Multiple choice</option>
                <option value="pulse">Quick pulse check</option>
              </select>
            </label>
            <label className="block">Question
              <input required maxLength={300} className={field} value={draft.question}
                onChange={e => setDraft({ ...draft, question: e.target.value })} />
            </label>
            <p className="font-semibold">Answer options</p>
            {draft.options.map((option, i) => (
              <div key={i} className="flex items-center gap-2">
                <input className={field} required maxLength={120} value={option} placeholder={`Option ${i + 1}`}
                  aria-label={`Option ${i + 1}`} onChange={e => setDraft({ ...draft,
                    options: draft.options.map((value, j) => i === j ? e.target.value : value) })} />
                {draft.options.length > 2 && <button type="button" className="text-rose-700"
                  onClick={() => setDraft({ ...draft, options: draft.options.filter((_, j) => j !== i) })}>Remove</button>}
              </div>
            ))}
            {draft.options.length < 8 && <button type="button" className="font-semibold text-indigo-700"
              onClick={() => setDraft({ ...draft, options: [...draft.options, ''] })}>+ Add option</button>}
          </fieldset>
          {error && <p role="alert" className="text-rose-700">{error}</p>}
          <div className="flex justify-end gap-4">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button className={button} disabled={busy}>{busy ? 'Creating...' : 'Create Poll'}</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
