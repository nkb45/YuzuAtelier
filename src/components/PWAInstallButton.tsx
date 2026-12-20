import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall, usePWAUpdate } from '../hooks/usePWAInstall';
import { AnimatedModal } from './ui/AnimatedOverlay';

export interface PWAInstallButtonProps {
  variant?: 'header' | 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // In standalone mode, hide compact/header install prompts completely
  if (isInstalled && variant !== 'card') {
    return null;
  }

  // Settings "About" card variant shows explicit install status or trigger
  if (variant === 'card') {
    if (isInstalled) {
      return (
        <div
          className="flex items-center gap-2 text-xs font-medium px-3 py-2 border rounded-[var(--yuzu-control-radius)]"
          style={{
            backgroundColor: 'var(--yuzu-green-soft)',
            borderColor: 'var(--yuzu-green)',
            color: 'var(--yuzu-green)',
          }}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Installed as standalone app</span>
        </div>
      );
    }

    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="px-3.5 py-2 text-xs font-semibold flex items-center gap-2 cursor-pointer hover:brightness-95 rounded-[var(--yuzu-control-radius)]"
          style={{
            backgroundColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-accent-text)',
          }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Install YuzuCode App</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="px-3 py-1.5 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add to Home Screen (iOS)</span>
          </button>
          <IOSInstallModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
        </>
      );
    }

    return (
      <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
        Open YuzuCode directly in Chrome, Edge, or Safari and select “Install app” from your browser’s address bar or menu to run it as a desktop/mobile app.
      </p>
    );
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install YuzuCode as an app"
        className={
          variant === 'compact'
            ? 'px-2 py-1 text-xs font-medium flex items-center gap-1.5 cursor-pointer border hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]'
            : 'px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer border hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]'
        }
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
        }}
      >
        <Download
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: 'var(--yuzu-accent)' }}
          aria-hidden="true"
        />
        <span className={variant === 'compact' ? 'hidden md:inline' : ''}>
          Install App
        </span>
      </button>
    );
  }

  // iOS Safari flow (beforeinstallprompt is not supported by WebKit)
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install YuzuCode on iPhone / iPad"
          className={
            variant === 'compact'
              ? 'px-2 py-1 text-xs font-medium flex items-center gap-1.5 cursor-pointer border hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]'
              : 'px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer border hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]'
          }
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            color: 'var(--yuzu-text)',
          }}
        >
          <Download
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: 'var(--yuzu-accent)' }}
            aria-hidden="true"
          />
          <span className={variant === 'compact' ? 'hidden md:inline' : ''}>
            Install App
          </span>
        </button>
        <IOSInstallModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
      </>
    );
  }

  return null;
};

const IOSInstallModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      ariaLabelledBy="ios-install-title"
      backdropClassName="bg-black/50 backdrop-blur-xs"
      panelClassName="yuzu-modal w-full max-w-sm border p-5 shadow-xl space-y-3"
      panelStyle={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-border)',
        color: 'var(--yuzu-text)',
      }}
    >
        <div className="flex items-center justify-between gap-2">
          <h3 id="ios-install-title" className="font-display text-sm font-bold">
            Install YuzuCode on iOS
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <ol
          className="space-y-2 text-xs leading-relaxed list-decimal pl-4"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <li>
            Tap the{' '}
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--yuzu-text)' }}>
              <Share className="w-3.5 h-3.5" aria-hidden="true" />
              Share
            </span>
            {' button in Safari’s toolbar.'}
          </li>
          <li>
            Scroll down and tap{' '}
            <strong style={{ color: 'var(--yuzu-text)' }}>
              Add to Home Screen
            </strong>
            .
          </li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
          style={{
            backgroundColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-accent-text)',
          }}
        >
          Done
        </button>
    </AnimatedModal>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-9 left-4 z-50 flex items-center gap-2 border px-3 py-1.5 text-xs font-medium shadow-lg"
      style={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-accent)',
        color: 'var(--yuzu-text)',
        borderRadius: 'var(--yuzu-card-radius)',
      }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
      <span>Offline — Changes saved locally &amp; queued for sync</span>
    </div>
  );
};

export const PWAUpdateBanner: React.FC = () => {
  const {
    needsRefresh,
    offlineReady,
    isUpdating,
    applyUpdate,
    dismissUpdate,
    dismissOfflineReady,
  } = usePWAUpdate();

  useEffect(() => {
    if (!offlineReady) return;
    const timer = window.setTimeout(() => {
      dismissOfflineReady();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [offlineReady, dismissOfflineReady]);

  if (needsRefresh) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-9 left-4 z-50 flex items-center gap-2.5 border px-3.5 py-2 text-xs font-medium shadow-xl"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-accent)',
          color: 'var(--yuzu-text)',
          borderRadius: 'var(--yuzu-card-radius)',
          boxShadow: 'var(--yuzu-shadow-elevated)',
        }}
      >
        <RefreshCw
          className={`w-3.5 h-3.5 shrink-0 ${isUpdating ? 'animate-spin' : ''}`}
          style={{ color: 'var(--yuzu-accent)' }}
          aria-hidden="true"
        />
        <span>New YuzuCode update is ready.</span>
        <button
          type="button"
          disabled={isUpdating}
          onClick={() => void applyUpdate()}
          className="px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:brightness-95 disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
          style={{
            backgroundColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-accent-text)',
          }}
        >
          {isUpdating ? 'Updating…' : 'Reload to Update'}
        </button>
        <button
          type="button"
          onClick={dismissUpdate}
          aria-label="Dismiss update notification"
          className="p-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (offlineReady) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-9 left-4 z-50 flex items-center gap-2 border px-3 py-1.5 text-xs font-medium shadow-lg"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-green)',
          color: 'var(--yuzu-text)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
        <span>Ready for offline use</span>
        <button
          type="button"
          onClick={dismissOfflineReady}
          aria-label="Close offline ready notice"
          className="p-0.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return null;
};
