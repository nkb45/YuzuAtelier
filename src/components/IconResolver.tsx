import React from 'react';
import {
  ArrowLeftFromLine,
  ArrowLeftRight,
  ArrowRightToLine,
  Award,
  BookOpen,
  Bot,
  Braces,
  Bug,
  Calculator,
  CheckSquare,
  Clock,
  Code2,
  Cpu,
  Diff,
  Eye,
  FileCode2,
  FileEdit,
  FileSearch,
  FolderCode,
  FolderKanban,
  FolderTree,
  Gauge,
  GitBranch,
  GitCompareArrows,
  Hash,
  History,
  Layers,
  LayoutGrid,
  ListChecks,
  ListTree,
  NotebookPen,
  Paintbrush,
  Palette,
  Settings2,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  TableProperties,
  Terminal,
  Trophy,
  Workflow,
  Zap,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Code2,
  FolderTree,
  Braces,
  BookOpen,
  Terminal,
  ArrowRightToLine,
  ArrowLeftFromLine,
  SlidersHorizontal,
  History,
  Gauge,
  Bug,
  ListChecks,
  TableProperties,
  Award,
  GitCompareArrows,
  GitBranch,
  Shuffle,
  Zap,
  FolderKanban,
  StickyNote,
  FileEdit,
  FileSearch,
  ListTree,
  Diff,
  Bot,
  Sparkles,
  Eye,
  CheckSquare,
  NotebookPen,
  Calculator,
  Hash,
  Palette,
  Clock,
  ArrowLeftRight,
  Settings2,
  Paintbrush,
  LayoutGrid,
  Layers,
  FolderCode,
  FileCode2,
  Cpu,
  Trophy,
  Workflow,
};

export const SELECTABLE_ICONS = [
  'FolderCode',
  'Code2',
  'Terminal',
  'Trophy',
  'Cpu',
  'FileCode2',
  'Braces',
  'BookOpen',
  'Bot',
  'GitBranch',
  'FileSearch',
  'ListTree',
  'Diff',
  'Zap',
  'FolderKanban',
  'StickyNote',
  'Calculator',
  'Clock',
  'Layers',
  'Sparkles',
];

export const YUZU_PROJECT_COLORS = [
  { label: 'Yuzu Gold', value: '#D97706' },
  { label: 'Citrus Zest', value: '#EAB308' },
  { label: 'Tangerine', value: '#EA580C' },
  { label: 'Leaf Green', value: '#15803D' },
  { label: 'Forest', value: '#0F766E' },
  { label: 'Slate', value: '#475569' },
];

export function normalizeSafeIconUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  if (!/^https:\/\/[^\s]+$/i.test(trimmed)) return undefined;
  return trimmed;
}

export function IconResolver({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const IconComp = ICON_MAP[name] || Code2;
  return <IconComp className={className} style={style} aria-hidden="true" />;
}

export function ExtensionIcon({
  name,
  iconUrl,
  alt = '',
  className = 'w-4 h-4',
  imgClassName,
  style,
}: {
  name: string;
  iconUrl?: string | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
  style?: React.CSSProperties;
}) {
  const safeUrl = normalizeSafeIconUrl(iconUrl);
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);

  if (safeUrl && failedUrl !== safeUrl) {
    return (
      <img
        src={safeUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailedUrl(safeUrl)}
        className={imgClassName || 'w-full h-full object-cover rounded-[inherit]'}
      />
    );
  }

  return <IconResolver name={name} className={className} style={style} />;
}
