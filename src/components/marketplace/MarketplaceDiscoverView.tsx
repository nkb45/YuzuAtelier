import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Palette,
  Pause,
  Play,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { ThemeDefinition } from '../../types';
import { ExtensionIcon } from '../IconResolver';
import {
  CanonicalMarketplaceTab,
  CuratedCollectionView,
  filterAndSortCatalog,
  MarketplaceFilterState,
  MarketplaceItem,
  PersonalizedRecommendation,
} from './marketplaceModel';
import {
  AuthorInline,
  formatKindLabel,
  formatTrustLabel,
  MarketplaceWidgetIdePreview,
  MiniIdePreview,
  StarRatingInline,
  UnifiedItemCard,
} from './marketplaceShared';

interface MarketplaceDiscoverViewProps {
  catalog: MarketplaceItem[];
  collections: CuratedCollectionView[];
  recommendations: PersonalizedRecommendation[];
  busyIds: Set<string>;
  compareIds: string[];
  onSelectItem: (item: MarketplaceItem) => void;
  onPrimaryAction: (item: MarketplaceItem) => void;
  onToggleFavorite: (item: MarketplaceItem) => void;
  onToggleLikeStoreItem?: (item: MarketplaceItem) => void;
  onToggleCompare: (item: MarketplaceItem) => void;
  onPreviewTheme: (theme: ThemeDefinition) => void;
  onOpenCreatorProfile: (uidOrHandle: string, fallbackName?: string) => void;
  onNavigateTab: (tab: CanonicalMarketplaceTab, filterPatch?: Partial<MarketplaceFilterState>) => void;
  onOpenCollection: (collection: CuratedCollectionView) => void;
}

function getLocalDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  const rand = mulberry32(hashSeed(seedStr));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Prioritize items that are NOT added by default:
 * 0 = Community / non-official items not yet installed/active
 * 1 = Optional official extension packages not yet installed
 * 2 = Non-builtin items already installed or user-created (excluding active theme)
 * 3 = Built-in default widgets, official themes, and currently active theme
 */
function getDiscoveryPriority(item: MarketplaceItem): number {
  const isDefaultBuiltin =
    Boolean(item.builtinWidget) ||
    (item.targetKind === 'theme' && item.isOfficial);
  const notAdded = !item.isInstalled && !item.isActiveTheme;

  if (notAdded && !item.isOfficial) return 0;
  if (notAdded && !isDefaultBuiltin) return 1;
  if (!isDefaultBuiltin && !item.isActiveTheme) return 2;
  return 3;
}

function rankAndRotateDaily<T>(
  items: T[],
  getItem: (entry: T) => MarketplaceItem,
  dayKey: string,
  salt: string,
  preferFeatured = false
): T[] {
  const buckets: [T[], T[], T[], T[]] = [[], [], [], []];
  for (const entry of items) {
    const p = getDiscoveryPriority(getItem(entry));
    buckets[p].push(entry);
  }
  const result: T[] = [];
  buckets.forEach((bucket, tier) => {
    if (bucket.length === 0) return;
    if (preferFeatured) {
      const feat = shuffleWithSeed(
        bucket.filter((e) => getItem(e).featured),
        `${dayKey}:${salt}:t${tier}:feat`
      );
      const rest = shuffleWithSeed(
        bucket.filter((e) => !getItem(e).featured),
        `${dayKey}:${salt}:t${tier}:rest`
      );
      result.push(...feat, ...rest);
    } else {
      result.push(...shuffleWithSeed(bucket, `${dayKey}:${salt}:t${tier}`));
    }
  });
  return result;
}

export function MarketplaceDiscoverView({
  catalog,
  collections,
  recommendations,
  busyIds,
  compareIds,
  onSelectItem,
  onPrimaryAction,
  onToggleFavorite,
  onToggleLikeStoreItem,
  onToggleCompare,
  onPreviewTheme,
  onOpenCreatorProfile,
  onNavigateTab,
  onOpenCollection,
}: MarketplaceDiscoverViewProps) {
  const [dayKey, setDayKey] = useState<string>(() => getLocalDayKey());

  // Automatically roll over Discover selections if the tab remains open across midnight
  useEffect(() => {
    const syncDay = () => {
      const next = getLocalDayKey();
      setDayKey((prev) => (prev === next ? prev : next));
    };
    const interval = window.setInterval(syncDay, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncDay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const heroItems = useMemo(() => {
    const rotated = rankAndRotateDaily(catalog, (i) => i, dayKey, 'hero', true);
    return rotated.slice(0, 6);
  }, [catalog, dayKey]);

  const [heroSlide, setHeroSlide] = useState(0);
  const [heroTransitioning, setHeroTransitioning] = useState(true);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroHovered, setHeroHovered] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const heroProgressRef = useRef<HTMLDivElement | null>(null);

  const HERO_INTERVAL_MS = 5500;
  const hasMultipleHero = heroItems.length > 1;
  // Clone the first slide at the end so forward auto-scroll wraps seamlessly without rewinding
  const heroSlides = useMemo(
    () => (hasMultipleHero ? [...heroItems, heroItems[0]] : heroItems),
    [heroItems, hasMultipleHero]
  );
  const logicalHeroIndex = hasMultipleHero ? heroSlide % heroItems.length : 0;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (heroItems.length === 0) return;
    if (heroSlide > heroItems.length) {
      setHeroTransitioning(false);
      setHeroSlide(0);
    }
  }, [heroSlide, heroItems.length]);

  const goNextHero = useCallback(() => {
    if (!hasMultipleHero) return;
    setHeroTransitioning(true);
    setHeroSlide((curr) => (curr >= heroItems.length ? 1 : curr + 1));
  }, [hasMultipleHero, heroItems.length]);

  const goPrevHero = useCallback(() => {
    if (!hasMultipleHero) return;
    if (heroSlide === 0) {
      // Jump seamlessly to clone at end, then animate back one frame later
      setHeroTransitioning(false);
      setHeroSlide(heroItems.length);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setHeroTransitioning(true);
          setHeroSlide(heroItems.length - 1);
        });
      });
      return;
    }
    setHeroTransitioning(true);
    setHeroSlide((curr) => Math.max(0, curr - 1));
  }, [hasMultipleHero, heroSlide, heroItems.length]);

  const jumpToHero = useCallback((targetIdx: number) => {
    setHeroTransitioning(true);
    setHeroSlide(targetIdx);
  }, []);

  const autoPlayActive = hasMultipleHero && !heroPaused && !heroHovered && !prefersReducedMotion;

  useEffect(() => {
    if (!autoPlayActive) return;
    const timer = window.setTimeout(() => {
      goNextHero();
    }, HERO_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [autoPlayActive, heroSlide, goNextHero]);

  const handleHeroTrackTransitionEnd = useCallback(() => {
    if (hasMultipleHero && heroSlide === heroItems.length) {
      setHeroTransitioning(false);
      setHeroSlide(0);
    }
  }, [hasMultipleHero, heroSlide, heroItems.length]);

  useEffect(() => {
    if (!heroTransitioning) {
      const raf = requestAnimationFrame(() => setHeroTransitioning(true));
      return () => cancelAnimationFrame(raf);
    }
  }, [heroTransitioning]);

  const activeHero = heroItems[logicalHeroIndex] || heroItems[0] || null;

  const dailyRecommendations = useMemo(() => {
    const heroSet = new Set(heroItems.map((i) => i.uid));
    const rotated = rankAndRotateDaily(recommendations, (r) => r.item, dayKey, 'rec');
    const fresh = rotated.filter((r) => !heroSet.has(r.item.uid));
    return (fresh.length >= 4 ? fresh : rotated).slice(0, 4);
  }, [recommendations, heroItems, dayKey]);

  const { trendingItems, popularItems, newAndUpdated } = useMemo(() => {
    const used = new Set<string>(heroItems.map((i) => i.uid));
    dailyRecommendations.forEach((r) => used.add(r.item.uid));

    const pickShelf = (sortBy: 'trending' | 'popular' | 'updated', salt: string, count = 4): MarketplaceItem[] => {
      const base = filterAndSortCatalog(catalog, {
        query: '',
        kind: 'all',
        category: 'All',
        tag: 'All',
        minRating: 0,
        updatedWithinDays: 0,
        installStatus: 'all',
        compatibility: 'all',
        tone: 'all',
        sortBy,
      });
      // Prioritize uninstalled / non-default items, then take a generous top slice so each shelf keeps its character while rotating daily
      const prioritized = [
        ...base.filter((i) => getDiscoveryPriority(i) === 0).slice(0, 16),
        ...base.filter((i) => getDiscoveryPriority(i) === 1).slice(0, 16),
        ...base.filter((i) => getDiscoveryPriority(i) === 2).slice(0, 12),
        ...base.filter((i) => getDiscoveryPriority(i) === 3).slice(0, 12),
      ];
      const rotated = rankAndRotateDaily(prioritized, (i) => i, dayKey, salt);
      const picked: MarketplaceItem[] = [];
      for (const item of rotated) {
        if (picked.length >= count) break;
        if (used.has(item.uid)) continue;
        picked.push(item);
        used.add(item.uid);
      }
      if (picked.length < count) {
        for (const item of rotated) {
          if (picked.length >= count) break;
          if (picked.some((p) => p.uid === item.uid)) continue;
          picked.push(item);
        }
      }
      return picked;
    };

    return {
      trendingItems: pickShelf('trending', 'trending'),
      popularItems: pickShelf('popular', 'popular'),
      newAndUpdated: pickShelf('updated', 'updated'),
    };
  }, [catalog, heroItems, dailyRecommendations, dayKey]);

  const categories = useMemo(() => {
    const map = new Map<string, { name: string; count: number; targetTab: CanonicalMarketplaceTab }>();
    for (const item of catalog) {
      const targetTab: CanonicalMarketplaceTab =
        item.targetKind === 'plugin'
          ? 'plugins'
          : item.targetKind === 'theme'
          ? 'themes'
          : item.targetKind === 'custom-widget'
          ? 'custom-widgets'
          : 'widgets';
      const existing = map.get(item.category);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.category, { name: item.category, count: 1, targetTab });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [catalog]);

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  const compareFull = compareIds.length >= 4;

  return (
    <div className="space-y-12 pb-12">
      {/* Hero Featured Editorial Carousel */}
      {activeHero ? (
        <section
          aria-label="Featured Marketplace Showcase"
          aria-roledescription="carousel"
          onMouseEnter={() => setHeroHovered(true)}
          onMouseLeave={() => setHeroHovered(false)}
          onFocus={() => setHeroHovered(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setHeroHovered(false);
            }
          }}
          className="relative yuzu-atelier-hero border overflow-hidden"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          {/* Sliding Horizontal Track */}
          <div
            className="flex will-change-transform"
            style={{
              transform: `translate3d(-${heroSlide * 100}%, 0, 0)`,
              transition:
                heroTransitioning && !prefersReducedMotion
                  ? 'transform 720ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
            }}
            onTransitionEnd={handleHeroTrackTransitionEnd}
          >
            {heroSlides.map((slide, sIdx) => {
              const isClone = hasMultipleHero && sIdx === heroItems.length;
              const isCurrent = sIdx === heroSlide;
              const isWidgetSlide = slide.targetKind === 'widget' || slide.targetKind === 'custom-widget';
              const ambientAccent = slide.themeDef?.colors.accent || 'var(--yuzu-accent)';
              return (
                <div
                  key={`${slide.uid}-${sIdx}`}
                  className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12 items-stretch"
                  style={{
                    backgroundImage: `radial-gradient(ellipse 68% 85% at 82% 48%, color-mix(in srgb, ${ambientAccent} 9%, transparent) 0%, transparent 70%)`,
                  }}
                  aria-hidden={isClone || !isCurrent}
                >
                  <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-8">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5"
                          style={{ color: 'var(--yuzu-accent)' }}
                        >
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Daily Pick · {formatKindLabel(slide.targetKind)}</span>
                        </span>
                        <span
                          className="text-[11px] font-mono tabular-nums"
                          style={{ color: 'var(--yuzu-text-subtle)' }}
                        >
                          {String((isClone ? 0 : sIdx) + 1).padStart(2, '0')} / {String(heroItems.length).padStart(2, '0')}
                        </span>
                      </div>

                      <h2
                        className="font-display text-2xl sm:text-[34px] font-bold tracking-[-0.025em] leading-[1.15] max-w-2xl"
                        style={{ color: 'var(--yuzu-text)', textWrap: 'balance' }}
                      >
                        {slide.title}
                      </h2>
                      <p
                        className="text-[13.5px] leading-relaxed max-w-xl"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        {slide.description}
                      </p>

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs pt-1 tabular-nums"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        <AuthorInline
                          author={slide.author}
                          authorUid={slide.authorUid}
                          authorHandle={slide.authorHandle}
                          authorPhotoUrl={slide.authorPhotoUrl}
                          isVerifiedAdmin={slide.trustTier === 'verified-admin'}
                          onOpenCreatorProfile={onOpenCreatorProfile}
                        />
                        <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
                        <span>{formatTrustLabel(slide)}</span>
                        <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
                        <span className="font-mono text-[11px]">v{slide.version}</span>
                        <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
                        <StarRatingInline
                          averageRating={slide.averageRating}
                          reviewCount={slide.reviewCount}
                        />
                        {slide.installCount > 0 && (
                          <>
                            <span aria-hidden="true" style={{ color: 'var(--yuzu-border-strong)' }}>·</span>
                            <span>{slide.installCount} installs</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        tabIndex={isCurrent ? 0 : -1}
                        onClick={() => onPrimaryAction(slide)}
                        disabled={busyIds.has(slide.uid) || slide.isActiveTheme}
                        className="px-5 py-2.5 text-xs font-semibold border cursor-pointer disabled:opacity-60 hover:opacity-90 transition-opacity whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--yuzu-accent)',
                          borderColor: 'var(--yuzu-accent)',
                          color: 'var(--yuzu-accent-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        {slide.targetKind === 'theme'
                          ? slide.isActiveTheme
                            ? 'Active Theme'
                            : 'Apply Theme'
                          : slide.isInstalled
                          ? slide.targetKind === 'plugin'
                            ? 'Run Plugin'
                            : 'Add to Workspace'
                          : 'Install Now'}
                      </button>
                      <button
                        type="button"
                        tabIndex={isCurrent ? 0 : -1}
                        onClick={() => onSelectItem(slide)}
                        className="px-5 py-2.5 text-xs font-medium border cursor-pointer inline-flex items-center gap-1.5 hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor: 'transparent',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <span>Inspect Details</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Editorial Preview Stage */}
                  <div
                    className="lg:col-span-5 p-7 sm:p-9 border-t lg:border-t-0 lg:border-l flex items-center justify-center relative"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--yuzu-surface-alt) 55%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 70%, transparent)',
                    }}
                  >
                    <div
                      className="w-full max-w-sm"
                      style={{
                        transform: isCurrent || prefersReducedMotion ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(10px, 0, 0) scale(0.985)',
                        opacity: isCurrent ? 1 : 0.72,
                        transition: prefersReducedMotion
                          ? 'none'
                          : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1) 70ms, opacity 520ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    >
                      {slide.themeDef ? (
                        <div className="space-y-3">
                          <div className="yuzu-preview-stage">
                            <MiniIdePreview colors={slide.themeDef.colors} height="h-44" />
                          </div>
                          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                            <span className="capitalize">{slide.themeDef.tone} mode · 25 color tokens</span>
                            <button
                              type="button"
                              tabIndex={isCurrent ? 0 : -1}
                              onClick={() => onPreviewTheme(slide.themeDef!)}
                              className="font-medium hover:underline cursor-pointer"
                              style={{ color: 'var(--yuzu-accent)' }}
                            >
                              Live preview
                            </button>
                          </div>
                        </div>
                      ) : isWidgetSlide ? (
                        <div className="yuzu-preview-stage">
                          <MarketplaceWidgetIdePreview item={slide} height={176} />
                        </div>
                      ) : (
                        <div
                          className="yuzu-preview-stage border p-5 space-y-4"
                          style={{
                            backgroundColor: 'var(--yuzu-surface)',
                            borderColor: 'var(--yuzu-hairline)',
                          }}
                        >
                          <div className="flex items-center gap-3.5">
                            <div
                              className="w-11 h-11 border flex items-center justify-center overflow-hidden shrink-0"
                              style={{
                                backgroundColor: 'var(--yuzu-accent-soft)',
                                borderColor: 'color-mix(in srgb, var(--yuzu-accent) 30%, var(--yuzu-hairline))',
                                color: 'var(--yuzu-accent)',
                                borderRadius: 'var(--yuzu-control-radius)',
                              }}
                            >
                              {slide.targetKind === 'theme' ? (
                                <Palette className="w-5 h-5" />
                              ) : (
                                <ExtensionIcon name={slide.icon} iconUrl={slide.iconUrl} alt={slide.title} className="w-5 h-5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-display text-sm font-semibold truncate" style={{ color: 'var(--yuzu-text)' }}>
                                {slide.title}
                              </div>
                              <div className="text-[11px] font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                {slide.category} · SDK v{slide.sdkVersion}
                              </div>
                            </div>
                          </div>
                          <ul
                            className="space-y-2 pt-3 border-t text-xs"
                            style={{
                              borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)',
                              color: 'var(--yuzu-text-muted)',
                            }}
                          >
                            {slide.capabilities.slice(0, 3).map((cap, idx) => (
                              <li key={idx} className="flex items-center gap-2.5">
                                <span
                                  className="text-[10px] font-mono tabular-nums shrink-0"
                                  style={{ color: 'var(--yuzu-text-subtle)' }}
                                >
                                  0{idx + 1}
                                </span>
                                <span className="truncate">{cap}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quiet Carousel Controls Bar */}
          {hasMultipleHero && (
            <div
              className="px-7 sm:px-10 py-3 border-t flex items-center justify-between gap-4"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--yuzu-surface) 92%, transparent)',
                borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 70%, transparent)',
              }}
            >
              <div className="flex items-center gap-2" role="tablist" aria-label="Featured slides">
                {heroItems.map((it, idx) => {
                  const active = idx === logicalHeroIndex;
                  return (
                    <button
                      key={it.uid}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Show slide ${idx + 1}: ${it.title}`}
                      onClick={() => jumpToHero(idx)}
                      className="h-1 transition-all duration-300 cursor-pointer overflow-hidden relative"
                      style={{
                        width: active ? 36 : 14,
                        backgroundColor: 'color-mix(in srgb, var(--yuzu-border-strong) 55%, transparent)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      {active && (
                        <span
                          ref={heroProgressRef}
                          className="absolute inset-y-0 left-0"
                          style={{
                            backgroundColor: 'var(--yuzu-accent)',
                            width: '100%',
                            transformOrigin: 'left center',
                            animation: autoPlayActive
                              ? `yuzuHeroProgress ${HERO_INTERVAL_MS}ms linear forwards`
                              : undefined,
                          }}
                          key={`${logicalHeroIndex}-${autoPlayActive ? 'run' : 'hold'}`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setHeroPaused((p) => !p)}
                  className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors"
                  style={{
                    backgroundColor: 'transparent',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text-muted)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                  aria-label={heroPaused ? 'Resume auto-scroll' : 'Pause auto-scroll'}
                  title={heroPaused ? 'Resume auto-scroll' : 'Pause auto-scroll'}
                >
                  {heroPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={goPrevHero}
                  className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors"
                  style={{
                    backgroundColor: 'transparent',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                  aria-label="Previous featured item"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={goNextHero}
                  className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors"
                  style={{
                    backgroundColor: 'transparent',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                  aria-label="Next featured item"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Subtle keyframes for smooth slide progress bar */}
          <style>{`@keyframes yuzuHeroProgress { from { transform: scaleX(0); } to { transform: scaleX(1); } }`}</style>
        </section>
      ) : null}

      {/* Shelf: Personalized Recommendations */}
      {dailyRecommendations.length > 0 && (
        <section className="space-y-5">
          <div
            className="flex items-end justify-between gap-4 pb-3 border-b"
            style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
          >
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
                Recommended for You
              </h2>
              <p className="text-xs mt-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                Refreshed daily with new picks not yet added to your workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('search', { sortBy: 'recommended', query: '' })}
              className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0 whitespace-nowrap"
              style={{ color: 'var(--yuzu-accent)' }}
            >
              <span>Explore all</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {dailyRecommendations.map(({ item, reason }) => (
              <UnifiedItemCard
                key={item.uid}
                item={item}
                isBusy={busyIds.has(item.uid)}
                isComparing={compareSet.has(item.uid)}
                compareFull={compareFull}
                recommendationReason={reason}
                onSelect={onSelectItem}
                onPrimaryAction={onPrimaryAction}
                onToggleFavorite={onToggleFavorite}
                onToggleLikeStoreItem={onToggleLikeStoreItem}
                onToggleCompare={onToggleCompare}
                onPreviewTheme={onPreviewTheme}
                onOpenCreatorProfile={onOpenCreatorProfile}
              />
            ))}
          </div>
        </section>
      )}

      {/* Shelf: Curated Collections */}
      {collections.length > 0 && (
        <section className="space-y-5">
          <div
            className="pb-3 border-b"
            style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
          >
            <h2 className="font-display text-lg font-semibold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
              Curated Collections
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--yuzu-text-muted)' }}>
              Purpose-built bundles of widgets, plugins, and themes for specific coding workflows.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {collections.map((col, idx) => (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col)}
                className="group yuzu-atelier-card text-left border p-5 flex flex-col justify-between gap-6 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: 'var(--yuzu-accent)' }}
                    >
                      {String(idx + 1).padStart(2, '0')}. {col.tagline}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {col.items.length} items
                    </span>
                  </div>
                  <h3
                    className="font-display text-[15px] font-semibold tracking-tight group-hover:text-[var(--yuzu-accent)] transition-colors"
                    style={{ color: 'var(--yuzu-text)' }}
                  >
                    {col.title}
                  </h3>
                  <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {col.description}
                  </p>
                </div>
                <div
                  className="flex items-center justify-between gap-2 pt-3 border-t"
                  style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
                >
                  <div className="flex items-center -space-x-1 overflow-hidden">
                    {col.items.slice(0, 4).map((it) => (
                      <span
                        key={it.uid}
                        className="w-7 h-7 border flex items-center justify-center shrink-0 overflow-hidden"
                        style={{
                          backgroundColor: 'var(--yuzu-surface-alt)',
                          borderColor: 'var(--yuzu-surface)',
                          color: 'var(--yuzu-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                        title={it.title}
                      >
                        <ExtensionIcon name={it.icon} iconUrl={it.iconUrl} alt={it.title} className="w-3.5 h-3.5" />
                      </span>
                    ))}
                  </div>
                  <span
                    className="text-xs font-medium inline-flex items-center gap-1 transition-transform duration-150 group-hover:translate-x-0.5"
                    style={{ color: 'var(--yuzu-text)' }}
                  >
                    Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Shelf: Trending */}
      <section className="space-y-5">
        <div
          className="flex items-end justify-between gap-4 pb-3 border-b"
          style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
        >
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
              Trending Now
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('search', { sortBy: 'trending', query: '' })}
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {trendingItems.map((item) => (
            <UnifiedItemCard
              key={item.uid}
              item={item}
              isBusy={busyIds.has(item.uid)}
              isComparing={compareSet.has(item.uid)}
              compareFull={compareFull}
              onSelect={onSelectItem}
              onPrimaryAction={onPrimaryAction}
              onToggleFavorite={onToggleFavorite}
              onToggleLikeStoreItem={onToggleLikeStoreItem}
              onToggleCompare={onToggleCompare}
              onPreviewTheme={onPreviewTheme}
              onOpenCreatorProfile={onOpenCreatorProfile}
            />
          ))}
        </div>
      </section>

      {/* Shelf: Popular */}
      <section className="space-y-5">
        <div
          className="flex items-end justify-between gap-4 pb-3 border-b"
          style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
        >
          <h2 className="font-display text-lg font-semibold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
            Popular Across YuzuCode
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('search', { sortBy: 'popular', query: '' })}
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {popularItems.map((item) => (
            <UnifiedItemCard
              key={item.uid}
              item={item}
              isBusy={busyIds.has(item.uid)}
              isComparing={compareSet.has(item.uid)}
              compareFull={compareFull}
              onSelect={onSelectItem}
              onPrimaryAction={onPrimaryAction}
              onToggleFavorite={onToggleFavorite}
              onToggleLikeStoreItem={onToggleLikeStoreItem}
              onToggleCompare={onToggleCompare}
              onPreviewTheme={onPreviewTheme}
              onOpenCreatorProfile={onOpenCreatorProfile}
            />
          ))}
        </div>
      </section>

      {/* Shelf: Recently Updated */}
      <section className="space-y-5">
        <div
          className="flex items-end justify-between gap-4 pb-3 border-b"
          style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
        >
          <h2 className="font-display text-lg font-semibold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
            New &amp; Recently Updated
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('search', { sortBy: 'updated', query: '' })}
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {newAndUpdated.map((item) => (
            <UnifiedItemCard
              key={item.uid}
              item={item}
              isBusy={busyIds.has(item.uid)}
              isComparing={compareSet.has(item.uid)}
              compareFull={compareFull}
              onSelect={onSelectItem}
              onPrimaryAction={onPrimaryAction}
              onToggleFavorite={onToggleFavorite}
              onToggleLikeStoreItem={onToggleLikeStoreItem}
              onToggleCompare={onToggleCompare}
              onPreviewTheme={onPreviewTheme}
              onOpenCreatorProfile={onOpenCreatorProfile}
            />
          ))}
        </div>
      </section>

      {/* Browse by Category */}
      <section className="space-y-4">
        <div
          className="flex items-center gap-2.5 pb-3 border-b"
          style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
        >
          <Layers className="w-4 h-4" style={{ color: 'var(--yuzu-text-muted)' }} aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
            Browse Categories
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => onNavigateTab(cat.targetTab, { category: cat.name })}
              className="group yuzu-atelier-card border px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
              }}
            >
              <span
                className="text-xs font-medium truncate group-hover:text-[var(--yuzu-accent)] transition-colors"
                style={{ color: 'var(--yuzu-text)' }}
              >
                {cat.name}
              </span>
              <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                {cat.count}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
