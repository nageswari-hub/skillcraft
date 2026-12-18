import { useEffect, useState } from 'react';
import { fetchTaxProfile, saveTaxProfile, type TaxProfile } from '../api';

const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal';
const button = 'rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';

export function TaxProfileCard() {
  const [profile, setProfile] = useState<TaxProfile | null>();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetchTaxProfile(controller.signal)
      .then(data => { if (!controller.signal.aborted) setProfile(data.profile); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [retry]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? '').trim();
    const tax = value('taxRegistrationNumber');
    if (!value('legalEntityName') || value('billingAddress').length < 5 || value('country').length < 2) {
      setError('Enter the legal name, full billing address and country.');
      return;
    }
    if ((!profile || tax) && (!/^[a-zA-Z0-9][a-zA-Z0-9 .\/-]*$/.test(tax) || tax.replace(/[^a-zA-Z0-9]/g, '').length < 6)) {
      setError('Enter at least six letters or digits. Spaces, periods, hyphens and slashes are also allowed.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const result = await saveTaxProfile({
        legalEntityName: value('legalEntityName'),
        businessType: value('businessType') === 'business' ? 'business' : 'individual',
        billingAddress: value('billingAddress'),
        country: value('country'),
        invoiceEmail: value('invoiceEmail'),
        taxRegistrationNumber: tax || undefined,
      });
      setProfile(result.profile);
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-bold text-slate-900">Tax Compliance &amp; Legal Entity</h3>
        {profile !== undefined && (
          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${profile ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
            {profile ? 'Profile complete' : 'Profile incomplete'}
          </span>
        )}
        {!editing && profile !== undefined && (
          <button type="button" className={button + ' ml-auto'} onClick={() => { setSaved(false); setEditing(true); }}>
            {profile ? 'Edit profile' : 'Set up profile'}
          </button>
        )}
      </div>
      {profile === undefined && !error && <p role="status">Loading tax profile...</p>}
      {error && <p role="alert" className="text-rose-700">{error}{' '}
        {profile === undefined && <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button>}
      </p>}
      {saved && <p role="status" className="text-emerald-700">Tax and invoice profile saved.</p>}
      {editing ? (
        <form onSubmit={submit}>
          <fieldset disabled={saving} className="grid gap-4 text-xs font-semibold sm:grid-cols-2">
            <label>Legal entity name
              <input className={field} name="legalEntityName" required maxLength={200} defaultValue={profile?.legalEntityName} />
            </label>
            <label>Business type
              <select className={field} name="businessType" defaultValue={profile?.businessType ?? 'individual'}>
                <option value="individual">Individual</option>
                <option value="business">Business</option>
              </select>
            </label>
            <label className="sm:col-span-2">Billing address
              <textarea className={field} name="billingAddress" required minLength={5} maxLength={500} rows={3}
                defaultValue={profile?.billingAddress} />
            </label>
            <label>Country
              <input className={field} name="country" required minLength={2} maxLength={100} defaultValue={profile?.country} />
            </label>
            <label>Invoice email
              <input className={field} name="invoiceEmail" type="email" required maxLength={254} defaultValue={profile?.invoiceEmail} />
            </label>
            <label className="sm:col-span-2">Tax registration number
              <input className={field} name="taxRegistrationNumber" type="password" autoComplete="off"
                required={!profile} maxLength={64} />
              {profile && <span className="mt-1 block font-normal text-slate-500">Leave blank to keep {profile.maskedTaxNumber}.</span>}
            </label>
            <div className="flex items-center gap-4 sm:col-span-2">
              <button className={button}>{saving ? 'Saving...' : 'Save'}</button>
              <button type="button" onClick={() => { setEditing(false); setError(''); }}>Cancel</button>
            </div>
          </fieldset>
        </form>
      ) : profile ? (
        <dl className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          {[
            ['Legal entity', profile.legalEntityName],
            ['Business type', profile.businessType === 'business' ? 'Business' : 'Individual'],
            ['Billing address', profile.billingAddress],
            ['Country', profile.country],
            ['Tax registration', profile.maskedTaxNumber],
            ['Invoice email', profile.invoiceEmail],
          ].map(([label, text]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-semibold text-slate-500">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words">{text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className="text-xs text-slate-500">Profile completion means the required fields are saved. SkillCraft does not verify registration or file taxes here.</p>
    </section>
  );
}
