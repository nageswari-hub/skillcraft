import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PageControls, usePages } from '../PageControls';
import { SubmissionWindow } from './SubmissionWindow';
import { detectDuplicates, type DuplicateReport } from '../api';

interface Props<T> {
  assignmentId: number;
  submissions: T[];
  enabled: boolean;
  children: (submission: T, flagged: boolean, refresh: () => void) => ReactNode;
}

export function DuplicateCheck<T extends { id: number; submission_url: string }>({
  assignmentId, submissions, enabled, children,
}: Props<T>) {
  const modal = useRef<HTMLDialogElement>(null);
  const [report, setReport] = useState<DuplicateReport>();
  const [onlyMatches, setOnlyMatches] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const panel = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!panel.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '400px' });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, [enabled]);
  const queue = usePages<{ submissions: T[] }>(
    enabled && visible ? `/api/instructor/assignments/${assignmentId}/submissions` : undefined,
    onlyMatches ? 'duplicates=true' : '',
  );
  const rows = enabled ? queue.data?.submissions : submissions;
  const flagged = useMemo(() => new Set(report?.groups.flatMap(group =>
    group.submissions.map(s => s.submissionId))), [report]);

  async function scan() {
    setLoading(true);
    setError('');
    try {
      const next = await detectDuplicates(assignmentId);
      setReport(next);
      if (!next.duplicateCount) setOnlyMatches(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {enabled && (
        <section ref={panel} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          <PageControls controls={queue.controls} label="submissions" statuses={['submitted', 'reviewed']} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={loading} onClick={scan}
              className="rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
              {loading ? 'Checking submission links...' : 'Detect Duplicate Submissions'}
            </button>
            {report && (
              <span role="status" className="font-semibold text-slate-700">
                {report.duplicateCount ? `${report.duplicateCount} matching submissions` : 'No matching submission URLs found.'}
              </span>
            )}
            {!!report?.duplicateCount && (
              <>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" className="accent-indigo-600" checked={onlyMatches}
                    onChange={e => { queue.controls.change({ page: 1 }); setOnlyMatches(e.target.checked); }} />
                  Duplicate Submissions
                </label>
                <button type="button" className="font-semibold text-indigo-700 underline"
                  onClick={() => modal.current?.showModal()}>View matches</button>
              </>
            )}
          </div>
          {error && <p role="alert" className="text-rose-700">{error}</p>}
          {report && (
            <dialog ref={modal} aria-label="Matching submission links"
              className="m-auto max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-xl backdrop:bg-slate-900/40">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900">Matching submission links</h3>
                <button type="button" className="font-semibold text-indigo-700" onClick={() => modal.current?.close()}>Close</button>
              </div>
              <p className="mt-2 text-xs">A shared URL can reflect group work or a common repository. Review each submission in context.</p>
              {report.groups.map(group => (
                <section key={group.normalizedUrl} className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <a className="break-all font-semibold text-indigo-700 underline" href={group.normalizedUrl}
                    target="_blank" rel="noopener noreferrer">{group.normalizedUrl}</a>
                  <ul className="mt-2 divide-y divide-amber-200">
                    {group.submissions.map(row => (
                      <li key={row.submissionId} className="py-2">
                        <strong>{row.studentName}</strong> &middot; Submission #{row.submissionId}
                        <p className="break-all text-xs">{row.url}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </dialog>
          )}
        </section>
      )}
      {queue.loading && <p role="status">Loading submissions...</p>}
      {queue.error && <p role="alert" className="text-rose-700">{queue.error} <button onClick={queue.refresh}>Retry</button></p>}
      {rows?.length === 0 && <p className="text-sm text-slate-500">No submissions match this view.</p>}
      {rows && <SubmissionWindow rows={rows} render={s => children(s, flagged.has(s.id), queue.refresh)} />}
    </>
  );
}
