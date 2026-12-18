import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '../../../lib/api';
import { fetchPayoutMethods, updatePayoutMethod, type PayoutMethod, type PayoutSetting } from '../api';

const names = { ach: 'Bank Transfer (ACH)', stripe: 'Stripe Connect' };
const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';

export function PayoutMethodSettings({ onPreferred }: { onPreferred: (label: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [methods, setMethods] = useState<PayoutSetting[]>();
  const [editing, setEditing] = useState<PayoutMethod>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const preferred = methods?.find(row => row.preferred);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetchPayoutMethods(controller.signal)
      .then(data => { if (!controller.signal.aborted) setMethods(data.methods); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (methods) onPreferred(preferred ? names[preferred.method] : names.ach);
    return () => onPreferred('');
  }, [methods, preferred, onPreferred]);

  function edit(method?: PayoutMethod) {
    setNotice('');
    setError('');
    setEditing(method);
  }

  async function save(change: Parameters<typeof updatePayoutMethod>[0]) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await updatePayoutMethod(change);
      setMethods(data.methods);
      setEditing(undefined);
      setNotice('preferred' in change ? 'Preferred method updated.' : 'Configuration saved. Provider verification is still required.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function configure(event: React.FormEvent<HTMLFormElement>, method: PayoutMethod) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const providerReference = String(fields.get('reference')).trim();
    const prefix = method === 'ach' ? 'ba_' : 'acct_';
    const suffix = providerReference.slice(prefix.length);
    if (!providerReference.startsWith(prefix) || !/^[a-zA-Z0-9]{8,64}$/.test(suffix) || !/[a-zA-Z]/.test(suffix)) {
      setError(`Enter a provider-issued ID starting with ${prefix}. Do not enter credentials.`);
      return;
    }
    if (method === 'ach') {
      const last4 = String(fields.get('last4'));
      if (!/^\d{4}$/.test(last4)) {
        setError('Enter only the final four digits of the bank account.');
        return;
      }
      void save({ method, providerReference, last4 });
    } else {
      void save({ method, providerReference });
    }
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
      <div>
        <h3 className="font-bold text-slate-900">Payout Method Settings</h3>
        <p className="mt-1 text-xs text-slate-600">
          {preferred ? `${names[preferred.method]} · ${preferred.maskedAccount} · ${preferred.verificationStatus}`
            : methods ? 'No preference set. Payout requests default to ACH.' : error || 'Loading payout methods...'}
        </p>
      </div>
      <button type="button" className={button} onClick={() => dialog.current?.showModal()}>Payout Method Settings</button>
      <dialog ref={dialog} aria-label="Payout Method Settings" onCancel={e => { if (busy) e.preventDefault(); }}
        onClose={() => { if (methods) edit(); }}
        className="m-auto max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 text-slate-700 shadow-xl backdrop:bg-slate-900/40">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-slate-900">Payout Method Settings</h3>
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p className="text-xs">Use provider-issued IDs only. Never enter a full bank account number, routing number, password or API key. Saving a method does not verify it or transfer funds.</p>
        {!methods && !error && <p role="status">Loading payout methods...</p>}
        {methods && (['ach', 'stripe'] as const).map(method => {
          const setting = methods.find(row => row.method === method);
          return (
            <div key={method} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-semibold text-slate-900">{names[method]}</h4>
                {setting?.preferred && <span className="rounded-full bg-indigo-100 px-2 py-1 text-xs font-semibold text-indigo-800">Preferred</span>}
              </div>
              {setting ? (
                <div className="text-xs">
                  <span className="font-mono">{setting.maskedAccount}</span> &middot; <span className="capitalize">{setting.verificationStatus}</span>
                  <p className="mt-1 text-slate-500">Updated {formatDateTime(setting.updatedAt.replace(' ', 'T') + 'Z')}</p>
                </div>
              ) : <p className="text-xs text-slate-500">Not configured</p>}
              {editing === method ? (
                <form autoComplete="off" onSubmit={event => configure(event, method)}>
                  <fieldset disabled={busy} className="space-y-3 text-xs">
                    <label className="block">{method === 'ach' ? 'Provider bank account ID (ba_)' : 'Stripe connected account ID (acct_)'}
                      <input name="reference" className={field} required autoComplete="off" spellCheck={false} />
                    </label>
                    {method === 'ach' && (
                      <label className="block">Account ending digits
                        <input name="last4" className={field} inputMode="numeric" required maxLength={4} placeholder="Last four only" autoComplete="off" />
                      </label>
                    )}
                    <div className="flex items-center gap-3">
                      <button className={button}>{busy ? 'Saving...' : 'Save method'}</button>
                      <button type="button" onClick={() => edit()}>Cancel</button>
                    </div>
                  </fieldset>
                </form>
              ) : (
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <button type="button" className={button} disabled={busy || !!editing} onClick={() => edit(method)}>
                    {setting ? 'Update' : 'Configure'}
                  </button>
                  {setting && !setting.preferred && (
                    <button type="button" className="text-indigo-700 disabled:opacity-50" disabled={busy || !!editing}
                      onClick={() => save({ method, preferred: true })}>Set as Preferred</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {notice && <p role="status" className="text-emerald-700">{notice}</p>}
        {error && <p role="alert" className="text-rose-700">{error}{' '}
          {!methods && <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button>}
        </p>}
      </dialog>
    </section>
  );
}
