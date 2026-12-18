import React, { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { formatUSD } from '../../lib/api';
import { fetchGuardrails, saveGuardrails } from './api';

export const GuardrailsPanel: React.FC = () => {
  const [form, setForm] = useState({
    min_price_dollars: 49,
    max_price_dollars: 2500,
    min_capacity: 10,
    max_capacity: 100,
    max_discount_percent: 50,
  });
  const [violations, setViolations] = useState<
    Array<{ cohort_id: number; cohort_title: string; course_title: string; price_cents: number; capacity: number }>
  >([]);
  const [saved, setSaved] = useState(false);

  const load = async () => {
    const res = await fetchGuardrails();
    setForm({
      min_price_dollars: Math.round(res.guardrails.min_price_cents / 100),
      max_price_dollars: Math.round(res.guardrails.max_price_cents / 100),
      min_capacity: res.guardrails.min_capacity,
      max_capacity: res.guardrails.max_capacity,
      max_discount_percent: res.guardrails.max_discount_percent,
    });
    setViolations(res.violations);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveGuardrails(form);
    setSaved(true);
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Shield className="h-4 w-4 text-indigo-600" />
          Tuition & Capacity Guardrail Rules
        </h3>
        {saved && <span className="text-xs font-semibold text-emerald-700">Rules saved</span>}
      </div>

      <form onSubmit={handleSave} className="grid sm:grid-cols-6 gap-2 text-xs">
        <label className="space-y-1">
          <span className="text-slate-500">Min Price ($)</span>
          <input
            type="number"
            value={form.min_price_dollars}
            onChange={(e) => setForm({ ...form, min_price_dollars: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Max Price ($)</span>
          <input
            type="number"
            value={form.max_price_dollars}
            onChange={(e) => setForm({ ...form, max_price_dollars: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Min Seats</span>
          <input
            type="number"
            value={form.min_capacity}
            onChange={(e) => setForm({ ...form, min_capacity: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Max Seats</span>
          <input
            type="number"
            value={form.max_capacity}
            onChange={(e) => setForm({ ...form, max_capacity: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </label>
        <label className="space-y-1">
          <span className="text-slate-500">Max Promo %</span>
          <input
            type="number"
            value={form.max_discount_percent}
            onChange={(e) => setForm({ ...form, max_discount_percent: Number(e.target.value) })}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
          >
            Save Rules
          </button>
        </div>
      </form>

      {violations.length > 0 ? (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          <strong>{violations.length} cohort(s) outside current guardrails: </strong>
          {violations.map((v) => `${v.cohort_title} (${formatUSD(v.price_cents)}, ${v.capacity} seats)`).join(' · ')}
        </div>
      ) : (
        <div className="text-xs text-emerald-700 font-medium">✓ All cohorts comply with active guardrails.</div>
      )}
    </div>
  );
};
