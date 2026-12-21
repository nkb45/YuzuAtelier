import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, Cloud, CloudOff, Download, Globe, LogIn, LogOut, Package, RefreshCw, ShieldCheck, Users, WifiOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { checkClientAdminAccess } from '../services/adminModerationService';
import { fetchPublicProfileByUid } from '../services/publicProfileService';
import { ensurePublicAdminBadge } from '../services/marketplaceService';
import type { PublicProfile } from '../types';
import { AnimatedDropdown } from './ui/AnimatedOverlay';

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface AccountMenuProps {
  compact?: boolean;
  cloudSyncState?: CloudSyncState;
  lastSyncedAt?: number | null;
  onSyncNow?: () => void;
  onOpenProfile?: () => void;
  onOpenCreators?: () => void;
  onOpenThemeStore?: () => void;
  onOpenMarketplace?: () => void;
  onOpenDeveloperHub?: () => void;
  onOpenAiAdmin?: () => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
}

export function AccountMenu({
  compact = false,
  cloudSyncState = 'idle',
  lastSyncedAt = null,
  onSyncNow,
  onOpenProfile,
  onOpenCreators,
  onOpenAiAdmin,
  onNotice,
}: AccountMenuProps) {
  const { user, authReady, openAuthModal, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [profileOverride, setProfileOverride] = useState<{
    handle?: string;
    displayName?: string;
    photoURL?: string;
  } | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isAiAdmin, setIsAiAdmin] = useState(false);
  const [isAiAdminEmail, setIsAiAdminEmail] = useState(false);
  const [packagesOpen, setPackagesOpen] = useState(false);
  const [officialPackages, setOfficialPackages] = useState<Array<{
    id: string;
    fileName: string;
    displayName: string;
    kind: 'widget' | 'plugin';
    version: string;
    available: boolean;
    sizeBytes: number;
  }>>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPackagesOpen(false);
    setOfficialPackages([]);
    setPackagesError(null);
    if (!user?.uid || !user.emailVerified) {
      setIsAiAdmin(false);
      setIsAiAdminEmail(false);
      return;
    }
    let cancelled = false;
    const checkAdminStatus = async () => {
      const clientAdmin = await checkClientAdminAccess(user).catch(() => false);
      if (cancelled) return;
      if (clientAdmin) {
        setIsAiAdmin(true);
        void ensurePublicAdminBadge(user);
      }
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/ai/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (!cancelled) {
            setIsAiAdmin(clientAdmin);
            setIsAiAdminEmail(false);
          }
          return;
        }
        const data = (await res.json()) as {
          isAdmin?: boolean;
          isAiAdminEmail?: boolean;
          claimsUpdated?: boolean;
        };
        if (data?.claimsUpdated && !cancelled) {
          await user.getIdToken(true).catch(() => undefined);
        }
        if (!cancelled) {
          const nextIsAiAdminEmail = Boolean(data?.isAiAdminEmail);
          const nextIsAdmin = clientAdmin || Boolean(data?.isAdmin);
          setIsAiAdmin(nextIsAdmin);
          setIsAiAdminEmail(nextIsAiAdminEmail);
          if (nextIsAdmin) {
            void ensurePublicAdminBadge(user);
          }
          if (!nextIsAiAdminEmail) {
            setPackagesOpen(false);
            setOfficialPackages([]);
            setPackagesError(null);
          }
        }
      } catch {
        if (!cancelled) {
          setIsAiAdmin(clientAdmin);
          setIsAiAdminEmail(false);
          setPackagesOpen(false);
          setOfficialPackages([]);
          setPackagesError(null);
        }
      }
    };
    void checkAdminStatus();
    const onAccessUpdated = () => {
      void checkAdminStatus();
    };
    window.addEventListener('yuzu-ai-access-updated', onAccessUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('yuzu-ai-access-updated', onAccessUpdated);
    };
  }, [user]);

  const loadOfficialPackages = async () => {
    if (!user?.uid || !user.emailVerified || !isAiAdminEmail) return;
    setPackagesLoading(true);
    setPackagesError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/ai/admin/official-packages', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(errData?.message || '公式パッケージ一覧の取得に失敗しました。');
      }
      const data = (await res.json()) as {
        packages?: Array<{
          id: string;
          fileName: string;
          displayName: string;
          kind: 'widget' | 'plugin';
          version: string;
          available: boolean;
          sizeBytes: number;
        }>;
      };
      setOfficialPackages(Array.isArray(data.packages) ? data.packages : []);
    } catch (err) {
      setPackagesError(err instanceof Error ? err.message : '公式パッケージ一覧の取得に失敗しました。');
    } finally {
      setPackagesLoading(false);
    }
  };

  const handleToggleOfficialPackages = () => {
    setPackagesOpen((prev) => {
      const next = !prev;
      if (next && (officialPackages.length === 0 || Boolean(packagesError)) && !packagesLoading) {
        void loadOfficialPackages();
      }
      return next;
    });
  };

  const handleDownloadOfficialPackage = async (fileName: string, displayName: string) => {
    if (!user?.uid || !user.emailVerified || !isAiAdminEmail) return;
    setDownloadingFile(fileName);
    setPackagesError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/ai/admin/official-packages/${encodeURIComponent(fileName)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(errData?.message || `ダウンロードに失敗しました (${res.status})。`);
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0) {
        throw new Error('ダウンロードしたファイルが空でした。');
      }
      const blob = new Blob([buf], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 15000);
      onNotice?.('ok', `${displayName} をダウンロードしました。`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ダウンロードに失敗しました。';
      setPackagesError(msg);
      onNotice?.('err', msg);
    } finally {
      setDownloadingFile(null);
    }
  };

  useEffect(() => {
    setAvatarFailed(false);
    if (!user?.uid) {
      setProfileOverride(null);
      return;
    }
    let cancelled = false;
    void fetchPublicProfileByUid(user.uid)
      .then((profile) => {
        if (cancelled || !profile) return;
        setProfileOverride({
          handle: profile.handle,
          displayName: profile.displayName,
          photoURL: profile.photoURL,
        });
      })
      .catch(() => {
        // Fallback silently to Firebase Auth user photo/name
      });

    const onProfileUpdated = (e: Event) => {
      const detail = (e as CustomEvent<PublicProfile>).detail;
      if (!detail || detail.uid !== user.uid) return;
      setAvatarFailed(false);
      setProfileOverride({
        handle: detail.handle,
        displayName: detail.displayName,
        photoURL: detail.photoURL || '',
      });
    };
    window.addEventListener('yuzu-public-profile-updated', onProfileUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('yuzu-public-profile-updated', onProfileUpdated);
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSignOut = async () => {
    setOpen(false);
    try {
      await signOut();
      onNotice?.('ok', 'Signed out.');
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  if (!authReady) {
    return (
      <div
        className="h-7 w-7 rounded-[var(--yuzu-control-radius)] animate-pulse"
        style={{ backgroundColor: 'var(--yuzu-hover-tint)' }}
        aria-hidden="true"
      />
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => openAuthModal('signin')}
        title="Sign in to unlock AI Assistant and account cloud sync"
        className="px-2.5 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
        }}
      >
        <LogIn className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
        <span className={compact ? 'hidden md:inline' : ''}>Sign in</span>
      </button>
    );
  }

  const displayName =
    profileOverride?.displayName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Creator';
  const avatarUrl =
    profileOverride && profileOverride.photoURL !== undefined
      ? profileOverride.photoURL || undefined
      : user.photoURL || undefined;
  const showAvatarImg = Boolean(avatarUrl && !avatarFailed);
  const initials = displayName.trim().slice(0, 2).toUpperCase() || 'YZ';
  const unverified = !user.emailVerified;

  const syncSummary = unverified
    ? 'Verify email to enable cloud sync'
    : cloudSyncState === 'offline'
    ? 'Offline — Saved locally (queues sync)'
    : cloudSyncState === 'syncing'
    ? 'Syncing layouts, themes & projects...'
    : cloudSyncState === 'error'
    ? 'Cloud sync issue (retry or auto-syncs online)'
    : lastSyncedAt
    ? `Cloud synced (${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
    : 'Account cloud sync active';

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account menu (${displayName})`}
        title={syncSummary}
        className="pl-1.5 pr-2 py-1 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: open
            ? 'var(--yuzu-accent)'
            : unverified || cloudSyncState === 'offline'
            ? 'var(--yuzu-warning)'
            : cloudSyncState === 'error'
            ? 'var(--yuzu-red)'
            : 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
        }}
      >
        {showAvatarImg ? (
          <img
            src={avatarUrl}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="w-5 h-5 object-cover shrink-0 border rounded-full"
            style={{ borderColor: 'var(--yuzu-hairline)' }}
          />
        ) : (
          <span
            className="w-5 h-5 shrink-0 flex items-center justify-center text-[10px] font-display font-bold rounded-full"
            style={{
              backgroundColor: 'var(--yuzu-accent-soft)',
              color: 'var(--yuzu-accent)',
            }}
            aria-hidden="true"
          >
            {initials}
          </span>
        )}
        <span className={`${compact ? 'hidden lg:inline' : 'hidden sm:inline'} max-w-[110px] truncate`}>
          {displayName}
        </span>
        {unverified ? (
          <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
        ) : cloudSyncState === 'offline' ? (
          <WifiOff className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
        ) : cloudSyncState === 'error' ? (
          <CloudOff className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-red)' }} aria-hidden="true" />
        ) : cloudSyncState === 'syncing' ? (
          <RefreshCw className="w-3 h-3 shrink-0 animate-spin" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
        ) : null}
        <ChevronDown className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
      </button>

      <AnimatedDropdown
        open={open}
        className="absolute right-0 mt-1.5 w-68 border shadow-xl z-50 overflow-hidden text-xs rounded-[var(--yuzu-card-radius)]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
          boxShadow: 'var(--yuzu-shadow-elevated)',
        }}
      >
          <div className="px-3 py-2.5 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="flex items-center gap-2.5">
              {showAvatarImg ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-8 h-8 object-cover shrink-0 border rounded-full"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                />
              ) : (
                <span
                  className="w-8 h-8 shrink-0 flex items-center justify-center text-xs font-display font-bold rounded-full"
                  style={{
                    backgroundColor: 'var(--yuzu-accent-soft)',
                    color: 'var(--yuzu-accent)',
                  }}
                  aria-hidden="true"
                >
                  {initials}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold truncate">{displayName}</span>
                  {isAiAdmin && (
                    <span
                      className="px-1.5 py-0.5 text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0 border rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-accent-soft)',
                        borderColor: 'var(--yuzu-accent)',
                        color: 'var(--yuzu-accent)',
                      }}
                    >
                      <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
                      Admin
                    </span>
                  )}
                </div>
                {user.email && (
                  <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {user.email}
                  </div>
                )}
              </div>
            </div>
            <div
              className="mt-1.5 flex items-center gap-1.5 text-[11px]"
              style={{
                color:
                  cloudSyncState === 'error'
                    ? 'var(--yuzu-red)'
                    : unverified || cloudSyncState === 'offline'
                    ? 'var(--yuzu-warning)'
                    : 'var(--yuzu-text-muted)',
              }}
            >
              {unverified || cloudSyncState === 'error' ? (
                <CloudOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : cloudSyncState === 'offline' ? (
                <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Cloud
                  className={`w-3 h-3 shrink-0 ${cloudSyncState === 'syncing' ? 'animate-pulse' : ''}`}
                  style={{ color: 'var(--yuzu-accent)' }}
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{syncSummary}</span>
            </div>
            {unverified && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openAuthModal('verify');
                }}
                className="mt-1.5 w-full px-2 py-1 text-left text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-warning-soft)',
                  color: 'var(--yuzu-warning)',
                }}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Email unverified — Verify now</span>
              </button>
            )}
          </div>

          <div className="p-1.5 flex flex-col gap-0.5">
            {!unverified && onSyncNow && (
              <button
                type="button"
                disabled={cloudSyncState === 'syncing' || cloudSyncState === 'offline'}
                onClick={() => {
                  setOpen(false);
                  onSyncNow();
                }}
                className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer disabled:opacity-50 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${cloudSyncState === 'syncing' ? 'animate-spin' : ''}`}
                  style={{ color: cloudSyncState === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-accent)' }}
                  aria-hidden="true"
                />
                <span>
                  {cloudSyncState === 'error'
                    ? 'Retry Cloud Sync'
                    : cloudSyncState === 'offline'
                    ? 'Offline (Sync Queued)'
                    : 'Sync Account Workspace'}
                </span>
              </button>
            )}

            {onOpenProfile && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenProfile();
                }}
                className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              >
                <Globe className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>My Public Profile</span>
              </button>
            )}

            {onOpenCreators && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenCreators();
                }}
                className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              >
                <Users className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>Creators Directory</span>
              </button>
            )}

            {isAiAdmin && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (onOpenAiAdmin) {
                    onOpenAiAdmin();
                  } else {
                    window.dispatchEvent(new Event('yuzu-open-ai-admin'));
                  }
                }}
                className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              >
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>Admin settings</span>
              </button>
            )}

            {isAiAdminEmail && (
              <div
                className="border-t pt-1 mt-0.5"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                <button
                  type="button"
                  onClick={handleToggleOfficialPackages}
                  aria-expanded={packagesOpen}
                  className="w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Package className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    <span className="truncate">Official Packages</span>
                  </span>
                  {packagesOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                  )}
                </button>
                {packagesOpen && (
                  <div className="mt-1 px-1 pb-1 flex flex-col gap-0.5">
                    {packagesError && (
                      <div
                        className="px-2 py-1.5 text-[11px] flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                        style={{
                          color: 'var(--yuzu-red)',
                          backgroundColor: 'var(--yuzu-red-soft)',
                        }}
                      >
                        <span className="min-w-0 break-words">{packagesError}</span>
                        <button
                          type="button"
                          onClick={() => void loadOfficialPackages()}
                          className="shrink-0 underline cursor-pointer text-[10px]"
                        >
                          再取得
                        </button>
                      </div>
                    )}
                    {packagesLoading ? (
                      <div
                        className="px-2 py-1.5 text-[11px] flex items-center gap-1.5"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                        <span>読み込み中...</span>
                      </div>
                    ) : officialPackages.length === 0 ? (
                      !packagesError && (
                        <div
                          className="px-2 py-1.5 text-[11px]"
                          style={{ color: 'var(--yuzu-text-muted)' }}
                        >
                          ダウンロード可能なパッケージがありません
                        </div>
                      )
                    ) : (
                      officialPackages.map((pkg) => {
                        const isBusy = downloadingFile === pkg.fileName;
                        const sizeKb = Math.max(1, Math.round(pkg.sizeBytes / 1024));
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            disabled={!pkg.available || isBusy}
                            onClick={() => void handleDownloadOfficialPackage(pkg.fileName, pkg.displayName)}
                            title={pkg.available ? `${pkg.fileName} (${sizeKb} KB)` : 'サーバー上にファイルがありません'}
                            className="w-full px-2 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-medium truncate">{pkg.displayName}</div>
                              <div
                                className="text-[10px] truncate"
                                style={{ color: 'var(--yuzu-text-muted)' }}
                              >
                                {pkg.kind === 'widget' ? 'Widget' : 'Plugin'} · v{pkg.version}
                                {pkg.available ? ` · ${sizeKb} KB` : ' · 未配置'}
                              </div>
                            </div>
                            {isBusy ? (
                              <RefreshCw
                                className="w-3.5 h-3.5 shrink-0 animate-spin"
                                style={{ color: 'var(--yuzu-accent)' }}
                                aria-hidden="true"
                              />
                            ) : (
                              <Download
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: pkg.available ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)' }}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-red)' }}
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
      </AnimatedDropdown>
    </div>
  );
}
