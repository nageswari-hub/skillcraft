import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import adminRouter from './index.js';
import { signToken } from '../../middleware/auth.js';

function startTestServer() {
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

test('Admin RBAC rejects unauthenticated requests with 401', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    for (const path of ['/api/admin/health', '/api/admin/audit-logs', '/api/admin/users', '/api/admin/backup/summary']) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 401, `Expected 401 for ${path}`);
    }
  } finally {
    server.close();
  }
});

test('Admin RBAC rejects student and instructor tokens with 403', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const studentToken = signToken({ id: 1, email: 'student@skillcraft.io', name: 'Aarav', role: 'student' });
    const instructorToken = signToken({ id: 3, email: 'instructor@skillcraft.io', name: 'Elena', role: 'instructor' });

    for (const token of [studentToken, instructorToken]) {
      const res = await fetch(`${baseUrl}/api/admin/health`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 403);
    }
  } finally {
    server.close();
  }
});

test('Admin RBAC allows authenticated admin tokens on /api/admin/health', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const adminToken = signToken({ id: 5, email: 'admin@skillcraft.io', name: 'Sophia Chen', role: 'admin' });
    const res = await fetch(`${baseUrl}/api/admin/health`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; domain: string };
    assert.equal(body.ok, true);
    assert.equal(body.domain, 'admin-governance');
  } finally {
    server.close();
  }
});
