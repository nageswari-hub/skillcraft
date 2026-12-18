import { FeedbackMacros } from './FeedbackMacros';
import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '../../../lib/api';
import { fetchRubric, saveRubricGrade } from '../api';
import { rubricError } from './RubricBuilder';

interface Props {
  assignmentId: number;
  title: string;
  submission: {
    id: number;
    student_name: string;
    submission_url: string;
    submitted_at: string;
    notes: string;
    instructor_feedback: string;
  };
  onSaved: (score: number) => void;
}

export function RubricGradingDrawer({ assignmentId, title, submission, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rubric, setRubric] = useState<Awaited<ReturnType<typeof fetchRubric>>>();
  const [scores, setScores] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function open() {
    setRubric(undefined);
    setScores({});
    setFeedback(submission.instructor_feedback ?? '');
    setError('');
    dialog.current?.showModal();
    try {
      setRubric(await fetchRubric(assignmentId));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const rows = rubric?.criteria ?? [];
  const invalid = rows.some(r => !scores[r.id] || Number(scores[r.id]) < 0 || Number(scores[r.id]) > r.max_pts);
  const ready = !!rubric && !rubricError(rows) && !invalid;
  const weighted = rows.reduce((sum, r) => sum + Number(scores[r.id] || 0) / r.max_pts * r.weight, 0);
  const grade = Math.round(weighted * 100) / 100;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || busy || !rubric) return;
    setBusy(true);
    setError('');
    try {
      const result = await saveRubricGrade(submission.id, {
        scores: rows.map(r => ({ criterionId: r.id, score: Number(scores[r.id]) })),
        feedback, submittedAt: submission.submitted_at, rubricVersion: rubric.version,
      });
      dialog.current?.close();
      onSaved(result.score);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={open} className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
        Grade Submission
      </button>
      <dialog ref={dialog} onClose={() => setRubric(undefined)} aria-label="Grade submission" onCancel={event => { if (busy) event.preventDefault(); }}
        className="fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-full max-w-4xl bg-white p-0 text-sm text-slate-700 shadow-xl backdrop:bg-slate-900/40">
        <form onSubmit={save} className="flex min-h-full flex-col">
          <header className="space-y-2 border-b border-slate-200 p-6">
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <p><strong>{submission.student_name}</strong> &middot; Submitted {formatDateTime(submission.submitted_at)}</p>
            {/^https?:\/\//i.test(submission.submission_url)
              ? <a className="inline-block font-semibold text-indigo-700 underline" href={submission.submission_url} target="_blank" rel="noopener noreferrer">View submission</a>
              : <p className="break-words">{submission.submission_url}</p>}
            {submission.notes && <p className="whitespace-pre-wrap break-words text-slate-600">{submission.notes}</p>}
          </header>
          <div className="grow p-6">
            {!rubric ? !error && <p role="status">Loading rubric...</p> : !rows.length ? (
              <p>No rubric yet. Open Rubric Builder on this assignment and save the criteria first.</p>
            ) : (
              <fieldset disabled={busy} className="grid min-w-0 gap-6 md:grid-cols-2">
                <div className="space-y-3">
                  <h4 className="font-bold text-slate-900">Rubric Scoring</h4>
                  {rows.map(row => {
                    const value = scores[row.id] ?? '';
                    const outOfRange = Number(value) < 0 || Number(value) > row.max_pts;
                    return (
                      <div key={row.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex justify-between gap-3">
                          <strong className="min-w-0 break-words">{row.criteria}</strong>
                          <span className="shrink-0 text-xs font-semibold text-indigo-700">{row.weight}% weight</span>
                        </div>
                        {row.description && <p className="break-words text-xs text-slate-600">{row.description}</p>}
                        <label className="flex items-center gap-2 text-xs">
                          Score
                          <input type="number" required min={0} max={row.max_pts} step="any" value={value}
                            aria-label={`Score for ${row.criteria}`} aria-invalid={outOfRange}
                            onChange={event => setScores({ ...scores, [row.id]: event.target.value })}
                            className="w-24 rounded-lg border border-slate-300 bg-white p-2 text-sm" />
                          / {row.max_pts}
                        </label>
                        {outOfRange && <p className="text-xs text-rose-700">Enter 0 to {row.max_pts} points.</p>}
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-4">
                  <label className="block font-bold text-slate-900">Instructor Feedback
                    <textarea rows={8} maxLength={10000} value={feedback} onChange={e => setFeedback(e.target.value)}
                      placeholder="What went well? What should the learner work on next?"
                      className="mt-3 block w-full rounded-xl border border-slate-300 p-3 font-normal" />
                  </label>
                  <FeedbackMacros feedback={feedback} onChange={setFeedback} />
                  <div aria-live="polite" className="rounded-xl bg-indigo-50 p-4 text-indigo-900">
                    <p className="font-semibold">Final weighted grade</p>
                    <p className="text-2xl font-bold">{ready ? grade.toFixed(2) : '--'} / 100</p>
                    {!ready && <p className="text-xs">{rubricError(rows) || 'Enter a valid score for each criterion.'}</p>}
                  </div>
                </div>
              </fieldset>
            )}
          </div>
          <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-4 border-t border-slate-200 bg-white p-5">
            {error && <p role="alert" className="mr-auto text-rose-700">{error}</p>}
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button disabled={!ready || busy} className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
              {busy ? 'Saving...' : 'Save Grade'}
            </button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
