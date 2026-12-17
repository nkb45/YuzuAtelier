import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildEmailAllowlistDocIdBrowser,
  buildUidAllowlistDocId,
  DEFAULT_BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_BOOTSTRAP_ADMIN_EMAILS,
  evaluateAiAllowlistAccess,
  isBootstrappedAdminEmail,
  parseAdminEmails,
  parseAllowlistEmails,
  parseAllowlistUids,
} from './aiAccessUtils';

test('parseAllowlistEmails normalizes case, whitespace, and separators', () => {
  const parsed = parseAllowlistEmails(' Owner@Example.com , friend@test.jp;\nThird@Dev.io , invalid ');
  assert.deepEqual(Array.from(parsed).sort(), [
    'friend@test.jp',
    'owner@example.com',
    'third@dev.io',
  ]);
});

test('parseAllowlistUids parses valid Firebase UIDs and ignores empty/invalid tokens', () => {
  const parsed = parseAllowlistUids('uid_123, user-ABC ; bad uid with spaces, ');
  assert.deepEqual(Array.from(parsed).sort(), ['uid_123', 'user-ABC']);
});

test('parseAdminEmails always includes all bootstrap admin emails', () => {
  const admins = parseAdminEmails('coowner@example.com');
  assert.equal(isBootstrappedAdminEmail(DEFAULT_BOOTSTRAP_ADMIN_EMAIL.toUpperCase(), admins), true);
  for (const adminEmail of DEFAULT_BOOTSTRAP_ADMIN_EMAILS) {
    assert.equal(isBootstrappedAdminEmail(adminEmail.toUpperCase(), admins), true);
    assert.equal(isBootstrappedAdminEmail(adminEmail, admins), true);
  }
  assert.equal(isBootstrappedAdminEmail('nkbwindow@outlook.jp', admins), true);
  assert.equal(isBootstrappedAdminEmail('coowner@example.com', admins), true);
  assert.equal(isBootstrappedAdminEmail('random@example.com', admins), false);
});

test('buildUidAllowlistDocId and buildEmailAllowlistDocIdBrowser produce valid deterministic IDs', async () => {
  assert.equal(buildUidAllowlistDocId('abc_123-XYZ'), 'uid_abc_123-XYZ');
  assert.throws(() => buildUidAllowlistDocId('bad uid/with/slashes'));

  const browserDocId = await buildEmailAllowlistDocIdBrowser('  User@Example.COM ');
  const nodeHex = crypto.createHash('sha256').update('user@example.com').digest('hex');
  assert.equal(browserDocId, `email_${nodeHex}`);
  assert.match(browserDocId, /^[a-zA-Z0-9_\-]+$/);
});

test('evaluateAiAllowlistAccess fails closed when allowlist is empty', () => {
  const res = evaluateAiAllowlistAccess({
    uid: 'user1',
    email: 'user@example.com',
    emailVerified: true,
    allowedEmails: new Set(),
    allowedUids: new Set(),
  });
  assert.deepEqual(res, { allowed: false, reason: 'allowlist_empty' });
});

test('evaluateAiAllowlistAccess rejects unverified email even when listed', () => {
  const res = evaluateAiAllowlistAccess({
    uid: 'user1',
    email: 'owner@example.com',
    emailVerified: false,
    allowedEmails: parseAllowlistEmails('owner@example.com'),
    allowedUids: new Set(),
  });
  assert.deepEqual(res, { allowed: false, reason: 'email_not_verified' });
});

test('evaluateAiAllowlistAccess allows verified user matching email case-insensitively or UID', () => {
  const byEmail = evaluateAiAllowlistAccess({
    uid: 'uid_other',
    email: 'Owner@Example.com',
    emailVerified: true,
    allowedEmails: parseAllowlistEmails('owner@example.com'),
    allowedUids: new Set(),
  });
  assert.deepEqual(byEmail, { allowed: true, reason: 'ok' });

  const byUid = evaluateAiAllowlistAccess({
    uid: 'uid_vip_1',
    email: 'someone@else.com',
    emailVerified: true,
    allowedEmails: parseAllowlistEmails('owner@example.com'),
    allowedUids: parseAllowlistUids('uid_vip_1'),
  });
  assert.deepEqual(byUid, { allowed: true, reason: 'ok' });
});

test('evaluateAiAllowlistAccess rejects verified user not on allowlist', () => {
  const res = evaluateAiAllowlistAccess({
    uid: 'stranger_uid',
    email: 'stranger@example.com',
    emailVerified: true,
    allowedEmails: parseAllowlistEmails('owner@example.com'),
    allowedUids: parseAllowlistUids('uid_vip_1'),
  });
  assert.deepEqual(res, { allowed: false, reason: 'not_in_allowlist' });
});
