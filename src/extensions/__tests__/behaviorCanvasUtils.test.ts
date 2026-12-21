import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BEHAVIOR_NODE_BODY_TOP_PAD,
  BEHAVIOR_NODE_BOTTOM_PAD,
  BEHAVIOR_NODE_HEADER_HEIGHT,
  BEHAVIOR_NODE_WIDTH,
  BEHAVIOR_PORT_ROW_HEIGHT,
  clampBehaviorZoom,
  computeBehaviorNodeHeight,
  computeCursorAnchoredZoomViewport,
  getBehaviorCategoryMeta,
  getBehaviorPortAnchorOffset,
  getBehaviorPortTypeMeta,
  projectBehaviorNodesForMinimap,
} from '../behaviorCanvasUtils';
import type { BehaviorNode, BehaviorNodeCategory, BehaviorPortType } from '../types';
import { computeConnectionMinimapMetrics } from '../../utils/minimap';

describe('behaviorCanvasUtils', () => {
  it('computes rendered node height from header, port rows, and padding', () => {
    // event.onLoad: 0 inputs, 1 output -> 1 row
    const hSingle = computeBehaviorNodeHeight({ kind: 'event.onLoad' });
    assert.equal(
      hSingle,
      BEHAVIOR_NODE_HEADER_HEIGHT +
        BEHAVIOR_NODE_BODY_TOP_PAD +
        BEHAVIOR_PORT_ROW_HEIGHT +
        BEHAVIOR_NODE_BOTTOM_PAD
    );
    assert.equal(hSingle, 76);

    // action.apiRequest: 2 inputs, 4 outputs -> 4 rows
    const hMulti = computeBehaviorNodeHeight({ kind: 'action.apiRequest' });
    assert.equal(
      hMulti,
      BEHAVIOR_NODE_HEADER_HEIGHT +
        BEHAVIOR_NODE_BODY_TOP_PAD +
        4 * BEHAVIOR_PORT_ROW_HEIGHT +
        BEHAVIOR_NODE_BOTTOM_PAD
    );
    assert.equal(hMulti, 148);
  });

  it('aligns input and output port anchor offsets with row midpoints', () => {
    const firstIn = getBehaviorPortAnchorOffset({ kind: 'action.apiRequest' }, 'in', 'input');
    assert.deepEqual(firstIn, { dx: 0, dy: 34 + 8 + 12 });

    const secondIn = getBehaviorPortAnchorOffset({ kind: 'action.apiRequest' }, 'body', 'input');
    assert.deepEqual(secondIn, { dx: 0, dy: 34 + 8 + 24 + 12 });

    const thirdOut = getBehaviorPortAnchorOffset({ kind: 'action.apiRequest' }, 'response', 'output');
    assert.deepEqual(thirdOut, { dx: BEHAVIOR_NODE_WIDTH, dy: 34 + 8 + 2 * 24 + 12 });
  });

  it('provides category and port-type visual metadata for every enum value', () => {
    const categories: BehaviorNodeCategory[] = ['event', 'action', 'logic', 'data', 'math', 'flow'];
    for (const cat of categories) {
      const meta = getBehaviorCategoryMeta(cat);
      assert.ok(meta.label.length > 0);
      assert.ok(meta.color.length > 0);
    }

    const portTypes: BehaviorPortType[] = [
      'flow',
      'any',
      'string',
      'number',
      'boolean',
      'array',
      'object',
      'event',
    ];
    for (const pt of portTypes) {
      const meta = getBehaviorPortTypeMeta(pt);
      assert.ok(meta.shortTag.length > 0);
      assert.ok(meta.color.startsWith('#'));
    }
  });

  it('clamps zoom to [0.3, 2.2] and preserves world point under cursor', () => {
    assert.equal(clampBehaviorZoom(0.05), 0.3);
    assert.equal(clampBehaviorZoom(5), 2.2);

    const prev = { x: 100, y: 50, zoom: 1 };
    const next = computeCursorAnchoredZoomViewport({
      prevViewport: prev,
      nextZoomRaw: 1.5,
      anchorLocalX: 400,
      anchorLocalY: 250,
    });
    assert.equal(next.zoom, 1.5);
    // World point before: (400-100)/1 = 300, (250-50)/1 = 200
    // After zoom 1.5: 400 - 300 * 1.5 = -50, 250 - 200 * 1.5 = -50
    assert.equal(next.x, -50);
    assert.equal(next.y, -50);
  });

  it('projects behavior nodes cleanly into minimap bounds', () => {
    const nodes: BehaviorNode[] = [
      { id: 'n1', category: 'event', kind: 'event.onClick', title: 'On Click', x: 60, y: 80, config: {} },
      { id: 'n2', category: 'action', kind: 'action.apiRequest', title: 'Fetch', x: 1600, y: 900, config: {} },
    ];
    const projected = projectBehaviorNodesForMinimap(nodes);
    assert.equal(projected.length, 2);
    assert.equal(projected[0].width, BEHAVIOR_NODE_WIDTH);

    const metrics = computeConnectionMinimapMetrics({
      nodes: projected,
      getNodeHeight: (cn) => cn.height || 76,
      canvasWidth: 960,
      canvasHeight: 640,
      viewport: { x: 0, y: 0, zoom: 1 },
      minimapWidth: 204,
      minimapHeight: 136,
    });
    assert.ok(metrics.width >= 1600 + BEHAVIOR_NODE_WIDTH);
    assert.ok(metrics.viewportRect.width > 0 && metrics.viewportRect.height > 0);
  });
});
