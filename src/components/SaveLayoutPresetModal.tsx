import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Check, LayoutGrid, RotateCcw, Trash2, X } from 'lucide-react';
import type { SavedLayoutDefinition } from '../types';
import { Button } from './ui';

export interface SaveLayoutPresetModalProps {
  open: boolean;
  activeProjectName: string;
  activeLayoutId: string;
  defaultLayoutId: string;
  customLayouts: SavedLayoutDefinition[];
  currentPanelCount: number;
  currentWidgetCount: number;
  onClose: () => void;
  onSaveNewPreset: (params: {
    name: string;
    description: string;
    setAsDefault: boolean;
  }) => void;
  onOverwritePreset: (
    layoutId: string,
    params: { name: string; description: string; setAsDefault: boolean }
  ) => void;
  onApplyPreset: (layout: SavedLayoutDefinition) => void;
  onSetDefaultPreset: (layoutId: string) => void;
  onDeletePreset: (layoutId: string) => void;
}

export function SaveLayoutPresetModal({
  open,
  activeProjectName,
  activeLayoutId,
  defaultLayoutId,
  customLayouts,
  currentPanelCount,
  currentWidgetCount,
  onClose,
  onSaveNewPreset,
  onOverwritePreset,
  onApplyPreset,
  onSetDefaultPreset,
  onDeletePreset,
}: SaveLayoutPresetModalProps) {
  const activeCustom = customLayouts.find((l) => l.id === activeLayoutId) || null;
  const [saveMode, setSaveMode] = useState<'new' | 'overwrite'>(activeCustom ? 'overwrite' : 'new');
  const [targetOverwriteId, setTargetOverwriteId] = useState<string>(
    activeCustom?.id || customLayouts[0]?.id || ''
  );
  const [name, setName] = useState<string>(
    activeCustom?.name || `${activeProjectName} Preset`
  );
  const [description, setDescription] = useState<string>(
    activeCustom?.description || ''
  );
  const [setAsDefault, setSetAsDefault] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    const currentCustom = customLayouts.find((l) => l.id === activeLayoutId) || null;
    if (currentCustom) {
      setSaveMode('overwrite');
      setTargetOverwriteId(currentCustom.id);
      setName(currentCustom.name);
      setDescription(currentCustom.description);
    } else {
      setSaveMode('new');
      setTargetOverwriteId(customLayouts[0]?.id || '');
      setName(`${activeProjectName} Preset`);
      setDescription('');
    }
    setSetAsDefault(false);
  }, [open, activeLayoutId, activeProjectName, customLayouts]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const canSave = name.trim().length > 0 && currentPanelCount > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    const cleanName = name.trim().slice(0, 60);
    const cleanDesc =
      description.trim().slice(0, 200) ||
      `Custom preset (${currentPanelCount} panels, ${currentWidgetCount} widgets)`;

    if (saveMode === 'overwrite' && targetOverwriteId) {
      onOverwritePreset(targetOverwriteId, {
        name: cleanName,
        description: cleanDesc,
        setAsDefault,
      });
    } else {
      onSaveNewPreset({
        name: cleanName,
        description: cleanDesc,
        setAsDefault,
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-layout-preset-title"
      onClick={onClose}
    >
      <div
        className="yuzu-modal w-full max-w-xl max-h-[88vh] border flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-border)',
          color: 'var(--yuzu-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookmarkPlus className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <h2 id="save-layout-preset-title" className="font-display font-bold text-sm truncate">
              Save &amp; Manage Layout Presets
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
          <form
            onSubmit={handleSubmit}
            className="p-3.5 border space-y-3 rounded-[var(--yuzu-card-radius)]"
            style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold">Save Current Workspace Arrangement</div>
              <span className="font-mono text-[10px] tabular-nums" style={{ color: 'var(--yuzu-text-muted)' }}>
                {currentPanelCount} panels · {currentWidgetCount} widgets
              </span>
            </div>

            {customLayouts.length > 0 && (
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('new');
                    setName(`${activeProjectName} Preset`);
                    setDescription('');
                  }}
                  className="px-2.5 py-1 border font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    borderColor: saveMode === 'new' ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                    backgroundColor: saveMode === 'new' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                    color: saveMode === 'new' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  Save as New Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('overwrite');
                    const picked = customLayouts.find((l) => l.id === targetOverwriteId) || customLayouts[0];
                    if (picked) {
                      setTargetOverwriteId(picked.id);
                      setName(picked.name);
                      setDescription(picked.description);
                    }
                  }}
                  className="px-2.5 py-1 border font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    borderColor: saveMode === 'overwrite' ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                    backgroundColor: saveMode === 'overwrite' ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                    color: saveMode === 'overwrite' ? 'var(--yuzu-accent)' : 'var(--yuzu-text-muted)',
                  }}
                >
                  Update Existing ({customLayouts.length})
                </button>
              </div>
            )}

            {saveMode === 'overwrite' && customLayouts.length > 0 && (
              <div>
                <label htmlFor="preset-overwrite-select" className="block text-[11px] font-medium mb-1">
                  Preset to Update
                </label>
                <select
                  id="preset-overwrite-select"
                  value={targetOverwriteId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTargetOverwriteId(nextId);
                    const found = customLayouts.find((l) => l.id === nextId);
                    if (found) {
                      setName(found.name);
                      setDescription(found.description);
                    }
                  }}
                  className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
                >
                  {customLayouts.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.slots.length} panels)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <div>
                <label htmlFor="preset-name-input" className="block text-[11px] font-medium mb-1">
                  Preset Name
                </label>
                <input
                  id="preset-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. My AtCoder Cockpit"
                  maxLength={60}
                  autoFocus
                  className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
                />
              </div>

              <div>
                <label htmlFor="preset-desc-input" className="block text-[11px] font-medium mb-1">
                  Description (optional)
                </label>
                <input
                  id="preset-desc-input"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Code editor + Test Runner Suite side by side"
                  maxLength={200}
                  className="w-full px-2.5 py-1.5 border outline-none rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-border)' }}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={setAsDefault}
                onChange={(e) => setSetAsDefault(e.target.checked)}
              />
              <span>Set as default layout for new projects</span>
            </label>

            {currentPanelCount === 0 && (
              <div className="text-[11px]" style={{ color: 'var(--yuzu-red)' }}>
                Add at least one widget to your workspace before saving it as a preset.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" size="sm" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary" disabled={!canSave}>
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                {saveMode === 'overwrite' ? 'Update Preset' : 'Save Preset'}
              </Button>
            </div>
          </form>

          {/* Saved Custom Presets List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
                <span>Saved Custom Presets ({customLayouts.length})</span>
              </div>
            </div>

            {customLayouts.length === 0 ? (
              <div
                className="p-4 border text-center text-[11px] rounded-[var(--yuzu-card-radius)]"
                style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)', color: 'var(--yuzu-text-muted)' }}
              >
                No custom layout presets saved yet. Arrange your widgets and save your layout above to restore it anytime.
              </div>
            ) : (
              <div className="space-y-1.5">
                {customLayouts.map((preset) => {
                  const isActive = activeLayoutId === preset.id;
                  const isDefault = defaultLayoutId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      className="p-2.5 border flex items-center justify-between gap-2 rounded-[var(--yuzu-card-radius)]"
                      style={{
                        backgroundColor: isActive ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-bg)',
                        borderColor: isActive ? 'var(--yuzu-accent)' : 'var(--yuzu-border)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold truncate">{preset.name}</span>
                          {isActive && (
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded-[var(--yuzu-control-radius)]"
                              style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                            >
                              Active
                            </span>
                          )}
                          {isDefault && (
                            <span
                              className="px-1.5 py-0.5 text-[10px] font-medium border rounded-[var(--yuzu-control-radius)]"
                              style={{ borderColor: 'var(--yuzu-green)', color: 'var(--yuzu-green)' }}
                            >
                              Default
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {preset.slots.length} panels · {preset.description}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onApplyPreset(preset);
                            onClose();
                          }}
                          className="px-2 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                          style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
                          title="Restore this preset to current workspace"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetDefaultPreset(preset.id)}
                          className="px-2 py-1 border text-[11px] flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
                          style={{ borderColor: 'var(--yuzu-border)', backgroundColor: 'var(--yuzu-surface)' }}
                          title="Use as default layout for new projects"
                        >
                          {isDefault && <Check className="w-3 h-3" style={{ color: 'var(--yuzu-green)' }} />}
                          Default
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(preset.id)}
                          className="p-1 cursor-pointer rounded-[var(--yuzu-control-radius)] hover:bg-[var(--yuzu-red-soft)]"
                          style={{ color: 'var(--yuzu-red)' }}
                          aria-label={`Delete preset ${preset.name}`}
                          title="Delete custom preset"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
