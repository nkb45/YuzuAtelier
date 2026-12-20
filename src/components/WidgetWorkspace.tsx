import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  GripHorizontal,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  PanelTopClose,
  PanelTopOpen,
  Pin,
  Plus,
  RotateCcw,
  Settings2,
  SplitSquareHorizontal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { getCatalogItem } from '../data/catalog';
import {
  GridPanel,
  PanelHeaderMode,
  UiDensity,
  WidgetAppearance,
  WidgetInstance,
  WidgetTypeId,
  WorkspaceLayout,
} from '../types';
import { IconResolver, SELECTABLE_ICONS } from './IconResolver';
import {
  DockZone,
  dockWidgetsIntoTarget,
  resizePanelEdge,
} from '../utils/cppUtils';

interface WidgetWorkspaceProps {
  workspace: WorkspaceLayout;
  editMode: boolean;
  widgetHeadersVisible?: boolean;
  collapsibleWidgetHeaders?: boolean;
  selectedWidgetIdForSettings: string | null;
  showSettingsPanel: boolean;
  onOpenStore: () => void;
  onUpdateWorkspace: (next: WorkspaceLayout) => void;
  onAddWidgetAt: (
    type: WidgetTypeId,
    col?: number,
    row?: number,
    dockTarget?: { targetPanelId: string; zone: DockZone },
    customDefId?: string,
    extensionId?: string
  ) => void;
  onOpenWidgetSettings: (widgetId: string) => void;
  onCloseSettingsPanel: () => void;
  onDuplicateWidget: (widgetId: string) => void;
  onCloseWidget: (widgetId: string) => void;
  renderWidgetBody: (widget: WidgetInstance) => React.ReactNode;
}

const SHADOW_MAP: Record<WidgetAppearance['shadow'], string> = {
  none: 'none',
  sm: '0 1px 2px rgba(0, 0, 0, 0.08)',
  md: '0 4px 12px rgba(0, 0, 0, 0.12)',
  lg: '0 10px 24px rgba(0, 0, 0, 0.18)',
};

const DOCK_LABEL: Record<DockZone, string> = {
  left: 'Dock Left',
  right: 'Dock Right',
  top: 'Dock Top',
  bottom: 'Dock Bottom',
  'center-tab': 'Merge as Tab',
};

export function WidgetWorkspace({
  workspace,
  editMode,
  widgetHeadersVisible = true,
  collapsibleWidgetHeaders = true,
  selectedWidgetIdForSettings,
  showSettingsPanel,
  onOpenStore,
  onUpdateWorkspace,
  onAddWidgetAt,
  onOpenWidgetSettings,
  onCloseSettingsPanel,
  onDuplicateWidget,
  onCloseWidget,
  renderWidgetBody,
}: WidgetWorkspaceProps) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [maximizedPanelId, setMaximizedPanelId] = useState<string | null>(null);
  const [mobileActivePanelId, setMobileActivePanelId] = useState<string | null>(null);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsNarrowViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (workspace.panels.length === 0) {
      setMobileActivePanelId(null);
      return;
    }
    if (!mobileActivePanelId || !workspace.panels.some((p) => p.id === mobileActivePanelId)) {
      const editorPanel = workspace.panels.find((p) =>
        p.widgetIds.some((wid) => workspace.widgets[wid]?.type === 'code-editor')
      );
      setMobileActivePanelId(editorPanel?.id || workspace.panels[0].id);
    }
  }, [workspace.panels, workspace.widgets, mobileActivePanelId]);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    panelId: string;
    widgetId: string;
  } | null>(null);

  const [dockHover, setDockHover] = useState<{ panelId: string; zone: DockZone } | null>(null);

  const [resizingState, setResizingState] = useState<{
    panelId: string;
    edges: Array<'left' | 'right' | 'top' | 'bottom'>;
    startX: number;
    startY: number;
    snapshotPanels: GridPanel[];
  } | null>(null);

  useEffect(() => {
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  useEffect(() => {
    const clearDock = () => setDockHover(null);
    window.addEventListener('dragend', clearDock);
    window.addEventListener('drop', clearDock);
    return () => {
      window.removeEventListener('dragend', clearDock);
      window.removeEventListener('drop', clearDock);
    };
  }, []);

  // Esc closes Widget Settings Drawer or Restores Maximized Panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (maximizedPanelId) {
        e.preventDefault();
        setMaximizedPanelId(null);
      } else if (showSettingsPanel) {
        e.preventDefault();
        onCloseSettingsPanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSettingsPanel, maximizedPanelId, onCloseSettingsPanel]);

  const gridCols = workspace.gridCols || 24;
  const maxRow = Math.max(1, workspace.panels.reduce((acc, p) => Math.max(acc, p.row + p.rowSpan), 0));

  useEffect(() => {
    if (!editMode && resizingState) {
      setResizingState(null);
    }
  }, [editMode, resizingState]);

  useEffect(() => {
    if (!resizingState || !editMode) return;

    const snapMaxRow = Math.max(
      1,
      resizingState.snapshotPanels.reduce((acc, p) => Math.max(acc, p.row + p.rowSpan), 0)
    );
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    if (resizingState.edges.length === 2) {
      document.body.style.cursor = 'nwse-resize';
    } else if (resizingState.edges[0] === 'left' || resizingState.edges[0] === 'right') {
      document.body.style.cursor = 'ew-resize';
    } else {
      document.body.style.cursor = 'ns-resize';
    }

    const isPanelLocked = (p: GridPanel) => {
      const aw = workspace.widgets[p.activeWidgetId] || workspace.widgets[p.widgetIds[0]];
      return Boolean(aw?.appearance.locked);
    };

    const getMinSpans = (p: GridPanel) => {
      const aw = workspace.widgets[p.activeWidgetId] || workspace.widgets[p.widgetIds[0]];
      const cat = aw ? getCatalogItem(aw.type) : null;
      return {
        minColSpan: cat?.minColSpan ?? 1,
        minRowSpan: cat?.minRowSpan ?? 1,
      };
    };

    const handleMove = (e: MouseEvent) => {
      const container = gridRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const colWidth = Math.max(18, rect.width / gridCols);
      const rowStep =
        resizingState.snapshotPanels.length > 0
          ? Math.max(
              18,
              (rect.height - Math.max(0, snapMaxRow - 1) * workspace.gridGap) / snapMaxRow +
                workspace.gridGap
            )
          : workspace.rowHeight + workspace.gridGap;

      const dx = e.clientX - resizingState.startX;
      const dy = e.clientY - resizingState.startY;
      const deltaCols = Math.round(dx / colWidth);
      const deltaRows = Math.round(dy / rowStep);

      const anchorSnap = resizingState.snapshotPanels.find((p) => p.id === resizingState.panelId);
      if (!anchorSnap) return;
      const { minColSpan, minRowSpan } = getMinSpans(anchorSnap);

      let nextPanels = resizingState.snapshotPanels;
      for (const edge of resizingState.edges) {
        const delta = edge === 'left' || edge === 'right' ? deltaCols : deltaRows;
        if (delta !== 0) {
          nextPanels = resizePanelEdge(nextPanels, {
            panelId: resizingState.panelId,
            edge,
            delta,
            minColSpan: Math.max(1, minColSpan),
            minRowSpan: Math.max(1, minRowSpan),
            maxRowSpan: 48,
            totalCols: gridCols,
            isPanelLocked,
          });
        }
      }

      const changed =
        nextPanels.length !== workspace.panels.length ||
        nextPanels.some((np, idx) => {
          const cp = workspace.panels[idx];
          return (
            !cp ||
            np.id !== cp.id ||
            np.col !== cp.col ||
            np.row !== cp.row ||
            np.colSpan !== cp.colSpan ||
            np.rowSpan !== cp.rowSpan
          );
        });

      if (changed) {
        onUpdateWorkspace({
          ...workspace,
          panels: nextPanels,
        });
      }
    };

    const handleUp = () => {
      setResizingState(null);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [resizingState, editMode, workspace, gridCols, onUpdateWorkspace]);

  const computeDockZone = (e: React.DragEvent<HTMLElement>): DockZone => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / Math.max(1, rect.width);
    const yPct = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (xPct < 0.25) return 'left';
    if (xPct > 0.75) return 'right';
    if (yPct < 0.25) return 'top';
    if (yPct > 0.75) return 'bottom';
    return 'center-tab';
  };

  const handleSetActiveTab = (panelId: string, widgetId: string) => {
    onUpdateWorkspace({
      ...workspace,
      panels: workspace.panels.map((p) => (p.id === panelId ? { ...p, activeWidgetId: widgetId } : p)),
    });
  };

  const updateWidgetAppearanceById = (widgetId: string, patch: Partial<WidgetAppearance>) => {
    const w = workspace.widgets[widgetId];
    if (!w) return;
    onUpdateWorkspace({
      ...workspace,
      widgets: {
        ...workspace.widgets,
        [widgetId]: {
          ...w,
          appearance: { ...w.appearance, ...patch },
        },
      },
    });
  };

  const handleDockWidgetsToTarget = (
    sourcePanelId: string,
    widgetIds: string[],
    targetPanelId: string,
    zone: DockZone,
    activeWidgetId?: string
  ) => {
    const nextPanels = dockWidgetsIntoTarget({
      panels: workspace.panels,
      sourcePanelId,
      widgetIds,
      activeWidgetId,
      targetPanelId,
      zone,
      newPanelId: `panel_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      totalCols: gridCols,
    });
    if (nextPanels !== workspace.panels) {
      onUpdateWorkspace({ ...workspace, panels: nextPanels });
    }
  };

  const parseNewWidgetTransfer = (
    raw: string
  ): { type: WidgetTypeId; customDefId?: string; extensionId?: string } | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as {
          kind?: string;
          customDefId?: string;
          extensionId?: string;
          type?: WidgetTypeId;
        };
        if (parsed.kind === 'custom' && parsed.customDefId) {
          return { type: 'custom-widget', customDefId: parsed.customDefId };
        }
        if (parsed.kind === 'extension-widget' && parsed.extensionId) {
          return { type: 'extension-widget', extensionId: parsed.extensionId };
        }
        if (parsed.type) {
          return { type: parsed.type, customDefId: parsed.customDefId, extensionId: parsed.extensionId };
        }
      } catch {
        return null;
      }
    }
    return { type: trimmed as WidgetTypeId };
  };

  const handleReorderTab = (panelId: string, widgetId: string, dir: -1 | 1) => {
    onUpdateWorkspace({
      ...workspace,
      panels: workspace.panels.map((p) => {
        if (p.id !== panelId) return p;
        const idx = p.widgetIds.indexOf(widgetId);
        const nextIdx = idx + dir;
        if (idx === -1 || nextIdx < 0 || nextIdx >= p.widgetIds.length) return p;
        const copy = [...p.widgetIds];
        [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
        return { ...p, widgetIds: copy };
      }),
    });
  };

  const handleExtractTabToPanel = (panelId: string, widgetId: string) => {
    const srcPanel = workspace.panels.find((p) => p.id === panelId);
    if (!srcPanel || srcPanel.widgetIds.length <= 1) return;

    const remaining = srcPanel.widgetIds.filter((id) => id !== widgetId);
    const splitHoriz = srcPanel.colSpan >= 4;
    const splitVert = !splitHoriz && srcPanel.rowSpan >= 4;

    const halfSpan = Math.max(1, Math.floor(srcPanel.colSpan / 2));
    const topH = Math.max(1, Math.floor(srcPanel.rowSpan / 2));

    const newPanel: GridPanel = splitHoriz
      ? {
          id: `panel_${Date.now().toString(36)}`,
          col: srcPanel.col + halfSpan,
          row: srcPanel.row,
          colSpan: srcPanel.colSpan - halfSpan,
          rowSpan: srcPanel.rowSpan,
          widgetIds: [widgetId],
          activeWidgetId: widgetId,
        }
      : splitVert
      ? {
          id: `panel_${Date.now().toString(36)}`,
          col: srcPanel.col,
          row: srcPanel.row + topH,
          colSpan: srcPanel.colSpan,
          rowSpan: srcPanel.rowSpan - topH,
          widgetIds: [widgetId],
          activeWidgetId: widgetId,
        }
      : {
          id: `panel_${Date.now().toString(36)}`,
          col: 0,
          row: maxRow,
          colSpan: gridCols,
          rowSpan: srcPanel.rowSpan,
          widgetIds: [widgetId],
          activeWidgetId: widgetId,
        };

    const nextPanels = workspace.panels.map((p) =>
      p.id === panelId
        ? {
            ...p,
            colSpan: splitHoriz ? halfSpan : p.colSpan,
            rowSpan: splitVert ? topH : p.rowSpan,
            widgetIds: remaining,
            activeWidgetId: p.activeWidgetId === widgetId ? remaining[0] : p.activeWidgetId,
          }
        : p
    );
    nextPanels.push(newPanel);
    onUpdateWorkspace({ ...workspace, panels: nextPanels });
  };

  const handleSplitPanel = (panelId: string, direction: 'horizontal' | 'vertical') => {
    const src = workspace.panels.find((p) => p.id === panelId);
    if (!src) return;
    const activeW = workspace.widgets[src.activeWidgetId];
    if (!activeW) return;

    const newWidgetId = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const clonedWidget: WidgetInstance = {
      ...activeW,
      id: newWidgetId,
      appearance: { ...activeW.appearance },
      state: JSON.parse(JSON.stringify(activeW.state)),
    };

    let updatedSrc = { ...src };
    let newPanel: GridPanel;
    if (direction === 'horizontal' && src.colSpan >= 4) {
      const leftW = Math.floor(src.colSpan / 2);
      const rightW = src.colSpan - leftW;
      updatedSrc = { ...src, colSpan: leftW };
      newPanel = {
        id: `panel_${Date.now().toString(36)}`,
        col: src.col + leftW,
        row: src.row,
        colSpan: rightW,
        rowSpan: src.rowSpan,
        widgetIds: [newWidgetId],
        activeWidgetId: newWidgetId,
      };
    } else {
      const topH = Math.max(1, Math.floor(src.rowSpan / 2));
      const botH = Math.max(1, src.rowSpan - topH);
      updatedSrc = { ...src, rowSpan: topH };
      newPanel = {
        id: `panel_${Date.now().toString(36)}`,
        col: src.col,
        row: src.row + topH,
        colSpan: src.colSpan,
        rowSpan: botH,
        widgetIds: [newWidgetId],
        activeWidgetId: newWidgetId,
      };
    }

    onUpdateWorkspace({
      ...workspace,
      widgets: { ...workspace.widgets, [newWidgetId]: clonedWidget },
      panels: workspace.panels.map((p) => (p.id === panelId ? updatedSrc : p)).concat(newPanel),
    });
  };

  const selectedWidget = selectedWidgetIdForSettings
    ? workspace.widgets[selectedWidgetIdForSettings]
    : null;
  const selectedPanel = selectedWidgetIdForSettings
    ? workspace.panels.find((p) => p.widgetIds.includes(selectedWidgetIdForSettings))
    : null;

  const updateSelectedAppearance = (patch: Partial<WidgetAppearance>) => {
    if (!selectedWidget) return;
    updateWidgetAppearanceById(selectedWidget.id, patch);
  };

  const updateSelectedState = (patch: Record<string, unknown>) => {
    if (!selectedWidget) return;
    onUpdateWorkspace({
      ...workspace,
      widgets: {
        ...workspace.widgets,
        [selectedWidget.id]: {
          ...selectedWidget,
          state: { ...selectedWidget.state, ...patch },
        },
      },
    });
  };

  const resetSelectedAppearance = () => {
    if (!selectedWidget) return;
    const cat = getCatalogItem(selectedWidget.type);
    updateSelectedAppearance({
      backgroundColor: '',
      textColor: '',
      borderColor: '',
      borderWidth: 1,
      borderRadius: 0,
      opacity: 1,
      shadow: 'none',
      headerVisible: true,
      headerMode: 'standard',
      density: 'comfortable',
      pinned: false,
      locked: false,
      minimized: false,
      fontSize: undefined,
      title: cat.name,
      icon: cat.icon,
    });
  };

  const maximizedPanel = maximizedPanelId
    ? workspace.panels.find((p) => p.id === maximizedPanelId) || null
    : null;

  const renderDockPreviewOverlay = (panelId: string) => {
    if (!dockHover || dockHover.panelId !== panelId) return null;
    const z = dockHover.zone;
    const boxClass =
      z === 'left'
        ? 'left-1 top-1 bottom-1 w-[calc(50%-6px)]'
        : z === 'right'
        ? 'right-1 top-1 bottom-1 w-[calc(50%-6px)]'
        : z === 'top'
        ? 'top-1 left-1 right-1 h-[calc(50%-6px)]'
        : z === 'bottom'
        ? 'bottom-1 left-1 right-1 h-[calc(50%-6px)]'
        : 'inset-2';
    return (
      <div
        className={`pointer-events-none absolute z-30 border-2 flex items-center justify-center ${boxClass}`}
        style={{
          backgroundColor: 'var(--yuzu-accent-soft)',
          borderColor: 'var(--yuzu-accent)',
          borderRadius: 'var(--yuzu-card-radius)',
        }}
      >
        <span
          className="px-2.5 py-1 text-[11px] font-semibold shadow-sm"
          style={{
            backgroundColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-accent-text)',
            borderRadius: 'var(--yuzu-control-radius)',
          }}
        >
          {DOCK_LABEL[z]}
        </span>
      </div>
    );
  };

  const renderPanelContent = (panel: GridPanel, isMaxOverlay: boolean) => {
    const activeWidget =
      workspace.widgets[panel.activeWidgetId] || workspace.widgets[panel.widgetIds[0]];
    if (!activeWidget) return null;

    const app = activeWidget.appearance;
    const isTabbed = panel.widgetIds.length > 1;
    const headerMode: PanelHeaderMode = app.headerMode || 'standard';
    const isLocked = Boolean(app.locked);
    const isPinned = Boolean(app.pinned);
    const isMinimized = Boolean(app.minimized) && !isMaxOverlay;
    const canToggleHeader = collapsibleWidgetHeaders && !isTabbed && !isMinimized;
    const showPanelHeader = isTabbed || isMinimized ? true : widgetHeadersVisible && app.headerVisible;
    const useHairlineCollapse =
      !isMaxOverlay && workspace.gridGap === 0 && app.borderWidth === 1 && !app.borderColor;
    const isFlushRight = panel.col + panel.colSpan >= gridCols;
    const isFlushBottom = panel.row + panel.rowSpan >= maxRow;

    const densityScale =
      app.density === 'compact' ? 'text-[11px]' : app.density === 'spacious' ? 'text-[13px]' : '';

    return (
      <section
        key={isMaxOverlay ? `max-${panel.id}` : panel.id}
        data-testid={`widget-panel-${activeWidget.type}`}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({
            x: e.clientX,
            y: e.clientY,
            panelId: panel.id,
            widgetId: activeWidget.id,
          });
        }}
        onDragOver={(e) => {
          if (isMaxOverlay || isNarrowViewport) return;
          const isNewWidgetDrag = e.dataTransfer.types.includes('application/x-yuzucode-new-widget');
          const isExistingMoveDrag =
            editMode &&
            (e.dataTransfer.types.includes('application/x-yuzucode-widget-tab') ||
              e.dataTransfer.types.includes('application/x-yuzucode-panel-move'));
          if (isNewWidgetDrag || isExistingMoveDrag) {
            e.preventDefault();
            e.stopPropagation();
            const zone = computeDockZone(e);
            if (dockHover?.panelId !== panel.id || dockHover.zone !== zone) {
              setDockHover({ panelId: panel.id, zone });
            }
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          if (dockHover?.panelId === panel.id) setDockHover(null);
        }}
        onDrop={(e) => {
          const zone = computeDockZone(e);
          setDockHover(null);

          const newWidgetRaw = e.dataTransfer.getData('application/x-yuzucode-new-widget');
          if (newWidgetRaw) {
            const parsedNew = parseNewWidgetTransfer(newWidgetRaw);
            if (parsedNew) {
              e.preventDefault();
              e.stopPropagation();
              onAddWidgetAt(
                parsedNew.type,
                panel.col,
                panel.row,
                { targetPanelId: panel.id, zone },
                parsedNew.customDefId,
                parsedNew.extensionId
              );
              return;
            }
          }

          if (!editMode) return;

          const raw =
            e.dataTransfer.getData('application/x-yuzucode-widget-tab') ||
            e.dataTransfer.getData('application/x-yuzucode-panel-move');
          if (!raw) return;
          try {
            const parsed = JSON.parse(raw) as {
              sourcePanelId?: string;
              widgetIds?: string[];
              widgetId?: string;
              activeWidgetId?: string;
            };
            const ids = Array.isArray(parsed.widgetIds)
              ? parsed.widgetIds
              : parsed.widgetId
              ? [parsed.widgetId]
              : [];
            if (parsed.sourcePanelId && ids.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              handleDockWidgetsToTarget(
                parsed.sourcePanelId,
                ids,
                panel.id,
                zone,
                parsed.activeWidgetId
              );
            }
          } catch {
            // ignore
          }
        }}
        className={`flex flex-col min-h-0 min-w-0 overflow-hidden relative group ${
          isMaxOverlay ? 'w-full h-full z-40' : ''
        } ${densityScale}`}
        style={{
          ...(isMaxOverlay
            ? {}
            : isNarrowViewport
            ? {
                flex: isMinimized ? '0 0 auto' : '1 1 0%',
                minHeight: 0,
                width: '100%',
              }
            : {
                gridColumn: `${panel.col + 1} / span ${panel.colSpan}`,
                gridRow: `${panel.row + 1} / span ${isMinimized ? 1 : panel.rowSpan}`,
              }),
          backgroundColor: app.backgroundColor || 'var(--yuzu-surface)',
          color: app.textColor || 'var(--yuzu-text)',
          borderColor: app.borderColor || 'var(--yuzu-hairline)',
          borderStyle: 'solid',
          ...(isNarrowViewport && !isMaxOverlay
            ? {
                borderTopWidth: '0px',
                borderLeftWidth: '0px',
                borderRightWidth: '0px',
                borderBottomWidth: '0px',
              }
            : useHairlineCollapse
            ? {
                borderTopWidth: '0px',
                borderLeftWidth: '0px',
                borderRightWidth: isFlushRight ? '0px' : '1px',
                borderBottomWidth: isFlushBottom ? '0px' : '1px',
              }
            : {
                borderWidth: `${app.borderWidth}px`,
              }),
          borderRadius:
            app.borderRadius > 0 ? `${app.borderRadius}px` : 'var(--yuzu-radius, 0px)',
          opacity: app.opacity,
          boxShadow: SHADOW_MAP[app.shadow] || 'var(--yuzu-shadow, none)',
          fontSize: app.fontSize ? `${app.fontSize}px` : undefined,
        }}
      >
        {/* 5-Zone Live Drop Highlight Overlay */}
        {renderDockPreviewOverlay(panel.id)}

        {/* Panel Header / Tab Bar */}
        {showPanelHeader ? (
          <div
            draggable={editMode && !isLocked && !isMaxOverlay && !isNarrowViewport}
            title={
              editMode && !isLocked && !isMaxOverlay && !isNarrowViewport
                ? 'Drag header to dock into Left / Right / Top / Bottom / Tab zones'
                : undefined
            }
            onDragStart={(e) => {
              if (!editMode || isLocked || isMaxOverlay || isNarrowViewport) {
                e.preventDefault();
                return;
              }
              if ((e.target as HTMLElement).closest('[data-no-drag="true"]')) {
                e.preventDefault();
                return;
              }
              e.dataTransfer.setData(
                'application/x-yuzucode-panel-move',
                JSON.stringify({
                  sourcePanelId: panel.id,
                  widgetIds: panel.widgetIds,
                  activeWidgetId: activeWidget.id,
                })
              );
              e.dataTransfer.effectAllowed = 'move';
            }}
            className={`border-b flex items-center justify-between gap-2 shrink-0 select-none ${
              headerMode === 'compact'
                ? 'px-2.5 py-0.5 min-h-[28px]'
                : headerMode === 'minimal'
                ? 'px-2.5 py-0.5 min-h-[28px]'
                : 'px-3 py-0.5 min-h-[34px]'
            } ${editMode && !isLocked && !isMaxOverlay && !isNarrowViewport ? 'cursor-grab active:cursor-grabbing' : ''}`}
            style={{
              backgroundColor: 'var(--yuzu-header-bg)',
              borderColor: app.borderColor || 'var(--yuzu-hairline)',
            }}
          >
            <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
              {editMode && !isLocked && !isMaxOverlay && !isNarrowViewport && (
                <span
                  className="p-0.5 shrink-0 opacity-75"
                  aria-hidden="true"
                >
                  <GripHorizontal className="w-3.5 h-3.5" />
                </span>
              )}

              {panel.widgetIds.map((wId) => {
                const w = workspace.widgets[wId];
                if (!w) return null;
                const isTabActive = w.id === activeWidget.id;
                const canDragTab = editMode && !w.appearance.locked && !isMaxOverlay && !isNarrowViewport;
                return (
                  <div
                    key={w.id}
                    draggable={canDragTab}
                    onDragStart={(e) => {
                      if (!canDragTab) {
                        e.preventDefault();
                        return;
                      }
                      e.stopPropagation();
                      e.dataTransfer.setData(
                        'application/x-yuzucode-widget-tab',
                        JSON.stringify({
                          sourcePanelId: panel.id,
                          widgetIds: [w.id],
                          activeWidgetId: w.id,
                        })
                      );
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    className={`flex items-center gap-1.5 px-2 text-xs shrink-0 transition-colors ${
                      headerMode === 'compact' || headerMode === 'minimal' ? 'py-0.5' : 'py-1'
                    }`}
                    style={{
                      backgroundColor:
                        isTabbed && isTabActive ? 'var(--yuzu-active-tint)' : 'transparent',
                      borderBottom:
                        isTabbed && isTabActive
                          ? '2px solid var(--yuzu-accent)'
                          : '2px solid transparent',
                      borderRadius: 'var(--yuzu-control-radius)',
                      color: isTabActive ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                      fontWeight: isTabActive ? 600 : 400,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleSetActiveTab(panel.id, w.id)}
                      className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {headerMode !== 'minimal' && (
                        <IconResolver
                          name={w.appearance.icon}
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: isTabActive ? 'var(--yuzu-accent)' : 'var(--yuzu-text-subtle)' }}
                        />
                      )}
                      <span className="truncate max-w-[140px]">{w.appearance.title}</span>
                    </button>
                    {isTabbed && !w.appearance.locked && (
                      <button
                        type="button"
                        onClick={() => onCloseWidget(w.id)}
                        aria-label={`Close ${w.appearance.title}`}
                        className="opacity-45 hover:opacity-100 cursor-pointer p-0.5"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}

              {isPinned && (
                <Pin className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-label="Pinned" />
              )}
              {isLocked && (
                <Lock className="w-3 h-3 shrink-0" style={{ color: 'var(--yuzu-text-subtle)' }} aria-label="Locked" />
              )}
            </div>

            <div
              data-no-drag="true"
              className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                editMode || isMaxOverlay || canToggleHeader
                  ? 'opacity-75 group-hover:opacity-100 focus-within:opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
              }`}
            >
              {editMode && isTabbed && !isLocked && (
                <button
                  type="button"
                  onClick={() => handleExtractTabToPanel(panel.id, activeWidget.id)}
                  title="Extract tab into separate panel"
                  aria-label={`Extract ${activeWidget.appearance.title} to panel`}
                  className="p-1 rounded-[var(--yuzu-control-radius)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  <SplitSquareHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}

              {canToggleHeader && (
                <button
                  type="button"
                  onClick={() => updateWidgetAppearanceById(activeWidget.id, { headerVisible: false })}
                  title="Close header bar (collapse)"
                  aria-label={`Close header bar (collapse) (${activeWidget.appearance.title})`}
                  className="p-1 rounded-[var(--yuzu-control-radius)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  <PanelTopClose className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}

              {!isMaxOverlay && (
                <button
                  type="button"
                  onClick={() => updateWidgetAppearanceById(activeWidget.id, { minimized: !isMinimized })}
                  title={isMinimized ? 'Expand Panel' : 'Collapse Panel'}
                  aria-label={isMinimized ? `Expand ${activeWidget.appearance.title}` : `Collapse ${activeWidget.appearance.title}`}
                  className="p-1 rounded-[var(--yuzu-control-radius)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  {isMinimized ? <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => setMaximizedPanelId((curr) => (curr === panel.id ? null : panel.id))}
                title={isMaxOverlay ? 'Restore Panel (Esc)' : 'Maximize Panel'}
                aria-label={isMaxOverlay ? `Restore ${activeWidget.appearance.title}` : `Maximize ${activeWidget.appearance.title}`}
                className="p-1 rounded-[var(--yuzu-control-radius)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                style={{ color: isMaxOverlay ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)' }}
              >
                {isMaxOverlay ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>

              <button
                type="button"
                onClick={() => onOpenWidgetSettings(activeWidget.id)}
                title="Widget Settings"
                aria-label={`Settings for ${activeWidget.appearance.title}`}
                className="p-1 rounded-[var(--yuzu-control-radius)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {!isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    if (isMaxOverlay) setMaximizedPanelId(null);
                    onCloseWidget(activeWidget.id);
                  }}
                  title="Close Widget"
                  aria-label={`Close ${activeWidget.appearance.title}`}
                  className="p-1 rounded-[var(--yuzu-control-radius)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            data-no-drag="true"
            className={`absolute top-1 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-1 py-0.5 border shadow-sm transition-opacity rounded-[var(--yuzu-control-radius)] ${
              editMode
                ? 'opacity-85 hover:opacity-100'
                : canToggleHeader && widgetHeadersVisible
                ? 'opacity-65 hover:opacity-100 group-hover:opacity-100 focus-within:opacity-100'
                : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
            }`}
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-border)',
            }}
          >
            {canToggleHeader && widgetHeadersVisible && (
              <button
                type="button"
                onClick={() => updateWidgetAppearanceById(activeWidget.id, { headerVisible: true })}
                title="Open header bar"
                aria-label={`Open header bar (${activeWidget.appearance.title})`}
                className="p-0.5 cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.08] rounded-[var(--yuzu-control-radius)]"
                style={{ color: 'var(--yuzu-accent)' }}
              >
                <PanelTopOpen className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
            {editMode && !isLocked && !isMaxOverlay && !isNarrowViewport && (
              <span
                draggable
                title="Drag to move or dock widget"
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    'application/x-yuzucode-panel-move',
                    JSON.stringify({
                      sourcePanelId: panel.id,
                      widgetIds: panel.widgetIds,
                      activeWidgetId: activeWidget.id,
                    })
                  );
                  e.dataTransfer.effectAllowed = 'move';
                }}
                className="p-0.5 cursor-grab active:cursor-grabbing"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                <GripHorizontal className="w-3 h-3" aria-hidden="true" />
              </span>
            )}
            <button
              type="button"
              onClick={() => setMaximizedPanelId((curr) => (curr === panel.id ? null : panel.id))}
              title={isMaxOverlay ? 'Restore Panel (Esc)' : 'Maximize Panel'}
              aria-label={isMaxOverlay ? `Restore ${activeWidget.appearance.title}` : `Maximize ${activeWidget.appearance.title}`}
              className="p-0.5 cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.08] rounded-[var(--yuzu-control-radius)]"
              style={{ color: isMaxOverlay ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)' }}
            >
              {isMaxOverlay ? <Minimize2 className="w-3 h-3" aria-hidden="true" /> : <Maximize2 className="w-3 h-3" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenWidgetSettings(activeWidget.id)}
              title="Widget Settings"
              aria-label={`Open settings for ${activeWidget.appearance.title}`}
              className="p-0.5 cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.08] rounded-[var(--yuzu-control-radius)]"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              <Settings2 className="w-3 h-3" aria-hidden="true" />
            </button>
            {!isLocked && (
              <button
                type="button"
                onClick={() => {
                  if (isMaxOverlay) setMaximizedPanelId(null);
                  onCloseWidget(activeWidget.id);
                }}
                title="Close Widget"
                aria-label={`Close ${activeWidget.appearance.title}`}
                className="p-0.5 cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.08] rounded-[var(--yuzu-control-radius)]"
                style={{ color: 'var(--yuzu-text-muted)' }}
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Widget Body */}
        {!isMinimized && (
          <div className="flex-1 min-h-0 overflow-hidden">{renderWidgetBody(activeWidget)}</div>
        )}

        {/* Edge & Corner Resize Handles (Only active during Widget Edit Mode) */}
        {editMode && !isLocked && !isMaxOverlay && !isMinimized && !isNarrowViewport && (
          <>
            {panel.row > 0 && (
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label={`Resize top edge of ${activeWidget.appearance.title}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setResizingState({
                    panelId: panel.id,
                    edges: ['top'],
                    startX: e.clientX,
                    startY: e.clientY,
                    snapshotPanels: workspace.panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] })),
                  });
                }}
                className="absolute top-0 left-2 right-2 h-1.5 cursor-ns-resize z-20 transition-colors hover:bg-[var(--yuzu-accent)]/40"
              />
            )}

            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label={`Resize bottom edge of ${activeWidget.appearance.title}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setResizingState({
                  panelId: panel.id,
                  edges: ['bottom'],
                  startX: e.clientX,
                  startY: e.clientY,
                  snapshotPanels: workspace.panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] })),
                });
              }}
              className="absolute bottom-0 left-2 right-2 h-1.5 cursor-ns-resize z-20 transition-colors hover:bg-[var(--yuzu-accent)]/40"
            />

            {panel.col > 0 && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={`Resize left edge of ${activeWidget.appearance.title}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setResizingState({
                    panelId: panel.id,
                    edges: ['left'],
                    startX: e.clientX,
                    startY: e.clientY,
                    snapshotPanels: workspace.panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] })),
                  });
                }}
                className="absolute left-0 top-2 bottom-2 w-1.5 cursor-ew-resize z-20 transition-colors hover:bg-[var(--yuzu-accent)]/40"
              />
            )}

            {panel.col + panel.colSpan < gridCols && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={`Resize right edge of ${activeWidget.appearance.title}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setResizingState({
                    panelId: panel.id,
                    edges: ['right'],
                    startX: e.clientX,
                    startY: e.clientY,
                    snapshotPanels: workspace.panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] })),
                  });
                }}
                className="absolute right-0 top-2 bottom-2 w-1.5 cursor-ew-resize z-20 transition-colors hover:bg-[var(--yuzu-accent)]/40"
              />
            )}

            <div
              role="separator"
              aria-label={`Resize ${activeWidget.appearance.title}`}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const cornerEdges: Array<'right' | 'bottom'> =
                  panel.col + panel.colSpan < gridCols ? ['right', 'bottom'] : ['bottom'];
                setResizingState({
                  panelId: panel.id,
                  edges: cornerEdges,
                  startX: e.clientX,
                  startY: e.clientY,
                  snapshotPanels: workspace.panels.map((p) => ({ ...p, widgetIds: [...p.widgetIds] })),
                });
              }}
              className={`absolute right-0 bottom-0 w-3.5 h-3.5 z-20 transition-opacity ${
                panel.col + panel.colSpan < gridCols ? 'cursor-nwse-resize' : 'cursor-ns-resize'
              } ${editMode ? 'opacity-70 hover:opacity-100' : 'opacity-20 group-hover:opacity-75 hover:!opacity-100'}`}
              style={{
                background: 'linear-gradient(135deg, transparent 50%, var(--yuzu-accent) 50%)',
              }}
            />
          </>
        )}
      </section>
    );
  };

  return (
    <div className="flex-1 min-w-0 h-full flex overflow-hidden relative">
      {/* Edit Mode Banner */}
      {editMode && workspace.panels.length > 0 && !maximizedPanel && (
        <div
          className="yuzu-glass absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 border text-[11px] font-medium pointer-events-none shadow-2xl"
          style={{
            borderColor: 'var(--yuzu-accent)',
            color: 'var(--yuzu-text)',
            borderRadius: 'var(--yuzu-card-radius)',
          }}
        >
          Edit Mode · Drag headers or tabs to dock into zones · Drag any panel edge to resize
        </div>
      )}

      {/* Main Hybrid Grid Canvas (non-scrolling fixed viewport workspace) */}
      <div
        data-testid="workspace-canvas"
        className="flex-1 min-w-0 min-h-0 h-full overflow-hidden p-0 relative"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-yuzucode-new-widget')) {
            e.preventDefault();
          }
        }}
        onDrop={(e) => {
          setDockHover(null);
          const rawNew = e.dataTransfer.getData('application/x-yuzucode-new-widget');
          if (!rawNew) return;
          const parsedNew = parseNewWidgetTransfer(rawNew);
          if (!parsedNew) return;
          e.preventDefault();
          onAddWidgetAt(parsedNew.type, undefined, undefined, undefined, parsedNew.customDefId);
        }}
      >
        {maximizedPanel ? (
          <div className="w-full h-full relative">{renderPanelContent(maximizedPanel, true)}</div>
        ) : workspace.panels.length === 0 ? (
          <div
            data-testid="blank-workspace"
            className="h-full flex flex-col items-center justify-center p-10 text-center gap-3.5"
            style={{ backgroundColor: 'var(--yuzu-surface)' }}
          >
            <div
              className="w-12 h-12 border flex items-center justify-center shadow-xs"
              style={{
                backgroundColor: 'var(--yuzu-accent-soft)',
                borderColor: 'var(--yuzu-border)',
                color: 'var(--yuzu-accent)',
                borderRadius: 'var(--yuzu-card-radius)',
              }}
            >
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-display font-bold text-base">Blank Workspace</h2>
            <p className="text-xs max-w-md leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
              Your workspace starts clean. Open the Widget Store or pick one of the 11 Layout Presets from the Top Bar or Activity Bar.
            </p>
            <button
              type="button"
              onClick={onOpenStore}
              className="mt-1 px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs hover:brightness-95"
              style={{
                backgroundColor: 'var(--yuzu-accent)',
                color: 'var(--yuzu-accent-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Widget Store</span>
            </button>
          </div>
        ) : isNarrowViewport ? (
          <div
            ref={gridRef}
            data-testid="widget-grid"
            className="flex flex-col relative w-full h-full min-h-0 overflow-hidden"
          >
            {workspace.panels.length > 1 && (
              <div
                role="tablist"
                aria-label="Workspace panels"
                className="flex items-center overflow-x-auto border-b shrink-0"
                style={{
                  backgroundColor: 'var(--yuzu-header-bg)',
                  borderColor: 'var(--yuzu-border)',
                }}
              >
                {[...workspace.panels]
                  .sort((a, b) => a.row - b.row || a.col - b.col)
                  .map((panel) => {
                    const w =
                      workspace.widgets[panel.activeWidgetId] ||
                      workspace.widgets[panel.widgetIds[0]];
                    if (!w) return null;
                    const isSelected = (mobileActivePanelId || workspace.panels[0].id) === panel.id;
                    return (
                      <button
                        key={panel.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setMobileActivePanelId(panel.id)}
                        className="px-3 py-1.5 text-[11px] font-medium flex items-center gap-1.5 border-r shrink-0 cursor-pointer"
                        style={{
                          borderColor: 'var(--yuzu-border)',
                          backgroundColor: isSelected ? 'var(--yuzu-surface)' : 'transparent',
                          color: isSelected ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                          borderBottom: isSelected ? '2px solid var(--yuzu-accent)' : '2px solid transparent',
                        }}
                      >
                        <IconResolver name={w.appearance.icon} className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[120px]">{w.appearance.title}</span>
                      </button>
                    );
                  })}
              </div>
            )}
            {(() => {
              const activeMobilePanel =
                workspace.panels.find((p) => p.id === mobileActivePanelId) || workspace.panels[0];
              return activeMobilePanel ? renderPanelContent(activeMobilePanel, false) : null;
            })()}
          </div>
        ) : (
          <div
            ref={gridRef}
            data-testid="widget-grid"
            className="grid relative w-full h-full min-h-0 overflow-hidden"
            style={{
              gap: workspace.gridGap > 0 ? `${workspace.gridGap}px` : 'var(--yuzu-panel-gap, 0px)',
              gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${maxRow}, minmax(0, 1fr))`,
            }}
          >
            {workspace.panels.map((panel) => renderPanelContent(panel, false))}
          </div>
        )}
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (() => {
        const w = workspace.widgets[contextMenu.widgetId];
        const p = workspace.panels.find((pl) => pl.id === contextMenu.panelId);
        const locked = Boolean(w?.appearance.locked);
        const pinned = Boolean(w?.appearance.pinned);
        const minimized = Boolean(w?.appearance.minimized);
        return (
          <div
            role="menu"
            data-state="open"
            className="yuzu-glass yuzu-dropdown-panel fixed z-50 w-52 border p-1 shadow-2xl text-xs"
            style={{
              left: Math.min(contextMenu.x, window.innerWidth - 220),
              top: Math.min(contextMenu.y, window.innerHeight - 320),
              borderColor: 'var(--yuzu-border)',
              color: 'var(--yuzu-text)',
              borderRadius: 'var(--yuzu-card-radius)',
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onOpenWidgetSettings(contextMenu.widgetId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              Widget Settings
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMaximizedPanelId((curr) => (curr === contextMenu.panelId ? null : contextMenu.panelId));
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              {maximizedPanelId === contextMenu.panelId ? 'Restore Size' : 'Maximize Panel'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                updateWidgetAppearanceById(contextMenu.widgetId, { minimized: !minimized });
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              {minimized ? 'Expand Panel' : 'Collapse Panel'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                updateWidgetAppearanceById(contextMenu.widgetId, { pinned: !pinned });
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5" aria-hidden="true" />
              {pinned ? 'Unpin Widget' : 'Pin Widget'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                updateWidgetAppearanceById(contextMenu.widgetId, { locked: !locked });
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
            >
              {locked ? <Unlock className="w-3.5 h-3.5" aria-hidden="true" /> : <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
              {locked ? 'Unlock Widget' : 'Lock Widget'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDuplicateWidget(contextMenu.widgetId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              Duplicate
            </button>
            {editMode && !locked && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  handleSplitPanel(contextMenu.panelId, 'horizontal');
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
              >
                <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                Split Panel
              </button>
            )}
            {editMode && !locked && p && p.widgetIds.length > 1 && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleExtractTabToPanel(contextMenu.panelId, contextMenu.widgetId);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
                >
                  <SplitSquareHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  Extract Tab to Panel
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleReorderTab(contextMenu.panelId, contextMenu.widgetId, -1);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
                >
                  Move Tab Left
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleReorderTab(contextMenu.panelId, contextMenu.widgetId, 1);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
                >
                  Move Tab Right
                </button>
              </>
            )}
            {!locked && (
              <>
                <div className="my-1 border-t" style={{ borderColor: 'var(--yuzu-border)' }} />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCloseWidget(contextMenu.widgetId);
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-black/5 cursor-pointer"
                  style={{ color: 'var(--yuzu-red)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Close
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* Right-Side Widget Settings Side Panel */}
      {showSettingsPanel && selectedWidget && selectedPanel && (
        <aside
          aria-label="Widget Settings Panel"
          className="fixed inset-0 z-30 w-full md:static md:w-80 h-full border-l flex flex-col shrink-0 overflow-hidden shadow-lg md:shadow-none"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-hairline)',
            color: 'var(--yuzu-text)',
          }}
        >
          <div
            className="px-4 h-10 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: 'var(--yuzu-header-bg)',
              borderColor: 'var(--yuzu-hairline)',
            }}
          >
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-xs tracking-tight truncate">
                Widget Settings
              </h3>
              <p className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                {selectedWidget.appearance.title}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseSettingsPanel}
              aria-label="Close"
              className="p-1.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              style={{ color: 'var(--yuzu-text-muted)', borderRadius: 'var(--yuzu-control-radius)' }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 text-xs">
            {/* Title */}
            <div>
              <label htmlFor="ws-title" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                Widget Name
              </label>
              <input
                id="ws-title"
                type="text"
                value={selectedWidget.appearance.title}
                onChange={(e) => updateSelectedAppearance({ title: e.target.value })}
                className="w-full px-2.5 py-1.5 border outline-none transition-colors rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
              />
            </div>

            {/* Icon */}
            <div>
              <span className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>Icon</span>
              <div className="flex flex-wrap gap-1.5">
                {SELECTABLE_ICONS.map((iconName) => {
                  const activeIcon = selectedWidget.appearance.icon === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => updateSelectedAppearance({ icon: iconName })}
                      aria-label={`Set icon ${iconName}`}
                      className="p-1.5 border cursor-pointer transition-colors rounded-[var(--yuzu-control-radius)]"
                      style={{
                        borderColor: activeIcon ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                        backgroundColor: activeIcon ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                        color: activeIcon ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      <IconResolver name={iconName} className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Header Visibility & Mode */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="ws-header-mode" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Header Mode
                </label>
                <select
                  id="ws-header-mode"
                  value={selectedWidget.appearance.headerMode || 'standard'}
                  onChange={(e) =>
                    updateSelectedAppearance({ headerMode: e.target.value as PanelHeaderMode })
                  }
                  className="w-full px-2.5 py-1.5 border outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                >
                  <option value="standard">Standard</option>
                  <option value="compact">Compact</option>
                  <option value="minimal">Minimal</option>
                </select>
              </div>
              <div>
                <label htmlFor="ws-density" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Density
                </label>
                <select
                  id="ws-density"
                  value={selectedWidget.appearance.density || 'comfortable'}
                  onChange={(e) =>
                    updateSelectedAppearance({ density: e.target.value as UiDensity })
                  }
                  className="w-full px-2.5 py-1.5 border outline-none cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
            </div>

            {/* Toggles: Header, Pin, Lock, Collapse, Auto-Save */}
            <div
              className="border-y divide-y"
              style={{ borderColor: 'var(--yuzu-border)' }}
            >
              <label className="flex items-center justify-between py-2 cursor-pointer" style={{ borderColor: 'var(--yuzu-border)' }}>
                <span className="font-medium">Show Panel Header</span>
                <input
                  type="checkbox"
                  checked={selectedWidget.appearance.headerVisible}
                  onChange={(e) => updateSelectedAppearance({ headerVisible: e.target.checked })}
                  className="accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between py-2 cursor-pointer" style={{ borderColor: 'var(--yuzu-border)' }}>
                <span>Pin Widget</span>
                <input
                  type="checkbox"
                  checked={Boolean(selectedWidget.appearance.pinned)}
                  onChange={(e) => updateSelectedAppearance({ pinned: e.target.checked })}
                  className="accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between py-2 cursor-pointer" style={{ borderColor: 'var(--yuzu-border)' }}>
                <span>Lock Position & Size</span>
                <input
                  type="checkbox"
                  checked={Boolean(selectedWidget.appearance.locked)}
                  onChange={(e) => updateSelectedAppearance({ locked: e.target.checked })}
                  className="accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between py-2 cursor-pointer" style={{ borderColor: 'var(--yuzu-border)' }}>
                <span>Collapse Body</span>
                <input
                  type="checkbox"
                  checked={Boolean(selectedWidget.appearance.minimized)}
                  onChange={(e) => updateSelectedAppearance({ minimized: e.target.checked })}
                  className="accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between py-2 cursor-pointer" style={{ borderColor: 'var(--yuzu-border)' }}>
                <span>Auto-Save Widget State</span>
                <input
                  type="checkbox"
                  checked={selectedWidget.appearance.autoSave !== false}
                  onChange={(e) => updateSelectedAppearance({ autoSave: e.target.checked })}
                  className="accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </label>
            </div>

            {selectedWidget.type === 'code-editor' && (
              <div
                className="p-3 border space-y-2 rounded-[var(--yuzu-control-radius)]"
                style={{
                  backgroundColor: 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-border)',
                }}
              >
                <div className="font-semibold text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Code Editor Options
                </div>
                <label className="flex items-start justify-between gap-2.5 cursor-pointer">
                  <div>
                    <div className="font-medium">Show Combined Input & Output</div>
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                      Display inline stdin & stdout strip below the editor.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={selectedWidget.state.showCombinedIo !== false}
                    onChange={(e) => updateSelectedState({ showCombinedIo: e.target.checked })}
                    className="accent-[var(--yuzu-accent)] cursor-pointer mt-0.5 shrink-0"
                  />
                </label>
              </div>
            )}

            {/* Widget Font Size */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="ws-fontsize" className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Widget Font Size
                </label>
                <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text)' }}>
                  {selectedWidget.appearance.fontSize || 12}px
                </span>
              </div>
              <input
                id="ws-fontsize"
                type="range"
                min={10}
                max={18}
                value={selectedWidget.appearance.fontSize || 12}
                onChange={(e) => updateSelectedAppearance({ fontSize: Number(e.target.value) })}
                className="w-full accent-[var(--yuzu-accent)] cursor-pointer"
              />
            </div>

            {/* Colors */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ws-bg" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Background
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="ws-bg"
                    type="color"
                    value={selectedWidget.appearance.backgroundColor || '#ffffff'}
                    onChange={(e) => updateSelectedAppearance({ backgroundColor: e.target.value })}
                    className="w-8 h-7 border cursor-pointer p-0.5"
                    style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                  />
                  <button
                    type="button"
                    onClick={() => updateSelectedAppearance({ backgroundColor: '' })}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    Auto
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="ws-text" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Text
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="ws-text"
                    type="color"
                    value={selectedWidget.appearance.textColor || '#1b211a'}
                    onChange={(e) => updateSelectedAppearance({ textColor: e.target.value })}
                    className="w-8 h-7 border cursor-pointer p-0.5"
                    style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                  />
                  <button
                    type="button"
                    onClick={() => updateSelectedAppearance({ textColor: '' })}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    Auto
                  </button>
                </div>
              </div>
            </div>

            {/* Border */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ws-border-color" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Border Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="ws-border-color"
                    type="color"
                    value={selectedWidget.appearance.borderColor || '#e2dbc5'}
                    onChange={(e) => updateSelectedAppearance({ borderColor: e.target.value })}
                    className="w-8 h-7 border cursor-pointer p-0.5"
                    style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-bg)' }}
                  />
                  <button
                    type="button"
                    onClick={() => updateSelectedAppearance({ borderColor: '' })}
                    className="text-[11px] hover:underline cursor-pointer"
                    style={{ color: 'var(--yuzu-text-muted)' }}
                  >
                    Auto
                  </button>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ws-border-width" className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Border Width
                  </label>
                  <span className="font-mono text-[11px] tabular-nums">{selectedWidget.appearance.borderWidth}px</span>
                </div>
                <input
                  id="ws-border-width"
                  type="range"
                  min={0}
                  max={4}
                  value={selectedWidget.appearance.borderWidth}
                  onChange={(e) => updateSelectedAppearance({ borderWidth: Number(e.target.value) })}
                  className="w-full accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </div>
            </div>

            {/* Border Radius & Opacity */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ws-radius" className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Radius
                  </label>
                  <span className="font-mono text-[11px] tabular-nums">{selectedWidget.appearance.borderRadius}px</span>
                </div>
                <input
                  id="ws-radius"
                  type="range"
                  min={0}
                  max={20}
                  value={selectedWidget.appearance.borderRadius}
                  onChange={(e) => updateSelectedAppearance({ borderRadius: Number(e.target.value) })}
                  className="w-full accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ws-opacity" className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Opacity
                  </label>
                  <span className="font-mono text-[11px] tabular-nums">{Math.round(selectedWidget.appearance.opacity * 100)}%</span>
                </div>
                <input
                  id="ws-opacity"
                  type="range"
                  min={0.35}
                  max={1}
                  step={0.05}
                  value={selectedWidget.appearance.opacity}
                  onChange={(e) => updateSelectedAppearance({ opacity: Number(e.target.value) })}
                  className="w-full accent-[var(--yuzu-accent)] cursor-pointer"
                />
              </div>
            </div>

            {/* Shadow */}
            <div>
              <label htmlFor="ws-shadow" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                Shadow
              </label>
              <select
                id="ws-shadow"
                value={selectedWidget.appearance.shadow}
                onChange={(e) =>
                  updateSelectedAppearance({ shadow: e.target.value as WidgetAppearance['shadow'] })
                }
                className="w-full px-2.5 py-1.5 border outline-none cursor-pointer"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
              >
                <option value="none">None</option>
                <option value="sm">Subtle</option>
                <option value="md">Medium</option>
                <option value="lg">Elevated</option>
              </select>
            </div>

            {/* Size */}
            <div>
              <span className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>Size (Grid Units)</span>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="ws-colspan" className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    Width (1–{gridCols} cols)
                  </label>
                  <input
                    id="ws-colspan"
                    type="number"
                    min={1}
                    max={Math.max(1, gridCols - selectedPanel.col)}
                    disabled={!editMode || Boolean(selectedWidget.appearance.locked)}
                    value={selectedPanel.colSpan}
                    onChange={(e) => {
                      if (!editMode || selectedWidget.appearance.locked) return;
                      const maxCols = Math.max(1, gridCols - selectedPanel.col);
                      const val = Math.max(1, Math.min(maxCols, Number(e.target.value) || 1));
                      onUpdateWorkspace({
                        ...workspace,
                        panels: workspace.panels.map((p) =>
                          p.id === selectedPanel.id ? { ...p, colSpan: val } : p
                        ),
                      });
                    }}
                    className="w-full mt-1 px-2.5 py-1 border tabular-nums outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                  />
                </div>
                <div>
                  <label htmlFor="ws-rowspan" className="text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    Height (1–48 rows)
                  </label>
                  <input
                    id="ws-rowspan"
                    type="number"
                    min={1}
                    max={48}
                    disabled={!editMode || Boolean(selectedWidget.appearance.locked)}
                    value={selectedPanel.rowSpan}
                    onChange={(e) => {
                      if (!editMode || selectedWidget.appearance.locked) return;
                      const val = Math.max(1, Math.min(48, Number(e.target.value) || 1));
                      onUpdateWorkspace({
                        ...workspace,
                        panels: workspace.panels.map((p) =>
                          p.id === selectedPanel.id ? { ...p, rowSpan: val } : p
                        ),
                      });
                    }}
                    className="w-full mt-1 px-2.5 py-1 border tabular-nums outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                  />
                </div>
              </div>
              {!editMode && (
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                  Enable Edit Layout in the top bar to resize or move panels.
                </p>
              )}
            </div>

            {/* Group / Tabify With Another Panel */}
            {workspace.panels.length > 1 && (
              <div>
                <label htmlFor="ws-group-target" className="block font-medium mb-1.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                  Group Into Tab Panel
                </label>
                <select
                  id="ws-group-target"
                  value=""
                  disabled={!editMode || Boolean(selectedWidget.appearance.locked)}
                  onChange={(e) => {
                    if (!editMode || selectedWidget.appearance.locked) return;
                    if (e.target.value) {
                      handleDockWidgetsToTarget(
                        selectedPanel.id,
                        [selectedWidget.id],
                        e.target.value,
                        'center-tab',
                        selectedWidget.id
                      );
                    }
                  }}
                  className="w-full px-2.5 py-1.5 border outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
                >
                  <option value="">Select panel to merge...</option>
                  {workspace.panels
                    .filter((p) => p.id !== selectedPanel.id)
                    .map((p) => {
                      const w = workspace.widgets[p.activeWidgetId];
                      return (
                        <option key={p.id} value={p.id}>
                          {w?.appearance.title || p.id} ({p.widgetIds.length} tab{p.widgetIds.length > 1 ? 's' : ''})
                        </option>
                      );
                    })}
                </select>
              </div>
            )}

            <div className="pt-3 mt-1 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--yuzu-border)' }}>
              <button
                type="button"
                onClick={resetSelectedAppearance}
                className="px-3 py-1.5 border flex items-center gap-1.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
                style={{ borderColor: 'var(--yuzu-border)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset Style
              </button>
              <button
                type="button"
                onClick={() => onDuplicateWidget(selectedWidget.id)}
                className="px-3 py-1.5 font-semibold flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
                style={{ backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-accent)' }}
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Duplicate
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
