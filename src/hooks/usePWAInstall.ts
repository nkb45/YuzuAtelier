import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as unknown as { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true
  );
}

function detectIOSDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    /macintosh/.test(ua) &&
    typeof window.navigator.maxTouchPoints === 'number' &&
    window.navigator.maxTouchPoints > 1;
  return isClassicIOS || isIPadOS;
}

// Shared module-level state so `beforeinstallprompt` is never lost across view switches
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = detectStandaloneMode();
const listeners = new Set<() => void>();
let listenersRegistered = false;

// Shared PWA service-worker update state
let sharedNeedsRefresh = false;
let sharedOfflineReady = false;
let sharedUpdateRunner: ((reloadPage?: boolean) => Promise<void>) | null = null;
const updateListeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

function notifyUpdateListeners() {
  updateListeners.forEach((cb) => cb());
}

export function setPwaUpdateNeedsRefresh(
  updateFn: (reloadPage?: boolean) => Promise<void>
): void {
  sharedUpdateRunner = updateFn;
  sharedNeedsRefresh = true;
  notifyUpdateListeners();
}

export function markPwaOfflineReady(): void {
  sharedOfflineReady = true;
  notifyUpdateListeners();
}

function ensureGlobalListeners() {
  if (listenersRegistered || typeof window === 'undefined') return;
  listenersRegistered = true;

  sharedIsInstalled = detectStandaloneMode();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    notifyListeners();
  });

  const standaloneQuery = window.matchMedia('(display-mode: standalone)');
  const wcoQuery = window.matchMedia('(display-mode: window-controls-overlay)');
  const onDisplayChange = () => {
    const installedNow = detectStandaloneMode();
    if (installedNow) {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
    } else {
      sharedIsInstalled = false;
    }
    notifyListeners();
  };
  if (typeof standaloneQuery.addEventListener === 'function') {
    standaloneQuery.addEventListener('change', onDisplayChange);
  }
  if (typeof wcoQuery.addEventListener === 'function') {
    wcoQuery.addEventListener('change', onDisplayChange);
  }
}

if (typeof window !== 'undefined') {
  ensureGlobalListeners();
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => sharedIsInstalled);
  const [isIOS, setIsIOS] = useState<boolean>(() => detectIOSDevice());

  useEffect(() => {
    ensureGlobalListeners();
    setIsIOS(detectIOSDevice());

    const sync = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(sharedIsInstalled || detectStandaloneMode());
    };

    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = sharedDeferredPrompt;
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
      notifyListeners();
      return true;
    }
    return false;
  }, []);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function usePWAUpdate() {
  const [needsRefresh, setNeedsRefresh] = useState<boolean>(() => sharedNeedsRefresh);
  const [offlineReady, setOfflineReady] = useState<boolean>(() => sharedOfflineReady);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const sync = () => {
      setNeedsRefresh(sharedNeedsRefresh);
      setOfflineReady(sharedOfflineReady);
    };
    sync();
    updateListeners.add(sync);
    return () => {
      updateListeners.delete(sync);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (!sharedUpdateRunner) {
      window.location.reload();
      return;
    }
    setIsUpdating(true);
    try {
      await sharedUpdateRunner(true);
    } catch {
      window.location.reload();
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    sharedNeedsRefresh = false;
    notifyUpdateListeners();
  }, []);

  const dismissOfflineReady = useCallback(() => {
    sharedOfflineReady = false;
    notifyUpdateListeners();
  }, []);

  return {
    needsRefresh,
    offlineReady,
    isUpdating,
    applyUpdate,
    dismissUpdate,
    dismissOfflineReady,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
