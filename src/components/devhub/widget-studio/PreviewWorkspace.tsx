import React, { useMemo, useState } from 'react';
import { Monitor, RefreshCw, Shield, Smartphone, Tablet, Terminal, Trash2 } from 'lucide-react';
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

export interface PreviewConsoleLine {
  level: string;
  text: string;
  at: string;
}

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
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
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

  const forcedBp: WidgetBreakpointId = viewportMode;
  const frameStyle: React.CSSProperties =
    viewportMode === 'mobile'
      ? { width: '360px', maxWidth: '100%' }
      : viewportMode === 'tablet'
      ? { width: '600px', maxWidth: '100%' }
      : { width: '100%' };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
      {/* Top Preview Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewportMode('desktop')}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: viewportMode === 'desktop' ? 'var(--yuzu-accent)' : 'var(--yuzu-surface)',
              borderColor: viewportMode === 'desktop' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              color: viewportMode === 'desktop' ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
            }}
          >
            <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Desktop Fill</span>
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('tablet')}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: viewportMode === 'tablet' ? 'var(--yuzu-accent)' : 'var(--yuzu-surface)',
              borderColor: viewportMode === 'tablet' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              color: viewportMode === 'tablet' ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
            }}
          >
            <Tablet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tablet 600px</span>
          </button>
          <button
            type="button"
            onClick={() => setViewportMode('mobile')}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: viewportMode === 'mobile' ? 'var(--yuzu-accent)' : 'var(--yuzu-surface)',
              borderColor: viewportMode === 'mobile' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              color: viewportMode === 'mobile' ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
            }}
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mobile 360px</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="px-2 py-1 border font-mono text-[10px] flex items-center gap-1 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            <Shield className="w-3 h-3" aria-hidden="true" />
            {project.manifest.permissions.length} permission(s) granted in sandbox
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

      {/* Main Split: Real Production Sandbox Frame + Live State/Console Drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div
          className="flex-1 min-w-0 min-h-0 overflow-auto p-4 flex flex-col items-center"
          style={{ backgroundColor: 'var(--yuzu-bg)' }}
        >
          <div
            className="border shadow-sm overflow-hidden flex-1 min-h-[420px] h-full flex flex-col rounded-[var(--yuzu-card-radius)]"
            style={{
              ...frameStyle,
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-border-strong)',
            }}
          >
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
