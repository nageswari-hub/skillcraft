import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

const path = '/api/instructor/profile';
const links = [
  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/in/your-name'],
  ['github', 'GitHub', 'https://github.com/username'],
  ['portfolio', 'Portfolio', 'https://example.com'],
] as const;
const fields = [
  ['headline', 'Professional headline', 150, 1],
  ['bio', 'Biography', 2000, 5],
  ['expertise', 'Expertise', 500, 2],
  ['qualifications', 'Qualifications', 1000, 3],
] as const;
type Profile = Record<typeof fields[number][0] | typeof links[number][0], string> & { certifications: string[] };
type PublicCard = Profile & { name: string };
const input = 'mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal';

export function InstructorProfile() {
  const [saved, setSaved] = useState<PublicCard>();
  const [draft, setDraft] = useState<Profile>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  function restore(card: PublicCard) {
    const { name, ...values } = card;
    setSaved(card);
    setDraft(values);
    setError('');
    setNotice('');
  }

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<PublicCard>(path, { signal: controller.signal })
      .then(card => { if (!controller.signal.aborted) restore(card); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [revision]);

  if (!draft || !saved) return error
    ? <p role="alert" className="text-rose-700">{error} <button className="underline" onClick={() => {
        setError(''); setRevision(n => n + 1);
      }}>Retry</button></p>
    : <p role="status">Loading instructor profile...</p>;

  function update(change: Partial<Profile>) {
    setDraft(current => current && { ...current, ...change });
    setNotice('');
    setError('');
  }

  async function save(values: Profile) {
    setError('');
    setNotice('');
    if (values.certifications.some(item => !item.trim())) {
      setError('Enter a name for each credential or remove empty entries.');
      return;
    }
    setSaving(true);
    try {
      restore(await apiFetch<PublicCard>(path, { method: 'PUT', body: JSON.stringify(values) }));
      setNotice('Profile saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid items-start gap-6 text-sm text-slate-700 lg:grid-cols-2">
      <form className="rounded-2xl border border-slate-200 bg-white p-6"
        onSubmit={event => { event.preventDefault(); void save(draft); }}>
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Instructor Profile</h2>
          {fields.map(([key, label, limit, rows]) => (
            <label key={key} className="block font-medium">{label}
              <textarea className={input} rows={rows} maxLength={limit} value={draft[key]}
                onChange={e => update({ [key]: e.target.value })} />
            </label>
          ))}
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Certifications &amp; credentials</h3>
            <button type="button" className="font-semibold text-indigo-700 disabled:opacity-50"
              disabled={draft.certifications.length >= 20}
              onClick={() => update({ certifications: [...draft.certifications, ''] })}>+ Add credential</button>
          </div>
          {draft.certifications.map((item, i) => (
            <div key={i} className="flex items-center gap-3">
              <input className={input} aria-label={'Credential ' + (i + 1)} placeholder="Credential and issuer"
                value={item} maxLength={160} required onChange={e => update({
                  certifications: draft.certifications.map((text, index) => index === i ? e.target.value : text),
                })} />
              <button type="button" className="text-rose-700" onClick={() =>
                update({ certifications: draft.certifications.filter((_, index) => index !== i) })}>Remove</button>
            </div>
          ))}
          {links.map(([key, label, placeholder]) => (
            <label key={key} className="block font-medium">{label}
              <input type="url" className={input} placeholder={placeholder} maxLength={2048}
                value={draft[key]} onChange={e => update({ [key]: e.target.value })} />
            </label>
          ))}
          {error && <p role="alert" className="text-rose-700">{error}</p>}
          {notice && <p role="status" className="text-emerald-700">{notice}</p>}
          <div className="flex items-center gap-4">
            <button className="rounded-xl bg-indigo-600 px-5 py-2 font-semibold text-white disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
            <button type="button" onClick={() => restore(saved)}>Cancel</button>
          </div>
        </fieldset>
      </form>
      <aside className="min-w-0 space-y-4 break-words rounded-2xl border border-slate-200 bg-white p-6 lg:sticky lg:top-6">
        <h2 className="text-xs font-bold uppercase tracking-wide text-indigo-600">Public profile preview</h2>
        <div>
          <h3 className="text-xl font-bold text-slate-900">{saved.name}</h3>
          <p className="font-medium text-indigo-700">{draft.headline}</p>
        </div>
        {fields.slice(1).map(([key, label]) => draft[key] && (
          <div key={key}><h4 className="font-semibold">{label}</h4>
            <p className="whitespace-pre-wrap">{draft[key]}</p></div>
        ))}
        {draft.certifications.some(item => item.trim()) && <div>
          <h4 className="font-semibold">Credentials (self-reported)</h4>
          <ul className="list-disc pl-5">{draft.certifications.map((item, i) => item.trim() && <li key={i}>{item}</li>)}</ul>
        </div>}
        <div className="flex flex-wrap gap-4">
          {links.map(([key, label]) => /^https?:\/\//i.test(draft[key]) &&
            <a key={key} href={draft[key]} target="_blank" rel="noopener noreferrer" className="font-semibold text-indigo-700 underline">{label}</a>)}
        </div>
      </aside>
    </div>
  );
}
