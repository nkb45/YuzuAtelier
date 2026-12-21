import { extractCodeOnlyBlock } from './templates';
import type { InstalledExtensionRecord } from './types';

/**
 * Extracts executable JS from a plugin entry file (preserving @yuzu-code-only blocks
 * and stripping declarative widgetSchema/pluginWorkflow export blocks).
 */
export function extractRunnablePluginScript(entryJs: string): string {
  if (!entryJs || !entryJs.trim()) return '';
  const codeOnly = extractCodeOnlyBlock(entryJs);
  if (codeOnly && codeOnly.trim()) return codeOnly.trim();
  const stripped = entryJs
    .replace(/export\s+const\s+widgetSchema\s*=\s*\{[\s\S]*?\n\};\s*/g, '')
    .replace(/export\s+const\s+pluginWorkflow\s*=\s*\{[\s\S]*?\n\};\s*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .trim();
  return stripped;
}

export function hasRunnablePluginCode(ext: Pick<InstalledExtensionRecord, 'kind' | 'manifest' | 'files'>): boolean {
  if (ext.kind !== 'plugin') return false;
  const entryPath = ext.manifest?.entry;
  if (!entryPath) return false;
  const content = ext.files?.[entryPath]?.content || '';
  return extractRunnablePluginScript(content).length > 0;
}

export function extractPluginCommandIds(entryJs: string): string[] {
  const script = extractRunnablePluginScript(entryJs);
  if (!script) return [];
  const ids = new Set<string>();
  const re = /yuzu\s*\.\s*command\s*\.\s*register\s*\(\s*['"`]([^'"`]+)['"`]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(script)) !== null) {
    const id = m[1]?.trim();
    if (id) ids.add(id);
  }
  return Array.from(ids);
}
