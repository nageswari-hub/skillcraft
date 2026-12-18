import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  createStudentSessionBookmark,
  deleteStudentSessionBookmark,
  fetchStudentSessionBookmarks,
  updateStudentSessionBookmark,
} from './api';
import type { StudentSessionBookmark } from './api';

interface SessionReplayBookmarksProps {
  sessionId: number;
  meetingUrl: string;
  durationMin: number;
}

function formatTimestamp(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export const SessionReplayBookmarks: React.FC<SessionReplayBookmarksProps> = ({
  sessionId,
  meetingUrl,
  durationMin,
}) => {
  const [open, setOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<StudentSessionBookmark[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [timestamp, setTimestamp] = useState('');
  const [note, setNote] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTimestamp, setEditTimestamp] = useState('');
  const [editNote, setEditNote] = useState('');
  const [error, setError] = useState('');

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { bookmarks: items } = await fetchStudentSessionBookmarks(sessionId);
      setBookmarks(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load replay bookmarks');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (open) void loadBookmarks();
  }, [loadBookmarks, open]);

  const addBookmark = async (event: React.FormEvent) => {
    event.preventDefault();
    const seconds = Number(timestamp);
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > durationMin * 60) {
      setError(`Timestamp must be between 0 and ${durationMin * 60} seconds.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createStudentSessionBookmark(sessionId, seconds, note.trim());
      setTimestamp('');
      setNote('');
      await loadBookmarks();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add replay bookmark');
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (event: React.FormEvent, bookmarkId: number) => {
    event.preventDefault();
    const seconds = Number(editTimestamp);
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > durationMin * 60) {
      setError(`Timestamp must be between 0 and ${durationMin * 60} seconds.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateStudentSessionBookmark(sessionId, bookmarkId, seconds, editNote.trim());
      setEditingId(null);
      await loadBookmarks();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update replay bookmark');
    } finally {
      setSaving(false);
    }
  };

  const removeBookmark = async (bookmarkId: number) => {
    setSaving(true);
    setError('');
    try {
      await deleteStudentSessionBookmark(sessionId, bookmarkId);
      setBookmarks((current) => current.filter((bookmark) => bookmark.id !== bookmarkId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete replay bookmark');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-800">Replay & Key Moments</h4>
        <div className="flex items-center gap-3">
          <a
            href={meetingUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
          >
            Open replay <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="text-xs font-semibold text-slate-600 hover:underline"
          >
            {open ? 'Hide bookmarks' : 'Show bookmarks'}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-3 space-y-3">
          <form onSubmit={addBookmark} className="grid gap-2 sm:grid-cols-[120px_1fr_auto]">
            <label className="sr-only" htmlFor={`bookmark-time-${sessionId}`}>Timestamp in seconds</label>
            <input
              id={`bookmark-time-${sessionId}`}
              type="number"
              min={0}
              max={durationMin * 60}
              step={1}
              required
              value={timestamp}
              onChange={(event) => setTimestamp(event.target.value)}
              placeholder="Seconds"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="sr-only" htmlFor={`bookmark-note-${sessionId}`}>Key moment note</label>
            <input
              id={`bookmark-note-${sessionId}`}
              type="text"
              maxLength={200}
              required
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What should you remember?"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Save moment
            </button>
          </form>

          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {loading ? (
            <p role="status" className="text-sm text-slate-500">Loading bookmarks...</p>
          ) : bookmarks.length === 0 && !error ? (
            <p className="text-sm text-slate-500">No key moments bookmarked yet.</p>
          ) : (
            <ul className="space-y-2">
              {bookmarks.map((bookmark) => (
                <li key={bookmark.id} className="rounded-lg border border-slate-200 bg-white p-3">
                  {editingId === bookmark.id ? (
                    <form onSubmit={(event) => void saveEdit(event, bookmark.id)} className="grid gap-2 sm:grid-cols-[120px_1fr_auto_auto]">
                      <input
                        type="number"
                        min={0}
                        max={durationMin * 60}
                        step={1}
                        required
                        aria-label="Bookmark timestamp in seconds"
                        value={editTimestamp}
                        onChange={(event) => setEditTimestamp(event.target.value)}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        maxLength={200}
                        required
                        aria-label="Bookmark note"
                        value={editNote}
                        onChange={(event) => setEditNote(event.target.value)}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                      />
                      <button type="submit" disabled={saving} className="text-xs font-semibold text-indigo-700 disabled:opacity-50">
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="text-xs font-semibold text-slate-500"
                        aria-label="Cancel edit"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-slate-700">
                        <span className="mr-2 font-mono font-semibold text-indigo-700">
                          {formatTimestamp(bookmark.timestamp_seconds)}
                        </span>
                        {bookmark.note}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Edit bookmark at ${formatTimestamp(bookmark.timestamp_seconds)}`}
                          onClick={() => {
                            setEditingId(bookmark.id);
                            setEditTimestamp(String(bookmark.timestamp_seconds));
                            setEditNote(bookmark.note);
                          }}
                          className="text-slate-500 hover:text-indigo-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete bookmark at ${formatTimestamp(bookmark.timestamp_seconds)}`}
                          disabled={saving}
                          onClick={() => void removeBookmark(bookmark.id)}
                          className="text-slate-500 hover:text-rose-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
