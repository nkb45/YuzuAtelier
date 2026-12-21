import assert from 'node:assert/strict';
import test from 'node:test';
import { validateNewProjectFile } from './projectFileOps.ts';

test('validateNewProjectFile accepts valid unique file name in multi-file project', () => {
  const result = validateNewProjectFile(
    { type: 'multi-file', files: [{ name: 'main.cpp' }] },
    '  helper.hpp  '
  );
  assert.deepEqual(result, { ok: true, name: 'helper.hpp' });
});

test('validateNewProjectFile rejects null project and empty or whitespace names', () => {
  assert.equal(validateNewProjectFile(null, 'main.cpp').ok, false);
  assert.equal(validateNewProjectFile({ type: 'multi-file', files: [] }, '').ok, false);
  assert.equal(validateNewProjectFile({ type: 'multi-file', files: [] }, '   \t\n ').ok, false);
});

test('validateNewProjectFile rejects creating a second file in a single-file project', () => {
  const result = validateNewProjectFile(
    { type: 'single-file', files: [{ name: 'main.cpp' }] },
    'other.cpp'
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /single-file/i);
  }
});

test('validateNewProjectFile rejects duplicate file names case-insensitively', () => {
  const result = validateNewProjectFile(
    { type: 'multi-file', files: [{ name: 'Main.cpp' }, { name: 'util.h' }] },
    'main.cpp'
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /already exists/i);
  }
});
