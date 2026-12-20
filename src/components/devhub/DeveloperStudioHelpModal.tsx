import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  ListChecks,
  Maximize2,
  Palette,
  Play,
  Workflow,
  X,
} from 'lucide-react';
import { AnimatedModal } from '../ui/AnimatedOverlay';

import overviewHubImg from '../../assets/images/guide/guide_overview_hub.png';
import validatorImg from '../../assets/images/guide/guide_validator.png';
import publishingImg from '../../assets/images/guide/guide_publishing.png';

import widgetDesignImg from '../../assets/images/guide/guide_widget_design.png';
import widgetBehaviorImg from '../../assets/images/guide/guide_widget_behavior.png';
import widgetDataImg from '../../assets/images/guide/guide_widget_data.png';
import widgetPreviewImg from '../../assets/images/guide/guide_widget_preview.png';
import widgetCodeImg from '../../assets/images/guide/guide_widget_code.png';

import pluginCanvasImg from '../../assets/images/guide/guide_plugin_canvas.png';
import pluginHybridImg from '../../assets/images/guide/guide_plugin_hybrid.png';
import pluginDebugImg from '../../assets/images/guide/guide_plugin_debug.png';

import themeVisualImg from '../../assets/images/guide/guide_theme_visual.png';
import themeJsonImg from '../../assets/images/guide/guide_theme_json.png';

export type DeveloperGuideTabId = 'overview' | 'widget' | 'plugin' | 'theme';

interface GuideStep {
  number: string;
  heading: string;
  summary: string;
  details: string[];
  imageSrc: string;
  imageAlt: string;
  imageCaption: string;
}

interface GuideFeature {
  name: string;
  category: string;
  description: string;
}

interface GuideChapter {
  id: DeveloperGuideTabId;
  tabLabel: string;
  title: string;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
  ctaLabel: string;
  steps: GuideStep[];
  features: GuideFeature[];
  tips: string[];
}

const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'overview',
    tabLabel: 'Overview',
    title: 'Developer Hub Workflow & Tools',
    subtitle:
      'Actual screenshots of the full YuzuCode extension lifecycle — from picking a starter blueprint to validating, versioning, and publishing to the Marketplace.',
    Icon: Compass,
    ctaLabel: 'Create New Widget',
    steps: [
      {
        number: '01',
        heading: 'Start from Overview & Quick Start Blueprints',
        summary:
          'Open Developer Hub to monitor all local projects, runtime health, and launch new Widgets, Plugins, or Themes from ready-to-edit blueprints.',
        details: [
          'Use the top-right + New Widget, + New Plugin, or + New Theme buttons for blank starters.',
          'Click Create from Template on any Quick Start Blueprint (for example, Interactive Counter, Pre-Submit Audit, or Atelier Editorial Theme) to populate a working project immediately.',
          'Jump back into any saved draft from Recent Developer Projects using Open Studio.',
        ],
        imageSrc: overviewHubImg,
        imageAlt: 'Screenshot of YuzuCode Developer Hub Overview showing project counters, Quick Start Blueprints, and recent projects',
        imageCaption: 'Developer Hub Overview — live counters, Quick Start Blueprints, and Recent Developer Projects.',
      },
      {
        number: '02',
        heading: 'Audit Schema, Permissions & Runtime Logs in Validator',
        summary:
          'Before installing or publishing, open Validator to verify manifest structure, least-privilege permissions, bundle size, and sandbox security.',
        details: [
          'Inspect the PASSED / WARNING / ERROR status card for the currently active project.',
          'Review every live sandbox API call and latency in Runtime Logs & Performance Monitor (for example, editor.getCode() or storage.get()).',
          'Use Clear Runtime Logs when benchmarking a fresh run.',
        ],
        imageSrc: validatorImg,
        imageAlt: 'Screenshot of YuzuCode Validator showing a PASSED target check and Runtime Logs & Performance Monitor',
        imageCaption: 'Validator & Runtime Logs — real-time permission, schema, and sandbox telemetry checks.',
      },
      {
        number: '03',
        heading: 'Version, Export ZIP, or Publish to Marketplace',
        summary:
          'Manage releases from Publishing with semantic version bumping, changelogs, ZIP exports, and direct community Marketplace submission.',
        details: [
          'Click + Patch, + Minor, or + Major to bump the semantic version automatically.',
          'Document new features, permission changes, or bug fixes in the Release Changelog box.',
          'Click Export ZIP Package to share or back up offline, or Publish to Marketplace when signed in.',
        ],
        imageSrc: publishingImg,
        imageAlt: 'Screenshot of YuzuCode Publishing & Release Management with version bump buttons, changelog input, Publish and Export ZIP actions',
        imageCaption: 'Publishing & Release Management — semantic versioning, changelog editor, ZIP export, and Marketplace publishing.',
      },
    ],
    features: [
      {
        name: 'Left Navigation Sidebar',
        category: 'Navigation',
        description:
          'Switch cleanly between Overview, My Extensions, all three Studios, SDK & API reference, Documentation, Validator, Package Manager, Publishing, and Settings.',
      },
      {
        name: 'KPI & Error Summary Cards',
        category: 'Monitoring',
        description:
          'Tracks total local projects, draft counts, breakdown by extension kind (Widgets / Plugins / Themes), published items, and recent runtime errors.',
      },
      {
        name: 'Quick Start Blueprints',
        category: 'Templates',
        description:
          'Five ready-to-clone starter templates covering visual/hybrid widgets, blank widget canvas, code-mode telemetry widget, plugin audit workflow, and editorial theme.',
      },
      {
        name: 'Marketplace Forking & Remixing',
        category: 'Collaboration',
        description:
          'Open any official or community item in the Marketplace and click Fork to Studio to clone it into your local Developer Hub for customization.',
      },
      {
        name: 'Local-First Storage',
        category: 'Persistence',
        description:
          'Drafts, files, visual trees, and workflows are saved in local IndexedDB (yuzucode_extensions_db) so you can build and test offline without signing in.',
      },
      {
        name: 'Top Bar Quick Actions',
        category: 'Controls',
        description:
          'Return to the IDE anytime with Back to IDE, inspect the active project breadcrumb, open this How-to Guide, jump to Marketplace, or sign in.',
      },
    ],
    tips: [
      'Always test a new extension with Install to IDE inside your workspace before bumping the version and publishing.',
      'Use the How-to Guide button in the top bar or the Guide button inside any studio toolbar to jump straight to that studio chapter.',
    ],
  },
  {
    id: 'widget',
    tabLabel: 'Widgets',
    title: 'Widget Studio 3.0 — Step-by-Step & Features',
    subtitle:
      'Build interactive IDE panels using the 42-component visual designer, node-based behavior editor, reactive state manager, live CSP sandbox, and code editor.',
    Icon: Boxes,
    ctaLabel: 'Open Widget Studio',
    steps: [
      {
        number: '01',
        heading: 'Design UI Layout in the Design Tab',
        summary:
          'Assemble your widget layout from 42 categorized components on the left, organize layers below, arrange directly on the center canvas, and customize properties on the right.',
        details: [
          'Filter the Components palette by All, Basic, Input, Layout, Data, Interactive, Advanced, or Media — star favorites for quick reuse.',
          'Click or drag elements on the center canvas; use the toolbar to switch Root layout (Vertical Stack, Horizontal Stack, 2-Col Grid, Flex Wrap), zoom, toggle grid/4px snap, align, or group.',
          'Double-click text directly on the canvas to edit inline, and use the right Inspector to adjust labels, width/height, padding, margins, data bindings, and linked behavior triggers.',
        ],
        imageSrc: widgetDesignImg,
        imageAlt: 'Screenshot of YuzuCode Widget Studio 3.0 Design tab showing component palette, Layers, canvas with Contest Practice Tracker, and Inspector',
        imageCaption: 'Design tab — 42-component palette, layer tree, visual canvas with alignment/zoom controls, and right-side Inspector.',
      },
      {
        number: '02',
        heading: 'Wire Interactivity in the Behavior Tab',
        summary:
          'Connect events like On Click or On Timer to actions like Notify Progress, Update Value, or Show/Hide Component using visual behavior nodes.',
        details: [
          'Pick from 57 behavior nodes grouped under Events, Actions, Logic, and Data on the left.',
          'Wire output ports (like Next) to action input ports (like Exec) and add canvas notes to document flows.',
          'Use the top Run, Step, and Debugger buttons — plus Pause at Breakpoint in the Node Inspector — to trace execution step by step.',
        ],
        imageSrc: widgetBehaviorImg,
        imageAlt: 'Screenshot of Widget Studio Behavior tab showing connected On Mark AC Click and Notify Progress nodes with breakpoint inspector',
        imageCaption: 'Behavior tab — 57 visual event/action nodes, Auto-Layout, sticky notes, step debugger, and breakpoint controls.',
      },
      {
        number: '03',
        heading: 'Configure Variables, State & Data Sources in Data Tab',
        summary:
          'Define reusable typed variables, persistent widget state keys, and hydrated data sources that bind directly to UI components.',
        details: [
          'Switch between Variables, Widget State, Data Sources & Transforms, and Bound UI Props sub-tabs.',
          'Set variable Name, Data Type (integer, string, boolean, etc.), Scope (local, widget, global), Initial Value, and Description.',
          'Mark constants read-only to prevent runtime Set Variable writes.',
        ],
        imageSrc: widgetDataImg,
        imageAlt: 'Screenshot of Widget Studio Data tab showing Variables list and Variable Settings form for dailyGoal',
        imageCaption: 'Data tab — typed Variables, persistent Widget State, Data Sources & Transforms, and live UI prop bindings.',
      },
      {
        number: '04',
        heading: 'Test Live in the Preview Tab (CSP Sandbox)',
        summary:
          'Run your widget inside the exact sandboxed iframe environment used by YuzuCode while inspecting live reactive state and console output.',
        details: [
          'Toggle viewport presets between Desktop Fill, Tablet 600px, and Mobile 360px to verify responsiveness.',
          'Inspect granted sandbox permissions in the toolbar and click Reload Runtime to test fresh mounts.',
          'Watch Reactive State, Scoped Variables, Data Sources, and Console logs update live on the right as you interact with buttons and inputs.',
        ],
        imageSrc: widgetPreviewImg,
        imageAlt: 'Screenshot of Widget Studio Preview tab showing Contest Practice Tracker running live next to the Live State Monitor',
        imageCaption: 'Preview tab — live CSP-sandboxed runtime with responsive viewport presets, Live State Monitor, and console viewer.',
      },
      {
        number: '05',
        heading: 'Inspect & Extend Files in the Code Tab',
        summary:
          'Edit manifest.json, widget.js, visual-widget.json, styles.css, and README.md directly, or add custom helper files while preserving visual editing.',
        details: [
          'Choose a Sync Mode: Visual (generated from canvas), Hybrid (visual + custom code preserved), or Code (full manual control).',
          'Write custom logic inside // @yuzu-code-only:start and :end markers so visual changes never overwrite your handlers.',
          'Check the top-right status bar for instant syntax and sandbox policy feedback (for example, No syntax or sandbox policy issues).',
        ],
        imageSrc: widgetCodeImg,
        imageAlt: 'Screenshot of Widget Studio Code tab showing Sync Mode switcher, Project Files list, and widget.js source editor',
        imageCaption: 'Code tab — Visual/Hybrid/Code sync modes, multi-file project explorer, helper file creation, and live policy check.',
      },
    ],
    features: [
      {
        name: 'Top Studio Toolbar',
        category: 'Project',
        description:
          'Switch active widget projects, rename inline, create New projects, Undo/Redo (Ctrl+Z / Ctrl+Shift+Z), run Checks, Save, Install to IDE, Publish, or Delete.',
      },
      {
        name: 'Component Palette & Favorites',
        category: 'Design',
        description:
          '42 built-in blocks across Basic, Input, Layout, Data, Interactive, Advanced (Code Display, Markdown, Terminal, File Explorer), and Media.',
      },
      {
        name: 'Layers Tree & Visibility Locks',
        category: 'Design',
        description:
          'Select nested elements quickly, toggle visibility (Hide), lock position/resize in the Inspector, and reorder or duplicate items cleanly.',
      },
      {
        name: 'Responsive & Debugger Tabs',
        category: 'Testing',
        description:
          'Dedicated tabs alongside Design/Behavior/Data/Preview/Code let you tune breakpoint layouts and inspect runtime execution traces and errors.',
      },
      {
        name: 'Inspector & Manifest & Perms',
        category: 'Configuration',
        description:
          'Right sidebar flips between element styling/bindings (Inspector) and package metadata & least-privilege permissions (Manifest & Perms).',
      },
      {
        name: 'Keyboard Shortcuts (?)',
        category: 'Productivity',
        description:
          'Click ? in the toolbar or press ? to view shortcuts, including Ctrl/Cmd+S to save and Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z for undo/redo.',
      },
    ],
    tips: [
      'Register custom JS button handlers with yuzu.registerHandler("handlerName", fn) and reference them from a button’s customHandlerName property.',
      'Use Hybrid sync mode when combining drag-and-drop layouts with custom calculations or C++ editor analysis.',
    ],
  },
  {
    id: 'plugin',
    tabLabel: 'Plugins',
    title: 'Plugin Studio — Step-by-Step & Features',
    subtitle:
      'Automate C++ workflows, pre-submit audits, and custom IDE commands using a visual node graph, synced JavaScript code, and permission-scoped debugging.',
    Icon: Workflow,
    ctaLabel: 'Open Plugin Studio',
    steps: [
      {
        number: '01',
        heading: 'Build the Workflow Graph in Node Canvas Mode',
        summary:
          'Place Trigger, IDE API, Logic, Data, Network, and Output nodes from the left palette and connect ports from left to right.',
        details: [
          'Start with a Trigger node such as Manual Trigger (Command Palette / Run button), Editor Changed, File Opened, or Code Executed.',
          'Add IDE API nodes (like Get Editor Content or Execute Code) and Logic branches (If / Else, Condition, Switch, Loop, Delay).',
          'Route True / False or Out ports to Output nodes like Notification, Result Display, or Widget Update.',
        ],
        imageSrc: pluginCanvasImg,
        imageAlt: 'Screenshot of Plugin Studio Node Canvas mode showing Trigger, Get Editor Content, and If/Else nodes connected alongside the Permissions panel',
        imageCaption: 'Node Canvas mode — full-width workflow graph with categorized node palette and Permissions / Inspector sidebar.',
      },
      {
        number: '02',
        heading: 'Review & Edit Generated Source in Hybrid Mode',
        summary:
          'Switch to Hybrid to inspect the node canvas and generated plugin.js / manifest.json / README.md side by side in real time.',
        details: [
          'Toggle Node Canvas, Hybrid, or Code in the center top switcher depending on whether you prefer graphs, split view, or pure code.',
          'Click manifest.json, plugin.js, or README.md to review the exact serialized workflow, commands, and metadata.',
          'Use the Node Inspector tab on the right to rename selected nodes and configure node-specific fields.',
        ],
        imageSrc: pluginHybridImg,
        imageAlt: 'Screenshot of Plugin Studio Hybrid mode showing the node canvas beside the plugin.js code editor',
        imageCaption: 'Hybrid mode — visual workflow graph synchronized side by side with manifest.json, plugin.js, and README.md.',
      },
      {
        number: '03',
        heading: 'Sync Permissions, Run & Trace Every Step',
        summary:
          'Enable only the permissions your nodes require, run the plugin directly against your live IDE workspace, and inspect execution timings.',
        details: [
          'Open the Permissions tab on the right and click Auto-Sync Detected Permissions to align manifest permissions with your nodes.',
          'Click Run & Debug in the toolbar to execute the workflow live and see the toast confirmation.',
          'Inspect Workflow Execution History & Step Trace at the bottom (step count, duration in ms, OK status, and each node evaluation).',
        ],
        imageSrc: pluginDebugImg,
        imageAlt: 'Screenshot of Plugin Studio after clicking Run & Debug showing Permissions checkboxes, OK execution trace, and success toast',
        imageCaption: 'Permissions & Live Trace — Auto-Sync Detected Permissions, Run & Debug execution, and per-step timing logs.',
      },
    ],
    features: [
      {
        name: '6 Workflow Node Categories',
        category: 'Palette',
        description:
          'Trigger (6 events), IDE API (editor/file/execution/notification), Logic (If/Else, Condition, Switch, Loop, Delay), Data (types & Transform), Network (HTTP), and Output.',
      },
      {
        name: '3 Synchronized View Modes',
        category: 'Editor',
        description:
          'Flip freely between Node Canvas (visual focus), Hybrid (graph + live code side by side), and Code (direct source editing for manifest.json, plugin.js, README.md).',
      },
      {
        name: 'Auto-Sync Detected Permissions',
        category: 'Security',
        description:
          'Scans your workflow nodes and toggles required permissions (theme.read, storage.*, notification.show, command.register, editor.*, file.*, execution.run, network.request).',
      },
      {
        name: 'Workflow Execution Trace',
        category: 'Debugging',
        description:
          'Records timestamp, step count, total runtime (ms), Validator badge, and exact branch evaluation results (for example, code contains → false).',
      },
      {
        name: 'Node Actions & Connections',
        category: 'Canvas',
        description:
          'Duplicate or delete any node directly from its header icons, drag nodes to organize layouts, and click Out → / True → / False → ports to rewire edges.',
      },
      {
        name: 'Install & Activate',
        category: 'Deployment',
        description:
          'Click Install & Activate to register the plugin immediately in YuzuCode so its Manual Trigger commands appear in the Command Palette.',
      },
    ],
    tips: [
      'If Validator shows a WARNING badge, open Permissions and remove any checked permission your nodes no longer use (for example, file.read or execution.run if unused).',
      'Fork official plugins like Pre-Submit Debug Guard or Fast I/O Auditor from the Marketplace to learn real multi-node patterns quickly.',
    ],
  },
  {
    id: 'theme',
    tabLabel: 'Themes',
    title: 'Theme Studio — Step-by-Step & Features',
    subtitle:
      'Design cohesive light, dark, or colorful IDE themes by editing color tokens directly against an interactive C++ editor and terminal preview.',
    Icon: Palette,
    ctaLabel: 'Open Theme Studio',
    steps: [
      {
        number: '01',
        heading: 'Pick a Base Tone & Edit Colors Visually',
        summary:
          'Choose Light, Dark, or Colorful as your foundation, then adjust UI and syntax tokens while checking readability instantly on the live preview.',
        details: [
          'Click any swatch row on the left (Canvas Background, Surface, Border, Primary Text, Yuzu Accent, Editor Bg, Terminal Bg, Syntax colors) or pick via hex input.',
          'Click any region directly inside the Interactive Live Preview (Explorer, C++ code, Terminal, Widget Panel, Command Menu) to focus and edit its matching token.',
          'Fine-tune Radius (px) and UI Font px under Typography, Radius & Shadows at the bottom of the left sidebar.',
        ],
        imageSrc: themeVisualImg,
        imageAlt: 'Screenshot of Theme Studio Visual & Direct Preview mode showing color palette tokens and dark C++ editor & terminal preview',
        imageCaption: 'Visual & Direct Preview — 16 color token editors, typography controls, and click-to-focus C++ IDE preview.',
      },
      {
        number: '02',
        heading: 'Fine-Tune Exact Tokens in JSON Tokens Mode',
        summary:
          'Switch to JSON Tokens to inspect or batch-edit the complete theme schema including typography families, spacing, borders, and syntax highlights.',
        details: [
          'Toggle between Visual & Direct Preview and JSON Tokens in the top center bar at any time without losing edits.',
          'Directly adjust font families, line heights, panel gaps, content padding, control heights, and border widths.',
          'Click Apply Live to test your palette across the real YuzuCode app shell, then Save and Install Theme.',
        ],
        imageSrc: themeJsonImg,
        imageAlt: 'Screenshot of Theme Studio JSON Tokens editor displaying complete colors, typography, spacing, and borders JSON',
        imageCaption: 'JSON Tokens mode — full design-token schema editor synchronized with the visual color palette.',
      },
    ],
    features: [
      {
        name: 'Tone Preset Base',
        category: 'Setup',
        description:
          'Switch the base classification between Light, Dark, and Colorful so themes sort and filter properly in the Theme Store and Marketplace.',
      },
      {
        name: 'Interactive Click-to-Target Preview',
        category: 'Visual Editing',
        description:
          'Realistic mini IDE preview featuring header bar (Run/Save), file Explorer, C++ source highlighting, g++ terminal output, Widget Panel, and Command Menu.',
      },
      {
        name: '16 Core Color Tokens',
        category: 'Palette',
        description:
          'Covers Canvas Background, Surface / Card, Surface Alt, Border, Primary & Muted Text, Yuzu Accent, Header/Sidebar/Editor/Terminal backgrounds, and Syntax tokens.',
      },
      {
        name: 'Typography, Radius & Shadows',
        category: 'Layout',
        description:
          'Adjust border Radius (px) and UI Font px visually, or edit full font families, code size, line height, and spacing values in JSON Tokens.',
      },
      {
        name: 'Apply Live',
        category: 'Testing',
        description:
          'Temporarily applies your current theme tokens across the entire running YuzuCode workspace so you can verify contrast on real screens.',
      },
      {
        name: 'Save & Install Theme',
        category: 'Deployment',
        description:
          'Saves changes to your local Developer Hub project and installs the theme directly into YuzuCode’s active theme selector.',
      },
    ],
    tips: [
      'Aim for WCAG AA contrast (at least 4.5:1) between Primary Text and Canvas/Editor backgrounds for comfortable long coding sessions.',
      'Export finished themes as JSON or submit them through Publishing to share them in the community Marketplace.',
    ],
  },
];

interface LightboxItem {
  src: string;
  alt: string;
  caption: string;
  stepLabel: string;
}

interface DeveloperStudioHelpModalProps {
  open: boolean;
  initialTab?: DeveloperGuideTabId;
  onClose: () => void;
  onStartFromGuide?: (tab: DeveloperGuideTabId) => void;
}

export function DeveloperStudioHelpModal({
  open,
  initialTab = 'overview',
  onClose,
  onStartFromGuide,
}: DeveloperStudioHelpModalProps) {
  const [activeTab, setActiveTab] = useState<DeveloperGuideTabId>(initialTab);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [imgError, setImgError] = useState<Record<string, boolean>>({});
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const stepsSectionRef = useRef<HTMLElement | null>(null);
  const featuresSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setLightboxIndex(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setLightboxIndex(null);
  }, [activeTab]);

  const chapter = useMemo(
    () => GUIDE_CHAPTERS.find((c) => c.id === activeTab) || GUIDE_CHAPTERS[0],
    [activeTab]
  );

  const lightboxItems = useMemo<LightboxItem[]>(
    () =>
      chapter.steps.map((s) => ({
        src: s.imageSrc,
        alt: s.imageAlt,
        caption: s.imageCaption,
        stepLabel: `Step ${s.number} — ${s.heading}`,
      })),
    [chapter]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxIndex !== null) setLightboxIndex(null);
        else onClose();
      } else if (lightboxIndex !== null && e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % lightboxItems.length
        );
      } else if (lightboxIndex !== null && e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + lightboxItems.length) % lightboxItems.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, lightboxIndex, lightboxItems.length, onClose]);

  const activeLightbox =
    lightboxIndex !== null ? lightboxItems[lightboxIndex] || null : null;

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
    <AnimatedModal
      open={open}
      onClose={onClose}
      closeOnEscape={false}
      ariaLabel="Developer Studio How-to Guide"
      backdropClassName="backdrop-blur-xs"
      backdropStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.65)' }}
      containerClassName="flex items-center justify-center p-2.5 sm:p-5"
      panelClassName="w-full max-w-6xl max-h-[94vh] flex flex-col border overflow-hidden"
      panelStyle={{
        backgroundColor: 'var(--yuzu-surface)',
        borderColor: 'var(--yuzu-hairline)',
        borderRadius: 'var(--yuzu-card-radius)',
        boxShadow: 'var(--yuzu-shadow)',
      }}
    >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-4 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-header-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-base truncate" style={{ color: 'var(--yuzu-text)' }}>
                Developer Studio How-to Guide
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--yuzu-text-muted)' }}>
                Step-by-step walkthroughs with real screenshots and feature references for every studio.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-1.5 border cursor-pointer hover:bg-[var(--yuzu-hover-tint)] shrink-0"
            style={{
              backgroundColor: 'var(--yuzu-surface)',
              borderColor: 'var(--yuzu-hairline)',
              color: 'var(--yuzu-text-muted)',
              borderRadius: 'var(--yuzu-control-radius)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Chapter Tabs + Section Jump Links */}
        <div
          className="px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-sidebar-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Guide chapters">
            {GUIDE_CHAPTERS.map((ch) => {
              const active = ch.id === activeTab;
              const ChIcon = ch.Icon;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(ch.id)}
                  className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--yuzu-accent)' : 'transparent',
                    borderColor: active ? 'var(--yuzu-accent)' : 'transparent',
                    color: active ? 'var(--yuzu-accent-text)' : 'var(--yuzu-text-muted)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <ChIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{ch.tabLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => scrollToSection(stepsSectionRef)}
              className="px-2 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <ListChecks className="w-3 h-3" aria-hidden="true" />
              <span>Steps ({chapter.steps.length})</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(featuresSectionRef)}
              className="px-2 py-1 border font-medium flex items-center gap-1 cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text-muted)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              <Layers className="w-3 h-3" aria-hidden="true" />
              <span>Features ({chapter.features.length})</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div ref={scrollBodyRef} className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-8">
          {/* Chapter Intro */}
          <div className="space-y-1.5 border-b pb-4" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <h3 className="font-display font-bold text-lg sm:text-xl" style={{ color: 'var(--yuzu-text)' }}>
              {chapter.title}
            </h3>
            <p className="text-xs sm:text-[13px] leading-relaxed max-w-3xl" style={{ color: 'var(--yuzu-text-muted)' }}>
              {chapter.subtitle}
            </p>
          </div>

          {/* Step-by-Step Walkthrough with Real Screenshots */}
          <section ref={stepsSectionRef} className="space-y-6 scroll-mt-4">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <h4 className="font-display font-bold text-sm uppercase tracking-wider" style={{ color: 'var(--yuzu-text)' }}>
                Step-by-Step Walkthrough
              </h4>
            </div>

            <div className="space-y-6">
              {chapter.steps.map((step, idx) => {
                const imgKey = `${chapter.id}-${step.number}`;
                const failed = Boolean(imgError[imgKey]);
                return (
                  <article
                    key={step.number}
                    className="border overflow-hidden"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: 'var(--yuzu-hairline)',
                      borderRadius: 'var(--yuzu-control-radius)',
                    }}
                  >
                    {/* Step Heading Bar */}
                    <div
                      className="px-4 py-3 border-b flex items-start gap-3"
                      style={{
                        backgroundColor: 'var(--yuzu-surface-alt)',
                        borderColor: 'var(--yuzu-hairline)',
                      }}
                    >
                      <span
                        className="font-mono text-xs font-bold tabular-nums px-2 py-0.5 border shrink-0 mt-0.5"
                        style={{
                          backgroundColor: 'var(--yuzu-accent)',
                          borderColor: 'var(--yuzu-accent)',
                          color: 'var(--yuzu-accent-text)',
                          borderRadius: 'var(--yuzu-control-radius)',
                        }}
                      >
                        STEP {step.number}
                      </span>
                      <div className="min-w-0">
                        <h5 className="font-display font-bold text-sm sm:text-[15px]" style={{ color: 'var(--yuzu-text)' }}>
                          {step.heading}
                        </h5>
                        <p className="text-xs leading-relaxed mt-0.5" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {step.summary}
                        </p>
                      </div>
                    </div>

                    {/* Screenshot + Bullet Instructions */}
                    <div className="p-4 space-y-4">
                      <figure className="space-y-1.5">
                        <div
                          className="relative border overflow-hidden"
                          style={{
                            backgroundColor: 'var(--yuzu-surface)',
                            borderColor: 'var(--yuzu-hairline)',
                            borderRadius: 'var(--yuzu-control-radius)',
                          }}
                        >
                          {failed ? (
                            <div
                              className="aspect-[16/10] w-full flex flex-col items-center justify-center gap-2 p-6 text-center"
                              style={{ color: 'var(--yuzu-text-muted)' }}
                            >
                              <chapter.Icon className="w-8 h-8 opacity-50" />
                              <div className="text-xs font-semibold">{step.heading}</div>
                              <div className="text-[11px] max-w-md">{step.imageCaption}</div>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setLightboxIndex(idx)}
                                className="block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2"
                                style={{ backgroundColor: 'transparent' }}
                                aria-label={`Enlarge screenshot for Step ${step.number}: ${step.heading}`}
                              >
                                <img
                                  src={step.imageSrc}
                                  alt={step.imageAlt}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setImgError((prev) => ({
                                      ...prev,
                                      [imgKey]: true,
                                    }))
                                  }
                                  className="w-full h-auto block"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => setLightboxIndex(idx)}
                                className="absolute bottom-2.5 right-2.5 px-2.5 py-1 border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                                style={{
                                  backgroundColor: 'rgba(20, 20, 19, 0.84)',
                                  borderColor: 'rgba(255, 255, 255, 0.24)',
                                  color: '#F9FAFB',
                                  borderRadius: 'var(--yuzu-control-radius)',
                                }}
                              >
                                <Maximize2 className="w-3 h-3" aria-hidden="true" />
                                <span>Zoom</span>
                              </button>
                            </>
                          )}
                        </div>
                        <figcaption className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
                          {step.imageCaption}
                        </figcaption>
                      </figure>

                      <ul className="space-y-1.5 text-xs list-disc pl-5" style={{ color: 'var(--yuzu-text)' }}>
                        {step.details.map((detail, detailIdx) => (
                          <li key={detailIdx} className="leading-relaxed">
                            {detail}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Feature-by-Feature Reference */}
          <section ref={featuresSectionRef} className="space-y-3.5 scroll-mt-4 border-t pt-6" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4" style={{ color: 'var(--yuzu-accent)' }} aria-hidden="true" />
              <h4 className="font-display font-bold text-sm uppercase tracking-wider" style={{ color: 'var(--yuzu-text)' }}>
                {chapter.tabLabel} Features Breakdown
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {chapter.features.map((feat) => (
                <div
                  key={feat.name}
                  className="border p-3.5 space-y-1.5"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                    borderRadius: 'var(--yuzu-control-radius)',
                  }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h5 className="font-display font-semibold text-xs sm:text-[13px]" style={{ color: 'var(--yuzu-text)' }}>
                      {feat.name}
                    </h5>
                    <span
                      className="text-[10px] font-mono uppercase tracking-wide shrink-0"
                      style={{ color: 'var(--yuzu-accent)' }}
                    >
                      {feat.category}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
                    {feat.description}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Tips */}
          <section className="border-t pt-4 space-y-2" style={{ borderColor: 'var(--yuzu-hairline)' }}>
            <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--yuzu-text)' }}>
              Tips
            </h4>
            <ul className="space-y-1.5 text-xs list-disc pl-5" style={{ color: 'var(--yuzu-text-muted)' }}>
              {chapter.tips.map((tip, idx) => (
                <li key={idx} className="leading-relaxed">
                  {tip}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: 'var(--yuzu-header-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <span className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
            Click any screenshot to zoom · Arrow keys switch screenshots · Esc closes
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border text-xs font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)]"
              style={{
                backgroundColor: 'var(--yuzu-surface)',
                borderColor: 'var(--yuzu-hairline)',
                color: 'var(--yuzu-text)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            >
              Close
            </button>
            {onStartFromGuide && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartFromGuide(chapter.id);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--yuzu-accent)',
                  color: 'var(--yuzu-accent-text)',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{chapter.ctaLabel}</span>
              </button>
            )}
          </div>
        </div>
    </AnimatedModal>

      {/* Lightbox Zoom Overlay with Next / Prev */}
      {activeLightbox && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center p-4 sm:p-8 gap-3 yuzu-overlay-backdrop"
          data-state="open"
          style={{ backgroundColor: 'rgba(10, 12, 16, 0.9)' }}
          onClick={(e) => {
            e.stopPropagation();
            setLightboxIndex(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged screenshot"
        >
          <div
            className="w-full max-w-6xl flex items-center justify-between gap-4 text-xs"
            style={{ color: '#F3F4F6' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <div className="font-semibold truncate">{activeLightbox.stepLabel}</div>
              <div className="text-[11px] opacity-80 truncate">{activeLightbox.caption}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {lightboxItems.length > 1 && (
                <span className="font-mono text-[11px] opacity-80">
                  {lightboxIndex + 1} / {lightboxItems.length}
                </span>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(null);
                }}
                aria-label="Close enlarged screenshot"
                className="p-1.5 border cursor-pointer"
                style={{
                  backgroundColor: 'rgba(20, 20, 19, 0.85)',
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  color: '#F9FAFB',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative flex items-center justify-center max-w-full max-h-[82vh]">
            {lightboxItems.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(
                    (lightboxIndex - 1 + lightboxItems.length) % lightboxItems.length
                  );
                }}
                aria-label="Previous screenshot"
                className="fixed left-4 top-1/2 -translate-y-1/2 p-2 border cursor-pointer"
                style={{
                  backgroundColor: 'rgba(20, 20, 19, 0.82)',
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  color: '#F9FAFB',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={activeLightbox.src}
              alt={activeLightbox.alt}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[80vh] object-contain border"
              style={{
                borderColor: 'rgba(255, 255, 255, 0.18)',
                borderRadius: 'var(--yuzu-control-radius)',
              }}
            />

            {lightboxItems.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % lightboxItems.length);
                }}
                aria-label="Next screenshot"
                className="fixed right-4 top-1/2 -translate-y-1/2 p-2 border cursor-pointer"
                style={{
                  backgroundColor: 'rgba(20, 20, 19, 0.82)',
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  color: '#F9FAFB',
                  borderRadius: 'var(--yuzu-control-radius)',
                }}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
