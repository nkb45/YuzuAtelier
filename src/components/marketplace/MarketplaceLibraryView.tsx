import React, { useMemo, useState } from 'react';
import {
  Blocks,
  CheckCircle2,
  FileArchive,
  Heart,
  History,
  PackageCheck,
  Power,
  RefreshCw,
  Rocket,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import type { ExtensionDevProject, InstalledExtensionRecord } from '../../extensions/types';
import type { ThemeDefinition } from '../../types';
import { ExtensionIcon } from '../IconResolver';
import {
  LibrarySubTab,
  MarketplaceItem,
  MarketplaceItemKind,
} from './marketplaceModel';
import { formatKindLabel, UnifiedItemCard } from './marketplaceShared';

interface MarketplaceLibraryViewProps {
  subTab: LibrarySubTab;
  catalog: MarketplaceItem[];
  devProjects: ExtensionDevProject[];
  recentlyViewedIds: string[];
  busyIds: Set<string>;
  compareIds: string[];
  onChangeSubTab: (sub: LibrarySubTab) => void;
  onSelectItem: (item: MarketplaceItem) => void;
  onPrimaryAction: (item: MarketplaceItem) => void;
  onToggleFavorite: (item: MarketplaceItem) => void;
  onToggleLikeStoreItem?: (item: MarketplaceItem) => void;
  onToggleCompare: (item: MarketplaceItem) => void;
  onToggleEnableExtension: (ext: InstalledExtensionRecord, nextEnabled: boolean) => void;
  onUninstallItem: (item: MarketplaceItem) => void;
  onUpdateAll: (updatableItems: MarketplaceItem[]) => void;
  onInstallDevProject: (proj: ExtensionDevProject) => void;
  onPublishInstalledExtension?: (item: MarketplaceItem) => void;
  onRegisterCustomWidgetAsExtension: (item: MarketplaceItem) => void;
  onClearRecentlyViewed: () => void;
  onPreviewTheme: (theme: ThemeDefinition) => void;
  onOpenCreatorProfile: (uidOrHandle: string, fallbackName?: string) => void;
  onOpenZipImport: () => void;
  onOpenCustomWidgetCreator: () => void;
  onOpenDeveloperHub: (section?: 'overview' | 'widget-studio' | 'plugin-studio' | 'theme-studio') => void;
}

export function MarketplaceLibraryView({
  subTab,
  catalog,
  devProjects,
  recentlyViewedIds,
  busyIds,
  compareIds,
  onChangeSubTab,
  onSelectItem,
  onPrimaryAction,
  onToggleFavorite,
  onToggleLikeStoreItem,
  onToggleCompare,
  onToggleEnableExtension,
  onUninstallItem,
  onUpdateAll,
  onInstallDevProject,
  onPublishInstalledExtension,
  onRegisterCustomWidgetAsExtension,
  onClearRecentlyViewed,
  onPreviewTheme,
  onOpenCreatorProfile,
  onOpenZipImport,
  onOpenCustomWidgetCreator,
  onOpenDeveloperHub,
}: MarketplaceLibraryViewProps) {
  const [kindFilter, setKindFilter] = useState<'all' | MarketplaceItemKind>('all');

  const installedItems = useMemo(() => {
    return catalog.filter((item) => {
      if (kindFilter !== 'all' && item.targetKind !== kindFilter) return false;
      if (item.targetKind === 'widget' && item.isOfficial) return false; // focus installed packages/themes/custom widgets
      return item.isInstalled;
    });
  }, [catalog, kindFilter]);

  const favoriteItems = useMemo(() => catalog.filter((i) => i.isFavorited), [catalog]);
  const updatableItems = useMemo(() => catalog.filter((i) => i.hasUpdate), [catalog]);

  const recentItems = useMemo(() => {
    const map = new Map<string, MarketplaceItem>();
    for (const item of catalog) {
      map.set(item.uid, item);
      map.set(item.targetId, item);
    }
    return recentlyViewedIds
      .map((id) => map.get(id))
      .filter((x): x is MarketplaceItem => Boolean(x));
  }, [catalog, recentlyViewedIds]);

  const studioWidgetDrafts = useMemo(
    () =>
      devProjects.filter(
        (p) =>
          p.kind === 'widget' &&
          !catalog.some((c) => c.targetId === p.manifest.id && c.isInstalled)
      ),
    [devProjects, catalog]
  );

  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  const compareFull = compareIds.length >= 4;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b"
        style={{ borderColor: 'var(--yuzu-hairline)' }}
      >
        <div>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--yuzu-text)' }}>
            My Library
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
            Manage installed widgets, plugins, themes, custom widgets, updates, and saved favorites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            <span>Import .zip</span>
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
            <span>New Custom Widget</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenDeveloperHub('overview')}
            className="px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-accent)',
              borderColor: 'var(--yuzu-accent)',
              color: 'var(--yuzu-accent-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Developer Hub</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 border-b overflow-x-auto" style={{ borderColor: 'var(--yuzu-hairline)' }}>
        {([
          { id: 'installed' as const, label: `Installed (${installedItems.length})`, Icon: PackageCheck },
          { id: 'favorites' as const, label: `Favorites (${favoriteItems.length})`, Icon: Heart },
          { id: 'updates' as const, label: `Updates (${updatableItems.length})`, Icon: RefreshCw },
          { id: 'recent' as const, label: `Recently Viewed (${recentItems.length})`, Icon: History },
        ] as const).map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeSubTab(id)}
              className="px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 inline-flex items-center gap-1.5 cursor-pointer tabular-nums"
              style={{
                borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                color: active ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Installed Tab */}
      {subTab === 'installed' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'all' as const, label: 'All Installed' },
                { id: 'widget' as const, label: 'Widgets' },
                { id: 'plugin' as const, label: 'Plugins' },
                { id: 'theme' as const, label: 'Themes' },
                { id: 'custom-widget' as const, label: 'Custom Widgets' },
              ] as const).map((f) => {
                const active = kindFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setKindFilter(f.id)}
                    className="px-3 py-1 text-xs border cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                      borderColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      color: active ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text-muted)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {installedItems.length === 0 ? (
            <div
              className="border p-8 text-center text-xs"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-card-radius)',
              }}
            >
              No matching installed packages in this category yet.
            </div>
          ) : (
            <div className="space-y-2">
              {installedItems.map((item) => (
                <div
                  key={item.uid}
                  className="border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: item.isActiveTheme ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div
                      className="w-9 h-9 border flex items-center justify-center shrink-0 overflow-hidden"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <ExtensionIcon name={item.icon} iconUrl={item.iconUrl} alt={item.title} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate hover:underline" style={{ color: 'var(--yuzu-text)' }}>
                        {item.title}
                      </div>
                      <div className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        {formatKindLabel(item.targetKind)} · v{item.installedVersion || item.version} · {item.author}
                        {item.isActiveTheme ? ' · Active Theme' : ''}
                      </div>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.hasUpdate && (
                      <button
                        type="button"
                        onClick={() => onPrimaryAction(item)}
                        disabled={busyIds.has(item.uid)}
                        className="px-2.5 py-1 text-xs font-semibold border cursor-pointer"
                        style={{
                          backgroundColor: 'var(--yuzu-accent)',
                          borderColor: 'var(--yuzu-accent)',
                          color: 'var(--yuzu-accent-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        Update to v{item.latestVersion}
                      </button>
                    )}
                    {item.customWidgetDef && !item.installedExtension && (
                      <button
                        type="button"
                        onClick={() => onRegisterCustomWidgetAsExtension(item)}
                        className="px-2.5 py-1 text-xs border cursor-pointer"
                        style={{
                          backgroundColor: 'var(--yuzu-surface-alt)',
                          borderColor: 'var(--yuzu-hairline)',
                          color: 'var(--yuzu-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        Register as Extension
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPrimaryAction(item)}
                      disabled={item.isActiveTheme || busyIds.has(item.uid)}
                      className="px-2.5 py-1 text-xs border cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                        color: 'var(--yuzu-text)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      {item.targetKind === 'theme'
                        ? item.isActiveTheme
                          ? 'Active'
                          : 'Apply'
                        : item.targetKind === 'plugin'
                        ? 'Run'
                        : 'Add to IDE'}
                    </button>
                    {item.installedExtension && (
                      <>
                        {onPublishInstalledExtension &&
                          !item.publishedExtension &&
                          (item.installedExtension.source === 'zip-import' ||
                            item.installedExtension.source === 'local-dev') && (
                            <button
                              type="button"
                              disabled={busyIds.has(item.uid)}
                              onClick={() => onPublishInstalledExtension(item)}
                              className="px-2.5 py-1 text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              style={{
                                backgroundColor: 'var(--yuzu-accent-soft)',
                                borderColor: 'var(--yuzu-accent)',
                                color: 'var(--yuzu-accent-text)',
                                borderRadius: 'var(--yuzu-control-radius)',
                              }}
                            >
                              <Rocket className="w-3 h-3" aria-hidden="true" />
                              <span>Publish</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() =>
                            onToggleEnableExtension(
                              item.installedExtension!,
                              !item.installedExtension!.enabled
                            )
                          }
                          className="px-2.5 py-1 text-xs border inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--yuzu-surface-alt)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: item.installedExtension.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-text-muted)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          <Power className="w-3 h-3" />
                          <span>{item.installedExtension.enabled ? 'Enabled' : 'Disabled'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUninstallItem(item)}
                          className="p-1.5 border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--yuzu-surface-alt)',
                            borderColor: 'var(--yuzu-hairline)',
                            color: 'var(--yuzu-red)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                          title="Uninstall"
                          aria-label={`Uninstall ${item.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Uninstalled Studio Custom Widget Drafts Ready to Install */}
          {studioWidgetDrafts.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                Widget Studio Drafts Ready to Install Locally
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {studioWidgetDrafts.map((draft) => (
                  <div
                    key={draft.id}
                    className="border px-3.5 py-2.5 flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--yuzu-surface)',
                      borderColor: 'var(--yuzu-hairline)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--yuzu-text)' }}>
                        {draft.manifest.displayName}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                        v{draft.manifest.version} · {draft.manifest.category}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInstallDevProject(draft)}
                      className="px-2.5 py-1 text-xs font-semibold border cursor-pointer shrink-0 inline-flex items-center gap-1"
                      style={{
                        backgroundColor: 'var(--yuzu-accent-soft)',
                        borderColor: 'var(--yuzu-accent)',
                        color: 'var(--yuzu-accent-text)',
                        borderRadius: 'var(--yuzu-control-radius)',
                      }}
                    >
                      <Upload className="w-3 h-3" />
                      <span>Install Locally</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Favorites Tab */}
      {subTab === 'favorites' && (
        favoriteItems.length === 0 ? (
          <div
            className="border p-8 text-center text-xs"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text-muted)',
              borderRadius: 'var(--yuzu-card-radius)',
            }}
          >
            Heart any Widget, Plugin, Theme, or Custom Widget to bookmark it here across sessions.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {favoriteItems.map((item) => (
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
        )
      )}

      {/* Updates Tab */}
      {subTab === 'updates' && (
        <div className="space-y-4">
          {updatableItems.length > 0 && (
            <div className="flex items-center justify-between">
              <p className="text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                {updatableItems.length} package {updatableItems.length === 1 ? 'update' : 'updates'} available.
              </p>
              <button
                type="button"
                onClick={() => onUpdateAll(updatableItems)}
                className="px-3.5 py-1.5 text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-accent)',
                  borderColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                Update All
              </button>
            </div>
          )}

          {updatableItems.length === 0 ? (
            <div
              className="border p-8 text-center space-y-1.5"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                borderRadius: 'var(--yuzu-card-radius)',
              }}
            >
              <CheckCircle2 className="w-6 h-6 mx-auto" style={{ color: 'var(--yuzu-green)' }} />
              <div className="text-sm font-semibold" style={{ color: 'var(--yuzu-text)' }}>
                Everything is up to date
              </div>
              <p className="text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                All installed extensions match the latest published versions.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {updatableItems.map((item) => (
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
      )}

      {/* Recently Viewed Tab */}
      {subTab === 'recent' && (
        <div className="space-y-4">
          {recentItems.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClearRecentlyViewed}
                className="px-3 py-1 text-xs border cursor-pointer"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                Clear History
              </button>
            </div>
          )}
          {recentItems.length === 0 ? (
            <div
              className="border p-8 text-center text-xs"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-card-radius)',
              }}
            >
              Items you inspect in detail will appear here for quick access.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {recentItems.map((item) => (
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
      )}
    </div>
  );
}
