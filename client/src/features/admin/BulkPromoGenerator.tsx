import React, { useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import { generateBulkPromos } from './api';

interface Props {
  onCreated: () => Promise<void>;
}

export const BulkPromoGenerator: React.FC<Props> = ({ onCreated }) => {
  const [form, setForm] = useState({
    prefix: 'PARTNER',
    count: 5,
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: 20,
    max_uses: 1,
    expires_at: '2027-06-01',
  });
  const [result, setResult] = useState<{ codes: string[]; csv: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await generateBulkPromos(form);
    setResult(res);
    await onCreated();
  };

  const downloadCsv = () => {
    if (!result) return;
    const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillcraft-promos-${form.prefix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          Bulk Promo Code Batch Generator
        </h3>
        {result && (
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Download CSV ({result.codes.length})
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid sm:grid-cols-6 gap-2">
        <input
          required
          placeholder="Prefix"
          value={form.prefix}
          onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })}
          className="px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs uppercase"
        />
        <input
          type="number"
          min={1}
          max={50}
          value={form.count}
          onChange={(e) => setForm({ ...form, count: Number(e.target.value) })}
          placeholder="Count"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <select
          value={form.discount_type}
          onChange={(e) => setForm({ ...form, discount_type: e.target.value as 'percent' | 'fixed' })}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        >
          <option value="percent">% Off</option>
          <option value="fixed">$ USD Off</option>
        </select>
        <input
          type="number"
          min={1}
          value={form.discount_value}
          onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })}
          placeholder="Discount"
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <input
          type="date"
          value={form.expires_at}
          onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          Generate Batch
        </button>
      </form>

      {result && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {result.codes.map((c) => (
            <span key={c} className="font-mono text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
