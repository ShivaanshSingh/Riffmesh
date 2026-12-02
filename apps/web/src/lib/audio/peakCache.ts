import { browser } from '$app/environment';
import { generateSeedPeaks } from '@riffmesh/audio-engine';
import type { PeakWorkerResponse } from './peakWorker';

const DB_NAME = 'riffmesh-cache-v1';
const DB_VERSION = 1;
const PEAKS_STORE = 'peaks';
const COLLECTIONS_STORE = 'collections';

export interface CachedAudioAnalysis {
  id: string;
  peaks: number[];
  spectrogram?: number[][];
  updatedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PEAKS_STORE)) {
        db.createObjectStore(PEAKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(COLLECTIONS_STORE)) {
        db.createObjectStore(COLLECTIONS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedPeaks(id: string): Promise<CachedAudioAnalysis | null> {
  if (!browser || typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(PEAKS_STORE, 'readonly');
      const store = tx.objectStore(PEAKS_STORE);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as CachedAudioAnalysis) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCachedPeaks(entry: CachedAudioAnalysis): Promise<void> {
  if (!browser || typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(PEAKS_STORE, 'readwrite');
      tx.objectStore(PEAKS_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cache errors
  }
}

let workerInstance: Worker | null = null;

function getPeakWorker(): Worker | null {
  if (!browser || typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./peakWorker.ts', import.meta.url), {
      type: 'module'
    });
  }
  return workerInstance;
}

export async function analyzeAudioUrlToPeaks(
  id: string,
  audioUrl: string,
  bins = 96
): Promise<CachedAudioAnalysis> {
  const existing = await getCachedPeaks(id);
  if (existing && existing.peaks.length > 0) return existing;

  if (!browser || !audioUrl) {
    const fallback: CachedAudioAnalysis = {
      id,
      peaks: generateSeedPeaks(id, bins),
      updatedAt: Date.now()
    };
    return fallback;
  }

  try {
    const res = await fetch(audioUrl);
    if (!res.ok) throw new Error('Fetch failed');
    const arrayBuffer = await res.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    const mono = new Float32Array(ch0.length);
    for (let i = 0; i < ch0.length; i++) {
      const a = ch0[i];
      const b = ch1 ? ch1[i] : 0;
      mono[i] = Math.abs(a) >= Math.abs(b) ? a : b;
    }
    await ctx.close();

    const worker = getPeakWorker();
    if (worker) {
      const result = await new Promise<PeakWorkerResponse>((resolve) => {
        const handler = (ev: MessageEvent<PeakWorkerResponse>) => {
          if (ev.data.id === id) {
            worker.removeEventListener('message', handler);
            resolve(ev.data);
          }
        };
        worker.addEventListener('message', handler);
        worker.postMessage({ id, samples: mono, bins }, [mono.buffer]);
      });

      const cached: CachedAudioAnalysis = {
        id,
        peaks: result.peaks,
        spectrogram: result.spectrogram,
        updatedAt: Date.now()
      };
      await saveCachedPeaks(cached);
      return cached;
    }
  } catch {
    // Codec or CORS decode fallback
  }

  return {
    id,
    peaks: generateSeedPeaks(id, bins),
    updatedAt: Date.now()
  };
}

export async function getSavedFavoriteIds(): Promise<string[]> {
  if (!browser || typeof indexedDB === 'undefined') return [];
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(COLLECTIONS_STORE, 'readonly');
      const req = tx.objectStore(COLLECTIONS_STORE).get('favorites');
      req.onsuccess = () => {
        const doc = req.result as { id: string; sampleIds?: string[] } | undefined;
        resolve(doc?.sampleIds ?? []);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function toggleFavoriteSample(sampleId: string): Promise<string[]> {
  const current = await getSavedFavoriteIds();
  const next = current.includes(sampleId)
    ? current.filter((id) => id !== sampleId)
    : [sampleId, ...current];

  if (browser && typeof indexedDB !== 'undefined') {
    try {
      const db = await openDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(COLLECTIONS_STORE, 'readwrite');
        tx.objectStore(COLLECTIONS_STORE).put({ id: 'favorites', sampleIds: next });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    }
  }

  return next;
}
