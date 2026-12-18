import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createStudentNote,
  deleteStudentNote,
  fetchStudentNotes,
  NoteModuleOption,
  StudentNote,
  toggleStudentNoteBookmark,
  updateStudentNote,
  notifyStudentActivityChanged,
} from './api';
import { formatDateTime } from '../../lib/api';

interface StudyNotesSectionProps {
  modules: NoteModuleOption[];
}

export const StudyNotesSection: React.FC<StudyNotesSectionProps> = ({ modules }) => {
  const [notes, setNotes] = useState<StudentNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<StudentNote | null>(null);
  const [moduleId, setModuleId] = useState<number>(modules[0]?.id ?? 0);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStudentNotes({
        bookmarked: bookmarkedOnly,
        q: searchQuery,
      });
      setNotes(res.notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load study notes');
    } finally {
      setLoading(false);
    }
  }, [bookmarkedOnly, searchQuery]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    if (!moduleId && modules.length > 0) {
      setModuleId(modules[0].id);
    }
  }, [modules, moduleId]);

  const groupedNotes = useMemo(() => {
    const groups = new Map<number, { moduleTitle: string; items: StudentNote[] }>();
    for (const note of notes) {
      const existing = groups.get(note.module_id);
      if (existing) {
        existing.items.push(note);
      } else {
        groups.set(note.module_id, {
          moduleTitle: note.module_title,
          items: [note],
        });
      }
    }
    return Array.from(groups.entries());
  }, [notes]);

  const openCreateModal = () => {
    setEditingNote(null);
    setModuleId(modules[0]?.id ?? 0);
    setNoteTitle('');
    setNoteContent('');
    setIsBookmarked(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (note: StudentNote) => {
    setEditingNote(note);
    setModuleId(note.module_id);
    setNoteTitle(note.note_title);
    setNoteContent(note.note_content);
    setIsBookmarked(note.is_bookmarked === 1);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleId) {
      setFormError('Please select a learning module.');
      return;
    }
    if (!noteTitle.trim() || !noteContent.trim()) {
      setFormError('Title and content are required.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingNote) {
        await updateStudentNote(editingNote.id, {
          module_id: moduleId,
          note_title: noteTitle.trim(),
          note_content: noteContent.trim(),
          is_bookmarked: isBookmarked,
        });
      } else {
        await createStudentNote({
          module_id: moduleId,
          note_title: noteTitle.trim(),
          note_content: noteContent.trim(),
          is_bookmarked: isBookmarked,
        });
        notifyStudentActivityChanged();
      }
      setModalOpen(false);
      await loadNotes();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteStudentNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete note');
    }
  };

  const handleToggleBookmark = async (note: StudentNote) => {
    try {
      const res = await toggleStudentNoteBookmark(note.id, note.is_bookmarked !== 1);
      setNotes((prev) => {
        const updated = prev.map((n) => (n.id === note.id ? res.note : n));
        return bookmarkedOnly ? updated.filter((n) => n.is_bookmarked === 1) : updated;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update bookmark');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes by title..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setBookmarkedOnly((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
              bookmarkedOnly
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${bookmarkedOnly ? 'fill-amber-500 text-amber-500' : ''}`} />
            Bookmarked Only
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={modules.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Study Note
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadNotes}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading study notes...
        </div>
      ) : groupedNotes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <BookOpen className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            {bookmarkedOnly || searchQuery.trim()
              ? 'No matching study notes found'
              : 'No study notes yet'}
          </p>
          <p className="text-xs text-slate-500">
            {modules.length === 0
              ? 'Enroll in a cohort to start taking module notes.'
              : 'Create a note to capture key takeaways and bookmark important lessons.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedNotes.map(([modId, group]) => (
            <section key={modId} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-indigo-600" />
                  {group.moduleTitle}
                </h3>
                <span className="text-xs text-slate-500">
                  {group.items.length} {group.items.length === 1 ? 'note' : 'notes'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {group.items.map((note) => {
                  const bookmarked = note.is_bookmarked === 1;
                  return (
                    <article
                      key={note.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-semibold text-slate-900 text-sm leading-snug">
                            {note.note_title}
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(note)}
                            title={bookmarked ? 'Remove bookmark' : 'Bookmark note'}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
                          >
                            <Bookmark
                              className={`h-4 w-4 ${
                                bookmarked ? 'fill-amber-500 text-amber-500' : 'text-slate-400'
                              }`}
                            />
                          </button>
                        </div>
                        <p className="text-sm text-slate-600 whitespace-pre-wrap break-words">
                          {note.note_content}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                        <span>Updated {formatDateTime(note.updated_at)}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(note)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(note.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-rose-50 text-rose-600 font-medium cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Note Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingNote ? 'Edit Study Note' : 'New Study Note'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3 py-2 text-xs font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Learning Module
                </label>
                <select
                  value={moduleId}
                  onChange={(e) => setModuleId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.course_title ? `${m.course_title} — ${m.title}` : m.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note Title
                </label>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  maxLength={200}
                  placeholder="e.g., Key takeaways on SQLite indexing"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note Content
                </label>
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  rows={5}
                  maxLength={10000}
                  placeholder="Write your study notes here..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBookmarked}
                  onChange={(e) => setIsBookmarked(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Bookmark this note
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : editingNote ? 'Save Changes' : 'Create Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
