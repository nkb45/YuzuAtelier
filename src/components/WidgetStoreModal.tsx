import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Boxes,
  Check,
  Eye,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { WIDGET_CATALOG, WIDGET_CATEGORIES, WidgetCatalogItem } from '../data/catalog';
import type { InstalledExtensionRecord } from '../extensions/types';
import { CustomWidgetDefinition, WidgetCategory, WidgetTypeId } from '../types';
import { searchWidgetsByName } from '../utils/cppUtils';
import { createId } from '../utils/storage';
import { IconResolver, SELECTABLE_ICONS } from './IconResolver';
import { CustomWidgetPanelReplica, WidgetPanelReplica } from './WidgetPanelPreview';

interface WidgetStoreModalProps {
  open: boolean;
  returnLabel?: string;
  favoriteIds: WidgetTypeId[];
  addOrder: WidgetTypeId[];
  usageCounts: Record<string, number>;
  customWidgets: CustomWidgetDefinition[];
  installedExtensionWidgets?: InstalledExtensionRecord[];
  onClose: () => void;
  onAddWidget: (type: WidgetTypeId) => void;
  onAddCustomWidget: (def: CustomWidgetDefinition) => void;
  onAddExtensionWidget?: (ext: InstalledExtensionRecord) => void;
  onCreateCustomWidget: (def: CustomWidgetDefinition) => void;
  onDeleteCustomWidget: (id: string) => void;
  onToggleFavorite: (type: WidgetTypeId) => void;
  onOpenMarketplace?: () => void;
  onOpenDeveloperHub?: () => void;
}

type StoreSort = 'category' | 'name' | 'added' | 'popular';
type StoreSubView = 'browse' | 'detail' | 'creator';

export function WidgetStoreModal({
  open,
  returnLabel = 'Back to Workspace',
  favoriteIds,
  addOrder,
  usageCounts,
  customWidgets,
  installedExtensionWidgets = [],
  onClose,
  onAddWidget,
  onAddCustomWidget,
  onAddExtensionWidget,
  onCreateCustomWidget,
  onDeleteCustomWidget,
  onToggleFavorite,
  onOpenMarketplace,
  onOpenDeveloperHub,
}: WidgetStoreModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<WidgetCategory | 'All' | 'Custom' | 'Extensions'>('All');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<StoreSort>('category');
  const [subView, setSubView] = useState<StoreSubView>('browse');
  const [selectedWidgetType, setSelectedWidgetType] = useState<WidgetTypeId>('code-editor');
  const [isDraggingWidget, setIsDraggingWidget] = useState(false);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);

  const [customForm, setCustomForm] = useState<{
    name: string;
    description: string;
    category: Exclude<WidgetCategory, 'Favorites'>;
    icon: string;
    template: CustomWidgetDefinition['template'];
    defaultContent: string;
    defaultColSpan: number;
    defaultRowSpan: number;
  }>({
    name: '',
    description: '',
    category: 'Notes & Documents',
    icon: 'Sparkles',
    template: 'note',
    defaultContent: '',
    defaultColSpan: 8,
    defaultRowSpan: 8,
  });

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (subView !== 'browse') {
          setSubView('browse');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, subView, onClose]);

  useEffect(() => {
    if (!isDraggingWidget) return;
    const clearDrag = () => setIsDraggingWidget(false);
    window.addEventListener('dragend', clearDrag);
    window.addEventListener('drop', clearDrag);
    return () => {
      window.removeEventListener('dragend', clearDrag);
      window.removeEventListener('drop', clearDrag);
    };
  }, [isDraggingWidget]);

  useEffect(() => {
    if (!justAddedKey) return;
    const t = window.setTimeout(() => setJustAddedKey(null), 1200);
    return () => window.clearTimeout(t);
  }, [justAddedKey]);

  const filteredItems = useMemo(() => {
    let list = searchWidgetsByName(WIDGET_CATALOG, query);

    if (selectedCategory === 'Favorites') {
      list = list.filter((item) => favoriteIds.includes(item.type));
    } else if (selectedCategory === 'Custom' || selectedCategory === 'Extensions') {
      list = [];
    } else if (selectedCategory !== 'All') {
      list = list.filter((item) => item.category === selectedCategory);
    }

    const sorted = [...list];
    if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'added') {
      sorted.sort((a, b) => {
        const idxA = addOrder.lastIndexOf(a.type);
        const idxB = addOrder.lastIndexOf(b.type);
        if (idxA === -1 && idxB === -1) return a.name.localeCompare(b.name);
        if (idxA === -1) return 1;
        if (idxB === -1) return -1;
        return idxB - idxA;
      });
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => {
        const diff = (usageCounts[b.type] || 0) - (usageCounts[a.type] || 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      });
    } else {
      sorted.sort((a, b) => {
        const catDiff =
          WIDGET_CATEGORIES.indexOf(a.category) - WIDGET_CATEGORIES.indexOf(b.category);
        return catDiff !== 0 ? catDiff : a.name.localeCompare(b.name);
      });
    }
    return sorted;
  }, [query, selectedCategory, favoriteIds, sortBy, addOrder, usageCounts]);

  const filteredCustomWidgets = useMemo(() => {
    if (selectedCategory !== 'All' && selectedCategory !== 'Custom') return [];
    const q = query.trim().toLowerCase();
    return q
      ? customWidgets.filter((cw) => cw.name.toLowerCase().includes(q))
      : customWidgets;
  }, [customWidgets, selectedCategory, query]);

  const filteredExtensionWidgets = useMemo(() => {
    if (selectedCategory !== 'All' && selectedCategory !== 'Extensions') return [];
    const enabledOnes = installedExtensionWidgets.filter((e) => e.enabled);
    const q = query.trim().toLowerCase();
    return q
      ? enabledOnes.filter(
          (e) =>
            e.manifest.displayName.toLowerCase().includes(q) ||
            e.manifest.description.toLowerCase().includes(q)
        )
      : enabledOnes;
  }, [installedExtensionWidgets, selectedCategory, query]);

  const selectedWidget = useMemo(
    () => WIDGET_CATALOG.find((w) => w.type === selectedWidgetType) || WIDGET_CATALOG[0],
    [selectedWidgetType]
  );

  if (!open) return null;

  const triggerAddBuiltIn = (type: WidgetTypeId) => {
    onAddWidget(type);
    setJustAddedKey(type);
  };

  const triggerAddCustom = (cw: CustomWidgetDefinition) => {
    onAddCustomWidget(cw);
    setJustAddedKey(cw.id);
  };

  const handleSubmitCreator = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customForm.name.trim()) return;
    const def: CustomWidgetDefinition = {
      id: createId('cwidget'),
      name: customForm.name.trim(),
      description: customForm.description.trim() || 'User-created custom workspace widget.',
      category: customForm.category,
      icon: customForm.icon,
      template: customForm.template,
      defaultContent: customForm.defaultContent,
      defaultColSpan: Math.max(1, Math.min(24, customForm.defaultColSpan)),
      defaultRowSpan: Math.max(1, Math.min(32, customForm.defaultRowSpan)),
    };
    onCreateCustomWidget(def);
    setSubView('browse');
    setSelectedCategory('Custom');
    setCustomForm({
      name: '',
      description: '',
      category: 'Notes & Documents',
      icon: 'Sparkles',
      template: 'note',
      defaultContent: '',
      defaultColSpan: 8,
      defaultRowSpan: 8,
    });
  };

  const startWidgetDrag = (e: React.DragEvent<HTMLElement>, payload: string) => {
    e.dataTransfer.setData('application/x-yuzucode-new-widget', payload);
    e.dataTransfer.effectAllowed = 'copy';
    const previewEl = e.currentTarget.querySelector<HTMLElement>('[data-widget-drag-preview="true"]');
    if (previewEl) {
      const rect = previewEl.getBoundingClientRect();
      e.dataTransfer.setDragImage(previewEl, Math.round(rect.width / 2), 14);
    }
    window.requestAnimationFrame(() => {
      setIsDraggingWidget(true);
    });
  };

  return (
    <div
      className={`fixed inset-0 z-40 flex justify-end md:p-3 ${
        isDraggingWidget ? 'pointer-events-none' : ''
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="widget-store-title"
    >
      {/* Subtle scrim matching SettingsPanel — unmounted during drag so background has zero blur */}
      {!isDraggingWidget && (
        <div
          className="fixed inset-0 bg-black/30 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Placement guide shown while dragging a widget onto the workspace (solid surface, zero blur) */}
      {isDraggingWidget && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 border shadow-2xl text-xs font-semibold pointer-events-none"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-text)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          Hover any panel edge (Left / Right / Top / Bottom) or center (Tab) to place
        </div>
      )}

      {/* Right-Side Settings-Style Drawer */}
      <aside
        aria-hidden={isDraggingWidget}
        className={`relative z-10 w-full md:w-[760px] lg:w-[860px] h-full border shadow-2xl flex flex-col overflow-hidden yuzu-modal ${
          isDraggingWidget
            ? 'opacity-0 pointer-events-none'
            : 'opacity-100'
        }`}
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
        }}
      >
        {/* Top Header */}
        <header
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-header-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {subView !== 'browse' && (
              <button
                type="button"
                onClick={() => setSubView('browse')}
                className="px-2 py-1 border text-xs font-medium flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                  backgroundColor: 'var(--yuzu-bg)',
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>All</span>
              </button>
            )}

            <div className="min-w-0">
              <h1 id="widget-store-title" className="font-display font-semibold text-base tracking-tight truncate">
                {subView === 'creator'
                  ? 'Custom Widget Studio'
                  : subView === 'detail' && selectedWidget
                  ? selectedWidget.name
                  : 'Widget Store'}
              </h1>
              <p className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                {subView === 'creator'
                  ? 'Create reusable notes, checklists, or snippet pads'
                  : `Click Add or drag any widget onto a workspace dock zone (${returnLabel})`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {subView !== 'creator' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSubView('browse');
                    setSelectedCategory((prev) => (prev === 'Favorites' ? 'All' : 'Favorites'));
                  }}
                  aria-pressed={selectedCategory === 'Favorites'}
                  className="px-2.5 py-1.5 border text-xs font-medium cursor-pointer whitespace-nowrap hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: selectedCategory === 'Favorites' ? 'var(--yuzu-active-tint)' : 'transparent',
                    borderColor: selectedCategory === 'Favorites' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    color: selectedCategory === 'Favorites' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  Favorites ({favoriteIds.length})
                </button>

                {onOpenMarketplace && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMarketplace();
                    }}
                    className="hidden sm:flex px-2.5 py-1.5 border text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                  >
                    <Store className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    <span>Marketplace</span>
                  </button>
                )}

                {onOpenDeveloperHub && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDeveloperHub();
                    }}
                    className="hidden sm:flex px-2.5 py-1.5 border text-xs font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                  >
                    <Wrench className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    <span>Dev Hub</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSubView('creator')}
                  className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs hover:brightness-95 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-accent)',
                    color: 'var(--yuzu-accent-text)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Widget Store"
              className="p-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* ============================================================ */}
        {/* SUBVIEW 1: BROWSE CATALOG                                    */}
        {/* ============================================================ */}
        {subView === 'browse' && (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {/* Categories Rail */}
            <nav
              className="md:w-44 lg:w-48 border-b md:border-b-0 md:border-r p-2.5 flex md:flex-col gap-0.5 overflow-x-auto md:overflow-y-auto shrink-0 text-xs"
              style={{
                backgroundColor: 'var(--yuzu-sidebar-bg)',
                borderColor: 'var(--yuzu-hairline)',
              }}
              aria-label="Widget categories"
            >
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="px-3 py-1.5 text-left font-medium cursor-pointer flex items-center justify-between gap-2 shrink-0 whitespace-nowrap transition-colors hover:bg-[var(--yuzu-hover-tint)]"
              style={{
                backgroundColor: selectedCategory === 'All' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: selectedCategory === 'All' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <span>All Widgets</span>
              <span
                className="tabular-nums text-[11px]"
                style={{ color: selectedCategory === 'All' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
              >
                {WIDGET_CATALOG.length + customWidgets.length + installedExtensionWidgets.filter((e) => e.enabled).length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategory('Extensions')}
              className="px-3 py-1.5 text-left font-medium cursor-pointer flex items-center justify-between gap-2 shrink-0 whitespace-nowrap transition-colors hover:bg-[var(--yuzu-hover-tint)]"
              style={{
                backgroundColor: selectedCategory === 'Extensions' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: selectedCategory === 'Extensions' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <span>Extensions</span>
              <span
                className="tabular-nums text-[11px]"
                style={{ color: selectedCategory === 'Extensions' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
              >
                {installedExtensionWidgets.filter((e) => e.enabled).length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategory('Custom')}
              className="px-3 py-1.5 text-left font-medium cursor-pointer flex items-center justify-between gap-2 shrink-0 whitespace-nowrap transition-colors hover:bg-[var(--yuzu-hover-tint)]"
              style={{
                backgroundColor: selectedCategory === 'Custom' ? 'var(--yuzu-active-tint)' : 'transparent',
                color: selectedCategory === 'Custom' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <span>My Custom</span>
              <span
                className="tabular-nums text-[11px]"
                style={{ color: selectedCategory === 'Custom' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
              >
                {customWidgets.length}
              </span>
            </button>

            <div className="hidden md:block my-1.5 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }} />

            {WIDGET_CATEGORIES.map((cat) => {
              const count =
                cat === 'Favorites'
                  ? favoriteIds.length
                  : WIDGET_CATALOG.filter((w) => w.category === cat).length;
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className="px-3 py-1.5 text-left font-medium cursor-pointer flex items-center justify-between gap-2 shrink-0 whitespace-nowrap transition-colors hover:bg-[var(--yuzu-hover-tint)]"
                  style={{
                    backgroundColor: isSelected ? 'var(--yuzu-active-tint)' : 'transparent',
                    color: isSelected ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <span className="truncate">{cat}</span>
                  <span
                    className="tabular-nums text-[11px] shrink-0"
                    style={{ color: isSelected ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Main Gallery Area */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Inline Search & Sort Strip */}
            <div
              className="px-5 py-2.5 border-b flex flex-wrap items-center gap-3 shrink-0"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
              }}
            >
              <div className="relative flex-1 min-w-52">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--yuzu-text-subtle)' }}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search widgets by name..."
                  aria-label="Search widgets by name..."
                  autoFocus
                  className="w-full pl-8 pr-3 py-1.5 bg-transparent text-xs outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <ArrowUpDown className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-text-muted)' }} aria-hidden="true" />
                <label htmlFor="store-sort-select" className="sr-only">
                  Sort widgets
                </label>
                <select
                  id="store-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as StoreSort)}
                  className="px-2.5 py-1 border text-xs outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                >
                  <option value="category">Sort: Category</option>
                  <option value="popular">Sort: Most Used</option>
                  <option value="name">Sort: Name</option>
                  <option value="added">Sort: Recently Added</option>
                </select>
              </div>
            </div>

            {/* Cards Grid */}
            <main className="flex-1 overflow-y-auto p-5">
              {filteredItems.length === 0 &&
              filteredCustomWidgets.length === 0 &&
              filteredExtensionWidgets.length === 0 ? (
                <div
                  className="yuzu-card border p-12 text-center flex flex-col items-center gap-3 max-w-xl mx-auto"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                >
                  <Sparkles className="w-8 h-8" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                  <div className="font-display font-semibold text-sm">
                    No widgets match your filter
                  </div>
                  <p className="text-xs max-w-md" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Try clearing your search query, switching categories, or create a custom workspace widget.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubView('creator')}
                    className="px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-accent)',
                      color: 'var(--yuzu-accent-text)',
                    }}
                  >
                    Create Custom Widget
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Installed Extension Widgets */}
                  {filteredExtensionWidgets.map((ext) => {
                    const justAdded = justAddedKey === ext.id;
                    return (
                      <article
                        key={ext.id}
                        draggable
                        onDragStart={(e) =>
                          startWidgetDrag(
                            e,
                            JSON.stringify({ kind: 'extension-widget', extensionId: ext.id })
                          )
                        }
                        onDragEnd={() => setIsDraggingWidget(false)}
                        className="yuzu-card yuzu-card-interactive border flex flex-col justify-between overflow-hidden group cursor-grab active:cursor-grabbing p-3.5"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          boxShadow: 'var(--yuzu-shadow)',
                        }}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-8 h-8 border flex items-center justify-center shrink-0 rounded-[var(--yuzu-control-radius)]"
                                style={{
                                  backgroundColor: 'var(--yuzu-accent-soft)',
                                  borderColor: 'var(--yuzu-hairline)',
                                  color: 'var(--yuzu-accent)',
                                }}
                              >
                                <Boxes className="w-4 h-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <h2 className="font-display font-semibold text-sm truncate group-hover:text-[var(--yuzu-accent)]">
                                  {ext.manifest.displayName}
                                </h2>
                                <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  <span style={{ color: 'var(--yuzu-accent)' }}>Extension</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">v{ext.installedVersion}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          <p className="text-[11px] line-clamp-2 min-h-[2rem]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {ext.manifest.description}
                          </p>
                        </div>
                        <div className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                          <span className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {ext.manifest.author}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onAddExtensionWidget?.(ext);
                              setJustAddedKey(ext.id);
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-90 rounded-[var(--yuzu-control-radius)]"
                            style={{
                              backgroundColor: justAdded ? 'var(--yuzu-green)' : 'var(--yuzu-accent)',
                              color: justAdded ? '#FFFFFF' : 'var(--yuzu-accent-text)',
                            }}
                          >
                            {justAdded ? <Check className="w-3 h-3" aria-hidden="true" /> : <Plus className="w-3 h-3" aria-hidden="true" />}
                            {justAdded ? 'Added' : 'Add'}
                          </button>
                        </div>
                      </article>
                    );
                  })}

                  {/* Custom Widgets */}
                  {filteredCustomWidgets.map((cw) => {
                    const justAdded = justAddedKey === cw.id;
                    return (
                      <article
                        key={cw.id}
                        draggable
                        onDragStart={(e) =>
                          startWidgetDrag(
                            e,
                            JSON.stringify({ kind: 'custom', customDefId: cw.id })
                          )
                        }
                        onDragEnd={() => setIsDraggingWidget(false)}
                        className="yuzu-card yuzu-card-interactive border flex flex-col justify-between overflow-hidden group cursor-grab active:cursor-grabbing"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          boxShadow: 'var(--yuzu-shadow)',
                        }}
                      >
                        <div className="p-3.5 pb-0">
                          <CustomWidgetPanelReplica def={cw} height={136} interactiveDragPreview />

                          <div className="pt-3 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h2 className="font-display font-semibold text-sm truncate group-hover:text-[var(--yuzu-accent)] transition-colors">
                                {cw.name}
                              </h2>
                              <div className="text-[11px] mt-0.5 flex items-center gap-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                                <span style={{ color: 'var(--yuzu-accent)' }}>Custom</span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{cw.template}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{cw.defaultColSpan}×{cw.defaultRowSpan}</span>
                              </div>
                            </div>
                          </div>

                          <p className="text-[11px] mt-1.5 line-clamp-2 min-h-[2rem]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {cw.description}
                          </p>
                        </div>

                        <div className="mt-2 px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            {cw.category}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onDeleteCustomWidget(cw.id)}
                              aria-label={`Delete custom widget ${cw.name}`}
                              className="p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity rounded-[var(--yuzu-control-radius)]"
                              style={{ color: 'var(--yuzu-red)' }}
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerAddCustom(cw)}
                              className="px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: justAdded ? 'var(--yuzu-green)' : 'var(--yuzu-accent)',
                                color: justAdded ? '#FFFFFF' : 'var(--yuzu-accent-text)',
                              }}
                            >
                              {justAdded ? <Check className="w-3 h-3" aria-hidden="true" /> : <Plus className="w-3 h-3" aria-hidden="true" />}
                              {justAdded ? 'Added' : 'Add'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  {/* Built-in Catalog Cards */}
                  {filteredItems.map((item) => {
                    const isFav = favoriteIds.includes(item.type);
                    const used = usageCounts[item.type] || 0;
                    const justAdded = justAddedKey === item.type;

                    return (
                      <article
                        key={item.type}
                        draggable
                        onDragStart={(e) => startWidgetDrag(e, item.type)}
                        onDragEnd={() => setIsDraggingWidget(false)}
                        className="yuzu-card yuzu-card-interactive border flex flex-col justify-between overflow-hidden group cursor-grab active:cursor-grabbing"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                          boxShadow: 'var(--yuzu-shadow)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWidgetType(item.type);
                            setSubView('detail');
                          }}
                          className="text-left p-3.5 pb-0 cursor-pointer block w-full"
                        >
                          <WidgetPanelReplica item={item} height={136} interactiveDragPreview />

                          <div className="pt-3 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h2 className="font-display font-semibold text-sm truncate group-hover:text-[var(--yuzu-accent)] transition-colors">
                                {item.name}
                              </h2>
                              <div
                                className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap"
                                style={{ color: 'var(--yuzu-text-muted)' }}
                              >
                                <span>{item.category}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{item.defaultColSpan}×{item.defaultRowSpan} grid</span>
                              </div>
                            </div>
                          </div>

                          <p
                            className="text-[11px] mt-1.5 line-clamp-2 min-h-[2rem]"
                            style={{ color: 'var(--yuzu-text-subtle)' }}
                          >
                            {item.description}
                          </p>
                        </button>

                        {/* Minimalist Footer Actions */}
                        <div className="mt-2 px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <div
                            className="text-[11px] font-medium tabular-nums"
                            style={{ color: used > 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
                          >
                            {used > 0 ? `Used ${used}×` : 'Drag or Add'}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(item.type)}
                              aria-label={isFav ? `Remove ${item.name} from Favorites` : `Add ${item.name} to Favorites`}
                              className={`p-1.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer transition-opacity rounded-[var(--yuzu-control-radius)] ${
                                isFav ? 'opacity-100' : 'opacity-65 group-hover:opacity-100'
                              }`}
                              style={{
                                color: isFav ? 'var(--yuzu-yellow)' : 'var(--yuzu-text-subtle)',
                              }}
                            >
                              <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setSelectedWidgetType(item.type);
                                setSubView('detail');
                              }}
                              className="px-2 py-1 text-[11px] font-medium cursor-pointer flex items-center gap-1 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                              style={{ color: 'var(--yuzu-text-muted)' }}
                            >
                              <Eye className="w-3 h-3" aria-hidden="true" />
                              Details
                            </button>

                            <button
                              type="button"
                              onClick={() => triggerAddBuiltIn(item.type)}
                              aria-label={`Add ${item.name}`}
                              className="px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 rounded-[var(--yuzu-control-radius)]"
                              style={{
                                backgroundColor: justAdded ? 'var(--yuzu-green)' : 'var(--yuzu-accent)',
                                color: justAdded ? '#FFFFFF' : 'var(--yuzu-accent-text)',
                              }}
                            >
                              {justAdded ? <Check className="w-3 h-3" aria-hidden="true" /> : <Plus className="w-3 h-3" aria-hidden="true" />}
                              {justAdded ? 'Added' : 'Add'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </main>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* SUBVIEW 2: WIDGET DETAIL SCREEN                              */}
      {/* ============================================================ */}
      {subView === 'detail' && selectedWidget && (
        <main className="flex-1 overflow-y-auto p-5">
          <div className="max-w-5xl mx-auto flex flex-col gap-6">
            <section
              className="yuzu-card border p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
              }}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                  <span className="font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
                    {selectedWidget.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{selectedWidget.defaultColSpan} × {selectedWidget.defaultRowSpan} grid</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Used {usageCounts[selectedWidget.type] || 0}×</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <IconResolver name={selectedWidget.icon} className="w-5 h-5" style={{ color: 'var(--yuzu-accent)' }} />
                  <h2 className="font-display font-bold text-xl">{selectedWidget.name}</h2>
                </div>
                <p className="text-xs max-w-2xl" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {selectedWidget.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(selectedWidget.type)}
                  className="px-3 py-2 border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                >
                  <Star
                    className="w-3.5 h-3.5"
                    style={{
                      color: favoriteIds.includes(selectedWidget.type) ? 'var(--yuzu-yellow)' : 'var(--yuzu-text-muted)',
                    }}
                    fill={favoriteIds.includes(selectedWidget.type) ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  {favoriteIds.includes(selectedWidget.type) ? 'Favorited' : 'Favorite'}
                </button>

                <button
                  type="button"
                  onClick={() => triggerAddBuiltIn(selectedWidget.type)}
                  className="px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: justAddedKey === selectedWidget.type ? 'var(--yuzu-green)' : 'var(--yuzu-accent)',
                    color: justAddedKey === selectedWidget.type ? '#FFFFFF' : 'var(--yuzu-accent-text)',
                  }}
                >
                  {justAddedKey === selectedWidget.type ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {justAddedKey === selectedWidget.type ? 'Added to Workspace' : 'Add to Workspace'}
                </button>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div
                className="yuzu-card border p-5 flex flex-col gap-3"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                }}
              >
                <div className="text-xs font-semibold">Included Capabilities</div>
                <ul className="space-y-2 text-xs">
                  {selectedWidget.previewHighlights.map((hl) => (
                    <li key={hl} className="flex items-center gap-2">
                      <span style={{ color: 'var(--yuzu-green)' }}>·</span>
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div
                draggable
                onDragStart={(e) => startWidgetDrag(e, selectedWidget.type)}
                onDragEnd={() => setIsDraggingWidget(false)}
                className="yuzu-card border p-5 flex flex-col gap-3 cursor-grab active:cursor-grabbing"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span>Panel Preview</span>
                  <span className="text-[11px] font-normal" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Drag onto workspace
                  </span>
                </div>
                <WidgetPanelReplica item={selectedWidget} height={190} interactiveDragPreview />
                <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Multiple instances supported. You can customize its header, border, opacity, and automation connections after adding it.
                </p>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ============================================================ */}
      {/* SUBVIEW 3: CUSTOM WIDGET CREATOR                             */}
      {/* ============================================================ */}
      {subView === 'creator' && (
        <main className="flex-1 overflow-y-auto p-5">
          <form
            onSubmit={handleSubmitCreator}
            className="yuzu-card border p-6 space-y-4 text-xs max-w-2xl mx-auto"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
            }}
          >
            <h2 className="font-display font-semibold text-base">Create Custom Widget</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cw-name" className="block font-semibold mb-1">
                  Widget Name *
                </label>
                <input
                  id="cw-name"
                  type="text"
                  required
                  value={customForm.name}
                  onChange={(e) => setCustomForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Contest Scratchpad"
                  className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </div>
              <div>
                <label htmlFor="cw-template" className="block font-semibold mb-1">
                  Interactive Template
                </label>
                <select
                  id="cw-template"
                  value={customForm.template}
                  onChange={(e) =>
                    setCustomForm((f) => ({
                      ...f,
                      template: e.target.value as CustomWidgetDefinition['template'],
                    }))
                  }
                  className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <option value="note">Note / Scratchpad</option>
                  <option value="checklist">Interactive Checklist</option>
                  <option value="snippet-pad">Code Snippet Pad (with Insert to Editor)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cw-desc" className="block font-semibold mb-1">
                Description
              </label>
              <input
                id="cw-desc"
                type="text"
                value={customForm.description}
                onChange={(e) => setCustomForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What this widget helps with..."
                className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </div>

            <div>
              <span className="block font-semibold mb-1">Icon</span>
              <div className="flex flex-wrap gap-1.5">
                {SELECTABLE_ICONS.map((iconName) => (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setCustomForm((f) => ({ ...f, icon: iconName }))}
                    className="p-1.5 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      borderColor: customForm.icon === iconName ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      backgroundColor: customForm.icon === iconName ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                    }}
                  >
                    <IconResolver name={iconName} className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cw-cols" className="block font-semibold mb-1">
                  Default Width (1–24 cols)
                </label>
                <input
                  id="cw-cols"
                  type="number"
                  min={1}
                  max={24}
                  value={customForm.defaultColSpan}
                  onChange={(e) => setCustomForm((f) => ({ ...f, defaultColSpan: Number(e.target.value) || 8 }))}
                  className="w-full px-2.5 py-1.5 border outline-none tabular-nums rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </div>
              <div>
                <label htmlFor="cw-rows" className="block font-semibold mb-1">
                  Default Height (1–32 rows)
                </label>
                <input
                  id="cw-rows"
                  type="number"
                  min={1}
                  max={32}
                  value={customForm.defaultRowSpan}
                  onChange={(e) => setCustomForm((f) => ({ ...f, defaultRowSpan: Number(e.target.value) || 8 }))}
                  className="w-full px-2.5 py-1.5 border outline-none tabular-nums rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </div>
            </div>

            {customForm.template !== 'checklist' && (
              <div>
                <label htmlFor="cw-content" className="block font-semibold mb-1">
                  Default Content
                </label>
                <textarea
                  id="cw-content"
                  rows={4}
                  value={customForm.defaultContent}
                  onChange={(e) => setCustomForm((f) => ({ ...f, defaultContent: e.target.value }))}
                  placeholder="Initial text or boilerplate..."
                  className="w-full px-2.5 py-1.5 border font-mono outline-none resize-y rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                className="px-4 py-2 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                Save Custom Widget
              </button>
              <button
                type="button"
                onClick={() => setSubView('browse')}
                className="px-3 py-2 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </main>
      )}
      </aside>
    </div>
  );
}
