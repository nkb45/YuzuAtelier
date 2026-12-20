import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Database,
  Globe,
  Layers,
  Link2,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { executeExtensionRpcMethod, ExtensionHostBridge } from '../../../extensions/runtimeHost';
import type {
  DataTransformOp,
  DataTransformStep,
  ExtensionDevProject,
  VisualBuilderDocument,
  WidgetDataSourceDef,
  WidgetStateDef,
  WidgetVariableDef,
  WidgetVariableScope,
  WidgetVariableType,
} from '../../../extensions/types';
import {
  applyTransformPipeline,
  castVariableValue,
  normalizeVisualDocument,
} from '../../../extensions/widgetStudioModel';
import { flattenVisualHierarchy } from '../visualTreeUtils';

const VAR_TYPES: WidgetVariableType[] = [
  'string',
  'number',
  'integer',
  'boolean',
  'array',
  'object',
  'date',
  'null',
  'any',
];

const TRANSFORM_OPS: Array<{ op: DataTransformOp; label: string }> = [
  { op: 'get-property', label: 'Get Property (dot path)' },
  { op: 'filter', label: 'Filter Array' },
  { op: 'sort', label: 'Sort Array' },
  { op: 'map', label: 'Map Array Field' },
  { op: 'array-slice', label: 'Array Slice' },
  { op: 'array-length', label: 'Array / String Length' },
  { op: 'cast-string', label: 'Cast to String' },
  { op: 'cast-number', label: 'Cast to Number' },
  { op: 'cast-boolean', label: 'Cast to Boolean' },
  { op: 'json-parse', label: 'JSON Parse' },
  { op: 'json-stringify', label: 'JSON Stringify' },
  { op: 'join', label: 'Join Array to String' },
];

interface DataWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  bridge: ExtensionHostBridge;
  onCommitVisualDoc: (nextDoc: VisualBuilderDocument, recordUndo?: boolean) => void;
  onUpdateManifest: (updater: (m: ExtensionDevProject['manifest']) => ExtensionDevProject['manifest']) => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

export function DataWorkspace({
  project,
  visualDoc,
  bridge,
  onCommitVisualDoc,
  onUpdateManifest,
  onNotice,
}: DataWorkspaceProps) {
  const normDoc = useMemo(() => normalizeVisualDocument(visualDoc), [visualDoc]);
  const [subTab, setSubTab] = useState<'variables' | 'states' | 'sources' | 'bindings'>('variables');
  const [selectedVarId, setSelectedVarId] = useState<string | null>(normDoc.variables[0]?.id || null);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(normDoc.dataSources[0]?.id || null);
  const [testOutput, setTestOutput] = useState<{ raw: unknown; transformed: unknown; error?: string } | null>(null);
  const [testingDs, setTestingDs] = useState(false);

  const selectedVar = normDoc.variables.find((v) => v.id === selectedVarId) || null;
  const selectedSource = normDoc.dataSources.find((s) => s.id === selectedSourceId) || null;

  const commitVariables = (variables: WidgetVariableDef[]) => {
    onCommitVisualDoc({ ...normDoc, variables });
  };

  const commitStates = (states: WidgetStateDef[]) => {
    const initialState: Record<string, unknown> = {};
    for (const s of states) {
      initialState[s.key] = castVariableValue(s.initialValue, s.type);
    }
    onCommitVisualDoc({ ...normDoc, states, initialState });
  };

  const commitSources = (dataSources: WidgetDataSourceDef[]) => {
    onCommitVisualDoc({ ...normDoc, dataSources });
  };

  const handleAddVariable = () => {
    const idx = normDoc.variables.length + 1;
    const item: WidgetVariableDef = {
      id: `var_${Math.random().toString(36).slice(2, 7)}`,
      name: `customVar${idx}`,
      type: 'string',
      initialValue: '',
      description: '',
      scope: 'widget',
      readOnly: false,
      globalAccess: { readable: true, writable: false, allowedWidgetIds: [] },
    };
    commitVariables([...normDoc.variables, item]);
    setSelectedVarId(item.id);
  };

  const handleAddState = () => {
    const idx = normDoc.states.length + 1;
    const item: WidgetStateDef = {
      id: `st_${Math.random().toString(36).slice(2, 7)}`,
      key: `stateKey${idx}`,
      type: 'string',
      initialValue: '',
      persisted: false,
      emitChangeEvent: true,
      description: '',
    };
    commitStates([...normDoc.states, item]);
  };

  const handleAddDataSource = () => {
    const idx = normDoc.dataSources.length + 1;
    const item: WidgetDataSourceDef = {
      id: `ds_${Math.random().toString(36).slice(2, 7)}`,
      name: `dataSource${idx}`,
      kind: 'json',
      autoLoad: true,
      description: '',
      config: {
        jsonText: '[\n  { "id": 1, "name": "Graph Theory", "solved": true },\n  { "id": 2, "name": "Segment Tree", "solved": false }\n]',
        method: 'GET',
        url: 'https://api.github.com/zen',
      },
      transforms: [],
    };
    commitSources([...normDoc.dataSources, item]);
    setSelectedSourceId(item.id);
  };

  const handleTestDataSource = async (ds: WidgetDataSourceDef) => {
    setTestingDs(true);
    setTestOutput(null);
    try {
      let raw: unknown = null;
      if (ds.kind === 'json') {
        raw = JSON.parse(ds.config.jsonText || 'null');
      } else if (ds.kind === 'http') {
        const res = (await executeExtensionRpcMethod({
          extensionId: project.id,
          method: 'network.fetch',
          args: [
            ds.config.url || '',
            { method: ds.config.method || 'GET', headers: ds.config.headers || {}, body: ds.config.body },
          ],
          grantedOverride: project.manifest.permissions,
          bridge,
        })) as { status: number; ok: boolean; body: string };
        try {
          raw = JSON.parse(res.body);
        } catch {
          raw = res.body;
        }
      } else if (ds.kind === 'internal') {
        raw = bridge.getActiveFile();
      } else if (ds.kind === 'user-input') {
        raw = ds.config.fallbackValue ?? 'Sample user input';
      } else {
        raw = { source: ds.kind, ref: ds.config.sourceWidgetId || ds.config.pluginCommandId || 'live' };
      }

      const transformed = applyTransformPipeline(raw, ds.transforms);
      setTestOutput({ raw, transformed });
      onNotice('ok', `Tested Data Source "${ds.name}" successfully.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestOutput({ raw: ds.config.fallbackValue ?? null, transformed: ds.config.fallbackValue ?? null, error: msg });
      onNotice('err', msg);
    } finally {
      setTestingDs(false);
    }
  };

  const boundNodes = useMemo(() => {
    const flat = flattenVisualHierarchy(normDoc.nodes);
    return flat.filter(({ node }) => node.bindings && Object.keys(node.bindings).length > 0);
  }, [normDoc.nodes]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Sub-navigation */}
      <div
        className="px-3 py-1.5 border-b flex items-center justify-between gap-2 overflow-x-auto shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-1.5 shrink-0">
          {(
            [
              { id: 'variables', label: `Variables (${normDoc.variables.length})` },
              { id: 'states', label: `Widget State (${normDoc.states.length})` },
              { id: 'sources', label: `Data Sources & Transforms (${normDoc.dataSources.length})` },
              { id: 'bindings', label: `Bound UI Props (${boundNodes.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className="px-2.5 py-1 font-medium cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0 tabular-nums"
              style={{
                backgroundColor: subTab === t.id ? 'var(--yuzu-active-tint)' : 'transparent',
                color: subTab === t.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. VARIABLES */}
      {subTab === 'variables' && (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <div
            className="w-full md:w-72 border-b md:border-b-0 md:border-r p-3 space-y-2 overflow-y-auto shrink-0"
            style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                Variables
              </span>
              <button
                type="button"
                onClick={handleAddVariable}
                className="px-2 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                <Plus className="w-3 h-3" /> New Variable
              </button>
            </div>
            {normDoc.variables.length === 0 ? (
              <div className="text-[11px] p-3 border border-dashed" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                No variables declared yet. Add Local, Widget, or Global variables to bind across components and Behavior nodes.
              </div>
            ) : (
              normDoc.variables.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVarId(v.id)}
                  className="w-full p-2 border text-left rounded-[var(--yuzu-control-radius)] cursor-pointer"
                  style={{
                    backgroundColor: selectedVarId === v.id ? 'var(--yuzu-active-tint)' : 'var(--yuzu-surface)',
                    borderColor: selectedVarId === v.id ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold truncate">{v.name}</span>
                    <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                      {v.scope} · {v.type}
                    </span>
                  </div>
                  {v.description && (
                    <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {v.description}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="flex-1 min-w-0 p-4 overflow-y-auto">
            {!selectedVar ? (
              <div style={{ color: 'var(--yuzu-text-muted)' }}>Select or create a variable to edit its type, initial value, and scope permissions.</div>
            ) : (
              <div className="max-w-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-sm">Variable Settings</h3>
                  <button
                    type="button"
                    onClick={() => {
                      commitVariables(normDoc.variables.filter((v) => v.id !== selectedVar.id));
                      setSelectedVarId(null);
                    }}
                    className="px-2 py-1 border flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium">Variable Name</span>
                    <input
                      type="text"
                      value={selectedVar.name}
                      onChange={(e) =>
                        commitVariables(normDoc.variables.map((v) => (v.id === selectedVar.id ? { ...v, name: e.target.value } : v)))
                      }
                      className="w-full px-2 py-1.5 border font-mono rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Data Type</span>
                    <select
                      value={selectedVar.type}
                      onChange={(e) =>
                        commitVariables(
                          normDoc.variables.map((v) =>
                            v.id === selectedVar.id ? { ...v, type: e.target.value as WidgetVariableType } : v
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      {VAR_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Scope</span>
                    <select
                      value={selectedVar.scope}
                      onChange={(e) =>
                        commitVariables(
                          normDoc.variables.map((v) =>
                            v.id === selectedVar.id ? { ...v, scope: e.target.value as WidgetVariableScope } : v
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <option value="local">Local (Current flow / transient)</option>
                      <option value="widget">Widget (Shared inside this widget)</option>
                      <option value="global">Global (Cross-widget explicit publish)</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Initial Value</span>
                    <input
                      type="text"
                      value={typeof selectedVar.initialValue === 'object' ? JSON.stringify(selectedVar.initialValue) : String(selectedVar.initialValue ?? '')}
                      onChange={(e) =>
                        commitVariables(
                          normDoc.variables.map((v) =>
                            v.id === selectedVar.id ? { ...v, initialValue: castVariableValue(e.target.value, v.type) } : v
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 border font-mono rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-medium">Description</span>
                  <input
                    type="text"
                    value={selectedVar.description || ''}
                    onChange={(e) =>
                      commitVariables(normDoc.variables.map((v) => (v.id === selectedVar.id ? { ...v, description: e.target.value } : v)))
                    }
                    className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedVar.readOnly)}
                    onChange={(e) =>
                      commitVariables(normDoc.variables.map((v) => (v.id === selectedVar.id ? { ...v, readOnly: e.target.checked } : v)))
                    }
                  />
                  <span>Read-only constant (blocks Set Variable writes at runtime)</span>
                </label>

                {selectedVar.scope === 'global' && (
                  <div className="border p-3 space-y-2 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-accent)' }}>
                    <div className="font-semibold text-[11px]">Global Scope Access Control</div>
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedVar.globalAccess?.readable !== false}
                          onChange={(e) =>
                            commitVariables(
                              normDoc.variables.map((v) =>
                                v.id === selectedVar.id
                                  ? { ...v, globalAccess: { readable: e.target.checked, writable: Boolean(v.globalAccess?.writable), allowedWidgetIds: v.globalAccess?.allowedWidgetIds } }
                                  : v
                              )
                            )
                          }
                        />
                        <span>Readable by other widgets</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedVar.globalAccess?.writable)}
                          onChange={(e) =>
                            commitVariables(
                              normDoc.variables.map((v) =>
                                v.id === selectedVar.id
                                  ? { ...v, globalAccess: { readable: v.globalAccess?.readable !== false, writable: e.target.checked, allowedWidgetIds: v.globalAccess?.allowedWidgetIds } }
                                  : v
                              )
                            )
                          }
                        />
                        <span>Writable by other widgets</span>
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Allowed Widget IDs (comma-separated, leave blank for any installed widget)
                      </span>
                      <input
                        type="text"
                        placeholder="widget.yuzu.other"
                        value={(selectedVar.globalAccess?.allowedWidgetIds || []).join(', ')}
                        onChange={(e) => {
                          const list = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                          commitVariables(
                            normDoc.variables.map((v) =>
                              v.id === selectedVar.id
                                ? { ...v, globalAccess: { readable: v.globalAccess?.readable !== false, writable: Boolean(v.globalAccess?.writable), allowedWidgetIds: list } }
                                : v
                            )
                          );
                        }}
                        className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. WIDGET STATES */}
      {subTab === 'states' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 max-w-4xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm">Reactive Widget State Schema</h3>
              <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                State keys power reactive UI components, persistence via yuzu.storage, and On Value Changed triggers.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddState}
              className="px-2.5 py-1.5 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add State Key
            </button>
          </div>

          <div className="space-y-2">
            {normDoc.states.map((st) => (
              <div
                key={st.id}
                className="border p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <input
                  type="text"
                  value={st.key}
                  onChange={(e) => commitStates(normDoc.states.map((x) => (x.id === st.id ? { ...x, key: e.target.value } : x)))}
                  placeholder="stateKey"
                  className="sm:col-span-3 px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
                <select
                  value={st.type}
                  onChange={(e) =>
                    commitStates(normDoc.states.map((x) => (x.id === st.id ? { ...x, type: e.target.value as WidgetVariableType } : x)))
                  }
                  className="sm:col-span-2 px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  {VAR_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={typeof st.initialValue === 'object' ? JSON.stringify(st.initialValue) : String(st.initialValue ?? '')}
                  onChange={(e) =>
                    commitStates(normDoc.states.map((x) => (x.id === st.id ? { ...x, initialValue: castVariableValue(e.target.value, x.type) } : x)))
                  }
                  placeholder="Initial value"
                  className="sm:col-span-3 px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
                <label className="sm:col-span-2 flex items-center gap-1 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={Boolean(st.persisted)}
                    onChange={(e) => commitStates(normDoc.states.map((x) => (x.id === st.id ? { ...x, persisted: e.target.checked } : x)))}
                  />
                  <span>Persist</span>
                </label>
                <div className="sm:col-span-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => commitStates(normDoc.states.filter((x) => x.id !== st.id))}
                    className="p-1 hover:bg-[var(--yuzu-red-soft)] cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ color: 'var(--yuzu-red)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. DATA SOURCES & TRANSFORMATIONS */}
      {subTab === 'sources' && (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <div
            className="w-full md:w-72 border-b md:border-b-0 md:border-r p-3 space-y-2 overflow-y-auto shrink-0"
            style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                Data Sources
              </span>
              <button
                type="button"
                onClick={handleAddDataSource}
                className="px-2 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                <Plus className="w-3 h-3" /> Add Source
              </button>
            </div>
            {normDoc.dataSources.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => setSelectedSourceId(ds.id)}
                className="w-full p-2 border text-left rounded-[var(--yuzu-control-radius)] cursor-pointer"
                style={{
                  backgroundColor: selectedSourceId === ds.id ? 'var(--yuzu-active-tint)' : 'var(--yuzu-surface)',
                  borderColor: selectedSourceId === ds.id ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold truncate">{ds.name}</span>
                  <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                    {ds.kind}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="flex-1 min-w-0 p-4 overflow-y-auto space-y-4">
            {!selectedSource ? (
              <div style={{ color: 'var(--yuzu-text-muted)' }}>Select or add a Data Source to configure API endpoints, JSON payloads, and transformation steps.</div>
            ) : (
              <div className="max-w-3xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} />
                    <span className="font-display font-semibold text-sm">{selectedSource.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={testingDs}
                      onClick={() => void handleTestDataSource(selectedSource)}
                      className="px-2.5 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                    >
                      <Play className="w-3 h-3" /> {testingDs ? 'Testing...' : 'Test & Transform'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        commitSources(normDoc.dataSources.filter((s) => s.id !== selectedSource.id));
                        setSelectedSourceId(null);
                      }}
                      className="px-2 py-1 border cursor-pointer hover:bg-[var(--yuzu-red-soft)] rounded-[var(--yuzu-control-radius)]"
                      style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-red)' }}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium">Source Name (binding key)</span>
                    <input
                      type="text"
                      value={selectedSource.name}
                      onChange={(e) =>
                        commitSources(normDoc.dataSources.map((s) => (s.id === selectedSource.id ? { ...s, name: e.target.value } : s)))
                      }
                      className="w-full px-2 py-1.5 border font-mono rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium">Source Kind</span>
                    <select
                      value={selectedSource.kind}
                      onChange={(e) =>
                        commitSources(
                          normDoc.dataSources.map((s) =>
                            s.id === selectedSource.id ? { ...s, kind: e.target.value as WidgetDataSourceDef['kind'] } : s
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <option value="json">JSON Dataset</option>
                      <option value="http">HTTP API (HTTPS Proxy)</option>
                      <option value="internal">Internal IDE Context</option>
                      <option value="inter-widget">Inter-Widget Connection Port</option>
                      <option value="plugin">Plugin Output Link</option>
                      <option value="user-input">User Input Stream</option>
                    </select>
                  </label>
                </div>

                {selectedSource.kind === 'http' && (
                  <div className="border p-3 space-y-2.5 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                    {!project.manifest.permissions.includes('network.request') && (
                      <div className="p-2 border flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}>
                        <span className="flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          Requires manifest permission <strong className="font-mono">network.request</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateManifest((m) => ({ ...m, permissions: [...m.permissions, 'network.request'] }))}
                          className="px-2 py-0.5 border font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-red)' }}
                        >
                          Grant Permission
                        </button>
                      </div>
                    )}
                    <div className="grid grid-cols-4 gap-2">
                      <select
                        value={selectedSource.config.method || 'GET'}
                        onChange={(e) =>
                          commitSources(
                            normDoc.dataSources.map((s) =>
                              s.id === selectedSource.id
                                ? { ...s, config: { ...s.config, method: e.target.value as 'GET' | 'POST' | 'PUT' | 'DELETE' } }
                                : s
                            )
                          )
                        }
                        className="px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="DELETE">DELETE</option>
                      </select>
                      <input
                        type="text"
                        placeholder="https://api.example.com/data"
                        value={selectedSource.config.url || ''}
                        onChange={(e) =>
                          commitSources(
                            normDoc.dataSources.map((s) =>
                              s.id === selectedSource.id ? { ...s, config: { ...s.config, url: e.target.value } } : s
                            )
                          )
                        }
                        className="col-span-3 px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Requests run securely through YuzuCode&apos;s server-side HTTPS proxy. Never hardcode private API secrets in client headers.
                    </div>
                  </div>
                )}

                {selectedSource.kind === 'json' && (
                  <label className="block space-y-1">
                    <span className="font-medium">JSON Payload</span>
                    <textarea
                      rows={5}
                      value={selectedSource.config.jsonText || '[]'}
                      onChange={(e) =>
                        commitSources(
                          normDoc.dataSources.map((s) =>
                            s.id === selectedSource.id ? { ...s, config: { ...s.config, jsonText: e.target.value } } : s
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </label>
                )}

                {/* Transformation Pipeline */}
                <div className="border p-3 space-y-2 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Data Transformation Pipeline ({(selectedSource.transforms || []).length} steps)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const step: DataTransformStep = {
                          id: `tr_${Math.random().toString(36).slice(2, 7)}`,
                          op: 'filter',
                          enabled: true,
                          config: { field: '', operator: 'truthy', value: '' },
                        };
                        commitSources(
                          normDoc.dataSources.map((s) =>
                            s.id === selectedSource.id ? { ...s, transforms: [...(s.transforms || []), step] } : s
                          )
                        );
                      }}
                      className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                      style={{ borderColor: 'var(--yuzu-hairline)' }}
                    >
                      <Plus className="w-3 h-3" /> Add Transform
                    </button>
                  </div>

                  {(selectedSource.transforms || []).map((st, idx) => (
                    <div key={st.id} className="p-2 border grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                      <span className="sm:col-span-1 font-mono text-[10px]">#{idx + 1}</span>
                      <select
                        value={st.op}
                        onChange={(e) =>
                          commitSources(
                            normDoc.dataSources.map((s) =>
                              s.id === selectedSource.id
                                ? {
                                    ...s,
                                    transforms: (s.transforms || []).map((x) =>
                                      x.id === st.id ? { ...x, op: e.target.value as DataTransformOp } : x
                                    ),
                                  }
                                : s
                            )
                          )
                        }
                        className="sm:col-span-4 px-1.5 py-1 border text-[11px] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        {TRANSFORM_OPS.map((o) => (
                          <option key={o.op} value={o.op}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="path / field"
                        value={String(st.config.path ?? st.config.field ?? st.config.separator ?? '')}
                        onChange={(e) => {
                          const key = st.op === 'get-property' ? 'path' : st.op === 'join' ? 'separator' : 'field';
                          commitSources(
                            normDoc.dataSources.map((s) =>
                              s.id === selectedSource.id
                                ? {
                                    ...s,
                                    transforms: (s.transforms || []).map((x) =>
                                      x.id === st.id ? { ...x, config: { ...x.config, [key]: e.target.value } } : x
                                    ),
                                  }
                                : s
                            )
                          );
                        }}
                        className="sm:col-span-3 px-1.5 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                      <input
                        type="text"
                        placeholder="value / prefix"
                        value={String(st.config.value ?? st.config.prefix ?? '')}
                        onChange={(e) => {
                          const key = st.op === 'map' ? 'prefix' : 'value';
                          commitSources(
                            normDoc.dataSources.map((s) =>
                              s.id === selectedSource.id
                                ? {
                                    ...s,
                                    transforms: (s.transforms || []).map((x) =>
                                      x.id === st.id ? { ...x, config: { ...x.config, [key]: e.target.value } } : x
                                    ),
                                  }
                                : s
                            )
                          );
                        }}
                        className="sm:col-span-3 px-1.5 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          commitSources(
                            normDoc.dataSources.map((s) =>
                              s.id === selectedSource.id
                                ? { ...s, transforms: (s.transforms || []).filter((x) => x.id !== st.id) }
                                : s
                            )
                          )
                        }
                        className="sm:col-span-1 text-center cursor-pointer"
                        style={{ color: 'var(--yuzu-red)' }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {testOutput && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
                    <div className="border p-2.5 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="font-sans font-semibold text-[10px] uppercase mb-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                        Raw Output
                      </div>
                      <pre className="overflow-auto max-h-40 whitespace-pre-wrap">{JSON.stringify(testOutput.raw, null, 2)}</pre>
                    </div>
                    <div className="border p-2.5 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-accent)' }}>
                      <div className="font-sans font-semibold text-[10px] uppercase mb-1" style={{ color: 'var(--yuzu-accent)' }}>
                        Transformed Output
                      </div>
                      <pre className="overflow-auto max-h-40 whitespace-pre-wrap">{JSON.stringify(testOutput.transformed, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. BINDINGS MATRIX */}
      {subTab === 'bindings' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 max-w-4xl space-y-3">
          <h3 className="font-display font-semibold text-sm">Active Component Data Bindings</h3>
          {boundNodes.length === 0 ? (
            <div className="border p-6 text-center text-[11px]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
              No component properties bound yet. Select any component in the Design Editor and pick a State, Variable, or Data Source under Inspector → Data Binding.
            </div>
          ) : (
            <div className="space-y-2">
              {boundNodes.map(({ node }) =>
                Object.entries(node.bindings || {}).map(([propKey, spec]) => (
                  <div
                    key={`${node.id}-${propKey}`}
                    className="border p-2.5 flex items-center justify-between gap-2 rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <div className="flex items-center gap-2 font-mono text-[11px] min-w-0">
                      <span className="font-semibold">{node.label}</span>
                      <span style={{ color: 'var(--yuzu-text-muted)' }}>.{propKey}</span>
                      <ArrowRight className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-accent)' }} />
                      <span style={{ color: 'var(--yuzu-accent)' }}>
                        {spec.sourceKind}.{spec.refName}
                        {spec.path ? `.${spec.path}` : ''}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
