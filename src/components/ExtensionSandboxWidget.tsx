import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { appendRuntimeLog } from '../extensions/extensionDb';
import {
  executeExtensionRpcMethod,
  ExtensionHostBridge,
} from '../extensions/runtimeHost';
import { buildSandboxHostUrl, buildWidgetSandboxSrcdoc, SandboxThemeSnapshot } from '../extensions/sandboxFrame';
import type { ExtensionPermissionId, InstalledExtensionRecord, WidgetBreakpointId } from '../extensions/types';
import { NativeVisualWidgetRenderer } from './NativeVisualWidgetRenderer';

export interface SandboxTelemetrySnapshot {
  state: Record<string, unknown>;
  variables: {
    local: Record<string, unknown>;
    widget: Record<string, unknown>;
    global: Record<string, unknown>;
  };
  dataSources: Record<string, unknown>;
}

export interface ExtensionSandboxWidgetProps {
  extension: InstalledExtensionRecord;
  widgetInstanceId?: string;
  grantedPermissions?: ExtensionPermissionId[];
  initialState?: Record<string, unknown>;
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  reloadKey?: number;
  forcedBreakpoint?: WidgetBreakpointId;
  renderMode?: 'auto' | 'native' | 'sandbox';
  onLog?: (level: 'info' | 'warn' | 'error', message: string, detail?: string) => void;
  onStateTelemetry?: (snapshot: SandboxTelemetrySnapshot) => void;
}

export function ExtensionSandboxWidget({
  extension,
  widgetInstanceId,
  grantedPermissions,
  initialState,
  bridge,
  theme,
  reloadKey = 0,
  forcedBreakpoint,
  renderMode = 'auto',
  onLog,
  onStateTelemetry,
}: ExtensionSandboxWidgetProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [frameTimedOut, setFrameTimedOut] = useState(false);
  const [emptyPreview, setEmptyPreview] = useState(false);
  const [manualRetry, setManualRetry] = useState(0);
  const receivedFrameSignalRef = useRef(false);
  const htmlSentRef = useRef(false);

  const instanceToken = useMemo(
    () => `inst_${extension.id}_${widgetInstanceId || 'preview'}_${reloadKey}_${manualRetry}_${Math.random().toString(36).slice(2, 8)}`,
    [extension.id, widgetInstanceId, reloadKey, manualRetry]
  );

  const entryFile = extension.files?.[extension.manifest.entry]?.content || '';
  const cssFile = extension.files?.['styles.css']?.content || '';
  const allowNetwork = useMemo(() => {
    const perms = Array.isArray(grantedPermissions)
      ? grantedPermissions
      : extension.manifest.permissions || [];
    return perms.includes('network.request');
  }, [grantedPermissions, extension.manifest.permissions]);
  const sandboxHostUrl = useMemo(
    () => buildSandboxHostUrl(instanceToken, allowNetwork),
    [instanceToken, allowNetwork]
  );

  const resolvedTheme = useMemo<SandboxThemeSnapshot>(() => {
    const readVar = (name: string): string | undefined => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
      const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return val || undefined;
    };
    return {
      ...theme,
      accentSoft: theme.accentSoft ?? readVar('--yuzu-accent-soft'),
      textSubtle: theme.textSubtle ?? readVar('--yuzu-text-subtle'),
      headerBg: theme.headerBg ?? readVar('--yuzu-header-bg'),
      editorBg: theme.editorBg ?? readVar('--yuzu-editor-bg'),
      terminalBg: theme.terminalBg ?? readVar('--yuzu-terminal-bg'),
      terminalText: theme.terminalText ?? readVar('--yuzu-terminal-text'),
      controlRadius: theme.controlRadius ?? readVar('--yuzu-control-radius'),
      cardRadius: theme.cardRadius ?? readVar('--yuzu-card-radius'),
      borderStrong: theme.borderStrong ?? readVar('--yuzu-border-strong'),
      warning: theme.warning ?? readVar('--yuzu-warning'),
    };
  }, [theme]);

  const localCommandIdsRef = useRef<Set<string>>(new Set());
  const pendingCommandsRef = useRef<
    Map<string, { resolve: (val: unknown) => void; reject: (err: Error) => void; timer: number }>
  >(new Map());

  const srcDoc = useMemo(
    () =>
      buildWidgetSandboxSrcdoc({
        extensionId: extension.id,
        instanceToken,
        manifest: extension.manifest,
        grantedPermissions,
        visualDoc: extension.visualWidget,
        entryJs: entryFile,
        customCss: cssFile,
        initialState,
        theme: resolvedTheme,
        forcedBreakpoint,
      }),
    [extension.id, extension.manifest, grantedPermissions, extension.visualWidget, entryFile, cssFile, initialState, resolvedTheme, instanceToken, forcedBreakpoint]
  );

  const frameKey = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < srcDoc.length; i += 1) {
      hash = (hash * 31 + srcDoc.charCodeAt(i)) | 0;
    }
    return `${instanceToken}_${hash}`;
  }, [instanceToken, srcDoc]);

  useEffect(() => {
    setRuntimeError(null);
    setFrameTimedOut(false);
    setEmptyPreview(false);
    receivedFrameSignalRef.current = false;
    htmlSentRef.current = false;
    if (renderMode === 'native') return;
    const delayMs = renderMode === 'auto' ? 1800 : 3500;
    const timer = window.setTimeout(() => {
      if (!receivedFrameSignalRef.current) {
        setFrameTimedOut(true);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [frameKey, renderMode]);

  const sendHtmlToSandbox = () => {
    if (htmlSentRef.current) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    htmlSentRef.current = true;
    win.postMessage(
      {
        __yuzuHost: true,
        type: 'load-html',
        instanceToken,
        html: srcDoc,
      },
      '*'
    );
  };

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const msg = event.data as Record<string, unknown> | null;
      if (!msg) return;

      if (msg.__yuzuExt !== true || msg.instanceToken !== instanceToken) return;

      if (msg.type === 'frame-host-ready') {
        sendHtmlToSandbox();
        return;
      }

      receivedFrameSignalRef.current = true;
      setFrameTimedOut(false);

      if (msg.type === 'ready') {
        const nodeCount = typeof msg.nodeCount === 'number' ? msg.nodeCount : 0;
        const hasDomContent = Boolean(msg.hasDomContent);
        const settled = Boolean(msg.settled);
        if (settled) {
          setEmptyPreview(nodeCount === 0 && !hasDomContent);
        } else if (hasDomContent || nodeCount > 0) {
          setEmptyPreview(false);
        }
        return;
      }

      if (msg.type === 'state-telemetry') {
        onStateTelemetry?.({
          state: (msg.state as Record<string, unknown>) || {},
          variables: (msg.variables as SandboxTelemetrySnapshot['variables']) || { local: {}, widget: {}, global: {} },
          dataSources: (msg.dataSources as Record<string, unknown>) || {},
        });
        return;
      }

      if (msg.type === 'log') {
        const level = msg.level === 'error' || msg.level === 'warn' ? msg.level : 'info';
        const text = String(msg.message || '');
        const detail = typeof msg.detail === 'string' ? msg.detail : undefined;
        if (level === 'error') setRuntimeError(text);
        onLog?.(level, text, detail);
        void appendRuntimeLog({
          extensionId: extension.id,
          level,
          message: text,
          detail,
        }).catch(() => undefined);
        return;
      }

      if (msg.type === 'command-result') {
        const reqId = String(msg.reqId || '');
        const pending = pendingCommandsRef.current.get(reqId);
        if (!pending) return;
        window.clearTimeout(pending.timer);
        pendingCommandsRef.current.delete(reqId);
        if (typeof msg.error === 'string' && msg.error) {
          pending.reject(new Error(msg.error));
        } else {
          pending.resolve(msg.result);
        }
        return;
      }

      if (msg.type === 'rpc-call') {
        const reqId = String(msg.reqId || '');
        const method = String(msg.method || '');
        const args = Array.isArray(msg.args) ? msg.args : [];
        const sendCommandToSandbox = (commandId: string): Promise<unknown> =>
          new Promise((resolve, reject) => {
            const win = iframeRef.current?.contentWindow;
            if (!win) {
              reject(new Error('Extension sandbox is not mounted.'));
              return;
            }
            const cmdReqId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const timer = window.setTimeout(() => {
              pendingCommandsRef.current.delete(cmdReqId);
              reject(new Error(`Command "${commandId}" timed out.`));
            }, 10000);
            pendingCommandsRef.current.set(cmdReqId, { resolve, reject, timer });
            win.postMessage(
              {
                __yuzuHost: true,
                type: 'run-command',
                instanceToken,
                reqId: cmdReqId,
                commandId,
              },
              '*'
            );
          });

        try {
          const result = await executeExtensionRpcMethod({
            extensionId: extension.id,
            method,
            args,
            widgetInstanceId,
            grantedOverride: grantedPermissions,
            bridge,
            onRegisterLocalCommand: (cmdId, cmdTitle) => {
              localCommandIdsRef.current.add(cmdId);
              bridge.registerCommand(extension.id, cmdId, cmdTitle, () => {
                void sendCommandToSandbox(cmdId).catch((err) => {
                  const errText = err instanceof Error ? err.message : 'Command execution failed';
                  setRuntimeError(errText);
                });
              });
            },
            onExecuteCommand: async (cmdId) => {
              if (localCommandIdsRef.current.has(cmdId)) {
                return sendCommandToSandbox(cmdId);
              }
              if (bridge.executeCommand) {
                const ok = await bridge.executeCommand(extension.id, cmdId);
                if (ok) return true;
              }
              throw new Error(`Command "${cmdId}" is not registered.`);
            },
          });
          iframeRef.current?.contentWindow?.postMessage(
            {
              __yuzuHost: true,
              type: 'rpc-result',
              instanceToken,
              reqId,
              result,
            },
            '*'
          );
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : 'RPC call failed';
          setRuntimeError(errMsg);
          iframeRef.current?.contentWindow?.postMessage(
            {
              __yuzuHost: true,
              type: 'rpc-result',
              instanceToken,
              reqId,
              error: errMsg,
            },
            '*'
          );
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      for (const [, p] of pendingCommandsRef.current) {
        window.clearTimeout(p.timer);
        p.reject(new Error('Extension sandbox unmounted.'));
      }
      pendingCommandsRef.current.clear();
      const registered = Array.from(localCommandIdsRef.current);
      localCommandIdsRef.current.clear();
      for (const cmdId of registered) {
        bridge.unregisterCommand?.(extension.id, cmdId);
      }
    };
  }, [extension.id, instanceToken, frameKey, srcDoc, widgetInstanceId, grantedPermissions, bridge, onLog, onStateTelemetry]);

  useEffect(() => {
    const onIdeEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ eventName: string; payload: unknown }>).detail;
      if (!detail || !iframeRef.current?.contentWindow) return;
      iframeRef.current.contentWindow.postMessage(
        {
          __yuzuHost: true,
          type: 'host-event',
          instanceToken,
          eventName: detail.eventName,
          payload: detail.payload,
        },
        '*'
      );
    };
    window.addEventListener('yuzu-extension-host-event', onIdeEvent);
    return () => window.removeEventListener('yuzu-extension-host-event', onIdeEvent);
  }, [instanceToken]);

  if (!extension.enabled) {
    return (
      <div
        className="h-full w-full flex flex-col items-center justify-center p-4 text-center text-xs gap-1.5"
        style={{ color: 'var(--yuzu-text-muted)' }}
      >
        <AlertTriangle className="w-5 h-5 opacity-70" style={{ color: 'var(--yuzu-warning)' }} aria-hidden="true" />
        <div className="font-semibold">Extension Disabled</div>
        <div className="text-[11px]">Enable &ldquo;{extension.manifest.displayName}&rdquo; in Marketplace to resume.</div>
      </div>
    );
  }

  const showNativeFallback =
    renderMode === 'native' || (renderMode === 'auto' && frameTimedOut);
  const mountIframe = renderMode !== 'native';

  return (
    <div className="relative h-full w-full flex flex-col overflow-hidden">
      {runtimeError && !showNativeFallback && (
        <div
          className="px-2.5 py-1 border-b text-[11px] flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-red-soft)',
            borderColor: 'var(--yuzu-red)',
            color: 'var(--yuzu-red)',
          }}
        >
          <span className="truncate font-mono">{runtimeError}</span>
          <button
            type="button"
            onClick={() => setRuntimeError(null)}
            className="text-[10px] underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {frameTimedOut && renderMode === 'sandbox' && (
        <div
          className="px-2.5 py-1.5 border-b text-[11px] flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-accent-soft)',
            borderColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-text)',
          }}
        >
          <span className="truncate">
            Preview has not responded yet. If blocked by a browser extension or privacy shield, allow sandboxed previews for this site.
          </span>
          <button
            type="button"
            onClick={() => setManualRetry((n) => n + 1)}
            className="text-[10px] font-semibold underline shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
      {showNativeFallback && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <NativeVisualWidgetRenderer
              extension={extension}
              theme={resolvedTheme}
              initialState={initialState}
              allowNetwork={allowNetwork}
              forcedBreakpoint={forcedBreakpoint}
              bridge={bridge}
              onStateTelemetry={onStateTelemetry}
            />
          </div>
          {renderMode === 'auto' && (
            <div
              className="px-2.5 py-1 border-t text-[10px] flex items-center justify-between gap-2 shrink-0"
              style={{
                backgroundColor: 'var(--yuzu-surface-alt)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
              }}
            >
              <span className="truncate">
                Showing native preview (sandbox frame blocked or slow)
              </span>
              <button
                type="button"
                onClick={() => setManualRetry((n) => n + 1)}
                className="font-semibold underline shrink-0 cursor-pointer"
                style={{ color: 'var(--yuzu-accent)' }}
              >
                Retry Sandbox
              </button>
            </div>
          )}
        </div>
      )}
      {mountIframe && (
        <iframe
          key={frameKey}
          ref={iframeRef}
          title={`${extension.manifest.displayName} sandbox`}
          sandbox="allow-scripts"
          src={sandboxHostUrl}
          onLoad={sendHtmlToSandbox}
          className={
            showNativeFallback
              ? 'absolute w-px h-px opacity-0 pointer-events-none border-0 -left-full'
              : 'flex-1 w-full h-full border-0 bg-transparent'
          }
        />
      )}
      {!showNativeFallback && emptyPreview && !runtimeError && !frameTimedOut && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-xs gap-1 pointer-events-none"
          style={{ color: 'var(--yuzu-text-muted)' }}
        >
          <div className="font-semibold" style={{ color: 'var(--yuzu-text)' }}>
            No visual elements to preview
          </div>
          <div className="text-[11px] max-w-xs">
            This widget contains no visual layout nodes and did not render UI in the preview frame.
          </div>
        </div>
      )}
    </div>
  );
}
