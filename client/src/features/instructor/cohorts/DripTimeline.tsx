import { useEffect, useState } from 'react';
import { formatDate } from '../../../lib/api';
import { fetchDripPreview, type DripPreview } from '../api';

interface Props {
  cohorts: Array<{ id: number; title: string; start_date: string }>;
  modules: Array<{ id: number; unlock_day: number; title: string }>;
}

const displayDate = (date: string) => formatDate(date + 'T00:00:00');

export function DripTimeline({ cohorts, modules }: Props) {
  const [selected, setSelected] = useState<number>();
  const [preview, setPreview] = useState<DripPreview>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const cohort = cohorts.find(item => item.id === selected) ?? cohorts[0];
  const id = cohort?.id;
  const schedule = JSON.stringify(modules.map(m => [m.id, m.unlock_day, m.title]));

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setPreview(undefined);
    setError('');
    fetchDripPreview(id, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setPreview(data);
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err.message || 'Could not load the timeline.');
      });
    return () => controller.abort();
  }, [id, cohort?.start_date, schedule, retry]);

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold uppercase text-slate-500">Visual Drip Timeline</h4>
        {cohort && (
          <label className="flex max-w-full items-center gap-2">
            Cohort
            <select value={id} onChange={e => setSelected(Number(e.target.value))}
              className="min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5">
              {cohorts.map(c => <option key={c.id} value={c.id}>{c.title} ({displayDate(c.start_date)})</option>)}
            </select>
          </label>
        )}
      </div>
      {!cohort ? <p>Add a cohort to preview its schedule.</p> : error ? (
        <p role="alert" className="text-rose-700">
          {error} <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button>
        </p>
      ) : !preview || preview.cohortId !== id ? (
        <p role="status">Loading timeline...</p>
      ) : (
        <>
          {!preview.weeks.some(w => w.modules.length) && <p>No modules scheduled for this course yet.</p>}
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {preview.weeks.map(week => (
              <div key={week.week} className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                <div>
                  <h5 className="font-bold text-slate-900">Week {week.week}</h5>
                  <p>{displayDate(week.startDate)} &ndash; {displayDate(week.endDate)}</p>
                </div>
                {!week.modules.length && <p className="text-slate-500">No releases</p>}
                {week.modules.map(m => {
                  const next = m.releaseDate === preview.nextRelease;
                  return (
                    <div key={m.id} className={`rounded-lg p-2 ${next ? 'bg-indigo-50 ring-1 ring-indigo-300' : 'bg-slate-50'}`}>
                      {next && <p className="font-semibold text-indigo-700">Next release</p>}
                      <p className="break-words font-semibold text-slate-900">{m.title}</p>
                      <time dateTime={m.releaseDate}>{displayDate(m.releaseDate)}</time>
                      <p className={m.unlocked ? 'text-emerald-700' : 'text-slate-600'}>
                        {m.unlocked ? 'Unlocked' : 'Locked'}
                      </p>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
