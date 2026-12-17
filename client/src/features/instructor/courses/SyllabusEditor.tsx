import { useState } from 'react';
import { type CourseMeta, fetchCourseMeta, saveCourseMeta } from '../api';

const fields = [
  ['syllabus', 'Syllabus', 20000],
  ['learning_outcomes', 'Learning outcomes', 5000],
  ['prerequisites', 'Prerequisites', 5000],
] as const;

export function SyllabusEditor({ courseId }: { courseId: number }) {
  const [draft, setDraft] = useState<CourseMeta | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function editOrSave() {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      if (draft) {
        await saveCourseMeta(courseId, draft);
        setDraft(null);
        setSaved(true);
      } else {
        setDraft(await fetchCourseMeta(courseId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not access the syllabus.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase text-slate-500">Syllabus &amp; Prerequisites</h4>
        {!draft && (
          <button type="button" disabled={busy} onClick={editOrSave}
            className="text-sm font-semibold text-indigo-700 hover:underline">
            {busy ? 'Loading...' : 'Edit'}
          </button>
        )}
      </div>
      {draft && (
        <>
          {fields.map(([key, label, limit]) => (
            <label key={key} className="block text-sm font-medium text-slate-700">
              {label}
              <textarea
                className="mt-1 block w-full rounded-lg border border-slate-200 bg-white p-3 font-normal focus:border-indigo-500"
                rows={key === 'syllabus' ? 6 : 3}
                maxLength={limit}
                disabled={busy}
                value={draft[key]}
                onChange={e => setDraft({ ...draft, [key]: e.target.value })}
              />
            </label>
          ))}
          <div className="flex gap-3 text-sm font-semibold">
            <button type="button" disabled={busy} onClick={editOrSave}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700 disabled:opacity-60">
              {busy ? 'Saving...' : 'Save'}
            </button>
            <button type="button" disabled={busy} className="text-slate-600"
              onClick={() => { setDraft(null); setError(''); }}>
              Cancel
            </button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {saved && <p role="status" className="text-sm text-emerald-700">Course syllabus saved.</p>}
    </section>
  );
}
