import type { Response } from 'express';
import { z } from 'zod';

export const positiveId = z.number().int().positive().safe();
export const pathId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(positiveId);
export const validId = (value: unknown) => pathId.safeParse(value).success;
export const pageQuery = z.object({
  page: pathId.pipe(z.number().max(1000000)).default('1'),
  limit: pathId.pipe(z.number().max(100)).default('25'),
  search: z.string().trim().max(120).default(''),
});

export function pagination({ page, limit }: z.infer<typeof pageQuery>, total: number) {
  const totalPages = Math.ceil(total / limit);
  return { page: Math.min(page, totalPages || 1), limit, total, totalPages };
}
const requiredText = (limit: number) => z.string().trim().min(1, 'Required').max(limit);

export function invalid(res: Response, reason: z.ZodError | string, field = 'id') {
  const issues = typeof reason === 'string'
    ? [{ field, message: reason }]
    : reason.issues.map(issue => ({ field: issue.path.join('.') || 'body', message: issue.message }));
  const first = issues[0];
  res.status(400).json({ error: first.field + ': ' + first.message, issues });
}

export const metadata = z.object({
  syllabus: z.string().max(20000),
  learning_outcomes: z.string().max(5000),
  prerequisites: z.string().max(5000),
}).strict();

export const batch = z.object({
  courseId: positiveId,
  startDate: z.string().date(),
  count: z.number().int().min(1).max(52).default(3),
  capacity: z.number().int().safe().min(5),
  frequency: z.enum(['monthly', 'biweekly']),
  preview: z.boolean().default(false),
}).strict();

export const resource = z.object({
  title: requiredText(200),
  resource_type: z.enum(['recording', 'slides']),
  url: z.string().trim().max(4096).url(),
}).strict().refine(data => {
  try {
    const url = new URL(data.url);
    return /^https?:\/\/[^\s/]/i.test(data.url) && !/\s/.test(data.url) &&
      !url.username && !url.password &&
      (data.resource_type === 'recording' || /\.pdf$/i.test(url.pathname));
  } catch {
    return false;
  }
}, 'Use an HTTP or HTTPS link without credentials. Slide links must end in .pdf before any query string.');

const criterion = z.object({
  id: positiveId.optional(),
  criteria: requiredText(160),
  description: z.string().trim().max(2000).default(''),
  weight: z.number().positive().max(100).multipleOf(0.01),
  max_pts: z.number().finite().positive(),
}).strict();
export const rubric = z.object({ criteria: z.array(criterion).min(1) }).strict();

function link(domain?: string) {
  return z.string().trim().max(2048).refine(value => {
    if (!value) return true;
    if (!/^https?:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return false;
    try {
      const url = new URL(value);
      return !url.username && !url.password && (!domain ||
        (url.hostname === domain || url.hostname === 'www.' + domain) && !url.port);
    } catch {
      return false;
    }
  }, 'Use a valid HTTP or HTTPS URL' + (domain ? ' on ' + domain : '') + '.');
}

export const profile = z.object({
  bio: z.string().trim().max(2000),
  headline: z.string().trim().max(150),
  expertise: z.string().trim().max(500),
  qualifications: z.string().trim().max(1000),
  certifications: z.array(requiredText(160)).max(20),
  linkedin: link('linkedin.com'),
  github: link('github.com'),
  portfolio: link(),
}).strict();

export const announcement = z.object({
  title: requiredText(160),
  message: requiredText(5000),
  pinned: z.boolean().optional(),
}).strict();
export const announcementPatch = announcement.partial().refine(value => Object.keys(value).length > 0,
  'Provide a title, message or pin status.');

export const changes = z.object({
  moduleIds: z.array(positiveId).min(1).optional(),
  shiftDays: z.number().int().min(-180).max(180).optional(),
}).strict().refine(({ moduleIds, shiftDays }) => moduleIds || shiftDays, 'Provide a module order or a nonzero day shift.');
