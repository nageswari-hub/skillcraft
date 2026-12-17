import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface StudentTabItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

interface StudentTabShellProps<T extends string> {
  tabs: StudentTabItem<T>[];
  activeTab: T;
  onTabChange: (tab: T) => void;
  children: React.ReactNode;
}

/**
 * Modular tab shell for the Student Learning Dashboard.
 * Provides consistent sub-navigation and content container for student feature tabs.
 */
export function StudentTabShell<T extends string>({
  tabs,
  activeTab,
  onTabChange,
  children,
}: StudentTabShellProps<T>) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => onTabChange(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}
