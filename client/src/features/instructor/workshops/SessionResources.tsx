import { useEffect, useState } from 'react';
import { deleteResource, fetchResources, saveResource, type ResourceInput, type SessionResource } from '../api';

const labels = { recording: 'Recording URL', slides: 'PDF Slides' };

export function SessionResources({ sessionId }: { sessionId: number }) {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<SessionResource[]>();
  const [draft, setDraft] = useState<(ResourceInput & { id?: number })>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!expanded || items) return;
    const controller = new AbortController();
    setError('');
    fetchResources(sessionId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setItems(data.resources); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [expanded, items, sessionId, retry]);

  async function mutate(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function edit(input?: ResourceInput & { id?: number }) {
    setError('');
    setNotice('');
    setDraft(input);
  }

  return (
    <details className="mt-3 text-xs text-slate-700" onToggle={e => setExpanded(e.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold text-indigo-700">Resources</summary>
      <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        {notice && <p role="status" className="text-emerald-700">{notice}</p>}
        {!items ? (error ? <button type="button" onClick={() => setRetry(n => n + 1)}>Retry</button>
          : <p role="status">Loading resources...</p>) : (
          <>
            {!items.length && <p>No resources attached yet.</p>}
            {items.map(item => (
              <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-white p-2">
                <div className="mr-auto min-w-0">
                  <p className="break-words font-semibold">{item.title}</p>
                  <span className="text-slate-500">{labels[item.resource_type]}</span>
                </div>
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">View</a>
                <button type="button" disabled={busy || !!draft} onClick={() => edit(item)}>Edit</button>
                <button type="button" disabled={busy || !!draft} className="text-rose-700" onClick={() => {
                  if (!window.confirm(`Delete "${item.title}" from this session?`)) return;
                  void mutate(async () => {
                    await deleteResource(sessionId, item.id);
                    setItems(items.filter(row => row.id !== item.id));
                    setNotice('Resource deleted.');
                  });
                }}>Delete</button>
              </div>
            ))}
            {draft ? (
              <form className="space-y-2" onSubmit={event => {
                event.preventDefault();
                void mutate(async () => {
                  const { id, title, resource_type, url } = draft;
                  const { resource } = await saveResource(sessionId, { title, resource_type, url }, id);
                  setItems(id ? items.map(row => row.id === id ? resource : row) : [resource, ...items]);
                  setDraft(undefined);
                  setNotice(id ? 'Resource updated.' : 'Resource attached.');
                });
              }}>
                <h4 className="font-semibold">{draft.id ? 'Edit' : 'Attach'} {labels[draft.resource_type]}</h4>
                <label className="block">Title
                  <input required maxLength={200} disabled={busy} value={draft.title}
                    onChange={e => setDraft({ ...draft, title: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 p-2" />
                </label>
                <label className="block">{draft.resource_type === 'slides' ? 'PDF URL (.pdf)' : 'Recording URL'}
                  <input required type="url" maxLength={4096} disabled={busy} value={draft.url} placeholder="https://"
                    onChange={e => setDraft({ ...draft, url: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 p-2" />
                </label>
                <button disabled={busy} className="mr-3 rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white">
                  {busy ? 'Saving...' : 'Save'}
                </button>
                <button type="button" disabled={busy} onClick={() => edit()}>Cancel</button>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(['recording', 'slides'] as const).map(type => (
                  <button key={type} type="button" disabled={busy}
                    onClick={() => edit({ title: '', resource_type: type, url: '' })}
                    className="rounded-lg border border-indigo-200 bg-white px-3 py-2 font-semibold text-indigo-700">
                    Attach {labels[type]}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}
