import type {
  VisualComponentGroup,
  VisualComponentType,
  VisualNode,
} from '../../extensions/types';
import { isContainerComponentType } from '../../extensions/widgetStudioModel';

export interface VisualComponentCatalogEntry {
  type: VisualComponentType;
  label: string;
  group: VisualComponentGroup;
  description: string;
  isContainer?: boolean;
}

export const VISUAL_COMPONENT_LIBRARY: VisualComponentCatalogEntry[] = [
  // Basic (6)
  { type: 'text', label: 'Text', group: 'Basic', description: 'Static or data-bound text label & heading.' },
  { type: 'button', label: 'Button', group: 'Basic', description: 'Clickable trigger button for actions and behavior flows.' },
  { type: 'icon', label: 'Icon', group: 'Basic', description: 'Crisp Lucide/vector icon glyph with tint control.' },
  { type: 'image', label: 'Image', group: 'Basic', description: 'Responsive image element with HTTPS/data-URI safety.' },
  { type: 'divider', label: 'Divider', group: 'Basic', description: 'Horizontal hairline separator between UI sections.' },
  { type: 'spacer', label: 'Spacer', group: 'Basic', description: 'Configurable vertical or horizontal spacing gap.' },

  // Input (9)
  { type: 'input', label: 'Text Input', group: 'Input', description: 'Single-line text field bound to widget state or variable.' },
  { type: 'textarea', label: 'Textarea', group: 'Input', description: 'Multi-line text editor field for notes or test stdin.' },
  { type: 'number-input', label: 'Number Input', group: 'Input', description: 'Numeric input with min, max, and step constraints.' },
  { type: 'checkbox', label: 'Checkbox', group: 'Input', description: 'Boolean checkbox control with label.' },
  { type: 'radio', label: 'Radio', group: 'Input', description: 'Single-choice radio button group.' },
  { type: 'select', label: 'Select', group: 'Input', description: 'Native select dropdown bound to state.' },
  { type: 'slider', label: 'Slider', group: 'Input', description: 'Numeric range slider control.' },
  { type: 'date-input', label: 'Date Input', group: 'Input', description: 'Calendar date picker field.' },
  { type: 'toggle', label: 'Toggle', group: 'Input', description: 'Switch toggle for boolean flags.' },

  // Layout (9)
  { type: 'container', label: 'Container', group: 'Layout', isContainer: true, description: 'General-purpose card box holding child components.' },
  { type: 'vstack', label: 'Vertical Stack', group: 'Layout', isContainer: true, description: 'Vertical flex stack aligning children top-to-bottom.' },
  { type: 'hstack', label: 'Horizontal Stack', group: 'Layout', isContainer: true, description: 'Horizontal flex row placing children side-by-side.' },
  { type: 'grid', label: 'Grid', group: 'Layout', isContainer: true, description: 'Multi-column CSS grid container.' },
  { type: 'flex', label: 'Flex', group: 'Layout', isContainer: true, description: 'Flexible wrap/direction layout container.' },
  { type: 'scroll-area', label: 'Scroll Area', group: 'Layout', isContainer: true, description: 'Scrollable viewport container with max-height.' },
  { type: 'overlay', label: 'Overlay', group: 'Layout', isContainer: true, description: 'Layered overlay container for floating badges/actions.' },
  { type: 'tabs', label: 'Tabs', group: 'Layout', isContainer: true, description: 'Tabbed container organizing nested views.' },
  { type: 'stack', label: 'Stack (Legacy)', group: 'Layout', isContainer: true, description: 'Legacy vertical stack container (v1 compatible).' },

  // Data Display (7)
  { type: 'table', label: 'Table', group: 'Data', description: 'Structured data table supporting bound rows & columns.' },
  { type: 'list', label: 'List', group: 'Data', description: 'Ordered or bulleted list bound to arrays or static items.' },
  { type: 'chart', label: 'Chart', group: 'Data', description: 'Compact bar chart visualizing numeric series.' },
  { type: 'progress', label: 'Progress', group: 'Data', description: 'Linear progress bar driven by state or numbers.' },
  { type: 'badge', label: 'Badge', group: 'Data', description: 'Compact status indicator label.' },
  { type: 'statistic', label: 'Statistic', group: 'Data', description: 'KPI metric readout with label, value, and delta.' },
  { type: 'key-value', label: 'Key-Value', group: 'Data', description: 'Aligned property list of key/value pairs.' },

  // Interactive (6)
  { type: 'dropdown', label: 'Dropdown', group: 'Interactive', description: 'Interactive action/option dropdown selector.' },
  { type: 'modal', label: 'Modal', group: 'Interactive', description: 'Dialog trigger + modal overlay controlled by state or events.' },
  { type: 'tooltip', label: 'Tooltip', group: 'Interactive', description: 'Hover hint wrapper with tooltip message.' },
  { type: 'popover', label: 'Popover', group: 'Interactive', description: 'Click-to-open floating info card.' },
  { type: 'accordion', label: 'Accordion', group: 'Interactive', description: 'Collapsible multi-section panel.' },
  { type: 'context-menu', label: 'Context Menu', group: 'Interactive', description: 'Right-click / menu action list.' },

  // Advanced & Media (5)
  { type: 'code-display', label: 'Code Display', group: 'Advanced', description: 'Syntax-styled monospace code viewer block.' },
  { type: 'markdown', label: 'Markdown', group: 'Advanced', description: 'Formatted Markdown rich-text renderer.' },
  { type: 'terminal', label: 'Terminal', group: 'Advanced', description: 'Monospace command/output log console.' },
  { type: 'file-explorer', label: 'File Explorer', group: 'Advanced', description: 'Compact file tree view synced or configured.' },
  { type: 'video', label: 'Video', group: 'Media', description: 'HTTPS media video player element.' },
];

export function createDefaultVisualNode(type: VisualComponentType): VisualNode {
  const id = `node_${type.replace(/[^a-z0-9]/g, '_')}_${Math.random().toString(36).slice(2, 7)}`;
  const meta = VISUAL_COMPONENT_LIBRARY.find((c) => c.type === type);
  const label = meta?.label || type;

  const base: VisualNode = {
    id,
    type,
    label,
    props: {},
    style: {},
    events: {},
  };

  switch (type) {
    case 'text':
      base.props = { text: 'Section Heading' };
      base.style = { fontSize: '13px', fontWeight: '600' };
      break;
    case 'button':
      base.props = { text: 'Run Action', tone: 'accent' };
      base.events = { onClickAction: 'notify', actionParam: 'Button clicked!' };
      break;
    case 'badge':
      base.props = { text: 'Active', tone: 'accent' };
      break;
    case 'icon':
      base.props = { iconName: 'Sparkles' };
      break;
    case 'spacer':
      base.props = { spacerSize: '12px' };
      base.style = { height: '12px' };
      break;
    case 'divider':
      base.style = { margin: '4px 0' };
      break;
    case 'input':
      base.props = { placeholder: 'Enter value...', stateKey: 'inputVal' };
      break;
    case 'textarea':
      base.props = { placeholder: 'Write notes...', stateKey: 'notesVal' };
      break;
    case 'number-input':
      base.props = { min: 0, max: 1000, step: 1, defaultValue: 10, stateKey: 'numberVal' };
      break;
    case 'checkbox':
      base.props = { text: 'Enable option', stateKey: 'checkedVal', defaultValue: true };
      break;
    case 'toggle':
      base.props = { text: 'Auto Sync', stateKey: 'toggleVal', defaultValue: false };
      break;
    case 'radio':
      base.props = { options: ['C++17', 'C++20', 'C++23'], stateKey: 'radioVal', defaultValue: 'C++20' };
      break;
    case 'select':
    case 'dropdown':
      base.props = { options: ['Fast I/O', 'Debug Build', 'O2 Release'], stateKey: 'selectVal' };
      break;
    case 'slider':
      base.props = { min: 0, max: 100, step: 5, defaultValue: 50, stateKey: 'sliderVal' };
      break;
    case 'date-input':
      base.props = { dateValue: '2026-01-01', stateKey: 'dateVal' };
      break;
    case 'container':
    case 'vstack':
    case 'hstack':
    case 'stack':
    case 'grid':
    case 'flex':
    case 'scroll-area':
    case 'overlay':
      base.style = {
        padding: '8px',
        gap: '8px',
        ...(type === 'hstack' ? { direction: 'row', align: 'center' } : {}),
        ...(type === 'vstack' || type === 'stack' ? { direction: 'column' } : {}),
        ...(type === 'grid' ? { columns: 2 } : {}),
        ...(type === 'scroll-area' ? { maxHeight: '160px', overflow: 'auto' } : {}),
      };
      base.children = [
        {
          id: `${id}_child`,
          type: 'text',
          label: 'Child Text',
          props: { text: `${label} Content` },
          style: {},
          events: {},
        },
      ];
      break;
    case 'tabs':
      base.props = { tabsList: ['Overview', 'Details'] };
      base.style = { padding: '8px', gap: '8px' };
      base.children = [
        {
          id: `${id}_tab_child`,
          type: 'text',
          label: 'Tab Content',
          props: { text: 'Tab body content' },
          style: {},
          events: {},
        },
      ];
      break;
    case 'table':
      base.props = {
        headers: ['Case', 'Status'],
        rows: [
          ['Sample 1', 'AC'],
          ['Sample 2', 'Pending'],
        ],
      };
      break;
    case 'chart':
      base.props = { chartValues: [25, 55, 40, 80, 65], chartLabels: ['M', 'T', 'W', 'T', 'F'] };
      break;
    case 'progress':
      base.props = { progressValue: 65, max: 100 };
      break;
    case 'list':
      base.props = { items: ['Check constraints', 'Test edge cases', 'Submit solution'] };
      break;
    case 'statistic':
      base.props = { statLabel: 'Accepted Runs', statValue: '24', statDelta: '+4 today' };
      break;
    case 'key-value':
      base.props = {
        pairs: [
          { key: 'Compiler', value: 'g++ 13 (C++20)' },
          { key: 'Time Limit', value: '2000 ms' },
        ],
      };
      break;
    case 'modal':
      base.props = { text: 'Open Modal', modalTitle: 'Details', modalBody: 'Modal preview body text.' };
      base.events = { onClickAction: 'open-modal' };
      break;
    case 'popover':
    case 'tooltip':
      base.props = { text: `${label} Trigger`, tooltipText: 'Helpful contextual detail' };
      break;
    case 'accordion':
      base.props = {
        accordionItems: [
          { title: 'Complexity Notes', body: 'Target O(N log N) time.', open: true },
          { title: 'Edge Cases', body: 'Check N = 0 and N = 1.', open: false },
        ],
      };
      break;
    case 'context-menu':
      base.props = { text: 'Right-click or Click Options', menuItems: ['Copy Output', 'Reset State', 'Run Tests'] };
      break;
    case 'code-display':
      base.props = { codeLanguage: 'cpp', codeContent: '#include <iostream>\nint main() {\n  return 0;\n}' };
      break;
    case 'markdown':
      base.props = { markdownContent: '### Contest Notes\n- Check **64-bit** overflow\n- Verify `std::ios::sync_with_stdio(false)`' };
      break;
    case 'terminal':
      base.props = { terminalLines: ['$ g++ -O2 main.cpp -o main', '$ ./main', 'OK (12ms)'] };
      break;
    case 'file-explorer':
      base.props = {
        explorerFiles: [
          { name: 'src', kind: 'folder', depth: 0 },
          { name: 'main.cpp', kind: 'file', depth: 1 },
          { name: 'solution.hpp', kind: 'file', depth: 1 },
        ],
      };
      break;
    case 'image':
      base.props = { src: '/pwa-192x192.png', alt: 'Widget graphic' };
      base.style = { width: '64px', height: '64px' };
      break;
    case 'video':
      base.props = { src: '', alt: 'Media preview' };
      break;
    default:
      break;
  }

  return base;
}

export function cloneVisualNodeWithNewIds(node: VisualNode): VisualNode {
  const newId = `node_${node.type.replace(/[^a-z0-9]/g, '_')}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    ...structuredClone(node),
    id: newId,
    children: node.children ? node.children.map(cloneVisualNodeWithNewIds) : undefined,
  };
}

export function findVisualNode(nodes: VisualNode[], id: string): VisualNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const found = findVisualNode(n.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function updateVisualNodeInTree(
  nodes: VisualNode[],
  id: string,
  updater: (node: VisualNode) => VisualNode
): VisualNode[] {
  return nodes.map((n) => {
    if (n.id === id) return updater(n);
    if (n.children) {
      return { ...n, children: updateVisualNodeInTree(n.children, id, updater) };
    }
    return n;
  });
}

export function removeVisualNodeFromTree(nodes: VisualNode[], id: string): VisualNode[] {
  return nodes
    .filter((n) => n.id !== id)
    .map((n) => (n.children ? { ...n, children: removeVisualNodeFromTree(n.children, id) } : n));
}

export function insertVisualNodeIntoTree(
  nodes: VisualNode[],
  newNode: VisualNode,
  parentContainerId?: string | null
): VisualNode[] {
  if (!parentContainerId) return [...nodes, newNode];
  return nodes.map((n) => {
    if (n.id === parentContainerId && isContainerComponentType(n.type)) {
      return { ...n, children: [...(n.children || []), newNode] };
    }
    if (n.children) {
      return { ...n, children: insertVisualNodeIntoTree(n.children, newNode, parentContainerId) };
    }
    return n;
  });
}

export function moveVisualNodeInList(nodes: VisualNode[], id: string, delta: -1 | 1): VisualNode[] {
  const idx = nodes.findIndex((n) => n.id === id);
  if (idx >= 0) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= nodes.length) return nodes;
    const copy = [...nodes];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    return copy;
  }
  return nodes.map((n) =>
    n.children ? { ...n, children: moveVisualNodeInList(n.children, id, delta) } : n
  );
}

export function groupVisualNodeIntoContainer(nodes: VisualNode[], targetId: string): VisualNode[] {
  const idx = nodes.findIndex((n) => n.id === targetId);
  if (idx >= 0) {
    const target = nodes[idx];
    const wrapper: VisualNode = {
      id: `node_container_${Math.random().toString(36).slice(2, 7)}`,
      type: 'container',
      label: 'Grouped Container',
      props: {},
      style: { padding: '8px', gap: '8px' },
      events: {},
      children: [target],
    };
    const copy = [...nodes];
    copy.splice(idx, 1, wrapper);
    return copy;
  }
  return nodes.map((n) =>
    n.children ? { ...n, children: groupVisualNodeIntoContainer(n.children, targetId) } : n
  );
}

export function flattenVisualHierarchy(
  nodes: VisualNode[],
  depth = 0,
  parentId: string | null = null
): Array<{ node: VisualNode; depth: number; parentId: string | null }> {
  const result: Array<{ node: VisualNode; depth: number; parentId: string | null }> = [];
  for (const n of nodes) {
    result.push({ node: n, depth, parentId });
    if (n.children && n.children.length > 0) {
      result.push(...flattenVisualHierarchy(n.children, depth + 1, n.id));
    }
  }
  return result;
}
