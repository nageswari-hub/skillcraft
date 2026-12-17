import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { fetchAtRisk, type AtRiskReport } from '../api';

interface Props {
  courses: Array<{
    title: string;
    cohorts: Array<{ id: number; title: string; status: string }>;
  }>;
}

export function AtRiskStudents({ courses }: Props) {
  const cohorts = courses.flatMap(course => course.cohorts);
  const [selected, setSelected] = useState<number>();
  const [descending, setDescending] = useState(false);
  const [report, setReport] = useState<AtRiskReport>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const cohort = cohorts.find(c => c.id === selected) ?? cohorts.find(c => c.status === 'active') ?? cohorts[0];
  const id = cohort?.id;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setError('');
    setReport(undefined);
    fetchAtRisk(id, controller.signal)
      .then(data => { if (!controller.signal.aborted) setReport(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [id, revision, courses]);

  const current = report?.cohortId === id ? report : undefined;
  const students = current?.students.slice().sort((a, b) =>
    descending ? b.progressPct - a.progressPct : a.progressPct - b.progressPct
  );

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> At-Risk Students
            {current && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{current.total}</span>}
          </h2>
          <p className="mt-1 text-xs text-slate-500">Below 40% course progress in the selected cohort.</p>
        </div>
        {cohort && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-700">
            <select aria-label="At-risk cohort" value={id} onChange={e => setSelected(Number(e.target.value))}
              className="w-full max-w-xs rounded-lg border border-slate-300 bg-white p-2 sm:w-auto">
              {courses.map(course => course.cohorts.map(c => (
                <option key={c.id} value={c.id}>{course.title} &middot; {c.title}</option>
              )))}
            </select>
            <select aria-label="Sort by progress" value={descending ? 'desc' : 'asc'}
              onChange={e => setDescending(e.target.value === 'desc')}
              className="rounded-lg border border-slate-300 bg-white p-2">
              <option value="asc">Lowest progress first</option>
              <option value="desc">Highest progress first</option>
            </select>
            <button type="button" aria-label="Refresh at-risk students" onClick={() => setRevision(n => n + 1)}
              className="rounded-lg border border-slate-200 p-2 text-indigo-700 hover:bg-indigo-50">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      {!cohort ? <p className="text-sm text-slate-500">No cohorts available.</p>
        : error ? <p role="alert" className="text-sm text-rose-700">{error}{' '}
          <button type="button" className="underline" onClick={() => setRevision(n => n + 1)}>Retry</button>
        </p>
        : !students ? <p role="status" className="text-sm text-slate-500">Loading learner progress...</p>
        : !students.length ? <p className="text-sm text-slate-600">No at-risk students in this cohort.</p>
        : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {students.map(student => (
              <li key={student.studentId} className="grid items-center gap-3 rounded-xl border-l-4 border-amber-400 bg-amber-50 p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <strong className="break-words text-slate-900">{student.name}</strong>
                <div className="flex items-center gap-2">
                  <div role="progressbar" aria-label={`${student.name} course progress`} aria-valuenow={student.progressPct}
                    className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-amber-500" style={{ width: `${student.progressPct}%` }} />
                  </div>
                  <span className="font-semibold tabular-nums text-amber-900">{student.progressPct}%</span>
                </div>
                <span className={student.missedSessions ? 'font-semibold text-rose-700' : 'text-slate-600'}>
                  Missed sessions: {student.missedSessions}
                </span>
                <span className="text-slate-600">Incomplete modules: {student.incompleteModules}</span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
