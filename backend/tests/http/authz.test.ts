import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../server.ts';
import { setAuthResolver } from '../../server-kernel.ts';

test('injected auth resolver enforces non-admin denial on admin routes', async (t) => {
  const app = createApp({
    resolveAuthUser: async (token) => {
      if (token === 'admin-token') {
        return { id: 'admin-1', email: 'admin@example.com', role: 'admin', exp: 0 };
      }
      if (token === 'member-token') {
        return { id: 'member-1', email: 'member@example.com', role: 'member', exp: 0 };
      }
      return null;
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  t.after(() => {
    setAuthResolver(undefined);
    server.close();
  });

  const me = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: 'Bearer member-token' },
  });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), {
    id: 'member-1',
    email: 'member@example.com',
    role: 'member',
    expiresAt: 0,
  });

  const denied = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: 'Bearer member-token' },
  });
  assert.equal(denied.status, 403);

  const unauthenticated = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(unauthenticated.status, 401);

  const unauthenticatedDelete = await fetch(`${baseUrl}/api/account`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  assert.equal(unauthenticatedDelete.status, 401);

  const admin = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: 'Bearer admin-token' },
  });
  assert.equal(admin.status, 200);
});
