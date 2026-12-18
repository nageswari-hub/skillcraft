import React, { useEffect, useState } from 'react';
import { Clock, Download } from 'lucide-react';
import { downloadAdminCsv, downloadUserGdprJson, fetchManagedUsers, ManagedUser, PaginationMeta, updateUserRoleStatus } from './api';
import { UserTimelineDrawer } from './UserTimelineDrawer';
import { ConfirmActionDialog } from './ConfirmActionDialog';
import { PaginationBar } from './PaginationBar';

interface Props {
  currentUserId: number;
}

export const UsersGovernanceTable: React.FC<Props> = ({ currentUserId }) => {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [timelineUserId, setTimelineUserId] = useState<number | null>(null);
  const [confirmSuspendUser, setConfirmSuspendUser] = useState<ManagedUser | null>(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 1 });

  const load = async (targetPage = page) => {
    const res = await fetchManagedUsers(targetPage, 10);
    setUsers(res.users);
    if (res.pagination) setPagination(res.pagination);
  };

  useEffect(() => {
    void load(page);
  }, [page]);

  const handleRoleChange = async (userId: number, role: ManagedUser['role']) => {
    setError(null);
    try {
      await updateUserRoleStatus(userId, { role });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleToggleSuspend = async (u: ManagedUser) => {
    setError(null);
    try {
      await updateUserRoleStatus(u.id, {
        suspended: !u.suspended,
        reason: reasons[u.id] ?? u.suspension_reason ?? '',
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleExportGdpr = async (userId: number) => {
    const json = await downloadUserGdprJson(userId);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillcraft-gdpr-user-${userId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between">
        <span className="font-bold text-sm text-slate-900">Users & Roles Directory ({users.length})</span>
        <button
          type="button"
          onClick={() => void downloadAdminCsv('users')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" /> Export Users CSV
        </button>
      </div>
      {error && (
        <div className="px-6 py-2.5 bg-rose-50 text-rose-700 text-xs font-semibold border-b border-rose-200">
          {error}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3">User</th>
              <th className="px-6 py-3">Role</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3">Activity</th>
              <th className="px-6 py-3 text-right">Governance Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className={u.suspended ? 'bg-rose-50/40' : ''}>
                <td className="px-6 py-3">
                  <div className="font-semibold text-slate-900">{u.name}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </td>
                <td className="px-6 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => void handleRoleChange(u.id, e.target.value as ManagedUser['role'])}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="student">student</option>
                    <option value="instructor">instructor</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td className="px-6 py-3">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      u.suspended ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {u.suspended ? 'SUSPENDED' : 'ACTIVE'}
                  </span>
                </td>
                <td className="px-6 py-3 text-xs text-slate-600">
                  {u.enrollments_count} enrollments · {u.courses_count} courses
                </td>
                <td className="px-6 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <input
                      placeholder="Reason (optional)"
                      value={reasons[u.id] ?? u.suspension_reason}
                      onChange={(e) => setReasons({ ...reasons, [u.id]: e.target.value })}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs w-36"
                    />
                    <button
                      type="button"
                      onClick={() => void handleExportGdpr(u.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="h-3 w-3" /> GDPR
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimelineUserId(u.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Clock className="h-3 w-3" /> Timeline
                    </button>
                    <button
                      type="button"
                      disabled={u.id === currentUserId}
                      onClick={() => {
                        if (u.suspended) void handleToggleSuspend(u);
                        else setConfirmSuspendUser(u);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        u.suspended ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {u.suspended ? 'Restore' : 'Suspend'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PaginationBar
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        onPageChange={(next) => setPage(next)}
      />
      <UserTimelineDrawer userId={timelineUserId} onClose={() => setTimelineUserId(null)} />
      <ConfirmActionDialog
        open={Boolean(confirmSuspendUser)}
        title={`Suspend ${confirmSuspendUser?.name ?? 'User'}?`}
        description="Suspending revokes governance trust access until restored by a Platform Admin."
        confirmLabel="Confirm Suspension"
        onCancel={() => setConfirmSuspendUser(null)}
        onConfirm={() => {
          const target = confirmSuspendUser;
          setConfirmSuspendUser(null);
          if (target) void handleToggleSuspend(target);
        }}
      />
    </div>
  );
};
