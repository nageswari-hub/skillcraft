import React, { useEffect, useState } from 'react';
import { Target } from 'lucide-react';
import type { User } from '../../lib/api';
import { fetchStudentProfile, updateStudentProfile } from './api';
import type { StudentProfile } from './api';

interface StudentProfileCardProps {
  user: User;
}

export const StudentProfileCard: React.FC<StudentProfileCardProps> = ({ user }) => {
  const [profile, setProfile] = useState<StudentProfile>({
    learning_goal: '',
    weekly_goal_hours: 5,
    weekly_progress_hours: 0,
    peer_directory_opt_in: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchStudentProfile()
      .then(({ profile: savedProfile }) => setProfile(savedProfile))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load student profile'))
      .finally(() => setLoading(false));
  }, []);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { profile: savedProfile } = await updateStudentProfile(profile);
      setProfile(savedProfile);
      setMessage('Profile settings and weekly goal saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save student profile');
    } finally {
      setSaving(false);
    }
  };

  const progressPercent = Math.min(
    100,
    Math.round((profile.weekly_progress_hours / profile.weekly_goal_hours) * 100)
  );

  return (
    <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
          <Target className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-bold text-slate-900">Learning Profile & Weekly Goal</h2>
          <p className="text-sm text-slate-500">{user.name} · Set a learning goal and track this week’s study hours.</p>
        </div>
      </div>

      <label className="block text-xs font-semibold text-slate-600">
        Learning goal
        <input
          type="text"
          maxLength={300}
          disabled={loading || saving}
          value={profile.learning_goal}
          onChange={(e) => setProfile({ ...profile, learning_goal: e.target.value })}
          placeholder="What do you want to achieve?"
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={profile.peer_directory_opt_in}
          disabled={loading || saving}
          onChange={(e) => setProfile({ ...profile, peer_directory_opt_in: e.target.checked })}
          className="mt-0.5"
        />
        <span>
          Show my name and avatar in my cohort peer directory
          <span className="mt-0.5 block text-xs font-normal text-slate-500">
            Only classmates in cohorts you join can see you.
          </span>
        </span>
      </label>

      <div>
        <div className="flex justify-between text-xs font-semibold text-slate-600">
          <span>Weekly study progress</span>
          <span>{profile.weekly_progress_hours} / {profile.weekly_goal_hours} hours</span>
        </div>
        <div
          role="progressbar"
          aria-label="Weekly study progress"
          aria-valuemin={0}
          aria-valuemax={profile.weekly_goal_hours}
          aria-valuenow={Math.min(profile.weekly_progress_hours, profile.weekly_goal_hours)}
          className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
        >
          <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">
          Weekly target (hours)
          <input
            type="number"
            min={1}
            max={168}
            required
            disabled={loading || saving}
            value={profile.weekly_goal_hours}
            onChange={(e) => setProfile({ ...profile, weekly_goal_hours: Number(e.target.value) })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Hours completed this week
          <input
            type="number"
            min={0}
            max={168}
            required
            disabled={loading || saving}
            value={profile.weekly_progress_hours}
            onChange={(e) => setProfile({ ...profile, weekly_progress_hours: Number(e.target.value) })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
      </div>

      {(error || message) && (
        <p role={error ? 'alert' : 'status'} className={`text-sm ${error ? 'text-rose-700' : 'text-emerald-700'}`}>
          {error || message}
        </p>
      )}
      <button
        type="submit"
        disabled={loading || saving}
        className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? 'Loading profile...' : saving ? 'Saving...' : 'Save Profile & Goal'}
      </button>
    </form>
  );
};
