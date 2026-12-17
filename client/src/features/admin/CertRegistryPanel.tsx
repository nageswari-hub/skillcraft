import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { CertEvent, fetchCertEvents, updateCertStatusWithReason } from './api';

export interface CertRow {
  cert_code: string;
  student_name: string;
  course_title: string;
  cohort_title: string;
  completion_score: number;
  issued_at: string;
  status: 'valid' | 'revoked';
}

interface Props {
  certs: CertRow[];
  onUpdated: () => Promise<void>;
}

export const CertRegistryPanel: React.FC<Props> = ({ certs, onUpdated }) => {
  const [events, setEvents] = useState<CertEvent[]>([]);
  const [modal, setModal] = useState<{ certCode: string; nextStatus: 'valid' | 'revoked' } | null>(null);
  const [reason, setReason] = useState('');

  const loadEvents = async () => {
    const res = await fetchCertEvents();
    setEvents(res.events);
  };

  useEffect(() => {
    void loadEvents();
  }, []);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    await updateCertStatusWithReason(modal.certCode, modal.nextStatus, reason);
    setModal(null);
    setReason('');
    await Promise.all([onUpdated(), loadEvents()]);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3">Cert ID</th>
              <th className="px-6 py-3">Student</th>
              <th className="px-6 py-3">Course & Cohort</th>
              <th className="px-6 py-3">Score</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {certs.map((c) => (
              <tr key={c.cert_code}>
                <td className="px-6 py-3 font-mono font-bold text-indigo-700">
                  <Link to={`/verify/${c.cert_code}`} className="inline-flex items-center gap-1 hover:underline">
                    {c.cert_code} <ExternalLink className="h-3 w-3" />
                  </Link>
                </td>
                <td className="px-6 py-3 font-semibold">{c.student_name}</td>
                <td className="px-6 py-3 text-slate-600">
                  {c.course_title} · {c.cohort_title}
                </td>
                <td className="px-6 py-3">{c.completion_score}/100</td>
                <td className="px-6 py-3">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                      c.status === 'valid' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {c.status}
                  </span>
                </td>
                <td className="px-6 py-3 text-right">
                  <button
                    onClick={() => {
                      setModal({ certCode: c.cert_code, nextStatus: c.status === 'valid' ? 'revoked' : 'valid' });
                      setReason('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {c.status === 'valid' ? 'Revoke' : 'Reinstate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
        <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
          Certificate Revocation & Reinstatement Audit History
        </h4>
        {events.length === 0 ? (
          <div className="text-xs text-slate-500">No revocation or reinstatement events logged yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map((ev) => (
              <div key={ev.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-bold text-indigo-700 mr-2">{ev.cert_code}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase mr-2 ${
                      ev.action === 'revoked' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {ev.action}
                  </span>
                  <span className="text-slate-700">{ev.reason}</span>
                </div>
                <span className="text-slate-500">
                  by {ev.actor_name} · {formatDateTime(ev.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleConfirm} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h4 className="font-bold text-base text-slate-900">
              {modal.nextStatus === 'revoked' ? 'Revoke' : 'Reinstate'} Certificate {modal.certCode}
            </h4>
            <input
              required
              placeholder="Required reason (e.g. Academic integrity audit / Cleared review)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`flex-1 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer ${
                  modal.nextStatus === 'revoked' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Confirm {modal.nextStatus === 'revoked' ? 'Revocation' : 'Reinstatement'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
