import { Router } from 'express';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';

const router = Router();

export interface AuditLogInput {
  actorId: number;
  actorName: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string | number;
  details?: Record<string, unknown>;
}

export function logAdminAction(input: AuditLogInput): void {
  db.prepare(
    `INSERT INTO admin_audit_logs (actor_id, actor_name, actor_email, action, target_type, target_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.actorId,
    input.actorName,
    input.actorEmail,
    input.action,
    input.targetType,
    String(input.targetId),
    JSON.stringify(input.details ?? {})
  );
}

router.get('/', (req, res) => {
  const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize ?? req.query.limit ?? 15)));
  const offset = (page - 1) * pageSize;

  let whereSql = '';
  const conds: string[] = [];
  const params: Array<string | number> = [];

  if (action) {
    conds.push('action = ?');
    params.push(action);
  }
  if (q) {
    conds.push('(actor_name LIKE ? OR actor_email LIKE ? OR target_id LIKE ? OR details_json LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (conds.length > 0) {
    whereSql = ' WHERE ' + conds.join(' AND ');
  }

  const total = (db.prepare(`SELECT COUNT(*) as cnt FROM admin_audit_logs${whereSql}`).get(...params) as { cnt: number }).cnt;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const logs = db
    .prepare(`SELECT * FROM admin_audit_logs${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset);
  const actions = db
    .prepare('SELECT DISTINCT action FROM admin_audit_logs ORDER BY action ASC')
    .all() as Array<{ action: string }>;

  res.json({ logs, actions: actions.map((a) => a.action), pagination: { page, pageSize, total, totalPages } });
});

router.post('/', (req: AuthRequest, res) => {
  const action = typeof req.body?.action === 'string' ? req.body.action.trim().toUpperCase() : '';
  const targetType = typeof req.body?.target_type === 'string' ? req.body.target_type.trim() : '';
  const targetId = req.body?.target_id;
  if (!action || !targetType || targetId === undefined) {
    res.status(400).json({ error: 'action, target_type, and target_id are required' });
    return;
  }
  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action,
    targetType,
    targetId: String(targetId),
    details: typeof req.body?.details === 'object' && req.body.details ? req.body.details : {},
  });
  res.status(201).json({ ok: true });
});

export default router;
