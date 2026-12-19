import type {
  VisualComponentGroup,
  VisualComponentType,
  VisualNode,
} from '../../extensions/types';

export interface VisualComponentCatalogEntry {
  type: VisualComponentType;
  label: string;
  group: VisualComponentGroup;
  description: string;
  example: string;
  isContainer?: boolean;
}

export const VISUAL_COMPONENT_LIBRARY: VisualComponentCatalogEntry[] = [
  // Basic (7)
  { type: 'text', label: 'Text', group: 'Basic', description: 'Body copy or dynamic {{variable}} text.', example: 'Hints, captions, or status messages.' },
  { type: 'heading', label: 'Heading', group: 'Basic', description: 'Bold section title (H1–H4).', example: 'Widget header like "Daily Tracker".' },
  { type: 'button', label: 'Button', group: 'Basic', description: 'Clickable trigger for actions & events.', example: 'Run code, save notes, or add +1.' },
  { type: 'icon', label: 'Icon', group: 'Basic', description: 'Compact symbol indicator.', example: 'Visual marker next to a label.' },
  { type: 'badge', label: 'Badge', group: 'Basic', description: 'Short status tag or label.', example: '"Live", "AC", or "Beta".' },
  { type: 'divider', label: 'Divider', group: 'Basic', description: 'Subtle horizontal separating line.', example: 'Split header from form controls.' },
  { type: 'image', label: 'Image', group: 'Basic', description: 'Embedded HTTPS or local image.', example: 'Diagram, logo, or badge artwork.' },
  // Layout (8: Container, Row, Column, Grid, Flex, Stack, Tabs, Card)
  { type: 'container', label: 'Container', group: 'Layout', description: 'Generic box to group nested parts.', example: 'Wrap related controls together.', isContainer: true },
  { type: 'row', label: 'Row', group: 'Layout', description: 'Arranges child parts side by side.', example: 'Start and Reset buttons in one row.', isContainer: true },
  { type: 'column', label: 'Column', group: 'Layout', description: 'Vertical column stack with spacing.', example: 'Label, input, and helper hint.', isContainer: true },
  { type: 'grid', label: 'Grid', group: 'Layout', description: 'Multi-column equal-width grid.', example: 'Two KPI stat tiles side by side.', isContainer: true },
  { type: 'flex', label: 'Flex', group: 'Layout', description: 'Wrapping horizontal layout group.', example: 'Flexible row of action buttons.', isContainer: true },
  { type: 'stack', label: 'Stack', group: 'Layout', description: 'Compact vertical stacked container.', example: 'Vertical form or card section.', isContainer: true },
  { type: 'tabs', label: 'Tabs', group: 'Layout', description: 'Tabbed container switching views.', example: 'Overview vs Checklist tabs.', isContainer: true },
  { type: 'card', label: 'Card', group: 'Layout', description: 'Elevated card surface for sections.', example: 'Highlight a clock or summary block.', isContainer: true },
  // Input (7)
  { type: 'input', label: 'Input', group: 'Input', description: 'Single-line text entry box.', example: 'Problem title or search term.' },
  { type: 'textarea', label: 'Textarea', group: 'Input', description: 'Multi-line notes or text box.', example: 'Scratchpad for test case ideas.' },
  { type: 'checkbox', label: 'Checkbox', group: 'Input', description: 'Tick box for true/false options.', example: '"Remember edge cases".' },
  { type: 'radio', label: 'Radio', group: 'Input', description: 'Pick one option from a small list.', example: 'Choose C++17, C++20, or C++23.' },
  { type: 'select', label: 'Select', group: 'Input', description: 'Dropdown picker for presets.', example: 'Choose build profile or mode.' },
  { type: 'slider', label: 'Slider', group: 'Input', description: 'Drag handle to pick a number.', example: 'Adjust timer duration or goal.' },
  { type: 'toggle', label: 'Toggle', group: 'Input', description: 'Switch control for on/off settings.', example: 'Enable compact display mode.' },
  // Data (5)
  { type: 'table', label: 'Table', group: 'Data', description: 'Structured rows and columns.', example: 'Complexity cheat sheet or test log.' },
  { type: 'list', label: 'List', group: 'Data', description: 'Bulleted list of items.', example: 'Checklist steps before submitting.' },
  { type: 'chart', label: 'Chart', group: 'Data', description: 'Compact vertical bar chart.', example: 'Problems solved each day of the week.' },
  { type: 'progress', label: 'Progress', group: 'Data', description: 'Horizontal progress bar.', example: 'Session goal completion (4 / 10).' },
  { type: 'data-display', label: 'Data Display', group: 'Data', description: 'Large numeric or text KPI readout.', example: 'Clock time, score, or streak count.' },
  // Interactive (5)
  { type: 'dropdown', label: 'Dropdown', group: 'Interactive', description: 'Interactive action/option selector.', example: 'Pick a quick template preset.' },
  { type: 'modal', label: 'Modal', group: 'Interactive', description: 'Button opening a popup dialog.', example: 'Show detailed instructions on click.' },
  { type: 'popover', label: 'Popover', group: 'Interactive', description: 'Compact callout hint box.', example: 'Display shortcut or formula tip.' },
  { type: 'tooltip', label: 'Tooltip', group: 'Interactive', description: 'Hover hint text container.', example: 'Explain a metric gently on hover.' },
  { type: 'accordion', label: 'Accordion', group: 'Interactive', description: 'Expandable / collapsible info block.', example: 'Hide optional notes until clicked.' },
  // Media (1 legacy preserved)
  { type: 'video', label: 'Video', group: 'Media', description: 'Embedded HTTPS video player.', example: 'Walkthrough clip reference.' },
];

export const CONTAINER_NODE_TYPES: VisualComponentType[] = [
  'container',
  'row',
  'column',
  'grid',
  'flex',
  'stack',
  'tabs',
  'card',
];

export function isContainerNodeType(type: VisualComponentType): boolean {
  return CONTAINER_NODE_TYPES.includes(type);
}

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
      base.props = { text: 'Helpful description text' };
      base.style = { fontSize: '12.5px' };
      break;
    case 'heading':
      base.props = { text: 'Section Heading', headingLevel: 3 };
      base.style = { fontSize: '16px', fontWeight: '700' };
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
      base.props = { label: 'Field', placeholder: 'Enter value...', stateKey: 'inputVal' };
      break;
    case 'textarea':
      base.props = { label: 'Notes', placeholder: 'Write notes...', stateKey: 'notesVal' };
      break;
    case 'checkbox':
      base.props = { text: 'Enable option', stateKey: 'checkedVal', defaultValue: true };
      break;
    case 'toggle':
      base.props = { text: 'Enable feature', stateKey: 'toggleVal', defaultValue: false };
      break;
    case 'radio':
      base.props = { options: ['C++17', 'C++20', 'C++23'], stateKey: 'radioVal' };
      break;
    case 'select':
    case 'dropdown':
      base.props = { options: ['Fast I/O', 'Debug Build', 'O2 Release'], stateKey: 'selectVal' };
      break;
    case 'slider':
      base.props = { label: 'Value', min: 0, max: 100, step: 5, defaultValue: 50, stateKey: 'sliderVal' };
      break;
    case 'container':
    case 'row':
    case 'column':
    case 'grid':
    case 'flex':
    case 'stack':
    case 'card':
      base.style = type === 'grid' ? { columns: 2, gap: '8px' } : type === 'row' ? { gap: '8px', align: 'center' } : { gap: '8px', padding: '10px' };
      base.children = [
        {
          id: `${id}_child`,
          type: 'text',
          label: 'Child Text',
          props: { text: `${label} content` },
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
    case 'data-display':
      base.props = { label: 'Metric', value: '42', unit: 'pts' };
      base.style = { fontSize: '22px', fontWeight: '700' };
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
    case 'accordion':
      base.props = { accordionTitle: 'Show Details', accordionBody: 'Expandable section content appears here.' };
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

export function isDescendantOf(nodes: VisualNode[], ancestorId: string, targetId: string): boolean {
  const ancestor = findVisualNode(nodes, ancestorId);
  if (!ancestor || !ancestor.children) return false;
  return Boolean(findVisualNode(ancestor.children, targetId));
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
  parentContainerId?: string | null,
  insertIndex?: number
): VisualNode[] {
  if (!parentContainerId) {
    if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= nodes.length) {
      const copy = [...nodes];
      copy.splice(insertIndex, 0, newNode);
      return copy;
    }
    return [...nodes, newNode];
  }
  return nodes.map((n) => {
    if (n.id === parentContainerId) {
      const existing = n.children || [];
      const nextChildren = [...existing];
      if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= nextChildren.length) {
        nextChildren.splice(insertIndex, 0, newNode);
      } else {
        nextChildren.push(newNode);
      }
      return { ...n, children: nextChildren };
    }
    if (n.children) {
      return { ...n, children: insertVisualNodeIntoTree(n.children, newNode, parentContainerId, insertIndex) };
    }
    return n;
  });
}

export function moveVisualNodeToTarget(
  nodes: VisualNode[],
  nodeId: string,
  targetParentId: string | null,
  targetIndex?: number
): VisualNode[] {
  if (nodeId === targetParentId) return nodes;
  if (targetParentId && isDescendantOf(nodes, nodeId, targetParentId)) return nodes;
  const targetNode = findVisualNode(nodes, nodeId);
  if (!targetNode) return nodes;
  const without = removeVisualNodeFromTree(nodes, nodeId);
  return insertVisualNodeIntoTree(without, targetNode, targetParentId, targetIndex);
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
