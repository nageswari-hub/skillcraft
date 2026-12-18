import React, { useEffect, useState } from 'react';
import { Megaphone, Trash2 } from 'lucide-react';
import { createBanner, deleteBanner, fetchBanners, PlatformBanner, toggleBanner } from './api';

export const BannersPanel: React.FC = () => {
  const [banners, setBanners] = useState<PlatformBanner[]>([]);
  const [form, setForm] = useState({
    title: '',
    message: '',
    severity: 'info' as 'info' | 'warning' | 'maintenance',
    cta_label: '',
  });

  const load = async () => {
    const res = await fetchBanners();
    setBanners(res.banners);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await createBanner(form);
    setForm({ title: '', message: '', severity: 'info', cta_label: '' });
    await load();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-indigo-600" />
        Global Platform Announcements & Banners
      </h3>

      <form onSubmit={handleCreate} className="grid sm:grid-cols-5 gap-2">
        <input
          required
          placeholder="Banner Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <input
          required
          placeholder="Announcement message..."
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />
        <select
          value={form.severity}
          onChange={(e) => setForm({ ...form, severity: e.target.value as 'info' | 'warning' | 'maintenance' })}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
        >
          <option value="info">Info</option>
          <option value="warning">Warning</option>
          <option value="maintenance">Maintenance</option>
        </select>
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
        >
          Publish Banner
        </button>
      </form>

      <div className="space-y-2">
        {banners.map((b) => (
          <div
            key={b.id}
            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              b.severity === 'maintenance'
                ? 'bg-rose-50 border-rose-200'
                : b.severity === 'warning'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-indigo-50 border-indigo-200'
            } ${!b.active ? 'opacity-55' : ''}`}
          >
            <div>
              <div className="font-bold text-slate-900">
                [{b.severity.toUpperCase()}] {b.title}
              </div>
              <div className="text-slate-700">{b.message}</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleBanner(b.id).then(load)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-semibold cursor-pointer"
              >
                {b.active ? 'Pause' : 'Activate'}
              </button>
              <button
                type="button"
                onClick={() => void deleteBanner(b.id).then(load)}
                className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
