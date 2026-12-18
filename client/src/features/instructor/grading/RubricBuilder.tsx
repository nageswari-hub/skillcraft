import { useState } from 'react';
import { deleteRubric, fetchRubric, saveRubric, type RubricCriterion } from '../api';

const totalWeight = (rows: RubricCriterion[]) =>
  rows.reduce((sum, row) => sum + Math.round(row.weight * 100), 0) / 100;

export function rubricError(rows: RubricCriterion[]) {
  if (rows.some(row => !row.criteria.trim() || row.weight <= 0 || row.max_pts <= 0)) {
    return 'Enter a name, positive weight and positive maximum points for every criterion.';
  }
  return totalWeight(rows) === 100 ? '' : 'Weights must total 100% to save the rubric.';
}

const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';

interface Props {
  rows: RubricCriterion[];
  onChange: (rows: RubricCriterion[]) => void;
}

export function RubricFields({ rows, onChange }: Props) {
  const update = (index: number, change: Partial<RubricCriterion>) =>
    onChange(rows.map((row, i) => i === index ? { ...row, ...change } : row));
  const points = rows.reduce((sum, row) => sum + row.max_pts, 0);
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold uppercase text-slate-500">Rubric Builder</h4>
        <button type="button" className="font-semibold text-indigo-700" onClick={() =>
          onChange([...rows, { criteria: '', description: '', weight: 0, max_pts: 0 }])}>+ Add criterion</button>
      </div>
      {rows.map((row, i) => (
        <div key={row.id ?? `new-${i}`} className="grid grid-cols-2 items-end gap-2 md:grid-cols-8">
          <label className="col-span-2">Criterion name
            <input className={field} required maxLength={160} value={row.criteria}
              onChange={e => update(i, { criteria: e.target.value })} />
          </label>
          <label className="col-span-2 md:col-span-3">Description
            <input className={field} maxLength={2000} value={row.description}
              onChange={e => update(i, { description: e.target.value })} />
          </label>
          <label>Weight (%)
            <input className={field} type="number" required min="0.01" max="100" step="0.01" value={row.weight || ''}
              onChange={e => update(i, { weight: Number(e.target.value) })} />
          </label>
          <label>Max points
            <input className={field} type="number" required min="0" step="any" value={row.max_pts || ''}
              onChange={e => update(i, { max_pts: Number(e.target.value) })} />
          </label>
          <button className="py-2 font-semibold text-rose-700" type="button"
            onClick={() => onChange(rows.filter((_, j) => i !== j))}>Remove</button>
        </div>
      ))}
      {rows.length > 0 && (
        <div aria-live="polite">
          <p className="font-semibold">Total weight: {totalWeight(rows)}% &middot; Maximum score: {Number(points.toFixed(6))} points</p>
          {rubricError(rows) && <p className="mt-1 text-amber-800">{rubricError(rows)}</p>}
        </div>
      )}
    </div>
  );
}

export function AssignmentRubric({ assignmentId }: { assignmentId: number }) {
  const [rows, setRows] = useState<RubricCriterion[]>();
  const [existing, setExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(action: 'open' | 'save' | 'delete') {
    if (action === 'delete' && !window.confirm('Delete the entire rubric for this assignment?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'open') {
        const data = await fetchRubric(assignmentId);
        setRows(data.criteria);
        setExisting(data.criteria.length > 0);
      } else {
        if (action === 'delete') await deleteRubric(assignmentId);
        else if (rows) await saveRubric(assignmentId, rows, existing);
        setRows(undefined);
        setNotice(action === 'delete' ? 'Rubric deleted.' : 'Rubric saved.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 text-xs">
      {rows ? (
        <form onSubmit={e => { e.preventDefault(); void run('save'); }}>
          <fieldset disabled={busy} className="space-y-3">
            <RubricFields rows={rows} onChange={setRows} />
            <div className="flex items-center gap-3">
              <button className={button} disabled={!!rubricError(rows)}>Save Rubric</button>
              <button type="button" onClick={() => { setRows(undefined); setError(''); }}>Cancel</button>
              {existing && <button type="button" className="ml-auto text-rose-700" onClick={() => run('delete')}>Delete rubric</button>}
            </div>
          </fieldset>
        </form>
      ) : (
        <button type="button" disabled={busy} className="font-semibold text-indigo-700" onClick={() => run('open')}>
          {busy ? 'Loading...' : 'Open Rubric Builder'}
        </button>
      )}
      {notice && <p role="status" className="text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
    </div>
  );
}
