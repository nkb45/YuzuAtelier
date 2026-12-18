import { CppStandard, PublicProfile, PublicProfileDraft } from '../types';

export const PROFILE_BANNER_PRESETS = [
  '#D97706',
  '#B45309',
  '#0F766E',
  '#1D4ED8',
  '#4338CA',
  '#9333EA',
  '#BE123C',
  '#334155',
] as const;

const HANDLE_REGEX = /^[a-z0-9][a-z0-9_-]{1,31}$/;
const UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ATCODER_REGEX = /^[a-zA-Z0-9_]*$/;
const CODEFORCES_REGEX = /^[a-zA-Z0-9_.-]*$/;
const GITHUB_REGEX = /^[a-zA-Z0-9-]*$/;
const HTTPS_URL_REGEX = /^https:\/\/.+$/i;
const COLOR_TOKEN_REGEX = /^#[0-9a-fA-F]{3,8}$|^(rgb|hsl)a?\(.+\)$/;

export function normalizeProfileHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export function isAdminHandle(handle?: string | null): boolean {
  if (!handle) return false;
  return normalizeProfileHandle(handle) === 'nqb';
}

export function buildDefaultHandle(displayName?: string | null, uid?: string): string {
  const fromName = normalizeProfileHandle(displayName || '');
  if (HANDLE_REGEX.test(fromName)) {
    return fromName.slice(0, 32);
  }
  const suffix = (uid || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8) || 'creator';
  const candidate = `yuzu_${suffix}`;
  return candidate.slice(0, 32);
}

export function isValidUidFormat(value: string): boolean {
  return UID_REGEX.test(value.trim());
}

export function isValidBannerColor(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 3 && trimmed.length <= 64 && COLOR_TOKEN_REGEX.test(trimmed);
}

export function sanitizeText(value: string | undefined | null, maxLen: number): string {
  return (value || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

export function normalizeWebsiteUrl(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim().slice(0, 240);
  if (!trimmed) return '';
  if (HTTPS_URL_REGEX.test(trimmed)) return trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return `https://${trimmed}`.slice(0, 240);
  }
  return trimmed;
}

export type PublicProfileValidationResult =
  | { valid: true; draft: PublicProfileDraft }
  | { valid: false; error: string };

export function validatePublicProfileDraft(raw: PublicProfileDraft): PublicProfileValidationResult {
  const handle = normalizeProfileHandle(raw.handle || '');
  if (handle.length < 2 || handle.length > 32 || !HANDLE_REGEX.test(handle)) {
    return {
      valid: false,
      error: 'Handle must be 2–32 characters using lowercase letters, numbers, "_" or "-", starting with a letter or number.',
    };
  }

  const displayName = sanitizeText(raw.displayName, 48);
  if (!displayName) {
    return { valid: false, error: 'Display name is required (1–48 characters).' };
  }

  const bio = (raw.bio || '').replace(/[<>]/g, '').trim().slice(0, 300);

  const photoURL = (raw.photoURL || '').trim().slice(0, 500);
  if (photoURL && !HTTPS_URL_REGEX.test(photoURL)) {
    return { valid: false, error: 'Avatar URL must start with https://.' };
  }

  const bannerColorRaw = (raw.bannerColor || '').trim();
  if (bannerColorRaw && !isValidBannerColor(bannerColorRaw)) {
    return { valid: false, error: 'Banner color must be a valid hex or CSS color.' };
  }

  const favoriteStandard: CppStandard | undefined =
    raw.favoriteStandard === 'cpp17' ||
    raw.favoriteStandard === 'cpp20' ||
    raw.favoriteStandard === 'cpp23'
      ? raw.favoriteStandard
      : undefined;

  const atcoderHandle = (raw.atcoderHandle || '').trim();
  if (atcoderHandle.length > 40 || !ATCODER_REGEX.test(atcoderHandle)) {
    return { valid: false, error: 'AtCoder ID may only contain letters, numbers, and "_" (max 40 chars).' };
  }

  const codeforcesHandle = (raw.codeforcesHandle || '').trim();
  if (codeforcesHandle.length > 40 || !CODEFORCES_REGEX.test(codeforcesHandle)) {
    return { valid: false, error: 'Codeforces handle may only contain letters, numbers, "_", ".", or "-" (max 40 chars).' };
  }

  const githubHandle = (raw.githubHandle || '').trim().replace(/^@+/, '');
  if (githubHandle.length > 40 || !GITHUB_REGEX.test(githubHandle)) {
    return { valid: false, error: 'GitHub username may only contain letters, numbers, and "-" (max 40 chars).' };
  }

  const websiteUrl = normalizeWebsiteUrl(raw.websiteUrl);
  if (websiteUrl && !HTTPS_URL_REGEX.test(websiteUrl)) {
    return { valid: false, error: 'Website URL must use https://.' };
  }

  return {
    valid: true,
    draft: {
      handle,
      displayName,
      bio,
      ...(photoURL ? { photoURL } : { photoURL: '' }),
      ...(bannerColorRaw ? { bannerColor: bannerColorRaw } : {}),
      ...(favoriteStandard ? { favoriteStandard } : {}),
      atcoderHandle,
      codeforcesHandle,
      githubHandle,
      websiteUrl,
      isPublic: Boolean(raw.isPublic),
    },
  };
}

export interface ExternalProfileLink {
  id: 'atcoder' | 'codeforces' | 'github' | 'website';
  label: string;
  value: string;
  href: string;
}

export function buildExternalProfileLinks(profile: Pick<
  PublicProfile,
  'atcoderHandle' | 'codeforcesHandle' | 'githubHandle' | 'websiteUrl'
>): ExternalProfileLink[] {
  const links: ExternalProfileLink[] = [];
  if (profile.atcoderHandle && ATCODER_REGEX.test(profile.atcoderHandle)) {
    links.push({
      id: 'atcoder',
      label: 'AtCoder',
      value: profile.atcoderHandle,
      href: `https://atcoder.jp/users/${encodeURIComponent(profile.atcoderHandle)}`,
    });
  }
  if (profile.codeforcesHandle && CODEFORCES_REGEX.test(profile.codeforcesHandle)) {
    links.push({
      id: 'codeforces',
      label: 'Codeforces',
      value: profile.codeforcesHandle,
      href: `https://codeforces.com/profile/${encodeURIComponent(profile.codeforcesHandle)}`,
    });
  }
  if (profile.githubHandle && GITHUB_REGEX.test(profile.githubHandle)) {
    links.push({
      id: 'github',
      label: 'GitHub',
      value: `@${profile.githubHandle}`,
      href: `https://github.com/${encodeURIComponent(profile.githubHandle)}`,
    });
  }
  if (profile.websiteUrl && HTTPS_URL_REGEX.test(profile.websiteUrl)) {
    links.push({
      id: 'website',
      label: 'Website',
      value: profile.websiteUrl.replace(/^https:\/\//i, ''),
      href: profile.websiteUrl,
    });
  }
  return links;
}

export function buildProfileShareUrl(profile: Pick<PublicProfile, 'uid' | 'handle'>, origin?: string): string {
  const base = origin || (typeof window !== 'undefined' ? window.location.origin : '');
  const slug = profile.handle || profile.uid;
  return `${base}/?u=${encodeURIComponent(slug)}`;
}
