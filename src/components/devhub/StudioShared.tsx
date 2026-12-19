import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  HelpCircle,
  Layers,
  LayoutTemplate,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { EXTENSION_PERMISSIONS_CATALOG } from '../../extensions/permissions';
import type {
  ExtensionDevProject,
  ExtensionPermissionId,
  PluginWorkflowDocument,
  VisualBuilderDocument,
} from '../../extensions/types';
import {
  PLUGIN_TEMPLATE_PRESETS,
  WIDGET_TEMPLATE_PRESETS,
  type PluginTemplatePreset,
  type WidgetTemplatePreset,
} from '../../extensions/studioTemplates';

/* ------------------------------------------------------------------ */
/* Undo / Redo History Hook                                           */
/* ------------------------------------------------------------------ */

export interface StudioHistoryApi<T> {
  pushSnapshot: (snapshot: T) => void;
  undo: () => T | null;
  redo: () => T | null;
  reset: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useStudioHistory<T>(maxEntries = 30): StudioHistoryApi<T> {
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const [, bump] = useState(0);

  const pushSnapshot = useCallback(
    (snapshot: T) => {
      pastRef.current.push(structuredClone(snapshot));
      if (pastRef.current.length > maxEntries) {
        pastRef.current.shift();
      }
      futureRef.current = [];
      bump((n) => n + 1);
    },
    [maxEntries]
  );

  const undo = useCallback((): T | null => {
    const prev = pastRef.current.pop();
    if (!prev) return null;
    bump((n) => n + 1);
    return structuredClone(prev);
  }, []);

  const redo = useCallback((): T | null => {
    const next = futureRef.current.pop();
    if (!next) return null;
    bump((n) => n + 1);
    return structuredClone(next);
  }, []);

  const pushToRedo = useCallback((snapshot: T) => {
    futureRef.current.push(structuredClone(snapshot));
    if (futureRef.current.length > maxEntries) {
      futureRef.current.shift();
    }
    bump((n) => n + 1);
  }, [maxEntries]);

  const pushToPastOnly = useCallback((snapshot: T) => {
    pastRef.current.push(structuredClone(snapshot));
    if (pastRef.current.length > maxEntries) {
      pastRef.current.shift();
    }
    bump((n) => n + 1);
  }, [maxEntries]);

  const reset = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    bump((n) => n + 1);
  }, []);

  return {
    pushSnapshot,
    undo: () => undo(),
    redo: () => redo(),
    reset,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    // Internal helpers attached cleanly via closure helper below
    ...({ _pushToRedo: pushToRedo, _pushToPastOnly: pushToPastOnly } as object),
  } as StudioHistoryApi<T>;
}

/** Convenience wrapper that handles current-value swapping during undo/redo. */
export function useDocumentHistory<T>(
  currentValue: T,
  onRestore: (next: T) => void,
  maxEntries = 30
) {
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const [, forceUpdate] = useState(0);

  const recordBeforeChange = useCallback(
    (snapshot: T) => {
      pastRef.current.push(structuredClone(snapshot));
      if (pastRef.current.length > maxEntries) {
        pastRef.current.shift();
      }
      futureRef.current = [];
      forceUpdate((n) => n + 1);
    },
    [maxEntries]
  );

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(structuredClone(currentValue));
    onRestore(structuredClone(prev));
    forceUpdate((n) => n + 1);
  }, [currentValue, onRestore]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(structuredClone(currentValue));
    onRestore(structuredClone(next));
    forceUpdate((n) => n + 1);
  }, [currentValue, onRestore]);

  const reset = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    forceUpdate((n) => n + 1);
  }, []);

  return {
    recordBeforeChange,
    undo,
    redo,
    reset,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
  };
}

/* ------------------------------------------------------------------ */
/* Debounced Autosave Hook                                            */
/* ------------------------------------------------------------------ */

export type StudioSaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

export function useStudioAutosave<T>(
  latestProject: T,
  projectId: string,
  revisionKey: string,
  onSave: (project: T) => Promise<void>,
  delayMs = 1500
) {
  const [status, setStatus] = useState<StudioSaveStatus>('saved');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [lastSavedAt, setLastSavedAt] = useState<number>(Date.now());
  const lastSavedRevisionRef = useRef<string>(revisionKey);
  const lastProjectIdRef = useRef<string>(projectId);
  const timerRef = useRef<number | null>(null);
  const latestRef = useRef<T>(latestProject);
  const onSaveRef = useRef(onSave);
  latestRef.current = latestProject;
  onSaveRef.current = onSave;

  // Reset baseline when switching projects
  useEffect(() => {
    if (lastProjectIdRef.current !== projectId) {
      lastProjectIdRef.current = projectId;
      lastSavedRevisionRef.current = revisionKey;
      setStatus('saved');
      setErrorMsg('');
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
  }, [projectId, revisionKey]);

  const performSave = useCallback(async (rev: string) => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStatus('saving');
    setErrorMsg('');
    try {
      await onSaveRef.current(latestRef.current);
      lastSavedRevisionRef.current = rev;
      setLastSavedAt(Date.now());
      setStatus('saved');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Save failed.');
    }
  }, []);

  useEffect(() => {
    if (revisionKey === lastSavedRevisionRef.current) return;
    setStatus('unsaved');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void performSave(revisionKey);
    }, delayMs);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [revisionKey, delayMs, performSave]);

  const saveNow = useCallback(async () => {
    await performSave(revisionKey);
  }, [performSave, revisionKey]);

  return { status, errorMsg, lastSavedAt, saveNow };
}

/* ------------------------------------------------------------------ */
/* Quiet Save Status Indicator (Zero-pill inline text)                */
/* ------------------------------------------------------------------ */

export const SaveStatusIndicator: React.FC<{
  status: StudioSaveStatus;
  errorMsg?: string;
  onRetry?: () => void;
}> = ({ status, errorMsg, onRetry }) => {
  if (status === 'saving') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] whitespace-nowrap shrink-0 tabular-nums"
        style={{ color: 'var(--yuzu-text-muted)' }}
      >
        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
        Saving...
      </span>
    );
  }
  if (status === 'unsaved') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] whitespace-nowrap shrink-0"
        style={{ color: 'var(--yuzu-warning)' }}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--yuzu-warning)' }} />
        Unsaved
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] whitespace-nowrap shrink-0"
        style={{ color: 'var(--yuzu-red)' }}
        title={errorMsg}
      >
        <AlertCircle className="w-3 h-3" aria-hidden="true" />
        Error
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="underline cursor-pointer hover:opacity-80 ml-0.5"
          >
            Retry
          </button>
        )}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] whitespace-nowrap shrink-0"
      style={{ color: 'var(--yuzu-green)' }}
    >
      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
      Saved
    </span>
  );
};

/* ------------------------------------------------------------------ */
/* Contextual Help Tooltip                                            */
/* ------------------------------------------------------------------ */

export const ContextualHelpTip: React.FC<{
  title: string;
  body: string;
}> = ({ title, body }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => window.setTimeout(() => setOpen(false), 160)}
        aria-label={`Help: ${title}`}
        className="p-0.5 rounded hover:bg-[var(--yuzu-hover-tint)] cursor-pointer"
        style={{ color: 'var(--yuzu-text-subtle)' }}
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div
          className="absolute left-0 top-full mt-1 z-50 w-56 p-2.5 border text-[11px] leading-relaxed rounded-[var(--yuzu-control-radius)] shadow-lg"
          style={{
            backgroundColor: 'var(--yuzu-surface)',
            borderColor: 'var(--yuzu-border-strong)',
            color: 'var(--yuzu-text)',
          }}
        >
          <div className="font-semibold mb-0.5">{title}</div>
          <div style={{ color: 'var(--yuzu-text-muted)' }}>{body}</div>
        </div>
      )}
    </span>
  );
};

/* ------------------------------------------------------------------ */
/* Guided Creation 6-Step Wizard                                      */
/* ------------------------------------------------------------------ */

export const GuidedCreationModal: React.FC<{
  kind: 'widget' | 'plugin';
  onClose: () => void;
  onApplyWidgetTemplate?: (doc: VisualBuilderDocument, preset: WidgetTemplatePreset) => void;
  onApplyPluginTemplate?: (workflow: PluginWorkflowDocument, preset: PluginTemplatePreset) => void;
}> = ({ kind, onClose, onApplyWidgetTemplate, onApplyPluginTemplate }) => {
  const [step, setStep] = useState(0);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    kind === 'widget' ? WIDGET_TEMPLATE_PRESETS[4].id : PLUGIN_TEMPLATE_PRESETS[1].id
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const stepsMeta =
    kind === 'widget'
      ? [
          {
            title: '1. What You Will Build',
            subtitle: 'Visual Widget Studio lets you design interactive IDE panels without writing code.',
            body: 'Start from a ready-made template or a blank canvas. Arrange real UI parts with drag-and-drop, wire actions in plain English, and preview live inside the IDE sandbox.',
            icon: Sparkles,
          },
          {
            title: '2. Choose a Starting Template',
            subtitle: 'Pick a preset below — you can customize every component afterwards.',
            body: 'Templates initialize layout, starter state, and sample components automatically.',
            icon: LayoutTemplate,
          },
          {
            title: '3. Edit on the Visual Canvas',
            subtitle: 'Add parts from the left Library and organize them in Layers.',
            body: 'Click or drag components onto the canvas. Drop parts inside Containers, Rows, Columns, Grids, or Cards to nest them. Use Undo / Redo anytime.',
            icon: Layers,
          },
          {
            title: '4. Configure Appearance & Behavior',
            subtitle: 'Use the right Properties Inspector tabs.',
            body: 'Switch between Content, Layout, Appearance, Behavior, and Data. Only relevant controls are shown for the selected component — no raw JSON needed.',
            icon: Settings,
          },
          {
            title: '5. Preview & Test Live',
            subtitle: 'Verify responsiveness and sandbox safety in the bottom drawer.',
            body: 'Toggle Standard, Narrow, or Compact preview widths. Check Errors and Warnings tabs to catch missing permissions or mismatched data bindings.',
            icon: Play,
          },
          {
            title: '6. Save & Install to Workspace',
            subtitle: 'Autosave keeps your draft safe in IndexedDB.',
            body: 'Click Install to add your widget directly into any workspace panel, or Export ZIP to share it.',
            icon: Save,
          },
        ]
      : [
          {
            title: '1. What You Will Build',
            subtitle: 'Plugin Studio uses a step-by-step Workflow Builder to automate your IDE.',
            body: 'Define what triggers your plugin (file saved, button click, code run), then stack readable Action, Condition, and Data steps from top to bottom.',
            icon: Wand2,
          },
          {
            title: '2. Choose a Workflow Template',
            subtitle: 'Pick a starter workflow and customize its steps.',
            body: 'You can start blank or load a practical example like Pre-Submit Code Audit or Auto-Run & Report.',
            icon: LayoutTemplate,
          },
          {
            title: '3. Add & Reorder Steps',
            subtitle: 'Pick Triggers, Actions, Logic, and Data blocks from the left panel.',
            body: 'Click + Add Step anywhere in the vertical sequence. Condition blocks create clear True / False branches so you can inspect every path.',
            icon: Layers,
          },
          {
            title: '4. Map Data & Permissions',
            subtitle: 'Configure each step inside the right Step Inspector.',
            body: 'Use dropdown pickers to pass output from previous steps into notifications or conditions. Required permissions show up with 1-click Auto-Sync.',
            icon: ShieldCheck,
          },
          {
            title: '5. Test Safely in Dry-Run Mode',
            subtitle: 'Run step-by-step simulations without altering real files.',
            body: 'Open the bottom Test Run drawer, supply sample input, and watch each step highlight as it executes with outputs and errors.',
            icon: Play,
          },
          {
            title: '6. Save, Export & Activate',
            subtitle: 'Install locally or export a signed .yuzuext.zip bundle.',
            body: 'Your workflow automatically stays synced with legacy graph view and Hybrid/Code modes without losing @yuzu-code-only custom code.',
            icon: Save,
          },
        ];

  const current = stepsMeta[step];
  const IconComp = current.icon;

  const handleFinish = () => {
    if (kind === 'widget' && onApplyWidgetTemplate) {
      const preset = WIDGET_TEMPLATE_PRESETS.find((t) => t.id === selectedPresetId);
      if (preset) onApplyWidgetTemplate(preset.buildDocument(), preset);
    }
    if (kind === 'plugin' && onApplyPluginTemplate) {
      const preset = PLUGIN_TEMPLATE_PRESETS.find((t) => t.id === selectedPresetId);
      if (preset) onApplyPluginTemplate(preset.buildWorkflow(), preset);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Guided ${kind === 'widget' ? 'Widget' : 'Plugin'} Creation`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl border shadow-2xl rounded-[var(--yuzu-card-radius)] overflow-hidden flex flex-col max-h-[88vh]"
        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span className="font-display font-semibold text-sm">
              Guided {kind === 'widget' ? 'Widget' : 'Plugin'} Setup
            </span>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
              Step {step + 1} of {stepsMeta.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-1 cursor-pointer rounded hover:bg-[var(--yuzu-hover-tint)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step progress bar */}
        <div className="h-1 w-full" style={{ backgroundColor: 'var(--yuzu-hairline)' }}>
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${((step + 1) / stepsMeta.length) * 100}%`,
              backgroundColor: 'var(--yuzu-accent)',
            }}
          />
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 rounded-[var(--yuzu-control-radius)] border flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--yuzu-accent-soft)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
            >
              <IconComp className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display font-bold text-base">{current.title}</h2>
              <p className="text-xs font-medium" style={{ color: 'var(--yuzu-text)' }}>{current.subtitle}</p>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>{current.body}</p>
            </div>
          </div>

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {(kind === 'widget' ? WIDGET_TEMPLATE_PRESETS : PLUGIN_TEMPLATE_PRESETS).map((tpl) => {
                const active = selectedPresetId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedPresetId(tpl.id)}
                    className="p-3 border text-left cursor-pointer rounded-[var(--yuzu-control-radius)] transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                      borderColor: active ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs">{tpl.name}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />}
                    </div>
                    <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
                      {tpl.description}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-3 py-1.5 border text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs cursor-pointer hover:underline"
              style={{ color: 'var(--yuzu-text-muted)' }}
            >
              Skip Guide
            </button>
            {step < stepsMeta.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(stepsMeta.length - 1, s + 1))}
                className="px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              >
                Apply Template &amp; Start
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Template Picker Modal                                              */
/* ------------------------------------------------------------------ */

export const TemplatePickerModal: React.FC<{
  kind: 'widget' | 'plugin';
  onClose: () => void;
  onSelectWidgetTemplate?: (doc: VisualBuilderDocument, preset: WidgetTemplatePreset) => void;
  onSelectPluginTemplate?: (workflow: PluginWorkflowDocument, preset: PluginTemplatePreset) => void;
}> = ({ kind, onClose, onSelectWidgetTemplate, onSelectPluginTemplate }) => {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const applyWidget = (preset: WidgetTemplatePreset) => {
    onSelectWidgetTemplate?.(preset.buildDocument(), preset);
    onClose();
  };

  const applyPlugin = (preset: PluginTemplatePreset) => {
    onSelectPluginTemplate?.(preset.buildWorkflow(), preset);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Choose ${kind} template`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl border shadow-2xl rounded-[var(--yuzu-card-radius)] overflow-hidden flex flex-col max-h-[86vh]"
        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span className="font-display font-semibold text-sm">
              {kind === 'widget' ? 'Widget Templates (9)' : 'Plugin Workflow Templates (4)'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates"
            className="p-1 cursor-pointer rounded hover:bg-[var(--yuzu-hover-tint)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {kind === 'widget'
            ? WIDGET_TEMPLATE_PRESETS.map((preset) => {
                const isConfirming = confirmId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className="border p-3.5 flex flex-col justify-between gap-2.5 rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: isConfirming ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)' }}
                  >
                    <div className="space-y-1">
                      <div className="text-[10px] font-medium uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        {preset.category} · {preset.recommendedSize.colSpan}×{preset.recommendedSize.rowSpan}
                      </div>
                      <div className="font-display font-semibold text-xs">{preset.name}</div>
                      <p className="text-[11px] leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {preset.description}
                      </p>
                    </div>
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyWidget(preset)}
                          className="flex-1 py-1 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          Replace Canvas
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="px-2 py-1 text-[11px] border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(preset.id)}
                        className="w-full py-1.5 text-[11px] font-medium border cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        Use Template
                      </button>
                    )}
                  </div>
                );
              })
            : PLUGIN_TEMPLATE_PRESETS.map((preset) => {
                const isConfirming = confirmId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className="border p-3.5 flex flex-col justify-between gap-2.5 rounded-[var(--yuzu-control-radius)]"
                    style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: isConfirming ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)' }}
                  >
                    <div className="space-y-1">
                      <div className="text-[10px] font-medium uppercase tracking-wider" style={{ color: 'var(--yuzu-text-subtle)' }}>
                        Step Workflow
                      </div>
                      <div className="font-display font-semibold text-xs">{preset.name}</div>
                      <p className="text-[11px] leading-snug" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {preset.description}
                      </p>
                    </div>
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyPlugin(preset)}
                          className="flex-1 py-1 text-[11px] font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                        >
                          Replace Steps
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="px-2 py-1 text-[11px] border cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-hairline)' }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(preset.id)}
                        className="w-full py-1.5 text-[11px] font-medium border cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
                        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                      >
                        Use Template
                      </button>
                    )}
                  </div>
                );
              })}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Project Settings Modal                                             */
/* ------------------------------------------------------------------ */

function bumpSemver(version: string, part: 'patch' | 'minor' | 'major'): string {
  const parts = version.split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  if (part === 'major') return `${parts[0] + 1}.0.0`;
  if (part === 'minor') return `${parts[0]}.${parts[1] + 1}.0`;
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
}

export const ProjectSettingsModal: React.FC<{
  project: ExtensionDevProject;
  detectedPermissions: ExtensionPermissionId[];
  onUpdateProject: (next: ExtensionDevProject) => void;
  onDuplicateProject?: (project: ExtensionDevProject) => void;
  onExportZip?: (project: ExtensionDevProject) => void;
  onClose: () => void;
}> = ({
  project,
  detectedPermissions,
  onUpdateProject,
  onDuplicateProject,
  onExportZip,
  onClose,
}) => {
  const [draft, setDraft] = useState(() => structuredClone(project.manifest));
  const [tagsText, setTagsText] = useState(() => (project.manifest.tags || []).join(', '));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const togglePermission = (perm: ExtensionPermissionId) => {
    setDraft((prev) => {
      const has = prev.permissions.includes(perm);
      return {
        ...prev,
        permissions: has
          ? prev.permissions.filter((p) => p !== perm)
          : [...prev.permissions, perm],
      };
    });
  };

  const handleSyncDetected = () => {
    setDraft((prev) => ({
      ...prev,
      permissions: Array.from(new Set([...prev.permissions, ...detectedPermissions])),
    }));
  };

  const handleSave = () => {
    const nextManifest = {
      ...draft,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    const nextProject: ExtensionDevProject = {
      ...project,
      manifest: nextManifest,
      files: {
        ...project.files,
        'manifest.json': {
          path: 'manifest.json',
          content: JSON.stringify(nextManifest, null, 2),
          language: 'json',
          updatedAt: Date.now(),
        },
      },
      updatedAt: Date.now(),
    };
    onUpdateProject(nextProject);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.52)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Project Settings"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl border shadow-2xl rounded-[var(--yuzu-card-radius)] overflow-hidden flex flex-col max-h-[88vh]"
        style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <span className="font-display font-semibold text-sm">Project Settings</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1 cursor-pointer rounded hover:bg-[var(--yuzu-hover-tint)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Display Name</span>
              <input
                type="text"
                value={draft.displayName}
                onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Author</span>
              <input
                type="text"
                value={draft.author}
                onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Description</span>
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none resize-none"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Category</span>
              <input
                type="text"
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Tags (comma separated)</span>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="tracker, dashboard, cpp"
                className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] outline-none"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Version</span>
            <input
              type="text"
              value={draft.version}
              onChange={(e) => setDraft({ ...draft, version: e.target.value })}
              className="w-24 px-2 py-1 border font-mono rounded-[var(--yuzu-control-radius)] outline-none tabular-nums"
              style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
            />
            {(['patch', 'minor', 'major'] as const).map((part) => (
              <button
                key={part}
                type="button"
                onClick={() => setDraft({ ...draft, version: bumpSemver(draft.version, part) })}
                className="px-2 py-1 border text-[11px] capitalize cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                style={{ borderColor: 'var(--yuzu-hairline)' }}
              >
                +{part}
              </button>
            ))}
          </div>

          {project.kind === 'widget' && draft.widget && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Default Width (grid cols)</span>
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={draft.widget.defaultColSpan}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      widget: { ...draft.widget!, defaultColSpan: Math.min(12, Math.max(2, Number(e.target.value) || 6)) },
                    })
                  }
                  className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] tabular-nums"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium" style={{ color: 'var(--yuzu-text-muted)' }}>Default Height (grid rows)</span>
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={draft.widget.defaultRowSpan}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      widget: { ...draft.widget!, defaultRowSpan: Math.min(12, Math.max(2, Number(e.target.value) || 5)) },
                    })
                  }
                  className="w-full px-2.5 py-1.5 border rounded-[var(--yuzu-control-radius)] tabular-nums"
                  style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
            </div>
          )}

          {/* Permissions section */}
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                Permissions ({draft.permissions.length})
              </span>
              {detectedPermissions.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncDetected}
                  className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-accent)' }}
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  Sync Required ({detectedPermissions.length})
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {EXTENSION_PERMISSIONS_CATALOG.map((perm) => {
                const checked = draft.permissions.includes(perm.id);
                const required = detectedPermissions.includes(perm.id);
                return (
                  <label
                    key={perm.id}
                    className="flex items-start gap-2 p-2 border rounded-[var(--yuzu-control-radius)] cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
                    style={{
                      backgroundColor: checked ? 'var(--yuzu-bg)' : 'transparent',
                      borderColor: required && !checked ? 'var(--yuzu-warning)' : 'var(--yuzu-hairline)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(perm.id)}
                      className="mt-0.5 accent-[var(--yuzu-accent)]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-medium truncate">{perm.label}</span>
                        <span
                          className="text-[9.5px] uppercase font-mono shrink-0"
                          style={{
                            color:
                              perm.risk === 'high'
                                ? 'var(--yuzu-red)'
                                : perm.risk === 'medium'
                                ? 'var(--yuzu-warning)'
                                : 'var(--yuzu-green)',
                          }}
                        >
                          {perm.risk}
                        </span>
                      </div>
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                        {perm.id}{required ? ' · Needed' : ''}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          {(onDuplicateProject || onExportZip) && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--yuzu-hairline)' }}>
              {onDuplicateProject && (
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateProject(project);
                    onClose();
                  }}
                  className="px-2.5 py-1.5 border flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Duplicate Project
                </button>
              )}
              {onExportZip && (
                <button
                  type="button"
                  onClick={() => onExportZip(project)}
                  className="px-2.5 py-1.5 border flex items-center gap-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                  style={{ borderColor: 'var(--yuzu-hairline)' }}
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export .yuzuext.zip
                </button>
              )}
            </div>
          )}
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-end gap-2"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border text-xs cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-hover-tint)]"
            style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-3.5 py-1.5 text-xs font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
            style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};
