import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { SyllabusEditor } from './SyllabusEditor';

const labels = { grading: 'Grading', attendance: 'Attendance', management: 'Course management' };
const keys = Object.keys(labels) as Array<keyof typeof labels>;
type Member = {
  id: number; course_id: number; name: string; email?: string; title?: string;
  assigned_role: string; invitation_status: 'pending' | 'accepted';
  permissions: Record<keyof typeof labels, boolean>;
};
const endpoint = (id: number) => `/api/instructor/courses/${id}/teaching-assistants`;
const button = 'rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white disabled:opacity-50';
const field = 'mt-1 block w-full rounded-lg border border-slate-300 p-2';

export function TeachingAssistants({ courseId }: { courseId?: number }) {
  const path = courseId ? endpoint(courseId) : '/api/instructor/teaching-invitations';
  const [members, setMembers] = useState<Member[]>();
  const [editing, setEditing] = useState<Member>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setMembers(undefined);
    setError('');
    apiFetch<Member[]>(path, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setMembers(rows); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [path, revision]);

  async function change(url: string, method: string, message: string, body?: unknown) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch(url, { method, body: JSON.stringify(body) });
      dialog.current?.close();
      setNotice(message);
      setRevision(n => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function open(member?: Member) {
    setError('');
    setNotice('');
    setEditing(member);
    dialog.current?.showModal();
  }

  if (!courseId && !members?.length && !error && !notice) return null;
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold">{courseId ? 'Teaching Assistants' : 'Teaching invitations & shared courses'}</h4>
        {courseId && <button type="button" className={button} disabled={busy} onClick={() => open()}>Invite Member</button>}
      </div>
      {!members && !error && <p role="status">Loading members...</p>}
      {members?.length === 0 && <p>No members or invitations yet.</p>}
      {members?.map(member => {
        const url = endpoint(member.course_id) + '/' + member.id;
        const pending = member.invitation_status === 'pending';
        return <div key={member.id} className="space-y-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="mr-auto">
              <strong>{member.title || member.name}</strong> &middot; {member.email || member.name}
              <p className="text-xs text-slate-500">{member.assigned_role} &middot; {keys.filter(k => member.permissions[k]).map(k => labels[k]).join(', ') || 'No permissions'}</p>
            </div>
            <span className="rounded-full bg-indigo-50 px-2 py-1 text-xs capitalize text-indigo-800">{member.invitation_status}</span>
            {courseId ? <>
              <button type="button" disabled={busy} className="font-semibold text-indigo-700" onClick={() => open(member)}>Edit Permissions</button>
              <button type="button" disabled={busy} className="text-red-700" onClick={() => {
                if (window.confirm('Remove ' + member.name + ' and revoke course access immediately?'))
                  void change(url, 'DELETE', 'Member removed and access revoked.');
              }}>Remove Member</button>
            </> : pending && <>
              <button type="button" disabled={busy} className={button} onClick={() => change(url + '/respond', 'PATCH', 'Invitation accepted.', { accept: true })}>Accept</button>
              <button type="button" disabled={busy} onClick={() => change(url + '/respond', 'PATCH', 'Invitation declined.', { accept: false })}>Decline</button>
            </>}
          </div>
          {!courseId && !pending && member.permissions.management && <SyllabusEditor courseId={member.course_id} />}
        </div>;
      })}
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-red-700">{error} <button type="button" onClick={() => setRevision(n => n + 1)}>Refresh</button></p>}
      <dialog ref={dialog} aria-label="Teaching team settings" onCancel={e => { if (busy) e.preventDefault(); }}
        onClose={event => { event.currentTarget.querySelector('form')?.reset(); setEditing(undefined); setError(''); }}
        className="m-auto w-full max-w-md rounded-2xl p-6 text-slate-700 shadow-xl backdrop:bg-slate-900/50">
        <form key={editing?.id ?? 'invite'} className="space-y-4" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const settings = {
            assigned_role: data.get('role'),
            permissions: Object.fromEntries(keys.map(k => [k, data.has(k)])),
          };
          if (editing) void change(path + '/' + editing.id, 'PATCH', 'Permissions updated.', settings);
          else void change(path, 'POST', 'In-app invitation created.', { ...settings, email: data.get('email') });
        }}>
          <h3 className="text-lg font-bold">{editing ? 'Edit Permissions for ' + editing.name : 'Invite Member'}</h3>
          {!editing && <label className="block">Instructor email
            <input required type="email" name="email" maxLength={254} className={field} />
            <span className="text-xs text-slate-500">Existing instructors receive an in-app invitation only.</span>
          </label>}
          <label className="block">Role
            <select name="role" defaultValue={editing?.assigned_role} className={field}>
              <option>Teaching Assistant</option><option>Co-Instructor</option>
            </select>
          </label>
          <fieldset className="space-y-2">
            <legend className="font-semibold">Course permissions</legend>
            {keys.map(k => <label key={k} className="block">
              <input type="checkbox" name={k} defaultChecked={editing?.permissions[k] ?? false} /> {labels[k]}
            </label>)}
          </fieldset>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex justify-end gap-4">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button className={button} disabled={busy}>{busy ? 'Saving...' : editing ? 'Save Permissions' : 'Invite Member'}</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
