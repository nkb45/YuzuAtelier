import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSampleTestCases } from './sampleParser.ts';

test('parseSampleTestCases parses AtCoder Japanese samples with Copy artifacts and full-width digits', () => {
  const raw = `
入力例 １
Copy
3 5
1 2 3

出力例 １
Copy
6

入力例 2
Copy
2 10
4 5

出力例 2
Copy
9
`;
  const parsed = parseSampleTestCases(raw);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    name: 'Sample 1',
    input: '3 5\n1 2 3',
    expectedOutput: '6',
  });
  assert.deepEqual(parsed[1], {
    name: 'Sample 2',
    input: '2 10\n4 5',
    expectedOutput: '9',
  });
});

test('parseSampleTestCases parses Codeforces style unnamed Input/Output pairs', () => {
  const raw = `
Example
Input
Copy
2
3
1 2 3
4
1 2 3 4

Output
Copy
YES
NO

Input
Copy
1
1
5

Output
Copy
YES
`;
  const parsed = parseSampleTestCases(raw, 'Case');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'Case 1');
  assert.equal(parsed[0].input, '2\n3\n1 2 3\n4\n1 2 3 4');
  assert.equal(parsed[0].expectedOutput, 'YES\nNO');
  assert.equal(parsed[1].name, 'Case 2');
  assert.equal(parsed[1].input, '1\n1\n5');
  assert.equal(parsed[1].expectedOutput, 'YES');
});

test('parseSampleTestCases handles divider-separated raw inputs and single raw input', () => {
  const multiRaw = `1 2\n3 4\n---\n5 6\n7 8`;
  const multi = parseSampleTestCases(multiRaw);
  assert.equal(multi.length, 2);
  assert.equal(multi[0].input, '1 2\n3 4');
  assert.equal(multi[0].expectedOutput, '');
  assert.equal(multi[1].input, '5 6\n7 8');

  const single = parseSampleTestCases('42\nhello world\n');
  assert.equal(single.length, 1);
  assert.equal(single[0].input, '42\nhello world');
  assert.equal(single[0].expectedOutput, '');
});
