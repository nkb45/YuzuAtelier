import React, { useMemo, useState } from 'react';
import { Check, Globe, HelpCircle, Palette, Play, Save, Sparkles } from 'lucide-react';
import { deriveAccentTokens } from '../../data/themes';
import { createThemeStudioDocFromBase } from '../../extensions/templates';
import type {
  ExtensionDevProject,
  ThemeStudioDocument,
} from '../../extensions/types';
import type { ThemeColors, ThemeDefinition, ThemeTone } from '../../types';
import { ExtCodeEditor } from './ExtCodeEditor';

interface ThemeStudioPanelProps {
  project: ExtensionDevProject;
  onChangeProject: (next: ExtensionDevProject) => void;
  onSaveProject: (next: ExtensionDevProject) => Promise<void>;
  onInstallLocal: (next: ExtensionDevProject) => Promise<void>;
  onApplyThemeNow: (theme: ThemeDefinition) => void;
  onOpenPublishing?: () => void;
  onOpenVisualGuide?: () => void;
  onNotice: (kind: 'ok' | 'err', text: string) => void;
}

type HighlightTarget =
  | 'background'
  | 'surface'
  | 'surfaceAlt'
  | 'border'
  | 'text'
  | 'accent'
  | 'headerBg'
  | 'sidebarBg'
  | 'editorBg'
  | 'terminalBg'
  | 'terminalText'
  | 'syntaxKeyword'
  | 'syntaxString'
  | 'syntaxComment'
  | 'syntaxFunction';

const TOKEN_FIELDS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: 'background', label: 'Canvas Background' },
  { key: 'surface', label: 'Surface / Card' },
  { key: 'surfaceAlt', label: 'Surface Alt' },
  { key: 'border', label: 'Border' },
  { key: 'text', label: 'Primary Text' },
  { key: 'textMuted', label: 'Muted Text' },
  { key: 'accent', label: 'Yuzu Accent' },
  { key: 'headerBg', label: 'Top Header Bg' },
  { key: 'sidebarBg', label: 'Sidebar Bg' },
  { key: 'editorBg', label: 'Code Editor Bg' },
  { key: 'terminalBg', label: 'Terminal Bg' },
  { key: 'terminalText', label: 'Terminal Text' },
  { key: 'syntaxKeyword', label: 'Syntax Keyword' },
  { key: 'syntaxString', label: 'Syntax String' },
  { key: 'syntaxComment', label: 'Syntax Comment' },
  { key: 'syntaxFunction', label: 'Syntax Function' },
];

export function ThemeStudioPanel({
  project,
  onChangeProject,
  onSaveProject,
  onInstallLocal,
  onApplyThemeNow,
  onOpenPublishing,
  onOpenVisualGuide,
  onNotice,
}: ThemeStudioPanelProps) {
  const themeDoc: ThemeStudioDocument = useMemo(
    () => project.themeDoc || createThemeStudioDocFromBase('dark'),
    [project.themeDoc]
  );

  const [mode, setMode] = useState<'visual' | 'code'>('visual');
  const [selectedToken, setSelectedToken] = useState<HighlightTarget>('accent');
  const [jsonDraft, setJsonDraft] = useState(() => JSON.stringify(themeDoc, null, 2));

  const updateThemeMeta = (patch: { displayName?: string; description?: string }) => {
    const nextDisplayName =
      patch.displayName !== undefined ? patch.displayName : project.manifest.displayName;
    const nextDescription =
      patch.description !== undefined ? patch.description : project.manifest.description;
    const nextManifest = {
      ...project.manifest,
      displayName: nextDisplayName,
      name: nextDisplayName || project.manifest.name,
      description: nextDescription,
    };
    onChangeProject({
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
    });
  };

  const commitThemeDoc = (nextDoc: ThemeStudioDocument) => {
    const nextManifest = {
      ...project.manifest,
      theme: {
        tone: nextDoc.baseTone,
        colors: nextDoc.colors,
        tokens: nextDoc,
      },
    };
    setJsonDraft(JSON.stringify(nextDoc, null, 2));
    onChangeProject({
      ...project,
      manifest: nextManifest,
      themeDoc: nextDoc,
      files: {
        ...project.files,
        'manifest.json': {
          path: 'manifest.json',
          content: JSON.stringify(nextManifest, null, 2),
          language: 'json',
          updatedAt: Date.now(),
        },
        'theme.json': {
          path: 'theme.json',
          content: JSON.stringify(nextDoc, null, 2),
          language: 'json',
          updatedAt: Date.now(),
        },
      },
      updatedAt: Date.now(),
    });
  };

  const updateColor = (key: keyof ThemeColors, hex: string) => {
    const nextColors = { ...themeDoc.colors, [key]: hex };
    if (key === 'accent') {
      nextColors.accentHover = hex;
      const derived = deriveAccentTokens(hex);
      if (derived) {
        nextColors.accentSoft = derived.accentSoft;
        nextColors.accentText = derived.accentText;
      }
    }
    commitThemeDoc({ ...themeDoc, colors: nextColors });
  };

  const handleApplyLive = () => {
    const def: ThemeDefinition = {
      id: project.manifest.id,
      name: project.manifest.displayName,
      author: project.manifest.author,
      description: project.manifest.description,
      origin: 'custom',
      tone: themeDoc.baseTone,
      version: project.manifest.version,
      updatedAt: new Date().toISOString().slice(0, 10),
      tags: project.manifest.tags,
      colors: themeDoc.colors,
    };
    onApplyThemeNow(def);
    onNotice('ok', `Applied "${def.name}" to workspace!`);
  };

  const c = themeDoc.colors;

  return (
    <div className="h-full w-full flex flex-col overflow-hidden text-xs">
      {/* Toolbar */}
      <div
        className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: 'var(--yuzu-header-bg)', borderColor: 'var(--yuzu-hairline)' }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xs">
          <Palette className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
          <input
            type="text"
            aria-label="Theme Name"
            value={project.manifest.displayName}
            onChange={(e) => updateThemeMeta({ displayName: e.target.value })}
            placeholder="Theme name..."
            className="font-display font-semibold text-sm min-w-0 flex-1 px-2 py-0.5 border outline-none focus:border-[var(--yuzu-accent)] rounded-[var(--yuzu-control-radius)]"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text)',
            }}
          />
          <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--yuzu-text-muted)' }}>
            {themeDoc.baseTone}
          </span>
        </div>

        <div
          className="flex items-center p-0.5 border rounded-[var(--yuzu-control-radius)]"
          style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          {(['visual', 'code'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                if (m === 'code') setJsonDraft(JSON.stringify(themeDoc, null, 2));
                setMode(m);
              }}
              className="px-2.5 py-1 capitalize font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: mode === m ? 'var(--yuzu-accent)' : 'transparent',
                color: mode === m ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text-muted)',
              }}
            >
              {m === 'visual' ? 'Visual & Direct Preview' : 'JSON Tokens'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {onOpenVisualGuide && (
            <button
              type="button"
              onClick={onOpenVisualGuide}
              className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] whitespace-nowrap shrink-0 rounded-[var(--yuzu-control-radius)]"
              style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
              title="Open visual theme guide"
            >
              <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <span>Guide</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void onSaveProject(project)}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            title="Save local draft only (private to your browser)"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={handleApplyLive}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            title="Apply this theme only to your own workspace"
          >
            <Check className="w-3.5 h-3.5" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
            <span>Apply (Local)</span>
          </button>
          <button
            type="button"
            onClick={() => void onInstallLocal(project)}
            className="px-2.5 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ borderColor: 'var(--yuzu-hairline)', backgroundColor: 'var(--yuzu-surface)' }}
            title="Install locally as an extension for yourself only (not public)"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install Locally</span>
          </button>
          {onOpenPublishing && (
            <button
              type="button"
              onClick={onOpenPublishing}
              className="px-3 py-1 font-semibold flex items-center gap-1 cursor-pointer rounded-[var(--yuzu-control-radius)]"
              style={{ backgroundColor: 'var(--yuzu-accent)', color: 'var(--yuzu-accent-text)' }}
              title="Open Publishing screen to share this theme publicly on Marketplace"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Publish</span>
            </button>
          )}
        </div>
      </div>

      {/* Clear Local vs Public hint */}
      <div
        className="px-3 py-1.5 border-b text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: 'var(--yuzu-surface-alt)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text-muted)',
        }}
      >
        <span>
          Save Draft / Apply (Local) / Install Locally only affect your browser. Use <strong style={{ color: 'var(--yuzu-text)' }}>Publish</strong> to share publicly in Marketplace.
        </span>
      </div>

      {/* Main Split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Token Controls */}
        <aside
          className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r overflow-y-auto p-3.5 space-y-4 shrink-0 max-h-72 lg:max-h-none"
          style={{ backgroundColor: 'var(--yuzu-sidebar-bg)', borderColor: 'var(--yuzu-hairline)' }}
        >
          <div className="space-y-2 pb-2 border-b" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
              Theme Name & Description
            </div>
            <label className="block space-y-1">
              <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>Display Name</span>
              <input
                type="text"
                value={project.manifest.displayName}
                onChange={(e) => updateThemeMeta({ displayName: e.target.value })}
                className="w-full px-2 py-1 border outline-none focus:border-[var(--yuzu-accent)] rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>Short Description</span>
              <textarea
                rows={2}
                value={project.manifest.description}
                onChange={(e) => updateThemeMeta({ description: e.target.value })}
                className="w-full px-2 py-1 border outline-none focus:border-[var(--yuzu-accent)] rounded-[var(--yuzu-control-radius)]"
                style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
              Theme Tone & Preset Base
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['light', 'dark', 'colorful'] as ThemeTone[]).map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => commitThemeDoc({ ...themeDoc, baseTone: tone })}
                  className="px-2 py-1.5 border capitalize font-medium cursor-pointer rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: themeDoc.baseTone === tone ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                    borderColor: themeDoc.baseTone === tone ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    color: themeDoc.baseTone === tone ? 'var(--yuzu-accent)' : 'var(--yuzu-text)',
                  }}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
              Color Palette (Click Preview to Focus)
            </div>
            <div className="space-y-1.5">
              {TOKEN_FIELDS.map((tf) => {
                const isSelected = selectedToken === tf.key;
                const val = c[tf.key];
                return (
                  <div
                    key={tf.key}
                    onClick={() => setSelectedToken(tf.key as HighlightTarget)}
                    className="px-2 py-1.5 border flex items-center justify-between gap-2 cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: isSelected ? 'var(--yuzu-accent-soft)' : 'var(--yuzu-surface)',
                      borderColor: isSelected ? 'var(--yuzu-accent)' : 'var(--yuzu-hairline)',
                    }}
                  >
                    <span className="font-medium truncate">{tf.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="color"
                        aria-label={tf.label}
                        value={val.startsWith('#') && (val.length === 7 || val.length === 4) ? val : '#D97706'}
                        onChange={(e) => updateColor(tf.key, e.target.value)}
                        className="w-6 h-5 border-0 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => updateColor(tf.key, e.target.value)}
                        className="w-20 px-1.5 py-0.5 border font-mono text-[10px] rounded-[var(--yuzu-control-radius)]"
                        style={{ backgroundColor: 'var(--yuzu-bg)', borderColor: 'var(--yuzu-hairline)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="font-semibold text-[11px] uppercase tracking-wider" style={{ color: 'var(--yuzu-text-muted)' }}>
              Typography, Radius & Shadows
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Radius (px)</span>
                <input
                  type="number"
                  min={0}
                  max={16}
                  value={themeDoc.borders.radius}
                  onChange={(e) =>
                    commitThemeDoc({
                      ...themeDoc,
                      borders: { ...themeDoc.borders, radius: Number(e.target.value) || 0 },
                    })
                  }
                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
              <label className="space-y-1">
                <span>UI Font px</span>
                <input
                  type="number"
                  min={11}
                  max={16}
                  value={themeDoc.typography.uiFontSize}
                  onChange={(e) =>
                    commitThemeDoc({
                      ...themeDoc,
                      typography: { ...themeDoc.typography, uiFontSize: Number(e.target.value) || 13 },
                    })
                  }
                  className="w-full px-2 py-1 border rounded-[var(--yuzu-control-radius)]"
                  style={{ backgroundColor: 'var(--yuzu-surface)', borderColor: 'var(--yuzu-hairline)' }}
                />
              </label>
            </div>
          </div>
        </aside>

        {/* Right Interactive Live Preview or JSON Code Editor */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--yuzu-bg)' }}>
          {mode === 'code' ? (
            <ExtCodeEditor
              value={jsonDraft}
              language="json"
              onChange={(val) => {
                setJsonDraft(val);
                try {
                  const parsed = JSON.parse(val) as ThemeStudioDocument;
                  if (parsed && parsed.colors) {
                    commitThemeDoc({
                      ...themeDoc,
                      ...parsed,
                      customTokens: { ...(themeDoc.customTokens || {}), ...(parsed.customTokens || {}) },
                    });
                  }
                } catch {
                  // Ignore while typing invalid JSON
                }
              }}
            />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col overflow-y-auto p-4 sm:p-5 gap-3">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div>
                  <div className="font-display font-semibold text-sm">Interactive Live Preview</div>
                  <div className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                    Click any IDE element below to directly select and customize its token ({selectedToken}).
                  </div>
                </div>
              </div>

              {/* Simulated Full IDE Canvas (square outer frame, full vertical height) */}
              <div
                onClick={() => setSelectedToken('background')}
                className="flex-1 flex flex-col min-h-[540px] border overflow-hidden cursor-pointer rounded-none"
                style={{
                  backgroundColor: c.background,
                  borderColor: c.border,
                  color: c.text,
                  borderRadius: 0,
                }}
              >
                {/* Header */}
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedToken('headerBg');
                  }}
                  className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                  style={{
                    backgroundColor: c.headerBg,
                    borderColor: selectedToken === 'headerBg' ? c.accent : c.border,
                  }}
                >
                  <span className="font-display font-bold text-xs">YuzuCode · main.cpp</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('accent');
                      }}
                      className="px-2.5 py-0.5 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: c.accent,
                        color: c.accentText,
                        borderRadius: `${themeDoc.borders.radius}px`,
                      }}
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      Run
                    </button>
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('surface');
                      }}
                      className="px-2 py-0.5 border text-[11px]"
                      style={{
                        backgroundColor: c.surface,
                        borderColor: c.border,
                        borderRadius: `${themeDoc.borders.radius}px`,
                      }}
                    >
                      Save
                    </span>
                  </div>
                </div>

                {/* IDE Body */}
                <div className="flex-1 grid grid-cols-12 min-h-[480px]">
                  {/* Sidebar */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedToken('sidebarBg');
                    }}
                    className="col-span-3 border-r p-2.5 space-y-2"
                    style={{
                      backgroundColor: c.sidebarBg,
                      borderColor: selectedToken === 'sidebarBg' ? c.accent : c.border,
                    }}
                  >
                    <div className="text-[10px] font-semibold uppercase" style={{ color: c.textMuted }}>
                      Explorer
                    </div>
                    <div
                      className="px-2 py-1 font-mono text-[11px]"
                      style={{ backgroundColor: c.accentSoft, color: c.text }}
                    >
                      main.cpp
                    </div>
                    <div className="px-2 py-1 font-mono text-[11px]" style={{ color: c.textMuted }}>
                      stress.cpp
                    </div>
                    <input
                      type="text"
                      readOnly
                      value="Search files..."
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('surfaceAlt');
                      }}
                      className="w-full px-2 py-1 border text-[11px] outline-none"
                      style={{
                        backgroundColor: c.surfaceAlt,
                        borderColor: c.border,
                        color: c.textMuted,
                        borderRadius: `${themeDoc.borders.radius}px`,
                      }}
                    />
                  </div>

                  {/* Editor + Terminal */}
                  <div className="col-span-6 border-r flex flex-col" style={{ borderColor: c.border }}>
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('editorBg');
                      }}
                      className="flex-1 p-3 font-mono text-xs leading-relaxed"
                      style={{ backgroundColor: c.editorBg }}
                    >
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedToken('syntaxComment');
                        }}
                        style={{ color: c.syntaxComment }}
                      >
                        // Click any token to customize
                      </div>
                      <div>
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedToken('syntaxKeyword');
                          }}
                          style={{ color: c.syntaxKeyword }}
                        >
                          int
                        </span>{' '}
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedToken('syntaxFunction');
                          }}
                          style={{ color: c.syntaxFunction }}
                        >
                          solve
                        </span>
                        () &#123;
                      </div>
                      <div className="pl-4">
                        std::string msg ={' '}
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedToken('syntaxString');
                          }}
                          style={{ color: c.syntaxString }}
                        >
                          &quot;YuzuCode&quot;
                        </span>
                        ;
                      </div>
                      <div className="pl-4">
                        <span style={{ color: c.syntaxKeyword }}>return</span> 0;
                      </div>
                      <div>&#125;</div>
                    </div>

                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('terminalBg');
                      }}
                      className="p-2.5 border-t font-mono text-[11px]"
                      style={{
                        backgroundColor: c.terminalBg,
                        color: c.terminalText,
                        borderColor: c.border,
                      }}
                    >
                      $ g++ -std=c++20 main.cpp &amp;&amp; ./a.out &rarr; AC (2ms)
                    </div>
                  </div>

                  {/* Widget + Menu Preview */}
                  <div className="col-span-3 p-2.5 space-y-2.5" style={{ backgroundColor: c.background }}>
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('surface');
                      }}
                      className="border p-2 space-y-1.5"
                      style={{
                        backgroundColor: c.surface,
                        borderColor: c.border,
                        borderRadius: `${themeDoc.borders.radius}px`,
                      }}
                    >
                      <div className="font-semibold text-[11px]">Widget Panel</div>
                      <div className="text-[10px]" style={{ color: c.textMuted }}>
                        2 / 2 Samples Accepted
                      </div>
                      <div className="h-1.5 w-full" style={{ backgroundColor: c.surfaceAlt }}>
                        <div className="h-full w-4/5" style={{ backgroundColor: c.green }} />
                      </div>
                    </div>

                    {/* Menu / Modal Mini Preview */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedToken('surface');
                      }}
                      className="border p-2 space-y-1 text-[10px]"
                      style={{
                        backgroundColor: c.surface,
                        borderColor: c.border,
                        borderRadius: `${themeDoc.borders.radius}px`,
                      }}
                    >
                      <div className="font-semibold" style={{ color: c.accent }}>
                        Command Menu
                      </div>
                      <div className="px-1.5 py-0.5" style={{ backgroundColor: c.surfaceAlt }}>
                        Format File
                      </div>
                      <div className="px-1.5 py-0.5" style={{ color: c.textMuted }}>
                        Open Developer Hub
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
