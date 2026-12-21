export interface ParsedSampleCase {
  name: string;
  input: string;
  expectedOutput: string;
}

function toHalfWidthDigits(text: string): string {
  return text.replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

function cleanBlockLines(lines: string[]): string {
  const copyLines = [...lines];
  while (copyLines.length > 0 && /^(copy|コピー|copy to clipboard)$/i.test(copyLines[0].trim())) {
    copyLines.shift();
  }
  while (copyLines.length > 0 && copyLines[0].trim() === '') {
    copyLines.shift();
  }
  while (copyLines.length > 0 && copyLines[copyLines.length - 1].trim() === '') {
    copyLines.pop();
  }
  return copyLines.join('\n');
}

interface SectionHeaderMatch {
  role: 'input' | 'output';
  index?: number;
}

function matchSectionHeader(rawLine: string): SectionHeaderMatch | null {
  const line = toHalfWidthDigits(rawLine.trim())
    .replace(/[:：]+$/, '')
    .trim();
  if (!line) return null;

  // Strip trailing "Copy" / "コピー" appended on same line (e.g. "入力例 1 Copy")
  const normalized = line.replace(/\s+(?:copy|コピー)$/i, '').trim();

  // AtCoder / yukicoder / Japanese variants: 入力例 1, サンプル1 入力, 入力 1, テスト入力 1
  let m = /^(?:(?:サンプル|テスト)\s*(\d*)\s*)?入力(?:例)?\s*(\d+)?$/i.exec(normalized);
  if (m) {
    const idx = m[2] || m[1];
    return { role: 'input', index: idx ? Number(idx) : undefined };
  }

  // Output Japanese variants: 出力例 1, サンプル1 出力, 出力 1, 想定出力 1
  m = /^(?:(?:サンプル|想定|期待)\s*(\d*)\s*)?出力(?:例)?\s*(\d+)?$/i.exec(normalized);
  if (m) {
    const idx = m[2] || m[1];
    return { role: 'output', index: idx ? Number(idx) : undefined };
  }

  // English variants: Sample Input 1, Example Input 1, Input 1, Input
  m = /^(?:(?:sample|example|test)\s+)?input(?:\s*(?:#|case)?\s*(\d+))?$/i.exec(normalized);
  if (m) {
    return { role: 'input', index: m[1] ? Number(m[1]) : undefined };
  }

  // English output variants: Sample Output 1, Expected Output 1, Output 1, Output
  m = /^(?:(?:sample|example|expected|test)\s+)?output(?:\s*(?:#|case)?\s*(\d+))?$/i.exec(normalized);
  if (m) {
    return { role: 'output', index: m[1] ? Number(m[1]) : undefined };
  }

  return null;
}

function isIgnorableNoiseLine(rawLine: string): boolean {
  const t = rawLine.trim();
  return /^(?:example|examples|sample|samples|サンプル|例)\s*\d*[:：]?$/i.test(toHalfWidthDigits(t));
}

function pairExtractedSections(
  sections: Array<{ role: 'input' | 'output'; index?: number; lines: string[] }>,
  namePrefix: string,
  preferFirstIndexed = false
): ParsedSampleCase[] {
  const cases: ParsedSampleCase[] = [];
  const byExplicitIndex = new Map<number, { input?: string; output?: string }>();
  let sequentialCounter = 0;

  for (const sec of sections) {
    const content = cleanBlockLines(sec.lines);
    if (sec.index !== undefined) {
      const entry = byExplicitIndex.get(sec.index) || {};
      if (sec.role === 'input') {
        if (!preferFirstIndexed || entry.input === undefined) entry.input = content;
      } else {
        if (!preferFirstIndexed || entry.output === undefined) entry.output = content;
      }
      byExplicitIndex.set(sec.index, entry);
    } else {
      if (sec.role === 'input') {
        sequentialCounter += 1;
        cases.push({
          name: `${namePrefix} ${sequentialCounter}`,
          input: content,
          expectedOutput: '',
        });
      } else {
        const target = [...cases].reverse().find((c) => c.expectedOutput === '');
        if (target) {
          target.expectedOutput = content;
        } else {
          sequentialCounter += 1;
          cases.push({
            name: `${namePrefix} ${sequentialCounter}`,
            input: '',
            expectedOutput: content,
          });
        }
      }
    }
  }

  if (byExplicitIndex.size > 0) {
    const ordered = Array.from(byExplicitIndex.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([idx, data]) => ({
        name: `${namePrefix} ${idx}`,
        input: data.input ?? '',
        expectedOutput: data.output ?? '',
      }));
    return [...ordered, ...cases];
  }

  return cases;
}

export function parseSampleTestCases(rawText: string, namePrefix = 'Sample'): ParsedSampleCase[] {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  if (!normalized.trim()) return [];

  const lines = normalized.split('\n');
  const sections: Array<{ role: 'input' | 'output'; index?: number; lines: string[] }> = [];
  let current: { role: 'input' | 'output'; index?: number; lines: string[] } | null = null;

  for (const line of lines) {
    const header = matchSectionHeader(line);
    if (header) {
      if (current) {
        sections.push(current);
      }
      current = { role: header.role, index: header.index, lines: [] };
      continue;
    }

    if (current) {
      if (
        isIgnorableNoiseLine(line) &&
        current.lines.length > 0 &&
        current.lines[current.lines.length - 1].trim() === ''
      ) {
        continue;
      }
      current.lines.push(line);
    }
  }
  if (current) {
    sections.push(current);
  }

  if (sections.length > 0) {
    return pairExtractedSections(sections, namePrefix);
  }

  const dividerBlocks = normalized
    .split(/^\s*[-=]{3,}\s*$/m)
    .map((block) => cleanBlockLines(block.split('\n')))
    .filter((block) => block.length > 0);

  if (dividerBlocks.length > 1) {
    return dividerBlocks.map((block, idx) => ({
      name: `${namePrefix} ${idx + 1}`,
      input: block,
      expectedOutput: '',
    }));
  }

  const single = cleanBlockLines(lines);
  if (!single) return [];
  return [
    {
      name: `${namePrefix} 1`,
      input: single,
      expectedOutput: '',
    },
  ];
}

