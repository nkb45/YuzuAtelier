export const DEFAULT_BOOTSTRAP_ADMIN_EMAILS = [
  'nqbcoder@gmail.com',
  'nkbwindow@outlook.jp',
] as const;
export const DEFAULT_BOOTSTRAP_ADMIN_EMAIL = DEFAULT_BOOTSTRAP_ADMIN_EMAILS[0];

export type AiAccessCheckReason =
  | 'ok'
  | 'email_not_verified'
  | 'allowlist_empty'
  | 'not_in_allowlist';

export interface AiAccessCheckResult {
  allowed: boolean;
  reason: AiAccessCheckReason;
}

export function parseAllowlistEmails(raw: string | undefined | null): Set<string> {
  if (typeof raw !== 'string' || !raw.trim()) return new Set();
  const emails = raw
    .split(/[,\n;]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0 && entry.includes('@'));
  return new Set(emails);
}

export function parseAllowlistUids(raw: string | undefined | null): Set<string> {
  if (typeof raw !== 'string' || !raw.trim()) return new Set();
  const uids = raw
    .split(/[,\n;]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && /^[A-Za-z0-9_-]{1,128}$/.test(entry));
  return new Set(uids);
}

export function parseAdminEmails(raw?: string | null): Set<string> {
  const admins = parseAllowlistEmails(raw);
  for (const email of DEFAULT_BOOTSTRAP_ADMIN_EMAILS) {
    admins.add(email.toLowerCase());
  }
  return admins;
}

export function isBootstrappedAdminEmail(
  email?: string | null,
  adminEmails?: Set<string>
): boolean {
  if (typeof email !== 'string' || !email.trim()) return false;
  const normalized = email.trim().toLowerCase();
  const set = adminEmails ?? parseAdminEmails();
  return set.has(normalized);
}

export function buildUidAllowlistDocId(uid: string): string {
  const cleaned = uid.trim();
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(cleaned)) {
    throw new Error('Invalid Firebase UID format.');
  }
  return `uid_${cleaned}`;
}

export async function buildEmailAllowlistDocIdBrowser(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@') || normalized.length > 254) {
    throw new Error('Enter a valid email address.');
  }
  const bytes = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `email_${hex}`;
}

export function evaluateAiAllowlistAccess(params: {
  uid: string;
  email?: string;
  emailVerified: boolean;
  allowedEmails: Set<string>;
  allowedUids: Set<string>;
}): AiAccessCheckResult {
  if (!params.emailVerified) {
    return { allowed: false, reason: 'email_not_verified' };
  }

  if (params.allowedEmails.size === 0 && params.allowedUids.size === 0) {
    return { allowed: false, reason: 'allowlist_empty' };
  }

  if (params.uid && params.allowedUids.has(params.uid)) {
    return { allowed: true, reason: 'ok' };
  }

  const normalizedEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
  if (normalizedEmail && params.allowedEmails.has(normalizedEmail)) {
    return { allowed: true, reason: 'ok' };
  }

  return { allowed: false, reason: 'not_in_allowlist' };
}
