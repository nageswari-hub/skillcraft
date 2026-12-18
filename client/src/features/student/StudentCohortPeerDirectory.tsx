import { useState } from 'react';
import { Users } from 'lucide-react';
import { fetchStudentCohortPeers } from './api';
import type { StudentCohortPeer } from './api';

export function StudentCohortPeerDirectory({
  cohortId,
  cohortTitle,
}: {
  cohortId: number;
  cohortTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [peers, setPeers] = useState<StudentCohortPeer[]>([]);

  const openDirectory = async () => {
    setOpen(true);
    setLoading(true);
    setError('');
    try {
      const result = await fetchStudentCohortPeers(cohortId);
      setPeers(result.peers);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load cohort peers');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void openDirectory()}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Users className="h-4 w-4" />
        Classmates
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`cohort-peers-title-${cohortId}`}
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id={`cohort-peers-title-${cohortId}`} className="text-xl font-bold text-slate-900">
                  Classmates
                </h2>
                <p className="mt-1 text-sm text-slate-500">{cohortTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Only classmates who opted into the peer directory are shown.
            </p>
            {loading ? (
              <p className="mt-5 text-sm text-slate-500">Loading classmates...</p>
            ) : error ? (
              <p role="alert" className="mt-5 text-sm text-rose-700">{error}</p>
            ) : peers.length === 0 ? (
              <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                No classmates have opted in yet.
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-slate-100">
                {peers.map((peer) => (
                  <li key={peer.id} className="flex items-center gap-3 py-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-800">
                      {peer.avatar_initials}
                    </span>
                    <span className="font-semibold text-slate-800">{peer.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
