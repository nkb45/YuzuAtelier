import { compareSemver, resolveExtensionDependencies } from './semver';
import {
  DEFAULT_DEVELOPER_SETTINGS,
  DeveloperHubSettings,
  ExtensionDevProject,
  ExtensionPermissionId,
  ExtensionPermissionRecord,
  ExtensionRuntimeLog,
  ExtensionVersionRecord,
  InstalledExtensionRecord,
} from './types';
import { validateExtensionProject } from './validator';

const EXT_DB_NAME = 'yuzucode_extensions_db';
const EXT_DB_VERSION = 1;

const STORES = {
  devProjects: 'dev_projects',
  installed: 'installed_extensions',
  permissions: 'extension_permissions',
  versions: 'extension_versions',
  storage: 'extension_storage',
  logs: 'runtime_logs',
  devSettings: 'dev_settings',
} as const;

interface ExtensionStorageEntry {
  id: string; // `${extensionId}::${key}`
  extensionId: string;
  key: string;
  value: unknown;
  updatedAt: number;
}

// In-memory fallback for non-browser unit testing environments
const memoryStores = new Map<string, Map<string, unknown>>();
function getMemStore(storeName: string): Map<string, unknown> {
  let m = memoryStores.get(storeName);
  if (!m) {
    m = new Map();
    memoryStores.set(storeName, m);
  }
  return m;
}

function emitExtensionChanged(reason: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('yuzu-extensions-changed', { detail: { reason } }));
  }
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openExtDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(EXT_DB_NAME, EXT_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.devProjects)) {
        db.createObjectStore(STORES.devProjects, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.installed)) {
        db.createObjectStore(STORES.installed, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.permissions)) {
        db.createObjectStore(STORES.permissions, { keyPath: 'extensionId' });
      }
      if (!db.objectStoreNames.contains(STORES.versions)) {
        const vs = db.createObjectStore(STORES.versions, { keyPath: 'id' });
        vs.createIndex('byExtensionId', 'extensionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.storage)) {
        const ss = db.createObjectStore(STORES.storage, { keyPath: 'id' });
        ss.createIndex('byExtensionId', 'extensionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.logs)) {
        const ls = db.createObjectStore(STORES.logs, { keyPath: 'id' });
        ls.createIndex('byExtensionId', 'extensionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.devSettings)) {
        db.createObjectStore(STORES.devSettings, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  if (!hasIndexedDb()) {
    return Array.from(getMemStore(storeName).values()) as T[];
  }
  const db = await openExtDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  if (!hasIndexedDb()) {
    return (getMemStore(storeName).get(key) as T) ?? null;
  }
  const db = await openExtDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  if (!hasIndexedDb()) {
    const key =
      (value as { id?: string; extensionId?: string }).id ||
      (value as { extensionId?: string }).extensionId ||
      'item';
    getMemStore(storeName).set(key, structuredClone(value));
    return;
  }
  const db = await openExtDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  if (!hasIndexedDb()) {
    getMemStore(storeName).delete(key);
    return;
  }
  const db = await openExtDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function resetMemoryExtensionDbForTests(): void {
  memoryStores.clear();
}

/* ------------------------------------------------------------------ */
/* Developer Projects                                                 */
/* ------------------------------------------------------------------ */

export async function listDevProjects(): Promise<ExtensionDevProject[]> {
  const rows = await idbGetAll<ExtensionDevProject>(STORES.devProjects);
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getDevProject(id: string): Promise<ExtensionDevProject | null> {
  return idbGet<ExtensionDevProject>(STORES.devProjects, id);
}

export async function saveDevProject(project: ExtensionDevProject): Promise<ExtensionDevProject> {
  const updated: ExtensionDevProject = {
    ...project,
    updatedAt: Date.now(),
  };
  await idbPut(STORES.devProjects, updated);
  emitExtensionChanged('dev-project-saved');
  return updated;
}

export async function deleteDevProject(id: string): Promise<void> {
  await idbDelete(STORES.devProjects, id);
  emitExtensionChanged('dev-project-deleted');
}

/* ------------------------------------------------------------------ */
/* Developer Hub Settings                                             */
/* ------------------------------------------------------------------ */

export async function loadDeveloperSettings(): Promise<DeveloperHubSettings> {
  const stored = await idbGet<{ id: string } & DeveloperHubSettings>(STORES.devSettings, 'global');
  if (!stored) return { ...DEFAULT_DEVELOPER_SETTINGS };
  return {
    ...DEFAULT_DEVELOPER_SETTINGS,
    ...stored,
  };
}

export async function saveDeveloperSettings(next: DeveloperHubSettings): Promise<void> {
  await idbPut(STORES.devSettings, { id: 'global', ...next });
  emitExtensionChanged('dev-settings-saved');
}

/* ------------------------------------------------------------------ */
/* Permissions                                                        */
/* ------------------------------------------------------------------ */

export async function listExtensionPermissions(): Promise<ExtensionPermissionRecord[]> {
  return idbGetAll<ExtensionPermissionRecord>(STORES.permissions);
}

export async function getExtensionPermissions(extensionId: string): Promise<ExtensionPermissionRecord | null> {
  return idbGet<ExtensionPermissionRecord>(STORES.permissions, extensionId);
}

export async function setExtensionPermissions(
  extensionId: string,
  granted: ExtensionPermissionId[],
  denied: ExtensionPermissionId[] = []
): Promise<ExtensionPermissionRecord> {
  const record: ExtensionPermissionRecord = {
    extensionId,
    granted: Array.from(new Set(granted)),
    denied: Array.from(new Set(denied)),
    updatedAt: Date.now(),
  };
  await idbPut(STORES.permissions, record);
  emitExtensionChanged('permissions-updated');
  return record;
}

/* ------------------------------------------------------------------ */
/* Installed Extensions, Updates, Rollback & Uninstall                */
/* ------------------------------------------------------------------ */

export async function listInstalledExtensions(): Promise<InstalledExtensionRecord[]> {
  const all = await idbGetAll<InstalledExtensionRecord>(STORES.installed);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getInstalledExtension(extensionId: string): Promise<InstalledExtensionRecord | null> {
  return idbGet<InstalledExtensionRecord>(STORES.installed, extensionId);
}

export async function listExtensionVersions(extensionId?: string): Promise<ExtensionVersionRecord[]> {
  const all = await idbGetAll<ExtensionVersionRecord>(STORES.versions);
  const filtered = extensionId ? all.filter((v) => v.extensionId === extensionId) : all;
  return filtered.sort((a, b) => {
    const sem = compareSemver(b.version, a.version);
    return sem !== 0 ? sem : b.createdAt - a.createdAt;
  });
}

export async function recordExtensionVersionSnapshot(
  ext: Pick<InstalledExtensionRecord, 'id' | 'manifest' | 'files' | 'visualWidget' | 'pluginWorkflow' | 'themeDoc'>,
  changelog = ''
): Promise<ExtensionVersionRecord> {
  const versionId = `${ext.id}@${ext.manifest.version}`;
  const rec: ExtensionVersionRecord = {
    id: versionId,
    extensionId: ext.id,
    version: ext.manifest.version,
    changelog: changelog || ext.manifest.changelog || `Version ${ext.manifest.version}`,
    manifest: structuredClone(ext.manifest),
    files: structuredClone(ext.files),
    visualWidget: ext.visualWidget ? structuredClone(ext.visualWidget) : undefined,
    pluginWorkflow: ext.pluginWorkflow ? structuredClone(ext.pluginWorkflow) : undefined,
    themeDoc: ext.themeDoc ? structuredClone(ext.themeDoc) : undefined,
    createdAt: Date.now(),
  };
  await idbPut(STORES.versions, rec);
  return rec;
}

export async function installExtensionPackage(
  payload: {
    manifest: InstalledExtensionRecord['manifest'];
    files: InstalledExtensionRecord['files'];
    visualWidget?: InstalledExtensionRecord['visualWidget'];
    pluginWorkflow?: InstalledExtensionRecord['pluginWorkflow'];
    themeDoc?: InstalledExtensionRecord['themeDoc'];
    source: InstalledExtensionRecord['source'];
    sourcePublishedId?: string;
    grantedPermissions?: ExtensionPermissionId[];
  }
): Promise<InstalledExtensionRecord> {
  const existingAll = await listInstalledExtensions();
  const installedMap = new Map(
    existingAll
      .filter((e) => e.id !== payload.manifest.id)
      .map((e) => [
        e.id,
        {
          version: e.installedVersion,
          enabled: e.enabled,
          dependencies: e.manifest.dependencies,
        },
      ])
  );

  const report = validateExtensionProject(
    {
      manifest: payload.manifest,
      files: payload.files,
      visualWidget: payload.visualWidget,
      pluginWorkflow: payload.pluginWorkflow,
      themeDoc: payload.themeDoc,
    },
    installedMap
  );

  if (!report.canInstall) {
    const firstErr = report.issues.find((i) => i.severity === 'critical' || i.severity === 'error');
    throw new Error(firstErr?.message || 'Extension failed pre-install validation.');
  }

  const depCheck = resolveExtensionDependencies(payload.manifest, installedMap);
  if (!depCheck.ok) {
    if (depCheck.missing.length > 0) {
      throw new Error(
        `Missing dependencies: ${depCheck.missing.map((d) => `${d.id} (${d.requiredRange})`).join(', ')}`
      );
    }
    if (depCheck.incompatible.length > 0) {
      throw new Error(
        `Incompatible dependency versions: ${depCheck.incompatible
          .map((d) => `${d.id} requires ${d.requiredRange} (installed ${d.installedVersion})`)
          .join(', ')}`
      );
    }
    if (depCheck.cycles.length > 0) {
      throw new Error(`Circular dependency detected: ${depCheck.cycles[0].join(' -> ')}`);
    }
  }

  const existing = await getInstalledExtension(payload.manifest.id);
  const now = Date.now();

  const record: InstalledExtensionRecord = {
    id: payload.manifest.id,
    kind: payload.manifest.kind,
    manifest: structuredClone(payload.manifest),
    files: structuredClone(payload.files),
    visualWidget: payload.visualWidget ? structuredClone(payload.visualWidget) : undefined,
    pluginWorkflow: payload.pluginWorkflow ? structuredClone(payload.pluginWorkflow) : undefined,
    themeDoc: payload.themeDoc ? structuredClone(payload.themeDoc) : undefined,
    enabled: existing ? existing.enabled : true,
    source: payload.source,
    installedVersion: payload.manifest.version,
    latestAvailableVersion: payload.manifest.version,
    installedAt: existing ? existing.installedAt : now,
    updatedAt: now,
    sourcePublishedId: payload.sourcePublishedId ?? existing?.sourcePublishedId,
    authorHandle: payload.manifest.authorHandle ?? existing?.authorHandle,
    authorUid: payload.manifest.authorUid ?? existing?.authorUid,
  };

  await idbPut(STORES.installed, record);
  await recordExtensionVersionSnapshot(record);

  // Save granted permissions (only requested permissions)
  const requested = payload.manifest.permissions || [];
  const existingPerms = await getExtensionPermissions(record.id);
  const grantedList: ExtensionPermissionId[] = payload.grantedPermissions
    ? payload.grantedPermissions.filter((p) => requested.includes(p))
    : existingPerms
    ? existingPerms.granted.filter((p) => requested.includes(p))
    : [...requested];
  const deniedList = requested.filter((p) => !grantedList.includes(p));
  await setExtensionPermissions(record.id, grantedList, deniedList);

  emitExtensionChanged('extension-installed');
  return record;
}

export async function setExtensionEnabled(extensionId: string, enabled: boolean): Promise<InstalledExtensionRecord | null> {
  const existing = await getInstalledExtension(extensionId);
  if (!existing) return null;
  const next: InstalledExtensionRecord = {
    ...existing,
    enabled,
    updatedAt: Date.now(),
  };
  await idbPut(STORES.installed, next);
  emitExtensionChanged(enabled ? 'extension-enabled' : 'extension-disabled');
  return next;
}

export async function rollbackInstalledExtension(
  extensionId: string,
  targetVersion: string
): Promise<InstalledExtensionRecord> {
  const versionId = `${extensionId}@${targetVersion}`;
  const snapshot = await idbGet<ExtensionVersionRecord>(STORES.versions, versionId);
  if (!snapshot) {
    throw new Error(`Version snapshot ${targetVersion} for "${extensionId}" was not found.`);
  }
  const current = await getInstalledExtension(extensionId);
  const next: InstalledExtensionRecord = {
    id: extensionId,
    kind: snapshot.manifest.kind,
    manifest: structuredClone(snapshot.manifest),
    files: structuredClone(snapshot.files),
    visualWidget: snapshot.visualWidget ? structuredClone(snapshot.visualWidget) : undefined,
    pluginWorkflow: snapshot.pluginWorkflow ? structuredClone(snapshot.pluginWorkflow) : undefined,
    themeDoc: snapshot.themeDoc ? structuredClone(snapshot.themeDoc) : undefined,
    enabled: current ? current.enabled : true,
    source: current?.source || 'local-dev',
    installedVersion: snapshot.version,
    latestAvailableVersion: current?.latestAvailableVersion,
    installedAt: current?.installedAt || Date.now(),
    updatedAt: Date.now(),
    sourcePublishedId: current?.sourcePublishedId,
    authorHandle: snapshot.manifest.authorHandle,
    authorUid: snapshot.manifest.authorUid,
  };
  await idbPut(STORES.installed, next);
  emitExtensionChanged('extension-rolled-back');
  return next;
}

export async function uninstallExtension(extensionId: string): Promise<void> {
  await idbDelete(STORES.installed, extensionId);
  await idbDelete(STORES.permissions, extensionId);

  const allStorage = await idbGetAll<ExtensionStorageEntry>(STORES.storage);
  for (const entry of allStorage) {
    if (entry.extensionId === extensionId) {
      await idbDelete(STORES.storage, entry.id);
    }
  }
  emitExtensionChanged('extension-uninstalled');
}

/* ------------------------------------------------------------------ */
/* Scoped Extension Storage KV                                        */
/* ------------------------------------------------------------------ */

export async function extStorageGet(extensionId: string, key: string): Promise<unknown> {
  const entry = await idbGet<ExtensionStorageEntry>(STORES.storage, `${extensionId}::${key}`);
  return entry ? entry.value : null;
}

export async function extStorageSet(extensionId: string, key: string, value: unknown): Promise<void> {
  const cleanKey = String(key).slice(0, 120);
  const entry: ExtensionStorageEntry = {
    id: `${extensionId}::${cleanKey}`,
    extensionId,
    key: cleanKey,
    value,
    updatedAt: Date.now(),
  };
  await idbPut(STORES.storage, entry);
}

export async function extStorageRemove(extensionId: string, key: string): Promise<void> {
  await idbDelete(STORES.storage, `${extensionId}::${key}`);
}

export async function extStorageKeys(extensionId: string): Promise<string[]> {
  const all = await idbGetAll<ExtensionStorageEntry>(STORES.storage);
  return all.filter((e) => e.extensionId === extensionId).map((e) => e.key);
}

/* ------------------------------------------------------------------ */
/* Runtime Telemetry Logs                                             */
/* ------------------------------------------------------------------ */

export async function appendRuntimeLog(log: Omit<ExtensionRuntimeLog, 'id' | 'timestamp'>): Promise<ExtensionRuntimeLog> {
  const entry: ExtensionRuntimeLog = {
    id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    ...log,
  };
  await idbPut(STORES.logs, entry);

  // Enforce bounded log ring per extension
  const all = await idbGetAll<ExtensionRuntimeLog>(STORES.logs);
  const forExt = all
    .filter((l) => l.extensionId === log.extensionId)
    .sort((a, b) => b.timestamp - a.timestamp);
  if (forExt.length > 100) {
    for (const stale of forExt.slice(100)) {
      await idbDelete(STORES.logs, stale.id);
    }
  }
  emitExtensionChanged('runtime-log');
  return entry;
}

export async function listRuntimeLogs(extensionId?: string): Promise<ExtensionRuntimeLog[]> {
  const all = await idbGetAll<ExtensionRuntimeLog>(STORES.logs);
  const filtered = extensionId ? all.filter((l) => l.extensionId === extensionId) : all;
  return filtered.sort((a, b) => b.timestamp - a.timestamp).slice(0, 200);
}

export async function clearRuntimeLogs(extensionId?: string): Promise<void> {
  if (!extensionId) {
    const all = await idbGetAll<ExtensionRuntimeLog>(STORES.logs);
    for (const item of all) await idbDelete(STORES.logs, item.id);
  } else {
    const all = await idbGetAll<ExtensionRuntimeLog>(STORES.logs);
    for (const item of all) {
      if (item.extensionId === extensionId) await idbDelete(STORES.logs, item.id);
    }
  }
  emitExtensionChanged('runtime-log-cleared');
}
