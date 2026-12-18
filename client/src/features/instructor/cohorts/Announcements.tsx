import { useEffect, useState } from 'react';
import { Pin } from 'lucide-react';
import { formatDateTime } from '../../../lib/api';
import {
  type Announcement, type AnnouncementInput, deleteAnnouncement,
  editAnnouncement, fetchAnnouncements, postAnnouncement,
} from '../api';

interface Props {
  cohorts: Array<{ id: number; title: string; status: string }>;
}

const button = 'rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';
const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';

export function Announcements({ cohorts }: Props) {
  const [selected, setSelected] = useState<number>();
  const [posts, setPosts] = useState<Announcement[]>();
  const [draft, setDraft] = useState<(AnnouncementInput & { id?: number })>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const cohort = cohorts.find(c => c.id === selected) ?? cohorts.find(c => c.status === 'active') ?? cohorts[0];
  const id = cohort?.id;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setPosts(undefined);
    setError('');
    fetchAnnouncements(id, controller.signal)
      .then(data => { if (!controller.signal.aborted) setPosts(data.announcements); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [id, revision]);

  function compose(post?: Announcement) {
    setSelected(id);
    setDraft(post ?? { title: '', message: '', pinned: false });
    setError('');
    setNotice('');
  }

  async function mutate(operation: () => Promise<unknown>, success: string) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await operation();
      setDraft(undefined);
      setNotice(success);
      setPosts(undefined);
      setRevision(n => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="mr-auto font-bold uppercase text-slate-500">Announcements</h4>
        {cohort && (
          <>
            <select aria-label="Announcement cohort" value={id} disabled={busy || !!draft}
              className="max-w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              onChange={e => { setSelected(Number(e.target.value)); setPosts(undefined); setNotice(''); }}>
              {cohorts.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            {!draft && <button type="button" className={button} disabled={busy || !posts}
              onClick={() => compose()}>Post Cohort Update</button>}
          </>
        )}
      </div>
      {draft && (
        <form className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" onSubmit={event => {
          event.preventDefault();
          const { title, message, pinned } = draft;
          const input = { title, message, pinned };
          const postId = draft.id;
          if (postId) void mutate(() => editAnnouncement(id, postId, input), 'Announcement updated.');
          else void mutate(() => postAnnouncement(id, input), 'Cohort update posted.');
        }}>
          <h5 className="font-bold text-slate-900">{draft.id ? 'Edit announcement' : 'Post Cohort Update'}</h5>
          <fieldset disabled={busy} className="space-y-3">
            <label className="block">Title
              <input className={field} required maxLength={160} value={draft.title}
                onChange={e => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label className="block">Message
              <textarea className={field} required rows={4} maxLength={5000} value={draft.message}
                onChange={e => setDraft({ ...draft, message: e.target.value })} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.pinned} className="accent-indigo-600"
                onChange={e => setDraft({ ...draft, pinned: e.target.checked })} />
              Pin to top
            </label>
            <div className="flex items-center gap-3">
              <button className={button} disabled={!draft.title.trim() || !draft.message.trim()}>
                {busy ? 'Saving...' : draft.id ? 'Save changes' : 'Post update'}
              </button>
              <button type="button" onClick={() => { setDraft(undefined); setError(''); }}>Cancel</button>
            </div>
          </fieldset>
        </form>
      )}
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-rose-700">{error}{' '}
        {!posts && <button type="button" className="underline" onClick={() => setRevision(n => n + 1)}>Retry</button>}
      </p>}
      {!cohort ? <p>Add a cohort to post updates.</p> : !posts ? (
        !error && <p role="status">Loading announcements...</p>
      ) : !posts.length ? <p>No announcements for this cohort yet.</p> : (
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {posts.map(post => (
            <article key={post.id} className={`space-y-2 rounded-xl border p-3 ${post.pinned ? 'border-indigo-200 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
              <div className="flex flex-wrap items-center gap-2">
                {post.pinned && <span className="inline-flex items-center gap-1 font-semibold text-indigo-700"><Pin size={13} />Pinned</span>}
                <h5 className="mr-auto min-w-0 break-words text-sm font-bold text-slate-900">{post.title}</h5>
                <time dateTime={post.created_at}>{formatDateTime(post.created_at)}</time>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{post.message}</p>
              <fieldset disabled={busy || !!draft} className="flex gap-4 font-semibold text-indigo-700 disabled:opacity-50">
                <button type="button" onClick={() => compose(post)}>Edit</button>
                <button type="button" onClick={() => mutate(() => editAnnouncement(id, post.id, { pinned: !post.pinned }),
                  post.pinned ? 'Announcement unpinned.' : 'Announcement pinned.')}>{post.pinned ? 'Unpin' : 'Pin'}</button>
                <button type="button" className="text-rose-700" onClick={() => {
                  if (window.confirm(`Delete "${post.title}" from this cohort?`)) {
                    void mutate(() => deleteAnnouncement(id, post.id), 'Announcement deleted.');
                  }
                }}>Delete</button>
              </fieldset>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
