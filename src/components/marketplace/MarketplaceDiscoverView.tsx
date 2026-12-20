import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Palette,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { ThemeDefinition } from '../../types';
import { ExtensionIcon } from '../IconResolver';
import { WidgetPanelReplica } from '../WidgetPanelPreview';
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

  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    if (heroIndex >= heroItems.length && heroItems.length > 0) {
      setHeroIndex(0);
    }
  }, [heroIndex, heroItems.length]);

  const activeHero = heroItems[heroIndex] || heroItems[0] || null;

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
      {/* Hero Featured Banner */}
      {activeHero ? (
        <section
          aria-label="Featured Marketplace Showcase"
          className="border overflow-hidden"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                    style={{ color: 'var(--yuzu-accent-text)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Featured {formatKindLabel(activeHero.targetKind)}</span>
                  </span>
                  <div className="flex items-center gap-1.5 text-xs tabular-nums">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroIndex((idx) => (idx - 1 + heroItems.length) % heroItems.length)
                      }
                      disabled={heroItems.length <= 1}
                      className="p-1 border cursor-pointer disabled:opacity-40"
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
                    <span style={{ color: 'var(--yuzu-text-muted)' }}>
                      {heroIndex + 1} / {heroItems.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHeroIndex((idx) => (idx + 1) % heroItems.length)}
                      disabled={heroItems.length <= 1}
                      className="p-1 border cursor-pointer disabled:opacity-40"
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

                <h2
                  className="text-2xl sm:text-3xl font-bold tracking-tight"
                  style={{ color: 'var(--yuzu-text)' }}
                >
                  {activeHero.title}
                </h2>
                <p
                  className="text-sm leading-relaxed max-w-2xl"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  {activeHero.description}
                </p>

                <div
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-1 tabular-nums"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  <AuthorInline
                    author={activeHero.author}
                    authorUid={activeHero.authorUid}
                    authorHandle={activeHero.authorHandle}
                    authorPhotoUrl={activeHero.authorPhotoUrl}
                    onOpenCreatorProfile={onOpenCreatorProfile}
                  />
                  <span>{formatTrustLabel(activeHero)}</span>
                  <span>v{activeHero.version}</span>
                  <StarRatingInline
                    averageRating={activeHero.averageRating}
                    reviewCount={activeHero.reviewCount}
                  />
                  {activeHero.installCount > 0 && <span>{activeHero.installCount} installs</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onPrimaryAction(activeHero)}
                  disabled={busyIds.has(activeHero.uid) || activeHero.isActiveTheme}
                  className="px-4 py-2 text-xs font-semibold border cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--yuzu-accent)',
                    borderColor: 'var(--yuzu-accent)',
                    color: '#111827',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  {activeHero.targetKind === 'theme'
                    ? activeHero.isActiveTheme
                      ? 'Active Theme'
                      : 'Apply Theme'
                    : activeHero.isInstalled
                    ? activeHero.targetKind === 'plugin'
                      ? 'Run Plugin'
                      : 'Add to Workspace'
                    : 'Install Now'}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectItem(activeHero)}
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
              {activeHero.themeDef ? (
                <div className="w-full max-w-sm space-y-2.5">
                  <MiniIdePreview colors={activeHero.themeDef.colors} height="h-36" />
                  <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    <span>{activeHero.themeDef.tone} mode · 25 tokens</span>
                    <button
                      type="button"
                      onClick={() => onPreviewTheme(activeHero.themeDef!)}
                      className="underline cursor-pointer"
                      style={{ color: 'var(--yuzu-accent-text)' }}
                    >
                      Live preview in IDE
                    </button>
                  </div>
                </div>
              ) : activeHero.builtinWidget ? (
                <div className="w-full max-w-sm pointer-events-none">
                  <WidgetPanelReplica item={activeHero.builtinWidget} height={152} />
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
                        color: 'var(--yuzu-accent-text)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      {activeHero.targetKind === 'theme' ? (
                        <Palette className="w-5 h-5" />
                      ) : (
                        <ExtensionIcon name={activeHero.icon} iconUrl={activeHero.iconUrl} alt={activeHero.title} className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate" style={{ color: 'var(--yuzu-text)' }}>
                        {activeHero.title}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        {activeHero.category} · SDK v{activeHero.sdkVersion}
                      </div>
                    </div>
                  </div>
                  <ul className="space-y-1.5 text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {activeHero.capabilities.slice(0, 3).map((cap, idx) => (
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
              style={{ color: 'var(--yuzu-accent-text)' }}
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
                      style={{ color: 'var(--yuzu-accent-text)' }}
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
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--yuzu-accent-text)' }} />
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
            style={{ color: 'var(--yuzu-accent-text)' }}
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
            style={{ color: 'var(--yuzu-accent-text)' }}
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
            style={{ color: 'var(--yuzu-accent-text)' }}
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
