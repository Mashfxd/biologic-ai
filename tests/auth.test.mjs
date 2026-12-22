import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthHelpers } from '../lib/auth-core.mjs';

function makeAuth(payload, storedUser) {
  return createAuthHelpers({
    prisma: {
      user: {
        findUnique: async ({ where }) => {
          assert.equal(where.id, payload.id);
          return storedUser;
        },
      },
    },
    getCookies: async () => ({ get: () => ({ value: 'signed-cookie' }) }),
    verifyToken: async () => payload,
    jsonResponse: (body, init) => ({ body, ...init }),
  });
}

test('demoted administrator is denied even with ADMIN in the signed token', async () => {
  const auth = makeAuth({ id: 1, role: 'ADMIN' }, { id: 1, role: 'OPERATOR' });
  const result = await auth.requireAdmin();
  assert.equal(result.response.status, 403);
});

test('deleted user cannot reuse an unexpired token', async () => {
  const auth = makeAuth({ id: 1, role: 'ADMIN' }, null);
  assert.equal((await auth.requireAuth()).response.status, 401);
});

test('current database role allows an administrator', async () => {
  const auth = makeAuth({ id: 1, role: 'OPERATOR' }, { id: 1, role: 'ADMIN' });
  assert.equal((await auth.requireAdmin()).user.role, 'ADMIN');
});
