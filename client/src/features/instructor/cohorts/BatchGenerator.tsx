import { useEffect, useRef, useState } from 'react';
import { formatDate, formatUSD } from '../../../lib/api';
import { requestCohortBatch, type CohortBatch } from '../api';

interface Props {
  courses: Array<{ id: number; title: string }>;
  initialCourse: number;
  onClose: () => void;
  onCreated: (count: number) => void;
}

const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const dateLabel = (date: string) => formatDate(date + 'T00:00:00');

export function BatchGenerator({ courses, initialCourse, onClose, onCreated }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof requestCohortBatch>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const batch: CohortBatch = {
      courseId: Number(data.get('courseId')),
      startDate: String(data.get('startDate')),
      capacity: Number(data.get('capacity')),
      count: Number(data.get('count')),
      frequency: data.get('frequency') === 'monthly' ? 'monthly' : 'biweekly',
    };
    setBusy(true);
    setError('');
    try {
      const result = await requestCohortBatch(batch, !preview);
      if (preview) onCreated(result.cohorts.length);
      else setPreview(result);
    } catch (err) {
      setError((err as Error).message);
      setPreview(undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="batch-title" onCancel={event => {
      event.preventDefault();
      if (!busy) onClose();
    }} className="m-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl backdrop:bg-slate-900/40">
      <form onSubmit={submit} onChange={() => { setPreview(undefined); setError(''); }} className="space-y-4 text-sm text-slate-700">
        <h3 id="batch-title" className="text-lg font-bold text-slate-900">Generate Recurring Cohorts</h3>
        <fieldset disabled={busy} className="grid grid-cols-2 gap-3">
          <label className="col-span-2">Course
            <select className={field} name="courseId" defaultValue={initialCourse}>
              {courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
          </label>
          <label className="min-w-0">First start date
            <input className={field} required name="startDate" type="date" />
          </label>
          <label>Frequency
            <select className={field} name="frequency">
              <option value="monthly">Monthly</option>
              <option value="biweekly">Every 2 weeks</option>
            </select>
          </label>
          <label>Cohorts
            <input className={field} required type="number" name="count" defaultValue={3} min={1} max={52} />
          </label>
          <label>Seats per cohort
            <input className={field} required type="number" name="capacity" defaultValue={40} min={5} />
          </label>
        </fieldset>
        {preview && (
          <section className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs" aria-live="polite">
            <h4 className="font-bold">Schedule preview</h4>
            <p>{formatUSD(preview.price_cents)} per seat &middot; {preview.schedule_label}</p>
            <ul className="max-h-48 divide-y divide-slate-200 overflow-y-auto">
              {preview.cohorts.map(c => (
                <li key={c.start_date} className="flex flex-wrap justify-between gap-1 py-2">
                  <strong>{c.title}</strong>
                  <span>{dateLabel(c.start_date)} &ndash; {dateLabel(c.end_date)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        <div className="flex justify-end gap-4 font-semibold">
          <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-white disabled:opacity-50">
            {busy ? 'Working...' : preview ? 'Create cohorts' : 'Preview dates'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
