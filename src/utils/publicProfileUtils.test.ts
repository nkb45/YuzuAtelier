import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultHandle,
  buildExternalProfileLinks,
  buildProfileShareUrl,
  isAdminHandle,
  normalizeProfileHandle,
  validatePublicProfileDraft,
} from './publicProfileUtils';

test('normalizeProfileHandle strips @ and invalid symbols', () => {
  assert.equal(normalizeProfileHandle('  @Yuzu_Coder! '), 'yuzu_coder');
  assert.equal(normalizeProfileHandle('Alice-2026'), 'alice-2026');
});

test('isAdminHandle identifies @nqb case-insensitively and rejects others', () => {
  assert.equal(isAdminHandle('nqb'), true);
  assert.equal(isAdminHandle('@nqb'), true);
  assert.equal(isAdminHandle('  @NQB '), true);
  assert.equal(isAdminHandle('yuzu_dev'), false);
  assert.equal(isAdminHandle(null), false);
});

test('validatePublicProfileDraft accepts valid public profile payload', () => {
  const result = validatePublicProfileDraft({
    handle: '@yuzu_cp',
    displayName: 'Yuzu Dev',
    bio: 'Competitive programmer using C++20.',
    bannerColor: '#D97706',
    favoriteStandard: 'cpp20',
    atcoderHandle: 'yuzu_ac',
    codeforcesHandle: 'yuzu.cf',
    githubHandle: 'yuzu-dev',
    websiteUrl: 'yuzucode.dev',
    isPublic: true,
  });

  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.draft.handle, 'yuzu_cp');
    assert.equal(result.draft.websiteUrl, 'https://yuzucode.dev');
    assert.equal(result.draft.favoriteStandard, 'cpp20');
  }
});

test('validatePublicProfileDraft rejects unsafe javascript or plain http URLs and invalid handles', () => {
  const badUrl = validatePublicProfileDraft({
    handle: 'valid_user',
    displayName: 'Valid User',
    bio: '',
    websiteUrl: 'javascript:alert(1)',
    isPublic: true,
  });
  assert.equal(badUrl.valid, false);

  const plainHttpUrl = validatePublicProfileDraft({
    handle: 'valid_user',
    displayName: 'Valid User',
    bio: '',
    websiteUrl: 'http://example.com',
    isPublic: true,
  });
  assert.equal(plainHttpUrl.valid, false);

  const badHandle = validatePublicProfileDraft({
    handle: '_invalid',
    displayName: 'Valid User',
    bio: '',
    isPublic: true,
  });
  assert.equal(badHandle.valid, false);
});

test('buildExternalProfileLinks generates safe https links only', () => {
  const links = buildExternalProfileLinks({
    atcoderHandle: 'tourist',
    codeforcesHandle: 'tourist',
    githubHandle: 'octocat',
    websiteUrl: 'https://example.com',
  });
  assert.equal(links.length, 4);
  assert.equal(links[0].href, 'https://atcoder.jp/users/tourist');
  assert.equal(links[2].href, 'https://github.com/octocat');

  const blocked = buildExternalProfileLinks({
    websiteUrl: 'javascript:alert(1)',
  });
  assert.equal(blocked.length, 0);
});

test('buildDefaultHandle and buildProfileShareUrl produce valid share slugs', () => {
  const fallback = buildDefaultHandle('あいう', 'AbC12345xyz');
  assert.match(fallback, /^[a-z0-9][a-z0-9_-]{1,31}$/);
  assert.equal(
    buildProfileShareUrl({ uid: 'uid1', handle: 'yuzu_dev' }, 'https://yuzucode.app'),
    'https://yuzucode.app/?u=yuzu_dev'
  );
});
