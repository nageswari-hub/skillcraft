import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../../lib/api';

type Counts = { eligible: number; skipped: number; issued: number; ineligible: number };
type Cohort = { id: number; title: string; status: string };

export function BatchCertificates({ cohorts }: { cohorts: Cohort[] }) {
  const [selected, setSelected] = useState<number>();
  const available = cohorts.filter(c => ['active', 'completed'].includes(c.status));
  const cohort = available.find(c => c.id === selected) ?? available[0];

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="mr-auto font-bold uppercase text-slate-500">Cohort Certificates</h4>
        {cohort && <select aria-label="Certificate cohort" className="rounded-lg border p-2"
          value={cohort.id} onChange={e => setSelected(Number(e.target.value))}>
          {available.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>}
      </div>
      {cohort ? <Issuance key={cohort.id} cohort={cohort} /> : <p>No active or completed cohorts.</p>}
    </section>
  );
}

function Issuance({ cohort }: { cohort: Cohort }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Counts>();
  const [result, setResult] = useState<Counts>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const path = `/api/instructor/cohorts/${cohort.id}/issue-all-certs`;
  const button = 'rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white disabled:opacity-50';

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Counts>(path, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setPreview(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [path, revision]);

  function refresh() {
    setError('');
    setPreview(undefined);
    setRevision(n => n + 1);
  }

  async function issue() {
    if (busy || !preview?.eligible) return;
    setBusy(true);
    setResult(undefined);
    try {
      setResult(await apiFetch<Counts>(path, { method: 'POST' }));
      refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      dialog.current?.close();
    }
  }

  return <>
    {error ? <p role="alert" className="text-red-600">{error} <button onClick={refresh}>Refresh status</button></p>
      : !preview ? <p role="status">Checking eligibility...</p>
      : <div className="flex flex-wrap items-center gap-3">
          <span>{preview.eligible} eligible students | {preview.skipped} already issued | {preview.ineligible} ineligible</span>
          <button type="button" className={button} disabled={!preview.eligible || busy}
            onClick={() => dialog.current?.showModal()}>Graduate Cohort &amp; Issue Certificates</button>
        </div>}
    {result && <p role="status" className="font-semibold text-emerald-700">
      Batch complete. {result.issued} issued, {result.skipped} skipped, {result.ineligible} ineligible.
    </p>}
    <dialog ref={dialog} aria-label="Confirm certificate issuance" onCancel={e => { if (busy) e.preventDefault(); }}
      className="m-auto max-w-sm space-y-4 rounded-xl p-6 text-sm text-slate-700 shadow-xl backdrop:bg-slate-900/50">
      <h4 className="font-bold">Issue certificates for {cohort.title}?</h4>
      <p>{preview?.eligible} students currently qualify. Eligibility will be checked again and qualifying enrollments marked completed.</p>
      <div className="flex justify-end gap-4">
        <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" disabled={busy} className={button} onClick={issue}>{busy ? 'Issuing...' : 'Issue Certificates'}</button>
      </div>
    </dialog>
  </>;
}
