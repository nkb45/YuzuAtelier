import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Blocks,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Link as LinkIcon,
  Palette,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import type { HydratedPublishedExtension } from '../services/extensionStoreService';
import {
  fetchPublicProfileByQuery,
  fetchPublicProfileByUid,
  fetchPublicProfilesDirectory,
  saveMyPublicProfile,
} from '../services/publicProfileService';
import {
  CppStandard,
  PublicProfile,
  PublicProfileDraft,
  ThemeDefinition,
} from '../types';
import { checkIsMarketplaceAdmin, ensurePublicAdminBadge, fetchVerifiedAdminUids } from '../services/marketplaceService';
import {
  buildDefaultHandle,
  buildExternalProfileLinks,
  buildProfileShareUrl,
  computeProfileCompleteness,
  isVerifiedAdminAuthorUid,
  normalizeProfileHandle,
  PROFILE_BANNER_PRESETS,
  PROFILE_GRADIENT_PRESETS,
  resolveProfileBannerStyle,
  SOCIAL_SERVICE_META,
  SocialServiceId,
  validatePublicProfileDraft,
  validateSocialHandle,
} from '../utils/publicProfileUtils';
import { ExtensionIcon } from './IconResolver';
import { buildThemeDefFromExtension } from './marketplace/marketplaceModel';
import { AnimatedModal } from './ui';

export type PublicProfileModalTab = 'profile' | 'edit' | 'directory';

export interface PublicProfileModalProps {
  open: boolean;
  targetQuery: string | null;
  fallbackAuthor?: {
    uid?: string;
    name?: string;
    photoUrl?: string;
  } | null;
  initialMode?: PublicProfileModalTab;
  publishedThemes: ThemeDefinition[];
  publishedExtensions?: HydratedPublishedExtension[];
  activeThemeId: string;
  onClose: () => void;
  onApplyTheme: (theme: ThemeDefinition) => void;
  onStartPreviewTheme?: (theme: ThemeDefinition) => void;
  onOpenThemeStore?: () => void;
  onOpenMarketplaceItem?: (tab: 'widgets' | 'plugins' | 'themes' | 'custom-widgets', itemId?: string) => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
}

function SocialServiceIcon({ service }: { service: SocialServiceId }) {
  if (service === 'github') {
    return (
      <svg
        viewBox="0 0 16 16"
        width="13"
        height="13"
        fill="currentColor"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
      </svg>
    );
  }
  const monogram = service === 'atcoder' ? 'AC' : 'CF';
  return (
    <span
      aria-hidden="true"
      className="w-[18px] h-[18px] border inline-flex items-center justify-center font-mono text-[9px] font-bold leading-none shrink-0 rounded-[var(--yuzu-control-radius)]"
      style={{
        borderColor: 'var(--yuzu-border-strong)',
        backgroundColor: 'var(--yuzu-surface)',
        color: 'var(--yuzu-text)',
      }}
    >
      {monogram}
    </span>
  );
}

function makeInitialDraft(user: User | null, existing: PublicProfile | null): PublicProfileDraft {
  if (existing) {
    return {
      handle: existing.handle,
      displayName: existing.displayName,
      bio: existing.bio,
      photoURL: existing.photoURL || '',
      bannerColor: existing.bannerColor || undefined,
      favoriteStandard: existing.favoriteStandard,
      atcoderHandle: existing.atcoderHandle || '',
      codeforcesHandle: existing.codeforcesHandle || '',
      githubHandle: existing.githubHandle || '',
      websiteUrl: existing.websiteUrl || '',
      isPublic: existing.isPublic,
    };
  }
  const fallbackName =
    user?.displayName || user?.email?.split('@')[0] || 'Yuzu Creator';
  return {
    handle: buildDefaultHandle(fallbackName, user?.uid),
    displayName: fallbackName.slice(0, 48),
    bio: '',
    photoURL: user?.photoURL || '',
    bannerColor: undefined,
    favoriteStandard: 'cpp20',
    atcoderHandle: '',
    codeforcesHandle: '',
    githubHandle: '',
    websiteUrl: '',
    isPublic: true,
  };
}

function formatErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  let msg = err.message;
  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      // fall through
    }
  }
  const lower = msg.toLowerCase();
  if (lower.includes('client is offline') || lower.includes('failed to get document')) {
    return 'Firestoreへ接続できませんでした（オフライン、またはプロキシ等で通信が遮断されている可能性があります）。ページを再読み込みして再試行してください。';
  }
  return msg;
}

export function PublicProfileModal({
  open,
  targetQuery,
  fallbackAuthor = null,
  initialMode = 'profile',
  publishedThemes,
  publishedExtensions = [],
  activeThemeId,
  onClose,
  onApplyTheme,
  onStartPreviewTheme,
  onOpenThemeStore,
  onOpenMarketplaceItem,
  onNotice,
}: PublicProfileModalProps) {
  const { user, openAuthModal, refreshAuthUser } = useAuth();
  const [tab, setTab] = useState<PublicProfileModalTab>(initialMode);
  const [portfolioTab, setPortfolioTab] = useState<'themes' | 'extensions'>('themes');
  const [activeQuery, setActiveQuery] = useState<string | null>(targetQuery);

  const [viewedProfile, setViewedProfile] = useState<PublicProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [directory, setDirectory] = useState<PublicProfile[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');

  const [draft, setDraft] = useState<PublicProfileDraft>(() => makeInitialDraft(user, null));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [verifiedAdminUids, setVerifiedAdminUids] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.all([
      fetchVerifiedAdminUids(),
      checkIsMarketplaceAdmin(user),
    ]).then(([uids, selfIsAdmin]) => {
      if (!active) return;
      const merged = new Set<string>(uids);
      if (selfIsAdmin && user?.uid && user.emailVerified) {
        merged.add(user.uid);
        void ensurePublicAdminBadge(user);
      }
      setVerifiedAdminUids(merged);
    });
    return () => {
      active = false;
    };
  }, [open, user]);

  // Sync props when opened or target changes
  useEffect(() => {
    if (!open) return;
    setTab(initialMode);
    setActiveQuery(targetQuery);
    setProfileError('');
    setSaveError('');
    setCopiedLink(false);
  }, [open, targetQuery, initialMode]);

  const loadedQueryRef = useRef<string | null>(null);

  // Reset loaded cache when modal closes or target changes explicitly
  useEffect(() => {
    if (!open) {
      loadedQueryRef.current = null;
    }
  }, [open]);

  // Load requested creator profile (skip redundant fetches when toggling between profile and edit tabs)
  useEffect(() => {
    if (!open) return;
    if (tab === 'directory') return;

    const queryToLoad =
      activeQuery || (tab === 'edit' && user ? user.uid : user?.uid || null);
    if (!queryToLoad) {
      setViewedProfile(null);
      return;
    }

    if (loadedQueryRef.current === queryToLoad) {
      return;
    }

    let cancelled = false;
    setLoadingProfile(true);
    setProfileError('');

    const loader =
      user && queryToLoad === user.uid
        ? fetchPublicProfileByUid(user.uid, { forceRefresh: true })
        : fetchPublicProfileByQuery(queryToLoad);

    void loader
      .then((found) => {
        if (cancelled) return;
        loadedQueryRef.current = queryToLoad;
        setViewedProfile(found);
        if (user && (found?.uid === user.uid || queryToLoad === user.uid)) {
          setDraft(makeInitialDraft(user, found));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setProfileError(formatErrorMessage(err, 'Failed to load creator profile.'));
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, tab, activeQuery, user]);

  // Load creators directory when viewing directory tab
  const refreshDirectory = () => {
    setLoadingDirectory(true);
    void fetchPublicProfilesDirectory()
      .then((list) => setDirectory(list))
      .catch((err) => {
        onNotice?.('err', formatErrorMessage(err, 'Failed to load creators directory.'));
      })
      .finally(() => setLoadingDirectory(false));
  };

  useEffect(() => {
    if (!open || tab !== 'directory') return;
    refreshDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);

  const effectiveTargetUid =
    viewedProfile?.uid ||
    (fallbackAuthor?.uid && activeQuery === fallbackAuthor.uid ? fallbackAuthor.uid : undefined) ||
    (user && (!activeQuery || activeQuery === user.uid) ? user.uid : undefined);

  const isOwnProfile = Boolean(user && effectiveTargetUid && user.uid === effectiveTargetUid);

  const creatorThemes = useMemo(() => {
    if (!effectiveTargetUid) return [];
    const byId = new Map<string, ThemeDefinition>();
    for (const t of publishedThemes) {
      if (t.authorUid === effectiveTargetUid) {
        byId.set(t.id, t);
      }
    }
    for (const ext of publishedExtensions) {
      if (ext.authorUid !== effectiveTargetUid || ext.status !== 'published' || ext.kind !== 'theme') {
        continue;
      }
      const themeId = ext.extensionId || ext.id;
      if (byId.has(themeId)) continue;
      const converted = buildThemeDefFromExtension({
        id: themeId,
        name: ext.displayName || ext.name,
        author: ext.author,
        authorUid: ext.authorUid,
        description: ext.description || 'Community theme for YuzuCode.',
        origin: 'community',
        version: ext.version,
        updatedAt: ext.updatedAt,
        tags: ext.tags || [],
        likeCount: ext.likeCount || 0,
        themeDoc: ext.themeDoc,
        manifestTheme: ext.manifest.theme,
        files: ext.filesMap,
      });
      if (converted) {
        byId.set(themeId, converted);
      }
    }
    return Array.from(byId.values());
  }, [publishedThemes, publishedExtensions, effectiveTargetUid]);

  const creatorExtensions = useMemo(() => {
    if (!effectiveTargetUid) return [];
    return publishedExtensions.filter(
      (e) => e.authorUid === effectiveTargetUid && e.status === 'published' && e.kind !== 'theme'
    );
  }, [publishedExtensions, effectiveTargetUid]);

  useEffect(() => {
    if (!open || tab !== 'profile') return;
    if (creatorThemes.length === 0 && creatorExtensions.length > 0) {
      setPortfolioTab('extensions');
    } else {
      setPortfolioTab('themes');
    }
  }, [open, tab, effectiveTargetUid, creatorThemes.length, creatorExtensions.length]);

  const totalLikes = useMemo(
    () =>
      creatorThemes.reduce((sum, t) => sum + (t.likeCount || 0), 0) +
      creatorExtensions.reduce((sum, e) => sum + (e.likeCount || 0), 0),
    [creatorThemes, creatorExtensions]
  );

  const totalInstalls = useMemo(
    () => creatorExtensions.reduce((sum, e) => sum + (e.installCount || 0), 0),
    [creatorExtensions]
  );

  const externalLinks = useMemo(
    () => (viewedProfile ? buildExternalProfileLinks(viewedProfile) : []),
    [viewedProfile]
  );

  const filteredDirectory = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q) ||
        p.bio.toLowerCase().includes(q) ||
        (p.atcoderHandle || '').toLowerCase().includes(q) ||
        (p.codeforcesHandle || '').toLowerCase().includes(q) ||
        (p.githubHandle || '').toLowerCase().includes(q)
    );
  }, [directory, directorySearch]);

  const draftSeed = user?.uid || draft.handle || 'yuzu-creator';
  const draftBannerStyle = useMemo(
    () => resolveProfileBannerStyle(draft.bannerColor, draftSeed),
    [draft.bannerColor, draftSeed]
  );

  const profileCompleteness = useMemo(
    () => computeProfileCompleteness(draft, user?.photoURL),
    [draft, user?.photoURL]
  );

  const socialValidation = useMemo(
    () => ({
      atcoder: validateSocialHandle('atcoder', draft.atcoderHandle),
      codeforces: validateSocialHandle('codeforces', draft.codeforcesHandle),
      github: validateSocialHandle('github', draft.githubHandle),
    }),
    [draft.atcoderHandle, draft.codeforcesHandle, draft.githubHandle]
  );

  const previewLinks = useMemo(
    () =>
      buildExternalProfileLinks({
        atcoderHandle: socialValidation.atcoder.valid ? socialValidation.atcoder.normalized : undefined,
        codeforcesHandle: socialValidation.codeforces.valid ? socialValidation.codeforces.normalized : undefined,
        githubHandle: socialValidation.github.valid ? socialValidation.github.normalized : undefined,
        websiteUrl: draft.websiteUrl,
      }),
    [socialValidation, draft.websiteUrl]
  );

  const handleCopyShareLink = async (profileToShare: Pick<PublicProfile, 'uid' | 'handle'>) => {
    const url = buildProfileShareUrl(profileToShare);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      onNotice?.('ok', `Copied share link: ${url}`);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      onNotice?.('err', 'Clipboard access unavailable in this context.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('signin');
      return;
    }

    let actor = user;
    if (!actor.emailVerified) {
      setSaving(true);
      try {
        const verified = await refreshAuthUser();
        if (!verified || !auth.currentUser?.emailVerified) {
          openAuthModal('verify');
          setSaveError('Please verify your email address before saving your public profile.');
          return;
        }
        actor = auth.currentUser;
      } finally {
        setSaving(false);
      }
    }

    const validation = validatePublicProfileDraft(draft);
    if (!validation.valid) {
      setSaveError(validation.error);
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const knownExists =
        viewedProfile?.uid === actor.uid
          ? true
          : loadedQueryRef.current === actor.uid
          ? false
          : undefined;
      const saved = await saveMyPublicProfile(actor, validation.draft, knownExists);
      loadedQueryRef.current = saved.uid;
      setViewedProfile(saved);
      setDraft(makeInitialDraft(actor, saved));
      setActiveQuery(saved.uid);
      setTab('profile');
      onNotice?.(
        'ok',
        saved.isPublic
          ? `Public profile @${saved.handle} saved!`
          : `Profile @${saved.handle} saved as private draft.`
      );
    } catch (err) {
      const msg = formatErrorMessage(err, 'Failed to save public profile.');
      setSaveError(msg);
      onNotice?.('err', msg);
    } finally {
      setSaving(false);
    }
  };

  const resolvedName =
    viewedProfile?.displayName ||
    (isOwnProfile ? user?.displayName || user?.email?.split('@')[0] : fallbackAuthor?.name) ||
    'Creator Profile';
  const resolvedPhoto =
    viewedProfile?.photoURL ||
    (isOwnProfile ? user?.photoURL : fallbackAuthor?.photoUrl) ||
    undefined;
  const resolvedBannerStyle = resolveProfileBannerStyle(
    viewedProfile?.bannerColor,
    viewedProfile?.uid || effectiveTargetUid || fallbackAuthor?.uid || viewedProfile?.handle || resolvedName
  );

  const renderBusinessCardPreview = () => {
    const previewName = draft.displayName.trim() || 'Your Name';
    const previewHandle = draft.handle.trim() || 'handle';
    const previewPhoto = (draft.photoURL || user?.photoURL || '').trim();
    const validPreviewPhoto = /^https:\/\/.+$/i.test(previewPhoto) ? previewPhoto : '';
    const isPreviewAdmin = isVerifiedAdminAuthorUid(user?.uid, verifiedAdminUids);

    return (
      <div
        className="border overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--yuzu-bg)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
      >
        {/* Banner */}
        <div
          className="h-20 w-full relative overflow-hidden"
          style={{
            backgroundColor: draftBannerStyle.backgroundColor,
            backgroundImage: draftBannerStyle.backgroundImage,
          }}
        >
          <div className="absolute inset-0 yuzu-banner-texture-subtle" />
          <div
            className="absolute inset-x-0 bottom-0 h-8"
            style={{
              background:
                'linear-gradient(to top, color-mix(in srgb, #000000 28%, transparent) 0%, transparent 100%)',
            }}
          />
          {!draft.isPublic && (
            <span
              className="absolute top-2 right-2 px-1.5 py-0.5 text-[10px] font-medium border rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: 'rgba(17, 20, 17, 0.72)',
                borderColor: 'rgba(255, 255, 255, 0.2)',
                color: '#FDE68A',
              }}
            >
              Draft
            </span>
          )}
        </div>

        <div className="px-4 pb-4 -mt-7 relative z-10 space-y-3">
          {/* Avatar + Standard */}
          <div className="flex items-end justify-between gap-2">
            {validPreviewPhoto ? (
              <img
                src={validPreviewPhoto}
                alt={previewName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 object-cover border-2 shrink-0 rounded-[var(--yuzu-control-radius)]"
                style={{
                  borderColor: 'var(--yuzu-bg)',
                  backgroundColor: 'var(--yuzu-surface)',
                  boxShadow: '0 0 0 1px var(--yuzu-border-strong)',
                }}
              />
            ) : (
              <div
                className="w-14 h-14 border-2 flex items-center justify-center font-display font-bold text-lg shrink-0 rounded-[var(--yuzu-control-radius)]"
                style={{
                  borderColor: 'var(--yuzu-bg)',
                  backgroundColor: draftBannerStyle.backgroundColor,
                  backgroundImage: draftBannerStyle.backgroundImage,
                  color: '#FFFFFF',
                  boxShadow: '0 0 0 1px var(--yuzu-border-strong)',
                }}
              >
                {previewName.slice(0, 2).toUpperCase()}
              </div>
            )}
            {draft.favoriteStandard && (
              <span
                className="text-[10px] font-mono pb-0.5"
                style={{ color: 'var(--yuzu-text-subtle)' }}
              >
                {draft.favoriteStandard.toUpperCase()}
              </span>
            )}
          </div>

          {/* Name / Handle / Admin badge */}
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display font-bold text-sm truncate">{previewName}</span>
              {isPreviewAdmin && (
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold shrink-0"
                  style={{ color: 'var(--yuzu-accent)' }}
                  title="Verified Admin Creator"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Admin</span>
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono truncate" style={{ color: 'var(--yuzu-accent)' }}>
              @{previewHandle}
            </div>
          </div>

          {/* Bio */}
          {draft.bio.trim() ? (
            <p className="text-[11.5px] leading-relaxed whitespace-pre-wrap line-clamp-4" style={{ color: 'var(--yuzu-text-muted)' }}>
              {draft.bio.trim()}
            </p>
          ) : (
            <p className="text-[11px] italic" style={{ color: 'var(--yuzu-text-subtle)' }}>
              Add a short bio to introduce yourself to other creators.
            </p>
          )}

          {/* Social Links */}
          {previewLinks.length > 0 && (
            <div
              className="pt-2.5 border-t flex flex-wrap gap-1.5"
              style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
            >
              {previewLinks.map((lnk) => (
                <span
                  key={lnk.id}
                  className="px-2 py-1 border inline-flex items-center gap-1 text-[10.5px] rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text-muted)',
                  }}
                >
                  {lnk.id === 'atcoder' || lnk.id === 'codeforces' || lnk.id === 'github' ? (
                    <SocialServiceIcon service={lnk.id} />
                  ) : (
                    <LinkIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-mono truncate max-w-[120px]">{lnk.value}</span>
                </span>
              ))}
            </div>
          )}

          {/* Profile Completeness */}
          <div
            className="pt-3 border-t space-y-2"
            style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium" style={{ color: 'var(--yuzu-text)' }}>
                Profile completeness
              </span>
              <span className="font-mono tabular-nums font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
                {profileCompleteness.completed}/{profileCompleteness.total}
              </span>
            </div>
            <div
              className="w-full h-1.5 overflow-hidden rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}
              role="progressbar"
              aria-valuenow={profileCompleteness.completed}
              aria-valuemin={0}
              aria-valuemax={profileCompleteness.total}
              aria-label="Profile completeness"
            >
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${Math.round(profileCompleteness.ratio * 100)}%`,
                  backgroundColor: 'var(--yuzu-accent)',
                }}
              />
            </div>
            <ul className="grid grid-cols-1 gap-1 pt-0.5">
              {profileCompleteness.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-1.5 text-[10.5px]"
                  style={{ color: item.done ? 'var(--yuzu-text-muted)' : 'var(--yuzu-text-subtle)' }}
                >
                  {item.done ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
                  ) : (
                    <Circle className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                  )}
                  <span className={item.done ? 'line-through opacity-75' : ''}>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      ariaLabelledBy="public-profile-modal-title"
      containerClassName="flex items-center justify-center p-3 sm:p-5"
      backdropClassName="bg-black/55 backdrop-blur-[4px]"
      panelClassName="yuzu-modal w-full max-w-4xl max-h-[88vh] border flex flex-col overflow-hidden"
      panelStyle={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-border-strong)',
        color: 'var(--yuzu-text)',
        boxShadow:
          'inset 0 1px 0 color-mix(in srgb, #ffffff 8%, transparent), 0 32px 64px -24px rgba(0, 0, 0, 0.5)',
      }}
    >
        {/* Top Modal Header */}
        <header
          className="px-5 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-header-bg)',
            borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 80%, transparent)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <h2 id="public-profile-modal-title" className="font-display font-semibold text-sm tracking-tight truncate">
              {tab === 'directory'
                ? 'YuzuCode Creators'
                : tab === 'edit'
                ? 'Edit Public Profile'
                : resolvedName}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <nav className="flex items-center gap-1 text-xs" aria-label="Profile navigation">
              <button
                type="button"
                onClick={() => setTab('directory')}
                className="px-2.5 py-1 flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: tab === 'directory' ? 'var(--yuzu-active-tint)' : 'transparent',
                  color: tab === 'directory' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                }}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Creators</span>
              </button>

              {user && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveQuery(user.uid);
                      setTab('profile');
                    }}
                    className="px-2.5 py-1 flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor:
                        tab === 'profile' && isOwnProfile ? 'var(--yuzu-active-tint)' : 'transparent',
                      color:
                        tab === 'profile' && isOwnProfile ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">My Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveQuery(user.uid);
                      if (!viewedProfile || viewedProfile.uid !== user.uid) {
                        setDraft(makeInitialDraft(user, null));
                      }
                      setTab('edit');
                    }}
                    className="px-2.5 py-1 flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: tab === 'edit' ? 'var(--yuzu-active-tint)' : 'transparent',
                      color: tab === 'edit' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </>
              )}
            </nav>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile dialog"
              className="p-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* ============================================================== */}
          {/* TAB 1: CREATORS DIRECTORY                                      */}
          {/* ============================================================== */}
          {tab === 'directory' && (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--yuzu-text-subtle)' }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    placeholder="Search creators by name, @handle, AtCoder, or GitHub..."
                    aria-label="Search creators"
                    className="w-full pl-8 pr-3 py-1.5 border text-xs outline-none rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text)',
                    }}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={refreshDirectory}
                    disabled={loadingDirectory}
                    className="px-2.5 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text-muted)',
                    }}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingDirectory ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>

                  {!user ? (
                    <button
                      type="button"
                      onClick={() => openAuthModal('signin')}
                      className="px-3 py-1.5 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-accent)',
                        color: 'var(--yuzu-accent-text)',
                      }}
                    >
                      Create My Profile
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveQuery(user.uid);
                        setTab('edit');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-accent)',
                        color: 'var(--yuzu-accent-text)',
                      }}
                    >
                      Edit My Profile
                    </button>
                  )}
                </div>
              </div>

              {loadingDirectory ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-label="Loading public creators">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="border overflow-hidden"
                      style={{
                        backgroundColor: 'var(--yuzu-bg)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-card-radius)',
                      }}
                    >
                      <div className="h-10 yuzu-skeleton" />
                      <div className="p-4 -mt-5 space-y-2.5">
                        <div className="w-11 h-11 yuzu-skeleton border-2" style={{ borderColor: 'var(--yuzu-bg)' }} />
                        <div className="h-3.5 w-1/2 yuzu-skeleton" />
                        <div className="h-2.5 w-1/3 yuzu-skeleton" />
                        <div className="h-3 w-5/6 yuzu-skeleton" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredDirectory.length === 0 ? (
                <div
                  className="border p-12 text-center space-y-2.5"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-card-radius)',
                  }}
                >
                  <Users className="w-7 h-7 mx-auto" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                  <div className="font-display font-semibold text-sm">No Public Creators Found</div>
                  <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {directorySearch
                      ? 'Try another search keyword or @handle.'
                      : 'Be the first to publish your public YuzuCode creator card.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredDirectory.map((creator) => {
                    const creatorPubExts = publishedExtensions.filter(
                      (e) => e.authorUid === creator.uid && e.status === 'published'
                    );
                    const themeExtIds = new Set(
                      creatorPubExts
                        .filter((e) => e.kind === 'theme')
                        .map((e) => e.extensionId || e.id)
                    );
                    const legacyThemeCount = publishedThemes.filter(
                      (t) => t.authorUid === creator.uid && !themeExtIds.has(t.id)
                    ).length;
                    const themeCount = legacyThemeCount + themeExtIds.size;
                    const extCount = creatorPubExts.filter((e) => e.kind !== 'theme').length;
                    const creatorBanner = resolveProfileBannerStyle(
                      creator.bannerColor,
                      creator.uid || creator.handle || creator.displayName
                    );
                    return (
                      <button
                        key={creator.uid}
                        type="button"
                        onClick={() => {
                          setActiveQuery(creator.uid);
                          setViewedProfile(creator);
                          setTab('profile');
                        }}
                        className="group yuzu-atelier-card border text-left overflow-hidden cursor-pointer flex flex-col"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                        }}
                      >
                        {/* Textured Banner Strip */}
                        <div
                          className="h-11 w-full relative overflow-hidden"
                          style={{
                            backgroundColor: creatorBanner.backgroundColor,
                            backgroundImage: creatorBanner.backgroundImage,
                          }}
                        >
                          <div className="absolute inset-0 yuzu-banner-texture-subtle" />
                        </div>

                        <div className="px-4 pb-4 -mt-5 relative z-10 flex flex-col gap-2.5 flex-1">
                          <div className="flex items-end justify-between gap-2">
                            {creator.photoURL ? (
                              <img
                                src={creator.photoURL}
                                alt={creator.displayName}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 object-cover border-2 shrink-0 rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  borderColor: 'var(--yuzu-bg)',
                                  boxShadow: '0 0 0 1px var(--yuzu-border-strong), 0 6px 14px -8px rgba(0, 0, 0, 0.35)',
                                }}
                              />
                            ) : (
                              <div
                                className="w-11 h-11 border-2 flex items-center justify-center font-display font-bold text-sm shrink-0 rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  borderColor: 'var(--yuzu-bg)',
                                  backgroundColor: creatorBanner.backgroundColor,
                                  backgroundImage: creatorBanner.backgroundImage,
                                  color: '#FFFFFF',
                                  boxShadow: '0 0 0 1px var(--yuzu-border-strong), 0 6px 14px -8px rgba(0, 0, 0, 0.35)',
                                }}
                              >
                                {creator.displayName.slice(0, 2).toUpperCase()}
                              </div>
                            )}

                            {creator.favoriteStandard && (
                              <span
                                className="text-[10px] font-mono font-medium shrink-0 pb-0.5"
                                style={{ color: 'var(--yuzu-text-subtle)' }}
                              >
                                {creator.favoriteStandard.toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-display font-semibold text-sm truncate group-hover:text-[var(--yuzu-accent)] transition-colors">
                                {creator.displayName}
                              </span>
                              {isVerifiedAdminAuthorUid(creator.uid, verifiedAdminUids) && (
                                <ShieldCheck
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: 'var(--yuzu-accent)' }}
                                  aria-label="Admin Creator"
                                />
                              )}
                            </div>
                            <div className="text-[11px] font-mono truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                              @{creator.handle}
                            </div>
                          </div>

                          {creator.bio && (
                            <p
                              className="text-xs leading-relaxed line-clamp-2"
                              style={{ color: 'var(--yuzu-text-muted)' }}
                            >
                              {creator.bio}
                            </p>
                          )}

                          <div
                            className="mt-auto pt-2.5 border-t text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
                            style={{
                              borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)',
                              color: 'var(--yuzu-text-subtle)',
                            }}
                          >
                            <span>
                              {themeCount} theme{themeCount === 1 ? '' : 's'}
                            </span>
                            {extCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {extCount} extension{extCount === 1 ? '' : 's'}
                                </span>
                              </>
                            )}
                            {creator.atcoderHandle && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">AtCoder: {creator.atcoderHandle}</span>
                              </>
                            )}
                            {!creator.atcoderHandle && creator.githubHandle && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">GitHub: @{creator.githubHandle}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: EDIT OWN PROFILE                                        */}
          {/* ============================================================== */}
          {tab === 'edit' && (
            <form onSubmit={(e) => void handleSaveProfile(e)} className="p-4 sm:p-6 text-xs">
              {!user ? (
                <div
                  className="border p-6 text-center space-y-3"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-card-radius)',
                  }}
                >
                  <p style={{ color: 'var(--yuzu-text-muted)' }}>
                    Sign in to create and publish your YuzuCode creator profile.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signin')}
                    className="px-4 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-accent)',
                      color: 'var(--yuzu-accent-text)',
                    }}
                  >
                    Sign in
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_272px] gap-5 items-start">
                  {/* Mobile collapsible preview */}
                  <div className="lg:hidden">
                    <button
                      type="button"
                      onClick={() => setMobilePreviewOpen((v) => !v)}
                      aria-expanded={mobilePreviewOpen}
                      className="w-full px-3 py-2 border flex items-center justify-between gap-2 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-bg)',
                        borderColor: 'var(--yuzu-hairline)',
                        color: 'var(--yuzu-text)',
                      }}
                    >
                      <span className="font-medium inline-flex items-center gap-2">
                        <Eye className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                        <span>Card Preview</span>
                      </span>
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                        <span>{profileCompleteness.completed}/{profileCompleteness.total}</span>
                        {mobilePreviewOpen ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
                      </span>
                    </button>
                    {mobilePreviewOpen && <div className="mt-2.5">{renderBusinessCardPreview()}</div>}
                  </div>

                  {/* Left: Edit Form */}
                  <div className="space-y-4 min-w-0">
                    {!user.emailVerified && (
                      <div
                        className="p-3 border flex flex-wrap items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--yuzu-warning-soft)',
                          borderColor: 'var(--yuzu-warning)',
                          color: 'var(--yuzu-warning)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <span>Verify your email address before saving a public profile.</span>
                        <button
                          type="button"
                          onClick={() => openAuthModal('verify')}
                          className="px-2.5 py-1 font-semibold border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-surface)',
                            borderColor: 'var(--yuzu-warning)',
                          }}
                        >
                          Verify Email
                        </button>
                      </div>
                    )}

                    {saveError && (
                      <div
                        role="alert"
                        className="p-3 border flex items-start gap-2"
                        style={{
                          backgroundColor: 'var(--yuzu-red-soft)',
                          borderColor: 'var(--yuzu-red)',
                          color: 'var(--yuzu-red)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{saveError}</span>
                      </div>
                    )}

                    {/* Banner Controls + Visibility */}
                    <div
                      className="border overflow-hidden"
                      style={{
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-card-radius)',
                        backgroundColor: 'var(--yuzu-bg)',
                      }}
                    >
                      <div
                        className="h-14 w-full relative overflow-hidden"
                        style={{
                          backgroundColor: draftBannerStyle.backgroundColor,
                          backgroundImage: draftBannerStyle.backgroundImage,
                        }}
                      >
                        <div className="absolute inset-0 yuzu-banner-texture-subtle" />
                        {draftBannerStyle.isGenerated && (
                          <span
                            className="absolute bottom-1.5 left-2.5 px-1.5 py-0.5 text-[10px] font-medium inline-flex items-center gap-1 rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: 'rgba(17, 20, 17, 0.58)',
                              color: '#FFFFFF',
                            }}
                          >
                            <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>Auto-generated</span>
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                            Banner Style
                          </span>
                          <button
                            type="button"
                            onClick={() => setDraft((d) => ({ ...d, isPublic: !d.isPublic }))}
                            aria-pressed={draft.isPublic}
                            className="px-2.5 py-1 border font-medium flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: draft.isPublic ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                              borderColor: draft.isPublic ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                              color: draft.isPublic ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                            }}
                          >
                            {draft.isPublic ? (
                              <>
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Publicly Listed</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Hidden (Draft)</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Gradient Presets + Auto */}
                        <div className="space-y-1.5">
                          <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            Choose a gradient
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDraft((d) => ({ ...d, bannerColor: undefined }))}
                              aria-pressed={!draft.bannerColor}
                              className="px-2 py-1 border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: !draft.bannerColor ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                                borderColor: !draft.bannerColor ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                                color: !draft.bannerColor ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                              }}
                              title="Use deterministic gradient generated from your UID"
                            >
                              <Sparkles className="w-3 h-3" aria-hidden="true" />
                              <span>Auto</span>
                            </button>
                            {PROFILE_GRADIENT_PRESETS.map((preset) => {
                              const selected =
                                (draft.bannerColor || '').toUpperCase() === preset.colorToken.toUpperCase();
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  aria-label={`Select gradient ${preset.label}`}
                                  aria-pressed={selected}
                                  title={preset.label}
                                  onClick={() => setDraft((d) => ({ ...d, bannerColor: preset.colorToken }))}
                                  className="w-10 h-6 border cursor-pointer rounded-[var(--yuzu-control-radius)] relative overflow-hidden"
                                  style={{
                                    backgroundColor: preset.colorToken,
                                    backgroundImage: preset.gradient,
                                    borderColor: selected ? 'var(--yuzu-text)' : 'transparent',
                                    outline: selected ? '2px solid var(--yuzu-accent)' : 'none',
                                    outlineOffset: '1px',
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>

                        {/* Solid Accent Colors */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t" style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}>
                          <span className="text-[11px] mr-1" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            Solid:
                          </span>
                          {PROFILE_BANNER_PRESETS.map((hex) => {
                            const selected = (draft.bannerColor || '').toUpperCase() === hex.toUpperCase();
                            return (
                              <button
                                key={hex}
                                type="button"
                                aria-label={`Select banner color ${hex}`}
                                aria-pressed={selected}
                                onClick={() => setDraft((d) => ({ ...d, bannerColor: hex }))}
                                className="w-5 h-5 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor: hex,
                                  borderColor: selected ? 'var(--yuzu-text)' : 'transparent',
                                  outline: selected ? '2px solid var(--yuzu-accent)' : 'none',
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="space-y-1">
                        <span className="font-medium block">
                          Public Handle <span style={{ color: 'var(--yuzu-text-subtle)' }}>(@handle)</span>
                        </span>
                        <div className="flex items-center border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-bg)' }}>
                          <span className="px-2.5 font-mono" style={{ color: 'var(--yuzu-text-muted)' }}>@</span>
                          <input
                            type="text"
                            required
                            maxLength={32}
                            value={draft.handle}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, handle: normalizeProfileHandle(e.target.value) }))
                            }
                            placeholder="yuzu_coder"
                            className="w-full pr-2.5 py-1.5 bg-transparent font-mono outline-none"
                          />
                        </div>
                        <span className="text-[11px] block truncate" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          Share URL: /?u={draft.handle || 'handle'}
                        </span>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium block">Display Name</span>
                        <input
                          type="text"
                          required
                          maxLength={48}
                          value={draft.displayName}
                          onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                          placeholder="Yuzu Creator"
                          className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text)',
                          }}
                        />
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">Bio</span>
                        <span className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          {draft.bio.length}/300
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={300}
                        value={draft.bio}
                        onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                        placeholder="Competitive programmer, C++ systems builder, custom theme author..."
                        className="w-full px-2.5 py-2 border outline-none resize-none rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                        }}
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="space-y-1">
                        <span className="font-medium block">Preferred C++ Standard</span>
                        <select
                          value={draft.favoriteStandard || ''}
                          onChange={(e) =>
                            setDraft((d) => ({
                              ...d,
                              favoriteStandard: (e.target.value || undefined) as CppStandard | undefined,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text)',
                          }}
                        >
                          <option value="">Not specified</option>
                          <option value="cpp17">C++17</option>
                          <option value="cpp20">C++20</option>
                          <option value="cpp23">C++23</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium block">Avatar Image URL (https://)</span>
                        <input
                          type="url"
                          maxLength={500}
                          value={draft.photoURL || ''}
                          onChange={(e) => setDraft((d) => ({ ...d, photoURL: e.target.value }))}
                          placeholder="https://..."
                          className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text)',
                          }}
                        />
                      </label>
                    </div>

                    {/* Social Handles with icon, domain prefix, inline validation */}
                    <div className="space-y-3">
                      {(
                        [
                          { service: 'atcoder' as const, field: 'atcoderHandle' as const },
                          { service: 'codeforces' as const, field: 'codeforcesHandle' as const },
                          { service: 'github' as const, field: 'githubHandle' as const },
                        ]
                      ).map(({ service, field }) => {
                        const meta = SOCIAL_SERVICE_META[service];
                        const val = draft[field] || '';
                        const check = socialValidation[service];
                        const hasValue = val.trim().length > 0;
                        const isValidNonEmpty = hasValue && check.valid;
                        const isInvalid = hasValue && !check.valid;
                        const errId = `profile-${service}-error`;
                        return (
                          <div key={service} className="space-y-1">
                            <label htmlFor={`profile-${service}-input`} className="font-medium block">
                              {meta.label}
                            </label>
                            <div
                              className="flex items-center border rounded-[var(--yuzu-control-radius)] overflow-hidden transition-colors"
                              style={{
                                backgroundColor: 'var(--yuzu-bg)',
                                borderColor: isInvalid
                                  ? 'var(--yuzu-red)'
                                  : isValidNonEmpty
                                  ? 'var(--yuzu-green)'
                                  : 'var(--yuzu-hairline)',
                              }}
                            >
                              <span
                                className="px-2.5 py-1.5 border-r flex items-center gap-1.5 shrink-0 select-none"
                                style={{
                                  backgroundColor: 'var(--yuzu-surface-alt)',
                                  borderColor: 'var(--yuzu-hairline)',
                                  color: 'var(--yuzu-text-muted)',
                                }}
                              >
                                <SocialServiceIcon service={service} />
                                <span className="font-mono text-[11px] hidden sm:inline">{meta.prefix}</span>
                              </span>
                              <input
                                id={`profile-${service}-input`}
                                type="text"
                                maxLength={40}
                                value={val}
                                aria-invalid={isInvalid}
                                aria-describedby={isInvalid ? errId : undefined}
                                onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                                placeholder={meta.placeholder}
                                className="w-full min-w-0 px-2.5 py-1.5 bg-transparent font-mono outline-none"
                              />
                              <span className="pr-2.5 shrink-0 flex items-center">
                                {isValidNonEmpty && (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5"
                                    style={{ color: 'var(--yuzu-green)' }}
                                    aria-label={`Valid ${meta.label}`}
                                  />
                                )}
                                {isInvalid && (
                                  <AlertCircle
                                    className="w-3.5 h-3.5"
                                    style={{ color: 'var(--yuzu-red)' }}
                                    aria-hidden="true"
                                  />
                                )}
                              </span>
                            </div>
                            {isInvalid && (
                              <p
                                id={errId}
                                role="alert"
                                className="text-[11px] flex items-center gap-1"
                                style={{ color: 'var(--yuzu-red)' }}
                              >
                                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{check.error}</span>
                              </p>
                            )}
                          </div>
                        );
                      })}

                      <label className="space-y-1 block">
                        <span className="font-medium block">Personal Website</span>
                        <input
                          type="text"
                          maxLength={240}
                          value={draft.websiteUrl || ''}
                          onChange={(e) => setDraft((d) => ({ ...d, websiteUrl: e.target.value }))}
                          placeholder="https://example.com"
                          className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                          style={{
                            backgroundColor: 'var(--yuzu-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text)',
                          }}
                        />
                      </label>
                    </div>

                    <p className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      Note: Your account email address is strictly private and is never stored or displayed in public profiles.
                    </p>

                    <div className="pt-2 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('profile')}
                        className="px-3.5 py-1.5 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{
                          borderColor: 'var(--yuzu-hairline)',
                          backgroundColor: 'var(--yuzu-bg)',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-1.5 font-semibold cursor-pointer disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-accent)',
                          color: 'var(--yuzu-accent-text)',
                        }}
                      >
                        {saving ? 'Saving...' : 'Save Public Profile'}
                      </button>
                    </div>
                  </div>

                  {/* Right: Sticky Desktop Live Business Card Preview */}
                  <aside className="hidden lg:block lg:sticky lg:top-5 space-y-2" aria-label="Live profile card preview">
                    <div className="text-[11px] font-medium flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                      <Eye className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                      <span>Public Card Preview</span>
                    </div>
                    {renderBusinessCardPreview()}
                  </aside>
                </div>
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* TAB 3: PROFILE VIEWER                                          */}
          {/* ============================================================== */}
          {tab === 'profile' && (
            <div className="pb-7">
              {loadingProfile ? (
                <div className="space-y-6" aria-label="Loading creator profile">
                  <div className="h-32 sm:h-36 yuzu-skeleton" />
                  <div className="px-6 sm:px-8 -mt-12 space-y-5">
                    <div className="w-20 h-20 yuzu-skeleton border-2" style={{ borderColor: 'var(--yuzu-surface)' }} />
                    <div className="space-y-2">
                      <div className="h-6 w-48 yuzu-skeleton" />
                      <div className="h-3.5 w-28 yuzu-skeleton" />
                    </div>
                    <div className="grid grid-cols-3 gap-4 py-4 border-y" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="h-9 yuzu-skeleton" />
                      <div className="h-9 yuzu-skeleton" />
                      <div className="h-9 yuzu-skeleton" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="h-32 yuzu-skeleton" />
                      <div className="h-32 yuzu-skeleton" />
                    </div>
                  </div>
                </div>
              ) : profileError ? (
                <div className="p-8 text-center space-y-3">
                  <div className="text-xs" style={{ color: 'var(--yuzu-red)' }}>
                    {profileError}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('directory')}
                    className="px-3.5 py-1.5 border text-xs font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    Browse Creators
                  </button>
                </div>
              ) : !viewedProfile && !fallbackAuthor?.name && !isOwnProfile ? (
                <div className="p-12 text-center space-y-3">
                  <UserIcon className="w-8 h-8 mx-auto" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                  <div className="font-display font-semibold text-sm">Creator Profile Not Found</div>
                  <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
                    This profile may be hidden or the handle may have changed.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('directory')}
                    className="px-4 py-2 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-accent)',
                      color: 'var(--yuzu-accent-text)',
                    }}
                  >
                    Browse Public Creators
                  </button>
                </div>
              ) : (
                <>
                  {/* Textured Architectural Hero Banner */}
                  <div
                    className="h-32 sm:h-38 w-full relative overflow-hidden"
                    style={{
                      backgroundColor: resolvedBannerStyle.backgroundColor,
                      backgroundImage: resolvedBannerStyle.backgroundImage,
                    }}
                  >
                    <div className="absolute inset-0 yuzu-banner-texture" />
                    <div
                      className="absolute inset-x-0 bottom-0 h-14"
                      style={{
                        background:
                          'linear-gradient(to top, color-mix(in srgb, #000000 32%, transparent) 0%, transparent 100%)',
                      }}
                    />
                    <div
                      className="absolute inset-x-0 bottom-0 h-px"
                      style={{ backgroundColor: 'color-mix(in srgb, #ffffff 18%, transparent)' }}
                    />
                  </div>

                  <div className="px-5 sm:px-8 pb-2 space-y-4">
                    {/* Row 1: Avatar overlapping banner bottom + action buttons strictly below banner */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="-mt-10 relative z-10 shrink-0">
                        {resolvedPhoto ? (
                          <img
                            src={resolvedPhoto}
                            alt={resolvedName}
                            referrerPolicy="no-referrer"
                            className="w-20 h-20 object-cover border-2 shrink-0 rounded-[var(--yuzu-card-radius)]"
                            style={{
                              borderColor: 'var(--yuzu-surface)',
                              backgroundColor: 'var(--yuzu-surface)',
                              boxShadow:
                                '0 0 0 1px var(--yuzu-border-strong), 0 14px 28px -12px rgba(0, 0, 0, 0.45)',
                            }}
                          />
                        ) : (
                          <div
                            className="w-20 h-20 border-2 flex items-center justify-center font-display font-bold text-2xl shrink-0 rounded-[var(--yuzu-card-radius)]"
                            style={{
                              borderColor: 'var(--yuzu-surface)',
                              backgroundColor: resolvedBannerStyle.backgroundColor,
                              backgroundImage: resolvedBannerStyle.backgroundImage,
                              color: '#FFFFFF',
                              boxShadow:
                                '0 0 0 1px var(--yuzu-border-strong), 0 14px 28px -12px rgba(0, 0, 0, 0.45)',
                            }}
                          >
                            {resolvedName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 shrink-0">
                        {viewedProfile && viewedProfile.isPublic && (
                          <button
                            type="button"
                            onClick={() => void handleCopyShareLink(viewedProfile)}
                            className="px-3.5 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--yuzu-surface)',
                              borderColor: 'var(--yuzu-hairline)',
                              color: 'var(--yuzu-text)',
                            }}
                          >
                            {copiedLink ? (
                              <>
                                <Check className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Share Link</span>
                              </>
                            )}
                          </button>
                        )}

                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              if (user) setDraft(makeInitialDraft(user, viewedProfile));
                              setTab('edit');
                            }}
                            className="px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--yuzu-accent)',
                              color: 'var(--yuzu-accent-text)',
                            }}
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{viewedProfile ? 'Edit Profile' : 'Create Public Profile'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Identity text cleanly on surface background */}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className="font-display font-bold text-xl sm:text-2xl tracking-[-0.02em] truncate"
                          style={{ color: 'var(--yuzu-text)' }}
                        >
                          {resolvedName}
                        </h3>
                        {isVerifiedAdminAuthorUid(viewedProfile?.uid, verifiedAdminUids) && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-medium"
                            style={{ color: 'var(--yuzu-accent)' }}
                            title="Verified Admin Creator"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Admin</span>
                          </span>
                        )}
                        {viewedProfile && !viewedProfile.isPublic && (
                          <span
                            className="text-[11px] font-medium"
                            style={{ color: 'var(--yuzu-warning)' }}
                          >
                            · Hidden
                          </span>
                        )}
                      </div>
                      <div
                        className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        {viewedProfile && (
                          <span style={{ color: 'var(--yuzu-accent)' }}>@{viewedProfile.handle}</span>
                        )}
                        {viewedProfile?.favoriteStandard && (
                          <>
                            <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Code2 className="w-3 h-3" aria-hidden="true" />
                              {viewedProfile.favoriteStandard.toUpperCase()}
                            </span>
                          </>
                        )}
                        {viewedProfile?.updatedAt && (
                          <>
                            <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
                            <span className="font-sans text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                              Updated {viewedProfile.updatedAt}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Own Uncreated Profile Banner */}
                    {isOwnProfile && !viewedProfile && (
                      <div
                        className="border p-5 flex flex-wrap items-center justify-between gap-4 text-xs"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          borderRadius: 'var(--yuzu-card-radius)',
                        }}
                      >
                        <div className="space-y-1">
                          <div className="font-display font-semibold text-sm">
                            You haven&apos;t set up your public profile yet.
                          </div>
                          <div style={{ color: 'var(--yuzu-text-muted)' }}>
                            Choose a custom @handle, add your bio and AtCoder/GitHub links, and showcase your published work.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (user) setDraft(makeInitialDraft(user, null));
                            setTab('edit');
                          }}
                          className="px-4 py-2 font-semibold cursor-pointer hover:opacity-90 transition-opacity rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--yuzu-accent)',
                            color: 'var(--yuzu-accent-text)',
                          }}
                        >
                          Set Up Now
                        </button>
                      </div>
                    )}

                    {/* Bio & External Links */}
                    <div className="space-y-4">
                      {viewedProfile?.bio ? (
                        <p className="text-[13px] leading-relaxed whitespace-pre-wrap max-w-2xl" style={{ color: 'var(--yuzu-text)' }}>
                          {viewedProfile.bio}
                        </p>
                      ) : !isOwnProfile && !viewedProfile ? (
                        <p className="text-xs italic" style={{ color: 'var(--yuzu-text-muted)' }}>
                          This creator has published work on YuzuCode without a custom bio yet.
                        </p>
                      ) : null}

                      {externalLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {externalLinks.map((lnk) => (
                            <a
                              key={lnk.id}
                              href={lnk.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group px-3 py-1.5 border inline-flex items-center gap-1.5 hover:border-[var(--yuzu-border-strong)] hover:bg-[var(--yuzu-hover-tint)] transition-colors rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: 'var(--yuzu-bg)',
                                borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 85%, transparent)',
                                color: 'var(--yuzu-text)',
                              }}
                            >
                              <LinkIcon className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                              <span style={{ color: 'var(--yuzu-text-muted)' }}>{lnk.label}</span>
                              <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>/</span>
                              <span className="font-mono font-medium">{lnk.value}</span>
                              <ExternalLink className="w-3 h-3 opacity-45 group-hover:opacity-90 transition-opacity" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Architectural Metrics Strip */}
                    <div
                      className="grid grid-cols-3 border-y py-4 gap-4"
                      style={{
                        borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 80%, transparent)',
                      }}
                    >
                      <div className="space-y-0.5">
                        <div className="font-display text-xl sm:text-2xl font-semibold tabular-nums tracking-tight">
                          {creatorThemes.length}
                        </div>
                        <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <Palette className="w-3 h-3" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                          <span>Published Themes</span>
                        </div>
                      </div>
                      <div
                        className="pl-4 border-l space-y-0.5"
                        style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 80%, transparent)' }}
                      >
                        <div className="font-display text-xl sm:text-2xl font-semibold tabular-nums tracking-tight">
                          {creatorExtensions.length}
                        </div>
                        <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <Blocks className="w-3 h-3" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                          <span>Widgets &amp; Plugins{totalInstalls > 0 ? ` · ${totalInstalls} installs` : ''}</span>
                        </div>
                      </div>
                      <div
                        className="pl-4 border-l space-y-0.5"
                        style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 80%, transparent)' }}
                      >
                        <div className="font-display text-xl sm:text-2xl font-semibold tabular-nums tracking-tight">
                          {totalLikes}
                        </div>
                        <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <ThumbsUp className="w-3 h-3" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                          <span>Total Likes</span>
                        </div>
                      </div>
                    </div>

                    {/* Creator Portfolio Tabs (Themes / Extensions) */}
                    <section className="space-y-4">
                      <div
                        className="flex items-center justify-between gap-4 border-b"
                        style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 80%, transparent)' }}
                      >
                        <div className="flex items-center gap-1" role="tablist" aria-label="Creator portfolio">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={portfolioTab === 'themes'}
                            onClick={() => setPortfolioTab('themes')}
                            className="px-3 py-2 text-xs font-medium border-b-2 cursor-pointer transition-colors whitespace-nowrap"
                            style={{
                              borderColor: portfolioTab === 'themes' ? 'var(--yuzu-accent)' : 'transparent',
                              color: portfolioTab === 'themes' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                            }}
                          >
                            Themes <span className="font-mono text-[11px] ml-1 opacity-70">{creatorThemes.length}</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={portfolioTab === 'extensions'}
                            onClick={() => setPortfolioTab('extensions')}
                            className="px-3 py-2 text-xs font-medium border-b-2 cursor-pointer transition-colors whitespace-nowrap"
                            style={{
                              borderColor: portfolioTab === 'extensions' ? 'var(--yuzu-accent)' : 'transparent',
                              color: portfolioTab === 'extensions' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                            }}
                          >
                            Widgets &amp; Plugins <span className="font-mono text-[11px] ml-1 opacity-70">{creatorExtensions.length}</span>
                          </button>
                        </div>

                        {portfolioTab === 'themes' && onOpenThemeStore && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenThemeStore();
                            }}
                            className="text-[11px] font-medium cursor-pointer hover:underline pb-1 whitespace-nowrap"
                            style={{ color: 'var(--yuzu-accent)' }}
                          >
                            Browse Marketplace
                          </button>
                        )}
                      </div>

                      {portfolioTab === 'themes' ? (
                        creatorThemes.length === 0 ? (
                          <div
                            className="border p-8 text-center text-xs"
                            style={{
                              backgroundColor: 'var(--yuzu-bg)',
                              borderColor: 'var(--yuzu-hairline)',
                              color: 'var(--yuzu-text-muted)',
                              borderRadius: 'var(--yuzu-card-radius)',
                            }}
                          >
                            No themes published to the Marketplace yet.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {creatorThemes.map((t) => {
                              const isActive = activeThemeId === t.id;
                              return (
                                <div
                                  key={t.id}
                                  className="yuzu-atelier-card border overflow-hidden flex flex-col justify-between"
                                  style={{
                                    backgroundColor: 'var(--yuzu-bg)',
                                    borderColor: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                                  }}
                                >
                                  {/* Mini Palette Bar */}
                                  <div className="flex h-3 w-full" aria-hidden="true">
                                    <span className="flex-1" style={{ backgroundColor: t.colors.background }} />
                                    <span className="flex-1" style={{ backgroundColor: t.colors.surface }} />
                                    <span className="flex-1" style={{ backgroundColor: t.colors.editorBg }} />
                                    <span className="flex-1" style={{ backgroundColor: t.colors.accent }} />
                                    <span className="flex-1" style={{ backgroundColor: t.colors.syntaxKeyword }} />
                                    <span className="flex-1" style={{ backgroundColor: t.colors.syntaxString }} />
                                  </div>

                                  <div className="p-4 flex flex-col justify-between gap-3 flex-1">
                                    <div className="space-y-1">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="font-display font-semibold text-sm truncate">
                                          {t.name}
                                        </div>
                                        <span
                                          className="text-[11px] font-mono shrink-0"
                                          style={{ color: 'var(--yuzu-text-subtle)' }}
                                        >
                                          v{t.version}
                                        </span>
                                      </div>
                                      <div className="text-[11px] capitalize" style={{ color: 'var(--yuzu-text-muted)' }}>
                                        {t.tone} theme
                                      </div>
                                      {t.description && (
                                        <p className="text-xs leading-relaxed line-clamp-2 pt-0.5" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                          {t.description}
                                        </p>
                                      )}
                                    </div>

                                    <div
                                      className="flex items-center justify-between gap-2 pt-2.5 border-t"
                                      style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
                                    >
                                      <span className="text-[11px] inline-flex items-center gap-1 tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                        <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                        {t.likeCount ?? 0}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        {onStartPreviewTheme && (
                                          <button
                                            type="button"
                                            onClick={() => onStartPreviewTheme(t)}
                                            className="px-2.5 py-1 border text-[11px] font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors rounded-[var(--yuzu-control-radius)]"
                                            style={{
                                              borderColor: 'var(--yuzu-hairline)',
                                              backgroundColor: 'transparent',
                                            }}
                                          >
                                            Preview
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => onApplyTheme(t)}
                                          disabled={isActive}
                                          className="px-3 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-55 hover:opacity-90 transition-opacity rounded-[var(--yuzu-control-radius)]"
                                          style={{
                                            backgroundColor: isActive ? 'var(--yuzu-active-tint)' : 'var(--yuzu-accent)',
                                            color: isActive ? 'var(--yuzu-text-muted)' : 'var(--yuzu-accent-text)',
                                          }}
                                        >
                                          {isActive ? 'Applied' : 'Apply'}
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )
                      ) : creatorExtensions.length === 0 ? (
                        <div
                          className="border p-8 text-center text-xs"
                          style={{
                            backgroundColor: 'var(--yuzu-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text-muted)',
                            borderRadius: 'var(--yuzu-card-radius)',
                          }}
                        >
                          No widgets or plugins published to the Marketplace yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {creatorExtensions.map((ext) => {
                            const targetTab =
                              ext.kind === 'plugin'
                                ? 'plugins'
                                : ext.kind === 'theme'
                                ? 'themes'
                                : 'widgets';
                            return (
                              <div
                                key={ext.id}
                                className="yuzu-atelier-card border p-4 flex flex-col justify-between gap-3"
                                style={{
                                  backgroundColor: 'var(--yuzu-bg)',
                                  borderColor: 'var(--yuzu-hairline)',
                                }}
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <div
                                    className="w-9 h-9 border flex items-center justify-center shrink-0 overflow-hidden"
                                    style={{
                                      backgroundColor: 'var(--yuzu-surface)',
                                      borderColor: 'var(--yuzu-hairline)',
                                      color: 'var(--yuzu-accent)',
                                      borderRadius: 'var(--yuzu-control-radius)',
                                    }}
                                  >
                                    <ExtensionIcon
                                      name={ext.icon}
                                      iconUrl={ext.iconUrl}
                                      alt={ext.displayName || ext.name}
                                      className="w-4 h-4"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="font-display font-semibold text-sm truncate">
                                        {ext.displayName || ext.name}
                                      </div>
                                      <span
                                        className="text-[11px] font-mono shrink-0"
                                        style={{ color: 'var(--yuzu-text-subtle)' }}
                                      >
                                        v{ext.version}
                                      </span>
                                    </div>
                                    <div className="text-[11px] capitalize" style={{ color: 'var(--yuzu-text-muted)' }}>
                                      {ext.kind} · {ext.category}
                                    </div>
                                    {ext.description && (
                                      <p className="text-xs leading-relaxed line-clamp-2 pt-0.5" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                        {ext.description}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div
                                  className="flex items-center justify-between gap-2 pt-2.5 border-t"
                                  style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
                                >
                                  <div className="flex items-center gap-2 text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                    <span className="inline-flex items-center gap-1">
                                      <Download className="w-3 h-3" aria-hidden="true" />
                                      {ext.installCount ?? 0}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1">
                                      <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                      {ext.likeCount ?? 0}
                                    </span>
                                  </div>
                                  {onOpenMarketplaceItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onOpenMarketplaceItem(targetTab, ext.extensionId || ext.id);
                                      }}
                                      className="px-2.5 py-1 border text-[11px] font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors rounded-[var(--yuzu-control-radius)]"
                                      style={{
                                        borderColor: 'var(--yuzu-hairline)',
                                        backgroundColor: 'transparent',
                                      }}
                                    >
                                      Inspect
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
    </AnimatedModal>
  );
}
