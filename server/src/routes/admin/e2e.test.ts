import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { initDatabase } from '../../db.js';
import adminRouter from './index.js';
import { signToken } from '../../middleware/auth.js';

initDatabase();

function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRouter);
  return new Promise<{ server: http.Server; baseUrl: string }>((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('Admin E2E smoke suite covers paginated endpoints, governance, search, and CSV exports', async () => {
  const { server, baseUrl } = await startServer();
  const token = signToken({ id: 5, email: 'admin@skillcraft.io', name: 'Sophia Chen', role: 'admin' });
  const headers = { Authorization: `Bearer ${token}` };

  try {
    const health = await fetch(`${baseUrl}/api/admin/health`, { headers }).then((r) => r.json() as Promise<{ version: string; ok: boolean }>);
    assert.equal(health.ok, true);
    assert.equal(health.version, 'pr-30');

    const audit = await fetch(`${baseUrl}/api/admin/audit-logs?page=1&pageSize=2`, { headers }).then(
      (r) => r.json() as Promise<{ logs: unknown[]; pagination: { page: number; pageSize: number; total: number } }>
    );
    assert.ok(audit.logs.length <= 2);
    assert.equal(audit.pagination.page, 1);
    assert.ok(audit.pagination.total >= 1);

    const users = await fetch(`${baseUrl}/api/admin/users?page=1&pageSize=5`, { headers }).then(
      (r) => r.json() as Promise<{ users: unknown[]; pagination: { total: number; totalPages: number } }>
    );
    assert.ok(users.users.length <= 5);
    assert.ok(users.pagination.total >= 1);

    const ledger = await fetch(`${baseUrl}/api/admin/ledger?page=1&pageSize=3`, { headers }).then(
      (r) => r.json() as Promise<{ rows: unknown[]; summary: { gross_cents: number }; pagination: { pageSize: number } }>
    );
    assert.ok(ledger.rows.length <= 3);
    assert.equal(ledger.pagination.pageSize, 3);
    assert.ok(ledger.summary.gross_cents >= 0);

    const search = await fetch(`${baseUrl}/api/admin/search?q=SC-2026`, { headers }).then(
      (r) => r.json() as Promise<{ certs: unknown[] }>
    );
    assert.ok(search.certs.length >= 1);

    const csvRes = await fetch(`${baseUrl}/api/admin/exports/users.csv`, { headers });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.headers.get('content-type')?.includes('text/csv'));
  } finally {
    server.close();
  }
});
