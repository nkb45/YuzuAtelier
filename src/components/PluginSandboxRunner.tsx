import React, { useEffect, useMemo, useRef } from 'react';
import { appendRuntimeLog } from '../extensions/extensionDb';
import {
  executeExtensionRpcMethod,
  ExtensionHostBridge,
} from '../extensions/runtimeHost';
import { buildSandboxHostUrl, buildWidgetSandboxSrcdoc, SandboxThemeSnapshot } from '../extensions/sandboxFrame';
import type { ExtensionPermissionId, InstalledExtensionRecord } from '../extensions/types';

export interface PluginSandboxRunnerProps {
  extension: InstalledExtensionRecord;
  grantedPermissions: ExtensionPermissionId[];
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  reloadKey?: number;
}

export function PluginSandboxRunner({
  extension,
  grantedPermissions,
  bridge,
  theme,
  reloadKey = 0,
}: PluginSandboxRunnerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const localCommandIdsRef = useRef<Set<string>>(new Set());
  const pendingCommandsRef = useRef<
    Map<string, { resolve: (val: unknown) => void; reject: (err: Error) => void; timer: number }>
  >(new Map());

  const htmlSentRef = useRef(false);

  const instanceToken = useMemo(
    () => `plugin_${extension.id}_${reloadKey}_${Math.random().toString(36).slice(2, 8)}`,
    [extension.id, reloadKey]
  );

  const entryFile = extension.files?.[extension.manifest.entry]?.content || '';
  const cssFile = extension.files?.['styles.css']?.content || '';
  const allowNetwork = useMemo(
    () => grantedPermissions.includes('network.request'),
    [grantedPermissions]
  );
  const sandboxHostUrl = useMemo(
    () => buildSandboxHostUrl(instanceToken, allowNetwork),
    [instanceToken, allowNetwork]
  );

  const srcDoc = useMemo(
    () =>
      buildWidgetSandboxSrcdoc({
        extensionId: extension.id,
        instanceToken,
        manifest: extension.manifest,
        grantedPermissions,
        entryJs: entryFile,
        customCss: cssFile,
        theme,
        isPluginSandbox: true,
      }),
    [extension.id, extension.manifest, grantedPermissions, entryFile, cssFile, theme, instanceToken]
  );

  const frameKey = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < srcDoc.length; i += 1) {
      hash = (hash * 31 + srcDoc.charCodeAt(i)) | 0;
    }
    return `${instanceToken}_${hash}`;
  }, [instanceToken, srcDoc]);

  useEffect(() => {
    htmlSentRef.current = false;
  }, [frameKey]);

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
    const sendCommandToSandbox = (commandId: string): Promise<unknown> =>
      new Promise((resolve, reject) => {
        const win = iframeRef.current?.contentWindow;
        if (!win) {
          reject(new Error(`Plugin sandbox for "${extension.id}" is not mounted.`));
          return;
        }
        const cmdReqId = `pcmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const timer = window.setTimeout(() => {
          pendingCommandsRef.current.delete(cmdReqId);
          reject(new Error(`Plugin command "${commandId}" timed out.`));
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

    const onMessage = async (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const msg = event.data as Record<string, unknown> | null;
      if (!msg || msg.__yuzuExt !== true || msg.instanceToken !== instanceToken) return;

      if (msg.type === 'frame-host-ready') {
        sendHtmlToSandbox();
        return;
      }

      if (msg.type === 'ready') return;

      if (msg.type === 'log') {
        const level = msg.level === 'error' || msg.level === 'warn' ? msg.level : 'info';
        const text = String(msg.message || '');
        const detail = typeof msg.detail === 'string' ? msg.detail : undefined;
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
        try {
          const result = await executeExtensionRpcMethod({
            extensionId: extension.id,
            method,
            args,
            grantedOverride: grantedPermissions,
            bridge,
            onRegisterLocalCommand: (cmdId, cmdTitle) => {
              localCommandIdsRef.current.add(cmdId);
              const displayLabel = extension.manifest.displayName || extension.manifest.name;
              bridge.registerCommand(extension.id, cmdId, `${displayLabel} — ${cmdTitle}`, () => {
                void sendCommandToSandbox(cmdId).catch((err) => {
                  const errMsg = err instanceof Error ? err.message : 'Plugin command failed';
                  bridge.notify('err', errMsg);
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
          const errMsg = err instanceof Error ? err.message : 'Plugin RPC call failed';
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
        p.reject(new Error('Plugin sandbox unmounted.'));
      }
      pendingCommandsRef.current.clear();
      localCommandIdsRef.current.clear();
      bridge.unregisterExtensionCommands(extension.id);
    };
  }, [extension.id, extension.manifest.displayName, extension.manifest.name, instanceToken, frameKey, srcDoc, grantedPermissions, bridge]);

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

  return (
    <iframe
      key={frameKey}
      ref={iframeRef}
      title={`${extension.manifest.displayName} plugin runtime`}
      sandbox="allow-scripts"
      src={sandboxHostUrl}
      onLoad={sendHtmlToSandbox}
      aria-hidden="true"
      tabIndex={-1}
      className="hidden"
    />
  );
}
