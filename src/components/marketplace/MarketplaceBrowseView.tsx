import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Blocks,
  FileArchive,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  Wrench,
} from 'lucide-react';
import type { ThemeDefinition } from '../../types';
import {
  CanonicalMarketplaceTab,
  CuratedCollectionView,
  DEFAULT_MARKETPLACE_FILTERS,
  filterAndSortCatalog,
  getSearchSuggestions,
  MarketplaceFilterState,
  MarketplaceItem,
  MarketplaceSortMode,
} from './marketplaceModel';
import { UnifiedItemCard } from './marketplaceShared';

interface MarketplaceBrowseViewProps {
  mode: Exclude<CanonicalMarketplaceTab, 'discover' | 'library'>;
  activeCollection?: CuratedCollectionView | null;
  catalog: MarketplaceItem[];
  filters: MarketplaceFilterState;
  searchHistory: string[];
  busyIds: Set<string>;
  compareIds: string[];
  onChangeFilters: (patch: Partial<MarketplaceFilterState>) => void;
  onResetFilters: () => void;
  onApplySearchSuggestion: (term: string) => void;
  onSelectItem: (item: MarketplaceItem) => void;
  onPrimaryAction: (item: MarketplaceItem) => void;
  onToggleFavorite: (item: MarketplaceItem) => void;
  onToggleLikeStoreItem?: (item: MarketplaceItem) => void;
  onToggleCompare: (item: MarketplaceItem) => void;
  onPreviewTheme: (theme: ThemeDefinition) => void;
  onOpenCreatorProfile: (uidOrHandle: string, fallbackName?: string) => void;
  onCloseCollection?: () => void;
  onOpenDeveloperHub: (section?: 'overview' | 'widget-studio' | 'plugin-studio' | 'theme-studio') => void;
  onOpenZipImport: () => void;
  onOpenThemeImport: () => void;
  onOpenCustomWidgetCreator: () => void;
}

const MODE_COPY: Record<
  Exclude<CanonicalMarketplaceTab, 'discover' | 'library'>,
  { title: string; subtitle: string; kindFilter: MarketplaceFilterState['kind'] }
> = {
  widgets: {
    title: 'Widgets',
    subtitle: 'Official built-in workspace panels and sandboxed community widget extensions.',
    kindFilter: 'widget',
  },
  plugins: {
    title: 'Plugins',
    subtitle: 'Workflow automation commands, code helpers, and C++ runner integrations.',
    kindFilter: 'plugin',
  },
  themes: {
    title: 'Themes',
    subtitle: 'Official, community, and custom color palettes with live IDE preview.',
    kindFilter: 'theme',
  },
  'custom-widgets': {
    title: 'Custom Widgets',
    subtitle: 'User-built workspace templates, Widget Studio creations, and custom widget packages.',
    kindFilter: 'custom-widget',
  },
  search: {
    title: 'Search Marketplace',
    subtitle: 'Search across every Widget, Plugin, Theme, and Custom Widget.',
    kindFilter: 'all',
  },
};

export function MarketplaceBrowseView({
  mode,
  activeCollection,
  catalog,
  filters,
  searchHistory,
  busyIds,
  compareIds,
  onChangeFilters,
  onResetFilters,
  onApplySearchSuggestion,
  onSelectItem,
  onPrimaryAction,
  onToggleFavorite,
  onToggleLikeStoreItem,
  onToggleCompare,
  onPreviewTheme,
  onOpenCreatorProfile,
  onCloseCollection,
  onOpenDeveloperHub,
  onOpenZipImport,
  onOpenThemeImport,
  onOpenCustomWidgetCreator,
}: MarketplaceBrowseViewProps) {
  const effectiveKind = activeCollection
    ? filters.kind
    : mode === 'search'
    ? filters.kind
    : MODE_COPY[mode].kindFilter;

  const basePool = useMemo(() => {
    if (activeCollection) return activeCollection.items;
    return catalog;
  }, [activeCollection, catalog]);

  const effectiveFilters = useMemo<MarketplaceFilterState>(
    () => ({
      ...filters,
      kind: effectiveKind,
    }),
    [filters, effectiveKind]
  );

  const results = useMemo(
    () => filterAndSortCatalog(basePool, effectiveFilters),
    [basePool, effectiveFilters]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const item of basePool) {
      if (effectiveKind !== 'all' && item.targetKind !== effectiveKind) continue;
      set.add(item.category);
    }
    if (mode === 'themes' || effectiveKind === 'theme') {
      set.add('Official');
      set.add('Community');
    }
    set.add('Favorites');
    return Array.from(set);
  }, [basePool, effectiveKind, mode]);

  const availableTags = useMemo(() => {
    const freq = new Map<string, number>();
    for (const item of basePool) {
      if (effectiveKind !== 'all' && item.targetKind !== effectiveKind) continue;
      for (const t of item.tags) {
        freq.set(t, (freq.get(t) || 0) + 1);
      }
    }
    return ['All', ...Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([t]) => t)];
  }, [basePool, effectiveKind]);

  const suggestions = useMemo(
    () => getSearchSuggestions(filters.query, catalog, searchHistory),
    [filters.query, catalog, searchHistory]
  );

  const hasActiveFacets =
    filters.category !== 'All' ||
    filters.tag !== 'All' ||
    filters.minRating !== 0 ||
    filters.updatedWithinDays !== 0 ||
    filters.installStatus !== 'all' ||
    filters.compatibility !== 'all' ||
    filters.tone !== 'all' ||
    (mode === 'search' && filters.kind !== 'all');

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  const compareFull = compareIds.length >= 4;

  const headingTitle = activeCollection ? activeCollection.title : MODE_COPY[mode].title;
  const headingSubtitle = activeCollection ? activeCollection.description : MODE_COPY[mode].subtitle;

  return (
    <div className="space-y-5 pb-10">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
        <div className="space-y-1">
          {activeCollection && onCloseCollection && (
            <button
              type="button"
              onClick={onCloseCollection}
              className="text-xs inline-flex items-center gap-1 hover:underline mb-1 cursor-pointer"
              style={{ color: 'var(--yuzu-accent-text)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Discover</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
              {headingTitle}
            </h1>
            <span className="text-xs tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
              {results.length} {results.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          <p className="text-xs max-w-2xl" style={{ color: 'var(--yuzu-text-muted)' }}>
            {headingSubtitle}
          </p>
        </div>

        {/* Mode-specific real utility actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode === 'themes' && (
            <>
              <button
                type="button"
                onClick={onOpenThemeImport}
                className="px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Theme JSON</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDeveloperHub('theme-studio')}
                className="px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-accent)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Theme Studio</span>
              </button>
            </>
          )}
          {mode === 'custom-widgets' && (
            <>
              <button
                type="button"
                onClick={onOpenZipImport}
                className="px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <FileArchive className="w-3.5 h-3.5" />
                <span>Import Package (.zip)</span>
              </button>
              <button
                type="button"
                onClick={onOpenCustomWidgetCreator}
                className="px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Blocks className="w-3.5 h-3.5" />
                <span>New Quick Widget</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDeveloperHub('widget-studio')}
                className="px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-accent)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Open Widget Studio</span>
              </button>
            </>
          )}
          {(mode === 'widgets' || mode === 'plugins') && (
            <button
              type="button"
              onClick={() => onOpenDeveloperHub(mode === 'plugins' ? 'plugin-studio' : 'widget-studio')}
              className="px-3 py-1.5 text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Build in Developer Hub</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Tab Strip (clean flat tabs, zero rounded pills) */}
      <div
        className="flex items-center gap-1 overflow-x-auto border-b pb-0"
        style={{ borderColor: 'var(--yuzu-hairline)' }}
        role="tablist"
        aria-label="Category filter tabs"
      >
        {availableCategories.map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeFilters({ category: cat })}
              className="px-3 py-2 text-xs whitespace-nowrap border-b-2 transition-colors cursor-pointer"
              style={{
                borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                color: active ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Multi-Facet Filter & Sort Strip */}
      <div
        className="border p-3 flex flex-wrap items-center justify-between gap-2.5"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          borderRadius: 'var(--yuzu-control-radius)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium mr-1" style={{ color: 'var(--yuzu-text-muted)' }}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </span>

          {(mode === 'search' || Boolean(activeCollection)) && (
            <select
              aria-label="Filter by kind"
              value={filters.kind}
              onChange={(e) => onChangeFilters({ kind: e.target.value as MarketplaceFilterState['kind'] })}
              className="px-2.5 py-1.5 text-xs border"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <option value="all">All Types</option>
              <option value="widget">Widgets</option>
              <option value="plugin">Plugins</option>
              <option value="theme">Themes</option>
              <option value="custom-widget">Custom Widgets</option>
            </select>
          )}

          <select
            aria-label="Filter by tag"
            value={filters.tag}
            onChange={(e) => onChangeFilters({ tag: e.target.value })}
            className="px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            {availableTags.map((t) => (
              <option key={t} value={t}>
                {t === 'All' ? 'All Tags' : `#${t}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by installation status"
            value={filters.installStatus}
            onChange={(e) =>
              onChangeFilters({ installStatus: e.target.value as MarketplaceFilterState['installStatus'] })
            }
            className="px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <option value="all">Any Status</option>
            <option value="installed">Installed</option>
            <option value="not-installed">Not Installed</option>
            <option value="updatable">Update Available</option>
          </select>

          <select
            aria-label="Filter by minimum rating"
            value={filters.minRating}
            onChange={(e) => onChangeFilters({ minRating: Number(e.target.value) as 0 | 3 | 4 })}
            className="px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <option value={0}>Any Rating</option>
            <option value={3}>3.0+ Stars</option>
            <option value={4}>4.0+ Stars</option>
          </select>

          <select
            aria-label="Filter by update recency"
            value={filters.updatedWithinDays}
            onChange={(e) =>
              onChangeFilters({ updatedWithinDays: Number(e.target.value) as 0 | 7 | 30 | 90 })
            }
            className="px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <option value={0}>Updated Anytime</option>
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>

          <select
            aria-label="Filter by compatibility"
            value={filters.compatibility}
            onChange={(e) =>
              onChangeFilters({ compatibility: e.target.value as MarketplaceFilterState['compatibility'] })
            }
            className="px-2.5 py-1.5 text-xs border"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <option value="all">All Versions</option>
            <option value="compatible">Compatible Only</option>
          </select>

          {(hasActiveFacets || filters.query.trim() !== '') && (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-2.5 py-1.5 text-xs border inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ArrowUpDown className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-text-subtle)' }} />
          <select
            aria-label="Sort marketplace items"
            value={filters.sortBy}
            onChange={(e) => onChangeFilters({ sortBy: e.target.value as MarketplaceSortMode })}
            className="px-2.5 py-1.5 text-xs border font-medium"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <option value="recommended">Recommended</option>
            <option value="popular">Popular</option>
            <option value="trending">Trending</option>
            <option value="rating">Top Rated</option>
            <option value="downloads">Most Installed / Used</option>
            <option value="updated">Recently Updated</option>
            <option value="newest">Newest</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Typo Suggestions / Popular Queries */}
      {mode === 'search' && suggestions.didYouMean.length > 0 && (
        <div
          className="border px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs"
          style={{
            backgroundColor: 'var(--yuzu-surface-alt)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          <span style={{ color: 'var(--yuzu-text-muted)' }}>Did you mean:</span>
          {suggestions.didYouMean.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onApplySearchSuggestion(term)}
              className="underline font-medium cursor-pointer"
              style={{ color: 'var(--yuzu-accent-text)' }}
            >
              {term}
            </button>
          ))}
        </div>
      )}

      {/* Results Grid or Empty State */}
      {results.length === 0 ? (
        <div
          className="border p-8 text-center space-y-3"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          <p className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
            No matching Marketplace items found
          </p>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
            Try adjusting your search query or clearing active category/rating filters.
          </p>
          {suggestions.popularTags.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
              <span style={{ color: 'var(--yuzu-text-subtle)' }}>Try tags:</span>
              {suggestions.popularTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...DEFAULT_MARKETPLACE_FILTERS,
                      kind: effectiveKind,
                      tag: t,
                    })
                  }
                  className="px-2 py-1 border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--yuzu-surface-alt)',
                    borderColor: 'var(--yuzu-hairline)',
                    color: 'var(--yuzu-text)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={onResetFilters}
              className="px-3.5 py-1.5 text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--yuzu-accent)',
                borderColor: 'var(--yuzu-accent)',
                color: 'var(--yuzu-accent-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              Clear All Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {results.map((item) => (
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
      )}
    </div>
  );
}
