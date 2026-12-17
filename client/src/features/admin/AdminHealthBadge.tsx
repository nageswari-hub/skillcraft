import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { fetchAdminHealth } from './api';

export const AdminHealthBadge: React.FC = () => {
  const [healthy, setHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    fetchAdminHealth()
      .then((res) => setHealthy(res.ok))
      .catch(() => setHealthy(false));
  }, []);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
        healthy === null
          ? 'bg-slate-100 text-slate-600 border-slate-200'
          : healthy
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-rose-50 text-rose-700 border-rose-200'
      }`}
    >
      <ShieldCheck className="h-3.5 w-3.5" />
      {healthy === null ? 'Admin API...' : healthy ? 'Admin API Online' : 'Admin API Offline'}
    </span>
  );
};
