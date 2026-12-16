import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, LogIn, LogOut, Palette, User as UserIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface AccountMenuProps {
  compact?: boolean;
  onOpenThemeStore?: () => void;
  onNotice?: (kind: 'ok' | 'err', text: string) => void;
}

export function AccountMenu({ compact = false, onOpenThemeStore, onNotice }: AccountMenuProps) {
  const { user, authReady, openAuthModal, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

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
        title="Sign in or create an account to publish themes"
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

  const displayName = user.displayName || user.email?.split('@')[0] || 'Creator';
  const unverified = !user.emailVerified;

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account menu (${displayName})`}
        className="px-2 py-1 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: open ? 'var(--yuzu-accent)' : unverified ? 'var(--yuzu-warning)' : 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
        }}
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="w-4 h-4 rounded-full object-cover shrink-0"
          />
        ) : (
          <UserIcon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
        )}
        <span className={`${compact ? 'hidden lg:inline' : 'hidden sm:inline'} max-w-[110px] truncate`}>
          {displayName}
        </span>
        {unverified && (
          <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
        )}
        <ChevronDown className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="absolute right-0 mt-1.5 w-64 border shadow-xl z-50 overflow-hidden text-xs rounded-[var(--yuzu-card-radius)]"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            color: 'var(--yuzu-text)',
            boxShadow: 'var(--yuzu-shadow-elevated)',
          }}
        >
          <div className="px-3 py-2.5 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="font-semibold truncate">{displayName}</div>
            {user.email && (
              <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                {user.email}
              </div>
            )}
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
            {onOpenThemeStore && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenThemeStore();
                }}
                className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              >
                <Palette className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>Theme Store & Publish</span>
              </button>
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
        </div>
      )}
    </div>
  );
}
