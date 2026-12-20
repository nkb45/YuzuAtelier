import { useEffect, useRef, useState } from 'react';

export type PresenceState = 'open' | 'closed';

/**
 * Matches the prefers-reduced-motion pattern used in MarketplaceDiscoverView.tsx.
 */
export function usePrefersReducedMotion(): boolean {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return prefersReducedMotion;
}

export interface AnimatedPresenceResult {
  /** Whether the element should currently remain mounted in the DOM. */
  shouldRender: boolean;
  /** Visual transition state reflected on `data-state`. */
  state: PresenceState;
  /** Whether reduced motion is active for the user. */
  prefersReducedMotion: boolean;
}

/**
 * Keeps an overlay/dropdown mounted long enough for its exit transition to finish
 * before unmounting from the DOM.
 */
export function useAnimatedPresence(open: boolean, exitMs = 180): AnimatedPresenceResult {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [shouldRender, setShouldRender] = useState(open);
  const [state, setState] = useState<PresenceState>(open ? 'open' : 'closed');
  const exitTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (open) {
      setShouldRender(true);
      if (prefersReducedMotion) {
        setState('open');
        return;
      }
      setState('closed');
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = requestAnimationFrame(() => {
          setState('open');
        });
      });
      return;
    }

    setState('closed');
    if (prefersReducedMotion) {
      setShouldRender(false);
      return;
    }

    exitTimerRef.current = window.setTimeout(() => {
      setShouldRender(false);
      exitTimerRef.current = null;
    }, exitMs);

    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, exitMs, prefersReducedMotion]);

  return { shouldRender, state, prefersReducedMotion };
}
