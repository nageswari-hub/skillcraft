import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  GraduationCap,
  Presentation,
  ShieldCheck,
  BarChart3,
  QrCode,
  Sparkles,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { User } from '../lib/api';

interface LayoutProps {
  user: User | null;
  onSwitchDemoRole: (role: 'student' | 'instructor' | 'admin') => Promise<void>;
  onLogout: () => void;
  onOpenAuth: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  user,
  onSwitchDemoRole,
  onLogout,
  onOpenAuth,
  children,
}) => {
  const navigate = useNavigate();

  const handleRoleQuickSwitch = async (role: 'student' | 'instructor' | 'admin') => {
    await onSwitchDemoRole(role);
    navigate(`/dashboard/${role}`);
  };

  const navItems = [
    {
      to: '/dashboard/student',
      label: 'Student Dashboard',
      sub: 'Cohorts, Drip & Check-in',
      icon: GraduationCap,
      badge: '1',
    },
    {
      to: '/dashboard/instructor',
      label: 'Instructor Studio',
      sub: 'Course Builder & Payouts',
      icon: Presentation,
      badge: '2',
    },
    {
      to: '/dashboard/admin',
      label: 'Platform Admin',
      sub: 'Promos, Users & Approvals',
      icon: ShieldCheck,
      badge: '3',
    },
    {
      to: '/dashboard/analytics',
      label: 'Cohort Analytics',
      sub: 'Progress & Revenue Insights',
      icon: BarChart3,
      badge: '4',
    },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="w-72 bg-slate-950 text-slate-100 flex flex-col shrink-0 border-r border-slate-800">
        <div className="p-6 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight text-white">SkillCraft</div>
              <div className="text-[11px] uppercase tracking-wider text-indigo-300 font-semibold">
                Cohort & Workshop LMS
              </div>
            </div>
          </div>
        </div>

        <div className="px-4 pt-5 pb-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
            4 Core Dashboards
          </div>
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/30'
                        : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{item.label}</div>
                    <div className="text-[11px] opacity-75 truncate">{item.sub}</div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10">
                    D{item.badge}
                  </span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="px-4 pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
            Public Registry
          </div>
          <NavLink
            to="/verify/SC-2026-8841"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
                isActive
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`
            }
          >
            <QrCode className="h-5 w-5 shrink-0" />
            <div>
              <div className="text-sm font-semibold">Verify Certificate</div>
              <div className="text-[11px] opacity-75">QR & Credential Lookup</div>
            </div>
          </NavLink>
        </div>

        {/* Role Switcher Box */}
        <div className="mt-auto p-4 border-t border-slate-800/80 space-y-3">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <UserCheck className="h-3.5 w-3.5 text-indigo-400" />
              Quick Role Switch
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['student', 'instructor', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => handleRoleQuickSwitch(r)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                    user?.role === r
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 px-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-full bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-xs font-bold text-indigo-200 shrink-0">
                  {user.avatar_initials}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{user.name}</div>
                  <div className="text-[11px] text-slate-400 capitalize">{user.role}</div>
                </div>
              </div>
              <button
                onClick={onLogout}
                title="Sign out"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition cursor-pointer"
            >
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Cohort Engine
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline">
              Evolution from Eventora · Recurring Cohorts, Drip Schedules & Verified Credentials
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user && (
              <span className="text-xs font-medium text-slate-600">
                Active Role:{' '}
                <strong className="uppercase text-indigo-700 font-semibold">{user.role}</strong>
              </span>
            )}
            <button
              onClick={onOpenAuth}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 transition cursor-pointer"
            >
              Account / Login
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
