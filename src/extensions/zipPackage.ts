import type {
  ExtensionDevProject,
  ExtensionFileEntry,
  ExtensionManifest,
  PluginWorkflowDocument,
  ThemeStudioDocument,
  VisualBuilderDocument,
} from './types';
import { validateExtensionManifest } from './validator';

export const ZIP_MAX_FILES = 80;
export const ZIP_MAX_SINGLE_FILE_BYTES = 2 * 1024 * 1024;
export const ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES = 8 * 1024 * 1024;

// Precomputed IEEE 802.3 CRC-32 table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

export function isSafeArchivePath(rawPath: string): boolean {
  if (!rawPath || typeof rawPath !== 'string') return false;
  if (rawPath.includes('\0') || rawPath.includes('\\')) return false;
  if (rawPath.startsWith('/') || rawPath.startsWith('~')) return false;
  if (/^[a-zA-Z]:/.test(rawPath)) return false;
  const parts = rawPath.split('/');
  if (parts.some((seg) => seg === '' || seg === '.' || seg === '..')) return false;
  return rawPath.length <= 240;
}

export interface ZipInputEntry {
  path: string;
  content: string | Uint8Array;
}

/**
 * Encodes files into a standard PKZIP archive (STORE method 0, compatible with macOS/Windows/Linux unzip & Node/Browser).
 */
export function encodeZipArchive(entries: ZipInputEntry[]): Uint8Array {
  const normalized: Array<{ nameBytes: Uint8Array; dataBytes: Uint8Array; crc: number }> = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    if (!isSafeArchivePath(entry.path)) {
      throw new Error(`Unsafe archive path rejected: "${entry.path}"`);
    }
    if (seen.has(entry.path)) {
      throw new Error(`Duplicate archive entry path: "${entry.path}"`);
    }
    seen.add(entry.path);
    const dataBytes =
      typeof entry.content === 'string' ? textEncoder.encode(entry.content) : entry.content;
    if (dataBytes.length > ZIP_MAX_SINGLE_FILE_BYTES) {
      throw new Error(`File "${entry.path}" exceeds 2 MB ZIP limit.`);
    }
    normalized.push({
      nameBytes: textEncoder.encode(entry.path),
      dataBytes,
      crc: crc32(dataBytes),
    });
  }

  if (normalized.length > ZIP_MAX_FILES) {
    throw new Error(`Archive exceeds maximum of ${ZIP_MAX_FILES} files.`);
  }

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const item of normalized) {
    const localHeader = new Uint8Array(30 + item.nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 = STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, item.crc, true);
    lv.setUint32(18, item.dataBytes.length, true); // Compressed size
    lv.setUint32(22, item.dataBytes.length, true); // Uncompressed size
    lv.setUint16(26, item.nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field len
    localHeader.set(item.nameBytes, 30);

    const centralHeader = new Uint8Array(46 + item.nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory header signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, item.crc, true);
    cv.setUint32(20, item.dataBytes.length, true);
    cv.setUint32(24, item.dataBytes.length, true);
    cv.setUint16(28, item.nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(item.nameBytes, 46);

    localParts.push(localHeader, item.dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + item.dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, normalized.length, true);
  ev.setUint16(10, normalized.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalBytes = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Deflate-compressed ZIP entries require browser DecompressionStream support.');
  }
  const ab = compressed.buffer.slice(compressed.byteOffset, compressed.byteOffset + compressed.byteLength) as ArrayBuffer;
  const stream = new Blob([ab]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const response = new Response(stream);
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Hardened ZIP decoder verifying EOCD, Central Directory, CRC32, path traversal, file counts, and uncompressed size limits.
 */
export async function decodeZipArchive(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  if (bytes.length < 22) {
    throw new Error('Invalid ZIP file: archive is too small.');
  }
  if (bytes.length > ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES * 2) {
    throw new Error('ZIP archive exceeds maximum allowed upload size.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Search backward for End of Central Directory signature 0x06054b50
  const minSearch = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP file: missing End of Central Directory header.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries > ZIP_MAX_FILES) {
    throw new Error(`ZIP archive contains too many entries (${totalEntries} > ${ZIP_MAX_FILES}).`);
  }
  if (cdOffset + cdSize > eocdOffset) {
    throw new Error('Corrupt ZIP file: Central Directory extends past archive bounds.');
  }

  const files = new Map<string, Uint8Array>();
  let totalUncompressed = 0;
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > cdOffset + cdSize) {
      throw new Error('Corrupt ZIP file: truncated Central Directory entry.');
    }
    const sig = view.getUint32(pos, true);
    if (sig !== 0x02014b50) {
      throw new Error('Corrupt ZIP file: invalid Central Directory signature.');
    }

    const method = view.getUint16(pos + 10, true);
    const expectedCrc = view.getUint32(pos + 16, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);

    const nameBytes = bytes.subarray(pos + 46, pos + 46 + nameLen);
    const rawName = textDecoder.decode(nameBytes);
    pos += 46 + nameLen + extraLen + commentLen;

    // Skip directory markers safely
    if (rawName.endsWith('/')) {
      const dirCheck = rawName.slice(0, -1);
      if (dirCheck && !isSafeArchivePath(dirCheck)) {
        throw new Error(`Unsafe directory path in ZIP rejected: "${rawName}"`);
      }
      continue;
    }

    if (!isSafeArchivePath(rawName)) {
      throw new Error(`Unsafe path traversal entry rejected: "${rawName}"`);
    }
    if (files.has(rawName)) {
      throw new Error(`Duplicate ZIP entry rejected: "${rawName}"`);
    }
    if (uncompressedSize > ZIP_MAX_SINGLE_FILE_BYTES || compressedSize > ZIP_MAX_SINGLE_FILE_BYTES) {
      throw new Error(`Entry "${rawName}" exceeds 2 MB individual file limit.`);
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('ZIP uncompressed payload exceeds 8 MB safety limit.');
    }

    if (localHeaderOffset + 30 > cdOffset) {
      throw new Error(`Corrupt local header offset for "${rawName}".`);
    }
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
      throw new Error(`Invalid local file signature for "${rawName}".`);
    }

    const lNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > cdOffset) {
      throw new Error(`Entry "${rawName}" data exceeds archive bounds.`);
    }

    const rawSlice = bytes.subarray(dataStart, dataEnd);
    let contentBytes: Uint8Array;
    if (method === 0) {
      contentBytes = rawSlice.slice();
    } else if (method === 8) {
      contentBytes = await inflateRawBytes(rawSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for "${rawName}".`);
    }

    if (contentBytes.length !== uncompressedSize) {
      throw new Error(`Size mismatch in ZIP entry "${rawName}".`);
    }
    if (crc32(contentBytes) !== expectedCrc) {
      throw new Error(`CRC-32 checksum mismatch in ZIP entry "${rawName}".`);
    }

    files.set(rawName, contentBytes);
  }

  return files;
}

function inferLanguage(path: string): ExtensionFileEntry['language'] {
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.md')) return 'markdown';
  if (path.endsWith('.ts') || path.endsWith('.tsx')) return 'typescript';
  return 'javascript';
}

export function buildExtensionZipPackage(
  project: Pick<ExtensionDevProject, 'manifest' | 'files' | 'visualWidget' | 'pluginWorkflow' | 'themeDoc'>
): Uint8Array {
  const entries: ZipInputEntry[] = [];
  const manifestJson = JSON.stringify(project.manifest, null, 2);
  entries.push({ path: 'manifest.json', content: manifestJson });

  const fileEntries = Object.values(project.files);
  for (const file of fileEntries) {
    if (file.path === 'manifest.json') continue;
    entries.push({ path: file.path, content: file.content });
  }

  if (project.visualWidget && !project.files['visual-widget.json']) {
    entries.push({ path: 'visual-widget.json', content: JSON.stringify(project.visualWidget, null, 2) });
  }
  if (project.pluginWorkflow && !project.files['plugin-workflow.json']) {
    entries.push({ path: 'plugin-workflow.json', content: JSON.stringify(project.pluginWorkflow, null, 2) });
  }
  if (project.themeDoc && !project.files['theme-tokens.json']) {
    entries.push({ path: 'theme-tokens.json', content: JSON.stringify(project.themeDoc, null, 2) });
  }

  return encodeZipArchive(entries);
}

export interface ImportedExtensionPackage {
  manifest: ExtensionManifest;
  files: Record<string, ExtensionFileEntry>;
  visualWidget?: VisualBuilderDocument;
  pluginWorkflow?: PluginWorkflowDocument;
  themeDoc?: ThemeStudioDocument;
}

export async function importExtensionZipPackage(bytes: Uint8Array): Promise<ImportedExtensionPackage> {
  const rawMap = await decodeZipArchive(bytes);
  const manifestRaw = rawMap.get('manifest.json');
  if (!manifestRaw) {
    throw new Error('Extension package is missing required manifest.json at archive root.');
  }

  let parsedManifest: unknown;
  try {
    parsedManifest = JSON.parse(textDecoder.decode(manifestRaw));
  } catch {
    throw new Error('manifest.json is not valid JSON.');
  }

  const manifestIssues = validateExtensionManifest(parsedManifest as ExtensionManifest);
  const blocking = manifestIssues.find((i) => i.severity === 'critical' || i.severity === 'error');
  if (blocking) {
    throw new Error(`Invalid manifest.json: ${blocking.message}`);
  }
  const manifest = parsedManifest as ExtensionManifest;

  const now = Date.now();
  const files: Record<string, ExtensionFileEntry> = {};
  for (const [path, contentBytes] of rawMap.entries()) {
    files[path] = {
      path,
      content: textDecoder.decode(contentBytes),
      language: inferLanguage(path),
      updatedAt: now,
    };
  }

  if (!files[manifest.entry]) {
    throw new Error(`Declared entry file "${manifest.entry}" was not found inside the ZIP package.`);
  }

  let visualWidget: VisualBuilderDocument | undefined;
  if (files['visual-widget.json']) {
    try {
      const vw = JSON.parse(files['visual-widget.json'].content) as VisualBuilderDocument;
      if (vw && Array.isArray(vw.nodes)) visualWidget = vw;
    } catch {
      // Ignore optional malformed visual doc if entry JS exists
    }
  }

  let pluginWorkflow: PluginWorkflowDocument | undefined;
  if (files['plugin-workflow.json']) {
    try {
      const pw = JSON.parse(files['plugin-workflow.json'].content) as PluginWorkflowDocument;
      if (pw && Array.isArray(pw.nodes) && Array.isArray(pw.edges)) pluginWorkflow = pw;
    } catch {
      // Ignore optional malformed workflow doc
    }
  }

  let themeDoc: ThemeStudioDocument | undefined;
  if (files['theme-tokens.json']) {
    try {
      const td = JSON.parse(files['theme-tokens.json'].content) as ThemeStudioDocument;
      if (td && td.colors) themeDoc = td;
    } catch {
      // Ignore optional malformed theme tokens doc
    }
  }

  return {
    manifest,
    files,
    visualWidget,
    pluginWorkflow,
    themeDoc,
  };
}
