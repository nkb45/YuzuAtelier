import type {
  VisualComponentGroup,
  VisualComponentType,
  VisualNode,
} from '../../extensions/types';

export interface VisualComponentCatalogEntry {
  type: VisualComponentType;
  label: string;
  group: VisualComponentGroup;
  isContainer?: boolean;
}

export const VISUAL_COMPONENT_LIBRARY: VisualComponentCatalogEntry[] = [
  // Basic
  { type: 'text', label: 'Text', group: 'Basic' },
  { type: 'button', label: 'Button', group: 'Basic' },
  { type: 'icon', label: 'Icon', group: 'Basic' },
  { type: 'divider', label: 'Divider', group: 'Basic' },
  { type: 'badge', label: 'Badge', group: 'Basic' },
  // Input
  { type: 'input', label: 'Input', group: 'Input' },
  { type: 'textarea', label: 'Textarea', group: 'Input' },
  { type: 'checkbox', label: 'Checkbox', group: 'Input' },
  { type: 'radio', label: 'Radio', group: 'Input' },
  { type: 'select', label: 'Select', group: 'Input' },
  { type: 'slider', label: 'Slider', group: 'Input' },
  // Layout
  { type: 'container', label: 'Container', group: 'Layout', isContainer: true },
  { type: 'grid', label: 'Grid', group: 'Layout', isContainer: true },
  { type: 'flex', label: 'Flex', group: 'Layout', isContainer: true },
  { type: 'stack', label: 'Stack', group: 'Layout', isContainer: true },
  { type: 'tabs', label: 'Tabs', group: 'Layout', isContainer: true },
  // Data
  { type: 'table', label: 'Table', group: 'Data' },
  { type: 'chart', label: 'Chart', group: 'Data' },
  { type: 'progress', label: 'Progress', group: 'Data' },
  { type: 'list', label: 'List', group: 'Data' },
  // Interactive
  { type: 'dropdown', label: 'Dropdown', group: 'Interactive' },
  { type: 'modal', label: 'Modal', group: 'Interactive' },
  { type: 'popover', label: 'Popover', group: 'Interactive' },
  { type: 'tooltip', label: 'Tooltip', group: 'Interactive' },
  // Media
  { type: 'image', label: 'Image', group: 'Media' },
  { type: 'video', label: 'Video', group: 'Media' },
];

export function createDefaultVisualNode(type: VisualComponentType): VisualNode {
  const id = `node_${type}_${Math.random().toString(36).slice(2, 7)}`;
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
    case 'input':
      base.props = { placeholder: 'Enter value...', stateKey: 'inputVal' };
      break;
    case 'textarea':
      base.props = { placeholder: 'Write notes...', stateKey: 'notesVal' };
      break;
    case 'checkbox':
      base.props = { text: 'Enable option', stateKey: 'checkedVal', defaultValue: true };
      break;
    case 'radio':
      base.props = { options: ['C++17', 'C++20', 'C++23'], stateKey: 'radioVal' };
      break;
    case 'select':
    case 'dropdown':
      base.props = { options: ['Fast I/O', 'Debug Build', 'O2 Release'], stateKey: 'selectVal' };
      break;
    case 'slider':
      base.props = { min: 0, max: 100, step: 5, defaultValue: 50, stateKey: 'sliderVal' };
      break;
    case 'container':
    case 'grid':
    case 'flex':
    case 'stack':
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
    case 'modal':
      base.props = { text: 'Open Modal', modalTitle: 'Details', modalBody: 'Modal preview body text.' };
      base.events = { onClickAction: 'open-modal' };
      break;
    case 'popover':
    case 'tooltip':
      base.props = { text: `${label} Hint`, tooltipText: 'Helpful contextual hint' };
      break;
    case 'image':
      base.props = { src: '/pwa-192x192.png', alt: 'Widget graphic' };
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
  const newId = `node_${node.type}_${Math.random().toString(36).slice(2, 7)}`;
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
    if (n.id === parentContainerId) {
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
      style: { padding: '8px' },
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
  depth = 0
): Array<{ node: VisualNode; depth: number }> {
  const result: Array<{ node: VisualNode; depth: number }> = [];
  for (const n of nodes) {
    result.push({ node: n, depth });
    if (n.children && n.children.length > 0) {
      result.push(...flattenVisualHierarchy(n.children, depth + 1));
    }
  }
  return result;
}
