import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle, Reply, Send } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { createStudentModuleComment, fetchStudentModuleComments, notifyStudentActivityChanged } from './api';
import type { StudentModuleThread } from './api';

interface ModuleDiscussionProps {
  moduleId: number;
  cohortId: number;
}

export const ModuleDiscussion: React.FC<ModuleDiscussionProps> = ({ moduleId, cohortId }) => {
  const [open, setOpen] = useState(false);
  const [threads, setThreads] = useState<StudentModuleThread[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState('');
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [error, setError] = useState('');

  const loadThreads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { comments } = await fetchStudentModuleComments(moduleId, cohortId);
      setThreads(comments);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load lesson discussion');
    } finally {
      setLoading(false);
    }
  }, [cohortId, moduleId]);

  useEffect(() => {
    if (open) void loadThreads();
  }, [loadThreads, open]);

  const submitComment = async (event: React.FormEvent, parentId?: number) => {
    event.preventDefault();
    const text = parentId === undefined ? question : reply;
    if (!text.trim()) {
      setError(parentId === undefined ? 'Write a question before posting.' : 'Write a reply before posting.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await createStudentModuleComment(moduleId, cohortId, text.trim(), parentId);
      notifyStudentActivityChanged();
      if (parentId === undefined) setQuestion('');
      else {
        setReply('');
        setReplyingTo(null);
      }
      await loadThreads();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to post to lesson discussion');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-3 w-full">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`module-discussion-${cohortId}-${moduleId}`}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <MessageCircle className="h-3.5 w-3.5" />
        Lesson Q&A ({threads.length})
      </button>

      {open && (
        <section
          id={`module-discussion-${cohortId}-${moduleId}`}
          aria-label="Lesson questions and answers"
          className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <form onSubmit={(event) => void submitComment(event)} className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor={`question-${cohortId}-${moduleId}`}>Ask a question</label>
            <textarea
              id={`question-${cohortId}-${moduleId}`}
              required
              maxLength={4000}
              rows={2}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question about this lesson..."
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={submitting || loading}
              className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Ask
            </button>
          </form>

          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {loading ? (
            <p role="status" className="text-sm text-slate-500">Loading discussion...</p>
          ) : threads.length === 0 && !error ? (
            <p className="text-sm text-slate-500">No questions yet. Start the discussion.</p>
          ) : (
            <div className="space-y-3">
              {threads.map((thread) => (
                <article key={thread.id} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong className="text-sm text-slate-900">{thread.student_name}</strong>
                    <time className="text-xs text-slate-500">{formatDateTime(thread.created_at)}</time>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{thread.comment_text}</p>

                  {thread.replies.map((item) => (
                    <div key={item.id} className="ml-4 mt-3 border-l-2 border-indigo-100 pl-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <strong className="text-xs text-slate-800">{item.student_name}</strong>
                        <time className="text-xs text-slate-500">{formatDateTime(item.created_at)}</time>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{item.comment_text}</p>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setReplyingTo(replyingTo === thread.id ? null : thread.id)}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    <Reply className="h-3.5 w-3.5" />
                    Reply
                  </button>
                  {replyingTo === thread.id && (
                    <form onSubmit={(event) => void submitComment(event, thread.id)} className="mt-2 flex gap-2">
                      <label className="sr-only" htmlFor={`reply-${thread.id}`}>Reply to question</label>
                      <textarea
                        id={`reply-${thread.id}`}
                        required
                        maxLength={4000}
                        rows={2}
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="self-end rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
                      >
                        Post reply
                      </button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
