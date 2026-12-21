import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronUp,
  GitCompare,
  GripHorizontal,
  Heart,
  Maximize2,
  Monitor,
  Palette,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Star,
  Tablet,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { ExtensionHostBridge } from '../../extensions/runtimeHost';
import type {
  ExtensionPermissionId,
  InstalledExtensionRecord,
  WidgetBreakpointId,
} from '../../extensions/types';
import type { ThemeColors, ThemeDefinition } from '../../types';
import { ExtensionSandboxWidget } from '../ExtensionSandboxWidget';
import { ExtensionIcon } from '../IconResolver';
import {
  CustomWidgetPanelReplica,
  ExtensionWidgetPanelReplica,
  WidgetPanelReplica,
} from '../WidgetPanelPreview';
import type { MarketplaceItem, MarketplaceItemKind } from './marketplaceModel';

export function formatKindLabel(kind: MarketplaceItemKind): string {
  switch (kind) {
    case 'widget':
      return 'Widget';
    case 'plugin':
      return 'Plugin';
    case 'theme':
      return 'Theme';
    case 'custom-widget':
      return 'Custom Widget';
  }
}

export function formatTrustLabel(item: MarketplaceItem): string {
  switch (item.trustTier) {
    case 'official':
      return 'Official';
    case 'verified-admin':
      return 'Admin Creator';
    case 'validated':
      return 'Validated';
    default:
      return 'Community';
  }
}

export function AuthorInline({
  author,
  authorUid,
  authorHandle,
  authorPhotoUrl,
  isVerifiedAdmin = false,
  onOpenCreatorProfile,
  onStopPropagation,
}: {
  author: string;
  authorUid?: string;
  authorHandle?: string;
  authorPhotoUrl?: string;
  isVerifiedAdmin?: boolean;
  onOpenCreatorProfile?: (uidOrHandle: string, fallbackName?: string) => void;
  onStopPropagation?: boolean;
}) {
  const target = authorHandle || authorUid;
  const isOfficialAdmin = Boolean(isVerifiedAdmin);

  if (target && onOpenCreatorProfile) {
    return (
      <button
        type="button"
        onClick={(e) => {
          if (onStopPropagation) e.stopPropagation();
          onOpenCreatorProfile(target, author);
        }}
        className="inline-flex items-center gap-1.5 text-left hover:underline transition-opacity min-w-0 focus-visible:outline-none focus-visible:ring-1"
        style={{ color: 'var(--yuzu-text-muted)' }}
        title={`View creator profile for ${author}`}
      >
        {authorPhotoUrl ? (
          <img
            src={authorPhotoUrl}
            alt=""
            className="w-4 h-4 object-cover shrink-0 border"
            style={{
              borderColor: 'var(--yuzu-border-strong)',
              boxShadow: '0 0 0 1px color-mix(in srgb, var(--yuzu-surface) 90%, transparent) inset',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span
            className="w-4 h-4 flex items-center justify-center text-[9px] font-semibold shrink-0 border"
            style={{
              backgroundColor: 'var(--yuzu-surface-alt)',
              borderColor: 'var(--yuzu-border-strong)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            {(author || 'C')[0]?.toUpperCase()}
          </span>
        )}
        <span className="truncate font-medium" style={{ color: 'var(--yuzu-text)' }}>
          {author}
        </span>
        {authorHandle && (
          <span className="truncate text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
            @{authorHandle}
          </span>
        )}
        {isOfficialAdmin && (
          <span title="Admin Creator" className="inline-flex shrink-0">
            <ShieldCheck
              className="w-3 h-3"
              style={{ color: 'var(--yuzu-accent)' }}
            />
          </span>
        )}
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
      <span className="truncate">{author}</span>
    </span>
  );
}

export function StarRatingInline({
  averageRating,
  reviewCount,
  compact = false,
}: {
  averageRating: number;
  reviewCount: number;
  compact?: boolean;
}) {
  if (reviewCount <= 0) {
    return (
      <span className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
        {compact ? 'No reviews' : 'No reviews yet'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] tabular-nums">
      <Star
        className="w-3 h-3 shrink-0"
        style={{ color: 'var(--yuzu-accent)', fill: 'var(--yuzu-accent)' }}
      />
      <span className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
        {averageRating.toFixed(1)}
      </span>
      <span style={{ color: 'var(--yuzu-text-subtle)' }}>({reviewCount})</span>
    </span>
  );
}

export function MiniIdePreview({
  colors,
  height = 'h-24',
}: {
  colors: ThemeColors;
  height?: string;
}) {
  return (
    <div
      className={`w-full ${height} border overflow-hidden flex flex-col select-none`}
      style={{
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderRadius: 'var(--yuzu-control-radius)',
      }}
      aria-hidden="true"
    >
      <div
        className="h-3.5 px-2 flex items-center justify-between border-b shrink-0"
        style={{ backgroundColor: colors.headerBg, borderColor: colors.border }}
      >
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5" style={{ backgroundColor: colors.accent }} />
          <span className="w-8 h-1.5" style={{ backgroundColor: colors.textMuted, opacity: 0.45 }} />
        </div>
        <div className="flex items-center gap-1">
          <span className="w-4 h-1.5" style={{ backgroundColor: colors.accent }} />
        </div>
      </div>
      <div className="flex-1 min-h-0 flex">
        <div
          className="w-7 border-r p-1 flex flex-col gap-1 shrink-0"
          style={{ backgroundColor: colors.sidebarBg, borderColor: colors.border }}
        >
          <span className="w-full h-1" style={{ backgroundColor: colors.accent, opacity: 0.8 }} />
          <span className="w-4/5 h-1" style={{ backgroundColor: colors.textSubtle, opacity: 0.45 }} />
          <span className="w-3/5 h-1" style={{ backgroundColor: colors.textSubtle, opacity: 0.4 }} />
        </div>
        <div
          className="flex-1 p-1.5 flex flex-col justify-between min-w-0"
          style={{ backgroundColor: colors.editorBg }}
        >
          <div className="space-y-1 font-mono text-[8px] leading-none overflow-hidden">
            <div className="flex gap-1">
              <span style={{ color: colors.syntaxKeyword }}>#include</span>
              <span style={{ color: colors.syntaxString }}>&lt;iostream&gt;</span>
            </div>
            <div className="flex gap-1">
              <span style={{ color: colors.syntaxKeyword }}>int</span>
              <span style={{ color: colors.syntaxFunction }}>main</span>
              <span style={{ color: colors.text }}>() &#123;</span>
            </div>
            <div className="flex gap-1 pl-2">
              <span style={{ color: colors.syntaxVariable }}>ans</span>
              <span style={{ color: colors.text }}>=</span>
              <span style={{ color: colors.green }}>42</span>
              <span style={{ color: colors.text }}>;</span>
            </div>
          </div>
          <div
            className="h-2.5 px-1.5 flex items-center justify-between border-t"
            style={{ backgroundColor: colors.terminalBg, borderColor: colors.border }}
          >
            <span className="text-[7px] font-mono" style={{ color: colors.terminalText }}>
              AC 0.01s
            </span>
            <span className="w-1.5 h-1.5" style={{ backgroundColor: colors.green }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function CodePreviewBlock({ colors }: { colors: ThemeColors }) {
  return (
    <div
      className="border p-3 font-mono text-[11px] leading-relaxed space-y-0.5 overflow-x-auto"
      style={{
        backgroundColor: colors.editorBg,
        borderColor: colors.border,
        color: colors.text,
        borderRadius: 'var(--yuzu-control-radius)',
      }}
    >
      <div>
        <span style={{ color: colors.syntaxComment }}>// YuzuCode C++ Theme Preview</span>
      </div>
      <div>
        <span style={{ color: colors.syntaxKeyword }}>#include</span>{' '}
        <span style={{ color: colors.syntaxString }}>&lt;bits/stdc++.h&gt;</span>
      </div>
      <div>
        <span style={{ color: colors.syntaxKeyword }}>int</span>{' '}
        <span style={{ color: colors.syntaxFunction }}>solve</span>
        <span>(</span>
        <span style={{ color: colors.syntaxKeyword }}>int</span>{' '}
        <span style={{ color: colors.syntaxVariable }}>n</span>
        <span>) &#123;</span>
      </div>
      <div className="pl-4">
        <span style={{ color: colors.syntaxKeyword }}>return</span>{' '}
        <span style={{ color: colors.syntaxVariable }}>n</span> *{' '}
        <span style={{ color: colors.green }}>2</span>;
      </div>
      <div>&#125;</div>
    </div>
  );
}

/**
 * Isolated preview bridge for Store detail screens.
 * Never mutates user project files or triggers live workspace execution.
 */
export function createPreviewSandboxBridge(
  themeDef: ThemeDefinition,
  onPreviewNotice?: (kind: 'ok' | 'err' | 'warn', message: string) => void
): ExtensionHostBridge {
  const sampleCpp = `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    vector<int> a = {1, 2, 3, 5, 8};\n    cout << a.size() << "\\n";\n    return 0;\n}\n`;
  let previewState: Record<string, unknown> = {};

  return {
    getCode: () => sampleCpp,
    setCode: () => {
      onPreviewNotice?.('warn', 'Sandbox preview is read-only. Install to edit workspace code.');
    },
    getSelection: () => ({ from: 0, to: 0, text: '' }),
    insertText: () => {
      onPreviewNotice?.('warn', 'Sandbox preview is read-only. Install to insert snippets.');
    },
    listFiles: () => [
      { id: 'preview_main', name: 'main.cpp', updatedAt: Date.now() },
      { id: 'preview_notes', name: 'README.md', updatedAt: Date.now() },
    ],
    getActiveFile: () => ({
      id: 'preview_main',
      name: 'main.cpp',
      content: sampleCpp,
      updatedAt: Date.now(),
    }),
    readFile: (idOrName) => (idOrName.includes('main') ? sampleCpp : '# Sandbox Preview\nSample read-only buffer.'),
    writeFile: () => {
      onPreviewNotice?.('warn', 'Preview sandbox cannot write to workspace files.');
    },
    createFile: () => 'preview_readonly',
    runActive: async () => ({ status: 'preview', stdout: '5\n', timeMs: 8 }),
    compileOnly: async () => ({ status: 'preview', diagnostics: [] }),
    runTests: async () => ({ passed: 3, total: 3 }),
    getLastExecution: () => ({ status: 'AC', exitCode: 0, timeMs: 12, stdout: '5\n' }),
    getThemeTokens: () => ({
      themeId: themeDef.id,
      name: themeDef.name,
      tone: themeDef.tone,
      colors: { ...themeDef.colors },
    }),
    notify: (kind, msg) => onPreviewNotice?.(kind, `[Preview] ${msg}`),
    registerCommand: () => {},
    unregisterExtensionCommands: () => {},
    emitWidgetPort: () => {},
    updateWidgetMeta: (_id, patch) => {
      if (patch.state) previewState = { ...previewState, ...patch.state };
    },
    getWidgetState: () => previewState,
  };
}

export function SafeExtensionSandboxPreview({
  extension,
  themeDef,
  grantedPermissions,
  onNotice,
}: {
  extension: InstalledExtensionRecord;
  themeDef: ThemeDefinition;
  grantedPermissions?: ExtensionPermissionId[];
  onNotice?: (kind: 'ok' | 'err' | 'warn', msg: string) => void;
}) {
  const [viewport, setViewport] = useState<WidgetBreakpointId>('desktop');
  const [renderMode, setRenderMode] = useState<'auto' | 'native'>('auto');
  const [reloadKey, setReloadKey] = useState(0);

  const previewBridge = useMemo(
    () => createPreviewSandboxBridge(themeDef, onNotice),
    [themeDef, onNotice]
  );

  const safePerms = useMemo<ExtensionPermissionId[]>(
    () =>
      grantedPermissions || [
        'theme.read',
        'widget.register',
        'notification.show',
        'editor.read',
        'storage.read',
      ],
    [grantedPermissions]
  );

  const containerWidthClass =
    viewport === 'mobile' ? 'max-w-[340px]' : viewport === 'tablet' ? 'max-w-[540px]' : 'w-full';

  return (
    <div
      className="border overflow-hidden flex flex-col"
      style={{
        backgroundColor: 'var(--yuzu-surface-alt)',
        borderColor: 'var(--yuzu-hairline)',
        borderRadius: 'var(--yuzu-card-radius)',
      }}
    >
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2 flex-wrap"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
            Interactive Sandbox Preview
          </span>
          <span className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
            Read-only sample workspace
          </span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setRenderMode((m) => (m === 'auto' ? 'native' : 'auto'))}
            className="px-2 py-1 text-[11px] border inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: renderMode === 'native' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
              borderColor: renderMode === 'native' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              color: renderMode === 'native' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
            title={
              renderMode === 'native'
                ? 'Native renderer active (adblocker-proof). Click to switch back to Auto sandbox mode.'
                : 'Auto sandbox mode with automatic native fallback if blocked.'
            }
          >
            <span>{renderMode === 'native' ? 'Native' : 'Auto'}</span>
          </button>
          {([
            { id: 'desktop' as const, Icon: Monitor, label: 'Desktop' },
            { id: 'tablet' as const, Icon: Tablet, label: 'Tablet' },
            { id: 'mobile' as const, Icon: Smartphone, label: 'Mobile' },
          ] as const).map(({ id, Icon, label }) => {
            const active = viewport === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setViewport(id)}
                className="px-2 py-1 text-[11px] border inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                  borderColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
                title={label}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="p-1.5 border cursor-pointer"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text-muted)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
            title="Reload preview sandbox"
            aria-label="Reload preview sandbox"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>
      <div
        className="p-3 sm:p-4 flex justify-center"
        style={{
          backgroundImage:
            'radial-gradient(color-mix(in srgb, var(--yuzu-text) 12%, transparent) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
      >
        <div
          className={`${containerWidthClass} h-[360px] border overflow-hidden transition-all flex flex-col`}
          style={{
            backgroundColor: themeDef.colors.surface,
            borderColor: 'var(--yuzu-border-strong)',
            borderRadius: 'var(--yuzu-card-radius)',
            boxShadow: 'var(--yuzu-shadow)',
          }}
        >
          {/* Matching Real IDE Docked Widget Header */}
          <div
            className="px-2.5 h-7 border-b flex items-center justify-between gap-2 shrink-0 select-none"
            style={{
              backgroundColor: themeDef.colors.headerBg,
              borderColor: themeDef.colors.border,
              color: themeDef.colors.text,
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <GripHorizontal
                className="w-3 h-3 shrink-0 opacity-45"
                style={{ color: themeDef.colors.textMuted }}
                aria-hidden="true"
              />
              <span className="w-3.5 h-3.5 shrink-0 overflow-hidden inline-flex items-center justify-center">
                <ExtensionIcon
                  name={extension.manifest.icon}
                  iconUrl={extension.manifest.iconUrl}
                  alt=""
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: themeDef.colors.accent }}
                />
              </span>
              <span className="text-[11px] font-semibold truncate">
                {extension.manifest.displayName}
              </span>
            </div>
            <div
              className="flex items-center gap-1 shrink-0 opacity-45"
              style={{ color: themeDef.colors.textMuted }}
              aria-hidden="true"
            >
              <ChevronUp className="w-2.5 h-2.5" />
              <Maximize2 className="w-2.5 h-2.5" />
              <Settings2 className="w-2.5 h-2.5" />
              <X className="w-2.5 h-2.5" />
            </div>
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <ExtensionSandboxWidget
              extension={extension}
              widgetInstanceId="store_preview"
              grantedPermissions={safePerms}
              bridge={previewBridge}
              forcedBreakpoint={viewport}
              renderMode={renderMode}
              reloadKey={reloadKey}
              theme={{
                background: themeDef.colors.background,
                surface: themeDef.colors.surface,
                surfaceAlt: themeDef.colors.surfaceAlt,
                headerBg: themeDef.colors.headerBg,
                border: themeDef.colors.border,
                borderStrong: themeDef.colors.borderStrong,
                text: themeDef.colors.text,
                textMuted: themeDef.colors.textMuted,
                textSubtle: themeDef.colors.textSubtle,
                accent: themeDef.colors.accent,
                accentSoft: themeDef.colors.accentSoft,
                accentText: themeDef.colors.accentText,
                editorBg: themeDef.colors.editorBg,
                terminalBg: themeDef.colors.terminalBg,
                terminalText: themeDef.colors.terminalText,
                green: themeDef.colors.green,
                red: themeDef.colors.red,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function MarketplaceWidgetIdePreview({
  item,
  height = 128,
}: {
  item: MarketplaceItem;
  height?: number;
}) {
  const isWidgetKind = item.targetKind === 'widget' || item.targetKind === 'custom-widget';
  if (!isWidgetKind) return null;

  const visualWidget =
    item.publishedExtension?.visualWidget ||
    item.officialPackage?.visualWidget ||
    item.installedExtension?.visualWidget ||
    item.devProject?.visualWidget;

  return (
    <div
      className="w-full p-2 border overflow-hidden pointer-events-none select-none"
      style={{
        backgroundColor: 'var(--yuzu-surface-alt)',
        borderColor: 'var(--yuzu-hairline)',
        borderRadius: 'var(--yuzu-control-radius)',
        backgroundImage:
          'radial-gradient(color-mix(in srgb, var(--yuzu-text) 12%, transparent) 1px, transparent 1px)',
        backgroundSize: '12px 12px',
      }}
      aria-hidden="true"
    >
      {item.builtinWidget ? (
        <WidgetPanelReplica item={item.builtinWidget} height={height} />
      ) : item.customWidgetDef ? (
        <CustomWidgetPanelReplica def={item.customWidgetDef} height={height} />
      ) : (
        <ExtensionWidgetPanelReplica
          title={item.title}
          icon={item.icon}
          iconUrl={item.iconUrl}
          description={item.description}
          visualWidget={visualWidget}
          height={height}
        />
      )}
    </div>
  );
}

export interface UnifiedItemCardProps {
  item: MarketplaceItem;
  isBusy?: boolean;
  isComparing?: boolean;
  compareFull?: boolean;
  recommendationReason?: string;
  onSelect: (item: MarketplaceItem) => void;
  onPrimaryAction: (item: MarketplaceItem) => void;
  onToggleFavorite: (item: MarketplaceItem) => void;
  onToggleCompare: (item: MarketplaceItem) => void;
  onToggleLikeStoreItem?: (item: MarketplaceItem) => void;
  onPreviewTheme?: (theme: ThemeDefinition) => void;
  onOpenCreatorProfile?: (uidOrHandle: string, fallbackName?: string) => void;
}

export function UnifiedItemCard({
  item,
  isBusy = false,
  isComparing = false,
  compareFull = false,
  recommendationReason,
  onSelect,
  onPrimaryAction,
  onToggleFavorite,
  onToggleCompare,
  onToggleLikeStoreItem,
  onPreviewTheme,
  onOpenCreatorProfile,
}: UnifiedItemCardProps) {
  const isLikeable = Boolean(
    item.publishedExtension || (item.themeDef?.origin === 'community' && item.themeDef.authorUid)
  );
  const isTheme = item.targetKind === 'theme' && item.themeDef;
  const isWidget = item.targetKind === 'widget' || item.targetKind === 'custom-widget';
  const primaryLabel = (() => {
    if (isBusy) return 'Working...';
    if (item.targetKind === 'theme') {
      if (item.isActiveTheme) return 'Active';
      return 'Apply';
    }
    if (item.targetKind === 'widget' && item.isOfficial) {
      return 'Add to IDE';
    }
    if (item.targetKind === 'custom-widget') {
      if (item.customWidgetDef) return 'Add to IDE';
      if (item.hasUpdate) return `Update v${item.latestVersion}`;
      if (item.isInstalled) return 'Add to IDE';
      return 'Install';
    }
    if (item.hasUpdate) return `Update v${item.latestVersion}`;
    if (item.isInstalled) {
      return item.targetKind === 'plugin' ? 'Run' : 'Add to IDE';
    }
    return 'Install';
  })();

  const isPrimaryApplied =
    (item.targetKind === 'theme' && item.isActiveTheme) || isBusy;

  return (
    <article
      className="group yuzu-atelier-card border flex flex-col justify-between cursor-pointer overflow-hidden"
      style={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: item.isActiveTheme || isComparing ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
      }}
      onClick={() => onSelect(item)}
    >
      <div className="p-4.5 flex flex-col gap-3.5 min-w-0">
        {/* Top Header Row */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-9 h-9 border flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-200 group-hover:scale-[1.03]"
              style={{
                backgroundColor:
                  item.isOfficial || item.featured
                    ? 'var(--yuzu-accent-soft)'
                    : 'var(--yuzu-surface-alt)',
                borderColor:
                  item.isOfficial || item.featured
                    ? 'color-mix(in srgb, var(--yuzu-accent) 28%, var(--yuzu-hairline))'
                    : 'var(--yuzu-hairline)',
                color:
                  item.isOfficial || item.featured
                    ? 'var(--yuzu-accent)'
                    : 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              {isTheme && item.themeDef ? (
                <Palette className="w-4 h-4" style={{ color: item.themeDef.colors.accent }} />
              ) : (
                <ExtensionIcon name={item.icon} iconUrl={item.iconUrl} alt={item.title} className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h3
                className="font-display text-[13.5px] font-semibold leading-snug truncate tracking-[-0.01em] transition-colors group-hover:text-[var(--yuzu-accent)]"
                style={{ color: 'var(--yuzu-text)' }}
              >
                {item.title}
              </h3>
              <p
                className="text-[11px] truncate tabular-nums mt-0.5"
                style={{ color: 'var(--yuzu-text-subtle)' }}
              >
                {formatKindLabel(item.targetKind)} · v{item.version} · {formatTrustLabel(item)}
              </p>
            </div>
          </div>

          <div
            className="flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onToggleCompare(item)}
              disabled={!isComparing && compareFull}
              className={`p-1.5 border cursor-pointer disabled:opacity-35 transition-all duration-150 ${
                isComparing
                  ? 'opacity-100'
                  : 'opacity-45 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100'
              }`}
              style={{
                backgroundColor: isComparing ? 'var(--yuzu-accent-soft)' : 'transparent',
                borderColor: isComparing ? 'var(--yuzu-accent)' : 'transparent',
                color: isComparing ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
              title={
                isComparing
                  ? 'Remove from comparison'
                  : compareFull
                  ? 'Up to 4 items can be compared'
                  : 'Compare item'
              }
              aria-label={`Compare ${item.title}`}
            >
              <GitCompare className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(item)}
              className={`p-1.5 border cursor-pointer transition-all duration-150 ${
                item.isFavorited
                  ? 'opacity-100'
                  : 'opacity-65 sm:opacity-40 sm:group-hover:opacity-100 focus-visible:opacity-100'
              }`}
              style={{
                backgroundColor: 'transparent',
                borderColor: 'transparent',
                color: item.isFavorited ? 'var(--yuzu-red)' : 'var(--yuzu-text-subtle)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
              title={item.isFavorited ? 'Remove from Favorites' : 'Save to Favorites'}
              aria-label={item.isFavorited ? `Unfavorite ${item.title}` : `Favorite ${item.title}`}
            >
              <Heart
                className="w-3.5 h-3.5"
                style={item.isFavorited ? { fill: 'var(--yuzu-red)' } : undefined}
              />
            </button>
          </div>
        </div>

        {/* Visual Mini Preview for Themes */}
        {isTheme && item.themeDef && (
          <div className="space-y-2">
            <div
              className="transition-transform duration-300 group-hover:scale-[1.01]"
              style={{
                boxShadow: '0 8px 20px -14px rgba(0, 0, 0, 0.25)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <MiniIdePreview colors={item.themeDef.colors} height="h-21" />
            </div>
            <div className="flex items-center gap-0.5">
              {[
                { label: 'Background', swatch: item.themeDef.colors.background },
                { label: 'Surface', swatch: item.themeDef.colors.surface },
                { label: 'Accent', swatch: item.themeDef.colors.accent },
                { label: 'Keyword', swatch: item.themeDef.colors.syntaxKeyword },
                { label: 'String', swatch: item.themeDef.colors.syntaxString },
                { label: 'Success', swatch: item.themeDef.colors.green },
              ].map(({ label, swatch }) => (
                <span
                  key={label}
                  title={`${label}: ${swatch}`}
                  className="h-2 flex-1 border transition-transform duration-150 hover:scale-y-150 origin-bottom"
                  style={{
                    backgroundColor: swatch,
                    borderColor: 'color-mix(in srgb, var(--yuzu-border) 65%, transparent)',
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Real IDE-Placed Panel Preview for Widgets & Custom Widgets */}
        {isWidget && (
          <div
            className="transition-transform duration-300 group-hover:scale-[1.01]"
            style={{
              boxShadow: '0 8px 20px -14px rgba(0, 0, 0, 0.22)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <MarketplaceWidgetIdePreview item={item} height={128} />
          </div>
        )}

        {/* Description */}
        <p
          className="text-xs leading-relaxed line-clamp-2 min-h-[2.25rem]"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          {item.description}
        </p>

        {recommendationReason && (
          <p
            className="text-[11px] truncate font-medium"
            style={{ color: 'var(--yuzu-accent)' }}
          >
            {recommendationReason}
          </p>
        )}

        {/* Quiet unboxed metadata strip */}
        <div
          className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
          style={{ color: 'var(--yuzu-text-subtle)' }}
        >
          <StarRatingInline
            averageRating={item.averageRating}
            reviewCount={item.reviewCount}
            compact
          />
          <div className="flex items-center gap-1.5 truncate">
            {item.installCount > 0 && <span>{item.installCount} installs</span>}
            {item.installCount > 0 && (item.likeCount > 0 || (isLikeable && onToggleLikeStoreItem)) && <span aria-hidden="true">·</span>}
            {isLikeable && onToggleLikeStoreItem ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLikeStoreItem(item);
                }}
                title="Like this item (public counter)"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors rounded-[var(--yuzu-control-radius)]"
                style={{
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-text-muted)',
                  backgroundColor: 'var(--yuzu-bg)',
                }}
              >
                <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                <span>{item.likeCount}</span>
              </button>
            ) : (
              item.likeCount > 0 && <span>{item.likeCount} likes</span>
            )}
            {!item.compatibility.compatible && (
              <span className="font-medium" style={{ color: 'var(--yuzu-red)' }}>
                Incompatible
              </span>
            )}
            {item.hasUpdate && (
              <span className="font-semibold" style={{ color: 'var(--yuzu-accent)' }}>
                Update ready
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Airy Footer Row */}
      <div
        className="mx-4.5 py-3 border-t flex items-center justify-between gap-2"
        style={{ borderColor: 'color-mix(in srgb, var(--yuzu-hairline) 75%, transparent)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1 text-xs">
          <AuthorInline
            author={item.author}
            authorUid={item.authorUid}
            authorHandle={item.authorHandle}
            authorPhotoUrl={item.authorPhotoUrl}
            isVerifiedAdmin={item.trustTier === 'verified-admin'}
            onOpenCreatorProfile={onOpenCreatorProfile}
            onStopPropagation
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isTheme && item.themeDef && onPreviewTheme && !item.isActiveTheme && (
            <button
              type="button"
              onClick={() => onPreviewTheme(item.themeDef!)}
              className="px-2.5 py-1 text-[11px] font-medium border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors whitespace-nowrap"
              style={{
                backgroundColor: 'transparent',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              Preview
            </button>
          )}
          <button
            type="button"
            disabled={isPrimaryApplied || !item.compatibility.compatible}
            onClick={() => onPrimaryAction(item)}
            className="px-3 py-1 text-[11px] font-semibold border cursor-pointer disabled:opacity-55 inline-flex items-center gap-1 transition-all duration-150 whitespace-nowrap hover:opacity-90"
            style={{
              backgroundColor:
                item.isActiveTheme || (item.isInstalled && !item.hasUpdate && !isTheme)
                  ? 'var(--yuzu-surface-alt)'
                  : 'var(--yuzu-accent)',
              borderColor:
                item.isActiveTheme || (item.isInstalled && !item.hasUpdate && !isTheme)
                  ? 'var(--yuzu-hairline)'
                  : 'var(--yuzu-accent)',
              color:
                item.isActiveTheme || (item.isInstalled && !item.hasUpdate && !isTheme)
                  ? 'var(--yuzu-text)'
                  : 'var(--yuzu-accent-text)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            {item.isActiveTheme ? (
              <Check className="w-3 h-3" />
            ) : item.isInstalled && !item.hasUpdate && !item.isOfficial && !isTheme ? (
              <CheckCircle2 className="w-3 h-3" style={{ color: 'var(--yuzu-green)' }} />
            ) : null}
            <span>{primaryLabel}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
