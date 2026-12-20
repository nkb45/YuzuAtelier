import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyVerifiedPublisherHandle,
  buildDefaultHandle,
  buildExternalProfileLinks,
  buildProfileShareUrl,
  computeProfileCompleteness,
  fnv1aHash,
  generateProfileBanner,
  isAdminHandle,
  isReservedProfileHandle,
  isValidProfileHandle,
  isVerifiedAdminAuthorUid,
  normalizeProfileHandle,
  PROFILE_GRADIENT_PRESETS,
  RESERVED_PROFILE_HANDLES,
  resolveProfileBannerStyle,
  resolveVerifiedPublisherHandle,
  validatePublicProfileDraft,
  validateSocialHandle,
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

test('computeProfileCompleteness counts all 5 required criteria accurately', () => {
  const empty = computeProfileCompleteness({
    displayName: '',
    bio: '   ',
    photoURL: '',
    atcoderHandle: '',
    codeforcesHandle: '',
    githubHandle: '',
    isPublic: false,
  });
  assert.equal(empty.completed, 0);
  assert.equal(empty.total, 5);
  assert.equal(empty.ratio, 0);

  const partial = computeProfileCompleteness({
    displayName: 'Yuzu Dev',
    bio: 'C++20 enthusiast',
    photoURL: '',
    atcoderHandle: 'bad handle!',
    codeforcesHandle: '',
    githubHandle: '',
    isPublic: true,
  });
  assert.equal(partial.completed, 3);
  assert.equal(partial.ratio, 0.6);

  const full = computeProfileCompleteness(
    {
      displayName: 'Yuzu Dev',
      bio: 'C++20 enthusiast',
      photoURL: '',
      atcoderHandle: 'yuzu_cp',
      codeforcesHandle: '',
      githubHandle: '',
      isPublic: true,
    },
    'https://example.com/avatar.png'
  );
  assert.equal(full.completed, 5);
  assert.equal(full.ratio, 1);
});

test('generateProfileBanner is deterministic and stays inside citrus hue and contrast bounds', () => {
  assert.equal(fnv1aHash('uid_alpha'), fnv1aHash('uid_alpha'));
  const a1 = generateProfileBanner('uid_alpha');
  const a2 = generateProfileBanner('uid_alpha');
  assert.deepEqual(a1, a2);

  for (const seed of ['uid_alpha', 'yuzu_123', 'nqb', 'coder-99', '']) {
    const banner = generateProfileBanner(seed);
    assert.ok(banner.hue1 >= 28 && banner.hue1 <= 92, `hue1 out of range: ${banner.hue1}`);
    assert.ok(banner.hue2 >= 28 && banner.hue2 <= 92, `hue2 out of range: ${banner.hue2}`);
    assert.ok(banner.sat1 >= 48 && banner.sat1 <= 68, `sat1 out of range: ${banner.sat1}`);
    assert.ok(banner.sat2 >= 48 && banner.sat2 <= 68, `sat2 out of range: ${banner.sat2}`);
    assert.ok(banner.light1 >= 22 && banner.light1 <= 42, `light1 out of range: ${banner.light1}`);
    assert.ok(banner.light2 >= 22 && banner.light2 <= 42, `light2 out of range: ${banner.light2}`);
    assert.ok(banner.backgroundImage.includes('linear-gradient'));
  }
});

test('resolveProfileBannerStyle prioritizes gradient presets and explicit bannerColor over generated fallback', () => {
  const preset = PROFILE_GRADIENT_PRESETS[1];
  const fromPreset = resolveProfileBannerStyle(preset.colorToken, 'uid_abc');
  assert.equal(fromPreset.isGenerated, false);
  assert.equal(fromPreset.presetId, preset.id);
  assert.equal(fromPreset.backgroundImage, preset.gradient);

  const customSolid = resolveProfileBannerStyle('#1D4ED8', 'uid_abc');
  assert.equal(customSolid.isGenerated, false);
  assert.equal(customSolid.backgroundColor, '#1D4ED8');
  assert.equal(customSolid.backgroundImage, undefined);

  const generated = resolveProfileBannerStyle(undefined, 'uid_abc');
  assert.equal(generated.isGenerated, true);
  assert.ok(generated.backgroundImage?.includes('linear-gradient'));
});

test('validateSocialHandle matches firestore.rules handle constraints', () => {
  assert.equal(validateSocialHandle('atcoder', 'tourist_123').valid, true);
  assert.equal(validateSocialHandle('atcoder', 'https://atcoder.jp/users/tourist').valid, false);
  assert.equal(validateSocialHandle('atcoder', 'bad-name').valid, false);

  assert.equal(validateSocialHandle('codeforces', 'Benq.cf_1-2').valid, true);
  assert.equal(validateSocialHandle('codeforces', 'bad handle').valid, false);

  assert.equal(validateSocialHandle('github', '@octocat-1').valid, true);
  assert.equal(validateSocialHandle('github', '@octocat-1').normalized, 'octocat-1');
  assert.equal(validateSocialHandle('github', 'bad_name').valid, false);
  assert.equal(validateSocialHandle('github', 'a'.repeat(41)).valid, false);
  assert.equal(validateSocialHandle('github', '').valid, true);
});

test('resolveVerifiedPublisherHandle and applyVerifiedPublisherHandle ignore spoofed manifest authorHandle', () => {
  assert.equal(resolveVerifiedPublisherHandle(null), undefined);
  assert.equal(resolveVerifiedPublisherHandle(undefined), undefined);
  assert.equal(resolveVerifiedPublisherHandle({ handle: '' }), undefined);
  assert.equal(resolveVerifiedPublisherHandle({ handle: '!!!' }), undefined);
  assert.equal(resolveVerifiedPublisherHandle({ handle: 'real_creator!' }), 'real_creator');

  const spoofedManifest = {
    id: 'plugin.evil.spoof',
    name: 'spoof',
    authorHandle: 'nqb',
  };

  // No public profile -> authorHandle must be omitted completely
  const noProfile = applyVerifiedPublisherHandle(spoofedManifest, null);
  assert.equal(noProfile.authorHandle, undefined);
  assert.equal('authorHandle' in noProfile.manifest, false);
  assert.equal(noProfile.manifest.authorHandle, undefined);

  // Different public profile -> only the profile handle is used, never manifest.authorHandle
  const withProfile = applyVerifiedPublisherHandle(spoofedManifest, { handle: 'alice_dev' });
  assert.equal(withProfile.authorHandle, 'alice_dev');
  assert.equal(withProfile.manifest.authorHandle, 'alice_dev');

  // Original input object is not mutated
  assert.equal(spoofedManifest.authorHandle, 'nqb');
});

test('isVerifiedAdminAuthorUid matches strictly against verified admin UIDs', () => {
  const adminUids = new Set(['uid_real_admin']);
  assert.equal(isVerifiedAdminAuthorUid('uid_real_admin', adminUids), true);
  assert.equal(isVerifiedAdminAuthorUid('uid_attacker', adminUids), false);
  assert.equal(isVerifiedAdminAuthorUid('nqb', adminUids), false);
  assert.equal(isVerifiedAdminAuthorUid(undefined, adminUids), false);
  assert.equal(isVerifiedAdminAuthorUid('uid_real_admin', new Set()), false);
  assert.equal(isVerifiedAdminAuthorUid('uid_real_admin', ['uid_real_admin']), true);
});

test('RESERVED_PROFILE_HANDLES all conform to Firestore handle regex and isReservedProfileHandle checks normalized forms', () => {
  assert.ok(RESERVED_PROFILE_HANDLES.length >= 9);
  for (const h of RESERVED_PROFILE_HANDLES) {
    assert.equal(normalizeProfileHandle(h), h, `reserved handle must already be normalized: ${h}`);
    assert.equal(isValidProfileHandle(h), true, `reserved handle must match firestore regex: ${h}`);
    assert.equal(isReservedProfileHandle(h), true);
    assert.equal(isReservedProfileHandle(`  @${h.toUpperCase()} `), true);
  }

  for (const expected of ['nqb', 'yuzu', 'yuzucode', 'official', 'admin', 'support', 'system', 'root', 'moderator']) {
    assert.equal(isReservedProfileHandle(expected), true);
  }

  assert.equal(isReservedProfileHandle('alice_dev'), false);
  assert.equal(isReservedProfileHandle('nqb_fan'), false);
  assert.equal(isReservedProfileHandle(''), false);
  assert.equal(isReservedProfileHandle(null), false);
});

test('isValidProfileHandle matches firestore.rules handle pattern exactly', () => {
  assert.equal(isValidProfileHandle('ab'), true);
  assert.equal(isValidProfileHandle('a1_b-2'), true);
  assert.equal(isValidProfileHandle('a'.repeat(32)), true);
  assert.equal(isValidProfileHandle('a'), false);
  assert.equal(isValidProfileHandle('a'.repeat(33)), false);
  assert.equal(isValidProfileHandle('_leading'), false);
  assert.equal(isValidProfileHandle('-leading'), false);
  assert.equal(isValidProfileHandle('UpperCase'), false);
  assert.equal(isValidProfileHandle('has.dot'), false);
  assert.equal(isValidProfileHandle(null), false);
});
