import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Database,
  Download,
  FileCode2,
  GitBranch,
  Globe,
  HelpCircle,
  Layers,
  LayoutTemplate,
  ListChecks,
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
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Undo2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { EXTENSION_PERMISSIONS_CATALOG } from '../../extensions/permissions';
import {
  runPluginWorkflow,
  type ExtensionHostBridge,
  type WorkflowRunResult,
} from '../../extensions/runtimeHost';
import {
  collectAvailableWorkflowData,
  detectRequiredPermissionsForWorkflow,
  getNormalizedWorkflowSteps,
  getPluginBlockDescriptor,
  PLUGIN_BLOCK_CATALOG,
  syncWorkflowWithSteps,
  validatePluginStep,
  type PluginBlockDescriptor,
  type StudioValidationNote,
} from '../../extensions/studioConverters';
import {
  PLUGIN_TEMPLATE_PRESETS,
  type PluginTemplatePreset,
} from '../../extensions/studioTemplates';
import { generatePluginSourceFromWorkflow } from '../../extensions/templates';
import type {
  ConditionOperator,
  ConditionRule,
  ExtensionDevProject,
  ExtensionPermissionId,
  PluginFlowNodeKind,
  PluginNodeCategory,
  PluginWorkflowDocument,
  PluginWorkflowStep,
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

export interface PluginStudioProps {
  project: ExtensionDevProject;
  bridge: ExtensionHostBridge;
  onChangeProject: (next: ExtensionDevProject) => void;
  onSaveProject: (next: ExtensionDevProject) => Promise<void>;
  onInstallLocal: (next: ExtensionDevProject) => Promise<void>;
  onDuplicateProject?: (next: ExtensionDevProject) => void;
  onExportZip?: (next: ExtensionDevProject) => void;
  onNotice: (kind: 'ok' | 'err', msg: string) => void;
}

type LeftLibraryTab = 'trigger' | 'action' | 'logic' | 'data';
type BottomTab = 'test' | 'log' | 'errors' | 'warnings';

const CONDITION_OPERATORS: Array<{ value: ConditionOperator; label: string }> = [
  { value: 'equals', label: 'Equals' },
  { value: 'not-equals', label: 'Not Equals' },
  { value: 'contains', label: 'Contains' },
  { value: 'greater-than', label: 'Greater Than' },
  { value: 'less-than', label: 'Less Than' },
  { value: 'is-empty', label: 'Is Empty' },
  { value: 'non-empty', label: 'Is Not Empty' },
  { value: 'regex', label: 'Matches Pattern (Regex)' },
];

function getCategoryIcon(category: PluginNodeCategory) {
  switch (category) {
    case 'trigger':
      return Zap;
    case 'ide-api':
      return FileCode2;
    case 'logic':
      return GitBranch;
    case 'data':
      return Database;
    case 'network':
      return Globe;
    case 'output':
      return Bell;
    default:
      return Sparkles;
  }
}

function getCategoryLabel(category: PluginNodeCategory): string {
  switch (category) {
    case 'trigger':
      return 'Trigger';
    case 'ide-api':
      return 'IDE Action';
    case 'logic':
      return 'Logic';
    case 'data':
      return 'Data';
    case 'network':
      return 'Network';
    case 'output':
      return 'Output';
    default:
      return category;
  }
}

function createStepFromDescriptor(desc: PluginBlockDescriptor): PluginWorkflowStep {
  const id = `step_${desc.kind.replace(/[^a-z0-9]/gi, '_')}_${Math.random().toString(36).slice(2, 6)}`;
  const isCondition = desc.kind === 'logic.if-else' || desc.kind === 'logic.condition';
  return {
    id,
    category: desc.category,
    kind: desc.kind,
    title: desc.title,
    description: desc.description,
    enabled: true,
    config: structuredClone(desc.defaultConfig || {}),
    ...(isCondition ? { trueBranch: [], falseBranch: [] } : {}),
  };
}

function summarizeStepConfig(step: PluginWorkflowStep): string {
  const c = step.config || {};
  if (step.kind === 'logic.if-else' || step.kind === 'logic.condition') {
    const extra = Array.isArray(c.rules) ? c.rules.length : 0;
    const mode = c.logicMode === 'OR' ? 'OR' : 'AND';
    const base = `${String(c.field || 'code')} ${String(c.operator || 'contains')} ${c.value !== undefined && c.value !== '' ? `"${String(c.value)}"` : ''}`.trim();
    return extra > 0 ? `${base} (${mode} +${extra})` : base;
  }
  if (step.kind === 'api.show-notification' || step.kind === 'output.notification') {
    return String(c.message || 'Empty message');
  }
  if (step.kind === 'api.read-file' || step.kind === 'api.write-file') {
    return String(c.fileName || 'No file set');
  }
  if (step.kind === 'api.insert-text') {
    const txt = String(c.text || '');
    return txt ? `${txt.length} chars` : 'No text set';
  }
  if (step.kind === 'network.http-request') {
    return `${String(c.method || 'GET')} ${String(c.url || 'No URL')}`;
  }
  if (step.kind === 'data.get-value' || step.kind === 'data.set-value') {
    return `Key: ${String(c.key || 'savedValue')}`;
  }
  if (step.kind === 'data.transform') {
    return `${String(c.transform || 'length')}(${String(c.inputVar || 'code')})`;
  }
  if (step.kind === 'logic.delay') {
    return `Wait ${Number(c.ms || 300)}ms`;
  }
  if (step.kind === 'logic.loop') {
    return `Repeat ${Number(c.iterations || 2)}×`;
  }
  if (step.kind === 'api.get-editor-content') {
    return `Save to {{${String(c.outputVar || 'code')}}}`;
  }
  if (step.kind === 'api.send-widget-event' || step.kind === 'output.widget-update') {
    return `Port: ${String(c.portId || 'output')}`;
  }
  if (step.kind === 'api.open-panel') {
    return `Panel: ${String(c.panelName || 'Output')}`;
  }
  return step.description || '';
}

function findStepById(steps: PluginWorkflowStep[], id: string): PluginWorkflowStep | null {
  for (const s of steps) {
    if (s.id === id) return s;
    if (s.trueBranch) {
      const f = findStepById(s.trueBranch, id);
      if (f) return f;
    }
    if (s.falseBranch) {
      const f = findStepById(s.falseBranch, id);
      if (f) return f;
    }
  }
  return null;
}

function updateStepInTree(
  steps: PluginWorkflowStep[],
  id: string,
  updater: (step: PluginWorkflowStep) => PluginWorkflowStep
): PluginWorkflowStep[] {
  return steps.map((s) => {
    if (s.id === id) return updater(s);
    return {
      ...s,
      ...(s.trueBranch ? { trueBranch: updateStepInTree(s.trueBranch, id, updater) } : {}),
      ...(s.falseBranch ? { falseBranch: updateStepInTree(s.falseBranch, id, updater) } : {}),
    };
  });
}

function removeStepInTree(steps: PluginWorkflowStep[], id: string): PluginWorkflowStep[] {
  return steps
    .filter((s) => s.id !== id)
    .map((s) => ({
      ...s,
      ...(s.trueBranch ? { trueBranch: removeStepInTree(s.trueBranch, id) } : {}),
      ...(s.falseBranch ? { falseBranch: removeStepInTree(s.falseBranch, id) } : {}),
    }));
}

function moveStepInTree(steps: PluginWorkflowStep[], id: string, delta: -1 | 1): PluginWorkflowStep[] {
  const idx = steps.findIndex((s) => s.id === id);
  if (idx >= 0) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= steps.length) return steps;
    const copy = [...steps];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    return copy;
  }
  return steps.map((s) => ({
    ...s,
    ...(s.trueBranch ? { trueBranch: moveStepInTree(s.trueBranch, id, delta) } : {}),
    ...(s.falseBranch ? { falseBranch: moveStepInTree(s.falseBranch, id, delta) } : {}),
  }));
}

function cloneStepWithNewIds(step: PluginWorkflowStep): PluginWorkflowStep {
  return {
    ...structuredClone(step),
    id: `step_${Math.random().toString(36).slice(2, 8)}`,
    title: `${step.title} Copy`,
    ...(step.trueBranch ? { trueBranch: step.trueBranch.map(cloneStepWithNewIds) } : {}),
    ...(step.falseBranch ? { falseBranch: step.falseBranch.map(cloneStepWithNewIds) } : {}),
  };
}

function insertStepIntoBranch(
  steps: PluginWorkflowStep[],
  newStep: PluginWorkflowStep,
  target: { parentConditionId: string; branch: 'trueBranch' | 'falseBranch' } | { afterIndex?: number }
): PluginWorkflowStep[] {
  if ('parentConditionId' in target) {
    return updateStepInTree(steps, target.parentConditionId, (cond) => ({
      ...cond,
      [target.branch]: [...(cond[target.branch] || []), newStep],
    }));
  }
  if (typeof target.afterIndex === 'number' && target.afterIndex >= -1) {
    const copy = [...steps];
    copy.splice(target.afterIndex + 1, 0, newStep);
    return copy;
  }
  return [...steps, newStep];
}

function duplicateStepInTree(steps: PluginWorkflowStep[], id: string): PluginWorkflowStep[] {
  const idx = steps.findIndex((s) => s.id === id);
  if (idx >= 0) {
    const copy = [...steps];
    copy.splice(idx + 1, 0, cloneStepWithNewIds(steps[idx]));
    return copy;
  }
  return steps.map((s) => ({
    ...s,
    ...(s.trueBranch ? { trueBranch: duplicateStepInTree(s.trueBranch, id) } : {}),
    ...(s.falseBranch ? { falseBranch: duplicateStepInTree(s.falseBranch, id) } : {}),
  }));
}

function collectAllStepsFlat(steps: PluginWorkflowStep[]): PluginWorkflowStep[] {
  const out: PluginWorkflowStep[] = [];
  for (const s of steps) {
    out.push(s);
    if (s.trueBranch) out.push(...collectAllStepsFlat(s.trueBranch));
    if (s.falseBranch) out.push(...collectAllStepsFlat(s.falseBranch));
  }
  return out;
}

function buildDefaultWorkflow(): PluginWorkflowDocument {
  return syncWorkflowWithSteps(
    {
      version: 1,
      schemaVersion: 2,
      mode: 'visual',
      nodes: [],
      edges: [],
      codeOnlyBody: '',
    },
    [
      {
        id: 'step_trigger_default',
        category: 'trigger',
        kind: 'trigger.manual',
        title: 'Manual Trigger',
        description: 'Run on demand from Command Palette or Test Run.',
        enabled: true,
        config: { commandId: 'workflow.run', title: 'Run Workflow' },
      },
    ]
  );
}

export function PluginStudio({
  project,
  bridge,
  onChangeProject,
  onSaveProject,
  onInstallLocal,
  onDuplicateProject,
  onExportZip,
  onNotice,
}: PluginStudioProps) {
  const workflow: PluginWorkflowDocument = useMemo(
    () => project.pluginWorkflow || buildDefaultWorkflow(),
    [project.pluginWorkflow]
  );

  const steps = useMemo(() => getNormalizedWorkflowSteps(workflow), [workflow]);

  // Layout & navigation
  const [leftTab, setLeftTab] = useState<LeftLibraryTab>('trigger');
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);
  const [showBottomDrawer, setShowBottomDrawer] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'step' | 'permissions'>('step');
  const [bottomTab, setBottomTab] = useState<BottomTab>('test');
  const [showGraphView, setShowGraphView] = useState(false);

  // Selection & insertion targeting
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStepId, setSelectedStepId] = useState<string | null>(steps[0]?.id || null);
  const [insertTarget, setInsertTarget] = useState<
    { parentConditionId: string; branch: 'trueBranch' | 'falseBranch' } | { afterIndex?: number } | null
  >(null);

  // Test runner state
  const [dryRun, setDryRun] = useState(true);
  const [sampleInputJson, setSampleInputJson] = useState(
    '{\n  "code": "#include <iostream>\\nint main() { std::cout << 42; }",\n  "executionStatus": "Accepted"\n}'
  );
  const [isRunning, setIsRunning] = useState(false);
  const [activeRunStepId, setActiveRunStepId] = useState<string | null>(null);
  const [lastRunResult, setLastRunResult] = useState<WorkflowRunResult | null>(null);
  const [executionLogs, setExecutionLogs] = useState<
    Array<{ id: string; level: 'info' | 'error'; message: string; time: string }>
  >([]);

  // Modals
  const [showWizard, setShowWizard] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [editingFilePath, setEditingFilePath] = useState(project.manifest.entry || 'plugin.js');
  const skipNextHistoryRef = useRef(false);

  const selectedStep = useMemo(
    () => (selectedStepId ? findStepById(steps, selectedStepId) : null),
    [steps, selectedStepId]
  );

  const availableDataOptions = useMemo(
    () => collectAvailableWorkflowData(steps),
    [steps]
  );

  useEffect(() => {
    setEditingFilePath(project.manifest.entry || 'plugin.js');
    setSelectedStepId(steps[0]?.id || null);
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync workflow + generated entry source file
  const applyWorkflowImmediate = useCallback(
    (nextWorkflow: PluginWorkflowDocument, manifestOverride = project.manifest) => {
      const entryPath = manifestOverride.entry || 'plugin.js';
      const nextCode = generatePluginSourceFromWorkflow(nextWorkflow, manifestOverride);
      const nextProject: ExtensionDevProject = {
        ...project,
        manifest: manifestOverride,
        pluginWorkflow: nextWorkflow,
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
    },
    [project, onChangeProject]
  );

  // Undo / Redo
  const history = useDocumentHistory<PluginWorkflowDocument>(
    workflow,
    (restored) => {
      skipNextHistoryRef.current = true;
      applyWorkflowImmediate(restored);
    },
    30
  );

  const commitSteps = useCallback(
    (nextSteps: PluginWorkflowStep[], recordHistory = true) => {
      if (recordHistory && !skipNextHistoryRef.current) {
        history.recordBeforeChange(workflow);
      }
      skipNextHistoryRef.current = false;
      const synced = syncWorkflowWithSteps(workflow, nextSteps);
      applyWorkflowImmediate(synced);
    },
    [workflow, history, applyWorkflowImmediate]
  );

  // Autosave
  const revisionKey = useMemo(
    () =>
      JSON.stringify({
        manifest: project.manifest,
        pluginWorkflow: project.pluginWorkflow,
        files: Object.fromEntries(Object.entries(project.files).map(([k, v]) => [k, v.content])),
      }),
    [project.manifest, project.pluginWorkflow, project.files]
  );
  const autosave = useStudioAutosave(project, project.id, revisionKey, onSaveProject, 1800);

  // Permissions & Validation
  const detectedPermissions = useMemo(
    () => detectRequiredPermissionsForWorkflow(syncWorkflowWithSteps(workflow, steps)),
    [workflow, steps]
  );
  const missingPermissions = useMemo(
    () => detectedPermissions.filter((p) => !project.manifest.permissions.includes(p)),
    [detectedPermissions, project.manifest.permissions]
  );

  const stepValidationNotes = useMemo(() => {
    const notes: StudioValidationNote[] = [];
    for (const s of collectAllStepsFlat(steps)) {
      notes.push(...validatePluginStep(s));
      const desc = getPluginBlockDescriptor(s.kind);
      if (s.enabled && desc.requiredPermission && !project.manifest.permissions.includes(desc.requiredPermission)) {
        notes.push({
          id: `perm-${s.id}`,
          severity: 'warning',
          targetId: s.id,
          message: `"${s.title}" requires permission "${desc.requiredPermission}".`,
        });
      }
    }
    return notes;
  }, [steps, project.manifest.permissions]);

  const errorNotes = useMemo(() => stepValidationNotes.filter((n) => n.severity === 'error'), [stepValidationNotes]);
  const warningNotes = useMemo(() => stepValidationNotes.filter((n) => n.severity === 'warning'), [stepValidationNotes]);

  const traceByNodeId = useMemo(() => {
    const map = new Map<string, { status: 'ok' | 'skipped' | 'error'; outputSummary: string; durationMs: number }>();
    for (const t of lastRunResult?.steps || []) {
      map.set(t.nodeId, { status: t.status, outputSummary: t.outputSummary, durationMs: t.durationMs });
    }
    return map;
  }, [lastRunResult]);

  // Actions
  const handleAddBlock = (desc: PluginBlockDescriptor) => {
    const newStep = createStepFromDescriptor(desc);
    const target = insertTarget || {};
    const nextSteps = insertStepIntoBranch(steps, newStep, target);
    commitSteps(nextSteps);
    setSelectedStepId(newStep.id);
    setInsertTarget(null);
    setInspectorTab('step');
    setShowRightPanel(true);
  };

  const handleUpdateStep = (id: string, updater: (step: PluginWorkflowStep) => PluginWorkflowStep) => {
    commitSteps(updateStepInTree(steps, id, updater));
  };

  const handleUpdateStepConfig = (id: string, patch: Record<string, unknown>) => {
    handleUpdateStep(id, (s) => ({ ...s, config: { ...s.config, ...patch } }));
  };

  const grantPermission = (perm: ExtensionPermissionId) => {
    if (project.manifest.permissions.includes(perm)) return;
    applyWorkflowImmediate(workflow, {
      ...project.manifest,
      permissions: [...project.manifest.permissions, perm],
    });
    onNotice('ok', `Granted permission "${perm}".`);
  };

  const handleSyncPermissions = () => {
    const merged = Array.from(new Set([...project.manifest.permissions, ...detectedPermissions]));
    applyWorkflowImmediate(workflow, { ...project.manifest, permissions: merged });
    onNotice('ok', 'Synced all detected plugin permissions.');
  };

  const handleApplyTemplate = (nextWf: PluginWorkflowDocument, preset: PluginTemplatePreset) => {
    history.recordBeforeChange(workflow);
    const reqPerms = detectRequiredPermissionsForWorkflow(nextWf);
    const nextManifest = {
      ...project.manifest,
      permissions: Array.from(new Set([...project.manifest.permissions, ...reqPerms])),
    };
    applyWorkflowImmediate(nextWf, nextManifest);
    const norm = getNormalizedWorkflowSteps(nextWf);
    setSelectedStepId(norm[0]?.id || null);
    setLastRunResult(null);
    onNotice('ok', `Loaded "${preset.name}" workflow.`);
  };

  const handleRunTest = async () => {
    let parsedInput: Record<string, unknown> = {};
    try {
      const val = JSON.parse(sampleInputJson || '{}');
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        parsedInput = val as Record<string, unknown>;
      }
    } catch {
      onNotice('err', 'Sample Input must be valid JSON.');
      return;
    }

    setIsRunning(true);
    setShowBottomDrawer(true);
    setBottomTab('test');
    setActiveRunStepId(null);
    const synced = syncWorkflowWithSteps(workflow, steps);
    try {
      const res = await runPluginWorkflow(
        project.manifest.id,
        synced,
        bridge,
        project.manifest.permissions,
        undefined,
        {
          sampleInput: parsedInput,
          dryRun,
          onStepStart: (nodeId) => setActiveRunStepId(nodeId),
        }
      );
      setLastRunResult(res);
      setExecutionLogs((prev) => [
        {
          id: Math.random().toString(36).slice(2),
          level: res.ok ? 'info' : 'error',
          message: res.ok
            ? `${dryRun ? '[Safe Test]' : '[Live]'} Completed ${res.steps.length} step(s) in ${res.totalDurationMs}ms.`
            : `Failed: ${res.error || 'Unknown error'}`,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 59),
      ]);
      if (res.ok) onNotice('ok', `Test Run passed (${res.steps.length} steps).`);
      else onNotice('err', res.error || 'Workflow test failed.');
    } finally {
      setActiveRunStepId(null);
      setIsRunning(false);
    }
  };

  const handleModeChange = (mode: PluginWorkflowDocument['mode']) => {
    applyWorkflowImmediate({ ...syncWorkflowWithSteps(workflow, steps), mode });
    if (mode !== 'visual') setShowGraphView(false);
  };

  // Filtered library blocks
  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PLUGIN_BLOCK_CATALOG.filter((b) => {
      const matchesTab =
        leftTab === 'trigger'
          ? b.category === 'trigger'
          : leftTab === 'action'
          ? b.category === 'ide-api' || b.category === 'network' || b.category === 'output'
          : leftTab === 'logic'
          ? b.category === 'logic'
          : b.category === 'data';
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        b.example.toLowerCase().includes(q)
      );
    });
  }, [leftTab, searchQuery]);

  // Step Card Renderer
  const renderStepCard = (
    step: PluginWorkflowStep,
    index: number,
    listLength: number,
    nestedBranchLabel?: string
  ): React.ReactNode => {
    const Icon = getCategoryIcon(step.category);
    const isSelected = selectedStepId === step.id;
    const isActiveRun = activeRunStepId === step.id;
    const trace = traceByNodeId.get(step.id);
    const desc = getPluginBlockDescriptor(step.kind);
    const issues = stepValidationNotes.filter((n) => n.targetId === step.id);
    const hasError = issues.some((n) => n.severity === 'error');
    const isCondition = step.kind === 'logic.if-else' || step.kind === 'logic.condition';
    const missingPerm = desc.requiredPermission && !project.manifest.permissions.includes(desc.requiredPermission);

    return (
      <div key={step.id} className="space-y-2">
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedStepId(step.id);
            setInspectorTab('step');
            setShowRightPanel(true);
          }}
          className="border rounded-[var(--yuzu-card-radius)] p-3 transition-all cursor-pointer"
          style={{
            backgroundColor: isActiveRun
              ? 'var(--yuzu-accent-soft)'
              : 'var(--yuzu-surface)',
            borderColor: isActiveRun || isSelected
              ? 'var(--yuzu-accent)'
              : hasError
              ? 'var(--yuzu-red)'
              : trace?.status === 'error'
              ? 'var(--yuzu-red)'
              : 'var(--yuzu-hairline)',
            opacity: step.enabled ? 1 : 0.55,
            boxShadow: isSelected ? '0 0 0 2px var(--yuzu-accent-soft)' : '0 1px 2px rgba(0,0,0,0.03)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-[var(--yuzu-control-radius)] border flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: step.category === 'trigger' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                  borderColor: 'var(--yuzu-hairline)',
                  color: 'var(--yuzu-accent)',
                }}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    {nestedBranchLabel ? `${nestedBranchLabel} · #${index + 1}` : `Step ${index + 1}`} · {getCategoryLabel(step.category)}
                  </span>
                  {trace && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums"
                      style={{ color: trace.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-green)' }}
                    >
                      {trace.status === 'error' ? <AlertCircle className="w-3 h-3" aria-hidden="true" /> : <CheckCircle2 className="w-3 h-3" aria-hidden="true" />}
                      {trace.durationMs}ms
                    </span>
                  )}
                </div>
                <div className="font-display font-semibold text-xs truncate">{step.title}</div>
                <div className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                  {summarizeStepConfig(step)}
                </div>
                {(issues.length > 0 || missingPerm) && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10.5px]">
                    {issues.length > 0 && (
                      <span className="inline-flex items-center gap-1" style={{ color: hasError ? 'var(--yuzu-red)' : 'var(--yuzu-warning)' }}>
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        {issues[0].message}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Step controls */}
            <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                title={step.enabled ? 'Disable step' : 'Enable step'}
                onClick={() => handleUpdateStep(step.id, (s) => ({ ...s, enabled: !s.enabled }))}
                className="px-1.5 py-0.5 text-[10px] border rounded-[3px] cursor-pointer hover:bg-[var(--yuzu-hover-tint)] mr-1"
                style={{
                  borderColor: 'var(--yuzu-hairline)',
                  color: step.enabled ? 'var(--yuzu-green)' : 'var(--yuzu-text-subtle)',
                }}
              >
                {step.enabled ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                disabled={index === 0}
                title="Move Up"
                onClick={() => commitSteps(moveStepInTree(steps, step.id, -1))}
                className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowUp className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={index === listLength - 1}
                title="Move Down"
                onClick={() => commitSteps(moveStepInTree(steps, step.id, 1))}
                className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowDown className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Duplicate"
                onClick={() => commitSteps(duplicateStepInTree(steps, step.id))}
                className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Delete"
                onClick={() => {
                  commitSteps(removeStepInTree(steps, step.id));
                  if (selectedStepId === step.id) setSelectedStepId(null);
                }}
                className="p-1 hover:bg-[var(--yuzu-red-soft)] rounded cursor-pointer"
                style={{ color: 'var(--yuzu-red)' }}
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          {trace && (
            <div
              className="mt-2 px-2 py-1 border-t text-[10.5px] font-mono truncate"
              style={{
                borderColor: 'var(--yuzu-hairline)',
                color: trace.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text-muted)',
              }}
            >
              Output: {trace.outputSummary}
            </div>
          )}

          {/* Nested True / False Branches for Condition Steps */}
          {isCondition && (
            <div className="mt-3 pt-3 border-t grid grid-cols-1 md:grid-cols-2 gap-3" style={{ borderColor: 'var(--yuzu-hairline)' }} onClick={(e) => e.stopPropagation()}>
              {(['trueBranch', 'falseBranch'] as const).map((branchKey) => {
                const isTrue = branchKey === 'trueBranch';
                const branchSteps = step[branchKey] || [];
                const targetMatches =
                  insertTarget &&
                  'parentConditionId' in insertTarget &&
                  insertTarget.parentConditionId === step.id &&
                  insertTarget.branch === branchKey;
                return (
                  <div
                    key={branchKey}
                    className="p-2.5 border rounded-[var(--yuzu-control-radius)] space-y-2"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: targetMatches ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span style={{ color: isTrue ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}>
                        {isTrue ? 'If TRUE' : 'If FALSE'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setInsertTarget({ parentConditionId: step.id, branch: branchKey });
                          setLeftTab('action');
                          setShowLeftPanel(true);
                        }}
                        className="text-[10.5px] font-medium inline-flex items-center gap-0.5 cursor-pointer hover:underline"
                        style={{ color: 'var(--yuzu-accent)' }}
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        Add Step
                      </button>
                    </div>
                    {branchSteps.length === 0 ? (
                      <div className="py-2 text-center text-[10.5px] border border-dashed rounded" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}>
                        No steps in this branch
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {branchSteps.map((bs, bIdx) =>
                          renderStepCard(bs, bIdx, branchSteps.length, isTrue ? 'TRUE' : 'FALSE')
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Optional Read-Only Legacy Graph View
  const renderGraphView = () => {
    const synced = syncWorkflowWithSteps(workflow, steps);
    return (
      <div className="flex-1 overflow-auto p-6" style={{ backgroundColor: 'var(--yuzu-bg)', backgroundImage: 'radial-gradient(var(--yuzu-hairline) 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
        <div className="relative min-w-[780px] min-h-[520px] border rounded-[var(--yuzu-card-radius)] p-4" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}>
          <div className="text-[11px] mb-3" style={{ color: 'var(--yuzu-text-muted)' }}>
            Synced Graph Preview — switch back to <strong>Workflow</strong> view to edit steps visually.
          </div>
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {synced.edges.map((edge) => {
              const src = synced.nodes.find((n) => n.id === edge.sourceNodeId);
              const dst = synced.nodes.find((n) => n.id === edge.targetNodeId);
              if (!src || !dst) return null;
              return (
                <line
                  key={edge.id}
                  x1={src.x + 110}
                  y1={src.y + 40}
                  x2={dst.x + 110}
                  y2={dst.y}
                  stroke="var(--yuzu-accent)"
                  strokeWidth={1.5}
                />
              );
            })}
          </svg>
          {synced.nodes.map((node) => (
            <button
              key={node.id}
              type="button"
              onClick={() => {
                setSelectedStepId(node.id);
                setInspectorTab('step');
                setShowRightPanel(true);
              }}
              className="absolute w-[220px] p-2.5 border text-left rounded-[var(--yuzu-control-radius)] shadow-sm cursor-pointer"
              style={{
                left: `${node.x}px`,
                top: `${node.y}px`,
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: selectedStepId === node.id ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
              }}
            >
              <div className="text-[9.5px] uppercase font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                {node.category}
              </div>
              <div className="font-semibold text-xs truncate">{node.title}</div>
            </button>
          ))}
        </div>
      </div>
    );
  };

  // Code Editor Handler
  const handleCodeChange = (nextCode: string) => {
    const nextFiles = {
      ...project.files,
      [editingFilePath]: {
        ...(project.files[editingFilePath] || { path: editingFilePath, language: 'javascript' as const, updatedAt: Date.now() }),
        content: nextCode,
        updatedAt: Date.now(),
      },
    };
    onChangeProject({ ...project, files: nextFiles, updatedAt: Date.now() });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs" style={{ backgroundColor: 'var(--yuzu-bg)' }}>
      {/* TOP TOOLBAR */}
      <header
        className="px-3 py-2 border-b flex items-center justify-between gap-2 overflow-x-auto shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <span className="font-display font-bold text-xs truncate max-w-[180px]">
            {project.manifest.displayName}
          </span>
          <SaveStatusIndicator
            status={autosave.status}
            errorMsg={autosave.errorMsg}
            onRetry={() => void autosave.saveNow()}
          />
          <span className="h-4 w-px shrink-0" style={{ backgroundColor: 'var(--yuzu-hairline)' }} />
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!history.canUndo}
              onClick={history.undo}
              title="Undo"
              aria-label="Undo"
              className="p-1.5 rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!history.canRedo}
              onClick={history.redo}
              title="Redo"
              aria-label="Redo"
              className="p-1.5 rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div
            className="flex items-center border p-0.5 rounded-[var(--yuzu-control-radius)] shrink-0"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
          >
            {([
              { id: 'visual', label: 'Workflow' },
              { id: 'hybrid', label: 'Hybrid' },
              { id: 'code', label: 'Code' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeChange(m.id)}
                className="px-2 py-0.5 text-[11px] font-medium cursor-pointer rounded-[3px] whitespace-nowrap"
                style={{
                  backgroundColor: workflow.mode === m.id ? 'var(--yuzu-surface)' : 'transparent',
                  color: workflow.mode === m.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  boxShadow: workflow.mode === m.id ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          {workflow.mode === 'visual' && (
            <button
              type="button"
              onClick={() => setShowGraphView((v) => !v)}
              className="px-2 py-1 border text-[10.5px] rounded-[var(--yuzu-control-radius)] cursor-pointer whitespace-nowrap"
              style={{
                borderColor: showGraphView ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                color: showGraphView ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                backgroundColor: showGraphView ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
              }}
            >
              {showGraphView ? 'Step View' : 'Graph View'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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
            disabled={isRunning}
            onClick={() => void handleRunTest()}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)] whitespace-nowrap disabled:opacity-50"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {isRunning ? 'Running...' : 'Test Run'}
          </button>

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
            onClick={() => void onInstallLocal({ ...project, pluginWorkflow: syncWorkflowWithSteps(workflow, steps) })}
            className="px-2.5 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)] whitespace-nowrap"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            Install
          </button>
        </div>
      </header>

      {/* MAIN AREA */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {workflow.mode === 'code' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-3 py-1.5 border-b flex items-center justify-between text-[11px]" style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}>
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {Object.keys(project.files).map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => setEditingFilePath(fp)}
                    className="px-2 py-0.5 border font-mono rounded-[var(--yuzu-control-radius)] cursor-pointer whitespace-nowrap"
                    style={{
                      borderColor: editingFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                      color: editingFilePath === fp ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    {fp}
                  </button>
                ))}
              </div>
              <span style={{ color: 'var(--yuzu-text-subtle)' }}>@yuzu-code-only preserved</span>
            </div>
            <div className="flex-1 min-h-0">
              <ExtCodeEditor
                value={project.files[editingFilePath]?.content || ''}
                onChange={handleCodeChange}
                language={editingFilePath.endsWith('.json') ? 'json' : 'javascript'}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {/* LEFT PANEL: TRIGGERS / ACTIONS / LOGIC / DATA */}
            {showLeftPanel && (
              <aside
                className="w-[244px] lg:w-[272px] shrink-0 border-r flex flex-col min-h-0"
                style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="px-2 pt-2 border-b flex items-center justify-between shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="grid grid-cols-4 flex-1 text-[10.5px]">
                    {([
                      { id: 'trigger', label: 'Trigger' },
                      { id: 'action', label: 'Action' },
                      { id: 'logic', label: 'Logic' },
                      { id: 'data', label: 'Data' },
                    ] as const).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setLeftTab(t.id)}
                        className="pb-2 pt-1 font-medium border-b-2 cursor-pointer"
                        style={{
                          borderColor: leftTab === t.id ? 'var(--yuzu-accent)' : 'transparent',
                          color: leftTab === t.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLeftPanel(false)}
                    aria-label="Collapse block library"
                    className="p-1 mb-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="p-2.5 border-b space-y-1.5 shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2" style={{ color: 'var(--yuzu-text-subtle)' }} aria-hidden="true" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search blocks..."
                      className="w-full pl-7 pr-2 py-1 border text-[11.5px] rounded-[var(--yuzu-control-radius)] outline-none"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                  </div>
                  {insertTarget && (
                    <div className="flex items-center justify-between px-2 py-1 rounded text-[10.5px]" style={{ backgroundColor: 'var(--yuzu-accent-soft)', color: 'var(--yuzu-accent)' }}>
                      <span className="truncate">
                        {'parentConditionId' in insertTarget
                          ? `Adding to ${insertTarget.branch === 'trueBranch' ? 'TRUE' : 'FALSE'} branch`
                          : 'Inserting into workflow'}
                      </span>
                      <button type="button" onClick={() => setInsertTarget(null)} className="cursor-pointer ml-1">
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {filteredBlocks.map((desc) => {
                    const Icon = getCategoryIcon(desc.category);
                    return (
                      <button
                        key={desc.kind}
                        type="button"
                        onClick={() => handleAddBlock(desc)}
                        className="w-full p-2.5 border text-left rounded-[var(--yuzu-control-radius)] cursor-pointer hover:bg-[var(--yuzu-hover-tint)] transition-colors space-y-1"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-semibold text-[11.5px] min-w-0 truncate">
                            <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                            {desc.title}
                          </span>
                          <Plus className="w-3.5 h-3.5 shrink-0 opacity-50" aria-hidden="true" />
                        </div>
                        <p className="text-[10.5px] leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {desc.description}
                        </p>
                        {desc.requiredPermission && (
                          <div className="text-[9.5px] font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                            Needs {desc.requiredPermission}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}

            {/* CENTER: STEP-BASED WORKFLOW BUILDER */}
            <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
              <div
                className="px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="flex items-center gap-2">
                  {!showLeftPanel && (
                    <button
                      type="button"
                      onClick={() => setShowLeftPanel(true)}
                      aria-label="Open block library"
                      className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                    >
                      <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <span className="text-[11px] font-medium flex items-center gap-1" style={{ color: 'var(--yuzu-text-muted)' }}>
                    <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                    {steps.length} top-level step{steps.length === 1 ? '' : 's'}
                    {missingPermissions.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSyncPermissions}
                        className="ml-2 underline cursor-pointer font-medium"
                        style={{ color: 'var(--yuzu-warning)' }}
                      >
                        Sync {missingPermissions.length} missing permission{missingPermissions.length === 1 ? '' : 's'}
                      </button>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowBottomDrawer((v) => !v)}
                    aria-label="Toggle test drawer"
                    className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                  >
                    {showBottomDrawer ? <PanelBottomClose className="w-3.5 h-3.5" aria-hidden="true" /> : <PanelBottomOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                  {!showRightPanel && (
                    <button
                      type="button"
                      onClick={() => setShowRightPanel(true)}
                      aria-label="Open step inspector"
                      className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
                    >
                      <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {workflow.mode === 'hybrid' && (
                <div
                  className="px-3 py-1.5 border-b flex items-center justify-between text-[11px] shrink-0"
                  style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-hairline)' }}
                >
                  <span className="flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                    Hybrid Mode — Steps sync cleanly while custom <code className="font-mono">@yuzu-code-only</code> handlers remain untouched.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleModeChange('code')}
                    className="underline font-medium cursor-pointer"
                    style={{ color: 'var(--yuzu-accent)' }}
                  >
                    Full Code
                  </button>
                </div>
              )}

              {showGraphView ? (
                renderGraphView()
              ) : (
                <div className="flex-1 overflow-y-auto p-5 sm:p-7" onClick={() => setSelectedStepId(null)}>
                  <div className="max-w-2xl mx-auto space-y-2">
                    {steps.length === 0 ? (
                      <div className="border border-dashed rounded-[var(--yuzu-card-radius)] p-10 text-center space-y-4" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}>
                        <Wand2 className="w-8 h-8 mx-auto" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                        <div className="space-y-1">
                          <h3 className="font-display font-semibold text-sm">Build Your Plugin Workflow</h3>
                          <p className="text-[11.5px] max-w-sm mx-auto" style={{ color: 'var(--yuzu-text-muted)' }}>
                            Pick a Trigger from the left panel (e.g. Manual Trigger or File Saved), then stack Actions and Conditions step by step.
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAddBlock(getPluginBlockDescriptor('trigger.manual'))}
                            className="px-3 py-1.5 border text-[11px] font-medium cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
                            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                          >
                            + Add Manual Trigger
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowTemplates(true)}
                            className="px-3 py-1.5 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                          >
                            Browse Templates ({PLUGIN_TEMPLATE_PRESETS.length})
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {steps.map((step, idx) => (
                          <React.Fragment key={step.id}>
                            {renderStepCard(step, idx, steps.length)}
                            <div className="flex flex-col items-center py-0.5">
                              <span className="w-px h-3" style={{ backgroundColor: 'var(--yuzu-border-strong)' }} />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setInsertTarget({ afterIndex: idx });
                                  setLeftTab('action');
                                  setShowLeftPanel(true);
                                }}
                                className="px-2 py-0.5 border text-[10px] rounded-full flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-accent-soft)] hover:border-[var(--yuzu-accent)]"
                                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
                              >
                                <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                                Add Step
                              </button>
                              <span className="w-px h-3" style={{ backgroundColor: 'var(--yuzu-border-strong)' }} />
                            </div>
                          </React.Fragment>
                        ))}
                        <div className="flex justify-center pt-1">
                          <span
                            className="px-3 py-1 border text-[10.5px] font-medium rounded-full"
                            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}
                          >
                            End of Workflow
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {workflow.mode === 'hybrid' && (
                <div className="h-40 border-t shrink-0 flex flex-col" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="px-3 py-1 border-b text-[10.5px] font-mono" style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                    @yuzu-code-only custom plugin code
                  </div>
                  <div className="flex-1 min-h-0">
                    <ExtCodeEditor
                      value={workflow.codeOnlyBody}
                      onChange={(code) => applyWorkflowImmediate({ ...syncWorkflowWithSteps(workflow, steps), codeOnlyBody: code })}
                      language="javascript"
                    />
                  </div>
                </div>
              )}
            </main>

            {/* RIGHT PANEL: STEP INSPECTOR */}
            {showRightPanel && (
              <aside
                className="w-[280px] lg:w-[320px] shrink-0 border-l flex flex-col min-h-0"
                style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
              >
                <div className="px-3 py-2 border-b flex items-center justify-between shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  <div className="min-w-0">
                    <div className="font-semibold text-[11.5px] truncate">
                      {selectedStep ? selectedStep.title : 'Step Inspector'}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                      {selectedStep ? getCategoryLabel(selectedStep.category) : 'Select a step to configure'}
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

                <div className="grid grid-cols-2 border-b shrink-0" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                  {([
                    { id: 'step', label: 'Step Settings' },
                    { id: 'permissions', label: `Permissions (${project.manifest.permissions.length})` },
                  ] as const).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      className="py-1.5 text-[11px] font-medium border-b-2 cursor-pointer"
                      style={{
                        borderColor: inspectorTab === t.id ? 'var(--yuzu-accent)' : 'transparent',
                        color: inspectorTab === t.id ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[11.5px]">
                  {inspectorTab === 'permissions' ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          Needed: {detectedPermissions.length}
                        </span>
                        <button
                          type="button"
                          onClick={handleSyncPermissions}
                          className="px-2 py-1 text-[10.5px] font-semibold rounded-[var(--yuzu-control-radius)] cursor-pointer flex items-center gap-1"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          Auto-Sync
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {EXTENSION_PERMISSIONS_CATALOG.map((perm) => {
                          const granted = project.manifest.permissions.includes(perm.id);
                          const needed = detectedPermissions.includes(perm.id);
                          return (
                            <label
                              key={perm.id}
                              className="flex items-start gap-2 p-2 border rounded-[var(--yuzu-control-radius)] cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
                              style={{ borderColor: needed && !granted ? 'var(--yuzu-warning)' : 'var(--yuzu-hairline)' }}
                            >
                              <input
                                type="checkbox"
                                checked={granted}
                                onChange={() => {
                                  const next = granted
                                    ? project.manifest.permissions.filter((p) => p !== perm.id)
                                    : [...project.manifest.permissions, perm.id];
                                  applyWorkflowImmediate(workflow, { ...project.manifest, permissions: next });
                                }}
                                className="mt-0.5 accent-[var(--yuzu-accent)]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-medium truncate">{perm.label}</div>
                                <div className="text-[10px] font-mono" style={{ color: 'var(--yuzu-text-subtle)' }}>
                                  {perm.id}{needed ? ' · Required' : ''}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : !selectedStep ? (
                    <div className="p-3 border rounded-[var(--yuzu-control-radius)] text-[11px]" style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}>
                      Click any step card in the workflow to configure its settings, conditions, or data mappings.
                    </div>
                  ) : (
                    (() => {
                      const desc = getPluginBlockDescriptor(selectedStep.kind);
                      const isCondition = selectedStep.kind === 'logic.if-else' || selectedStep.kind === 'logic.condition';
                      const missingPerm = desc.requiredPermission && !project.manifest.permissions.includes(desc.requiredPermission);

                      return (
                        <div className="space-y-3">
                          <label className="block space-y-1">
                            <span style={{ color: 'var(--yuzu-text-muted)' }}>Step Title</span>
                            <input
                              type="text"
                              value={selectedStep.title}
                              onChange={(e) => handleUpdateStep(selectedStep.id, (s) => ({ ...s, title: e.target.value }))}
                              className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                            />
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedStep.enabled}
                              onChange={(e) => handleUpdateStep(selectedStep.id, (s) => ({ ...s, enabled: e.target.checked }))}
                              className="accent-[var(--yuzu-accent)]"
                            />
                            <span>Step enabled</span>
                          </label>

                          {missingPerm && desc.requiredPermission && (
                            <div
                              className="p-2 border rounded-[var(--yuzu-control-radius)] flex items-center justify-between gap-2 text-[11px]"
                              style={{ borderColor: 'var(--yuzu-warning)', backgroundColor: 'rgba(245,158,11,0.08)' }}
                            >
                              <span>Needs <code className="font-mono">{desc.requiredPermission}</code></span>
                              <button
                                type="button"
                                onClick={() => grantPermission(desc.requiredPermission!)}
                                className="px-2 py-0.5 font-semibold rounded-[3px] cursor-pointer shrink-0"
                                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                              >
                                Grant
                              </button>
                            </div>
                          )}

                          {/* CONDITION BUILDER (Operators + AND/OR rules) */}
                          {isCondition && (
                            <div className="pt-2 border-t space-y-2.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                              <div className="flex items-center justify-between">
                                <span className="font-semibold flex items-center gap-1">
                                  Condition Rules
                                  <ContextualHelpTip
                                    title="Condition Builder"
                                    body="Compare outputs from earlier steps. Add multiple rules combined with AND (all must match) or OR (any can match)."
                                  />
                                </span>
                                <select
                                  value={String(selectedStep.config.logicMode || 'AND')}
                                  onChange={(e) => handleUpdateStepConfig(selectedStep.id, { logicMode: e.target.value })}
                                  className="px-1.5 py-0.5 border text-[10.5px] rounded"
                                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  <option value="AND">Match ALL (AND)</option>
                                  <option value="OR">Match ANY (OR)</option>
                                </select>
                              </div>

                              {/* Primary rule */}
                              <div className="p-2 border rounded-[var(--yuzu-control-radius)] space-y-1.5" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                <label className="block space-y-0.5">
                                  <span className="text-[10px]" style={{ color: 'var(--yuzu-text-subtle)' }}>If Data</span>
                                  <select
                                    value={String(selectedStep.config.field || 'code')}
                                    onChange={(e) => handleUpdateStepConfig(selectedStep.id, { field: e.target.value })}
                                    className="w-full px-1.5 py-1 border rounded"
                                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                  >
                                    {availableDataOptions.map((opt) => (
                                      <option key={opt.key} value={opt.key}>
                                        {opt.label} ({opt.key})
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <select
                                  value={String(selectedStep.config.operator || 'contains')}
                                  onChange={(e) => handleUpdateStepConfig(selectedStep.id, { operator: e.target.value })}
                                  className="w-full px-1.5 py-1 border rounded"
                                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                >
                                  {CONDITION_OPERATORS.map((op) => (
                                    <option key={op.value} value={op.value}>{op.label}</option>
                                  ))}
                                </select>
                                {selectedStep.config.operator !== 'is-empty' && selectedStep.config.operator !== 'non-empty' && (
                                  <input
                                    type="text"
                                    placeholder="Compare value..."
                                    value={String(selectedStep.config.value ?? '')}
                                    onChange={(e) => handleUpdateStepConfig(selectedStep.id, { value: e.target.value })}
                                    className="w-full px-1.5 py-1 border rounded"
                                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                  />
                                )}
                              </div>

                              {/* Extra compound rules */}
                              {(Array.isArray(selectedStep.config.rules) ? (selectedStep.config.rules as ConditionRule[]) : []).map((rule, rIdx) => (
                                <div key={rule.id || rIdx} className="p-2 border rounded-[var(--yuzu-control-radius)] space-y-1.5" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span style={{ color: 'var(--yuzu-accent)' }}>{String(selectedStep.config.logicMode || 'AND')} Rule</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const cur = Array.isArray(selectedStep.config.rules) ? (selectedStep.config.rules as ConditionRule[]) : [];
                                        handleUpdateStepConfig(selectedStep.id, { rules: cur.filter((_, i) => i !== rIdx) });
                                      }}
                                      style={{ color: 'var(--yuzu-red)' }}
                                      className="cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                  <select
                                    value={rule.field}
                                    onChange={(e) => {
                                      const cur = [...(selectedStep.config.rules as ConditionRule[])];
                                      cur[rIdx] = { ...cur[rIdx], field: e.target.value };
                                      handleUpdateStepConfig(selectedStep.id, { rules: cur });
                                    }}
                                    className="w-full px-1.5 py-1 border rounded"
                                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                  >
                                    {availableDataOptions.map((opt) => (
                                      <option key={opt.key} value={opt.key}>{opt.label}</option>
                                    ))}
                                  </select>
                                  <select
                                    value={rule.operator}
                                    onChange={(e) => {
                                      const cur = [...(selectedStep.config.rules as ConditionRule[])];
                                      cur[rIdx] = { ...cur[rIdx], operator: e.target.value as ConditionOperator };
                                      handleUpdateStepConfig(selectedStep.id, { rules: cur });
                                    }}
                                    className="w-full px-1.5 py-1 border rounded"
                                    style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                  >
                                    {CONDITION_OPERATORS.map((op) => (
                                      <option key={op.value} value={op.value}>{op.label}</option>
                                    ))}
                                  </select>
                                  {rule.operator !== 'is-empty' && rule.operator !== 'non-empty' && (
                                    <input
                                      type="text"
                                      value={rule.value}
                                      onChange={(e) => {
                                        const cur = [...(selectedStep.config.rules as ConditionRule[])];
                                        cur[rIdx] = { ...cur[rIdx], value: e.target.value };
                                        handleUpdateStepConfig(selectedStep.id, { rules: cur });
                                      }}
                                      className="w-full px-1.5 py-1 border rounded"
                                      style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                                    />
                                  )}
                                </div>
                              ))}

                              <button
                                type="button"
                                onClick={() => {
                                  const cur = Array.isArray(selectedStep.config.rules) ? (selectedStep.config.rules as ConditionRule[]) : [];
                                  handleUpdateStepConfig(selectedStep.id, {
                                    rules: [...cur, { id: `r_${Math.random().toString(36).slice(2, 6)}`, field: 'code', operator: 'contains', value: '' }],
                                  });
                                }}
                                className="w-full py-1 border border-dashed text-[11px] rounded-[var(--yuzu-control-radius)] cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
                                style={{ borderColor: 'var(--yuzu-border-strong)', color: 'var(--yuzu-accent)' }}
                              >
                                + Add Rule
                              </button>
                            </div>
                          )}

                          {/* Generic Dynamic Parameter Editors for Non-Condition Steps */}
                          {!isCondition && (
                            <div className="pt-2 border-t space-y-2.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                              {(selectedStep.kind === 'output.notification' || selectedStep.kind === 'api.show-notification') && (
                                <>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Style</span>
                                    <select value={String(selectedStep.config.kind || 'ok')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { kind: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                      <option value="ok">Success</option>
                                      <option value="warn">Warning</option>
                                      <option value="err">Error</option>
                                    </select>
                                  </label>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Message</span>
                                    <textarea rows={3} value={String(selectedStep.config.message || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { message: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                  </label>
                                </>
                              )}

                              {(selectedStep.kind === 'api.read-file' || selectedStep.kind === 'api.write-file') && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>File Name</span>
                                  <input type="text" value={String(selectedStep.config.fileName || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { fileName: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {selectedStep.kind === 'api.write-file' && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Content</span>
                                  <textarea rows={3} value={String(selectedStep.config.content || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { content: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {selectedStep.kind === 'api.insert-text' && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Text / Snippet to Insert</span>
                                  <textarea rows={4} value={String(selectedStep.config.text || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { text: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {selectedStep.kind === 'network.http-request' && (
                                <>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Method</span>
                                    <select value={String(selectedStep.config.method || 'GET')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { method: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                      <option value="GET">GET</option>
                                      <option value="POST">POST</option>
                                    </select>
                                  </label>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>HTTPS URL</span>
                                    <input type="text" placeholder="https://api.example.com/..." value={String(selectedStep.config.url || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { url: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                  </label>
                                </>
                              )}

                              {selectedStep.kind === 'data.transform' && (
                                <>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Input Data</span>
                                    <select value={String(selectedStep.config.inputVar || 'code')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { inputVar: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                      {availableDataOptions.map((opt) => (
                                        <option key={opt.key} value={opt.key}>{opt.label} ({opt.key})</option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Transform Operation</span>
                                    <select value={String(selectedStep.config.transform || 'length')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { transform: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}>
                                      <option value="length">Character Length</option>
                                      <option value="trim">Trim Whitespace</option>
                                      <option value="uppercase">UPPERCASE</option>
                                      <option value="lowercase">lowercase</option>
                                    </select>
                                  </label>
                                </>
                              )}

                              {(selectedStep.kind === 'data.get-value' || selectedStep.kind === 'data.set-value') && (
                                <>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Storage Key</span>
                                    <input type="text" value={String(selectedStep.config.key || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { key: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                  </label>
                                  {selectedStep.kind === 'data.set-value' && (
                                    <label className="block space-y-1">
                                      <span style={{ color: 'var(--yuzu-text-muted)' }}>Value</span>
                                      <input type="text" value={String(selectedStep.config.value || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { value: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                    </label>
                                  )}
                                </>
                              )}

                              {selectedStep.kind === 'api.get-editor-content' && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Save Output As Variable</span>
                                  <input type="text" value={String(selectedStep.config.outputVar || 'code')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { outputVar: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {selectedStep.kind === 'logic.delay' && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Delay (ms)</span>
                                  <input type="number" min={50} max={5000} value={Number(selectedStep.config.ms || 300)} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { ms: Number(e.target.value) })} className="w-full px-2 py-1 border tabular-nums rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {selectedStep.kind === 'logic.loop' && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Iterations (max 10)</span>
                                  <input type="number" min={1} max={10} value={Number(selectedStep.config.iterations || 2)} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { iterations: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className="w-full px-2 py-1 border tabular-nums rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {(selectedStep.kind === 'api.send-widget-event' || selectedStep.kind === 'output.widget-update' || selectedStep.kind === 'trigger.widget-event') && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Port ID</span>
                                  <input type="text" value={String(selectedStep.config.portId || 'output')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { portId: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {selectedStep.kind === 'api.open-panel' && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Panel Name</span>
                                  <input type="text" value={String(selectedStep.config.panelName || 'Output')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { panelName: e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {(selectedStep.kind === 'data.string' || selectedStep.kind === 'data.number' || selectedStep.kind === 'data.boolean') && (
                                <>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Variable Name</span>
                                    <input type="text" value={String(selectedStep.config.varName || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { varName: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                  </label>
                                  <label className="block space-y-1">
                                    <span style={{ color: 'var(--yuzu-text-muted)' }}>Value</span>
                                    <input type="text" value={String(selectedStep.config.value ?? '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { value: selectedStep.kind === 'data.number' ? Number(e.target.value) : selectedStep.kind === 'data.boolean' ? e.target.value === 'true' : e.target.value })} className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                  </label>
                                </>
                              )}

                              {(selectedStep.kind === 'trigger.button-click' || selectedStep.kind === 'trigger.manual') && (
                                <label className="block space-y-1">
                                  <span style={{ color: 'var(--yuzu-text-muted)' }}>Command ID</span>
                                  <input type="text" value={String(selectedStep.config.commandId || '')} onChange={(e) => handleUpdateStepConfig(selectedStep.id, { commandId: e.target.value })} className="w-full px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)]" style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }} />
                                </label>
                              )}

                              {/* Visual Data Mapping Insertion Chips */}
                              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--yuzu-hairline)' }}>
                                <div className="text-[10.5px] font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>
                                  Available Data Variables
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {availableDataOptions.slice(0, 8).map((opt) => (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      title={`Copy {{${opt.key}}}`}
                                      onClick={() => {
                                        navigator.clipboard?.writeText(`{{${opt.key}}}`).catch(() => undefined);
                                        onNotice('ok', `Copied {{${opt.key}}}`);
                                      }}
                                      className="px-1.5 py-0.5 border font-mono text-[10px] rounded-[3px] cursor-pointer hover:bg-[var(--yuzu-accent-soft)]"
                                      style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
                                    >
                                      {`{{${opt.key}}}`}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </div>
              </aside>
            )}
          </div>
        )}

        {/* COLLAPSIBLE BOTTOM DRAWER (Test Run, Execution Log, Errors, Warnings) */}
        {workflow.mode !== 'code' && showBottomDrawer && (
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
                  { id: 'test', label: 'Test Run', icon: Play, count: undefined },
                  { id: 'log', label: 'Execution Log', icon: Terminal, count: executionLogs.length },
                  { id: 'errors', label: 'Errors', icon: AlertCircle, count: errorNotes.length },
                  { id: 'warnings', label: 'Warnings', icon: AlertTriangle, count: warningNotes.length },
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
                        color: active ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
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
              <button
                type="button"
                onClick={() => setShowBottomDrawer(false)}
                aria-label="Close bottom drawer"
                className="p-1 hover:bg-[var(--yuzu-hover-tint)] rounded cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto">
              {bottomTab === 'test' && (
                <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3 h-full">
                  <div className="flex flex-col gap-1.5 min-h-0">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Sample Input (JSON)</span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[10.5px]">
                        <input
                          type="checkbox"
                          checked={dryRun}
                          onChange={(e) => setDryRun(e.target.checked)}
                          className="accent-[var(--yuzu-accent)]"
                        />
                        Safe Dry-Run
                      </label>
                    </div>
                    <textarea
                      value={sampleInputJson}
                      onChange={(e) => setSampleInputJson(e.target.value)}
                      className="flex-1 min-h-[80px] p-2 border font-mono text-[11px] rounded-[var(--yuzu-control-radius)] outline-none resize-none"
                      style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => void handleRunTest()}
                        className="px-3 py-1 text-[11px] font-semibold flex items-center gap-1 rounded-[var(--yuzu-control-radius)] cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                      >
                        {lastRunResult ? <RotateCcw className="w-3 h-3" aria-hidden="true" /> : <Play className="w-3 h-3" aria-hidden="true" />}
                        {isRunning ? 'Running...' : lastRunResult ? 'Retry Test' : 'Run Workflow Test'}
                      </button>
                      <span className="text-[10.5px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        {dryRun ? 'No files or code will be modified.' : 'Live mode executes against active IDE.'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 min-h-0 overflow-y-auto">
                    <div className="text-[11px] font-medium flex items-center justify-between" style={{ color: 'var(--yuzu-text-muted)' }}>
                      <span>Step-by-Step Results</span>
                      {lastRunResult && (
                        <span className="tabular-nums" style={{ color: lastRunResult.ok ? 'var(--yuzu-green)' : 'var(--yuzu-red)' }}>
                          {lastRunResult.ok ? 'PASSED' : 'FAILED'} · {lastRunResult.totalDurationMs}ms
                        </span>
                      )}
                    </div>
                    {!lastRunResult ? (
                      <div className="p-3 border border-dashed text-[11px] text-center rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-subtle)' }}>
                        Click Run Workflow Test to trace every step and view output data.
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {lastRunResult.steps.map((t, i) => (
                          <div
                            key={`${t.nodeId}-${i}`}
                            onClick={() => setSelectedStepId(t.nodeId)}
                            className="px-2 py-1 border rounded-[var(--yuzu-control-radius)] flex items-center justify-between gap-2 text-[10.5px] cursor-pointer"
                            style={{
                              backgroundColor: 'var(--yuzu-bg)',
                              borderColor: t.status === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-hairline)',
                            }}
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-semibold">{i + 1}. {t.title}</span>{' '}
                              <span className="font-mono" style={{ color: 'var(--yuzu-text-muted)' }}>→ {t.outputSummary}</span>
                            </div>
                            <span className="tabular-nums shrink-0 opacity-70">{t.durationMs}ms</span>
                          </div>
                        ))}
                        {lastRunResult.error && (
                          <div className="p-2 border text-[11px] rounded-[var(--yuzu-control-radius)]" style={{ borderColor: 'var(--yuzu-red)', color: 'var(--yuzu-red)', backgroundColor: 'var(--yuzu-red-soft)' }}>
                            {lastRunResult.error}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {bottomTab === 'log' && (
                <div className="p-2 space-y-1 font-mono text-[10.5px] tabular-nums">
                  {executionLogs.length === 0 ? (
                    <div className="p-1" style={{ color: 'var(--yuzu-text-subtle)' }}>No workflow runs logged yet.</div>
                  ) : (
                    executionLogs.map((l) => (
                      <div key={l.id} className="px-2 py-0.5 border-b flex justify-between" style={{ borderColor: 'var(--yuzu-hairline)', color: l.level === 'error' ? 'var(--yuzu-red)' : 'var(--yuzu-text)' }}>
                        <span>{l.message}</span>
                        <span className="opacity-60">{l.time}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {bottomTab === 'errors' && (
                <div className="p-3 space-y-1.5">
                  {errorNotes.length === 0 ? (
                    <div className="text-[11px]" style={{ color: 'var(--yuzu-green)' }}>No workflow errors detected.</div>
                  ) : (
                    errorNotes.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => n.targetId && setSelectedStepId(n.targetId)}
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
                        onClick={() => n.targetId && setSelectedStepId(n.targetId)}
                        className="p-2 border text-[11px] rounded-[var(--yuzu-control-radius)] cursor-pointer"
                        style={{ borderColor: 'var(--yuzu-warning)' }}
                      >
                        {n.message}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* MODALS */}
      {showWizard && (
        <GuidedCreationModal
          kind="plugin"
          onClose={() => setShowWizard(false)}
          onApplyPluginTemplate={handleApplyTemplate}
        />
      )}
      {showTemplates && (
        <TemplatePickerModal
          kind="plugin"
          onClose={() => setShowTemplates(false)}
          onSelectPluginTemplate={handleApplyTemplate}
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
