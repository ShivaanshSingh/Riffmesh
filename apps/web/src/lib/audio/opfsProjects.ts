import { browser } from '$app/environment';
import {
  deriveCompositionLicense,
  type TrackChannel
} from '@riffmesh/audio-engine';
import type { RiffmeshSample } from '@riffmesh/commons-client';
import { getFirebaseServicesAsync, isFirebaseConfigured } from '$lib/firebase/client';

export interface RiffmeshProjectDoc {
  id: string;
  title: string;
  ownerUid: string;
  visibility: 'private' | 'unlisted' | 'public';
  bpm: number;
  tracks: TrackChannel[];
  usedSamples: RiffmeshSample[];
  derivedLicense: 'CC0' | 'CC-BY-4.0' | 'CC-BY-SA-4.0';
  remixedFromId?: string | null;
  updatedAtMs: number;
}

const DB_NAME = 'riffmesh-projects-v1';
const PROJECT_STORE = 'projects';

function openProjectDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalFileToOpfs(id: string, file: File): Promise<string> {
  if (!browser) return '';
  try {
    if ('storage' in navigator && 'getDirectory' in navigator.storage) {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle('riffmesh-audio', { create: true });
      const fileHandle = await dir.getFileHandle(`${id}.audio`, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(await file.arrayBuffer());
      await writable.close();
    }
  } catch {
    // fall back to object URL if OPFS unavailable
  }
  return URL.createObjectURL(file);
}

export async function autosaveProjectLocally(project: RiffmeshProjectDoc): Promise<void> {
  if (!browser || typeof indexedDB === 'undefined') return;
  try {
    const db = await openProjectDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(PROJECT_STORE, 'readwrite');
      tx.objectStore(PROJECT_STORE).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    localStorage.setItem('riffmesh-last-project-id', project.id);
  } catch {
    // ignore
  }
}

export async function loadLocalProject(id: string): Promise<RiffmeshProjectDoc | null> {
  if (!browser || typeof indexedDB === 'undefined') return null;
  try {
    const db = await openProjectDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(PROJECT_STORE, 'readonly');
      const req = tx.objectStore(PROJECT_STORE).get(id);
      req.onsuccess = () => resolve((req.result as RiffmeshProjectDoc) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveProjectToCloud(
  project: RiffmeshProjectDoc
): Promise<void> {
  await autosaveProjectLocally(project);
  const { db } = await getFirebaseServicesAsync();
  if (!isFirebaseConfigured || !db) return;

  const { doc, serverTimestamp, setDoc } = await import('firebase/firestore');
  const { derivedLicense } = deriveCompositionLicense(
    project.usedSamples.map((s) => s.license)
  );

  await setDoc(doc(db, 'projects', project.id), {
    ...project,
    derivedLicense,
    updatedAt: serverTimestamp()
  });
}

export async function loadSharedProject(id: string): Promise<RiffmeshProjectDoc | null> {
  const local = await loadLocalProject(id);
  const { db } = await getFirebaseServicesAsync();
  if (isFirebaseConfigured && db) {
    try {
      const { doc, getDoc } = await import('firebase/firestore');
      const snap = await getDoc(doc(db, 'projects', id));
      if (snap.exists()) {
        return snap.data() as RiffmeshProjectDoc;
      }
    } catch {
      // fall back to local
    }
  }
  return local;
}
