import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeFirestoreDataDeep,
  sanitizeForFirestoreDeep,
} from '../firestoreSanitize';

function assertNoNestedArrays(val: unknown, path = 'root'): void {
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i += 1) {
      assert.equal(
        Array.isArray(val[i]),
        false,
        `Found nested array at ${path}[${i}]`
      );
      assertNoNestedArrays(val[i], `${path}[${i}]`);
    }
    return;
  }
  if (val && typeof val === 'object') {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      assertNoNestedArrays(v, `${path}.${k}`);
    }
  }
}

describe('firestoreSanitize', () => {
  it('encodes 2D table rows inside visualWidget so Firestore has zero nested arrays and restores cleanly', () => {
    const visualWidget = {
      version: 3,
      mode: 'hybrid',
      rootLayout: 'vstack',
      initialState: {
        matrix: [
          [1, 2, 3],
          [4, undefined, NaN],
        ],
      },
      nodes: [
        {
          id: 'node_table',
          type: 'table',
          label: 'Metrics Table',
          props: {
            headers: ['Metric', 'Value'],
            rows: [
              ['Source Lines', '{{lines}}'],
              ['Loops', '{{loops}}'],
            ],
            extra: undefined,
          },
          style: {},
          events: {},
        },
      ],
    };

    const sanitized = sanitizeForFirestoreDeep(visualWidget);
    assertNoNestedArrays(sanitized);
    assert.equal('extra' in sanitized.nodes[0].props, false);

    const restored = decodeFirestoreDataDeep(sanitized);
    assert.deepEqual(restored.nodes[0].props.rows, [
      ['Source Lines', '{{lines}}'],
      ['Loops', '{{loops}}'],
    ]);
    assert.deepEqual(restored.initialState.matrix, [
      [1, 2, 3],
      [4, null, null],
    ]);
  });

  it('handles 3D nested arrays without leaving any array-in-array', () => {
    const input = { cube: [[[1, 2], [3, 4]]] };
    const sanitized = sanitizeForFirestoreDeep(input);
    assertNoNestedArrays(sanitized);
    const restored = decodeFirestoreDataDeep(sanitized);
    assert.deepEqual(restored, input);
  });
});
