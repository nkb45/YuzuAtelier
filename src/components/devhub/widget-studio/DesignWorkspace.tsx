import React, { useCallback, useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronRight,
  Clipboard,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Grid,
  GripHorizontal,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Sparkles,
  Star,
  Trash2,
  Ungroup,
  Unlock,
  Workflow,
  X,
  ZoomIn,
  ZoomOut,
  ChevronUp,
} from 'lucide-react';
import { ALL_EXTENSION_PERMISSION_IDS, getPermissionDescriptor } from '../../../extensions/permissions';
import type { ExtensionHostBridge } from '../../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../../extensions/sandboxFrame';
import { ExtensionSandboxWidget } from '../../ExtensionSandboxWidget';
import { ExtensionIcon, normalizeSafeIconUrl, SELECTABLE_ICONS } from '../../IconResolver';
import type {
  BehaviorNode,
  DataBindingSpec,
  ExtensionDevProject,
  ExtensionPermissionId,
  InstalledExtensionRecord,
  VisualBuilderDocument,
  VisualComponentGroup,
  VisualComponentType,
  VisualNode,
  VisualNodeStyle,
} from '../../../extensions/types';
import {
  canDropNodeIntoContainer,
  groupMultipleNodesIntoContainer,
  isContainerComponentType,
  normalizeVisualDocument,
  reparentVisualNode,
  ungroupContainerNode,
} from '../../../extensions/widgetStudioModel';
import {
  cloneVisualNodeWithNewIds,
  createDefaultVisualNode,
  findVisualNode,
  flattenVisualHierarchy,
  insertVisualNodeIntoTree,
  moveVisualNodeInList,
  removeVisualNodeFromTree,
  updateVisualNodeInTree,
  VISUAL_COMPONENT_LIBRARY,
} from '../visualTreeUtils';

const GROUPS: Array<'All' | VisualComponentGroup> = ['All', 'Basic', 'Input', 'Layout', 'Data', 'Interactive', 'Advanced', 'Media'];
const FAV_STORAGE_KEY = 'yuzucode_studio_fav_components_v1';

interface DesignWorkspaceProps {
  project: ExtensionDevProject;
  visualDoc: VisualBuilderDocument;
  selectedNodeIds: string[];
  onSelectNodeIds: (ids: string[]) => void;
  clipboardNode: VisualNode | null;
  onCopyNode: (node: VisualNode) => void;
  bridge?: ExtensionHostBridge;
  theme?: SandboxThemeSnapshot;
  reloadKey?: number;
  onCommitVisualDoc: (nextDoc: VisualBuilderDocument, recordUndo?: boolean) => void;
  onUpdateManifest: (updater: (m: ExtensionDevProject['manifest']) => ExtensionDevProject['manifest']) => void;
  onCreateBehaviorForComponent: (nodeId: string, triggerKind: 'onClick' | 'onInputChange') => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

export function DesignWorkspace({
  project,
  visualDoc,
  selectedNodeIds,
  onSelectNodeIds,
  clipboardNode,
  onCopyNode,
  bridge,
  theme,
  reloadKey = 0,
  onCommitVisualDoc,
  onUpdateManifest,
  onCreateBehaviorForComponent,
  onNotice,
}: DesignWorkspaceProps) {
  const normDoc = useMemo(() => normalizeVisualDocument(visualDoc), [visualDoc]);
  const [livePreviewOpen, setLivePreviewOpen] = useState(true);
  const [localReloadKey, setLocalReloadKey] = useState(0);

  const livePreviewRecord: InstalledExtensionRecord = useMemo(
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

  const interpState = useCallback(
    (raw?: string): string => {
      if (!raw) return '';
      const st = normDoc.initialState || {};
      return raw.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, k: string) => {
        const key = k.startsWith('state.') ? k.slice(6) : k;
        const val = st[key];
        return val === undefined || val === null ? '' : String(val);
      });
    },
    [normDoc.initialState]
  );
  const primaryId = selectedNodeIds[0] || null;
  const selectedNode = useMemo(
    () => (primaryId ? findVisualNode(normDoc.nodes, primaryId) : null),
    [normDoc.nodes, primaryId]
  );

  // Left panel state
  const [compSearch, setCompSearch] = useState('');
  const [compGroup, setCompGroup] = useState<'All' | VisualComponentGroup>('All');
  const [showFavOnly, setShowFavOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_STORAGE_KEY);
      return raw ? JSON.parse(raw) : ['text', 'button', 'vstack', 'input', 'statistic'];
    } catch {
      return ['text', 'button', 'vstack', 'input'];
    }
  });
  const [collapsedTreeIds, setCollapsedTreeIds] = useState<Set<string>>(new Set());

  // Canvas interaction state
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panMode, setPanMode] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [dragOverInfo, setDragOverInfo] = useState<{ targetId: string | null; valid: boolean; reason?: string } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null);

  // Right Inspector state
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'manifest'>('properties');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    content: true,
    layout: true,
    sizeSpacing: true,
    appearance: false,
    dataBinding: true,
    behavior: true,
  });

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const toggleFavorite = (type: string) => {
    const next = favorites.includes(type) ? favorites.filter((f) => f !== type) : [...favorites, type];
    setFavorites(next);
    try {
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const filteredLibrary = useMemo(() => {
    const q = compSearch.trim().toLowerCase();
    return VISUAL_COMPONENT_LIBRARY.filter((c) => {
      if (showFavOnly && !favorites.includes(c.type)) return false;
      if (compGroup !== 'All' && c.group !== compGroup) return false;
      if (!q) return true;
      return (
        c.label.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [compSearch, compGroup, showFavOnly, favorites]);

  const hierarchyItems = useMemo(() => flattenVisualHierarchy(normDoc.nodes), [normDoc.nodes]);

  const selectedIsContainer = Boolean(selectedNode && isContainerComponentType(selectedNode.type));

  const handleAddComponent = (type: VisualComponentType, targetContainerId?: string | null) => {
    if (targetContainerId) {
      const check = canDropNodeIntoContainer(normDoc.nodes, null, targetContainerId);
      if (!check.ok) {
        onNotice('err', check.reason || 'Invalid container target.');
        return;
      }
    }
    const newNode = createDefaultVisualNode(type);
    const nextNodes = insertVisualNodeIntoTree(normDoc.nodes, newNode, targetContainerId);
    onCommitVisualDoc({ ...normDoc, nodes: nextNodes });
    onSelectNodeIds([newNode.id]);
  };

  const updateSelectedNode = (updater: (n: VisualNode) => VisualNode) => {
    if (!primaryId) return;
    onCommitVisualDoc({
      ...normDoc,
      nodes: updateVisualNodeInTree(normDoc.nodes, primaryId, updater),
    });
  };

  const updateSelectedStyle = (patch: Partial<VisualNodeStyle>) => {
    if (selectedNodeIds.length === 0) return;
    let nextNodes = normDoc.nodes;
    for (const id of selectedNodeIds) {
      nextNodes = updateVisualNodeInTree(nextNodes, id, (n) => ({
        ...n,
        style: { ...n.style, ...patch },
      }));
    }
    onCommitVisualDoc({ ...normDoc, nodes: nextNodes });
  };

  const handleCanvasSelect = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setContextMenu(null);
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      const exists = selectedNodeIds.includes(nodeId);
      const next = exists ? selectedNodeIds.filter((x) => x !== nodeId) : [...selectedNodeIds, nodeId];
      onSelectNodeIds(next.length > 0 ? next : [nodeId]);
    } else {
      onSelectNodeIds([nodeId]);
    }
  };

  const handleDropOnTarget = (e: React.DragEvent, targetContainerId: string | null) => {
    e.stopPropagation();
    e.preventDefault();
    setDragOverInfo(null);

    const newType = e.dataTransfer.getData('application/x-yuzu-visual-comp') as VisualComponentType;
    const existingNodeId = e.dataTransfer.getData('application/x-yuzu-existing-node') || draggedNodeId;
    setDraggedNodeId(null);

    if (newType) {
      handleAddComponent(newType, targetContainerId);
      return;
    }

    if (existingNodeId) {
      const res = reparentVisualNode(normDoc.nodes, existingNodeId, targetContainerId);
      if (res.error) {
        onNotice('err', res.error);
        return;
      }
      onCommitVisualDoc({ ...normDoc, nodes: res.nodes });
      onSelectNodeIds([existingNodeId]);
    }
  };

  const handleDragOverTarget = (e: React.DragEvent, targetContainerId: string | null) => {
    const isPalette = e.dataTransfer.types.includes('application/x-yuzu-visual-comp');
    const isExisting = e.dataTransfer.types.includes('application/x-yuzu-existing-node') || Boolean(draggedNodeId);
    if (!isPalette && !isExisting) return;
    e.stopPropagation();
    e.preventDefault();
    const check = canDropNodeIntoContainer(normDoc.nodes, isExisting ? draggedNodeId : null, targetContainerId);
    setDragOverInfo({ targetId: targetContainerId, valid: check.ok, reason: check.reason });
  };

  const startResizeDrag = (e: React.MouseEvent, node: VisualNode, axis: 'x' | 'y' | 'both') => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const parentEl = (e.currentTarget as HTMLElement).parentElement;
    const rect = parentEl?.getBoundingClientRect();
    const startW = parseInt(node.style.width || '', 10) || (rect ? Math.round(rect.width / zoom) : 220);
    const startH = parseInt(node.style.height || '', 10) || (rect ? Math.round(rect.height / zoom) : 48);

    const onMove = (mv: MouseEvent) => {
      const dx = Math.round((mv.clientX - startX) / zoom);
      const dy = Math.round((mv.clientY - startY) / zoom);
      const snap = (val: number) => (snapToGrid ? Math.round(val / 4) * 4 : val);
      const nextPatch: Partial<VisualNodeStyle> = {};
      if (axis === 'x' || axis === 'both') nextPatch.width = `${Math.max(40, snap(startW + dx))}px`;
      if (axis === 'y' || axis === 'both') nextPatch.height = `${Math.max(24, snap(startH + dy))}px`;
      onCommitVisualDoc(
        {
          ...normDoc,
          nodes: updateVisualNodeInTree(normDoc.nodes, node.id, (n) => ({
            ...n,
            style: { ...n.style, ...nextPatch },
          })),
        },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderCanvasNodePreview = (node: VisualNode) => {
    const p = node.props;
    const isEditing = inlineEditId === node.id;

    if (isEditing) {
      return (
        <input
          autoFocus
          type="text"
          defaultValue={p.text || node.label}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => {
            onCommitVisualDoc({
              ...normDoc,
              nodes: updateVisualNodeInTree(normDoc.nodes, node.id, (n) => ({
                ...n,
                props: { ...n.props, text: e.target.value },
              })),
            });
            setInlineEditId(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="w-full px-1.5 py-0.5 border font-sans text-xs outline-none rounded-[var(--yuzu-control-radius)]"
          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-accent)' }}
        />
      );
    }

    switch (node.type) {
      case 'text':
        return (
          <div
            onDoubleClick={(e) => {
              e.stopPropagation();
              setInlineEditId(node.id);
            }}
            style={{ fontSize: node.style.fontSize || '13px', fontWeight: node.style.fontWeight || '600', textAlign: node.style.textAlign }}
            title="Double-click to edit text inline"
          >
            {interpState(p.text || node.label)}
          </div>
        );
      case 'button':
        return (
          <div
            onDoubleClick={(e) => {
              e.stopPropagation();
              setInlineEditId(node.id);
            }}
            className="inline-flex items-center justify-center px-3 py-1.5 border font-semibold text-xs rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: p.tone === 'accent' ? 'var(--yuzu-accent)' : 'var(--yuzu-surface-alt)',
              borderColor: p.tone === 'accent' ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              color: p.tone === 'accent' ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
            }}
          >
            {interpState(p.text || node.label)}
          </div>
        );
      case 'badge':
        return (
          <span
            onDoubleClick={(e) => {
              e.stopPropagation();
              setInlineEditId(node.id);
            }}
            className="inline-block px-2 py-0.5 border text-[10px] font-semibold rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: p.tone === 'green' ? 'var(--yuzu-green-soft)' : p.tone === 'red' ? 'var(--yuzu-red-soft)' : 'var(--yuzu-surface-alt)',
              borderColor: p.tone === 'accent' ? 'var(--yuzu-accent)' : p.tone === 'green' ? 'var(--yuzu-green)' : p.tone === 'red' ? 'var(--yuzu-red)' : 'var(--yuzu-hairline)',
              color: p.tone === 'accent' ? 'var(--yuzu-accent)' : p.tone === 'green' ? 'var(--yuzu-green)' : p.tone === 'red' ? 'var(--yuzu-red)' : 'var(--yuzu-text)',
            }}
          >
            {interpState(p.text || node.label)}
          </span>
        );
      case 'icon':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border text-[11px] rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface-alt)' }}>
            <ExtensionIcon name={p.iconName || 'Sparkles'} alt="" className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} />
            <span>{p.iconName || 'Sparkles'}</span>
          </span>
        );
      case 'divider':
        return <hr className="border-0 border-t my-1" style={{ borderColor: 'var(--yuzu-hairline)' }} />;
      case 'spacer':
        return (
          <div
            className="w-full border border-dashed text-[10px] flex items-center justify-center"
            style={{ height: p.spacerSize || node.style.height || '16px', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
          >
            Spacer ({p.spacerSize || node.style.height || '16px'})
          </div>
        );
      case 'input':
      case 'number-input':
      case 'date-input': {
        const stVal = p.stateKey ? normDoc.initialState?.[p.stateKey] : undefined;
        const shown = stVal !== undefined && stVal !== ''
          ? String(stVal)
          : p.placeholder || (node.type === 'date-input' ? p.dateValue || 'YYYY-MM-DD' : node.type === 'number-input' ? String(p.defaultValue ?? 0) : 'Text input...');
        return (
          <div
            className="w-full px-2.5 py-1.5 border text-xs rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: stVal !== undefined && stVal !== '' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)' }}
          >
            {shown}
          </div>
        );
      }
      case 'textarea':
        return (
          <div
            className="w-full px-2.5 py-2 border text-xs min-h-[48px] rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
          >
            {p.placeholder || String(p.defaultValue || 'Textarea...')}
          </div>
        );
      case 'select':
      case 'dropdown':
        return (
          <div
            className="w-full px-2.5 py-1.5 border text-xs flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text)' }}
          >
            <span>{(p.options && p.options[0]) || 'Default option'}</span>
            <ChevronDown className="w-3 h-3 opacity-60" aria-hidden="true" />
          </div>
        );
      case 'checkbox':
        return (
          <div className="flex items-center gap-2 text-xs">
            <span className="w-3.5 h-3.5 border inline-block rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-border-strong)', backgroundColor: p.defaultValue ? 'var(--yuzu-accent)' : 'var(--yuzu-bg)' }} />
            <span>{interpState(p.text || node.label)}</span>
          </div>
        );
      case 'toggle': {
        const on = Boolean(p.stateKey ? normDoc.initialState?.[p.stateKey] : p.defaultValue);
        return (
          <div className="inline-flex items-center gap-2 text-xs">
            <span className="w-7 h-4 rounded-full inline-flex items-center p-0.5" style={{ backgroundColor: on ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)', justifyContent: on ? 'flex-end' : 'flex-start' }}>
              <span className="w-3 h-3 rounded-full bg-white block" />
            </span>
            <span>{interpState(p.text || node.label)}</span>
          </div>
        );
      }
      case 'radio':
        return (
          <div className="space-y-1 text-xs">
            {(p.options || ['Option A', 'Option B']).slice(0, 4).map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full border inline-block" style={{ borderColor: idx === 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-border-strong)' }} />
                <span>{opt}</span>
              </div>
            ))}
          </div>
        );
      case 'slider':
        return (
          <div className="flex items-center gap-2 py-1">
            <div className="flex-1 h-1.5 relative" style={{ backgroundColor: 'var(--yuzu-hairline)' }}>
              <div className="h-full w-1/2" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
              <span className="w-3 h-3 rounded-full border-2 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-accent)' }} />
            </div>
            <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
              {String(p.defaultValue ?? 50)}
            </span>
          </div>
        );
      case 'progress': {
        const rawVal = p.stateKey && typeof normDoc.initialState?.[p.stateKey] === 'number'
          ? Number(normDoc.initialState[p.stateKey])
          : (p.progressValue ?? 50);
        const pct = Math.max(0, Math.min(100, Math.round((rawVal / (p.max || 100)) * 100)));
        return (
          <div className="w-full h-2 border overflow-hidden rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-bg)' }}>
            <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--yuzu-accent)' }} />
          </div>
        );
      }
      case 'statistic':
        return (
          <div className="p-2 border space-y-0.5 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}>
            <div className="text-[10px]" style={{ color: 'var(--yuzu-text-muted)' }}>{interpState(p.statLabel || node.label)}</div>
            <div className="font-display font-bold text-lg tabular-nums">{interpState(p.statValue || '0')}</div>
            {p.statDelta && <div className="text-[10px]" style={{ color: 'var(--yuzu-green)' }}>{interpState(p.statDelta)}</div>}
          </div>
        );
      case 'key-value':
        return (
          <div className="p-2 border space-y-1 text-xs rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}>
            {(p.pairs || [{ key: 'Key', value: 'Value' }]).map((pair, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--yuzu-text-muted)' }}>{pair.key}</span>
                <span className="font-semibold font-mono">{interpState(pair.value)}</span>
              </div>
            ))}
          </div>
        );
      case 'table': {
        const headers = p.headers || ['Col 1', 'Col 2'];
        const rows = p.rows || [['Item', 'Value']];
        return (
          <div className="border overflow-x-auto text-[11px] rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'var(--yuzu-surface-alt)' }}>
                  {headers.map((h, i) => (
                    <th key={i} className="px-2 py-1 text-left font-semibold border-b" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 5).map((row, ri) => (
                  <tr key={ri} className="border-t" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-bg)' }}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-2 py-1 font-mono">{interpState(String(cell))}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      case 'list':
        return (
          <ul className="pl-4 list-disc space-y-0.5 text-xs">
            {(p.items || ['First item', 'Second item']).slice(0, 5).map((it, idx) => (
              <li key={idx}>{interpState(String(it))}</li>
            ))}
          </ul>
        );
      case 'tabs':
        return (
          <div className="flex flex-wrap gap-1 border-b pb-1.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            {(p.tabsList || ['Tab 1', 'Tab 2']).map((t, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 text-[11px] font-medium border rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: idx === 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-surface-alt)',
                  borderColor: idx === 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  color: idx === 0 ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text)',
                }}
              >
                {t}
              </span>
            ))}
          </div>
        );
      case 'accordion':
        return (
          <div className="space-y-1 text-xs">
            {(p.accordionItems || [{ title: 'Section 1', body: 'Details...', open: true }]).slice(0, 3).map((sec, idx) => (
              <div key={idx} className="border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface-alt)' }}>
                <div className="px-2 py-1 font-medium">{sec.open ? '▾ ' : '▸ '}{sec.title}</div>
                {sec.open && <div className="px-2 pb-1.5 text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>{interpState(sec.body)}</div>}
              </div>
            ))}
          </div>
        );
      case 'modal':
        return (
          <div className="inline-flex items-center px-3 py-1.5 border text-xs font-medium rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}>
            {p.text || 'Open Dialog'}
          </div>
        );
      case 'code-display':
        return (
          <pre className="p-2 border font-mono text-[11px] overflow-x-auto m-0 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-editor-bg)', borderColor: 'var(--yuzu-hairline)' }}>
            {p.codeContent || '// Code snippet'}
          </pre>
        );
      case 'terminal':
        return (
          <pre className="p-2 border font-mono text-[11px] overflow-x-auto m-0 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-terminal-bg)', color: 'var(--yuzu-terminal-text)', borderColor: 'var(--yuzu-hairline)' }}>
            {(p.terminalLines || ['$ ready']).map(interpState).join('\n')}
          </pre>
        );
      case 'markdown':
        return (
          <div className="p-2 border text-xs whitespace-pre-wrap rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}>
            {interpState(p.markdownContent || 'Markdown content')}
          </div>
        );
      case 'file-explorer':
        return (
          <div className="p-2 border font-mono text-[11px] space-y-0.5 rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-surface-alt)', borderColor: 'var(--yuzu-hairline)' }}>
            {(p.explorerFiles || [{ name: 'main.cpp', kind: 'file', depth: 0 }]).map((f, idx) => (
              <div key={idx} style={{ paddingLeft: `${(f.depth || 0) * 12}px` }}>
                {f.kind === 'folder' ? '[dir] ' : ''}{f.name}
              </div>
            ))}
          </div>
        );
      case 'image':
        return p.src ? (
          <img src={p.src} alt={p.alt || node.label} className="max-w-full max-h-32 object-contain border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }} />
        ) : (
          <div className="p-3 border border-dashed text-[11px] text-center rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
            Image ({p.alt || 'No source set'})
          </div>
        );
      case 'chart': {
        const vals = p.chartValues || [25, 60, 40, 80];
        const maxV = Math.max(...vals, 1);
        return (
          <div className="flex items-end gap-1.5 h-12 pt-2">
            {vals.map((v, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-[2px]"
                style={{ height: `${Math.max(15, Math.round((v / maxV) * 100))}%`, backgroundColor: 'var(--yuzu-accent)' }}
              />
            ))}
          </div>
        );
      }
      default:
        return (
          <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
            {interpState(p.text) || p.placeholder || p.codeContent?.slice(0, 40) || p.markdownContent?.slice(0, 40) || `${node.type} component`}
          </div>
        );
    }
  };

  const renderCanvasNode = (node: VisualNode): React.ReactNode => {
    const isSel = selectedNodeIds.includes(node.id);
    const isCont = isContainerComponentType(node.type);
    const isDropTarget = dragOverInfo?.targetId === node.id;

    return (
      <div
        key={node.id}
        draggable={!node.locked && inlineEditId !== node.id}
        onDragStart={(e) => {
          e.stopPropagation();
          setDraggedNodeId(node.id);
          e.dataTransfer.setData('application/x-yuzu-existing-node', node.id);
        }}
        onDragEnd={() => {
          setDraggedNodeId(null);
          setDragOverInfo(null);
        }}
        onDragOver={(e) => handleDragOverTarget(e, node.id)}
        onDrop={(e) => handleDropOnTarget(e, node.id)}
        onClick={(e) => handleCanvasSelect(e, node.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSelectNodeIds([node.id]);
          setContextMenu({ nodeId: node.id, x: e.clientX, y: e.clientY });
        }}
        className="relative border p-2.5 transition-colors group rounded-[var(--yuzu-control-radius)]"
        style={{
          backgroundColor: node.style.backgroundColor || 'var(--yuzu-surface)',
          color: node.style.color || 'var(--yuzu-text)',
          borderColor: isDropTarget
            ? dragOverInfo?.valid
              ? 'var(--yuzu-green)'
              : 'var(--yuzu-red)'
            : isSel
            ? 'var(--yuzu-accent)'
            : node.style.borderColor || 'var(--yuzu-hairline)',
          borderStyle: isDropTarget ? 'dashed' : node.style.borderStyle || 'solid',
          borderWidth: node.style.borderWidth || '1px',
          borderRadius: node.style.borderRadius,
          width: node.style.width,
          height: node.style.height,
          padding: node.style.padding,
          margin: node.style.margin,
          opacity: node.style.hidden ? 0.45 : node.style.opacity ?? 1,
          flexGrow: node.style.flexGrow,
          order: node.style.order,
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono text-[10px] uppercase shrink-0" style={{ color: 'var(--yuzu-accent)' }}>
              {node.type}
            </span>
            <span className="font-medium text-[11px] truncate">{node.label}</span>
            {node.style.hidden && <EyeOff className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />}
            {node.locked && <Lock className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />}
            {node.bindings && Object.keys(node.bindings).length > 0 && (
              <span className="font-mono text-[9px] px-1 border rounded-[2px]" style={{ borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)' }}>
                bound
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCommitVisualDoc({ ...normDoc, nodes: moveVisualNodeInList(normDoc.nodes, node.id, -1) });
              }}
              title="Move backward"
              className="px-1 py-0.5 text-[10px] hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCommitVisualDoc({ ...normDoc, nodes: moveVisualNodeInList(normDoc.nodes, node.id, 1) });
              }}
              title="Move forward"
              className="px-1 py-0.5 text-[10px] hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const dup = cloneVisualNodeWithNewIds(node);
                onCommitVisualDoc({ ...normDoc, nodes: insertVisualNodeIntoTree(normDoc.nodes, dup, null) });
                onSelectNodeIds([dup.id]);
              }}
              title="Duplicate"
              className="p-0.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCommitVisualDoc({ ...normDoc, nodes: removeVisualNodeFromTree(normDoc.nodes, node.id) });
                onSelectNodeIds(selectedNodeIds.filter((x) => x !== node.id));
              }}
              title="Delete"
              className="p-0.5 hover:bg-[var(--yuzu-red-soft)] cursor-pointer"
              style={{ color: 'var(--yuzu-red)' }}
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {isCont ? (
          <div
            className="min-h-[44px] border border-dashed p-2 rounded-[var(--yuzu-control-radius)]"
            style={{
              borderColor: isDropTarget && dragOverInfo?.valid ? 'var(--yuzu-green)' : 'var(--yuzu-hairline)',
              backgroundColor: 'var(--yuzu-bg)',
              display: node.type === 'grid' ? 'grid' : 'flex',
              gridTemplateColumns: node.type === 'grid' ? `repeat(${node.style.columns || 2}, minmax(0, 1fr))` : undefined,
              flexDirection: node.type === 'hstack' ? 'row' : node.type === 'flex' ? (node.style.direction || 'row') : 'column',
              flexWrap: node.type === 'flex' || node.type === 'hstack' ? 'wrap' : undefined,
              gap: node.style.gap || '8px',
              alignItems: node.style.align,
              justifyContent: node.style.justify === 'between' ? 'space-between' : node.style.justify,
            }}
          >
            {node.type === 'tabs' && (
              <div className="flex items-center gap-1 pb-1 border-b w-full" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                {(node.props.tabsList || ['Tab 1', 'Tab 2']).map((t, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 text-[10px] border rounded-[2px]"
                    style={{
                      borderColor: i === 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      color: i === 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
            {(node.children || []).length === 0 ? (
              <div className="text-[10px] py-2 text-center w-full" style={{ color: 'var(--yuzu-text-subtle)' }}>
                Drop components inside {node.label}
              </div>
            ) : (
              (node.children || []).map((child) => renderCanvasNode(child))
            )}
          </div>
        ) : (
          renderCanvasNodePreview(node)
        )}

        {isDropTarget && !dragOverInfo?.valid && dragOverInfo?.reason && (
          <div
            className="mt-1 px-1.5 py-0.5 text-[10px] font-medium"
            style={{ backgroundColor: 'var(--yuzu-red-soft)', color: 'var(--yuzu-red)' }}
          >
            {dragOverInfo.reason}
          </div>
        )}

        {/* Interactive resize handle when selected */}
        {isSel && !node.locked && (
          <div
            onMouseDown={(e) => startResizeDrag(e, node, 'both')}
            title="Drag to resize width & height"
            className="absolute right-0 bottom-0 w-3 h-3 cursor-nwse-resize border-r-2 border-b-2"
            style={{ borderColor: 'var(--yuzu-accent)' }}
          />
        )}
      </div>
    );
  };

  const renderBindingPicker = (propKey: string, label: string) => {
    const current = selectedNode?.bindings?.[propKey];
    const vars = normDoc.variables;
    const states = normDoc.states;
    const sources = normDoc.dataSources;

    const currentVal = current ? `${current.sourceKind}:${current.refName}` : '';

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>{label}</span>
          {current && (
            <button
              type="button"
              onClick={() =>
                updateSelectedNode((n) => {
                  const nextB = { ...(n.bindings || {}) };
                  delete nextB[propKey];
                  return { ...n, bindings: nextB };
                })
              }
              className="text-[10px] underline cursor-pointer"
              style={{ color: 'var(--yuzu-red)' }}
            >
              Unbind
            </button>
          )}
        </div>
        <select
          value={currentVal}
          onChange={(e) => {
            const val = e.target.value;
            if (!val) {
              updateSelectedNode((n) => {
                const nextB = { ...(n.bindings || {}) };
                delete nextB[propKey];
                return { ...n, bindings: nextB };
              });
              return;
            }
            const [sourceKind, ...rest] = val.split(':');
            const refName = rest.join(':');
            const spec: DataBindingSpec = {
              sourceKind: sourceKind as DataBindingSpec['sourceKind'],
              refName,
              path: current?.path || '',
            };
            updateSelectedNode((n) => ({
              ...n,
              bindings: { ...(n.bindings || {}), [propKey]: spec },
            }));
          }}
          className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <option value="">(Static / Unbound)</option>
          {states.length > 0 && (
            <optgroup label="States">
              {states.map((s) => (
                <option key={s.id} value={`state:${s.key}`}>
                  state.{s.key} ({s.type})
                </option>
              ))}
            </optgroup>
          )}
          {vars.length > 0 && (
            <optgroup label="Variables">
              {vars.map((v) => (
                <option key={v.id} value={`variable:${v.name}`}>
                  var.{v.name} ({v.scope})
                </option>
              ))}
            </optgroup>
          )}
          {sources.length > 0 && (
            <optgroup label="Data Sources">
              {sources.map((ds) => (
                <option key={ds.id} value={`dataSource:${ds.name}`}>
                  ds.{ds.name} ({ds.kind})
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {current && (
          <input
            type="text"
            placeholder="Optional dot path e.g. user.name"
            value={current.path || ''}
            onChange={(e) =>
              updateSelectedNode((n) => ({
                ...n,
                bindings: {
                  ...(n.bindings || {}),
                  [propKey]: { ...(n.bindings?.[propKey] || current), path: e.target.value },
                },
              }))
            }
            className="w-full px-2 py-0.5 border font-mono text-[10px] rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          />
        )}
      </div>
    );
  };

  const eventBehaviorNodes: BehaviorNode[] = normDoc.behavior.nodes.filter((b) => b.category === 'event');

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* LEFT PANEL: Component Library + Layer Tree */}
      <aside
        className="w-full lg:w-68 border-b lg:border-b-0 lg:border-r flex flex-col shrink-0 overflow-hidden max-h-64 lg:max-h-none"
        style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        {/* Library Search & Categories */}
        <div className="p-2.5 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
              Components ({VISUAL_COMPONENT_LIBRARY.length})
            </span>
            <button
              type="button"
              onClick={() => setShowFavOnly((v) => !v)}
              title="Toggle favorites filter"
              className="px-1.5 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                borderColor: showFavOnly ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                color: showFavOnly ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
              }}
            >
              <Star className="w-3 h-3" aria-hidden="true" />
              <span>Favs</span>
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
            <input
              type="text"
              value={compSearch}
              onChange={(e) => setCompSearch(e.target.value)}
              placeholder="Filter components..."
              className="w-full pl-7 pr-2 py-1 border text-[11px] rounded-[var(--yuzu-control-radius)] outline-none"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {GROUPS.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setCompGroup(grp)}
                className="px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap shrink-0 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: compGroup === grp ? 'var(--yuzu-active-tint)' : 'transparent',
                  color: compGroup === grp ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                }}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        {/* Component Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
          {selectedIsContainer && selectedNode && (
            <div
              className="text-[10px] px-2 py-1 border"
              style={{ borderColor: 'var(--yuzu-accent)', backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-accent)' }}
            >
              Insert target: {selectedNode.label}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1">
            {filteredLibrary.map((item) => {
              const isFav = favorites.includes(item.type);
              return (
                <div
                  key={item.type}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-yuzu-visual-comp', item.type);
                  }}
                  title={item.description}
                  className="group/comp border flex items-center justify-between gap-1 px-1.5 py-1 hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <button
                    type="button"
                    onClick={() => handleAddComponent(item.type, selectedIsContainer ? selectedNode?.id : null)}
                    className="flex-1 min-w-0 text-left text-[11px] truncate cursor-pointer"
                  >
                    + {item.label}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(item.type);
                    }}
                    title={isFav ? 'Remove favorite' : 'Favorite component'}
                    className="opacity-40 group-hover/comp:opacity-100 cursor-pointer shrink-0"
                    style={{ color: isFav ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)', opacity: isFav ? 1 : undefined }}
                  >
                    <Star className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Interactive Layer Hierarchy Tree */}
          <div className="pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="font-semibold text-[11px] uppercase tracking-wider mb-1.5 flex items-center justify-between gap-1" style={{ color: 'var(--yuzu-text-muted)' }}>
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                Layers ({hierarchyItems.length})
              </span>
              <button
                type="button"
                onClick={() => handleAddComponent('vstack', null)}
                title="Add root Vertical Stack"
                className="p-0.5 hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            <div
              className="space-y-0.5"
              onDragOver={(e) => handleDragOverTarget(e, null)}
              onDrop={(e) => handleDropOnTarget(e, null)}
            >
              {hierarchyItems.map(({ node, depth, parentId }) => {
                if (parentId && collapsedTreeIds.has(parentId)) return null;
                const isSel = selectedNodeIds.includes(node.id);
                const hasKids = Boolean(node.children && node.children.length > 0);
                const isCollapsed = collapsedTreeIds.has(node.id);
                return (
                  <div
                    key={node.id}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDraggedNodeId(node.id);
                      e.dataTransfer.setData('application/x-yuzu-existing-node', node.id);
                    }}
                    onDragOver={(e) => handleDragOverTarget(e, isContainerComponentType(node.type) ? node.id : parentId)}
                    onDrop={(e) => handleDropOnTarget(e, isContainerComponentType(node.type) ? node.id : parentId)}
                    onClick={(e) => handleCanvasSelect(e, node.id)}
                    className="group/layer px-1.5 py-1 text-[11px] cursor-pointer rounded-[var(--yuzu-control-radius)] flex items-center justify-between gap-1"
                    style={{
                      paddingLeft: `${6 + depth * 12}px`,
                      backgroundColor: isSel ? 'var(--yuzu-active-tint)' : 'transparent',
                      color: isSel ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                    }}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      {hasKids ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCollapsedTreeIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(node.id)) next.delete(node.id);
                              else next.add(node.id);
                              return next;
                            });
                          }}
                          className="cursor-pointer shrink-0"
                        >
                          {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      ) : (
                        <span className="w-3 shrink-0" />
                      )}
                      <span className="truncate">{node.label}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCommitVisualDoc({
                            ...normDoc,
                            nodes: updateVisualNodeInTree(normDoc.nodes, node.id, (n) => ({
                              ...n,
                              style: { ...n.style, hidden: !n.style.hidden },
                            })),
                          });
                        }}
                        title={node.style.hidden ? 'Show' : 'Hide'}
                        className="opacity-0 group-hover/layer:opacity-100 cursor-pointer"
                        style={{ opacity: node.style.hidden ? 1 : undefined }}
                      >
                        {node.style.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                      <span className="text-[9px] font-mono opacity-60">{node.type}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* CENTER: Interactive Container Canvas */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {/* Canvas Toolbar */}
        <div
          className="px-3 py-1.5 border-b flex items-center justify-between gap-2 overflow-x-auto shrink-0"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-medium whitespace-nowrap" style={{ color: 'var(--yuzu-text-muted)' }}>Root:</span>
            <select
              value={normDoc.rootLayout}
              onChange={(e) =>
                onCommitVisualDoc({
                  ...normDoc,
                  rootLayout: e.target.value as VisualBuilderDocument['rootLayout'],
                })
              }
              className="px-2 py-0.5 border text-[11px] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <option value="vstack">Vertical Stack</option>
              <option value="hstack">Horizontal Stack</option>
              <option value="grid">2-Col Grid</option>
              <option value="flex">Flex Wrap</option>
              <option value="stack">Stack (v1)</option>
            </select>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              title="Zoom Out"
              className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              <ZoomOut className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="Reset Zoom 100%"
              className="px-1.5 py-0.5 border font-mono text-[10px] tabular-nums cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
              title="Zoom In"
              className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            >
              <ZoomIn className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle Canvas Grid"
              className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                borderColor: showGrid ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                backgroundColor: showGrid ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
              }}
            >
              <Grid className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSnapToGrid((s) => !s)}
              title="Snap Resize to 4px Grid"
              className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                borderColor: snapToGrid ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                backgroundColor: snapToGrid ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
              }}
            >
              <Magnet className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPanMode((p) => !p)}
              title="Toggle Canvas Pan Tool"
              className="px-1.5 py-0.5 border text-[10px] cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
              style={{
                borderColor: panMode ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                backgroundColor: panMode ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
              }}
            >
              {panMode ? 'Panning ON' : 'Select Tool'}
            </button>
            {(panOffset.x !== 0 || panOffset.y !== 0) && (
              <button
                type="button"
                onClick={() => setPanOffset({ x: 0, y: 0 })}
                className="px-1.5 py-0.5 border text-[10px] cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                Center
              </button>
            )}
          </div>

          {/* Selection Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {selectedNodeIds.length >= 1 && (
              <>
                <button
                  type="button"
                  onClick={() => updateSelectedStyle({ textAlign: 'left', align: 'start' })}
                  title="Align Left / Start"
                  className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <AlignLeft className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedStyle({ textAlign: 'center', align: 'center' })}
                  title="Align Center"
                  className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <AlignCenter className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedStyle({ textAlign: 'right', align: 'end' })}
                  title="Align Right / End"
                  className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <AlignRight className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCommitVisualDoc({
                      ...normDoc,
                      nodes: groupMultipleNodesIntoContainer(normDoc.nodes, selectedNodeIds, 'vstack'),
                    })
                  }
                  title="Group selection into Vertical Stack"
                  className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                  style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                >
                  <FolderPlus className="w-3 h-3" aria-hidden="true" />
                  <span>Group ({selectedNodeIds.length})</span>
                </button>
                {selectedIsContainer && selectedNode && (
                  <button
                    type="button"
                    onClick={() => {
                      onCommitVisualDoc({ ...normDoc, nodes: ungroupContainerNode(normDoc.nodes, selectedNode.id) });
                      onSelectNodeIds([]);
                    }}
                    title="Ungroup container children"
                    className="px-1.5 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                    style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                  >
                    <Ungroup className="w-3 h-3" aria-hidden="true" />
                    <span>Ungroup</span>
                  </button>
                )}
              </>
            )}
            {selectedNode && (
              <button
                type="button"
                onClick={() => {
                  onCopyNode(cloneVisualNodeWithNewIds(selectedNode));
                  onNotice('ok', `Copied ${selectedNode.label}`);
                }}
                title="Copy selected"
                className="p-1 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {clipboardNode && (
              <button
                type="button"
                onClick={() => {
                  const cloned = cloneVisualNodeWithNewIds(clipboardNode);
                  onCommitVisualDoc({
                    ...normDoc,
                    nodes: insertVisualNodeIntoTree(normDoc.nodes, cloned, selectedIsContainer ? selectedNode?.id : null),
                  });
                  onSelectNodeIds([cloned.id]);
                }}
                title="Paste copied component"
                className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              >
                <Clipboard className="w-3 h-3" aria-hidden="true" />
                <span>Paste</span>
              </button>
            )}
            {bridge && theme && (
              <button
                type="button"
                onClick={() => setLivePreviewOpen((v) => !v)}
                title="Toggle live sandboxed IDE panel preview below the canvas"
                className="px-2 py-0.5 border text-[10px] font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap shrink-0"
                style={{
                  borderColor: livePreviewOpen ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  backgroundColor: livePreviewOpen ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                  color: livePreviewOpen ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                }}
              >
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>Live IDE Preview</span>
              </button>
            )}
          </div>
        </div>

        {/* Canvas Viewport */}
        <div
          className="flex-1 min-h-0 overflow-auto p-6 relative"
          style={{
            backgroundColor: 'var(--yuzu-bg)',
            backgroundImage: showGrid
              ? 'radial-gradient(circle, var(--yuzu-hairline) 1px, transparent 1px)'
              : undefined,
            backgroundSize: showGrid ? '18px 18px' : undefined,
            cursor: panMode ? (isPanning ? 'grabbing' : 'grab') : 'default',
          }}
          onMouseDown={(e) => {
            setContextMenu(null);
            if (!panMode) return;
            setIsPanning(true);
            const sx = e.clientX - panOffset.x;
            const sy = e.clientY - panOffset.y;
            const mv = (me: MouseEvent) => setPanOffset({ x: me.clientX - sx, y: me.clientY - sy });
            const up = () => {
              setIsPanning(false);
              window.removeEventListener('mousemove', mv);
              window.removeEventListener('mouseup', up);
            };
            window.addEventListener('mousemove', mv);
            window.addEventListener('mouseup', up);
          }}
          onClick={() => {
            setContextMenu(null);
            onSelectNodeIds([]);
          }}
          onDragOver={(e) => handleDragOverTarget(e, null)}
          onDrop={(e) => handleDropOnTarget(e, null)}
        >
          <div
            className="mx-auto max-w-2xl border p-4 transition-transform origin-top rounded-[var(--yuzu-card-radius)]"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: dragOverInfo?.targetId === null ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
            }}
          >
            {normDoc.nodes.length === 0 ? (
              <div className="border border-dashed p-8 text-center space-y-3" style={{ borderColor: 'var(--yuzu-border-strong)' }}>
                <Sparkles className="w-6 h-6 mx-auto" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <div className="font-display font-semibold text-sm">Start Designing Your YuzuCode Widget</div>
                <p className="text-[11px] max-w-md mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Drag containers &amp; components from the left Component Library onto this canvas, or use the quick starter blocks below. Double-click text to edit inline.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddComponent('vstack', null);
                    }}
                    className="px-3 py-1 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    + Vertical Stack
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddComponent('text', null);
                    }}
                    className="px-3 py-1 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                    style={{ borderColor: 'var(--yuzu-hairline)' }}
                  >
                    + Text Heading
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddComponent('button', null);
                    }}
                    className="px-3 py-1 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                  >
                    + Action Button
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={
                  normDoc.rootLayout === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                    : normDoc.rootLayout === 'flex' || normDoc.rootLayout === 'hstack'
                    ? 'flex flex-wrap gap-2.5'
                    : 'flex flex-col gap-2'
                }
              >
                {normDoc.nodes.map((node) => renderCanvasNode(node))}
              </div>
            )}
          </div>

          {/* Floating Context Menu */}
          {contextMenu && (() => {
            const target = findVisualNode(normDoc.nodes, contextMenu.nodeId);
            if (!target) return null;
            const isC = isContainerComponentType(target.type);
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="fixed z-50 w-48 border shadow-lg py-1 text-[11px] rounded-[var(--yuzu-control-radius)]"
                style={{
                  left: Math.min(window.innerWidth - 200, contextMenu.x),
                  top: Math.min(window.innerHeight - 240, contextMenu.y),
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-hairline)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onCopyNode(cloneVisualNodeWithNewIds(target));
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                >
                  Copy Component
                </button>
                {clipboardNode && (
                  <button
                    type="button"
                    onClick={() => {
                      const dup = cloneVisualNodeWithNewIds(clipboardNode);
                      onCommitVisualDoc({
                        ...normDoc,
                        nodes: insertVisualNodeIntoTree(normDoc.nodes, dup, isC ? target.id : null),
                      });
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                  >
                    {isC ? 'Paste Inside Container' : 'Paste Component'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCommitVisualDoc({
                      ...normDoc,
                      nodes: groupMultipleNodesIntoContainer(normDoc.nodes, [target.id], 'vstack'),
                    });
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                >
                  Wrap in Stack Container
                </button>
                {isC && (
                  <button
                    type="button"
                    onClick={() => {
                      onCommitVisualDoc({ ...normDoc, nodes: ungroupContainerNode(normDoc.nodes, target.id) });
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                  >
                    Ungroup Container
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCommitVisualDoc({
                      ...normDoc,
                      nodes: updateVisualNodeInTree(normDoc.nodes, target.id, (n) => ({
                        ...n,
                        style: { ...n.style, hidden: !n.style.hidden },
                      })),
                    });
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
                >
                  {target.style.hidden ? 'Show Component' : 'Hide Component'}
                </button>
                <div className="my-1 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }} />
                <button
                  type="button"
                  onClick={() => {
                    onCommitVisualDoc({ ...normDoc, nodes: removeVisualNodeFromTree(normDoc.nodes, target.id) });
                    onSelectNodeIds([]);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[var(--yuzu-red-soft)] cursor-pointer"
                  style={{ color: 'var(--yuzu-red)' }}
                >
                  Delete
                </button>
              </div>
            );
          })()}
        </div>
        {/* Live Sandboxed IDE Panel Preview Pane */}
        {bridge && theme && livePreviewOpen && (
          <div
            className="border-t shrink-0 flex flex-col overflow-hidden"
            style={{
              height: 290,
              backgroundColor: 'var(--yuzu-bg)',
              borderColor: 'var(--yuzu-hairline)',
              backgroundImage:
                'radial-gradient(color-mix(in srgb, var(--yuzu-text) 11%, transparent) 1px, transparent 1px)',
              backgroundSize: '14px 14px',
            }}
          >
            <div
              className="px-3 py-1 border-b flex items-center justify-between gap-2 shrink-0 text-[11px]"
              style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span className="font-semibold truncate">Live IDE Sandbox Preview</span>
                <span className="hidden sm:inline text-[10px] font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  {project.manifest.widget?.defaultColSpan || 6}×{project.manifest.widget?.defaultRowSpan || 6} panel
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setLocalReloadKey((k) => k + 1)}
                  title="Reload live sandbox preview"
                  className="px-1.5 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <RefreshCw className="w-2.5 h-2.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                  <span>Reload</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLivePreviewOpen(false)}
                  title="Hide live preview"
                  className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 p-3 flex justify-center overflow-auto">
              <div
                className="border overflow-hidden flex flex-col w-full max-w-[460px] h-full min-h-[200px]"
                style={{
                  backgroundColor: 'var(--yuzu-surface)',
                  borderColor: 'var(--yuzu-border-strong)',
                  borderRadius: 'var(--yuzu-card-radius)',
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
                    extension={livePreviewRecord}
                    grantedPermissions={project.manifest.permissions}
                    bridge={bridge}
                    theme={theme}
                    reloadKey={reloadKey + localReloadKey}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: Context-Aware Property Inspector & Manifest */}
      <aside
        className="w-full lg:w-76 border-t lg:border-t-0 lg:border-l flex flex-col shrink-0 overflow-hidden max-h-80 lg:max-h-none"
        style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div
          className="px-2.5 py-1.5 border-b flex items-center gap-1 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            onClick={() => setInspectorTab('properties')}
            className="px-2 py-1 font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: inspectorTab === 'properties' ? 'var(--yuzu-active-tint)' : 'transparent',
              color: inspectorTab === 'properties' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
            }}
          >
            Inspector
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('manifest')}
            className="px-2 py-1 font-medium flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: inspectorTab === 'manifest' ? 'var(--yuzu-active-tint)' : 'transparent',
              color: inspectorTab === 'manifest' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
            }}
          >
            <Shield className="w-3 h-3" aria-hidden="true" />
            <span>Manifest &amp; Perms</span>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
          {inspectorTab === 'properties' ? (
            !selectedNode ? (
              <div className="space-y-3">
                <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Select a component on the canvas or Layer Tree to inspect its layout, size, appearance, data bindings, and behavior triggers.
                </div>
                {selectedNodeIds.length > 1 && (
                  <div className="p-2 border text-[11px]" style={{ borderColor: 'var(--yuzu-accent)', backgroundColor: 'var(--yuzu-accent-soft)' }}>
                    {selectedNodeIds.length} components selected. Use Group or Align controls in the toolbar above.
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase" style={{ color: 'var(--yuzu-accent)' }}>
                      {selectedNode.type}
                    </div>
                    <div className="font-semibold truncate">{selectedNode.label}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateSelectedNode((n) => ({ ...n, locked: !n.locked }))}
                      title={selectedNode.locked ? 'Unlock' : 'Lock position & resize'}
                      className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: selectedNode.locked ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)' }}
                    >
                      {selectedNode.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSelectedNode((n) => ({ ...n, style: { ...n.style, hidden: !n.style.hidden } }))}
                      title={selectedNode.style.hidden ? 'Show' : 'Hide'}
                      className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                      style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
                    >
                      {selectedNode.style.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                {/* Section 1: Content & Props */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => toggleSection('content')}
                    className="w-full flex items-center justify-between font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    <span>Content &amp; Component</span>
                    {openSections.content ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {openSections.content && (
                    <div className="space-y-2">
                      <label className="block space-y-1">
                        <span className="text-[11px]">Layer Label</span>
                        <input
                          type="text"
                          value={selectedNode.label}
                          onChange={(e) => updateSelectedNode((n) => ({ ...n, label: e.target.value }))}
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>

                      {['text', 'button', 'badge', 'checkbox', 'toggle', 'modal', 'tooltip', 'popover', 'context-menu'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">Text / Label</span>
                          <input
                            type="text"
                            value={selectedNode.props.text || ''}
                            onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, text: e.target.value } }))}
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {['input', 'textarea', 'number-input', 'checkbox', 'toggle', 'radio', 'select', 'dropdown', 'slider', 'date-input', 'progress'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">Bound State Key</span>
                          <input
                            type="text"
                            value={selectedNode.props.stateKey || ''}
                            placeholder="e.g. solvedCount"
                            onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, stateKey: e.target.value } }))}
                            className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {['select', 'dropdown', 'radio'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">Options (comma-separated)</span>
                          <input
                            type="text"
                            value={(selectedNode.props.options || []).join(', ')}
                            onChange={(e) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                props: { ...n.props, options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) },
                              }))
                            }
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'statistic' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="block space-y-0.5">
                            <span className="text-[10px]">Stat Label</span>
                            <input
                              type="text"
                              value={selectedNode.props.statLabel || ''}
                              onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, statLabel: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className="text-[10px]">Stat Value</span>
                            <input
                              type="text"
                              value={selectedNode.props.statValue || ''}
                              onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, statValue: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </div>
                      )}

                      {selectedNode.type === 'progress' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="block space-y-0.5">
                            <span className="text-[10px]">Value</span>
                            <input
                              type="number"
                              value={selectedNode.props.progressValue ?? 50}
                              onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, progressValue: Number(e.target.value) } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className="text-[10px]">Max</span>
                            <input
                              type="number"
                              value={selectedNode.props.max ?? 100}
                              onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, max: Number(e.target.value) || 100 } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </div>
                      )}

                      {(selectedNode.type === 'code-display' || selectedNode.type === 'markdown') && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">{selectedNode.type === 'code-display' ? 'Code Content' : 'Markdown'}</span>
                          <textarea
                            rows={3}
                            value={selectedNode.type === 'code-display' ? selectedNode.props.codeContent || '' : selectedNode.props.markdownContent || ''}
                            onChange={(e) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                props:
                                  n.type === 'code-display'
                                    ? { ...n.props, codeContent: e.target.value }
                                    : { ...n.props, markdownContent: e.target.value },
                              }))
                            }
                            className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'image' && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">Image URL (https:// or /asset)</span>
                          <input
                            type="text"
                            value={selectedNode.props.src || ''}
                            onChange={(e) => updateSelectedNode((n) => ({ ...n, props: { ...n.props, src: e.target.value } }))}
                            className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'tabs' && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">Tabs (comma-separated)</span>
                          <input
                            type="text"
                            value={(selectedNode.props.tabsList || []).join(', ')}
                            onChange={(e) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                props: { ...n.props, tabsList: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) },
                              }))
                            }
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'chart' && (
                        <label className="block space-y-1">
                          <span className="text-[11px]">Chart Numbers (comma-separated)</span>
                          <input
                            type="text"
                            value={(selectedNode.props.chartValues || []).join(', ')}
                            onChange={(e) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                props: {
                                  ...n.props,
                                  chartValues: e.target.value
                                    .split(',')
                                    .map((s) => Number(s.trim()))
                                    .filter((v) => !Number.isNaN(v)),
                                },
                              }))
                            }
                            className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* Section 2: Layout (Container properties) */}
                {selectedIsContainer && (
                  <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                    <button
                      type="button"
                      onClick={() => toggleSection('layout')}
                      className="w-full flex items-center justify-between font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
                      style={{ color: 'var(--yuzu-text-muted)' }}
                    >
                      <span>Container Layout</span>
                      {openSections.layout ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>
                    {openSections.layout && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <label className="block space-y-0.5">
                          <span className="text-[10px]">Direction</span>
                          <select
                            value={selectedNode.style.direction || 'column'}
                            onChange={(e) => updateSelectedStyle({ direction: e.target.value as VisualNodeStyle['direction'] })}
                            className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <option value="column">Column</option>
                            <option value="row">Row</option>
                          </select>
                        </label>
                        <label className="block space-y-0.5">
                          <span className="text-[10px]">Gap</span>
                          <input
                            type="text"
                            placeholder="8px"
                            value={selectedNode.style.gap || ''}
                            onChange={(e) => updateSelectedStyle({ gap: e.target.value })}
                            className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                        {selectedNode.type === 'grid' && (
                          <label className="block space-y-0.5">
                            <span className="text-[10px]">Columns</span>
                            <input
                              type="number"
                              min={1}
                              max={6}
                              value={selectedNode.style.columns ?? 2}
                              onChange={(e) => updateSelectedStyle({ columns: Math.max(1, Number(e.target.value) || 2) })}
                              className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        )}
                        <label className="block space-y-0.5">
                          <span className="text-[10px]">Justify</span>
                          <select
                            value={selectedNode.style.justify || 'start'}
                            onChange={(e) => updateSelectedStyle({ justify: e.target.value as VisualNodeStyle['justify'] })}
                            className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <option value="start">Start</option>
                            <option value="center">Center</option>
                            <option value="end">End</option>
                            <option value="between">Space Between</option>
                          </select>
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {/* Section 3: Size & Spacing */}
                <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => toggleSection('sizeSpacing')}
                    className="w-full flex items-center justify-between font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    <span>Size &amp; Spacing</span>
                    {openSections.sizeSpacing ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {openSections.sizeSpacing && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Width</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            placeholder="auto / 100%"
                            value={selectedNode.style.width || ''}
                            onChange={(e) => updateSelectedStyle({ width: e.target.value })}
                            className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                          <button
                            type="button"
                            onClick={() => updateSelectedStyle({ width: selectedNode.style.width === '100%' ? '' : '100%' })}
                            title="Toggle Fill Width (100%)"
                            className="p-1 border cursor-pointer rounded-[var(--yuzu-control-radius)] shrink-0"
                            style={{ borderColor: 'var(--yuzu-hairline)' }}
                          >
                            {selectedNode.style.width === '100%' ? <Minimize2 className="w-2.5 h-2.5" /> : <Maximize2 className="w-2.5 h-2.5" />}
                          </button>
                        </div>
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Height</span>
                        <input
                          type="text"
                          placeholder="auto"
                          value={selectedNode.style.height || ''}
                          onChange={(e) => updateSelectedStyle({ height: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Padding</span>
                        <input
                          type="text"
                          placeholder="8px"
                          value={selectedNode.style.padding || ''}
                          onChange={(e) => updateSelectedStyle({ padding: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Margin</span>
                        <input
                          type="text"
                          placeholder="0px"
                          value={selectedNode.style.margin || ''}
                          onChange={(e) => updateSelectedStyle({ margin: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Section 4: Appearance & Typography */}
                <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => toggleSection('appearance')}
                    className="w-full flex items-center justify-between font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    <span>Appearance &amp; Border</span>
                    {openSections.appearance ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {openSections.appearance && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Font Size</span>
                        <input
                          type="text"
                          placeholder="13px"
                          value={selectedNode.style.fontSize || ''}
                          onChange={(e) => updateSelectedStyle({ fontSize: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Radius</span>
                        <input
                          type="text"
                          placeholder="4px"
                          value={selectedNode.style.borderRadius || ''}
                          onChange={(e) => updateSelectedStyle({ borderRadius: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Background</span>
                        <input
                          type="text"
                          placeholder="inherit"
                          value={selectedNode.style.backgroundColor || ''}
                          onChange={(e) => updateSelectedStyle({ backgroundColor: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px]">Text Color</span>
                        <input
                          type="text"
                          placeholder="inherit"
                          value={selectedNode.style.color || ''}
                          onChange={(e) => updateSelectedStyle({ color: e.target.value })}
                          className="w-full px-1.5 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Section 5: Data Binding */}
                <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => toggleSection('dataBinding')}
                    className="w-full flex items-center justify-between font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    <span>Data Binding</span>
                    {openSections.dataBinding ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {openSections.dataBinding && (
                    <div className="space-y-2">
                      {renderBindingPicker('props.text', 'Bind Display Text')}
                      {selectedNode.type === 'progress' && renderBindingPicker('props.progressValue', 'Bind Progress Value')}
                      {selectedNode.type === 'statistic' && renderBindingPicker('props.statValue', 'Bind Stat Value')}
                      {selectedNode.type === 'list' && renderBindingPicker('props.items', 'Bind List Array')}
                      {selectedNode.type === 'table' && renderBindingPicker('props.rows', 'Bind Table Rows')}
                    </div>
                  )}
                </div>

                {/* Section 6: Behavior & Events */}
                <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => toggleSection('behavior')}
                    className="w-full flex items-center justify-between font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    <span>Behavior &amp; Events</span>
                    {openSections.behavior ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                  {openSections.behavior && (
                    <div className="space-y-2">
                      {selectedNode.type === 'button' && (
                        <>
                          <label className="block space-y-0.5">
                            <span className="text-[11px]">Quick Click Action</span>
                            <select
                              value={selectedNode.events.onClickAction || 'none'}
                              onChange={(e) =>
                                updateSelectedNode((n) => ({
                                  ...n,
                                  events: { ...n.events, onClickAction: e.target.value as VisualNode['events']['onClickAction'] },
                                }))
                              }
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            >
                              <option value="none">None / Behavior Graph Only</option>
                              <option value="notify">Show IDE Notification</option>
                              <option value="increment-state">Increment State Key</option>
                              <option value="run-code">Run Active C++ Code</option>
                              <option value="insert-snippet">Insert Snippet to Editor</option>
                              <option value="emit-port">Emit Connection Port</option>
                              <option value="open-modal">Open Modal</option>
                              <option value="custom-handler">Call Custom JS Handler</option>
                            </select>
                          </label>
                          {selectedNode.events.onClickAction && selectedNode.events.onClickAction !== 'none' && (
                            <label className="block space-y-0.5">
                              <span className="text-[11px]">Action Parameter</span>
                              <input
                                type="text"
                                value={
                                  selectedNode.events.onClickAction === 'custom-handler'
                                    ? selectedNode.events.customHandlerName || ''
                                    : selectedNode.events.actionParam || ''
                                }
                                onChange={(e) =>
                                  updateSelectedNode((n) => ({
                                    ...n,
                                    events:
                                      n.events.onClickAction === 'custom-handler'
                                        ? { ...n.events, customHandlerName: e.target.value }
                                        : { ...n.events, actionParam: e.target.value },
                                  }))
                                }
                                className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                              />
                            </label>
                          )}
                        </>
                      )}

                      <label className="block space-y-0.5">
                        <span className="text-[11px]">Linked Behavior Trigger</span>
                        <select
                          value={selectedNode.events.behaviorTriggers?.onClick || ''}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              events: {
                                ...n.events,
                                behaviorTriggers: { ...(n.events.behaviorTriggers || {}), onClick: e.target.value || undefined },
                              },
                            }))
                          }
                          className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="">(None / Match targetComponentId)</option>
                          {eventBehaviorNodes.map((bn) => (
                            <option key={bn.id} value={bn.id}>
                              {bn.title} ({bn.kind})
                            </option>
                          ))}
                        </select>
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          onCreateBehaviorForComponent(
                            selectedNode.id,
                            ['input', 'textarea', 'number-input', 'select', 'slider', 'toggle', 'checkbox'].includes(selectedNode.type)
                              ? 'onInputChange'
                              : 'onClick'
                          )
                        }
                        className="w-full px-2.5 py-1.5 border font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                        style={{ borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent)' }}
                      >
                        <Workflow className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add Behavior Flow &amp; Open Editor</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )
          ) : (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-medium">Display Name</span>
                <input
                  type="text"
                  value={project.manifest.displayName}
                  onChange={(e) => onUpdateManifest((m) => ({ ...m, displayName: e.target.value }))}
                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Description</span>
                <textarea
                  rows={2}
                  value={project.manifest.description}
                  onChange={(e) => onUpdateManifest((m) => ({ ...m, description: e.target.value }))}
                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
              <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <div className="flex items-center gap-2">
                  <div
                    className="w-9 h-9 border flex items-center justify-center shrink-0 overflow-hidden rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <ExtensionIcon
                      name={project.manifest.icon || 'Boxes'}
                      iconUrl={project.manifest.iconUrl}
                      alt={project.manifest.displayName}
                      className="w-4 h-4"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[11px]">Extension Icon (HTTPS URL)</div>
                    <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      Optional custom image; falls back to icon below.
                    </div>
                  </div>
                </div>
                <input
                  type="url"
                  value={project.manifest.iconUrl || ''}
                  placeholder="https://example.com/widget-icon.png"
                  onChange={(e) => {
                    const nextVal = e.target.value.trim();
                    onUpdateManifest((m) => ({ ...m, iconUrl: nextVal || undefined }));
                  }}
                  className="w-full px-2 py-1 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor:
                      project.manifest.iconUrl && !normalizeSafeIconUrl(project.manifest.iconUrl)
                        ? 'var(--yuzu-red)'
                        : 'var(--yuzu-hairline)',
                  }}
                />
                {project.manifest.iconUrl && !normalizeSafeIconUrl(project.manifest.iconUrl) && (
                  <div className="text-[10px]" style={{ color: 'var(--yuzu-red)' }}>
                    Icon URL must start with https:// (max 500 chars, no spaces).
                  </div>
                )}
                <label className="block space-y-1">
                  <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Fallback Icon
                  </span>
                  <select
                    value={project.manifest.icon || 'Code2'}
                    onChange={(e) => onUpdateManifest((m) => ({ ...m, icon: e.target.value }))}
                    className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    {SELECTABLE_ICONS.map((iconName) => (
                      <option key={iconName} value={iconName}>
                        {iconName}
                      </option>
                    ))}
                    {!SELECTABLE_ICONS.includes(project.manifest.icon || '') && project.manifest.icon && (
                      <option value={project.manifest.icon}>{project.manifest.icon}</option>
                    )}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-medium">Cols (24-grid)</span>
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={project.manifest.widget?.defaultColSpan ?? 6}
                    onChange={(e) =>
                      onUpdateManifest((m) => ({
                        ...m,
                        widget: {
                          ...(m.widget || { defaultColSpan: 6, defaultRowSpan: 6 }),
                          defaultColSpan: Math.max(2, Math.min(24, Number(e.target.value) || 6)),
                        },
                      }))
                    }
                    className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Rows</span>
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={project.manifest.widget?.defaultRowSpan ?? 6}
                    onChange={(e) =>
                      onUpdateManifest((m) => ({
                        ...m,
                        widget: {
                          ...(m.widget || { defaultColSpan: 6, defaultRowSpan: 6 }),
                          defaultRowSpan: Math.max(2, Math.min(24, Number(e.target.value) || 6)),
                        },
                      }))
                    }
                    className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                  />
                </label>
              </div>
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Declared Permissions
                </div>
                {ALL_EXTENSION_PERMISSION_IDS.map((perm) => {
                  const desc = getPermissionDescriptor(perm);
                  const checked = project.manifest.permissions.includes(perm);
                  return (
                    <label key={perm} className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextPerms: ExtensionPermissionId[] = e.target.checked
                            ? [...project.manifest.permissions, perm]
                            : project.manifest.permissions.filter((p) => p !== perm);
                          onUpdateManifest((m) => ({ ...m, permissions: nextPerms }));
                        }}
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-[10px]">{perm}</div>
                        <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          {desc.label}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
