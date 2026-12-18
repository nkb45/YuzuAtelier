import type { ExtensionManifest } from './types';

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease?: string;
}

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function parseSemver(version: string): ParsedSemver | null {
  const m = version.trim().replace(/^v/i, '').match(SEMVER_RE);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4],
  };
}

export function isValidSemver(version: string): boolean {
  return parseSemver(version) !== null;
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return a.localeCompare(b);
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (pa.prerelease && !pb.prerelease) return -1;
  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && pb.prerelease) return pa.prerelease.localeCompare(pb.prerelease);
  return 0;
}

export function bumpSemver(version: string, part: 'patch' | 'minor' | 'major'): string {
  const parsed = parseSemver(version);
  if (!parsed) return '1.0.0';
  if (part === 'major') return `${parsed.major + 1}.0.0`;
  if (part === 'minor') return `${parsed.major}.${parsed.minor + 1}.0`;
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

export function satisfiesSemverRange(version: string, range: string): boolean {
  const v = parseSemver(version);
  if (!v) return false;
  const r = range.trim();
  if (!r || r === '*') return true;

  const clauses = r.split(/\s+/).filter(Boolean);
  for (const clause of clauses) {
    if (clause.startsWith('^')) {
      const base = parseSemver(clause.slice(1));
      if (!base) return false;
      if (compareSemver(version, `${base.major}.${base.minor}.${base.patch}`) < 0) return false;
      if (base.major > 0 && v.major !== base.major) return false;
      if (base.major === 0 && base.minor > 0 && (v.major !== 0 || v.minor !== base.minor)) return false;
      if (base.major === 0 && base.minor === 0 && (v.major !== 0 || v.minor !== 0 || v.patch !== base.patch)) {
        return false;
      }
      continue;
    }

    if (clause.startsWith('~')) {
      const base = parseSemver(clause.slice(1));
      if (!base) return false;
      if (compareSemver(version, `${base.major}.${base.minor}.${base.patch}`) < 0) return false;
      if (v.major !== base.major || v.minor !== base.minor) return false;
      continue;
    }

    if (clause.startsWith('>=')) {
      if (compareSemver(version, clause.slice(2)) < 0) return false;
      continue;
    }
    if (clause.startsWith('<=')) {
      if (compareSemver(version, clause.slice(2)) > 0) return false;
      continue;
    }
    if (clause.startsWith('>')) {
      if (compareSemver(version, clause.slice(1)) <= 0) return false;
      continue;
    }
    if (clause.startsWith('<')) {
      if (compareSemver(version, clause.slice(1)) >= 0) return false;
      continue;
    }
    if (clause.startsWith('=')) {
      if (compareSemver(version, clause.slice(1)) !== 0) return false;
      continue;
    }
    if (compareSemver(version, clause) !== 0) return false;
  }

  return true;
}

export interface DependencyCheckResult {
  ok: boolean;
  missing: Array<{ id: string; requiredRange: string }>;
  incompatible: Array<{ id: string; requiredRange: string; installedVersion: string }>;
  disabled: Array<{ id: string }>;
  cycles: string[][];
}

export function resolveExtensionDependencies(
  targetManifest: ExtensionManifest,
  installedMap: Map<string, { version: string; enabled: boolean; dependencies?: Record<string, string> }>
): DependencyCheckResult {
  const missing: DependencyCheckResult['missing'] = [];
  const incompatible: DependencyCheckResult['incompatible'] = [];
  const disabled: DependencyCheckResult['disabled'] = [];
  const cycles: string[][] = [];

  const deps = targetManifest.dependencies || {};
  for (const [depId, range] of Object.entries(deps)) {
    if (depId === targetManifest.id) {
      cycles.push([targetManifest.id, depId]);
      continue;
    }
    const inst = installedMap.get(depId);
    if (!inst) {
      missing.push({ id: depId, requiredRange: range });
      continue;
    }
    if (!inst.enabled) {
      disabled.push({ id: depId });
    }
    if (!satisfiesSemverRange(inst.version, range)) {
      incompatible.push({
        id: depId,
        requiredRange: range,
        installedVersion: inst.version,
      });
    }
  }

  // Detect transitive cycles via DFS
  const visiting = new Set<string>([targetManifest.id]);
  const visited = new Set<string>();
  const stack: string[] = [targetManifest.id];

  const dfs = (currentId: string, currentDeps: Record<string, string>) => {
    for (const nextId of Object.keys(currentDeps)) {
      if (visiting.has(nextId)) {
        const idx = stack.indexOf(nextId);
        cycles.push([...stack.slice(Math.max(0, idx)), nextId]);
        continue;
      }
      if (visited.has(nextId)) continue;
      const nextRec = installedMap.get(nextId);
      if (!nextRec?.dependencies) continue;
      visiting.add(nextId);
      stack.push(nextId);
      dfs(nextId, nextRec.dependencies);
      stack.pop();
      visiting.delete(nextId);
      visited.add(nextId);
    }
  };

  dfs(targetManifest.id, deps);

  return {
    ok: missing.length === 0 && incompatible.length === 0 && cycles.length === 0,
    missing,
    incompatible,
    disabled,
    cycles,
  };
}
