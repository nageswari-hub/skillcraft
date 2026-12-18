import { Router } from 'express';
import { db } from '../../db.js';
import type { AuthRequest } from '../../middleware/auth.js';

const router = Router();

function normalize(raw: string) {
  const value = raw.trim()
    .replace(/^git@github\.com:/i, 'https://github.com/')
    .replace(/^(?:www\.)?github\.com\//i, 'https://github.com/');
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  const web = url.protocol === 'https:' || url.protocol === 'http:';
  if (url.password || (url.username && (web || url.username !== 'git'))) return null;
  if (/^(?:www\.)?github\.com$/i.test(url.hostname) && !url.port &&
      (web || url.protocol === 'ssh:' || url.protocol === 'git:')) {
    // Link variants can point at a branch, file or commit within the same repository.
    const parts = url.pathname.match(/^\/([\w-]+)\/([\w.-]+)(?:\/(?:tree|blob|commit|commits|pull|issues|releases|archive|raw|wiki)(?:\/.*)?)?\/*$/i);
    if (parts && !/^(orgs|users|topics|settings|marketplace|features|collections|sponsors|search)$/i.test(parts[1])) {
      const repo = parts[2].replace(/\.git$/i, '');
      if (repo) return `https://github.com/${parts[1]}/${repo}`.toLowerCase();
    }
  }
  // Preserve non-GitHub paths, query parameters and fragments.
  return web ? url.href : null;
}

interface Match {
  submissionId: number;
  studentName: string;
  url: string;
}

router.get('/assignments/:id/duplicates', (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!/^[1-9]\d*$/.test(String(req.params.id)) || !Number.isSafeInteger(id)) {
    res.status(400).json({ error: 'Invalid assignment ID.' });
    return;
  }
  const owned = db.prepare(`
    SELECT 1 FROM assignments a JOIN cohorts ch ON ch.id = a.cohort_id
    JOIN courses c ON c.id = ch.course_id WHERE a.id = ? AND c.instructor_id = ?
  `).get(id, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Assignment not found.' });
    return;
  }
  res.set('Cache-Control', 'no-store').json(duplicateReport(id));
});

export function duplicateReport(id: number) {
  const rows = db.prepare(`
    SELECT s.id AS submissionId, u.name AS studentName, s.submission_url AS url
    FROM submissions s JOIN users u ON u.id = s.student_id
    WHERE s.assignment_id = ? ORDER BY s.id
  `).all(id) as unknown as Match[];
  const byUrl = new Map<string, Match[]>();
  for (const row of rows) {
    const key = normalize(row.url);
    if (!key) continue;
    const matches = byUrl.get(key) ?? [];
    matches.push(row);
    byUrl.set(key, matches);
  }
  const groups = Array.from(byUrl, ([normalizedUrl, submissions]) => ({ normalizedUrl, submissions }))
    .filter(group => group.submissions.length > 1);
  const duplicateCount = groups.reduce((total, group) => total + group.submissions.length, 0);
  return { duplicateCount, groups };
}

export default router;
