import React, { useMemo, useState } from 'react';
import {
  ChevronUp,
  GripHorizontal,
  Maximize2,
  Monitor,
  RefreshCw,
  Settings2,
  Shield,
  Smartphone,
  Tablet,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { ExtensionHostBridge } from '../../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../../extensions/sandboxFrame';
import type {
  ExtensionDevProject,
  InstalledExtensionRecord,
  VisualBuilderDocument,
  WidgetBreakpointId,
} from '../../../extensions/types';
import { normalizeVisualDocument } from '../../../extensions/widgetStudioModel';
import { ExtensionSandboxWidget, SandboxTelemetrySnapshot } from '../../ExtensionSandboxWidget';
import { ExtensionIcon } from '../../IconResolver';

export interface PreviewConsoleLine {
  level: string;
  text: string;
  at: string;
}

type PreviewPresetId = 'ide-default' | 'compact' | 'standard' | 'wide' | 'tablet' | 'mobile' | 'fill';

interface PreviewWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  reloadKey: number;
  consoleLines: PreviewConsoleLine[];
  onReload: () => void;
  onLog: (level: 'info' | 'warn' | 'error', message: string, detail?: string) => void;
  onClearLogs: () => void;
}

export function PreviewWorkspace({
  project,
  visualDoc,
  bridge,
  theme,
  reloadKey,
  consoleLines,
  onReload,
  onLog,
  onClearLogs,
}: PreviewWorkspaceProps) {
  const normDoc = useMemo(() => normalizeVisualDocument(visualDoc), [visualDoc]);
  const defaultCols = project.manifest.widget?.defaultColSpan || 6;
  const defaultRows = project.manifest.widget?.defaultRowSpan || 6;
  const defaultW = Math.max(280, Math.min(820, Math.round(defaultCols * 70)));
  const defaultH = Math.max(240, Math.min(580, Math.round(defaultRows * 58)));

  const [preset, setPreset] = useState<PreviewPresetId>('ide-default');
  const [customSize, setCustomSize] = useState<{ w: number; h: number } | null>(null);
  const [rightTab, setRightTab] = useState<'telemetry' | 'console'>('telemetry');
  const [telemetry, setTelemetry] = useState<SandboxTelemetrySnapshot>({
    state: normDoc.initialState || {},
    variables: { local: {}, widget: {}, global: {} },
    dataSources: {},
  });

  const previewRecord: InstalledExtensionRecord = useMemo(
    () => ({
      id: project.manifest.id,
      kind: 'widget',
      manifest: project.manifest,
      files: project.files,
      visualWidget: normDoc,
      enabled: true,
      source: 'local-dev',
      installedVersion: project.manifest.version,
      installedAt: project.createdAt,
      updatedAt: project.updatedAt,
    }),
    [project, normDoc]
  );

  const presetSpec = useMemo<{ w: number | null; h: number | null; bp: WidgetBreakpointId }>(() => {
    switch (preset) {
      case 'compact':
        return { w: 300, h: 260, bp: 'mobile' };
      case 'standard':
        return { w: 420, h: 340, bp: 'desktop' };
      case 'wide':
        return { w: 680, h: 360, bp: 'desktop' };
      case 'tablet':
        return { w: 600, h: 460, bp: 'tablet' };
      case 'mobile':
        return { w: 360, h: 480, bp: 'mobile' };
      case 'fill':
        return { w: null, h: null, bp: 'desktop' };
      case 'ide-default':
      default:
        return {
          w: defaultW,
          h: defaultH,
          bp: defaultW <= 400 ? 'mobile' : defaultW <= 620 ? 'tablet' : 'desktop',
        };
    }
  }, [preset, defaultW, defaultH]);

  const activeW = customSize?.w ?? presetSpec.w;
  const activeH = customSize?.h ?? presetSpec.h;
  const forcedBp: WidgetBreakpointId =
    activeW !== null ? (activeW <= 400 ? 'mobile' : activeW <= 620 ? 'tablet' : 'desktop') : presetSpec.bp;

  const approxCols = activeW !== null ? Math.max(2, Math.round(activeW / 70)) : null;
  const approxRows = activeH !== null ? Math.max(2, Math.round(activeH / 58)) : null;

  const selectPreset = (next: PreviewPresetId) => {
    setPreset(next);
    setCustomSize(null);
  };

  const handleStartResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const frameEl = e.currentTarget.parentElement;
    if (!frameEl) return;
    const rect = frameEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = Math.round(rect.width);
    const startH = Math.round(rect.height);

    const onMove = (mv: MouseEvent) => {
      const nextW = Math.max(240, Math.min(1100, startW + (mv.clientX - startX)));
      const nextH = Math.max(180, Math.min(820, startH + (mv.clientY - startY)));
      setCustomSize({ w: nextW, h: nextH });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const frameStyle: React.CSSProperties =
    activeW === null && activeH === null
      ? { width: '100%', height: '100%', minHeight: 420 }
      : {
          width: activeW !== null ? `${activeW}px` : '100%',
          height: activeH !== null ? `${activeH}px` : '100%',
          maxWidth: '100%',
          minHeight: 180,
        };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
      {/* Top Preview Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {([
            { id: 'ide-default', label: `IDE Default (${defaultCols}×${defaultRows})`, icon: <Monitor className="w-3 h-3" aria-hidden="true" /> },
            { id: 'compact', label: 'Compact', icon: null },
            { id: 'standard', label: 'Standard', icon: null },
            { id: 'wide', label: 'Wide', icon: null },
            { id: 'tablet', label: 'Tablet', icon: <Tablet className="w-3 h-3" aria-hidden="true" /> },
            { id: 'mobile', label: 'Mobile', icon: <Smartphone className="w-3 h-3" aria-hidden="true" /> },
            { id: 'fill', label: 'Fill', icon: null },
          ] as Array<{ id: PreviewPresetId; label: string; icon: React.ReactNode }>).map((btn) => {
            const active = preset === btn.id && !customSize;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => selectPreset(btn.id)}
                className="px-2 py-1 border font-medium text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-surface)',
                  borderColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: active ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
                }}
              >
                {btn.icon}
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span
            className="px-2 py-1 border font-mono text-[10px] tabular-nums rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            {activeW !== null && activeH !== null
              ? `${activeW}×${activeH}px · ~${approxCols}×${approxRows}`
              : 'Fill Workspace'}
          </span>
          <span
            className="hidden sm:inline-flex px-2 py-1 border font-mono text-[10px] items-center gap-1 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <Shield className="w-3 h-3" aria-hidden="true" />
            {project.manifest.permissions.length} perm(s)
          </span>
          <button
            type="button"
            onClick={onReload}
            className="px-2.5 py-1 border font-medium flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span>Reload Runtime</span>
          </button>
        </div>
      </div>

      {/* Main Split: Authentic IDE Panel Frame + Live State/Console Drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div
          className="flex-1 min-w-0 min-h-0 overflow-auto p-5 flex flex-col items-center justify-start"
          style={{
            backgroundColor: 'var(--yuzu-bg)',
            backgroundImage:
              'radial-gradient(color-mix(in srgb, var(--yuzu-text) 12%, transparent) 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }}
        >
          {/* Authentic IDE Panel Chrome */}
          <div
            className="relative border overflow-hidden flex flex-col shrink-0"
            style={{
              ...frameStyle,
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-border-strong)',
              borderRadius: 'var(--yuzu-card-radius)',
              boxShadow: 'var(--yuzu-shadow)',
            }}
          >
            {/* Matching YuzuCode Workspace Panel Header */}
            <div
              className="px-2.5 h-8 border-b flex items-center justify-between gap-2 shrink-0 select-none"
              style={{
                backgroundColor: 'var(--yuzu-header-bg)',
                borderColor: 'var(--yuzu-hairline)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-45" style={{ color: 'var(--yuzu-text-muted)' }} aria-hidden="true" />
                <span className="w-4 h-4 shrink-0 overflow-hidden inline-flex items-center justify-center">
                  <ExtensionIcon
                    name={project.manifest.icon}
                    iconUrl={project.manifest.iconUrl}
                    alt=""
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--yuzu-accent)' }}
                  />
                </span>
                <span className="text-xs font-semibold truncate" style={{ color: 'var(--yuzu-text)' }}>
                  {project.manifest.displayName}
                </span>
                <span
                  className="hidden sm:inline text-[9px] font-mono px-1 py-0.5 border shrink-0"
                  style={{
                    borderColor: 'var(--yuzu-hairline)',
                    backgroundColor: 'var(--yuzu-surface)',
                    color: 'var(--yuzu-text-subtle)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  LIVE IDE PANEL
                </span>
              </div>
              <div
                className="flex items-center gap-1.5 shrink-0 opacity-50"
                style={{ color: 'var(--yuzu-text-muted)' }}
                aria-hidden="true"
              >
                <ChevronUp className="w-3 h-3" />
                <Maximize2 className="w-3 h-3" />
                <Settings2 className="w-3 h-3" />
                <X className="w-3 h-3" />
              </div>
            </div>

            {/* Real Production Sandbox Body */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <ExtensionSandboxWidget
                extension={previewRecord}
                grantedPermissions={project.manifest.permissions}
                bridge={bridge}
                theme={theme}
                reloadKey={reloadKey}
                forcedBreakpoint={forcedBp}
                onLog={onLog}
                onStateTelemetry={setTelemetry}
              />
            </div>

            {/* Drag-to-Resize Handle */}
            <div
              onMouseDown={handleStartResize}
              title="Drag to resize IDE panel preview"
              aria-label="Resize IDE panel preview"
              className="absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize flex items-end justify-end p-0.5"
            >
              <span
                className="w-2.5 h-2.5 border-r-2 border-b-2 block"
                style={{ borderColor: 'var(--yuzu-accent)' }}
              />
            </div>
          </div>

          <p className="mt-2.5 text-[10px] font-mono text-center" style={{ color: 'var(--yuzu-text-subtle)' }}>
            Drag the bottom-right amber handle to test how your widget reflows at any IDE panel size.
          </p>
        </div>

        {/* Right Telemetry & Logs Inspector */}
        <aside
          className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l flex flex-col shrink-0 overflow-hidden max-h-72 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div
            className="px-2.5 py-1.5 border-b flex items-center justify-between gap-1 shrink-0"
            style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRightTab('telemetry')}
                className="px-2 py-1 font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: rightTab === 'telemetry' ? 'var(--yuzu-active-tint)' : 'transparent',
                  color: rightTab === 'telemetry' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                }}
              >
                Live State Monitor
              </button>
              <button
                type="button"
                onClick={() => setRightTab('console')}
                className="px-2 py-1 font-medium flex items-center gap-1 cursor-pointer tabular-nums rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: rightTab === 'console' ? 'var(--yuzu-active-tint)' : 'transparent',
                  color: rightTab === 'console' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                }}
              >
                <Terminal className="w-3 h-3" aria-hidden="true" />
                <span>Console ({consoleLines.length})</span>
              </button>
            </div>
            {rightTab === 'console' && consoleLines.length > 0 && (
              <button
                type="button"
                onClick={onClearLogs}
                title="Clear console"
                className="p-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {rightTab === 'telemetry' ? (
              <>
                <div>
                  <div className="font-semibold text-[11px] uppercase tracking-wider mb-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Reactive State
                  </div>
                  <pre
                    className="p-2 border font-mono text-[11px] overflow-x-auto rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    {JSON.stringify(telemetry.state, null, 2)}
                  </pre>
                </div>

                <div>
                  <div className="font-semibold text-[11px] uppercase tracking-wider mb-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Scoped Variables
                  </div>
                  <pre
                    className="p-2 border font-mono text-[11px] overflow-x-auto rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    {JSON.stringify(telemetry.variables, null, 2)}
                  </pre>
                </div>

                <div>
                  <div className="font-semibold text-[11px] uppercase tracking-wider mb-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Data Sources (Hydrated)
                  </div>
                  <pre
                    className="p-2 border font-mono text-[11px] overflow-x-auto rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    {JSON.stringify(telemetry.dataSources, null, 2)}
                  </pre>
                </div>
              </>
            ) : consoleLines.length === 0 ? (
              <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                No sandbox console or error logs recorded yet. Interact with buttons or inputs in the live widget preview.
              </div>
            ) : (
              <div className="space-y-1 font-mono text-[11px]">
                {consoleLines.map((line, i) => (
                  <div
                    key={i}
                    className="p-1.5 border rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: line.level === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-hairline)',
                      color:
                        line.level === 'error'
                          ? 'var(--yuzu-red)'
                          : line.level === 'warn'
                          ? 'var(--yuzu-warning)'
                          : 'var(--yuzu-text)',
                    }}
                  >
                    <span className="opacity-60 mr-1.5">[{line.at}]</span>
                    <span className="break-all">{line.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
