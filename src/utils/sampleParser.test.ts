import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractAojProblemId,
  extractSamplesFromHtml,
  parseSampleTestCases,
  validateSampleSourceUrl,
} from './sampleParser.ts';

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

test('validateSampleSourceUrl enforces HTTPS and competitive judge host allowlist', () => {
  const okAtcoder = validateSampleSourceUrl('https://atcoder.jp/contests/abc300/tasks/abc300_a');
  assert.equal(okAtcoder.ok, true);
  if (okAtcoder.ok) assert.equal(okAtcoder.provider, 'atcoder');

  const okAoj = validateSampleSourceUrl('https://onlinejudge.u-aizu.ac.jp/courses/lesson/2/ITP1/1/ITP1_1_A');
  assert.equal(okAoj.ok, true);
  if (okAoj.ok) {
    assert.equal(okAoj.provider, 'aoj');
    assert.equal(extractAojProblemId(okAoj.url), 'ITP1_1_A');
  }

  assert.equal(validateSampleSourceUrl('http://atcoder.jp/contests/abc300/tasks/abc300_a').ok, false);
  assert.equal(validateSampleSourceUrl('https://127.0.0.1/secret').ok, false);
  assert.equal(validateSampleSourceUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateSampleSourceUrl('https://user:pass@atcoder.jp/').ok, false);
});

test('extractSamplesFromHtml parses AtCoder and Codeforces HTML sample structures', () => {
  const atcoderHtml = `
    <html><head><title>A - Same</title></head><body>
      <span class="lang-ja">
        <div class="part"><section><h3>問題文</h3><p>3つの数...</p></section></div>
        <div class="part"><section><h3>入力例 1</h3><div class="div-btn-copy"><span class="btn-copy">Copy</span></div><pre>3 2 3\n</pre></section></div>
        <div class="part"><section><h3>出力例 1</h3><div class="div-btn-copy"><span class="btn-copy">Copy</span></div><pre>2\n</pre></section></div>
      </span>
      <span class="lang-en">
        <div class="part"><section><h3>Sample Input 1</h3><pre>3 2 3\n</pre></section></div>
        <div class="part"><section><h3>Sample Output 1</h3><pre>2\n</pre></section></div>
      </span>
    </body></html>
  `;
  const acResult = extractSamplesFromHtml(atcoderHtml, { namePrefix: 'サンプル', preferLang: 'ja' });
  assert.equal(acResult.title, 'A - Same');
  assert.equal(acResult.cases.length, 1);
  assert.deepEqual(acResult.cases[0], {
    name: 'サンプル 1',
    input: '3 2 3',
    expectedOutput: '2',
  });

  const cfHtml = `
    <html><head><title>Problem - 1A - Codeforces</title></head><body>
      <div class="sample-test">
        <div class="input"><div class="title">Input</div><pre><div class="test-example-line">6 6 4</div><div class="test-example-line">1 &lt; 2</div></pre></div>
        <div class="output"><div class="title">Output</div><pre>4\n</pre></div>
      </div>
    </body></html>
  `;
  const cfResult = extractSamplesFromHtml(cfHtml, { namePrefix: 'Sample', preferLang: 'en' });
  assert.equal(cfResult.cases.length, 1);
  assert.deepEqual(cfResult.cases[0], {
    name: 'Sample 1',
    input: '6 6 4\n1 < 2',
    expectedOutput: '4',
  });
});

test('extractSamplesFromHtml runs in linear time on adversarial repeated <div class="input"> without <pre>', () => {
  const repeated = '<div class="input"><span>noise</span></div>'.repeat(15000);
  const adversarialHtml = `<html><head><title>Stress</title></head><body>${repeated}</body></html>`;
  const start = performance.now();
  const res = extractSamplesFromHtml(adversarialHtml);
  const elapsedMs = performance.now() - start;
  assert.equal(res.cases.length, 0);
  assert.ok(elapsedMs < 200, `Expected linear runtime <200ms, got ${elapsedMs.toFixed(2)}ms`);
});

