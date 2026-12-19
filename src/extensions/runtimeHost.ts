import {
  appendRuntimeLog,
  extStorageGet,
  extStorageKeys,
  extStorageRemove,
  extStorageSet,
  getExtensionPermissions,
} from './extensionDb';
import { getApiRequiredPermission, hasPermission } from './permissions';
import { evaluateConditionConfig } from './studioConverters';
import {
  ExtensionPermissionId,
  InstalledExtensionRecord,
  PluginFlowNode,
  PluginWorkflowDocument,
} from './types';

export interface ExtensionHostBridge {
  getCode: () => string;
  setCode: (nextCode: string) => void;
  getSelection: () => { from: number; to: number; text: string };
  insertText: (text: string) => void;
  listFiles: () => Array<{ id: string; name: string; updatedAt: number }>;
  getActiveFile: () => { id: string; name: string; content: string; updatedAt: number } | null;
  readFile: (idOrName: string) => string | null;
  writeFile: (idOrName: string, content: string) => void;
  createFile: (name: string, content?: string) => string;
  runActive: (stdinOverride?: string) => Promise<unknown>;
  compileOnly: () => Promise<unknown>;
  runTests: () => Promise<{ passed: number; total: number }>;
  getLastExecution: () => unknown;
  getThemeTokens: () => {
    themeId: string;
    name: string;
    tone: 'light' | 'dark' | 'colorful';
    colors: Record<string, string>;
  };
  notify: (kind: 'ok' | 'err' | 'warn', message: string) => void;
  registerCommand: (extensionId: string, commandId: string, title: string, handler: () => void | Promise<void>) => void;
  unregisterExtensionCommands: (extensionId: string) => void;
  emitWidgetPort: (widgetId: string, portId: string, payload: unknown) => void;
  updateWidgetMeta?: (widgetId: string, patch: { title?: string; state?: Record<string, unknown> }) => void;
  getWidgetState?: (widgetId: string) => Record<string, unknown>;
}

const PRIVATE_IP_RE = /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/;

export function isAllowedExtensionHttpsUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only https:// URLs are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Credentials in URL are not allowed.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    PRIVATE_IP_RE.test(host)
  ) {
    return { ok: false, reason: 'Loopback and private network targets are blocked.' };
  }
  return { ok: true, url: parsed };
}

export interface RpcExecutionOptions {
  extensionId: string;
  method: string;
  args: unknown[];
  widgetInstanceId?: string;
  grantedOverride?: ExtensionPermissionId[];
  bridge: ExtensionHostBridge;
  onRegisterLocalCommand?: (commandId: string, title: string) => void;
}

export async function executeExtensionRpcMethod({
  extensionId,
  method,
  args,
  widgetInstanceId,
  grantedOverride,
  bridge,
  onRegisterLocalCommand,
}: RpcExecutionOptions): Promise<unknown> {
  const startedAt = Date.now();
  const requiredPerm = getApiRequiredPermission(method);

  if (requiredPerm) {
    let granted: ExtensionPermissionId[];
    if (grantedOverride) {
      granted = grantedOverride;
    } else {
      const permRec = await getExtensionPermissions(extensionId);
      granted = permRec?.granted || [];
    }
    if (!hasPermission(granted, requiredPerm)) {
      const errMsg = `PERMISSION_DENIED: "${extensionId}" does not hold granted permission "${requiredPerm}" required for ${method}.`;
      await appendRuntimeLog({
        extensionId,
        level: 'error',
        message: errMsg,
        durationMs: Date.now() - startedAt,
      }).catch(() => undefined);
      throw new Error(errMsg);
    }
  }

  let result: unknown = null;

  switch (method) {
    case 'editor.getCode':
      result = bridge.getCode();
      break;
    case 'editor.setCode':
      bridge.setCode(String(args[0] ?? ''));
      result = true;
      break;
    case 'editor.getSelection':
      result = bridge.getSelection();
      break;
    case 'editor.insertText':
      bridge.insertText(String(args[0] ?? ''));
      result = true;
      break;
    case 'file.listFiles':
      result = bridge.listFiles();
      break;
    case 'file.getActiveFile':
      result = bridge.getActiveFile();
      break;
    case 'file.readFile':
      result = bridge.readFile(String(args[0] ?? ''));
      break;
    case 'file.writeFile':
      bridge.writeFile(String(args[0] ?? ''), String(args[1] ?? ''));
      result = true;
      break;
    case 'file.createFile':
      result = bridge.createFile(String(args[0] ?? 'untitled.cpp'), typeof args[1] === 'string' ? args[1] : '');
      break;
    case 'execution.run':
      result = await bridge.runActive(typeof args[0] === 'string' ? args[0] : undefined);
      break;
    case 'execution.compile':
      result = await bridge.compileOnly();
      break;
    case 'execution.runTests':
      result = await bridge.runTests();
      break;
    case 'execution.getLastResult':
      result = bridge.getLastExecution();
      break;
    case 'storage.get':
      result = await extStorageGet(extensionId, String(args[0] ?? ''));
      break;
    case 'storage.set':
      await extStorageSet(extensionId, String(args[0] ?? ''), args[1]);
      result = true;
      break;
    case 'storage.remove':
      await extStorageRemove(extensionId, String(args[0] ?? ''));
      result = true;
      break;
    case 'storage.keys':
      result = await extStorageKeys(extensionId);
      break;
    case 'notification.show': {
      const kind = args[0] === 'err' || args[0] === 'warn' ? args[0] : 'ok';
      bridge.notify(kind, String(args[1] ?? ''));
      result = true;
      break;
    }
    case 'theme.getCurrentTokens':
      result = bridge.getThemeTokens();
      break;
    case 'widget.setTitle':
      if (widgetInstanceId && bridge.updateWidgetMeta) {
        bridge.updateWidgetMeta(widgetInstanceId, { title: String(args[0] ?? '') });
      }
      result = true;
      break;
    case 'widget.setState':
      if (widgetInstanceId && bridge.updateWidgetMeta && args[0] && typeof args[0] === 'object') {
        bridge.updateWidgetMeta(widgetInstanceId, { state: args[0] as Record<string, unknown> });
      }
      result = true;
      break;
    case 'widget.getState':
      result = widgetInstanceId && bridge.getWidgetState ? bridge.getWidgetState(widgetInstanceId) : {};
      break;
    case 'widget.emitPort':
      if (widgetInstanceId) {
        bridge.emitWidgetPort(widgetInstanceId, String(args[0] ?? 'output'), args[1]);
      }
      result = true;
      break;
    case 'command.register': {
      const cmdId = String(args[0] ?? '');
      const cmdTitle = String(args[1] ?? cmdId);
      onRegisterLocalCommand?.(cmdId, cmdTitle);
      result = true;
      break;
    }
    case 'network.fetch': {
      const rawUrl = String(args[0] ?? '');
      const urlCheck = isAllowedExtensionHttpsUrl(rawUrl);
      if (!urlCheck.ok) {
        throw new Error(`NETWORK_BLOCKED: ${urlCheck.reason}`);
      }
      const reqOpts = (args[1] && typeof args[1] === 'object' ? args[1] : {}) as {
        method?: string;
        headers?: Record<string, string>;
        body?: string;
      };
      const { auth } = await import('../firebase');
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
      if (idToken) {
        const res = await fetch('/api/extensions/http-proxy', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            url: urlCheck.url.toString(),
            method: reqOpts.method || 'GET',
            headers: reqOpts.headers || {},
            body: reqOpts.body,
          }),
        });
        const data = (await res.json()) as { status?: number; ok?: boolean; body?: string; error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Proxy returned HTTP ${res.status}`);
        }
        result = { status: data.status ?? 200, ok: Boolean(data.ok), body: data.body ?? '' };
      } else {
        throw new Error('Sign in with a verified account to use sandboxed HTTPS proxy requests.');
      }
      break;
    }
    default:
      throw new Error(`Unknown extension RPC method "${method}".`);
  }

  await appendRuntimeLog({
    extensionId,
    level: 'api',
    message: `${method}()`,
    durationMs: Date.now() - startedAt,
  }).catch(() => undefined);

  return result;
}

/* ------------------------------------------------------------------ */
/* Declarative Plugin Workflow Executor (Node Graph Runtime)          */
/* ------------------------------------------------------------------ */

export interface WorkflowStepTrace {
  nodeId: string;
  title: string;
  kind: PluginFlowNode['kind'];
  status: 'ok' | 'skipped' | 'error';
  outputSummary: string;
  durationMs: number;
}

export interface WorkflowRunResult {
  ok: boolean;
  steps: WorkflowStepTrace[];
  outputs: Record<string, unknown>;
  error?: string;
  totalDurationMs: number;
}

export interface WorkflowRunOptions {
  sampleInput?: Record<string, unknown>;
  dryRun?: boolean;
  onStepStart?: (nodeId: string) => void;
}

export async function runPluginWorkflow(
  extensionId: string,
  workflow: PluginWorkflowDocument,
  bridge: ExtensionHostBridge,
  grantedOverride?: ExtensionPermissionId[],
  triggerNodeId?: string,
  options?: WorkflowRunOptions
): Promise<WorkflowRunResult> {
  const startedAt = Date.now();
  const steps: WorkflowStepTrace[] = [];
  const contextVars: Record<string, unknown> = { ...(options?.sampleInput || {}) };
  const dryRun = Boolean(options?.dryRun);

  const nodeMap = new Map(workflow.nodes.map((n) => [n.id, n]));
  const edgesBySource = new Map<string, Array<{ targetNodeId: string; sourcePort: string }>>();
  for (const edge of workflow.edges) {
    const arr = edgesBySource.get(edge.sourceNodeId) || [];
    arr.push({ targetNodeId: edge.targetNodeId, sourcePort: edge.sourcePort });
    edgesBySource.set(edge.sourceNodeId, arr);
  }

  const startNode =
    (triggerNodeId && nodeMap.get(triggerNodeId)) ||
    workflow.nodes.find((n) => n.category === 'trigger' && n.enabled !== false) ||
    workflow.nodes.find((n) => n.enabled !== false);

  if (!startNode) {
    return { ok: true, steps: [], outputs: contextVars, totalDurationMs: 0 };
  }

  const queue: PluginFlowNode[] = [startNode];
  const visitedCount = new Map<string, number>();
  const MAX_STEPS = 40;

  try {
    while (queue.length > 0 && steps.length < MAX_STEPS) {
      const node = queue.shift()!;
      if (node.enabled === false) continue;

      const visits = (visitedCount.get(node.id) || 0) + 1;
      if (visits > 5) {
        throw new Error(`Cycle guard stopped workflow at step "${node.title}".`);
      }
      visitedCount.set(node.id, visits);
      options?.onStepStart?.(node.id);

      const stepStart = Date.now();
      let branchPort = 'next';
      let summary = 'Executed';

      switch (node.kind) {
        case 'trigger.startup':
        case 'trigger.manual':
        case 'trigger.button-click':
        case 'trigger.editor-changed':
        case 'trigger.file-opened':
        case 'trigger.file-saved':
        case 'trigger.code-executed':
        case 'trigger.execution-completed':
        case 'trigger.widget-event': {
          summary = `Triggered (${node.title})`;
          break;
        }
        case 'api.get-editor-content': {
          const outKey = String(node.config.outputVar || 'code');
          if (dryRun && contextVars.code !== undefined) {
            contextVars[outKey] = contextVars.code;
            summary = `${outKey} (sample, ${String(contextVars[outKey]).length} chars)`;
          } else {
            const code = (await executeExtensionRpcMethod({
              extensionId,
              method: 'editor.getCode',
              args: [],
              grantedOverride,
              bridge,
            })) as string;
            contextVars[outKey] = code;
            summary = `${outKey} (${String(code || '').length} chars)`;
          }
          break;
        }
        case 'api.insert-text': {
          const rawText = String(node.config.text || '');
          const interpolated = rawText.replace(/\{\{(\w+)\}\}/g, (_, k) => String(contextVars[k] ?? ''));
          if (dryRun) {
            summary = `[Test Mode] Would insert ${interpolated.length} chars`;
          } else {
            await executeExtensionRpcMethod({
              extensionId,
              method: 'editor.insertText',
              args: [interpolated],
              grantedOverride,
              bridge,
            });
            summary = `Inserted ${interpolated.length} chars`;
          }
          break;
        }
        case 'api.get-active-file': {
          if (dryRun && contextVars.activeFile !== undefined) {
            summary = `Sample file: ${String((contextVars.activeFile as { name?: string })?.name || 'main.cpp')}`;
          } else {
            const file = await executeExtensionRpcMethod({
              extensionId,
              method: 'file.getActiveFile',
              args: [],
              grantedOverride,
              bridge,
            });
            contextVars.activeFile = file;
            summary = file && typeof file === 'object' && 'name' in file ? String((file as { name: string }).name) : 'null';
          }
          break;
        }
        case 'api.get-project-info': {
          if (dryRun && Array.isArray(contextVars.files)) {
            summary = `${contextVars.files.length} sample file(s)`;
          } else {
            const files = (await executeExtensionRpcMethod({
              extensionId,
              method: 'file.listFiles',
              args: [],
              grantedOverride,
              bridge,
            })) as unknown[];
            contextVars.files = files;
            summary = `${files.length} project file(s)`;
          }
          break;
        }
        case 'api.read-file': {
          const target = String(node.config.fileName || '');
          if (dryRun && contextVars.fileContent !== undefined) {
            summary = `[Test Mode] Read sample ${target}`;
          } else {
            const content = await executeExtensionRpcMethod({
              extensionId,
              method: 'file.readFile',
              args: [target],
              grantedOverride,
              bridge,
            });
            contextVars.fileContent = content;
            summary = content === null ? `Missing: ${target}` : `Read ${target}`;
          }
          break;
        }
        case 'api.write-file': {
          const target = String(node.config.fileName || 'output.txt');
          const rawContent = String(node.config.content || contextVars.transformed || '');
          const content = rawContent.replace(/\{\{(\w+)\}\}/g, (_, k) => String(contextVars[k] ?? ''));
          if (dryRun) {
            summary = `[Test Mode] Would write ${content.length} chars to ${target}`;
          } else {
            await executeExtensionRpcMethod({
              extensionId,
              method: 'file.writeFile',
              args: [target, content],
              grantedOverride,
              bridge,
            });
            summary = `Wrote ${target}`;
          }
          break;
        }
        case 'api.execute-code': {
          if (dryRun) {
            contextVars.executionResult = contextVars.executionResult || { statusDescription: 'Accepted', stdout: 'Sample output' };
            contextVars.executionStatus = String((contextVars.executionResult as { statusDescription?: string }).statusDescription || 'Accepted');
            summary = `[Test Mode] Simulated run (${contextVars.executionStatus})`;
          } else {
            const execRes = await executeExtensionRpcMethod({
              extensionId,
              method: 'execution.run',
              args: [],
              grantedOverride,
              bridge,
            });
            contextVars.executionResult = execRes;
            if (execRes && typeof execRes === 'object' && 'statusDescription' in execRes) {
              contextVars.executionStatus = String((execRes as { statusDescription?: unknown }).statusDescription || 'Finished');
            }
            summary = 'Execution finished';
          }
          break;
        }
        case 'api.get-execution-result': {
          if (dryRun && contextVars.executionResult !== undefined) {
            summary = '[Test Mode] Sample execution result loaded';
          } else {
            const res = await executeExtensionRpcMethod({
              extensionId,
              method: 'execution.getLastResult',
              args: [],
              grantedOverride,
              bridge,
            });
            contextVars.executionResult = res;
            summary = res ? 'Execution result loaded' : 'No previous run yet';
          }
          break;
        }
        case 'api.get-execution-status': {
          if (dryRun && contextVars.executionStatus !== undefined) {
            summary = `[Test Mode] Status: ${String(contextVars.executionStatus)}`;
          } else {
            const res = await executeExtensionRpcMethod({
              extensionId,
              method: 'execution.getLastResult',
              args: [],
              grantedOverride,
              bridge,
            });
            const status =
              res && typeof res === 'object' && 'statusDescription' in res
                ? String((res as { statusDescription?: unknown }).statusDescription || 'Unknown')
                : 'None';
            contextVars.executionStatus = status;
            summary = `Status: ${status}`;
          }
          break;
        }
        case 'api.open-panel': {
          const panelName = String(node.config.panelName || 'Output');
          if (dryRun) {
            summary = `[Test Mode] Would focus panel "${panelName}"`;
          } else {
            await executeExtensionRpcMethod({
              extensionId,
              method: 'notification.show',
              args: ['ok', `Open panel: ${panelName}`],
              grantedOverride,
              bridge,
            });
            summary = `Focused panel notice: ${panelName}`;
          }
          break;
        }
        case 'api.send-widget-event': {
          const portId = String(node.config.portId || 'output');
          const rawPayload = String(node.config.payload || '');
          const payload = rawPayload.replace(/\{\{(\w+)\}\}/g, (_, k) => String(contextVars[k] ?? ''));
          if (dryRun) {
            summary = `[Test Mode] Would emit "${portId}"`;
          } else {
            await executeExtensionRpcMethod({
              extensionId,
              method: 'widget.emitPort',
              args: [portId, payload || contextVars],
              grantedOverride,
              bridge,
            });
            summary = `Emitted event "${portId}"`;
          }
          break;
        }
        case 'api.show-notification':
        case 'output.notification': {
          const kind = node.config.kind === 'err' || node.config.kind === 'warn' ? node.config.kind : 'ok';
          const rawMsg = String(node.config.message || 'Workflow completed.');
          const interpolated = rawMsg.replace(/\{\{(\w+)\}\}/g, (_, k) => String(contextVars[k] ?? ''));
          if (dryRun) {
            summary = `[Test Mode] (${kind}) ${interpolated}`;
          } else {
            await executeExtensionRpcMethod({
              extensionId,
              method: 'notification.show',
              args: [kind, interpolated],
              grantedOverride,
              bridge,
            });
            summary = `Notified: ${interpolated}`;
          }
          break;
        }
        case 'logic.condition':
        case 'logic.if-else': {
          const evaluated = evaluateConditionConfig(node.config, contextVars);
          branchPort = evaluated.matched ? 'true' : 'false';
          contextVars.conditionResult = evaluated.matched;
          summary = evaluated.summary;
          break;
        }
        case 'logic.switch': {
          const key = String(node.config.field || 'value');
          branchPort = String(contextVars[key] ?? 'default');
          summary = `Switch -> ${branchPort}`;
          break;
        }
        case 'logic.delay': {
          const ms = dryRun ? Math.min(250, Math.max(0, Number(node.config.ms || 50))) : Math.min(2000, Math.max(0, Number(node.config.ms || 100)));
          await new Promise((r) => setTimeout(r, ms));
          summary = `Delayed ${ms}ms`;
          break;
        }
        case 'logic.loop': {
          summary = `Iterated ${Math.min(10, Math.max(1, Number(node.config.iterations || 1)))}x`;
          break;
        }
        case 'data.get-value': {
          const key = String(node.config.key || 'savedValue');
          const outKey = String(node.config.outputVar || 'storedValue');
          if (dryRun) {
            contextVars[outKey] = contextVars[outKey] ?? '(sample)';
            summary = `[Test Mode] Read ${key}`;
          } else {
            const val = await executeExtensionRpcMethod({
              extensionId,
              method: 'storage.get',
              args: [key],
              grantedOverride,
              bridge,
            });
            contextVars[outKey] = val;
            summary = `Loaded ${key}`;
          }
          break;
        }
        case 'data.set-value': {
          const key = String(node.config.key || 'savedValue');
          const rawVal = String(node.config.value || '');
          const interpolated = rawVal.replace(/\{\{(\w+)\}\}/g, (_, k) => String(contextVars[k] ?? ''));
          if (dryRun) {
            contextVars[key] = interpolated;
            summary = `[Test Mode] Would store ${key}=${interpolated.slice(0, 32)}`;
          } else {
            await executeExtensionRpcMethod({
              extensionId,
              method: 'storage.set',
              args: [key, interpolated],
              grantedOverride,
              bridge,
            });
            summary = `Saved ${key}`;
          }
          break;
        }
        case 'data.string':
        case 'data.number':
        case 'data.boolean':
        case 'data.object':
        case 'data.array': {
          const varName = String(node.config.varName || 'value');
          contextVars[varName] = node.config.value ?? '';
          summary = `${varName} = ${JSON.stringify(contextVars[varName])}`;
          break;
        }
        case 'data.transform': {
          const inputKey = String(node.config.inputVar || 'code');
          const op = String(node.config.transform || 'trim');
          const val = String(contextVars[inputKey] ?? '');
          const out =
            op === 'uppercase'
              ? val.toUpperCase()
              : op === 'lowercase'
              ? val.toLowerCase()
              : op === 'length'
              ? String(val.length)
              : val.trim();
          contextVars.transformed = out;
          summary = `Transform (${op}) -> ${out.slice(0, 40)}`;
          break;
        }
        case 'network.http-request': {
          const url = String(node.config.url || '');
          const method = String(node.config.method || 'GET');
          if (dryRun) {
            contextVars.httpResponse = { status: 200, ok: true, body: '{"simulated":true}' };
            summary = `[Test Mode] Simulated ${method} ${url || '(missing URL)'}`;
          } else {
            const res = await executeExtensionRpcMethod({
              extensionId,
              method: 'network.fetch',
              args: [url, { method }],
              grantedOverride,
              bridge,
            });
            contextVars.httpResponse = res;
            summary = `${method} ${url}`;
          }
          break;
        }
        case 'output.result-display':
          contextVars.finalResult = contextVars.transformed ?? contextVars.executionStatus ?? contextVars.code ?? contextVars;
          summary = `Result ready (${Object.keys(contextVars).length} vars)`;
          break;
        case 'output.widget-update':
          summary = `Widget update queued`;
          break;
      }

      steps.push({
        nodeId: node.id,
        title: node.title,
        kind: node.kind,
        status: 'ok',
        outputSummary: summary,
        durationMs: Date.now() - stepStart,
      });

      const outgoing = edgesBySource.get(node.id) || [];
      for (const edge of outgoing) {
        if (
          node.kind === 'logic.if-else' ||
          node.kind === 'logic.condition' ||
          node.kind === 'logic.switch'
        ) {
          if (edge.sourcePort === branchPort || edge.sourcePort === 'next') {
            const target = nodeMap.get(edge.targetNodeId);
            if (target) queue.push(target);
          }
        } else {
          const target = nodeMap.get(edge.targetNodeId);
          if (target) queue.push(target);
        }
      }
    }

    return {
      ok: true,
      steps,
      outputs: contextVars,
      totalDurationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Workflow execution failed.';
    steps.push({
      nodeId: 'error',
      title: 'Runtime Error',
      kind: 'output.result-display',
      status: 'error',
      outputSummary: message,
      durationMs: 0,
    });
    if (!dryRun) {
      await appendRuntimeLog({
        extensionId,
        level: 'error',
        message,
        durationMs: Date.now() - startedAt,
      }).catch(() => undefined);
    }
    return {
      ok: false,
      steps,
      outputs: contextVars,
      error: message,
      totalDurationMs: Date.now() - startedAt,
    };
  }
}

export interface ActivePluginRuntimeEntry {
  extension: InstalledExtensionRecord;
  registeredCommands: string[];
}
