import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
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
  ThumbsUp,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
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
import {
  buildDefaultHandle,
  buildExternalProfileLinks,
  buildProfileShareUrl,
  isAdminHandle,
  isValidBannerColor,
  normalizeProfileHandle,
  PROFILE_BANNER_PRESETS,
  validatePublicProfileDraft,
} from '../utils/publicProfileUtils';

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
  activeThemeId: string;
  onClose: () => void;
  onApplyTheme: (theme: ThemeDefinition) => void;
  onStartPreviewTheme?: (theme: ThemeDefinition) => void;
  onOpenThemeStore?: () => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
}

function makeInitialDraft(user: User | null, existing: PublicProfile | null): PublicProfileDraft {
  if (existing) {
    return {
      handle: existing.handle,
      displayName: existing.displayName,
      bio: existing.bio,
      photoURL: existing.photoURL || '',
      bannerColor: existing.bannerColor || PROFILE_BANNER_PRESETS[0],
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
    bannerColor: PROFILE_BANNER_PRESETS[0],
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
  activeThemeId,
  onClose,
  onApplyTheme,
  onStartPreviewTheme,
  onOpenThemeStore,
  onNotice,
}: PublicProfileModalProps) {
  const { user, openAuthModal, refreshAuthUser } = useAuth();
  const [tab, setTab] = useState<PublicProfileModalTab>(initialMode);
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

  // Sync props when opened or target changes
  useEffect(() => {
    if (!open) return;
    setTab(initialMode);
    setActiveQuery(targetQuery);
    setProfileError('');
    setSaveError('');
    setCopiedLink(false);
  }, [open, targetQuery, initialMode]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
    return publishedThemes.filter((t) => t.authorUid === effectiveTargetUid);
  }, [publishedThemes, effectiveTargetUid]);

  const totalLikes = useMemo(
    () => creatorThemes.reduce((sum, t) => sum + (t.likeCount || 0), 0),
    [creatorThemes]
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

  if (!open) return null;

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
  const resolvedBanner =
    viewedProfile?.bannerColor && isValidBannerColor(viewedProfile.bannerColor)
      ? viewedProfile.bannerColor
      : PROFILE_BANNER_PRESETS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-profile-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="yuzu-modal relative z-10 w-full max-w-3xl max-h-[88vh] border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
      >
        {/* Top Modal Header */}
        <header
          className="px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-header-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <h2 id="public-profile-modal-title" className="font-display font-semibold text-sm truncate">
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
                <div className="py-12 text-center text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Loading public creators...
                </div>
              ) : filteredDirectory.length === 0 ? (
                <div
                  className="border p-10 text-center space-y-2"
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredDirectory.map((creator) => {
                    const count = publishedThemes.filter((t) => t.authorUid === creator.uid).length;
                    return (
                      <button
                        key={creator.uid}
                        type="button"
                        onClick={() => {
                          setActiveQuery(creator.uid);
                          setViewedProfile(creator);
                          setTab('profile');
                        }}
                        className="yuzu-card yuzu-card-interactive border text-left overflow-hidden cursor-pointer flex flex-col"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                        }}
                      >
                        <div
                          className="h-2.5 w-full"
                          style={{
                            backgroundColor:
                              creator.bannerColor && isValidBannerColor(creator.bannerColor)
                                ? creator.bannerColor
                                : PROFILE_BANNER_PRESETS[0],
                          }}
                        />
                        <div className="p-3.5 flex items-start gap-3">
                          {creator.photoURL ? (
                            <img
                              src={creator.photoURL}
                              alt={creator.displayName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 object-cover border shrink-0 rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-hairline)' }}
                            />
                          ) : (
                            <div
                              className="w-10 h-10 flex items-center justify-center font-display font-bold text-sm shrink-0 rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: 'var(--yuzu-accent-soft)',
                                color: 'var(--yuzu-accent)',
                              }}
                            >
                              {creator.displayName.slice(0, 2).toUpperCase()}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-display font-semibold text-sm truncate">
                                  {creator.displayName}
                                </span>
                                {isAdminHandle(creator.handle) && (
                                  <span
                                    className="px-1.5 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 rounded-[var(--yuzu-control-radius)] border"
                                    style={{
                                      backgroundColor: 'var(--yuzu-accent-soft)',
                                      borderColor: 'var(--yuzu-accent)',
                                      color: 'var(--yuzu-accent)',
                                    }}
                                  >
                                    <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                    Admin
                                  </span>
                                )}
                              </div>
                              {creator.favoriteStandard && (
                                <span
                                  className="px-1.5 py-0.5 text-[10px] font-mono font-semibold shrink-0 rounded-[var(--yuzu-control-radius)]"
                                  style={{
                                    backgroundColor: 'var(--yuzu-surface-alt)',
                                    color: 'var(--yuzu-text-muted)',
                                  }}
                                >
                                  {creator.favoriteStandard.toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono truncate" style={{ color: 'var(--yuzu-accent)' }}>
                              @{creator.handle}
                            </div>
                            {creator.bio && (
                              <p
                                className="text-[11px] mt-1.5 line-clamp-2"
                                style={{ color: 'var(--yuzu-text-muted)' }}
                              >
                                {creator.bio}
                              </p>
                            )}
                            <div
                              className="mt-2 text-[10px] flex items-center gap-2 tabular-nums"
                              style={{ color: 'var(--yuzu-text-subtle)' }}
                            >
                              <span>{count} published theme{count === 1 ? '' : 's'}</span>
                              {creator.atcoderHandle && <span>· AtCoder: {creator.atcoderHandle}</span>}
                              {creator.githubHandle && <span>· GitHub: @{creator.githubHandle}</span>}
                            </div>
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
            <form onSubmit={(e) => void handleSaveProfile(e)} className="p-4 sm:p-6 space-y-4 text-xs">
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
                <>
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
                      className="p-3 border"
                      style={{
                        backgroundColor: 'var(--yuzu-red-soft)',
                        borderColor: 'var(--yuzu-red)',
                        color: 'var(--yuzu-red)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      {saveError}
                    </div>
                  )}

                  {/* Banner Preview + Visibility */}
                  <div
                    className="border overflow-hidden"
                    style={{
                      borderColor: 'var(--yuzu-hairline)',
                      borderRadius: 'var(--yuzu-card-radius)',
                      backgroundColor: 'var(--yuzu-bg)',
                    }}
                  >
                    <div
                      className="h-14 w-full"
                      style={{ backgroundColor: draft.bannerColor || PROFILE_BANNER_PRESETS[0] }}
                    />
                    <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium mr-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Banner Accent:
                        </span>
                        {PROFILE_BANNER_PRESETS.map((hex) => {
                          const selected = (draft.bannerColor || '').toUpperCase() === hex.toUpperCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Select banner color ${hex}`}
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="space-y-1">
                      <span className="font-medium block">AtCoder ID</span>
                      <input
                        type="text"
                        maxLength={40}
                        value={draft.atcoderHandle || ''}
                        onChange={(e) => setDraft((d) => ({ ...d, atcoderHandle: e.target.value }))}
                        placeholder="e.g. tourist"
                        className="w-full px-2.5 py-1.5 border font-mono outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                        }}
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-medium block">Codeforces Handle</span>
                      <input
                        type="text"
                        maxLength={40}
                        value={draft.codeforcesHandle || ''}
                        onChange={(e) => setDraft((d) => ({ ...d, codeforcesHandle: e.target.value }))}
                        placeholder="e.g. tourist"
                        className="w-full px-2.5 py-1.5 border font-mono outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                        }}
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-medium block">GitHub Username</span>
                      <input
                        type="text"
                        maxLength={40}
                        value={draft.githubHandle || ''}
                        onChange={(e) => setDraft((d) => ({ ...d, githubHandle: e.target.value }))}
                        placeholder="e.g. octocat"
                        className="w-full px-2.5 py-1.5 border font-mono outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                        }}
                      />
                    </label>

                    <label className="space-y-1">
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
                </>
              )}
            </form>
          )}

          {/* ============================================================== */}
          {/* TAB 3: PROFILE VIEWER                                          */}
          {/* ============================================================== */}
          {tab === 'profile' && (
            <div className="pb-5">
              {loadingProfile ? (
                <div className="py-16 text-center text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Loading creator profile...
                </div>
              ) : profileError ? (
                <div className="p-6 text-center space-y-3">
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
                <div className="p-10 text-center space-y-3">
                  <UserIcon className="w-8 h-8 mx-auto" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                  <div className="font-display font-semibold text-sm">Creator Profile Not Found</div>
                  <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
                    This profile may be hidden or the handle may have changed.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('directory')}
                    className="px-3.5 py-1.5 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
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
                  {/* Hero Banner */}
                  <div
                    className="h-24 sm:h-28 w-full relative"
                    style={{ backgroundColor: resolvedBanner }}
                  />

                  <div className="px-4 sm:px-6 -mt-9 relative z-10 space-y-5">
                    {/* Identity Header */}
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="flex items-end gap-3.5 min-w-0">
                        {resolvedPhoto ? (
                          <img
                            src={resolvedPhoto}
                            alt={resolvedName}
                            referrerPolicy="no-referrer"
                            className="w-18 h-18 object-cover border-2 shadow-md shrink-0 rounded-[var(--yuzu-card-radius)]"
                            style={{
                              borderColor: 'var(--yuzu-surface)',
                              backgroundColor: 'var(--yuzu-surface)',
                            }}
                          />
                        ) : (
                          <div
                            className="w-18 h-18 border-2 shadow-md flex items-center justify-center font-display font-bold text-xl shrink-0 rounded-[var(--yuzu-card-radius)]"
                            style={{
                              borderColor: 'var(--yuzu-surface)',
                              backgroundColor: 'var(--yuzu-accent)',
                              color: 'var(--yuzu-accent-text)',
                            }}
                          >
                            {resolvedName.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0 pb-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display font-bold text-lg sm:text-xl truncate">
                              {resolvedName}
                            </h3>
                            {isAdminHandle(viewedProfile?.handle) && (
                              <span
                                className="px-2 py-0.5 text-[11px] font-semibold inline-flex items-center gap-1 border rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  borderColor: 'var(--yuzu-accent)',
                                  backgroundColor: 'var(--yuzu-accent-soft)',
                                  color: 'var(--yuzu-accent)',
                                }}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                Admin
                              </span>
                            )}
                            {viewedProfile && !viewedProfile.isPublic && (
                              <span
                                className="px-1.5 py-0.5 text-[10px] font-semibold border rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  borderColor: 'var(--yuzu-warning)',
                                  backgroundColor: 'var(--yuzu-warning-soft)',
                                  color: 'var(--yuzu-warning)',
                                }}
                              >
                                Hidden (Only you)
                              </span>
                            )}
                            {viewedProfile?.favoriteStandard && (
                              <span
                                className="px-1.5 py-0.5 text-[10px] font-mono font-semibold inline-flex items-center gap-1 rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor: 'var(--yuzu-accent-soft)',
                                  color: 'var(--yuzu-accent)',
                                }}
                              >
                                <Code2 className="w-3 h-3" aria-hidden="true" />
                                {viewedProfile.favoriteStandard.toUpperCase()}
                              </span>
                            )}
                          </div>
                          {viewedProfile && (
                            <div className="text-xs font-mono" style={{ color: 'var(--yuzu-accent)' }}>
                              @{viewedProfile.handle}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {viewedProfile && viewedProfile.isPublic && (
                          <button
                            type="button"
                            onClick={() => void handleCopyShareLink(viewedProfile)}
                            className="px-3 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: 'var(--yuzu-bg)',
                              borderColor: 'var(--yuzu-hairline)',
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
                            className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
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

                    {/* Own Uncreated Profile Banner */}
                    {isOwnProfile && !viewedProfile && (
                      <div
                        className="border p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          borderRadius: 'var(--yuzu-card-radius)',
                        }}
                      >
                        <div>
                          <div className="font-semibold">You haven&apos;t set up your public profile yet.</div>
                          <div className="mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                            Choose a custom @handle, add your bio and AtCoder/GitHub links, and share your published themes.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (user) setDraft(makeInitialDraft(user, null));
                            setTab('edit');
                          }}
                          className="px-3.5 py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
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
                    <div className="space-y-3">
                      {viewedProfile?.bio ? (
                        <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--yuzu-text)' }}>
                          {viewedProfile.bio}
                        </p>
                      ) : !isOwnProfile && !viewedProfile ? (
                        <p className="text-xs italic" style={{ color: 'var(--yuzu-text-muted)' }}>
                          This creator has published themes on YuzuCode without a custom bio yet.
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
                              className="px-2.5 py-1 border inline-flex items-center gap-1.5 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: 'var(--yuzu-bg)',
                                borderColor: 'var(--yuzu-hairline)',
                                color: 'var(--yuzu-text)',
                              }}
                            >
                              <LinkIcon className="w-3 h-3" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                              <span style={{ color: 'var(--yuzu-text-muted)' }}>{lnk.label}:</span>
                              <span className="font-mono font-medium">{lnk.value}</span>
                              <ExternalLink className="w-3 h-3 opacity-50" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}

                      {/* Stats Bar */}
                      <div
                        className="flex flex-wrap items-center gap-4 pt-2 border-t text-[11px] tabular-nums"
                        style={{
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text-muted)',
                        }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Palette className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                          <strong style={{ color: 'var(--yuzu-text)' }}>{creatorThemes.length}</strong> Published Theme{creatorThemes.length === 1 ? '' : 's'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ThumbsUp className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                          <strong style={{ color: 'var(--yuzu-text)' }}>{totalLikes}</strong> Total Likes
                        </span>
                        {viewedProfile?.updatedAt && (
                          <span>Updated {viewedProfile.updatedAt}</span>
                        )}
                      </div>
                    </div>

                    {/* Creator's Published Themes */}
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-display font-semibold text-xs uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Published Themes ({creatorThemes.length})
                        </h4>
                        {onOpenThemeStore && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenThemeStore();
                            }}
                            className="text-[11px] font-medium cursor-pointer hover:underline"
                            style={{ color: 'var(--yuzu-accent)' }}
                          >
                            Open Theme Store
                          </button>
                        )}
                      </div>

                      {creatorThemes.length === 0 ? (
                        <div
                          className="border p-5 text-center text-xs"
                          style={{
                            backgroundColor: 'var(--yuzu-bg)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-text-muted)',
                            borderRadius: 'var(--yuzu-card-radius)',
                          }}
                        >
                          No themes published to the community Theme Store yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {creatorThemes.map((t) => {
                            const isActive = activeThemeId === t.id;
                            return (
                              <div
                                key={t.id}
                                className="yuzu-card border p-3 flex flex-col justify-between gap-2.5"
                                style={{
                                  backgroundColor: 'var(--yuzu-bg)',
                                  borderColor: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                                }}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-display font-semibold text-xs truncate">
                                      {t.name}
                                    </div>
                                    <div className="text-[11px] capitalize" style={{ color: 'var(--yuzu-text-muted)' }}>
                                      {t.tone} · v{t.version}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                                    <span className="w-3 h-3 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: t.colors.background, borderColor: 'var(--yuzu-hairline)' }} />
                                    <span className="w-3 h-3 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: t.colors.editorBg, borderColor: 'var(--yuzu-hairline)' }} />
                                    <span className="w-3 h-3 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: t.colors.accent }} />
                                  </div>
                                </div>

                                {t.description && (
                                  <p className="text-[11px] line-clamp-2" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                    {t.description}
                                  </p>
                                )}

                                <div className="flex items-center justify-between gap-2 pt-1">
                                  <span className="text-[11px] inline-flex items-center gap-1 tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                                    <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                    {t.likeCount ?? 0}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {onStartPreviewTheme && (
                                      <button
                                        type="button"
                                        onClick={() => onStartPreviewTheme(t)}
                                        className="px-2 py-1 border text-[11px] font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                                        style={{
                                          borderColor: 'var(--yuzu-hairline)',
                                          backgroundColor: 'var(--yuzu-surface)',
                                        }}
                                      >
                                        Preview
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onApplyTheme(t)}
                                      disabled={isActive}
                                      className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-55 rounded-[var(--yuzu-control-radius)]"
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
      </div>
    </div>
  );
}
