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

/* ------------------------------------------------------------------ */
/* URL Validation & Competitive Judge HTML Sample Extraction          */
/* ------------------------------------------------------------------ */

export type SampleProvider = 'atcoder' | 'aoj' | 'yukicoder' | 'codeforces';

const ALLOWED_SAMPLE_HOSTS: Record<string, SampleProvider> = {
  'atcoder.jp': 'atcoder',
  'yukicoder.me': 'yukicoder',
  'onlinejudge.u-aizu.ac.jp': 'aoj',
  'judgeapi.u-aizu.ac.jp': 'aoj',
  'codeforces.com': 'codeforces',
  'www.codeforces.com': 'codeforces',
};

export function validateSampleSourceUrl(
  rawUrl: string
): { ok: true; url: URL; provider: SampleProvider } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    return { ok: false, error: 'Please enter a valid problem URL (max 512 characters).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include https:// at the start.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only HTTPS problem URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  const provider = ALLOWED_SAMPLE_HOSTS[host];
  if (!provider) {
    return {
      ok: false,
      error:
        'Supported URL hosts: atcoder.jp, onlinejudge.u-aizu.ac.jp, yukicoder.me, codeforces.com.',
    };
  }

  return { ok: true, url: parsed, provider };
}

export function extractAojProblemId(url: URL): string | null {
  // Supports URLs like:
  // https://onlinejudge.u-aizu.ac.jp/courses/lesson/2/ITP1/1/ITP1_1_A
  // https://onlinejudge.u-aizu.ac.jp/problems/ITP1_1_A
  // https://onlinejudge.u-aizu.ac.jp/challenges/sources/ICPC/Prelim/1616
  const segments = url.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;
  const candidate = segments[segments.length - 1];
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(candidate)) return null;
  return candidate;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

export function htmlFragmentToPlainText(fragment: string): string {
  const withLineBreaks = fragment
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(withLineBreaks).replace(/\r\n?/g, '\n');
}

export function extractSamplesFromHtml(
  html: string,
  options?: { namePrefix?: string; preferLang?: 'ja' | 'en' }
): { title?: string; cases: ParsedSampleCase[] } {
  const namePrefix = options?.namePrefix || 'Sample';
  const preferFirstIndexed = options?.preferLang === 'ja';

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? htmlFragmentToPlainText(titleMatch[1]).replace(/\s+/g, ' ').trim() : undefined;

  const extractedSections: Array<{ role: 'input' | 'output'; index?: number; lines: string[] }> = [];

  // 1) Codeforces style: <div class="input|output">...<pre>...</pre></div> (linear O(N) scan)
  const divTagPattern = /<div\b([^>]*)>/gi;
  const cfMarkers: Array<{ role: 'input' | 'output'; tagStart: number; tagEnd: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = divTagPattern.exec(html)) !== null) {
    const attrs = match[1];
    const classMatch = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const classVal = classMatch ? (classMatch[1] ?? classMatch[2] ?? '') : '';
    const roleMatch = /\b(input|output)\b/i.exec(classVal);
    if (roleMatch) {
      cfMarkers.push({
        role: roleMatch[1].toLowerCase() === 'input' ? 'input' : 'output',
        tagStart: match.index,
        tagEnd: match.index + match[0].length,
      });
    }
  }

  for (let i = 0; i < cfMarkers.length; i += 1) {
    const marker = cfMarkers[i];
    const nextStart = i + 1 < cfMarkers.length ? cfMarkers[i + 1].tagStart : html.length;
    const windowEnd = Math.min(nextStart, marker.tagEnd + 65536);
    const slice = html.slice(marker.tagEnd, windowEnd);
    const preOpenMatch = /<pre(?:\s[^>]*)?>/i.exec(slice);
    if (!preOpenMatch) continue;
    const contentStart = preOpenMatch.index + preOpenMatch[0].length;
    const closeRel = slice.slice(contentStart).search(/<\/pre>/i);
    if (closeRel === -1) continue;
    const content = htmlFragmentToPlainText(slice.slice(contentStart, contentStart + closeRel));
    extractedSections.push({ role: marker.role, lines: content.split('\n') });
  }

  if (extractedSections.length > 0) {
    return {
      title,
      cases: pairExtractedSections(extractedSections, namePrefix, preferFirstIndexed),
    };
  }

  // 2) AtCoder / yukicoder section & heading-before-pre pattern (linear O(N) bounded scan):
  //    Match <h1..h6> or <div class="title"> or <span class="sample_title"> followed by <pre>...</pre>
  //    without skipping over another heading in between.
  const headingOpenPattern = /<(h[1-6]|div|span)\b([^>]*)>/gi;
  const headings: Array<{ text: string; endIndex: number }> = [];
  while ((match = headingOpenPattern.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    let isHeading = tag.startsWith('h');
    if (!isHeading) {
      const classMatch = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const classVal = classMatch ? (classMatch[1] ?? classMatch[2] ?? '') : '';
      if (tag === 'div') {
        isHeading = /\btitle\b/i.test(classVal);
      } else if (tag === 'span') {
        isHeading = /sample_title/i.test(classVal);
      }
    }
    if (!isHeading) continue;

    const openEnd = match.index + match[0].length;
    const closeSlice = html.slice(openEnd, openEnd + 512);
    const closePattern = new RegExp(`</${tag}\\s*>`, 'i');
    const closeMatch = closePattern.exec(closeSlice);
    if (!closeMatch) continue;

    const headingText = htmlFragmentToPlainText(closeSlice.slice(0, closeMatch.index))
      .replace(/\s+/g, ' ')
      .trim();
    if (headingText) {
      headings.push({ text: headingText, endIndex: openEnd + closeMatch.index + closeMatch[0].length });
    }
  }

  for (let i = 0; i < headings.length; i += 1) {
    const h = headings[i];
    const headerMatch = matchSectionHeader(h.text);
    if (!headerMatch) continue;

    const searchLimit =
      i + 1 < headings.length ? Math.min(headings[i + 1].endIndex, h.endIndex + 2500) : h.endIndex + 2500;
    const windowSlice = html.slice(h.endIndex, searchLimit);
    const preOpenMatch = /<pre(?:\s[^>]*)?>/i.exec(windowSlice);
    if (!preOpenMatch) continue;
    const preStart = preOpenMatch.index + preOpenMatch[0].length;
    const preCloseRel = windowSlice.slice(preStart).search(/<\/pre>/i);
    if (preCloseRel === -1) continue;

    const content = htmlFragmentToPlainText(windowSlice.slice(preStart, preStart + preCloseRel));
    extractedSections.push({
      role: headerMatch.role,
      index: headerMatch.index,
      lines: content.split('\n'),
    });
  }

  return {
    title,
    cases: pairExtractedSections(extractedSections, namePrefix, preferFirstIndexed),
  };
}

export function formatSamplesToRawText(cases: ParsedSampleCase[], lang: 'en' | 'ja'): string {
  return cases
    .map((c, i) => {
      const idx = i + 1;
      const inHeader = lang === 'ja' ? `入力例 ${idx}` : `Sample Input ${idx}`;
      const outHeader = lang === 'ja' ? `出力例 ${idx}` : `Sample Output ${idx}`;
      return `${inHeader}\n${c.input}\n\n${outHeader}\n${c.expectedOutput}`;
    })
    .join('\n\n');
}
