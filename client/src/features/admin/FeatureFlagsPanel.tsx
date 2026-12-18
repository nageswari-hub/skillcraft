import React, { useEffect, useState } from 'react';
import { ToggleRight } from 'lucide-react';
import { FeatureFlag, fetchFeatureFlags, toggleFeatureFlag } from './api';

export const FeatureFlagsPanel: React.FC = () => {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);

  const load = async () => {
    const res = await fetchFeatureFlags();
    setFlags(res.flags);
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
        <ToggleRight className="h-4 w-4 text-indigo-600" />
        Feature Flags Console
      </h3>

      <div className="divide-y divide-slate-100">
        {flags.map((f) => (
          <div key={f.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900">{f.label}</span>
                <code className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                  {f.flag_key}
                </code>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{f.description}</div>
            </div>
            <button
              type="button"
              onClick={() => void toggleFeatureFlag(f.id).then(load)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                f.enabled
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {f.enabled ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
