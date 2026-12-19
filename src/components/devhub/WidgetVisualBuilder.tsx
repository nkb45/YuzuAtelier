import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleDot,
  ClipboardPaste,
  Code2,
  Columns,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  Grid,
  Heading,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  List,
  MessageSquare,
  Minus,
  MousePointer2,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Rows,
  Save,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table as TableIcon,
  Terminal,
  ToggleLeft,
  Trash2,
  Type,
  Undo2,
  Video,
  X,
} from 'lucide-react';
import { ExtensionSandboxWidget } from '../ExtensionSandboxWidget';
import type { ExtensionHostBridge } from '../../extensions/runtimeHost';
import type { SandboxThemeSnapshot } from '../../extensions/sandboxFrame';
import {
  generateWidgetSourceFromVisual,
  parseVisualCodeSync,
} from '../../extensions/templates';
import {
  detectRequiredPermissionsForWidget,
  validateWidgetBindingCompatibility,
  WIDGET_ACTION_META,
  type StudioValidationNote,
} from '../../extensions/studioConverters';
import {
  WIDGET_TEMPLATE_PRESETS,
  type WidgetTemplatePreset,
} from '../../extensions/studioTemplates';
import type {
  ExtensionDevProject,
  ExtensionPermissionId,
  InstalledExtensionRecord,
  VisualBuilderDocument,
  VisualClickActionType,
  VisualComponentGroup,
  VisualComponentType,
  VisualDataSourceKind,
  VisualDataValueType,
  VisualNode,
  VisualNodeEvents,
  VisualNodeStyle,
} from '../../extensions/types';
import { ExtCodeEditor } from './ExtCodeEditor';
import {
  ContextualHelpTip,
  GuidedCreationModal,
  ProjectSettingsModal,
  SaveStatusIndicator,
  TemplatePickerModal,
  useDocumentHistory,
  useStudioAutosave,
} from './StudioShared';
import {
  cloneVisualNodeWithNewIds,
  createDefaultVisualNode,
  findVisualNode,
  groupVisualNodeIntoContainer,
  insertVisualNodeIntoTree,
  isContainerNodeType,
  moveVisualNodeInList,
  moveVisualNodeToTarget,
  removeVisualNodeFromTree,
  updateVisualNodeInTree,
  VISUAL_COMPONENT_LIBRARY,
} from './visualTreeUtils';

export interface WidgetVisualBuilderProps {
  project: ExtensionDevProject;
  bridge: ExtensionHostBridge;
  theme: SandboxThemeSnapshot;
  hotReload: boolean;
  onChangeProject: (next: ExtensionDevProject) => void;
  onSaveProject: (next: ExtensionDevProject) => Promise<void>;
  onInstallLocal: (next: ExtensionDevProject) => Promise<void>;
  onDuplicateProject?: (next: ExtensionDevProject) => void;
  onExportZip?: (next: ExtensionDevProject) => void;
  onNotice: (kind: 'ok' | 'err', msg: string) => void;
}

type InspectorTab = 'content' | 'layout' | 'appearance' | 'behavior' | 'data';
type BottomTab = 'preview' | 'errors' | 'warnings' | 'console' | 'info';
type PreviewWidthMode = 'standard' | 'narrow' | 'compact';

const PREVIEW_WIDTH_MAP: Record<PreviewWidthMode, { label: string; width: string }> = {
  standard: { label: 'Standard', width: '100%' },
  narrow: { label: 'Narrow', width: '360px' },
  compact: { label: 'Compact', width: '260px' },
};

const GROUPS: Array<'All' | VisualComponentGroup> = [
  'All',
  'Basic',
  'Layout',
  'Input',
  'Data',
  'Interactive',
  'Media',
];

function getComponentIcon(type: VisualComponentType) {
  switch (type) {
    case 'text':
      return Type;
    case 'heading':
      return Heading;
    case 'button':
      return MousePointer2;
    case 'icon':
      return Sparkles;
    case 'badge':
      return Check;
    case 'divider':
      return Minus;
    case 'image':
      return ImageIcon;
    case 'container':
    case 'card':
      return Square;
    case 'row':
      return Columns;
    case 'column':
    case 'stack':
      return Rows;
    case 'grid':
      return LayoutGrid;
    case 'flex':
      return Grid;
    case 'tabs':
      return FolderPlus;
    case 'input':
    case 'textarea':
      return Type;
    case 'checkbox':
      return CheckSquare;
    case 'radio':
      return CircleDot;
    case 'select':
    case 'dropdown':
      return ChevronDown;
    case 'slider':
      return SlidersHorizontal;
    case 'toggle':
      return ToggleLeft;
    case 'table':
      return TableIcon;
    case 'list':
      return List;
    case 'chart':
      return BarChart3;
    case 'progress':
      return Minus;
    case 'data-display':
      return Sparkles;
    case 'modal':
    case 'popover':
    case 'tooltip':
      return MessageSquare;
    case 'accordion':
      return ChevronRight;
    case 'video':
      return Video;
    default:
      return Square;
  }
}

function renderMiniComponentPreview(type: VisualComponentType): React.ReactNode {
  switch (type) {
    case 'button':
      return (
        <span
          className="inline-block px-2 py-0.5 text-[9px] font-semibold rounded-[3px]"
          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
        >
          Action
        </span>
      );
    case 'badge':
      return (
        <span
          className="inline-block px-1.5 py-0.5 text-[9px] font-medium rounded-[3px]"
          style={{ backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-accent)' }}
        >
          Active
        </span>
      );
    case 'heading':
      return <span className="text-[10px] font-bold">Title</span>;
    case 'progress':
      return (
        <div className="w-12 h-1.5 rounded overflow-hidden" style={{ backgroundColor: 'var(--yuzu-hairline)' }}>
          <div className="w-2/3 h-full" style={{ backgroundColor: 'var(--yuzu-accent)' }} />
        </div>
      );
    case 'chart':
      return (
        <div className="flex items-end gap-0.5 h-3.5">
          {[40, 75, 55, 100].map((h, i) => (
            <span
              key={i}
              className="w-1.5 rounded-t-[1px]"
              style={{ height: `${h}%`, backgroundColor: 'var(--yuzu-accent)' }}
            />
          ))}
        </div>
      );
    case 'toggle':
      return (
        <div
          className="w-7 h-3.5 rounded-full flex items-center justify-end p-0.5"
          style={{ backgroundColor: 'var(--yuzu-accent)' }}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-white" />
        </div>
      );
    default:
      return null;
  }
}

function buildEmptyVisualDoc(): VisualBuilderDocument {
  return {
    version: 1,
    schemaVersion: 2,
    mode: 'visual',
    rootLayout: 'stack',
    nodes: [],
    codeOnlyBody: '',
    initialState: {},
  };
}

function extractColorHex(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

export function WidgetVisualBuilder({
  project,
  bridge,
  theme,
  hotReload,
  onChangeProject,
  onSaveProject,
  onInstallLocal,
  onDuplicateProject,
  onExportZip,
  onNotice,
}: WidgetVisualBuilderProps) {
  const visualDoc: VisualBuilderDocument = useMemo(
    () => project.visualWidget || buildEmptyVisualDoc(),
    [project.visualWidget]
  );

  // Panel visibility & navigation state
  const [leftTab, setLeftTab] = useState<'components' | 'layers'>('components');
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showBottomDrawer, setShowBottomDrawer] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('content');
  const [bottomTab, setBottomTab] = useState<BottomTab>('preview');
  const [previewWidthMode, setPreviewWidthMode] = useState<PreviewWidthMode>('standard');

  // Canvas helpers
  const [showGrid, setShowGrid] = useState(true);
  const [showGuides, setShowGuides] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<'All' | VisualComponentGroup>('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedLayerIds, setExpandedLayerIds] = useState<Record<string, boolean>>({});
  const [renamingNodeId, setRenamingNodeId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [clipboardNode, setClipboardNode] = useState<VisualNode | null>(null);

  // Drag-and-drop state
  const [dragLibraryType, setDragLibraryType] = useState<VisualComponentType | null>(null);
  const [dragNodeId, setDragNodeId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropZoneRoot, setDropZoneRoot] = useState(false);

  // Modals & runtime
  const [showWizard, setShowWizard] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState<
    Array<{ id: string; level: 'info' | 'warn' | 'error'; message: string; time: string }>
  >([]);
  const [editingFilePath, setEditingFilePath] = useState<string>(project.manifest.entry || 'widget.js');
  const [previewTabsState, setPreviewTabsState] = useState<Record<string, number>>({});
  const [previewAccordionState, setPreviewAccordionState] = useState<Record<string, boolean>>({});
  const skipNextHistoryRef = useRef(false);

  const primarySelectedId = selectedIds[0] || null;
  const selectedNode = useMemo(
    () => (primarySelectedId ? findVisualNode(visualDoc.nodes, primarySelectedId) : null),
    [visualDoc.nodes, primarySelectedId]
  );

  // Sync active code file when switching projects
  useEffect(() => {
    setEditingFilePath(project.manifest.entry || 'widget.js');
    setSelectedIds([]);
  }, [project.id, project.manifest.entry]);

  // Apply doc update helper (syncs generated source file safely, preserving @yuzu-code-only)
  const applyVisualDocImmediate = useCallback(
    (nextDoc: VisualBuilderDocument, manifestOverride = project.manifest) => {
      const nextCode = generateWidgetSourceFromVisual(nextDoc, manifestOverride);
      const entryPath = manifestOverride.entry || 'widget.js';
      const nextProject: ExtensionDevProject = {
        ...project,
        manifest: manifestOverride,
        visualWidget: nextDoc,
        files: {
          ...project.files,
          [entryPath]: {
            path: entryPath,
            content: nextCode,
            language: 'javascript',
            updatedAt: Date.now(),
          },
          'manifest.json': {
            path: 'manifest.json',
            content: JSON.stringify(manifestOverride, null, 2),
            language: 'json',
            updatedAt: Date.now(),
          },
        },
        updatedAt: Date.now(),
      };
      onChangeProject(nextProject);
      if (hotReload) setReloadKey((k) => k + 1);
    },
    [project, onChangeProject, hotReload]
  );

  // Undo / Redo History
  const history = useDocumentHistory<VisualBuilderDocument>(
    visualDoc,
    (restored) => {
      skipNextHistoryRef.current = true;
      applyVisualDocImmediate(restored);
    },
    30
  );

  const commitVisualDoc = useCallback(
    (nextDoc: VisualBuilderDocument, recordHistory = true) => {
      if (recordHistory && !skipNextHistoryRef.current) {
        history.recordBeforeChange(visualDoc);
      }
      skipNextHistoryRef.current = false;
      applyVisualDocImmediate(nextDoc);
    },
    [applyVisualDocImmediate, history, visualDoc]
  );

  // Autosave
  const revisionKey = useMemo(
    () =>
      JSON.stringify({
        manifest: project.manifest,
        visualWidget: project.visualWidget,
        files: Object.fromEntries(
          Object.entries(project.files).map(([k, v]) => [k, v.content])
        ),
      }),
    [project.manifest, project.visualWidget, project.files]
  );
  const autosave = useStudioAutosave(
    project,
    project.id,
    revisionKey,
    onSaveProject,
    1800
  );

  // Permissions & Validation notes
  const detectedPermissions = useMemo(
    () => detectRequiredPermissionsForWidget(visualDoc),
    [visualDoc]
  );

  const missingPermissions = useMemo(
    () => detectedPermissions.filter((p) => !project.manifest.permissions.includes(p)),
    [detectedPermissions, project.manifest.permissions]
  );

  const validationNotes = useMemo(() => {
    const notes: StudioValidationNote[] = [];
    const walk = (nodes: VisualNode[]) => {
      for (const n of nodes) {
        const bindWarn = validateWidgetBindingCompatibility(n);
        if (bindWarn) notes.push(bindWarn);
        const action = n.events?.onClickAction;
        if (action) {
          const req = WIDGET_ACTION_META[action]?.requiredPermission;
          if (req && !project.manifest.permissions.includes(req)) {
            notes.push({
              id: `perm-${n.id}-${req}`,
              severity: 'warning',
              targetId: n.id,
              message: `"${n.label}" uses "${WIDGET_ACTION_META[action].label}", which needs permission "${req}".`,
            });
          }
        }
        if (n.type === 'image' && n.props.src && !n.props.src.startsWith('https://') && !n.props.src.startsWith('/')) {
          notes.push({
            id: `img-${n.id}`,
            severity: 'error',
            targetId: n.id,
            message: `"${n.label}" image URL must start with https:// or /.`,
          });
        }
        if (n.children) walk(n.children);
      }
    };
    walk(visualDoc.nodes);
    for (const log of consoleLogs) {
      if (log.level === 'error') {
        notes.push({
          id: `rt-${log.id}`,
          severity: 'error',
          message: `Runtime: ${log.message}`,
        });
      }
    }
    return notes;
  }, [visualDoc.nodes, project.manifest.permissions, consoleLogs]);

  const errorNotes = useMemo(() => validationNotes.filter((n) => n.severity === 'error'), [validationNotes]);
  const warningNotes = useMemo(() => validationNotes.filter((n) => n.severity === 'warning'), [validationNotes]);

  // Helper mutations
  const grantPermission = (perm: ExtensionPermissionId) => {
    if (project.manifest.permissions.includes(perm)) return;
    const nextManifest = {
      ...project.manifest,
      permissions: [...project.manifest.permissions, perm],
    };
    applyVisualDocImmediate(visualDoc, nextManifest);
    onNotice('ok', `Added permission "${perm}".`);
  };

  const handleAddComponent = (type: VisualComponentType, parentContainerId?: string | null, insertIdx?: number) => {
    const newNode = createDefaultVisualNode(type);
    let targetParent = parentContainerId;
    if (targetParent === undefined && selectedNode && isContainerNodeType(selectedNode.type)) {
      targetParent = selectedNode.id;
    }
    const nextNodes = insertVisualNodeIntoTree(visualDoc.nodes, newNode, targetParent, insertIdx);
    commitVisualDoc({ ...visualDoc, nodes: nextNodes });
    if (targetParent) {
      setExpandedLayerIds((prev) => ({ ...prev, [targetParent!]: true }));
    }
    setSelectedIds([newNode.id]);
    setShowRightPanel(true);
  };

  const handleUpdateNode = (id: string, updater: (node: VisualNode) => VisualNode) => {
    commitVisualDoc({
      ...visualDoc,
      nodes: updateVisualNodeInTree(visualDoc.nodes, id, updater),
    });
  };

  const handleUpdateNodeStyle = (id: string, patch: Partial<VisualNodeStyle>) => {
    handleUpdateNode(id, (n) => ({ ...n, style: { ...n.style, ...patch } }));
  };

  const handleUpdateNodeEvents = (id: string, patch: Partial<VisualNodeEvents>) => {
    handleUpdateNode(id, (n) => ({ ...n, events: { ...n.events, ...patch } }));
  };

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    let nextNodes = visualDoc.nodes;
    for (const id of selectedIds) {
      nextNodes = removeVisualNodeFromTree(nextNodes, id);
    }
    commitVisualDoc({ ...visualDoc, nodes: nextNodes });
    setSelectedIds([]);
  }, [selectedIds, visualDoc, commitVisualDoc]);

  const handleDuplicateNode = (id: string) => {
    const target = findVisualNode(visualDoc.nodes, id);
    if (!target) return;
    const copy = cloneVisualNodeWithNewIds(target);
    copy.label = `${target.label} Copy`;
    commitVisualDoc({
      ...visualDoc,
      nodes: insertVisualNodeIntoTree(visualDoc.nodes, copy, null),
    });
    setSelectedIds([copy.id]);
  };

  const handleCopyNode = useCallback(() => {
    if (!selectedNode) return;
    setClipboardNode(structuredClone(selectedNode));
    onNotice('ok', `Copied "${selectedNode.label}".`);
  }, [selectedNode, onNotice]);

  const handlePasteNode = useCallback(() => {
    if (!clipboardNode) return;
    const pasted = cloneVisualNodeWithNewIds(clipboardNode);
    const parentId =
      selectedNode && isContainerNodeType(selectedNode.type) ? selectedNode.id : null;
    commitVisualDoc({
      ...visualDoc,
      nodes: insertVisualNodeIntoTree(visualDoc.nodes, pasted, parentId),
    });
    setSelectedIds([pasted.id]);
  }, [clipboardNode, selectedNode, visualDoc, commitVisualDoc]);

  const handleApplyTemplate = (doc: VisualBuilderDocument, preset: WidgetTemplatePreset) => {
    history.recordBeforeChange(visualDoc);
    const nextManifest = {
      ...project.manifest,
      widget: project.manifest.widget
        ? {
            ...project.manifest.widget,
            defaultColSpan: preset.recommendedSize.colSpan,
            defaultRowSpan: preset.recommendedSize.rowSpan,
          }
        : undefined,
    };
    const requiredPerms = detectRequiredPermissionsForWidget(doc);
    nextManifest.permissions = Array.from(new Set([...nextManifest.permissions, ...requiredPerms]));
    applyVisualDocImmediate(doc, nextManifest);
    setSelectedIds(doc.nodes[0] ? [doc.nodes[0].id] : []);
    onNotice('ok', `Loaded "${preset.name}" template.`);
  };

  const handleModeChange = (nextMode: VisualBuilderDocument['mode']) => {
    if (nextMode === visualDoc.mode) return;
    const updated: VisualBuilderDocument = { ...visualDoc, mode: nextMode };
    applyVisualDocImmediate(updated);
  };

  const handleCodeChange = (nextCode: string) => {
    const entryPath = project.manifest.entry || 'widget.js';
    const nextFiles = {
      ...project.files,
      [editingFilePath]: {
        ...(project.files[editingFilePath] || {
          path: editingFilePath,
          language: 'javascript' as const,
          updatedAt: Date.now(),
        }),
        content: nextCode,
        updatedAt: Date.now(),
      },
    };
    let nextVisual = visualDoc;
    if (editingFilePath === entryPath) {
      const synced = parseVisualCodeSync(nextCode, visualDoc);
      nextVisual = synced.nextDoc;
    }
    onChangeProject({
      ...project,
      visualWidget: nextVisual,
      files: nextFiles,
      updatedAt: Date.now(),
    });
    if (hotReload) setReloadKey((k) => k + 1);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement | null)?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void autosave.saveNow();
        return;
      }
      if (isInput || visualDoc.mode === 'code') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        history.redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && selectedNode) {
        e.preventDefault();
        handleCopyNode();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && clipboardNode) {
        e.preventDefault();
        handlePasteNode();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [autosave, visualDoc.mode, history, selectedNode, clipboardNode, selectedIds, handleCopyNode, handlePasteNode, handleDeleteSelected]);

  // Filtered library
  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VISUAL_COMPONENT_LIBRARY.filter((item) => {
      if (activeGroup !== 'All' && item.group !== activeGroup) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, activeGroup]);

  // Live sandbox record
  const previewRecord: InstalledExtensionRecord = useMemo(
    () => ({
      id: project.manifest.id,
      kind: 'widget',
      manifest: project.manifest,
      files: project.files,
      visualWidget: visualDoc,
      enabled: true,
      source: 'local-dev',
      installedVersion: project.manifest.version,
      installedAt: project.createdAt,
      updatedAt: project.updatedAt,
    }),
    [project, visualDoc]
  );

  // Selection handler supporting multi-select
  const selectCanvasNode = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    } else {
      setSelectedIds([id]);
    }
    setShowRightPanel(true);
  };

  // Drag-and-drop handlers
  const handleDropOnContainer = (targetContainerId: string | null, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);
    setDropZoneRoot(false);

    if (dragLibraryType) {
      handleAddComponent(dragLibraryType, targetContainerId);
      setDragLibraryType(null);
      return;
    }
    if (dragNodeId) {
      const nextNodes = moveVisualNodeToTarget(visualDoc.nodes, dragNodeId, targetContainerId);
      if (nextNodes !== visualDoc.nodes) {
        commitVisualDoc({ ...visualDoc, nodes: nextNodes });
        if (targetContainerId) {
          setExpandedLayerIds((prev) => ({ ...prev, [targetContainerId]: true }));
        }
      }
      setDragNodeId(null);
    }
  };

  // Real WYSIWYG Canvas Node Renderer
  const renderCanvasNode = (node: VisualNode): React.ReactNode => {
    const isSelected = selectedIds.includes(node.id);
    const isContainer = isContainerNodeType(node.type);
    const isDropOver = dropTargetId === node.id;

    const inlineStyle: React.CSSProperties = {
      width: node.style.width || undefined,
      height: node.style.height || undefined,
      minHeight: node.style.minHeight || undefined,
      padding: node.style.padding || undefined,
      margin: node.style.margin || undefined,
      backgroundColor: node.style.backgroundColor || undefined,
      color: node.style.color || undefined,
      borderColor: isDropOver
        ? 'var(--yuzu-accent)'
        : isSelected
        ? 'var(--yuzu-accent)'
        : node.style.borderColor || 'var(--yuzu-hairline)',
      borderWidth: node.style.borderWidth || undefined,
      borderRadius: node.style.borderRadius || 'var(--yuzu-control-radius)',
      fontSize: node.style.fontSize || undefined,
      fontWeight: node.style.fontWeight || undefined,
      fontFamily: node.style.fontFamily || undefined,
      opacity: node.hidden ? 0.35 : node.style.opacity ? Number(node.style.opacity) : undefined,
      flex: node.style.flex || undefined,
      boxShadow:
        node.style.boxShadow === 'sm'
          ? '0 1px 3px rgba(0,0,0,0.08)'
          : node.style.boxShadow === 'md'
          ? '0 4px 12px rgba(0,0,0,0.12)'
          : node.style.boxShadow === 'lg'
          ? '0 10px 24px rgba(0,0,0,0.16)'
          : undefined,
    };

    const layoutChildClass = (): React.CSSProperties => {
      const gap = node.style.gap || '8px';
      const alignMap: Record<string, string> = {
        start: 'flex-start',
        center: 'center',
        end: 'flex-end',
        stretch: 'stretch',
      };
      const justifyMap: Record<string, string> = {
        start: 'flex-start',
        center: 'center',
        end: 'flex-end',
        between: 'space-between',
        around: 'space-around',
      };
      if (node.type === 'grid') {
        return {
          display: 'grid',
          gridTemplateColumns: `repeat(${node.style.columns || 2}, minmax(0, 1fr))`,
          gap,
        };
      }
      if (node.type === 'row' || node.type === 'flex') {
        return {
          display: 'flex',
          flexDirection: node.style.direction || 'row',
          flexWrap: node.type === 'flex' ? 'wrap' : 'nowrap',
          alignItems: alignMap[node.style.align || 'stretch'],
          justifyContent: justifyMap[node.style.justify || 'start'],
          gap,
        };
      }
      return {
        display: 'flex',
        flexDirection: 'column',
        alignItems: alignMap[node.style.align || 'stretch'],
        justifyContent: justifyMap[node.style.justify || 'start'],
        gap,
      };
    };

    const renderInner = () => {
      switch (node.type) {
        case 'heading': {
          const lvl = node.props.headingLevel || 3;
          const size = lvl === 1 ? '20px' : lvl === 2 ? '17px' : lvl === 3 ? '14px' : '12.5px';
          return (
            <div style={{ fontSize: node.style.fontSize || size, fontWeight: node.style.fontWeight || '700' }}>
              {node.props.text || 'Heading'}
            </div>
          );
        }
        case 'text':
          return <div className="text-xs leading-relaxed">{node.props.text || 'Text'}</div>;
        case 'button': {
          const toneStyle =
            node.props.tone === 'accent'
              ? { backgroundColor: node.style.backgroundColor || 'var(--yuzu-accent)', color: node.style.color || 'var(--yuzu-accent-text)' }
              : node.props.tone === 'green'
              ? { backgroundColor: 'var(--yuzu-green)', color: '#fff' }
              : node.props.tone === 'red'
              ? { backgroundColor: 'var(--yuzu-red)', color: '#fff' }
              : { backgroundColor: 'var(--yuzu-surface)', color: 'var(--yuzu-text)', border: '1px solid var(--yuzu-border-strong)' };
          return (
            <span
              className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold rounded-[var(--yuzu-control-radius)]"
              style={{ ...toneStyle, opacity: node.disabled ? 0.5 : 1 }}
            >
              {node.props.text || 'Button'}
            </span>
          );
        }
        case 'badge': {
          const bg =
            node.props.tone === 'accent'
              ? 'var(--yuzu-accent-soft)'
              : node.props.tone === 'green'
              ? 'rgba(22,163,74,0.12)'
              : node.props.tone === 'red'
              ? 'var(--yuzu-red-soft)'
              : 'var(--yuzu-hover-tint)';
          const fg =
            node.props.tone === 'accent'
              ? 'var(--yuzu-accent)'
              : node.props.tone === 'green'
              ? 'var(--yuzu-green)'
              : node.props.tone === 'red'
              ? 'var(--yuzu-red)'
              : 'var(--yuzu-text-muted)';
          return (
            <span
              className="inline-block px-2 py-0.5 text-[10.5px] font-semibold rounded-[4px]"
              style={{ backgroundColor: bg, color: fg }}
            >
              {node.props.text || 'Badge'}
            </span>
          );
        }
        case 'icon':
          return (
            <div className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--yuzu-accent)' }}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                {node.props.iconName || 'Sparkles'}
              </span>
            </div>
          );
        case 'divider':
          return <hr className="border-0 border-t w-full" style={{ borderColor: 'var(--yuzu-hairline)' }} />;
        case 'image':
          return node.props.src ? (
            <img
              src={node.props.src}
              alt={node.props.alt || 'Widget image'}
              className="max-h-32 w-auto rounded-[var(--yuzu-control-radius)] object-contain"
            />
          ) : (
            <div className="p-4 border border-dashed text-center text-[11px]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}>
              Image placeholder
            </div>
          );
        case 'video':
          return (
            <div className="p-4 border border-dashed flex items-center justify-center gap-2 text-[11px]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}>
              <Video className="w-4 h-4" aria-hidden="true" />
              <span>{node.props.src ? 'Embedded Video' : 'Set HTTPS video URL'}</span>
            </div>
          );
        case 'input':
          return (
            <div className="space-y-1">
              {node.props.label && <div className="text-[11px] font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>{node.props.label}</div>}
              <div
                className="px-2.5 py-1.5 border text-xs rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
              >
                {node.props.placeholder || 'Enter value...'}
              </div>
            </div>
          );
        case 'textarea':
          return (
            <div className="space-y-1">
              {node.props.label && <div className="text-[11px] font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>{node.props.label}</div>}
              <div
                className="px-2.5 py-2 border text-xs min-h-[60px] rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
              >
                {node.props.placeholder || 'Multi-line notes...'}
              </div>
            </div>
          );
        case 'checkbox':
          return (
            <div className="flex items-center gap-2 text-xs">
              <span
                className="w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center"
                style={{ backgroundColor: node.props.defaultValue ? 'var(--yuzu-accent)' : 'transparent', borderColor: 'var(--yuzu-accent)' }}
              >
                {node.props.defaultValue && <Check className="w-2.5 h-2.5 text-white" aria-hidden="true" />}
              </span>
              <span>{node.props.text || 'Checkbox'}</span>
            </div>
          );
        case 'toggle':
          return (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span>{node.props.text || 'Toggle option'}</span>
              <span
                className="w-8 h-4 rounded-full flex items-center p-0.5 transition-all"
                style={{
                  backgroundColor: node.props.defaultValue ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                  justifyContent: node.props.defaultValue ? 'flex-end' : 'flex-start',
                }}
              >
                <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
              </span>
            </div>
          );
        case 'radio':
          return (
            <div className="flex flex-wrap gap-3 text-xs">
              {(node.props.options || ['Option A', 'Option B']).map((opt, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full border flex items-center justify-center"
                    style={{ borderColor: idx === 0 ? 'var(--yuzu-accent)' : 'var(--yuzu-border-strong)' }}
                  >
                    {idx === 0 && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--yuzu-accent)' }} />}
                  </span>
                  {opt}
                </span>
              ))}
            </div>
          );
        case 'select':
        case 'dropdown':
          return (
            <div
              className="px-2.5 py-1.5 border text-xs flex items-center justify-between rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span>{(node.props.options || ['Choose...'])[0]}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
            </div>
          );
        case 'slider': {
          const min = node.props.min ?? 0;
          const max = node.props.max ?? 100;
          const val = Number(node.props.defaultValue ?? 50);
          const pct = Math.max(0, Math.min(100, ((val - min) / Math.max(1, max - min)) * 100));
          return (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                <span>{node.props.label || 'Slider'}</span>
                <span className="tabular-nums">{val}</span>
              </div>
              <div className="h-1.5 rounded-full relative" style={{ backgroundColor: 'var(--yuzu-hairline)' }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--yuzu-accent)' }} />
                <span
                  className="w-3 h-3 rounded-full absolute top-1/2 -translate-y-1/2 -translate-x-1/2 border bg-white"
                  style={{ left: `${pct}%`, borderColor: 'var(--yuzu-accent)' }}
                />
              </div>
            </div>
          );
        }
        case 'progress': {
          const pct = Math.max(0, Math.min(100, ((node.props.progressValue ?? 50) / Math.max(1, node.props.max ?? 100)) * 100));
          return (
            <div className="space-y-1">
              <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--yuzu-hairline)' }}>
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--yuzu-accent)' }} />
              </div>
              <div className="text-[10px] tabular-nums text-right" style={{ color: 'var(--yuzu-text-subtle)' }}>
                {node.props.progressValue ?? 50} / {node.props.max ?? 100}
              </div>
            </div>
          );
        }
        case 'data-display':
          return (
            <div className="p-2.5 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              {node.props.label && <div className="text-[10.5px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>{node.props.label}</div>}
              <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                <span style={{ fontSize: node.style.fontSize || '22px', fontWeight: node.style.fontWeight || '700' }}>
                  {String(node.props.value ?? '0')}
                </span>
                {node.props.unit && (
                  <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {node.props.unit}
                  </span>
                )}
              </div>
            </div>
          );
        case 'table':
          return (
            <div className="overflow-x-auto border rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr style={{ backgroundColor: 'var(--yuzu-header-bg)' }}>
                    {(node.props.headers || ['Col 1', 'Col 2']).map((h, i) => (
                      <th key={i} className="px-2 py-1 text-left font-semibold border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(node.props.rows || []).map((row, rIdx) => (
                    <tr key={rIdx} className="border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2 py-1">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        case 'list':
          return (
            <ul className="list-disc pl-4 space-y-0.5 text-xs">
              {(node.props.items || ['Item 1', 'Item 2']).map((it, idx) => (
                <li key={idx}>{it}</li>
              ))}
            </ul>
          );
        case 'chart': {
          const vals = node.props.chartValues || [25, 55, 40, 80, 65];
          const maxV = Math.max(1, ...vals);
          const labels = node.props.chartLabels || [];
          return (
            <div className="space-y-1">
              <div className="h-20 flex items-end gap-1.5 px-1 pt-2 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                {vals.map((v, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      className="w-full rounded-t-[2px] min-h-[4px]"
                      style={{ height: `${Math.round((v / maxV) * 100)}%`, backgroundColor: 'var(--yuzu-accent)' }}
                    />
                  </div>
                ))}
              </div>
              {labels.length > 0 && (
                <div className="flex gap-1.5 px-1 text-[10px] tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  {vals.map((_, i) => (
                    <div key={i} className="flex-1 text-center truncate">{labels[i] || ''}</div>
                  ))}
                </div>
              )}
            </div>
          );
        }
        case 'modal':
          return (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border text-xs font-medium rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              {node.props.text || 'Open Modal'}
            </span>
          );
        case 'popover':
        case 'tooltip':
          return (
            <div
              className="px-2.5 py-1.5 border text-[11px] rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <span className="font-medium">{node.props.text || 'Hint'}</span>
              {node.props.tooltipText && (
                <span className="ml-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  — {node.props.tooltipText}
                </span>
              )}
            </div>
          );
        case 'accordion': {
          const isOpen = previewAccordionState[node.id] ?? true;
          return (
            <div className="border rounded-[var(--yuzu-control-radius)] overflow-hidden" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewAccordionState((prev) => ({ ...prev, [node.id]: !isOpen }));
                }}
                className="w-full px-2.5 py-1.5 flex items-center justify-between text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--yuzu-header-bg)' }}
              >
                <span>{node.props.accordionTitle || 'Show Details'}</span>
                {isOpen ? <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
              {isOpen && (
                <div className="px-2.5 py-2 text-xs" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {node.props.accordionBody || 'Expandable body text'}
                </div>
              )}
            </div>
          );
        }
        case 'tabs': {
          const tabNames = node.props.tabsList || ['Tab 1', 'Tab 2'];
          const activeIdx = previewTabsState[node.id] ?? 0;
          const children = node.children || [];
          return (
            <div className="space-y-2">
              <div className="flex border-b gap-1" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                {tabNames.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewTabsState((prev) => ({ ...prev, [node.id]: i }));
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium border-b-2 cursor-pointer whitespace-nowrap"
                    style={{
                      borderColor: activeIdx === i ? 'var(--yuzu-accent)' : 'transparent',
                      color: activeIdx === i ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div style={layoutChildClass()} className="min-h-[40px]">
                {children.length === 0 ? (
                  <div className="p-3 border border-dashed text-center text-[11px]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}>
                    Drop parts here
                  </div>
                ) : (
                  children.map((ch) => renderCanvasNode(ch))
                )}
              </div>
            </div>
          );
        }
        case 'container':
        case 'row':
        case 'column':
        case 'grid':
        case 'flex':
        case 'stack':
        case 'card':
        default: {
          const children = node.children || [];
          return (
            <div className="space-y-1.5">
              {node.props.caption && (
                <div className="text-[10.5px] font-medium uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  {node.props.caption}
                </div>
              )}
              <div style={layoutChildClass()} className="min-h-[38px]">
                {children.length === 0 ? (
                  <div className="p-2.5 border border-dashed text-center text-[11px] rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}>
                    Drop components into {node.label}
                  </div>
                ) : (
                  children.map((ch) => renderCanvasNode(ch))
                )}
              </div>
            </div>
          );
        }
      }
    };

    return (
      <div
        key={node.id}
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          setDragNodeId(node.id);
          setDragLibraryType(null);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragNodeId(null);
          setDropTargetId(null);
        }}
        onDragOver={(e) => {
          if (!isContainer) return;
          e.preventDefault();
          e.stopPropagation();
          setDropTargetId(node.id);
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          if (dropTargetId === node.id) setDropTargetId(null);
        }}
        onDrop={(e) => {
          if (!isContainer) return;
          handleDropOnContainer(node.id, e);
        }}
        onClick={(e) => selectCanvasNode(node.id, e)}
        className={`relative group/node transition-all cursor-pointer ${
          isContainer || node.type === 'card' ? 'border p-2.5' : 'p-1.5 border'
        }`}
        style={{
          ...inlineStyle,
          borderStyle: isDropOver ? 'dashed' : isSelected ? 'solid' : showGuides ? 'dashed' : isContainer || node.type === 'card' ? 'solid' : 'solid',
          borderWidth: isSelected || isDropOver ? '1.5px' : node.style.borderWidth || (isContainer || node.type === 'card' ? '1px' : '1px'),
          borderColor:
            isDropOver || isSelected
              ? 'var(--yuzu-accent)'
              : showGuides
              ? 'var(--yuzu-border-strong)'
              : isContainer || node.type === 'card'
              ? node.style.borderColor || 'var(--yuzu-hairline)'
              : 'transparent',
          backgroundColor:
            node.style.backgroundColor ||
            (node.type === 'card' ? 'var(--yuzu-surface)' : 'transparent'),
          outline: isSelected ? '2px solid var(--yuzu-accent-soft)' : 'none',
        }}
      >
        {isSelected && (
          <div
            className="absolute -top-4 left-0 z-10 px-1.5 py-0.2 text-[9.5px] font-semibold rounded-t-[3px] whitespace-nowrap"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            {node.label}{node.hidden ? ' (hidden)' : ''}
          </div>
        )}
        {renderInner()}
      </div>
    );
  };

  // Layers tree renderer
  const renderLayerItems = (nodes: VisualNode[], depth = 0): React.ReactNode =>
    nodes.map((n) => {
      const isSelected = selectedIds.includes(n.id);
      const hasChildren = Boolean(n.children && n.children.length > 0);
      const isContainer = isContainerNodeType(n.type);
      const expanded = expandedLayerIds[n.id] ?? true;
      const isRenaming = renamingNodeId === n.id;

      return (
        <div key={n.id}>
          <div
            onClick={(e) => selectCanvasNode(n.id, e)}
            onDoubleClick={() => {
              setRenamingNodeId(n.id);
              setRenameDraft(n.label);
            }}
            className="group flex items-center gap-1 pr-1.5 py-1 text-[11.5px] cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
            style={{
              paddingLeft: `${6 + depth * 14}px`,
              backgroundColor: isSelected ? 'var(--yuzu-accent-soft)' : 'transparent',
              color: isSelected ? 'var(--yuzu-accent)' : n.hidden ? 'var(--yuzu-text-subtle)' : 'var(--yuzu-text)',
            }}
          >
            {isContainer ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedLayerIds((prev) => ({ ...prev, [n.id]: !expanded }));
                }}
                aria-label={expanded ? 'Collapse layer' : 'Expand layer'}
                className="p-0.5 cursor-pointer"
              >
                {expanded ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronRight className="w-3 h-3" aria-hidden="true" />}
              </button>
            ) : (
              <span className="w-4" />
            )}

            {isRenaming ? (
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => {
                  if (renameDraft.trim()) {
                    handleUpdateNode(n.id, (cur) => ({ ...cur, label: renameDraft.trim() }));
                  }
                  setRenamingNodeId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (renameDraft.trim()) {
                      handleUpdateNode(n.id, (cur) => ({ ...cur, label: renameDraft.trim() }));
                    }
                    setRenamingNodeId(null);
                  } else if (e.key === 'Escape') {
                    setRenamingNodeId(null);
                  }
                }}
                className="flex-1 min-w-0 px-1 py-0 border text-[11px] rounded outline-none"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-accent)', color: 'var(--yuzu-text)' }}
              />
            ) : (
              <span className="flex-1 min-w-0 truncate">{n.label}</span>
            )}

            <div className="flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 shrink-0">
              <button
                type="button"
                title={n.hidden ? 'Show' : 'Hide'}
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpdateNode(n.id, (cur) => ({ ...cur, hidden: !cur.hidden }));
                }}
                className="p-0.5 hover:bg-[var(--yuzu-active-tint)] rounded cursor-pointer"
              >
                {n.hidden ? <EyeOff className="w-3 h-3" aria-hidden="true" /> : <Eye className="w-3 h-3" aria-hidden="true" />}
              </button>
              <button
                type="button"
                title="Move Up"
                onClick={(e) => {
                  e.stopPropagation();
                  commitVisualDoc({ ...visualDoc, nodes: moveVisualNodeInList(visualDoc.nodes, n.id, -1) });
                }}
                className="p-0.5 hover:bg-[var(--yuzu-active-tint)] rounded cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Move Down"
                onClick={(e) => {
                  e.stopPropagation();
                  commitVisualDoc({ ...visualDoc, nodes: moveVisualNodeInList(visualDoc.nodes, n.id, 1) });
                }}
                className="p-0.5 hover:bg-[var(--yuzu-active-tint)] rounded cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Duplicate"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDuplicateNode(n.id);
                }}
                className="p-0.5 hover:bg-[var(--yuzu-active-tint)] rounded cursor-pointer"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  commitVisualDoc({ ...visualDoc, nodes: removeVisualNodeFromTree(visualDoc.nodes, n.id) });
                  setSelectedIds((prev) => prev.filter((x) => x !== n.id));
                }}
                className="p-0.5 hover:bg-[var(--yuzu-red-soft)] rounded cursor-pointer"
                style={{ color: 'var(--yuzu-red)' }}
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
          {hasChildren && expanded && renderLayerItems(n.children!, depth + 1)}
        </div>
      );
    });

  // Root canvas layout style
  const rootCanvasStyle: React.CSSProperties =
    visualDoc.rootLayout === 'grid'
      ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }
      : visualDoc.rootLayout === 'flex'
      ? { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'flex-start' }
      : { display: 'flex', flexDirection: 'column', gap: '10px' };

  const activeCodeFile = project.files[editingFilePath]?.content || '';
  const allFilePaths = Object.keys(project.files);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs" style={{ backgroundColor: 'var(--yuzu-bg)' }}>
      {/* TOP TOOLBAR */}
      <header
        className="px-3 py-2 border-b flex items-center justify-between gap-2 overflow-x-auto shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-xs truncate max-w-[180px]">
                {project.manifest.displayName}
              </span>
              <SaveStatusIndicator
                status={autosave.status}
                errorMsg={autosave.errorMsg}
                onRetry={() => void autosave.saveNow()}
              />
            </div>
          </div>

          <span className="h-4 w-px shrink-0" style={{ backgroundColor: 'var(--yuzu-hairline)' }} />

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={!history.canUndo}
              onClick={history.undo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-1.5 rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!history.canRedo}
              onClick={history.redo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="p-1.5 rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Mode switcher */}
          <div
            className="flex items-center border p-0.5 rounded-[var(--yuzu-control-radius)] shrink-0"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {(['visual', 'hybrid', 'code'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeChange(m)}
                className="px-2 py-0.5 text-[11px] font-medium capitalize cursor-pointer rounded-[3px] whitespace-nowrap"
                style={{
                  backgroundColor: visualDoc.mode === m ? 'var(--yuzu-surface)' : 'transparent',
                  color: visualDoc.mode === m ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  boxShadow: visualDoc.mode === m ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Responsive Preview Width */}
          <div
            className="hidden sm:flex items-center border p-0.5 rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {(['standard', 'narrow', 'compact'] as PreviewWidthMode[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPreviewWidthMode(w)}
                className="px-2 py-0.5 text-[10.5px] cursor-pointer rounded-[3px] whitespace-nowrap"
                style={{
                  backgroundColor: previewWidthMode === w ? 'var(--yuzu-surface)' : 'transparent',
                  color: previewWidthMode === w ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                }}
              >
                {PREVIEW_WIDTH_MAP[w].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className="px-2 py-1 border flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <LayoutTemplate className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Templates</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWizard(true)}
            title="Guided Setup Wizard"
            className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            title="Project Settings"
            className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {onExportZip && (
            <button
              type="button"
              onClick={() => onExportZip(project)}
              title="Export ZIP"
              className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void autosave.saveNow()}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            Save
          </button>

          <button
            type="button"
            onClick={() => void onInstallLocal(project)}
            className="px-2.5 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Install
          </button>
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {visualDoc.mode === 'code' ? (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden border-r" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              <div
                className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[11px]"
                style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {allFilePaths.map((fp) => (
                    <button
                      key={fp}
                      type="button"
                      onClick={() => setEditingFilePath(fp)}
                      className="px-2 py-0.5 border cursor-pointer font-mono rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
                      style={{
                        borderColor: editingFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                        color: editingFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                        backgroundColor: editingFilePath === fp ? 'var(--yuzu-surface)' : 'transparent',
                      }}
                    >
                      {fp}
                    </button>
                  ))}
                </div>
                <span className="shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  @yuzu-code-only preserved
                </span>
              </div>
              <div className="flex-1 min-h-0">
                <ExtCodeEditor
                  value={activeCodeFile}
                  onChange={handleCodeChange}
                  language={editingFilePath.endsWith('.json') ? 'json' : 'javascript'}
                />
              </div>
            </div>
            <div className="w-full lg:w-[360px] h-64 lg:h-auto shrink-0 flex flex-col">
              <div
                className="px-3 py-1.5 border-b flex items-center justify-between text-[11px] font-medium"
                style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <span>Live Sandbox Preview</span>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="p-0.5 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  aria-label="Reload preview"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <ExtensionSandboxWidget
                  extension={previewRecord}
                  grantedPermissions={project.manifest.permissions}
                  initialState={visualDoc.initialState}
                  bridge={bridge}
                  theme={theme}
                  reloadKey={reloadKey}
                  onLog={(level, message) =>
                    setConsoleLogs((prev) => [
                      { id: Math.random().toString(36).slice(2), level, message, time: new Date().toLocaleTimeString() },
                      ...prev.slice(0, 79),
                    ])
                  }
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex overflow-hidden relative">
            {/* LEFT PANEL: COMPONENT LIBRARY / LAYERS */}
            {showLeftPanel && (
              <aside
                className="w-[240px] lg:w-[264px] shrink-0 border-r flex flex-col min-h-0"
                style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div
                  className="px-2 pt-2 border-b flex items-center justify-between gap-1 shrink-0"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  <div className="flex items-center gap-0.5 flex-1">
                    {([
                      { id: 'components', label: 'Components', icon: Plus },
                      { id: 'layers', label: 'Layers', icon: Layers },
                    ] as const).map((t) => {
                      const Ic = t.icon;
                      const active = leftTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setLeftTab(t.id)}
                          className="flex-1 pb-2 pt-1 text-[11.5px] font-medium flex items-center justify-center gap-1 border-b-2 cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                            color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                          }}
                        >
                          <Ic className="w-3.5 h-3.5" aria-hidden="true" />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLeftPanel(false)}
                    aria-label="Collapse left panel"
                    className="p-1 mb-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {leftTab === 'components' ? (
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div className="p-2.5 space-y-2 border-b shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search 33 parts..."
                          className="w-full pl-7 pr-2 py-1 border text-[11.5px] rounded-[var(--yuzu-control-radius)] outline-none"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {GROUPS.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setActiveGroup(g)}
                            className="px-1.5 py-0.5 text-[10px] border rounded-[3px] cursor-pointer"
                            style={{
                              borderColor: activeGroup === g ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                              backgroundColor: activeGroup === g ? 'var(--yuzu-accent-soft)' : 'transparent',
                              color: activeGroup === g ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                            }}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                      {filteredLibrary.length === 0 ? (
                        <div className="p-4 text-center text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          No components match "{searchQuery}".
                        </div>
                      ) : (
                        filteredLibrary.map((item) => {
                          const Icon = getComponentIcon(item.type);
                          const preview = renderMiniComponentPreview(item.type);
                          return (
                            <div
                              key={item.type}
                              draggable
                              onDragStart={(e) => {
                                setDragLibraryType(item.type);
                                setDragNodeId(null);
                                e.dataTransfer.effectAllowed = 'copy';
                              }}
                              onDragEnd={() => {
                                setDragLibraryType(null);
                                setDropTargetId(null);
                                setDropZoneRoot(false);
                              }}
                              onClick={() => handleAddComponent(item.type)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleAddComponent(item.type);
                                }
                              }}
                              className="p-2 border rounded-[var(--yuzu-control-radius)] cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors space-y-1"
                              style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                                  <span className="font-medium text-[11.5px] truncate">{item.label}</span>
                                </div>
                                {preview || (
                                  <span className="text-[9.5px] shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                    {item.isContainer ? 'Container' : item.group}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
                                {item.description}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div className="px-3 py-2 border-b text-[10.5px] flex items-center justify-between shrink-0" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                      <span>Double-click to rename</span>
                      <span className="tabular-nums">{visualDoc.nodes.length} root</span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-1.5">
                      {visualDoc.nodes.length === 0 ? (
                        <div className="p-4 text-center text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                          No layers yet. Add parts from Components.
                        </div>
                      ) : (
                        renderLayerItems(visualDoc.nodes)
                      )}
                    </div>
                  </div>
                )}
              </aside>
            )}

            {/* CENTER: VISUAL CANVAS (and Hybrid code split) */}
            <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
              {/* Canvas sub-toolbar */}
              <div
                className="px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 overflow-x-auto"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="flex items-center gap-1.5 shrink-0">
                  {!showLeftPanel && (
                    <button
                      type="button"
                      onClick={() => setShowLeftPanel(true)}
                      aria-label="Open left panel"
                      className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                    >
                      <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <span className="text-[11px] font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Layout</span>
                  <div className="flex items-center border p-0.5 rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                    {(['stack', 'grid', 'flex'] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => commitVisualDoc({ ...visualDoc, rootLayout: l })}
                        className="px-2 py-0.5 text-[10.5px] capitalize cursor-pointer rounded-[3px]"
                        style={{
                          backgroundColor: visualDoc.rootLayout === l ? 'var(--yuzu-accent-soft)' : 'transparent',
                          color: visualDoc.rootLayout === l ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                        }}
                      >
                        {l}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowGrid((v) => !v)}
                    title="Toggle grid overlay"
                    className="px-1.5 py-0.5 border text-[10.5px] rounded-[var(--yuzu-control-radius)] cursor-pointer"
                    style={{
                      borderColor: showGrid ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      color: showGrid ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGuides((v) => !v)}
                    title="Toggle alignment guides"
                    className="px-1.5 py-0.5 border text-[10.5px] rounded-[var(--yuzu-control-radius)] cursor-pointer"
                    style={{
                      borderColor: showGuides ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      color: showGuides ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    Guides
                  </button>
                </div>

                {/* Selected Node Quick Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  {selectedNode && (
                    <>
                      <button
                        type="button"
                        onClick={handleCopyNode}
                        title="Copy (Ctrl+C)"
                        className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {clipboardNode && (
                        <button
                          type="button"
                          onClick={handlePasteNode}
                          title="Paste (Ctrl+V)"
                          className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          commitVisualDoc({
                            ...visualDoc,
                            nodes: groupVisualNodeIntoContainer(visualDoc.nodes, selectedNode.id),
                          })
                        }
                        title="Wrap in Container"
                        className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateNode(selectedNode.id)}
                        title="Duplicate"
                        className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteSelected}
                        title="Delete (Del)"
                        className="p-1 hover:bg-[var(--yuzu-red-soft)] rounded cursor-pointer"
                        style={{ color: 'var(--yuzu-red)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="h-3.5 w-px mx-0.5" style={{ backgroundColor: 'var(--yuzu-hairline)' }} />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowBottomDrawer((v) => !v)}
                    aria-label="Toggle bottom drawer"
                    className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  >
                    {showBottomDrawer ? <PanelBottomClose className="w-3.5 h-3.5" aria-hidden="true" /> : <PanelBottomOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                  {!showRightPanel && (
                    <button
                      type="button"
                      onClick={() => setShowRightPanel(true)}
                      aria-label="Open properties panel"
                      className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                    >
                      <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Hybrid code-only banner */}
              {visualDoc.mode === 'hybrid' && (
                <div
                  className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] shrink-0"
                  style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <span className="flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    Hybrid Mode — Visual edits sync schema automatically while <code className="font-mono">@yuzu-code-only</code> logic is preserved.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleModeChange('code')}
                    className="underline cursor-pointer shrink-0 font-medium"
                    style={{ color: 'var(--yuzu-accent)' }}
                  >
                    Open Full Code
                  </button>
                </div>
              )}

              {/* Scrollable WYSIWYG Canvas */}
              <div
                className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  backgroundImage: showGrid
                    ? 'radial-gradient(var(--yuzu-hairline) 1px, transparent 1px)'
                    : undefined,
                  backgroundSize: showGrid ? '18px 18px' : undefined,
                }}
                onClick={() => setSelectedIds([])}
              >
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropZoneRoot(true);
                  }}
                  onDragLeave={() => setDropZoneRoot(false)}
                  onDrop={(e) => handleDropOnContainer(null, e)}
                  className="w-full h-fit min-h-[260px] border rounded-[var(--yuzu-card-radius)] p-4 transition-all"
                  style={{
                    maxWidth: PREVIEW_WIDTH_MAP[previewWidthMode].width,
                    backgroundColor: 'var(--yuzu-surface)',
                    borderColor: dropZoneRoot ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    borderStyle: dropZoneRoot ? 'dashed' : 'solid',
                    boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
                  }}
                >
                  {visualDoc.nodes.length === 0 ? (
                    <div className="py-10 px-4 text-center space-y-4">
                      <div className="w-10 h-10 mx-auto rounded-[var(--yuzu-control-radius)] border flex items-center justify-center" style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}>
                        <Sparkles className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-display font-semibold text-sm">Start Designing Your Widget</h3>
                        <p className="text-[11.5px] max-w-sm mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Drag components from the left panel onto this canvas, click a part to insert it, or start with a ready-made template.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {(['heading', 'data-display', 'button', 'progress'] as VisualComponentType[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddComponent(t, null);
                            }}
                            className="px-2.5 py-1 border text-[11px] font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            + Add {t}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowTemplates(true);
                          }}
                          className="px-3 py-1 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          Browse Templates ({WIDGET_TEMPLATE_PRESETS.length})
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={rootCanvasStyle}>
                      {visualDoc.nodes.map((node) => renderCanvasNode(node))}
                    </div>
                  )}
                </div>
              </div>

              {/* Hybrid Inline Code-Only Editor */}
              {visualDoc.mode === 'hybrid' && (
                <div className="h-44 border-t shrink-0 flex flex-col" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div
                    className="px-3 py-1 border-b text-[10.5px] flex items-center justify-between"
                    style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                  >
                    <span className="font-mono">@yuzu-code-only custom logic block</span>
                    <span>Preserved on visual edits</span>
                  </div>
                  <div className="flex-1 min-h-0">
                    <ExtCodeEditor
                      value={visualDoc.codeOnlyBody}
                      onChange={(code) => commitVisualDoc({ ...visualDoc, codeOnlyBody: code }, false)}
                      language="javascript"
                    />
                  </div>
                </div>
              )}
            </main>

            {/* RIGHT PANEL: PROPERTIES INSPECTOR */}
            {showRightPanel && (
              <aside
                className="w-[272px] lg:w-[300px] shrink-0 border-l flex flex-col min-h-0"
                style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div
                  className="px-3 py-2 border-b flex items-center justify-between shrink-0"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[11.5px] truncate">
                      {selectedNode ? selectedNode.label : 'Widget Canvas'}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {selectedNode ? selectedNode.type : `${visualDoc.nodes.length} components`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRightPanel(false)}
                    aria-label="Collapse inspector"
                    className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  >
                    <PanelRightClose className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* 5 Inspector Tabs */}
                <div
                  className="grid grid-cols-5 border-b shrink-0"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  {([
                    { id: 'content', label: 'Content' },
                    { id: 'layout', label: 'Layout' },
                    { id: 'appearance', label: 'Style' },
                    { id: 'behavior', label: 'Action' },
                    { id: 'data', label: 'Data' },
                  ] as Array<{ id: InspectorTab; label: string }>).map((tab) => {
                    const active = inspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setInspectorTab(tab.id)}
                        className="py-1.5 text-[10.5px] font-medium border-b-2 cursor-pointer"
                        style={{
                          borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                          color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[11.5px]">
                  {!selectedNode ? (
                    <div className="space-y-3">
                      <div className="p-2.5 border rounded-[var(--yuzu-control-radius)] text-[11px]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                        Select a component on the canvas or in Layers to edit its properties.
                      </div>
                      <label className="block space-y-1">
                        <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Root Layout</span>
                        <select
                          value={visualDoc.rootLayout}
                          onChange={(e) => commitVisualDoc({ ...visualDoc, rootLayout: e.target.value as VisualBuilderDocument['rootLayout'] })}
                          className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          <option value="stack">Vertical Stack</option>
                          <option value="grid">Two-Column Grid</option>
                          <option value="flex">Wrapping Row (Flex)</option>
                        </select>
                      </label>

                      <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                        <div className="flex items-center justify-between">
                          <span className="font-medium flex items-center gap-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                            Required Permissions
                            <ContextualHelpTip
                              title="Permissions"
                              body="Widgets only access IDE features you grant. Click Sync Required to add missing ones automatically."
                            />
                          </span>
                          {missingPermissions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextPerms = Array.from(new Set([...project.manifest.permissions, ...missingPermissions]));
                                applyVisualDocImmediate(visualDoc, { ...project.manifest, permissions: nextPerms });
                                onNotice('ok', 'Synced required widget permissions.');
                              }}
                              className="text-[10.5px] font-medium underline cursor-pointer"
                              style={{ color: 'var(--yuzu-accent)' }}
                            >
                              Sync ({missingPermissions.length})
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {project.manifest.permissions.map((p) => (
                            <span
                              key={p}
                              className="px-1.5 py-0.5 border text-[10px] font-mono rounded-[3px]"
                              style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : inspectorTab === 'content' ? (
                    <div className="space-y-2.5">
                      <label className="block space-y-1">
                        <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Layer Name</span>
                        <input
                          type="text"
                          value={selectedNode.label}
                          onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, label: e.target.value }))}
                          className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] outline-none"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>

                      {['text', 'heading', 'button', 'badge', 'checkbox', 'toggle', 'modal', 'popover', 'tooltip'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Display Text</span>
                          <input
                            type="text"
                            value={selectedNode.props.text || ''}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, text: e.target.value } }))}
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] outline-none"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'heading' && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Heading Level</span>
                          <select
                            value={selectedNode.props.headingLevel || 3}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, headingLevel: Number(e.target.value) as 1 | 2 | 3 | 4 } }))}
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <option value={1}>H1 (Largest)</option>
                            <option value={2}>H2 (Title)</option>
                            <option value={3}>H3 (Section)</option>
                            <option value={4}>H4 (Small)</option>
                          </select>
                        </label>
                      )}

                      {['input', 'textarea', 'slider', 'data-display'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Label</span>
                          <input
                            type="text"
                            value={selectedNode.props.label || ''}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, label: e.target.value } }))}
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] outline-none"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'data-display' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Value</span>
                            <input
                              type="text"
                              value={String(selectedNode.props.value ?? '')}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, value: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Unit</span>
                            <input
                              type="text"
                              value={selectedNode.props.unit || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, unit: e.target.value } }))}
                              placeholder="pts"
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </div>
                      )}

                      {isContainerNodeType(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Section Caption</span>
                          <input
                            type="text"
                            value={selectedNode.props.caption || ''}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, caption: e.target.value } }))}
                            placeholder="Optional header label"
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {['input', 'textarea'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Placeholder</span>
                          <input
                            type="text"
                            value={selectedNode.props.placeholder || ''}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, placeholder: e.target.value } }))}
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {['checkbox', 'toggle'].includes(selectedNode.type) && (
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedNode.props.defaultValue)}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, defaultValue: e.target.checked } }))}
                            className="accent-[var(--yuzu-accent)]"
                          />
                          <span>Default Checked / On</span>
                        </label>
                      )}

                      {['radio', 'select', 'dropdown'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Options (one per line)</span>
                          <textarea
                            rows={4}
                            value={(selectedNode.props.options || []).join('\n')}
                            onChange={(e) =>
                              handleUpdateNode(selectedNode.id, (n) => ({
                                ...n,
                                props: { ...n.props, options: e.target.value.split('\n').filter((l) => l.trim().length > 0) },
                              }))
                            }
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'list' && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>List Items (one per line)</span>
                          <textarea
                            rows={4}
                            value={(selectedNode.props.items || []).join('\n')}
                            onChange={(e) =>
                              handleUpdateNode(selectedNode.id, (n) => ({
                                ...n,
                                props: { ...n.props, items: e.target.value.split('\n').filter((l) => l.trim().length > 0) },
                              }))
                            }
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'tabs' && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Tab Names (comma separated)</span>
                          <input
                            type="text"
                            value={(selectedNode.props.tabsList || []).join(', ')}
                            onChange={(e) =>
                              handleUpdateNode(selectedNode.id, (n) => ({
                                ...n,
                                props: { ...n.props, tabsList: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) },
                              }))
                            }
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {selectedNode.type === 'progress' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Current</span>
                            <input
                              type="number"
                              value={selectedNode.props.progressValue ?? 0}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, progressValue: Number(e.target.value) } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Max</span>
                            <input
                              type="number"
                              value={selectedNode.props.max ?? 100}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, max: Number(e.target.value) || 100 } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </div>
                      )}

                      {selectedNode.type === 'slider' && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <label className="block space-y-1">
                            <span className="text-[10.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>Min</span>
                            <input type="number" value={selectedNode.props.min ?? 0} onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, min: Number(e.target.value) } }))} className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[10.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>Max</span>
                            <input type="number" value={selectedNode.props.max ?? 100} onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, max: Number(e.target.value) } }))} className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[10.5px]" style={{ color: 'var(--yuzu-text-muted)' }}>Step</span>
                            <input type="number" value={selectedNode.props.step ?? 1} onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, step: Number(e.target.value) || 1 } }))} className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                          </label>
                        </div>
                      )}

                      {selectedNode.type === 'chart' && (
                        <>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Values (comma separated)</span>
                            <input
                              type="text"
                              value={(selectedNode.props.chartValues || []).join(', ')}
                              onChange={(e) =>
                                handleUpdateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  props: {
                                    ...n.props,
                                    chartValues: e.target.value.split(',').map((s) => Number(s.trim())).filter((num) => Number.isFinite(num)),
                                  },
                                }))
                              }
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Bar Labels</span>
                            <input
                              type="text"
                              value={(selectedNode.props.chartLabels || []).join(', ')}
                              onChange={(e) =>
                                handleUpdateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  props: { ...n.props, chartLabels: e.target.value.split(',').map((s) => s.trim()) },
                                }))
                              }
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </>
                      )}

                      {selectedNode.type === 'table' && (
                        <>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Headers (comma separated)</span>
                            <input
                              type="text"
                              value={(selectedNode.props.headers || []).join(', ')}
                              onChange={(e) =>
                                handleUpdateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  props: { ...n.props, headers: e.target.value.split(',').map((s) => s.trim()) },
                                }))
                              }
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Rows (one row per line, comma separated)</span>
                            <textarea
                              rows={4}
                              value={(selectedNode.props.rows || []).map((r) => r.join(', ')).join('\n')}
                              onChange={(e) =>
                                handleUpdateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  props: {
                                    ...n.props,
                                    rows: e.target.value
                                      .split('\n')
                                      .filter((l) => l.trim())
                                      .map((l) => l.split(',').map((c) => c.trim())),
                                  },
                                }))
                              }
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </>
                      )}

                      {selectedNode.type === 'accordion' && (
                        <>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Accordion Header</span>
                            <input
                              type="text"
                              value={selectedNode.props.accordionTitle || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, accordionTitle: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Accordion Body</span>
                            <textarea
                              rows={3}
                              value={selectedNode.props.accordionBody || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, accordionBody: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </>
                      )}

                      {selectedNode.type === 'modal' && (
                        <>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Modal Title</span>
                            <input
                              type="text"
                              value={selectedNode.props.modalTitle || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, modalTitle: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Modal Body</span>
                            <textarea
                              rows={3}
                              value={selectedNode.props.modalBody || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, modalBody: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </>
                      )}

                      {['popover', 'tooltip'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Hint Text</span>
                          <input
                            type="text"
                            value={selectedNode.props.tooltipText || ''}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, tooltipText: e.target.value } }))}
                            className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          />
                        </label>
                      )}

                      {['image', 'video'].includes(selectedNode.type) && (
                        <>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Source URL (https:// or /)</span>
                            <input
                              type="text"
                              value={selectedNode.props.src || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, src: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Alt Description</span>
                            <input
                              type="text"
                              value={selectedNode.props.alt || ''}
                              onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, alt: e.target.value } }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>
                        </>
                      )}
                    </div>
                  ) : inspectorTab === 'layout' ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Width</span>
                          <input type="text" placeholder="auto / 100%" value={selectedNode.style.width || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { width: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                        </label>
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Height</span>
                          <input type="text" placeholder="auto / 120px" value={selectedNode.style.height || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { height: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Min Height</span>
                          <input type="text" placeholder="e.g. 80px" value={selectedNode.style.minHeight || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { minHeight: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                        </label>
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Flex Grow</span>
                          <input type="text" placeholder="e.g. 1" value={selectedNode.style.flex || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { flex: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Padding</span>
                          <input type="text" placeholder="e.g. 12px" value={selectedNode.style.padding || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { padding: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                        </label>
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Margin</span>
                          <input type="text" placeholder="e.g. 4px 0" value={selectedNode.style.margin || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { margin: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                        </label>
                      </div>

                      {isContainerNodeType(selectedNode.type) && (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block space-y-1">
                              <span style={{ color: 'var(--yuzu-text-muted)' }}>Gap</span>
                              <input type="text" placeholder="8px" value={selectedNode.style.gap || ''} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { gap: e.target.value || undefined })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                            </label>
                            {selectedNode.type === 'grid' && (
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>Columns</span>
                                <input type="number" min={1} max={6} value={selectedNode.style.columns || 2} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { columns: Math.max(1, Math.min(6, Number(e.target.value) || 2)) })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)] tabular-nums" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                              </label>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block space-y-1">
                              <span style={{ color: 'var(--yuzu-text-muted)' }}>Align</span>
                              <select value={selectedNode.style.align || 'stretch'} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { align: e.target.value as VisualNodeStyle['align'] })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                <option value="stretch">Stretch</option>
                                <option value="start">Start</option>
                                <option value="center">Center</option>
                                <option value="end">End</option>
                              </select>
                            </label>
                            <label className="block space-y-1">
                              <span style={{ color: 'var(--yuzu-text-muted)' }}>Justify</span>
                              <select value={selectedNode.style.justify || 'start'} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { justify: e.target.value as VisualNodeStyle['justify'] })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                <option value="start">Start</option>
                                <option value="center">Center</option>
                                <option value="end">End</option>
                                <option value="between">Space Between</option>
                                <option value="around">Space Around</option>
                              </select>
                            </label>
                          </div>
                        </>
                      )}
                    </div>
                  ) : inspectorTab === 'appearance' ? (
                    <div className="space-y-2.5">
                      {['button', 'badge'].includes(selectedNode.type) && (
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Tone Preset</span>
                          <select value={selectedNode.props.tone || 'default'} onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, props: { ...n.props, tone: e.target.value as VisualNode['props']['tone'] } }))} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                            <option value="default">Neutral Default</option>
                            <option value="accent">Yuzu Accent</option>
                            <option value="green">Success Green</option>
                            <option value="red">Danger Red</option>
                          </select>
                        </label>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Background</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={extractColorHex(selectedNode.style.backgroundColor, '#ffffff')}
                              onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { backgroundColor: e.target.value })}
                              className="w-6 h-6 border rounded cursor-pointer"
                            />
                            <input
                              type="text"
                              placeholder="auto"
                              value={selectedNode.style.backgroundColor || ''}
                              onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { backgroundColor: e.target.value || undefined })}
                              className="flex-1 min-w-0 px-1.5 py-1 border text-[10.5px] font-mono rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </div>
                        </label>
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Text Color</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={extractColorHex(selectedNode.style.color, '#1f2937')}
                              onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { color: e.target.value })}
                              className="w-6 h-6 border rounded cursor-pointer"
                            />
                            <input
                              type="text"
                              placeholder="auto"
                              value={selectedNode.style.color || ''}
                              onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { color: e.target.value || undefined })}
                              className="flex-1 min-w-0 px-1.5 py-1 border text-[10.5px] font-mono rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </div>
                        </label>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <span>Font Size</span>
                          <span className="tabular-nums">{selectedNode.style.fontSize || '13px'}</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={36}
                          value={parseInt(selectedNode.style.fontSize || '13', 10) || 13}
                          onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { fontSize: `${e.target.value}px` })}
                          className="w-full accent-[var(--yuzu-accent)]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Weight</span>
                          <select value={selectedNode.style.fontWeight || '400'} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { fontWeight: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                            <option value="400">Regular</option>
                            <option value="500">Medium</option>
                            <option value="600">SemiBold</option>
                            <option value="700">Bold</option>
                          </select>
                        </label>
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Shadow</span>
                          <select value={selectedNode.style.boxShadow || 'none'} onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { boxShadow: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                            <option value="none">None</option>
                            <option value="sm">Soft</option>
                            <option value="md">Medium</option>
                            <option value="lg">Elevated</option>
                          </select>
                        </label>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <span>Corner Radius</span>
                          <span className="tabular-nums">{selectedNode.style.borderRadius || '6px'}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          value={parseInt(selectedNode.style.borderRadius || '6', 10) || 6}
                          onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { borderRadius: `${e.target.value}px` })}
                          className="w-full accent-[var(--yuzu-accent)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          <span>Opacity</span>
                          <span className="tabular-nums">{Math.round((Number(selectedNode.style.opacity ?? 1) || 1) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={100}
                          value={Math.round((Number(selectedNode.style.opacity ?? 1) || 1) * 100)}
                          onChange={(e) => handleUpdateNodeStyle(selectedNode.id, { opacity: String(Number(e.target.value) / 100) })}
                          className="w-full accent-[var(--yuzu-accent)]"
                        />
                      </div>
                    </div>
                  ) : inspectorTab === 'behavior' ? (
                    <div className="space-y-3">
                      <label className="block space-y-1">
                        <span className="font-medium flex items-center gap-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                          When Clicked
                          <ContextualHelpTip
                            title="Guided Action Builder"
                            body="Choose what happens when a user clicks this component. Only actions supported by the YuzuCode sandbox are listed."
                          />
                        </span>
                        <select
                          value={selectedNode.events?.onClickAction || 'none'}
                          onChange={(e) =>
                            handleUpdateNodeEvents(selectedNode.id, {
                              onClickAction: e.target.value as VisualClickActionType,
                            })
                          }
                          className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        >
                          {Object.entries(WIDGET_ACTION_META).map(([k, meta]) => (
                            <option key={k} value={k}>
                              {meta.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {(() => {
                        const actionKey = (selectedNode.events?.onClickAction || 'none') as VisualClickActionType;
                        const meta = WIDGET_ACTION_META[actionKey];
                        const reqPerm = meta?.requiredPermission;
                        const missingPerm = reqPerm && !project.manifest.permissions.includes(reqPerm);

                        return (
                          <div className="space-y-2.5">
                            <p className="text-[11px] leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
                              {meta?.description}
                            </p>

                            {missingPerm && reqPerm && (
                              <div
                                className="p-2 border rounded-[var(--yuzu-control-radius)] flex items-center justify-between gap-2 text-[11px]"
                                style={{ borderColor: 'var(--yuzu-warning)', backgroundColor: 'rgba(245,158,11,0.08)' }}
                              >
                                <span>Needs <code className="font-mono">{reqPerm}</code></span>
                                <button
                                  type="button"
                                  onClick={() => grantPermission(reqPerm)}
                                  className="px-2 py-0.5 font-semibold rounded-[3px] cursor-pointer shrink-0"
                                  style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                                >
                                  Grant
                                </button>
                              </div>
                            )}

                            {actionKey === 'notify' && (
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>Notification Style</span>
                                <select
                                  value={selectedNode.events?.notificationKind || 'ok'}
                                  onChange={(e) => handleUpdateNodeEvents(selectedNode.id, { notificationKind: e.target.value as 'ok' | 'warn' | 'err' })}
                                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  <option value="ok">Success (Green)</option>
                                  <option value="warn">Warning (Amber)</option>
                                  <option value="err">Error (Red)</option>
                                </select>
                              </label>
                            )}

                            {meta?.paramLabel && actionKey !== 'custom-handler' && (
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>{meta.paramLabel}</span>
                                <input
                                  type="text"
                                  placeholder={meta.paramPlaceholder}
                                  value={selectedNode.events?.actionParam || ''}
                                  onChange={(e) => handleUpdateNodeEvents(selectedNode.id, { actionParam: e.target.value })}
                                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                />
                              </label>
                            )}

                            {actionKey === 'update-widget' || actionKey === 'update-component' ? (
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>Target State Key</span>
                                <input
                                  type="text"
                                  placeholder="status"
                                  value={selectedNode.events?.targetStateKey || ''}
                                  onChange={(e) => handleUpdateNodeEvents(selectedNode.id, { targetStateKey: e.target.value })}
                                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                />
                              </label>
                            ) : null}

                            {actionKey === 'save-data' && (
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>Storage Key</span>
                                <input
                                  type="text"
                                  placeholder="noteText"
                                  value={selectedNode.events?.storageKey || ''}
                                  onChange={(e) => handleUpdateNodeEvents(selectedNode.id, { storageKey: e.target.value })}
                                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                />
                              </label>
                            )}

                            {actionKey === 'custom-handler' && (
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>JS Handler Name</span>
                                <input
                                  type="text"
                                  placeholder="resetTimer"
                                  value={selectedNode.events?.customHandlerName || ''}
                                  onChange={(e) => handleUpdateNodeEvents(selectedNode.id, { customHandlerName: e.target.value })}
                                  className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                />
                              </label>
                            )}
                          </div>
                        );
                      })()}

                      <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedNode.hidden)}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, hidden: e.target.checked }))}
                            className="accent-[var(--yuzu-accent)]"
                          />
                          <span>Hidden in workspace</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedNode.disabled)}
                            onChange={(e) => handleUpdateNode(selectedNode.id, (n) => ({ ...n, disabled: e.target.checked }))}
                            className="accent-[var(--yuzu-accent)]"
                          />
                          <span>Disabled (non-interactive)</span>
                        </label>
                      </div>
                    </div>
                  ) : (
                    /* DATA TAB */
                    <div className="space-y-3">
                      <label className="block space-y-1">
                        <span className="font-medium flex items-center gap-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                          State Key
                          <ContextualHelpTip
                            title="Widget State Key"
                            body="Connects this control to a value inside your widget. Reference it in text using {{key}}."
                          />
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. count"
                          value={selectedNode.props.stateKey || ''}
                          onChange={(e) =>
                            handleUpdateNode(selectedNode.id, (n) => ({
                              ...n,
                              props: { ...n.props, stateKey: e.target.value || undefined },
                              events: { ...n.events, onChangeStateKey: e.target.value || undefined },
                            }))
                          }
                          className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                        />
                      </label>

                      <div className="pt-2 border-t space-y-2.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                        <div className="font-semibold">Data Binding</div>
                        <label className="block space-y-1">
                          <span style={{ color: 'var(--yuzu-text-muted)' }}>Data Source</span>
                          <select
                            value={selectedNode.events?.binding?.source || 'none'}
                            onChange={(e) => {
                              const source = e.target.value as VisualDataSourceKind;
                              handleUpdateNodeEvents(selectedNode.id, {
                                binding:
                                  source === 'none'
                                    ? undefined
                                    : {
                                        source,
                                        key: selectedNode.events?.binding?.key || selectedNode.props.stateKey || '',
                                        expectedType: selectedNode.events?.binding?.expectedType || 'any',
                                        format: selectedNode.events?.binding?.format || 'raw',
                                        updateMode: selectedNode.events?.binding?.updateMode || 'live',
                                      },
                              });
                            }}
                            className="w-full px-2 py-1.5 border rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <option value="none">No External Binding</option>
                            <option value="state">Widget Internal State</option>
                            <option value="editor-code">Active Editor Code</option>
                            <option value="active-file">Active File Metadata</option>
                            <option value="execution-result">Last Execution Result</option>
                            <option value="theme-token">Active Theme Token</option>
                            <option value="connection-port">Connection System Port</option>
                          </select>
                        </label>

                        {selectedNode.events?.binding && selectedNode.events.binding.source !== 'none' && (
                          <>
                            <label className="block space-y-1">
                              <span style={{ color: 'var(--yuzu-text-muted)' }}>Key / Field</span>
                              <input
                                type="text"
                                placeholder="e.g. status, stdout, code"
                                value={selectedNode.events.binding.key}
                                onChange={(e) =>
                                  handleUpdateNodeEvents(selectedNode.id, {
                                    binding: { ...selectedNode.events!.binding!, key: e.target.value },
                                  })
                                }
                                className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]"
                                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                              />
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>Expected Type</span>
                                <select
                                  value={selectedNode.events.binding.expectedType || 'any'}
                                  onChange={(e) =>
                                    handleUpdateNodeEvents(selectedNode.id, {
                                      binding: {
                                        ...selectedNode.events!.binding!,
                                        expectedType: e.target.value as VisualDataValueType,
                                      },
                                    })
                                  }
                                  className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  <option value="any">Any</option>
                                  <option value="string">Text</option>
                                  <option value="number">Number</option>
                                  <option value="boolean">Boolean</option>
                                  <option value="object">Object</option>
                                  <option value="array">List</option>
                                </select>
                              </label>
                              <label className="block space-y-1">
                                <span style={{ color: 'var(--yuzu-text-muted)' }}>Format</span>
                                <select
                                  value={selectedNode.events.binding.format || 'raw'}
                                  onChange={(e) =>
                                    handleUpdateNodeEvents(selectedNode.id, {
                                      binding: {
                                        ...selectedNode.events!.binding!,
                                        format: e.target.value as NonNullable<VisualNodeEvents['binding']>['format'],
                                      },
                                    })
                                  }
                                  className="w-full px-1.5 py-1 border rounded-[var(--yuzu-control-radius)]"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  <option value="raw">Raw</option>
                                  <option value="number">Number</option>
                                  <option value="percent">Percent</option>
                                  <option value="length">Length</option>
                                  <option value="uppercase">Uppercase</option>
                                  <option value="json">JSON</option>
                                </select>
                              </label>
                            </div>
                            {(() => {
                              const mismatch = validateWidgetBindingCompatibility(selectedNode);
                              if (!mismatch) return null;
                              return (
                                <div
                                  className="p-2 border rounded-[var(--yuzu-control-radius)] text-[10.5px] flex items-start gap-1.5"
                                  style={{ borderColor: 'var(--yuzu-warning)', color: 'var(--yuzu-warning)' }}
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                                  <span>{mismatch.message}</span>
                                </div>
                              );
                            })()}
                          </>
                        )}
                      </div>

                      {/* Connection Ports */}
                      <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">Connection Ports</span>
                          <button
                            type="button"
                            onClick={() => {
                              const existing = project.manifest.widget?.ports || [];
                              const nextPorts = [
                                ...existing,
                                {
                                  portId: `port_${existing.length + 1}`,
                                  name: `Port ${existing.length + 1}`,
                                  direction: 'output' as const,
                                  dataType: 'event' as const,
                                },
                              ];
                              applyVisualDocImmediate(visualDoc, {
                                ...project.manifest,
                                widget: {
                                  ...(project.manifest.widget || { defaultColSpan: 6, defaultRowSpan: 5 }),
                                  ports: nextPorts,
                                },
                              });
                            }}
                            className="text-[10.5px] underline cursor-pointer"
                            style={{ color: 'var(--yuzu-accent)' }}
                          >
                            + Add Port
                          </button>
                        </div>
                        {(project.manifest.widget?.ports || []).map((port, idx) => (
                          <div
                            key={port.portId}
                            className="p-1.5 border rounded-[var(--yuzu-control-radius)] flex items-center justify-between gap-1 text-[10.5px]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            <span className="truncate font-mono">{port.portId} · {port.direction}</span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextPorts = (project.manifest.widget?.ports || []).filter((_, i) => i !== idx);
                                applyVisualDocImmediate(visualDoc, {
                                  ...project.manifest,
                                  widget: {
                                    ...(project.manifest.widget || { defaultColSpan: 6, defaultRowSpan: 5 }),
                                    ports: nextPorts,
                                  },
                                });
                              }}
                              className="p-0.5 cursor-pointer"
                              style={{ color: 'var(--yuzu-red)' }}
                            >
                              <X className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            )}
          </div>
        )}

        {/* COLLAPSIBLE BOTTOM DRAWER (Preview, Errors, Warnings, Console, Info) */}
        {visualDoc.mode !== 'code' && showBottomDrawer && (
          <section
            className="h-56 shrink-0 border-t flex flex-col overflow-hidden"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <div
              className="px-3 border-b flex items-center justify-between gap-2 shrink-0"
              style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
            >
              <div className="flex items-center gap-1 overflow-x-auto">
                {([
                  { id: 'preview', label: 'Live Preview', icon: Eye, count: undefined },
                  { id: 'errors', label: 'Errors', icon: AlertCircle, count: errorNotes.length },
                  { id: 'warnings', label: 'Warnings', icon: AlertTriangle, count: warningNotes.length },
                  { id: 'console', label: 'Console', icon: Terminal, count: consoleLogs.length },
                  { id: 'info', label: 'Preview Info', icon: ShieldCheck, count: undefined },
                ] as const).map((t) => {
                  const Ic = t.icon;
                  const active = bottomTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBottomTab(t.id)}
                      className="px-2.5 py-1.5 text-[11px] font-medium flex items-center gap-1 border-b-2 cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                        color:
                          active
                            ? 'var(--yuzu-accent)'
                            : t.id === 'errors' && errorNotes.length > 0
                            ? 'var(--yuzu-red)'
                            : t.id === 'warnings' && warningNotes.length > 0
                            ? 'var(--yuzu-warning)'
                            : 'var(--yuzu-text-muted)',
                      }}
                    >
                      <Ic className="w-3 h-3" aria-hidden="true" />
                      {t.label}
                      {t.count !== undefined && t.count > 0 && (
                        <span className="tabular-nums opacity-80">({t.count})</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {bottomTab === 'preview' && (
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    title="Reload Sandbox"
                    className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowBottomDrawer(false)}
                  aria-label="Close bottom drawer"
                  className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-auto">
              {bottomTab === 'preview' && (
                <div className="h-full w-full flex justify-center p-2" style={{ backgroundColor: 'var(--yuzu-bg)' }}>
                  <div
                    className="h-full border rounded-[var(--yuzu-control-radius)] overflow-hidden"
                    style={{ width: PREVIEW_WIDTH_MAP[previewWidthMode].width, maxWidth: '100%', borderColor: 'var(--yuzu-hairline)' }}
                  >
                    <ExtensionSandboxWidget
                      extension={previewRecord}
                      grantedPermissions={project.manifest.permissions}
                      initialState={visualDoc.initialState}
                      bridge={bridge}
                      theme={theme}
                      reloadKey={reloadKey}
                      onLog={(level, message) =>
                        setConsoleLogs((prev) => [
                          { id: Math.random().toString(36).slice(2), level, message, time: new Date().toLocaleTimeString() },
                          ...prev.slice(0, 79),
                        ])
                      }
                    />
                  </div>
                </div>
              )}

              {bottomTab === 'errors' && (
                <div className="p-3 space-y-1.5">
                  {errorNotes.length === 0 ? (
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-green)' }}>No errors detected.</div>
                  ) : (
                    errorNotes.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => n.targetId && setSelectedIds([n.targetId])}
                        className="p-2 border text-[11px] rounded-[var(--yuzu-control-radius)] cursor-pointer"
                        style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}
                      >
                        {n.message}
                      </div>
                    ))
                  )}
                </div>
              )}

              {bottomTab === 'warnings' && (
                <div className="p-3 space-y-1.5">
                  {warningNotes.length === 0 ? (
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-green)' }}>No warnings detected.</div>
                  ) : (
                    warningNotes.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => n.targetId && setSelectedIds([n.targetId])}
                        className="p-2 border text-[11px] rounded-[var(--yuzu-control-radius)] cursor-pointer"
                        style={{ borderColor: 'var(--yuzu-warning)', color: 'var(--yuzu-text)' }}
                      >
                        {n.message}
                      </div>
                    ))
                  )}
                </div>
              )}

              {bottomTab === 'console' && (
                <div className="p-2 space-y-1 font-mono text-[10.5px] tabular-nums">
                  {consoleLogs.length === 0 ? (
                    <div className="p-1" style={{ color: 'var(--yuzu-text-subtle)' }}>No sandbox console output yet.</div>
                  ) : (
                    consoleLogs.map((l) => (
                      <div key={l.id} className="px-2 py-0.5 border-b flex justify-between gap-2" style={{ borderColor: 'var(--yuzu-hairline)', color: l.level === 'error' ? 'var(--yuzu-red)' : l.level === 'warn' ? 'var(--yuzu-warning)' : 'var(--yuzu-text)' }}>
                        <span>[{l.level.toUpperCase()}] {l.message}</span>
                        <span className="opacity-60 shrink-0">{l.time}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {bottomTab === 'info' && (
                <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] tabular-nums">
                  <div>
                    <div style={{ color: 'var(--yuzu-text-subtle)' }}>Preview Frame</div>
                    <div className="font-semibold">{PREVIEW_WIDTH_MAP[previewWidthMode].label} ({PREVIEW_WIDTH_MAP[previewWidthMode].width})</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--yuzu-text-subtle)' }}>Root Nodes</div>
                    <div className="font-semibold">{visualDoc.nodes.length}</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--yuzu-text-subtle)' }}>Permissions</div>
                    <div className="font-semibold">{project.manifest.permissions.length} granted · {missingPermissions.length} missing</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--yuzu-text-subtle)' }}>Sandbox Policy</div>
                    <div className="font-semibold">Strict iframe isolation</div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* MODALS */}
      {showWizard && (
        <GuidedCreationModal
          kind="widget"
          onClose={() => setShowWizard(false)}
          onApplyWidgetTemplate={handleApplyTemplate}
        />
      )}
      {showTemplates && (
        <TemplatePickerModal
          kind="widget"
          onClose={() => setShowTemplates(false)}
          onSelectWidgetTemplate={handleApplyTemplate}
        />
      )}
      {showSettings && (
        <ProjectSettingsModal
          project={project}
          detectedPermissions={detectedPermissions}
          onUpdateProject={(next) => {
            onChangeProject(next);
            void onSaveProject(next);
          }}
          onDuplicateProject={onDuplicateProject}
          onExportZip={onExportZip}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
