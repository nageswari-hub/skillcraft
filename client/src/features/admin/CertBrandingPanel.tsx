import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { CertBranding, fetchCertBranding, saveCertBranding } from './api';

export const CertBrandingPanel: React.FC = () => {
  const [form, setForm] = useState<CertBranding | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchCertBranding().then((res) => setForm(res.branding));
  }, []);

  if (!form) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await saveCertBranding(form);
    setForm(res.branding);
    setSavedMsg('Saved template branding');
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Award className="h-4 w-4 text-indigo-600" />
          Certificate Branding & Seal Settings
        </h3>
        {savedMsg && <span className="text-xs font-semibold text-emerald-700">{savedMsg}</span>}
      </div>

      <form onSubmit={handleSave} className="grid lg:grid-cols-3 gap-4 items-center">
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-3">
          <input
            required
            placeholder="Issuer Title"
            value={form.issuer_title}
            onChange={(e) => setForm({ ...form, issuer_title: e.target.value })}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
          <input
            required
            placeholder="Signatory Name"
            value={form.signatory_name}
            onChange={(e) => setForm({ ...form, signatory_name: e.target.value })}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
          <input
            required
            placeholder="Signatory Role"
            value={form.signatory_role}
            onChange={(e) => setForm({ ...form, signatory_role: e.target.value })}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
          <input
            required
            placeholder="Seal Text"
            value={form.seal_text}
            onChange={(e) => setForm({ ...form, seal_text: e.target.value })}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
          <div className="flex gap-2 items-center">
            <input
              type="color"
              value={form.accent_hex}
              onChange={(e) => setForm({ ...form, accent_hex: e.target.value })}
              className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
            />
            <button
              type="submit"
              className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Save Branding
            </button>
          </div>
        </div>

        <div
          className="rounded-xl p-4 border-2 bg-slate-50 text-center space-y-1"
          style={{ borderColor: form.accent_hex }}
        >
          <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: form.accent_hex }}>
            {form.issuer_title}
          </div>
          <div className="text-xs font-bold text-slate-900 pt-1">{form.seal_text}</div>
          <div className="text-[11px] text-slate-600 pt-2">
            Signed: <strong>{form.signatory_name}</strong> · {form.signatory_role}
          </div>
        </div>
      </form>
    </div>
  );
};
