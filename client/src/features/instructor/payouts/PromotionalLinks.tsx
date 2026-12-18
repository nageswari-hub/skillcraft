import { useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import { createCampaignLink, fetchCampaignLinks, setCampaignStatus, type CampaignLinks } from '../api';

const control = 'min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

export function PromotionalLinks() {
  const [data, setData] = useState<CampaignLinks>();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchCampaignLinks(controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setData(result);
        setSelected(value => result.cohorts.some(c => String(c.id) === value) ? value : '');
      })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  async function mutate(operation: () => Promise<unknown>, success: string) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await operation();
      setNotice(success);
      setRevision(n => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    setNotice('');
    setError('');
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Campaign link copied.');
    } catch {
      setError('Clipboard unavailable. Select the displayed URL and copy it manually.');
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Link2 size={18} className="text-indigo-600" /> Promotional Links
        </h3>
        <button type="button" className="text-xs font-semibold text-indigo-700" disabled={busy || loading}
          onClick={() => { setNotice(''); setRevision(n => n + 1); }}>Refresh stats</button>
      </div>
      {loading && <p role="status">Loading campaign links...</p>}
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {data && (
        <>
          {data.cohorts.length ? (
            <form onSubmit={event => {
              event.preventDefault();
              void mutate(async () => {
                await createCampaignLink(Number(selected), name.trim());
                setName('');
              }, 'Campaign link created.');
            }}>
              <fieldset disabled={busy || loading} className="grid min-w-0 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.5fr_auto]">
                <label className="grid min-w-0 gap-1 text-xs font-semibold">Campaign name
                  <input className={control} required maxLength={120} placeholder="December newsletter"
                    value={name} onChange={event => setName(event.target.value)} />
                </label>
                <label className="grid min-w-0 gap-1 text-xs font-semibold">Cohort
                  <select className={control} required value={selected} onChange={event => setSelected(event.target.value)}>
                    <option value="">Select a cohort</option>
                    {data.cohorts.map(c => <option key={c.id} value={c.id}>{c.course_title} &middot; {c.cohort_title} ({c.start_date})</option>)}
                  </select>
                </label>
                <button className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
                  disabled={!name.trim() || !selected}>Create Campaign Link</button>
              </fieldset>
            </form>
          ) : <p>No active or upcoming cohorts with available seats.</p>}
          {!data.campaigns.length ? <p>No campaign links yet.</p> : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>{['Campaign and URL', 'Status', 'Clicks', 'Enrollments', 'Conversion', 'Actions'].map(label =>
                    <th className="p-3" key={label}>{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.campaigns.map(c => {
                    const active = c.status === 'active';
                    const url = new URL(c.path, window.location.origin).href;
                    return (
                      <tr key={c.id}>
                        <td className="min-w-56 max-w-sm space-y-1 p-3">
                          <p className="break-words font-bold text-slate-900">{c.campaign_name}</p>
                          <p>{c.course_title} &middot; {c.cohort_title}</p>
                          <p className="select-all break-all text-indigo-700">{url}</p>
                        </td>
                        <td className="p-3">
                          <span className={active && c.eligible ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
                            {!c.eligible ? 'Unavailable' : active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="p-3">{c.clicks}</td>
                        <td className="p-3">{c.enrollments ?? 'N/A'}</td>
                        <td className="p-3">{c.conversionRate === null ? 'N/A' : `${c.conversionRate}%`}</td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2 whitespace-nowrap font-semibold text-indigo-700">
                            <button type="button" disabled={!active || !c.eligible} className="disabled:opacity-40"
                              onClick={() => copy(url)}>Copy Link</button>
                            <button type="button" disabled={busy || loading || (!active && !c.eligible)} className="disabled:opacity-40"
                              onClick={() => mutate(() => setCampaignStatus(c.id, active ? 'inactive' : 'active'),
                                active ? 'Link deactivated.' : 'Link activated.')}>{active ? 'Deactivate' : 'Activate'}</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-slate-500">Clicks count visits, including repeat visits. Enrollment and conversion data are unavailable because checkout does not record campaign links.</p>
        </>
      )}
    </section>
  );
}
