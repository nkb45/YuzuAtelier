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
  onToggleCompare: (item: MarketplaceItem) => void;
  onPreviewTheme: (theme: ThemeDefinition) => void;
  onOpenCreatorProfile: (uidOrHandle: string, fallbackName?: string) => void;
  onNavigateTab: (tab: CanonicalMarketplaceTab, filterPatch?: Partial<MarketplaceFilterState>) => void;
  onOpenCollection: (collection: CuratedCollectionView) => void;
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
  onToggleCompare,
  onPreviewTheme,
  onOpenCreatorProfile,
  onNavigateTab,
  onOpenCollection,
}: MarketplaceDiscoverViewProps) {
  const heroItems = useMemo(() => {
    const featured = catalog.filter((i) => i.featured);
    if (featured.length > 0) return featured.slice(0, 6);
    return filterAndSortCatalog(catalog, {
      query: '',
      kind: 'all',
      category: 'All',
      tag: 'All',
      minRating: 0,
      updatedWithinDays: 0,
      installStatus: 'all',
      compatibility: 'all',
      tone: 'all',
      sortBy: 'popular',
    }).slice(0, 5);
  }, [catalog]);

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

  const trendingItems = useMemo(
    () =>
      filterAndSortCatalog(catalog, {
        query: '',
        kind: 'all',
        category: 'All',
        tag: 'All',
        minRating: 0,
        updatedWithinDays: 0,
        installStatus: 'all',
        compatibility: 'all',
        tone: 'all',
        sortBy: 'trending',
      }).slice(0, 4),
    [catalog]
  );

  const popularItems = useMemo(
    () =>
      filterAndSortCatalog(catalog, {
        query: '',
        kind: 'all',
        category: 'All',
        tag: 'All',
        minRating: 0,
        updatedWithinDays: 0,
        installStatus: 'all',
        compatibility: 'all',
        tone: 'all',
        sortBy: 'popular',
      }).slice(0, 4),
    [catalog]
  );

  const newAndUpdated = useMemo(
    () =>
      filterAndSortCatalog(catalog, {
        query: '',
        kind: 'all',
        category: 'All',
        tag: 'All',
        minRating: 0,
        updatedWithinDays: 0,
        installStatus: 'all',
        compatibility: 'all',
        tone: 'all',
        sortBy: 'updated',
      }).slice(0, 4),
    [catalog]
  );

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
    <div className="space-y-10 pb-10">
      {/* Hero Featured Smooth Auto-Scrolling Carousel */}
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
          className="relative border overflow-hidden"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          {/* Sliding Horizontal Track */}
          <div
            className="flex will-change-transform"
            style={{
              transform: `translate3d(-${heroSlide * 100}%, 0, 0)`,
              transition:
                heroTransitioning && !prefersReducedMotion
                  ? 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
            }}
            onTransitionEnd={handleHeroTrackTransitionEnd}
          >
            {heroSlides.map((slide, sIdx) => {
              const isClone = hasMultipleHero && sIdx === heroItems.length;
              const isCurrent = sIdx === heroSlide;
              const isWidgetSlide = slide.targetKind === 'widget' || slide.targetKind === 'custom-widget';
              return (
                <div
                  key={`${slide.uid}-${sIdx}`}
                  className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12"
                  aria-hidden={isClone || !isCurrent}
                >
                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                          style={{ color: 'var(--yuzu-accent)' }}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Featured {formatKindLabel(slide.targetKind)}</span>
                        </span>
                        <span className="text-xs tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {(isClone ? 0 : sIdx) + 1} / {heroItems.length}
                        </span>
                      </div>

                      <h2
                        className="text-2xl sm:text-3xl font-bold tracking-tight"
                        style={{ color: 'var(--yuzu-text)' }}
                      >
                        {slide.title}
                      </h2>
                      <p
                        className="text-sm leading-relaxed max-w-2xl"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        {slide.description}
                      </p>

                      <div
                        className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-1 tabular-nums"
                        style={{ color: 'var(--yuzu-text-muted)' }}
                      >
                        <AuthorInline
                          author={slide.author}
                          authorUid={slide.authorUid}
                          authorHandle={slide.authorHandle}
                          authorPhotoUrl={slide.authorPhotoUrl}
                          onOpenCreatorProfile={onOpenCreatorProfile}
                        />
                        <span>{formatTrustLabel(slide)}</span>
                        <span>v{slide.version}</span>
                        <StarRatingInline
                          averageRating={slide.averageRating}
                          reviewCount={slide.reviewCount}
                        />
                        {slide.installCount > 0 && <span>{slide.installCount} installs</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        tabIndex={isCurrent ? 0 : -1}
                        onClick={() => onPrimaryAction(slide)}
                        disabled={busyIds.has(slide.uid) || slide.isActiveTheme}
                        className="px-4 py-2 text-xs font-semibold border cursor-pointer disabled:opacity-60"
                        style={{
                          backgroundColor: 'var(--yuzu-accent)',
                          borderColor: 'var(--yuzu-accent)',
                          color: '#111827',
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
                        className="px-4 py-2 text-xs font-medium border cursor-pointer inline-flex items-center gap-1.5"
                        style={{
                          backgroundColor: 'var(--yuzu-surface-alt)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <span>Inspect Details</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Editorial Preview Pane */}
                  <div
                    className="lg:col-span-5 p-6 border-t lg:border-t-0 lg:border-l flex items-center justify-center"
                    style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    {slide.themeDef ? (
                      <div className="w-full max-w-sm space-y-2.5">
                        <MiniIdePreview colors={slide.themeDef.colors} height="h-40" />
                        <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <span>{slide.themeDef.tone} mode · 25 tokens</span>
                          <button
                            type="button"
                            tabIndex={isCurrent ? 0 : -1}
                            onClick={() => onPreviewTheme(slide.themeDef!)}
                            className="underline cursor-pointer"
                            style={{ color: 'var(--yuzu-accent)' }}
                          >
                            Live preview in IDE
                          </button>
                        </div>
                      </div>
                    ) : isWidgetSlide ? (
                      <div className="w-full max-w-sm">
                        <MarketplaceWidgetIdePreview item={slide} height={164} />
                      </div>
                    ) : (
                      <div
                        className="w-full max-w-sm border p-5 space-y-3"
                        style={{
                          backgroundColor: 'var(--yuzu-surface)',
                          borderColor: 'var(--yuzu-hairline)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="w-11 h-11 border flex items-center justify-center overflow-hidden"
                            style={{
                              backgroundColor: 'var(--yuzu-accent-soft)',
                              borderColor: 'var(--yuzu-hairline)',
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
                            <div className="text-sm font-semibold truncate" style={{ color: 'var(--yuzu-text)' }}>
                              {slide.title}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                              {slide.category} · SDK v{slide.sdkVersion}
                            </div>
                          </div>
                        </div>
                        <ul className="space-y-1.5 text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {slide.capabilities.slice(0, 3).map((cap, idx) => (
                            <li key={idx} className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 shrink-0" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
                              <span className="truncate">{cap}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Carousel Controls Bar */}
          {hasMultipleHero && (
            <div
              className="px-6 sm:px-8 py-2.5 border-t flex items-center justify-between gap-4"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Featured slides">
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
                      className="h-1.5 transition-all duration-300 cursor-pointer overflow-hidden relative"
                      style={{
                        width: active ? 32 : 12,
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        border: '1px solid var(--yuzu-hairline)',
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

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setHeroPaused((p) => !p)}
                  className="p-1 border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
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
                  className="p-1 border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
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
                  className="p-1 border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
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

          {/* Subtle global keyframes for smooth slide progress bar */}
          <style>{`@keyframes yuzuHeroProgress { from { transform: scaleX(0); } to { transform: scaleX(1); } }`}</style>
        </section>
      ) : null}

      {/* Shelf: Personalized Recommendations */}
      {recommendations.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
                Recommended for You
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                Tailored to your workspace theme, favorites, installed tools, and recent views.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('search', { sortBy: 'recommended', query: '' })}
              className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
              style={{ color: 'var(--yuzu-accent)' }}
            >
              <span>Explore all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {recommendations.slice(0, 4).map(({ item, reason }) => (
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
        <section className="space-y-3.5">
          <div>
            <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
              Curated Collections
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
              Purpose-built bundles of widgets, plugins, and themes for specific coding workflows.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {collections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col)}
                className="text-left border p-4 flex flex-col justify-between gap-4 hover:border-[var(--yuzu-accent)] transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  borderRadius: 'var(--yuzu-card-radius)',
                }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--yuzu-accent)' }}
                    >
                      {col.tagline}
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {col.items.length} items
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                    {col.title}
                  </h3>
                  <p className="text-xs line-clamp-2" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {col.description}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    {col.items.slice(0, 4).map((it) => (
                      <span
                        key={it.uid}
                        className="w-6 h-6 border flex items-center justify-center shrink-0 overflow-hidden"
                        style={{
                          backgroundColor: 'var(--yuzu-surface-alt)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                        title={it.title}
                      >
                        <ExtensionIcon name={it.icon} iconUrl={it.iconUrl} alt={it.title} className="w-3 h-3" />
                      </span>
                    ))}
                  </div>
                  <span className="text-xs font-medium inline-flex items-center gap-1" style={{ color: 'var(--yuzu-text)' }}>
                    Open <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Shelf: Trending */}
      <section className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} />
            <div>
              <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
                Trending Now
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('search', { sortBy: 'trending', query: '' })}
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
              onToggleCompare={onToggleCompare}
              onPreviewTheme={onPreviewTheme}
              onOpenCreatorProfile={onOpenCreatorProfile}
            />
          ))}
        </div>
      </section>

      {/* Shelf: Popular */}
      <section className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
              Popular Across YuzuCode
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('search', { sortBy: 'popular', query: '' })}
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
              onToggleCompare={onToggleCompare}
              onPreviewTheme={onPreviewTheme}
              onOpenCreatorProfile={onOpenCreatorProfile}
            />
          ))}
        </div>
      </section>

      {/* Shelf: Recently Updated */}
      <section className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
              New &amp; Recently Updated
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('search', { sortBy: 'updated', query: '' })}
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
              onToggleCompare={onToggleCompare}
              onPreviewTheme={onPreviewTheme}
              onOpenCreatorProfile={onOpenCreatorProfile}
            />
          ))}
        </div>
      </section>

      {/* Browse by Category */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4" style={{ color: 'var(--yuzu-text-muted)' }} />
          <h2 className="text-base font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
            Browse Categories
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => onNavigateTab(cat.targetTab, { category: cat.name })}
              className="border px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:border-[var(--yuzu-accent)] transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <span className="text-xs font-medium truncate" style={{ color: 'var(--yuzu-text)' }}>
                {cat.name}
              </span>
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                {cat.count}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
