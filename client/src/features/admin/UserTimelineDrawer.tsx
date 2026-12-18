import React, { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { fetchUserTimeline, ManagedUser, TimelineEvent } from './api';

interface Props {
  userId: number | null;
  onClose: () => void;
}

export const UserTimelineDrawer: React.FC<Props> = ({ userId, onClose }) => {
  const [profile, setProfile] = useState<(ManagedUser & { bio: string; created_at: string }) | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    fetchUserTimeline(userId)
      .then((res) => {
        setProfile(res.user);
        setEvents(res.events);
      })
      .finally(() => setLoading(false));
  }, [userId]);

  if (!userId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end">
      <div className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase text-indigo-600">Support Diagnostics Timeline</div>
            <h3 className="text-lg font-bold text-slate-900">{profile ? profile.name : 'Loading...'}</h3>
            {profile && <div className="text-xs text-slate-500">{profile.email} · {profile.role}</div>}
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {loading ? (
            <div className="text-sm text-slate-500 text-center py-8">Aggregating user events...</div>
          ) : events.length === 0 ? (
            <div className="text-sm text-slate-500 text-center py-8">No activity recorded yet for this user.</div>
          ) : (
            events.map((ev, i) => (
              <div key={i} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                    {ev.type}
                  </span>
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(ev.timestamp)}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{ev.title}</div>
                <div className="text-xs text-slate-600 break-all">{ev.detail}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
