import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { StudentDashboard } from './pages/StudentDashboard';
import { InstructorDashboard } from './pages/InstructorDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { AnalyticsDashboard } from './pages/AnalyticsDashboard';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';
import { apiFetch, clearStoredAuth, getStoredAuth, setStoredAuth, User } from './lib/api';

export function App() {
  const [user, setUser] = useState<User | null>(() => getStoredAuth().user);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', role: 'student' });
  const [authError, setAuthError] = useState<string | null>(null);

  const switchDemoRole = async (role: 'student' | 'instructor' | 'admin') => {
    const res = await apiFetch<{ token: string; user: User }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setStoredAuth(res.token, res.user);
    setUser(res.user);
  };

  useEffect(() => {
    const stored = getStoredAuth();
    if (!stored.token || !stored.user) {
      void switchDemoRole('student');
    }
  }, []);

  const handleLogout = () => {
    clearStoredAuth();
    setUser(null);
    setAuthModalOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        authMode === 'login'
          ? { email: authForm.email, password: authForm.password }
          : { name: authForm.name, email: authForm.email, password: authForm.password, role: authForm.role };
      const res = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStoredAuth(res.token, res.user);
      setUser(res.user);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError((err as Error).message);
    }
  };

  return (
    <BrowserRouter>
      <Layout
        user={user}
        onSwitchDemoRole={switchDemoRole}
        onLogout={handleLogout}
        onOpenAuth={() => setAuthModalOpen(true)}
      >
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard/student" replace />} />
          <Route
            path="/dashboard/student"
            element={<StudentDashboard user={user} onSwitchRole={switchDemoRole} />}
          />
          <Route
            path="/dashboard/instructor"
            element={<InstructorDashboard user={user} onSwitchRole={switchDemoRole} />}
          />
          <Route
            path="/dashboard/admin"
            element={<AdminDashboard user={user} onSwitchRole={switchDemoRole} />}
          />
          <Route path="/dashboard/analytics" element={<AnalyticsDashboard user={user} />} />
          <Route path="/verify" element={<VerifyCertificatePage />} />
          <Route path="/verify/:code" element={<VerifyCertificatePage />} />
        </Routes>
      </Layout>

      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-900">
                {authMode === 'login' ? 'Sign In to SkillCraft' : 'Create SkillCraft Account'}
              </h2>
              <button
                onClick={() => setAuthModalOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['student', 'instructor', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={async () => {
                    await switchDemoRole(r);
                    setAuthModalOpen(false);
                  }}
                  className="py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold capitalize cursor-pointer"
                >
                  Demo {r}
                </button>
              ))}
            </div>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] uppercase text-slate-400">or email & password</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            {authError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'register' && (
                <>
                  <input
                    required
                    placeholder="Full Name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <select
                    value={authForm.role}
                    onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="student">Student</option>
                    <option value="instructor">Instructor</option>
                  </select>
                </>
              )}
              <input
                required
                type="email"
                placeholder="Email (e.g. student@skillcraft.io)"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                required
                type="password"
                placeholder="Password (demo1234)"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
              >
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <div className="text-center text-xs text-slate-600">
              {authMode === 'login' ? (
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                >
                  New to SkillCraft? Register an account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className="text-indigo-600 font-semibold hover:underline cursor-pointer"
                >
                  Already have an account? Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </BrowserRouter>
  );
}

export default App;
