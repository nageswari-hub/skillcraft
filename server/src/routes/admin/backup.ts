import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../db.js';
import { AuthRequest } from '../../middleware/auth.js';
import { logAdminAction } from './audit.js';

const router = Router();

function listTables(): string[] {
  const rows = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
    .all() as Array<{ name: string }>;
  return rows.map((r) => r.name);
}

router.get('/summary', (_req, res) => {
  const tables = listTables().map((name) => {
    const cnt = (db.prepare(`SELECT COUNT(*) as cnt FROM "${name}"`).get() as { cnt: number }).cnt;
    return { name, rows: cnt };
  });

  const dbPath = path.resolve(process.cwd(), 'data', 'skillcraft.db');
  const sizeBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;

  res.json({ tables, size_bytes: sizeBytes, generated_at: new Date().toISOString() });
});

router.get('/snapshot', (req: AuthRequest, res) => {
  const tables = listTables();
  const data: Record<string, unknown[]> = {};

  for (const name of tables) {
    const rows = db.prepare(`SELECT * FROM "${name}"`).all() as Array<Record<string, unknown>>;
    // Redact credential hashes in snapshot export
    data[name] = rows.map((row) => {
      if ('password_hash' in row || 'key_hash' in row) {
        const copy = { ...row };
        delete copy.password_hash;
        delete copy.key_hash;
        return copy;
      }
      return row;
    });
  }

  logAdminAction({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorEmail: req.user!.email,
    action: 'DB_SNAPSHOT_EXPORTED',
    targetType: 'database',
    targetId: 'skillcraft.db',
    details: { table_count: tables.length },
  });

  const filename = `skillcraft-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(JSON.stringify({ exported_at: new Date().toISOString(), tables: data }, null, 2));
});

export default router;
