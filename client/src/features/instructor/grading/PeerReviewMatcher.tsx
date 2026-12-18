import { useEffect, useState } from 'react';
import { assignPeers, fetchPeerPlan, type PeerPair, type PeerPlan } from '../api';

const button = 'rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';

function PairTable({ title, pairs }: { title: string; pairs: PeerPair[] }) {
  return (
    <div className="max-h-60 overflow-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-xs">
        <caption className="p-3 text-left font-bold text-slate-900">{title} ({pairs.length})</caption>
        <thead className="sticky top-0 bg-slate-100">
          <tr><th className="px-3 py-2">Reviewer</th><th className="px-3 py-2">Reviewee</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {pairs.map(pair => (
            <tr key={`${pair.reviewerId}-${pair.submissionId}`}>
              <td className="px-3 py-2">{pair.reviewerName}</td>
              <td className="px-3 py-2">{pair.revieweeName}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PeerReviewMatcher({ assignmentId }: { assignmentId: number }) {
  const [plan, setPlan] = useState<PeerPlan>();
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchPeerPlan(assignmentId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setPlan(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [assignmentId, revision]);

  function refresh() {
    setPlan(undefined);
    setError('');
    setPreviewing(false);
    setRevision(value => value + 1);
  }

  async function confirmPairs() {
    if (!plan || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await assignPeers(assignmentId, plan.version);
      setNotice(`Saved ${result.added} new peer review assignments.`);
      refresh();
    } catch (err) {
      setError((err as Error).message);
      setPreviewing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="font-bold text-slate-900">Peer Review</h4>
        {plan && <span>{plan.eligibleCount} eligible students &middot; {plan.required} reviews per student</span>}
        <button type="button" disabled={saving || (!plan && !error)} className="ml-auto font-semibold text-indigo-700"
          onClick={() => { setNotice(''); refresh(); }}>Refresh</button>
        {!previewing && (
          <button type="button" className={button} disabled={!plan?.preview.length || !!error}
            onClick={() => { setNotice(''); setPreviewing(true); }}>Auto-Assign Peer Pairs</button>
        )}
      </div>
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {!plan && !error && <p role="status">Loading peer assignments...</p>}
      {plan && (
        <>
          {!plan.required ? <p>Peer reviews are disabled for this assignment.</p>
            : plan.eligibleCount < 2 ? <p>At least two enrolled students must submit work before matching.</p>
            : plan.required >= plan.eligibleCount ? <p>Only {plan.eligibleCount - 1} distinct peers are available per student.</p>
            : !plan.preview.length && <p>All required reviews are assigned.</p>}
          {previewing && (
            <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3">
              <PairTable title="New pair preview" pairs={plan.preview} />
              <p>Confirm these new pairs? Existing assignments and completed reviews will stay unchanged.</p>
              <div className="flex items-center gap-3">
                <button type="button" disabled={saving} onClick={confirmPairs} className={button}>
                  {saving ? 'Saving...' : 'Confirm and save'}
                </button>
                <button type="button" disabled={saving} onClick={() => setPreviewing(false)}>Cancel</button>
              </div>
            </div>
          )}
          {plan.pairs.length > 0 ? <PairTable title="Assigned and completed reviews" pairs={plan.pairs} />
            : <p>No peer assignments yet.</p>}
        </>
      )}
    </section>
  );
}
