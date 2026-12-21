import React, { useMemo, useState } from 'react';
import {
  ChevronUp,
  GripHorizontal,
  Maximize2,
  Monitor,
  RotateCcw,
  Settings2,
  Sliders,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import type { ExtensionHostBridge } from '../../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../../extensions/sandboxFrame';
import type {
  ExtensionDevProject,
  InstalledExtensionRecord,
  VisualBuilderDocument,
  VisualNode,
  VisualNodeResponsiveOverride,
  WidgetBreakpointId,
} from '../../../extensions/types';
import {
  normalizeVisualDocument,
  resolveNodeStyleForBreakpoint,
  resolveRootLayoutForBreakpoint,
} from '../../../extensions/widgetStudioModel';
import { ExtensionSandboxWidget } from '../../ExtensionSandboxWidget';
import { ExtensionIcon } from '../../IconResolver';
import { flattenVisualHierarchy, updateVisualNodeInTree } from '../visualTreeUtils';

interface ResponsiveWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  reloadKey: number;
  onCommitVisualDoc: (nextDoc: VisualBuilderDocument, recordUndo?: boolean) => void;
}

const BREAKPOINTS: Array<{
  id: WidgetBreakpointId;
  label: string;
  widthLabel: string;
  maxWidthPx: number | null;
  icon: React.ReactNode;
}> = [
  { id: 'desktop', label: 'Desktop', widthLabel: '100% Fill', maxWidthPx: null, icon: <Monitor className="w-3.5 h-3.5" /> },
  { id: 'tablet', label: 'Tablet', widthLabel: '620px', maxWidthPx: 620, icon: <Tablet className="w-3.5 h-3.5" /> },
  { id: 'mobile', label: 'Mobile', widthLabel: '360px', maxWidthPx: 360, icon: <Smartphone className="w-3.5 h-3.5" /> },
  { id: 'custom', label: 'Custom', widthLabel: 'Px Width', maxWidthPx: 420, icon: <Sliders className="w-3.5 h-3.5" /> },
];

export function ResponsiveWorkspace({
  project,
  visualDoc,
  bridge,
  theme,
  reloadKey,
  onCommitVisualDoc,
}: ResponsiveWorkspaceProps) {
  const normDoc = useMemo(() => normalizeVisualDocument(visualDoc), [visualDoc]);
  const [activeBp, setActiveBp] = useState<WidgetBreakpointId>(normDoc.responsiveConfig.activeBreakpoint || 'desktop');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(normDoc.nodes[0]?.id || null);

  const flatNodes = useMemo(() => flattenVisualHierarchy(normDoc.nodes), [normDoc.nodes]);
  const customWidthPx = normDoc.responsiveConfig.customWidthPx || 420;
  const resolvedRoot = useMemo(() => resolveRootLayoutForBreakpoint(normDoc, activeBp), [normDoc, activeBp]);
  const activeRootOv = normDoc.responsiveConfig.rootOverrides?.[activeBp] || {};

  const selectedNode = useMemo(
    () => flatNodes.find((item) => item.node.id === selectedNodeId)?.node || null,
    [flatNodes, selectedNodeId]
  );

  const activeNodeOverride: VisualNodeResponsiveOverride = useMemo(
    () => (selectedNode?.responsive?.[activeBp] ? { ...selectedNode.responsive[activeBp] } : {}),
    [selectedNode, activeBp]
  );

  const effectiveNodeStyle = useMemo(
    () => (selectedNode ? resolveNodeStyleForBreakpoint(selectedNode, activeBp) : {}),
    [selectedNode, activeBp]
  );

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

  const setBreakpoint = (bp: WidgetBreakpointId) => {
    setActiveBp(bp);
    onCommitVisualDoc(
      {
        ...normDoc,
        responsiveConfig: {
          ...normDoc.responsiveConfig,
          activeBreakpoint: bp,
        },
      },
      false
    );
  };

  const updateRootOverride = (patch: Partial<{ layout: VisualBuilderDocument['rootLayout']; columns: number; gap: string; padding: string }>) => {
    const prevAll = normDoc.responsiveConfig.rootOverrides || {};
    const prevBp = prevAll[activeBp] || {};
    onCommitVisualDoc({
      ...normDoc,
      responsiveConfig: {
        ...normDoc.responsiveConfig,
        rootOverrides: {
          ...prevAll,
          [activeBp]: { ...prevBp, ...patch },
        },
      },
    });
  };

  const resetRootOverride = () => {
    const prevAll = { ...(normDoc.responsiveConfig.rootOverrides || {}) };
    delete prevAll[activeBp];
    onCommitVisualDoc({
      ...normDoc,
      responsiveConfig: {
        ...normDoc.responsiveConfig,
        rootOverrides: prevAll,
      },
    });
  };

  const updateNodeOverride = (nodeId: string, patch: Partial<VisualNodeResponsiveOverride>) => {
    const nextNodes = updateVisualNodeInTree(normDoc.nodes, nodeId, (node: VisualNode) => {
      const prevResp = node.responsive || {};
      const prevBpOv = prevResp[activeBp] || {};
      return {
        ...node,
        responsive: {
          ...prevResp,
          [activeBp]: { ...prevBpOv, ...patch },
        },
      };
    });
    onCommitVisualDoc({ ...normDoc, nodes: nextNodes });
  };

  const resetNodeOverride = (nodeId: string) => {
    const nextNodes = updateVisualNodeInTree(normDoc.nodes, nodeId, (node: VisualNode) => {
      if (!node.responsive) return node;
      const nextResp = { ...node.responsive };
      delete nextResp[activeBp];
      return { ...node, responsive: nextResp };
    });
    onCommitVisualDoc({ ...normDoc, nodes: nextNodes });
  };

  const bpMeta = BREAKPOINTS.find((b) => b.id === activeBp) || BREAKPOINTS[0];
  const frameWidthStyle: React.CSSProperties =
    activeBp === 'custom'
      ? { width: `${Math.max(240, Math.min(1200, customWidthPx))}px`, maxWidth: '100%' }
      : bpMeta.maxWidthPx
      ? { width: `${bpMeta.maxWidthPx}px`, maxWidth: '100%' }
      : { width: '100%' };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
      {/* Breakpoint Bar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          {BREAKPOINTS.map((bp) => {
            const active = bp.id === activeBp;
            return (
              <button
                key={bp.id}
                type="button"
                onClick={() => setBreakpoint(bp.id)}
                className="px-2.5 py-1 border font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-surface)',
                  borderColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: active ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
                }}
              >
                {bp.icon}
                <span>{bp.label}</span>
                <span className="font-mono text-[10px] opacity-80 tabular-nums">
                  ({bp.id === 'custom' ? `${customWidthPx}px` : bp.widthLabel})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeBp === 'custom' && (
            <label className="flex items-center gap-1.5">
              <span style={{ color: 'var(--yuzu-text-muted)' }}>Width:</span>
              <input
                type="range"
                min={260}
                max={1024}
                value={customWidthPx}
                onChange={(e) =>
                  onCommitVisualDoc(
                    {
                      ...normDoc,
                      responsiveConfig: { ...normDoc.responsiveConfig, customWidthPx: Number(e.target.value) },
                    },
                    false
                  )
                }
                className="w-24"
              />
              <input
                type="number"
                min={240}
                max={1200}
                value={customWidthPx}
                onChange={(e) =>
                  onCommitVisualDoc(
                    {
                      ...normDoc,
                      responsiveConfig: {
                        ...normDoc.responsiveConfig,
                        customWidthPx: Math.max(240, Math.min(1200, Number(e.target.value) || 420)),
                      },
                    },
                    false
                  )
                }
                className="w-16 px-1.5 py-0.5 border font-mono tabular-nums rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
          )}
          <span className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
            Edits override only the selected breakpoint non-destructively
          </span>
        </div>
      </div>

      {/* Main Split: Scaled Viewport + Responsive Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Component List */}
        <aside
          className="w-full lg:w-60 border-b lg:border-b-0 lg:border-r p-2.5 overflow-y-auto shrink-0 max-h-48 lg:max-h-none space-y-2"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
            Components ({flatNodes.length})
          </div>
          {flatNodes.length === 0 ? (
            <div className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
              Add components in Design Editor first.
            </div>
          ) : (
            <div className="space-y-0.5">
              {flatNodes.map(({ node, depth }) => {
                const hasOv = Boolean(node.responsive?.[activeBp] && Object.keys(node.responsive[activeBp]!).length > 0);
                const isHidden = Boolean(node.responsive?.[activeBp]?.hidden);
                const isSel = selectedNodeId === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className="w-full px-2 py-1 text-left flex items-center justify-between gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      paddingLeft: `${8 + depth * 12}px`,
                      backgroundColor: isSel ? 'var(--yuzu-active-tint)' : 'transparent',
                      color: isSel ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                      opacity: isHidden ? 0.5 : 1,
                    }}
                  >
                    <span className="truncate">{node.label}</span>
                    <span className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                      {hasOv && <span style={{ color: 'var(--yuzu-accent)' }}>OV</span>}
                      {isHidden && <span style={{ color: 'var(--yuzu-red)' }}>HIDE</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Center: Live Responsive Frame */}
        <div
          className="flex-1 min-w-0 min-h-0 overflow-auto p-4 flex flex-col items-center justify-start"
          style={{ backgroundColor: 'var(--yuzu-bg)' }}
        >
          <div className="mb-2 flex items-center gap-2 text-[11px] font-mono" style={{ color: 'var(--yuzu-text-muted)' }}>
            <span>Viewport: {activeBp.toUpperCase()}</span>
            <span>·</span>
            <span>Effective Root: {resolvedRoot.layout}</span>
          </div>
          <div
            className="border shadow-sm overflow-hidden flex-1 min-h-[400px] h-full flex flex-col rounded-[var(--yuzu-card-radius)]"
            style={{
              ...frameWidthStyle,
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-border-strong)',
              boxShadow: 'var(--yuzu-shadow)',
            }}
          >
            <div
              className="px-2.5 h-7 border-b flex items-center justify-between gap-2 shrink-0 select-none"
              style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <GripHorizontal className="w-3 h-3 shrink-0 opacity-45" style={{ color: 'var(--yuzu-text-muted)' }} aria-hidden="true" />
                <span className="w-3.5 h-3.5 shrink-0 overflow-hidden inline-flex items-center justify-center">
                  <ExtensionIcon
                    name={project.manifest.icon}
                    iconUrl={project.manifest.iconUrl}
                    alt=""
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--yuzu-accent)' }}
                  />
                </span>
                <span className="text-[11px] font-semibold truncate">{project.manifest.displayName}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0 opacity-45" style={{ color: 'var(--yuzu-text-muted)' }} aria-hidden="true">
                <ChevronUp className="w-2.5 h-2.5" />
                <Maximize2 className="w-2.5 h-2.5" />
                <Settings2 className="w-2.5 h-2.5" />
                <X className="w-2.5 h-2.5" />
              </div>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <ExtensionSandboxWidget
                extension={previewRecord}
                grantedPermissions={project.manifest.permissions}
                bridge={bridge}
                theme={theme}
                reloadKey={reloadKey}
                forcedBreakpoint={activeBp}
              />
            </div>
          </div>
        </div>

        {/* Right: Breakpoint Override Inspector */}
        <aside
          className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l p-3 overflow-y-auto shrink-0 space-y-4 max-h-72 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          {/* Root Layout Override */}
          <div className="space-y-2 pb-3 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
                Root Layout ({activeBp})
              </span>
              {Object.keys(activeRootOv).length > 0 && (
                <button
                  type="button"
                  onClick={resetRootOverride}
                  className="px-1.5 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px]">Layout</span>
                <select
                  value={activeRootOv.layout || resolvedRoot.layout}
                  onChange={(e) =>
                    updateRootOverride({ layout: e.target.value as VisualBuilderDocument['rootLayout'] })
                  }
                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <option value="vstack">Vertical Stack</option>
                  <option value="hstack">Horizontal Stack</option>
                  <option value="grid">Grid</option>
                  <option value="flex">Flex Wrap</option>
                  <option value="stack">Stack (Legacy)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px]">Columns</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={activeRootOv.columns ?? resolvedRoot.columns ?? 2}
                  onChange={(e) => updateRootOverride({ columns: Math.max(1, Math.min(6, Number(e.target.value) || 2)) })}
                  className="w-full px-2 py-1 border font-mono tabular-nums rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px]">Gap</span>
                <input
                  type="text"
                  value={activeRootOv.gap ?? resolvedRoot.gap ?? ''}
                  placeholder="8px"
                  onChange={(e) => updateRootOverride({ gap: e.target.value })}
                  className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px]">Padding</span>
                <input
                  type="text"
                  value={activeRootOv.padding ?? resolvedRoot.padding ?? ''}
                  placeholder="10px"
                  onChange={(e) => updateRootOverride({ padding: e.target.value })}
                  className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
            </div>
          </div>

          {/* Selected Node Responsive Overrides */}
          {!selectedNode ? (
            <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
              Select a component on the left to configure its breakpoint overrides.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{selectedNode.label}</div>
                  <div className="font-mono text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {selectedNode.type} · {activeBp} overrides
                  </div>
                </div>
                {Object.keys(activeNodeOverride).length > 0 && (
                  <button
                    type="button"
                    onClick={() => resetNodeOverride(selectedNode.id)}
                    className="px-2 py-1 border text-[10px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Reset Node
                  </button>
                )}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(activeNodeOverride.hidden ?? effectiveNodeStyle.hidden)}
                  onChange={(e) => updateNodeOverride(selectedNode.id, { hidden: e.target.checked })}
                />
                <span>Hide on {activeBp}</span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px]">Width</span>
                  <input
                    type="text"
                    value={activeNodeOverride.width ?? ''}
                    placeholder={selectedNode.style.width || 'auto'}
                    onChange={(e) => updateNodeOverride(selectedNode.id, { width: e.target.value || undefined })}
                    className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Height</span>
                  <input
                    type="text"
                    value={activeNodeOverride.height ?? ''}
                    placeholder={selectedNode.style.height || 'auto'}
                    onChange={(e) => updateNodeOverride(selectedNode.id, { height: e.target.value || undefined })}
                    className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Padding</span>
                  <input
                    type="text"
                    value={activeNodeOverride.padding ?? ''}
                    placeholder={selectedNode.style.padding || '8px'}
                    onChange={(e) => updateNodeOverride(selectedNode.id, { padding: e.target.value || undefined })}
                    className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Gap</span>
                  <input
                    type="text"
                    value={activeNodeOverride.gap ?? ''}
                    placeholder={selectedNode.style.gap || '8px'}
                    onChange={(e) => updateNodeOverride(selectedNode.id, { gap: e.target.value || undefined })}
                    className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Direction</span>
                  <select
                    value={activeNodeOverride.direction ?? ''}
                    onChange={(e) =>
                      updateNodeOverride(selectedNode.id, {
                        direction: (e.target.value || undefined) as 'row' | 'column' | undefined,
                      })
                    }
                    className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <option value="">Inherit ({selectedNode.style.direction || 'column'})</option>
                    <option value="column">Vertical (column)</option>
                    <option value="row">Horizontal (row)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Grid Columns</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={activeNodeOverride.columns ?? ''}
                    placeholder={String(selectedNode.style.columns || 2)}
                    onChange={(e) =>
                      updateNodeOverride(selectedNode.id, {
                        columns: e.target.value ? Math.max(1, Math.min(6, Number(e.target.value))) : undefined,
                      })
                    }
                    className="w-full px-2 py-1 border font-mono tabular-nums rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Font Size</span>
                  <input
                    type="text"
                    value={activeNodeOverride.fontSize ?? ''}
                    placeholder={selectedNode.style.fontSize || '12px'}
                    onChange={(e) => updateNodeOverride(selectedNode.id, { fontSize: e.target.value || undefined })}
                    className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Image Size</span>
                  <input
                    type="text"
                    value={activeNodeOverride.imageSize ?? ''}
                    placeholder="auto"
                    onChange={(e) => updateNodeOverride(selectedNode.id, { imageSize: e.target.value || undefined })}
                    className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px]">Order</span>
                  <input
                    type="number"
                    value={activeNodeOverride.order ?? ''}
                    placeholder="0"
                    onChange={(e) =>
                      updateNodeOverride(selectedNode.id, {
                        order: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                    className="w-full px-2 py-1 border font-mono tabular-nums rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
