import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WINDOW_MS,
  checkRateLimit,
  recordAttempt,
  resolveRoleFromRows,
  hashInviteToken,
  isInviteTokenFormatValid,
  validateInviteInput,
  invitationIsRedeemable,
  signupRequiresConfirmation,
} from '../../server-kernel.ts';

test('rate limit blocks until the fixed window resets', () => {
  const buckets = new Map();
  recordAttempt(buckets, 'ip', 1_000);
  recordAttempt(buckets, 'ip', 2_000);

  const blocked = checkRateLimit(buckets, 'ip', 2, 2_500);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec > 0);

  const reset = checkRateLimit(buckets, 'ip', 2, 1_000 + WINDOW_MS + 1);
  assert.equal(reset.allowed, true);
  assert.equal(reset.remaining, 2);
});

test('role resolution never trusts a lower role over admin', () => {
  assert.equal(resolveRoleFromRows([{ role: 'member' }, { role: 'admin' }]), 'admin');
  assert.equal(resolveRoleFromRows([{ role: 'member' }, { role: 'reviewer' }]), 'reviewer');
  assert.equal(resolveRoleFromRows([{ role: 'member' }]), 'member');
  assert.equal(resolveRoleFromRows([]), null);
});

test('invite tokens are hashed and validated before use', () => {
  const token = 'a'.repeat(64);
  assert.equal(hashInviteToken(token), hashInviteToken(token));
  assert.notEqual(hashInviteToken(token), token);
  assert.equal(isInviteTokenFormatValid(token), true);
  assert.equal(isInviteTokenFormatValid('short'), false);
  assert.equal(validateInviteInput(token, 'strong-password'), null);
  assert.match(String(validateInviteInput(token, 'short')), /Password/);
  assert.match(String(validateInviteInput('bad', 'strong-password')), /token/);
});

test('accepted, unassigned, and expired invitations are not redeemable', () => {
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  const future = '2026-12-02T00:00:00.000Z';
  const past = '2026-11-30T00:00:00.000Z';

  assert.equal(invitationIsRedeemable({ expires_at: future, user_id: 'u1' }, now), true);
  assert.equal(invitationIsRedeemable({ expires_at: past, user_id: 'u1' }, now), false);
  assert.equal(invitationIsRedeemable({ expires_at: future, accepted_at: future, user_id: 'u1' }, now), false);
  assert.equal(invitationIsRedeemable({ expires_at: future }, now), false);
  assert.equal(invitationIsRedeemable(null, now), false);
});

test('signup treats any returned session as confirmation bypass', () => {
  assert.equal(signupRequiresConfirmation(null), false);
  assert.equal(signupRequiresConfirmation({ access_token: 'x' }), true);
});
