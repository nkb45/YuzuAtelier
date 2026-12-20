import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { GlobalSettings, ProjectData } from '../types';
import { createDefaultConnectionGraph, sanitizeConnectionGraph } from '../utils/connectionEngine';
import { mergeGlobalSettings, migrateWorkspaceToFineGrid } from '../utils/storage';

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const knownSettingsDocs = new Set<string>();
const knownProjectDocs = new Set<string>();

function stripUndefinedJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function sanitizeSettingsForCloud(settings: GlobalSettings): GlobalSettings {
  const merged = mergeGlobalSettings(stripUndefinedJson(settings));
  return stripUndefinedJson({
    ...merged,
    theme: (merged.theme || 'yuzu-light').slice(0, 100),
    customThemes: merged.customThemes.slice(0, 100),
    communityThemes: merged.communityThemes.slice(0, 100),
    customLayouts: merged.customLayouts.slice(0, 100),
    customWidgetDefs: merged.customWidgetDefs.slice(0, 100),
    connectionTemplates: (merged.connectionTemplates || []).slice(0, 100),
    favoriteExtensionIds: (merged.favoriteExtensionIds || []).slice(0, 150),
    recentlyViewedStoreIds: (merged.recentlyViewedStoreIds || []).slice(0, 40),
    recentCommands: merged.recentCommands.slice(0, 30),
  });
}

function sanitizeProjectForCloud(project: ProjectData): ProjectData {
  const cloned = stripUndefinedJson(project);
  const safeWorkspace = migrateWorkspaceToFineGrid(cloned.workspace);
  const safeGraph = cloned.connectionGraph
    ? sanitizeConnectionGraph(cloned.connectionGraph, safeWorkspace.widgets)
    : createDefaultConnectionGraph();
  const safeName = (cloned.name || 'Untitled Project').trim().slice(0, 120) || 'Untitled Project';

  return stripUndefinedJson({
    ...cloned,
    name: safeName,
    files: Array.isArray(cloned.files) ? cloned.files.slice(0, 200) : [],
    workspace: safeWorkspace,
    connectionGraph: safeGraph,
    executionHistory: Array.isArray(cloned.executionHistory) ? cloned.executionHistory.slice(0, 20) : [],
    workHistory: Array.isArray(cloned.workHistory) ? cloned.workHistory.slice(0, 30) : [],
  });
}

export async function fetchUserCloudSettings(uid: string): Promise<GlobalSettings | null> {
  if (!VALID_DOC_ID_RE.test(uid)) return null;
  const path = `users/${uid}/sync/settings`;
  try {
    const ref = doc(db, 'users', uid, 'sync', 'settings');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      knownSettingsDocs.delete(uid);
      return null;
    }
    knownSettingsDocs.add(uid);
    const data = snap.data() as { settings?: Partial<GlobalSettings> } | undefined;
    if (!data?.settings || typeof data.settings !== 'object') return null;
    return mergeGlobalSettings(data.settings);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserCloudSettings(uid: string, settings: GlobalSettings): Promise<void> {
  if (!VALID_DOC_ID_RE.test(uid)) return;
  const path = `users/${uid}/sync/settings`;
  const ref = doc(db, 'users', uid, 'sync', 'settings');
  const cleanSettings = sanitizeSettingsForCloud(settings);

  try {
    if (knownSettingsDocs.has(uid)) {
      try {
        await updateDoc(ref, {
          settings: cleanSettings,
          cloudUpdatedAt: serverTimestamp(),
        });
        return;
      } catch (err: unknown) {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
        if (code !== 'not-found') throw err;
        knownSettingsDocs.delete(uid);
      }
    }

    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      knownSettingsDocs.add(uid);
      await updateDoc(ref, {
        settings: cleanSettings,
        cloudUpdatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerUid: uid,
        settings: cleanSettings,
        cloudCreatedAt: serverTimestamp(),
        cloudUpdatedAt: serverTimestamp(),
      });
      knownSettingsDocs.add(uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserCloudProjects(uid: string): Promise<ProjectData[]> {
  if (!VALID_DOC_ID_RE.test(uid)) return [];
  const path = `users/${uid}/projects`;
  try {
    const q = query(collection(db, 'users', uid, 'projects'), limit(50));
    const snapshot = await getDocs(q);
    const results: ProjectData[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as { project?: ProjectData } | undefined;
      if (data?.project && typeof data.project === 'object' && typeof data.project.id === 'string') {
        knownProjectDocs.add(`${uid}:${docSnap.id}`);
        const raw = data.project;
        const safeWorkspace = migrateWorkspaceToFineGrid(raw.workspace);
        const safeGraph = raw.connectionGraph
          ? sanitizeConnectionGraph(raw.connectionGraph, safeWorkspace.widgets)
          : createDefaultConnectionGraph();
        results.push({
          ...raw,
          workspace: safeWorkspace,
          connectionGraph: safeGraph,
        });
      }
    });
    results.sort((a, b) => (b.lastOpenedAt || b.updatedAt || 0) - (a.lastOpenedAt || a.updatedAt || 0));
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserCloudProject(uid: string, project: ProjectData): Promise<void> {
  if (!VALID_DOC_ID_RE.test(uid) || !VALID_DOC_ID_RE.test(project.id)) return;
  const path = `users/${uid}/projects/${project.id}`;
  const cacheKey = `${uid}:${project.id}`;
  const ref = doc(db, 'users', uid, 'projects', project.id);
  const cleanProject = sanitizeProjectForCloud(project);
  const clientUpdatedAt = Math.max(0, Math.floor(Number(cleanProject.updatedAt) || Date.now()));

  try {
    if (knownProjectDocs.has(cacheKey)) {
      try {
        await updateDoc(ref, {
          name: cleanProject.name,
          project: cleanProject,
          clientUpdatedAt,
          cloudUpdatedAt: serverTimestamp(),
        });
        return;
      } catch (err: unknown) {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
        if (code !== 'not-found') throw err;
        knownProjectDocs.delete(cacheKey);
      }
    }

    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      knownProjectDocs.add(cacheKey);
      await updateDoc(ref, {
        name: cleanProject.name,
        project: cleanProject,
        clientUpdatedAt,
        cloudUpdatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerUid: uid,
        id: cleanProject.id,
        name: cleanProject.name,
        project: cleanProject,
        clientUpdatedAt,
        cloudCreatedAt: serverTimestamp(),
        cloudUpdatedAt: serverTimestamp(),
      });
      knownProjectDocs.add(cacheKey);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserCloudProject(uid: string, projectId: string): Promise<void> {
  if (!VALID_DOC_ID_RE.test(uid) || !VALID_DOC_ID_RE.test(projectId)) return;
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
    knownProjectDocs.delete(`${uid}:${projectId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function clearUserSyncCache(uid?: string): void {
  if (!uid) {
    knownSettingsDocs.clear();
    knownProjectDocs.clear();
    return;
  }
  knownSettingsDocs.delete(uid);
  for (const key of Array.from(knownProjectDocs)) {
    if (key.startsWith(`${uid}:`)) {
      knownProjectDocs.delete(key);
    }
  }
}
