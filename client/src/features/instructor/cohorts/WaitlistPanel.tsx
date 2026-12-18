import { useEffect, useState } from 'react';
import { formatDateTime } from '../../../lib/api';
import { admitStudent, fetchWaitlist, type CohortWaitlist } from '../api';

interface Props {
  cohorts: Array<{ id: number; title: string; status: string }>;
  onAdmitted: () => Promise<void>;
}

export function WaitlistPanel({ cohorts, onAdmitted }: Props) {
  const [selected, setSelected] = useState<number>();
  const [queue, setQueue] = useState<CohortWaitlist>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const cohort = cohorts.find(c => c.id === selected) ?? cohorts.find(c => c.status !== 'completed') ?? cohorts[0];
  const id = cohort?.id;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetchWaitlist(id, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setQueue(data);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [id, revision]);

  function refresh() {
    setQueue(undefined);
    setError('');
    setRevision(n => n + 1);
  }

  async function admit(studentId: number, name: string) {
    if (!queue || busy !== undefined) return;
    const full = queue.availableSeats === 0;
    if (full && !window.confirm(
      `${cohort.title} is full. Increase capacity from ${queue.capacity} to ${queue.capacity + 1} and admit ${name}?`
    )) return;
    setBusy(studentId);
    setNotice('');
    try {
      await admitStudent(id, studentId, full ? queue.capacity : undefined);
      setNotice(`${name} admitted to ${cohort.title}.`);
      refresh();
      await onAdmitted();
    } catch (err) {
      refresh();
      setError((err as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="mr-auto font-bold uppercase text-slate-500">Waitlist Management</h4>
        {cohort && (
          <>
            <select aria-label="Waitlist cohort" value={id} disabled={busy !== undefined}
              className="max-w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              onChange={event => { setSelected(Number(event.target.value)); setNotice(''); refresh(); }}>
              {cohorts.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <button type="button" disabled={busy !== undefined} className="font-semibold text-indigo-700"
              onClick={() => { setNotice(''); refresh(); }}>Refresh</button>
          </>
        )}
      </div>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {!cohort ? <p>Add a cohort to manage its waitlist.</p> : !queue ? (
        !error && <p role="status">Loading waitlist...</p>
      ) : (
        <>
          <p className="font-semibold">
            {queue.enrolled}/{queue.capacity} enrolled &middot; {queue.availableSeats} available seats
            {queue.waitlistCount !== null && <> &middot; {queue.waitlistCount} waiting</>}
          </p>
          {queue.completed && <p>Admissions are closed for this completed cohort.</p>}
          {queue.students === null ? <p>Waitlist data is unavailable for this installation.</p>
            : queue.students.length === 0 ? <p>No students are waiting.</p> : (
              <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {queue.students.map(student => (
                  <li key={student.studentId} className="flex flex-wrap items-center gap-3 p-3">
                    <span className="font-semibold text-indigo-700">#{student.position}</span>
                    <div className="mr-auto">
                      <p className="font-semibold text-slate-900">{student.name}</p>
                      <p>Registered {formatDateTime(student.registeredAt)}</p>
                    </div>
                    {!queue.completed && (
                      <button type="button" onClick={() => admit(student.studentId, student.name)}
                        disabled={busy !== undefined}
                        className="rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white disabled:opacity-50">
                        {busy === student.studentId ? 'Admitting...' : queue.availableSeats ? 'Admit' : 'Admit with override'}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
        </>
      )}
    </section>
  );
}
