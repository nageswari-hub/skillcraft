import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { fetchStudentHealth } from './api';

export const StudentHealthBadge: React.FC = () => {
  const [healthy, setHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    fetchStudentHealth()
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
      <GraduationCap className="h-3.5 w-3.5" />
      {healthy === null ? 'Student API...' : healthy ? 'Student API Online' : 'Student API Offline'}
    </span>
  );
};
