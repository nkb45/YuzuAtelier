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

export interface ProfileGradientPreset {
  id: string;
  label: string;
  /** Valid single CSS color token saved to Firestore `bannerColor` (no schema/rules change). */
  colorToken: string;
  /** Rendered CSS background-image gradient. */
  gradient: string;
}

export const PROFILE_GRADIENT_PRESETS: readonly ProfileGradientPreset[] = [
  {
    id: 'yuzu-amber',
    label: 'Yuzu Amber',
    colorToken: '#D97706',
    gradient: 'linear-gradient(135deg, #92400E 0%, #D97706 55%, #F59E0B 100%)',
  },
  {
    id: 'sudachi-lime',
    label: 'Sudachi Lime',
    colorToken: '#65A30D',
    gradient: 'linear-gradient(135deg, #365314 0%, #4D7C0F 52%, #84CC16 100%)',
  },
  {
    id: 'mikan-sunset',
    label: 'Mikan Sunset',
    colorToken: '#EA580C',
    gradient: 'linear-gradient(135deg, #9A3412 0%, #EA580C 55%, #F59E0B 100%)',
  },
  {
    id: 'kabosu-gold',
    label: 'Kabosu Gold',
    colorToken: '#CA8A04',
    gradient: 'linear-gradient(135deg, #713F12 0%, #A16207 52%, #EAB308 100%)',
  },
  {
    id: 'yuzu-leaf',
    label: 'Yuzu Leaf',
    colorToken: '#4D7C0F',
    gradient: 'linear-gradient(135deg, #1E3A1E 0%, #4D7C0F 56%, #A3B834 100%)',
  },
] as const;

export type SocialServiceId = 'atcoder' | 'codeforces' | 'github';

const HANDLE_REGEX = /^[a-z0-9][a-z0-9_-]{1,31}$/;

/**
 * Single source of truth for reserved handles (mirrored verbatim in firestore.rules).
 * Only verified admins may claim these handles.
 */
export const RESERVED_PROFILE_HANDLES = [
  'nqb',
  'yuzu',
  'yuzucode',
  'yuzuatelier',
  'official',
  'admin',
  'administrator',
  'support',
  'help',
  'system',
  'root',
  'moderator',
  'mod',
  'staff',
  'security',
  'api',
  'marketplace',
  'developer',
  'dev',
] as const;

const RESERVED_PROFILE_HANDLE_SET: ReadonlySet<string> = new Set(RESERVED_PROFILE_HANDLES);
const UID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ATCODER_REGEX = /^[a-zA-Z0-9_]*$/;
const CODEFORCES_REGEX = /^[a-zA-Z0-9_.-]*$/;
const GITHUB_REGEX = /^[a-zA-Z0-9-]*$/;
const HTTPS_URL_REGEX = /^https:\/\/.+$/i;
const COLOR_TOKEN_REGEX = /^#[0-9a-fA-F]{3,8}$|^(rgb|hsl)a?\(.+\)$/;

/**
 * Pure FNV-1a 32-bit string hash (no external dependencies).
 */
export function fnv1aHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface GeneratedProfileBanner {
  seed: string;
  hue1: number;
  hue2: number;
  sat1: number;
  sat2: number;
  light1: number;
  light2: number;
  angle: number;
  backgroundColor: string;
  backgroundImage: string;
}

/**
 * Deterministically generates a citrus-range (yellow-green to orange, hue 28–92°)
 * banner gradient from a UID or handle, with saturation/lightness bounded for
 * strong legibility in both light and dark themes.
 */
export function generateProfileBanner(seed: string): GeneratedProfileBanner {
  const normalizedSeed = (seed || 'yuzu-creator').trim() || 'yuzu-creator';
  const h1 = fnv1aHash(normalizedSeed);
  const h2 = fnv1aHash(`${normalizedSeed}:secondary`);
  const h3 = fnv1aHash(`${normalizedSeed}:angle`);

  // Citrus band: 28° (warm orange) .. 92° (yellow-green)
  const hueMin = 28;
  const hueSpan = 65; // inclusive max = 92
  const hue1 = hueMin + (h1 % hueSpan);
  const hueOffset = 14 + (h2 % 20);
  const hue2 = hueMin + (((hue1 - hueMin) + hueOffset) % hueSpan);

  // Bounded saturation (50–66%) and lightness (24–40%) for crisp contrast
  const sat1 = 50 + (h1 % 17);
  const sat2 = 48 + (h2 % 17);
  const light1 = 30 + (h3 % 11); // 30–40%
  const light2 = 22 + (h2 % 10); // 22–31%
  const angle = 115 + (h3 % 41); // 115–155deg

  const c1 = `hsl(${hue1} ${sat1}% ${light1}%)`;
  const c2 = `hsl(${hue2} ${sat2}% ${light2}%)`;
  const glow = `hsla(${Math.min(92, hue1 + 8)} ${Math.min(68, sat1 + 4)}% ${Math.min(54, light1 + 14)}% / 0.28)`;

  return {
    seed: normalizedSeed,
    hue1,
    hue2,
    sat1,
    sat2,
    light1,
    light2,
    angle,
    backgroundColor: c1,
    backgroundImage: `radial-gradient(ellipse 75% 110% at 88% 18%, ${glow} 0%, transparent 62%), linear-gradient(${angle}deg, ${c2} 0%, ${c1} 100%)`,
  };
}

export interface ResolvedProfileBannerStyle {
  backgroundColor: string;
  backgroundImage?: string;
  isGenerated: boolean;
  presetId?: string;
}

/**
 * Resolves the display banner style:
 * 1. If `bannerColor` matches one of the curated citrus gradient presets, render that gradient.
 * 2. Else if `bannerColor` is another valid color token, render that explicit color.
 * 3. Else deterministically generate a citrus gradient from `seed` (UID or handle).
 */
export function resolveProfileBannerStyle(
  bannerColor: string | undefined | null,
  seed: string
): ResolvedProfileBannerStyle {
  const trimmed = (bannerColor || '').trim();
  if (trimmed) {
    const preset = PROFILE_GRADIENT_PRESETS.find(
      (p) => p.colorToken.toLowerCase() === trimmed.toLowerCase()
    );
    if (preset) {
      return {
        backgroundColor: preset.colorToken,
        backgroundImage: preset.gradient,
        isGenerated: false,
        presetId: preset.id,
      };
    }
    if (isValidBannerColor(trimmed)) {
      return {
        backgroundColor: trimmed,
        isGenerated: false,
      };
    }
  }
  const gen = generateProfileBanner(seed);
  return {
    backgroundColor: gen.backgroundColor,
    backgroundImage: gen.backgroundImage,
    isGenerated: true,
  };
}

export interface SocialHandleValidation {
  valid: boolean;
  normalized: string;
  error?: string;
}

export const SOCIAL_SERVICE_META: Record<
  SocialServiceId,
  {
    label: string;
    prefix: string;
    placeholder: string;
    regex: RegExp;
    errorMessage: string;
  }
> = {
  atcoder: {
    label: 'AtCoder ID',
    prefix: 'atcoder.jp/users/',
    placeholder: 'tourist',
    regex: ATCODER_REGEX,
    errorMessage: 'Use letters, numbers, or "_" only (max 40 chars).',
  },
  codeforces: {
    label: 'Codeforces Handle',
    prefix: 'codeforces.com/profile/',
    placeholder: 'tourist',
    regex: CODEFORCES_REGEX,
    errorMessage: 'Use letters, numbers, "_", ".", or "-" only (max 40 chars).',
  },
  github: {
    label: 'GitHub Username',
    prefix: 'github.com/',
    placeholder: 'octocat',
    regex: GITHUB_REGEX,
    errorMessage: 'Use letters, numbers, or "-" only (max 40 chars).',
  },
};

/**
 * Validates a social handle against the exact regexes enforced in firestore.rules.
 * Always keeps handle-only values (rejects URLs).
 */
export function validateSocialHandle(
  service: SocialServiceId,
  raw: string | undefined | null
): SocialHandleValidation {
  const meta = SOCIAL_SERVICE_META[service];
  const trimmed = (raw || '').trim();
  const normalized = service === 'github' ? trimmed.replace(/^@+/, '') : trimmed;
  if (!normalized) {
    return { valid: true, normalized: '' };
  }
  if (normalized.length > 40) {
    return {
      valid: false,
      normalized,
      error: `${meta.label} must be 40 characters or fewer.`,
    };
  }
  if (!meta.regex.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: meta.errorMessage,
    };
  }
  return { valid: true, normalized };
}

export interface ProfileCompletenessItem {
  id: 'avatar' | 'bio' | 'displayName' | 'social' | 'public';
  label: string;
  done: boolean;
}

export interface ProfileCompletenessResult {
  completed: number;
  total: number;
  ratio: number;
  items: ProfileCompletenessItem[];
}

/**
 * Computes profile completeness across 5 items:
 * avatar, bio, display name, at least 1 valid social handle, and public visibility.
 */
export function computeProfileCompleteness(
  draft: Pick<
    PublicProfileDraft,
    'displayName' | 'bio' | 'photoURL' | 'atcoderHandle' | 'codeforcesHandle' | 'githubHandle' | 'isPublic'
  >,
  fallbackPhotoUrl?: string | null
): ProfileCompletenessResult {
  const avatarCandidate = (draft.photoURL || fallbackPhotoUrl || '').trim();
  const hasAvatar = Boolean(avatarCandidate && HTTPS_URL_REGEX.test(avatarCandidate));
  const hasBio = (draft.bio || '').trim().length > 0;
  const hasDisplayName = (draft.displayName || '').trim().length > 0;
  const hasSocial =
    ((draft.atcoderHandle || '').trim().length > 0 && validateSocialHandle('atcoder', draft.atcoderHandle).valid) ||
    ((draft.codeforcesHandle || '').trim().length > 0 && validateSocialHandle('codeforces', draft.codeforcesHandle).valid) ||
    ((draft.githubHandle || '').trim().length > 0 && validateSocialHandle('github', draft.githubHandle).valid);
  const isPublic = Boolean(draft.isPublic);

  const items: ProfileCompletenessItem[] = [
    { id: 'avatar', label: 'Avatar icon', done: hasAvatar },
    { id: 'displayName', label: 'Display name', done: hasDisplayName },
    { id: 'bio', label: 'Bio', done: hasBio },
    { id: 'social', label: 'At least one social handle', done: hasSocial },
    { id: 'public', label: 'Publicly listed', done: isPublic },
  ];

  const completed = items.filter((it) => it.done).length;
  const total = items.length;
  return {
    completed,
    total,
    ratio: total > 0 ? completed / total : 0,
    items,
  };
}

export function normalizeProfileHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export function isValidProfileHandle(handle?: string | null): boolean {
  if (typeof handle !== 'string') return false;
  return handle.length >= 2 && handle.length <= 32 && HANDLE_REGEX.test(handle);
}

export function isReservedProfileHandle(handle?: string | null): boolean {
  if (!handle || typeof handle !== 'string') return false;
  const normalized = normalizeProfileHandle(handle);
  return RESERVED_PROFILE_HANDLE_SET.has(normalized);
}

export function isAdminHandle(handle?: string | null): boolean {
  if (!handle) return false;
  return normalizeProfileHandle(handle) === 'nqb';
}

const STORED_AUTHOR_HANDLE_SANITIZE_RE = /[^a-zA-Z0-9_-]/g;

/**
 * Derive a publisher's authorHandle strictly from their fetched publicProfiles/{uid} record.
 * Returns undefined when no profile exists or the profile has no valid handle.
 */
export function resolveVerifiedPublisherHandle(
  profile?: { handle?: string | null } | null
): string | undefined {
  if (!profile || typeof profile.handle !== 'string') return undefined;
  const cleaned = profile.handle
    .replace(STORED_AUTHOR_HANDLE_SANITIZE_RE, '')
    .trim()
    .slice(0, 32);
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Strip any untrusted manifest.authorHandle and attach only the verified profile handle (if present).
 */
export function applyVerifiedPublisherHandle<T extends { authorHandle?: string }>(
  manifest: T,
  profile?: { handle?: string | null } | null
): { manifest: Omit<T, 'authorHandle'> & { authorHandle?: string }; authorHandle?: string } {
  const verifiedHandle = resolveVerifiedPublisherHandle(profile);
  const rest = { ...manifest };
  delete rest.authorHandle;
  if (verifiedHandle) {
    return {
      manifest: { ...rest, authorHandle: verifiedHandle },
      authorHandle: verifiedHandle,
    };
  }
  return { manifest: rest, authorHandle: undefined };
}

/**
 * Check whether an author UID belongs to the verified admin UID set.
 * Never grants admin status from a display handle string.
 */
export function isVerifiedAdminAuthorUid(
  authorUid?: string | null,
  adminUids?: ReadonlySet<string> | readonly string[] | null
): boolean {
  if (!authorUid || typeof authorUid !== 'string' || !adminUids) return false;
  const cleanUid = authorUid.trim();
  if (!cleanUid) return false;
  if (adminUids instanceof Set) {
    return adminUids.has(cleanUid);
  }
  if (Array.isArray(adminUids)) {
    return adminUids.includes(cleanUid);
  }
  return false;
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
