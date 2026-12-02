import { browser } from '$app/environment';
import {
  buildAttributionLine,
  type OpenLicenseCode,
  type RiffmeshSample,
  type SampleType
} from '@riffmesh/commons-client';
import { analyzeAudioUrlToPeaks } from '$lib/audio/peakCache';
import { getFirebaseServicesAsync, isFirebaseConfigured } from '$lib/firebase/client';

const LOCAL_UPLOADS_KEY = 'riffmesh-community-uploads';

export interface UploadSampleInput {
  file: File;
  title: string;
  description: string;
  license: OpenLicenseCode;
  type: SampleType;
  bpm: number | null;
  musicalKey: string | null;
  tags: string[];
  ownerUid: string;
  authorName: string;
  contributeToCommons?: boolean;
}

export async function publishCommunitySample(
  input: UploadSampleInput
): Promise<RiffmeshSample> {
  const sampleId = `rm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const localObjUrl = URL.createObjectURL(input.file);
  const analysis = await analyzeAudioUrlToPeaks(sampleId, localObjUrl, 96);

  let audioUrl = localObjUrl;
  let durationSec = 12;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const buf = await ctx.decodeAudioData(await input.file.arrayBuffer());
    durationSec = Math.max(1, Math.round(buf.duration));
    await ctx.close();
  } catch {
    // fallback duration
  }

  const { db, storage } = await getFirebaseServicesAsync();
  const sourceUrl = `${window.location.origin}/library?sample=${sampleId}`;
  const attributionText = buildAttributionLine({
    title: input.title,
    authorName: input.authorName,
    license: input.license,
    sourceUrl
  });

  if (isFirebaseConfigured && db && storage) {
    const [{ doc, serverTimestamp, setDoc }, { getDownloadURL, ref, uploadBytes }] =
      await Promise.all([import('firebase/firestore'), import('firebase/storage')]);

    const storagePath = `uploads/${input.ownerUid}/${sampleId}/${input.file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, input.file, { contentType: input.file.type || 'audio/wav' });
    audioUrl = await getDownloadURL(storageRef);

    await setDoc(doc(db, 'samples', sampleId), {
      title: input.title,
      description: input.description,
      source: 'riffmesh',
      commonsPageId: null,
      ownerUid: input.ownerUid,
      authorName: input.authorName,
      license: input.license,
      attributionText,
      type: input.type,
      mimeType: input.file.type || 'audio/wav',
      durationSec,
      sampleRate: 48000,
      bpm: input.bpm,
      musicalKey: input.musicalKey,
      tags: input.tags.slice(0, 12),
      storagePath,
      audioUrl,
      peaks: analysis.peaks,
      downloadCount: 0,
      contributeToCommonsRequested: Boolean(input.contributeToCommons),
      status: 'processing',
      createdAt: serverTimestamp()
    });
  }

  const created: RiffmeshSample = {
    id: sampleId,
    title: input.title,
    description: input.description,
    source: 'riffmesh',
    sourceUrl,
    audioUrl,
    authorName: input.authorName,
    license: input.license,
    attributionRequired: input.license === 'CC-BY-4.0' || input.license === 'CC-BY-SA-4.0',
    attributionText,
    type: input.type,
    mimeType: input.file.type || 'audio/wav',
    durationSec,
    bpm: input.bpm,
    musicalKey: input.musicalKey,
    tags: input.tags,
    peaks: analysis.peaks
  };

  if (browser) {
    try {
      const raw = localStorage.getItem(LOCAL_UPLOADS_KEY);
      const list = raw ? (JSON.parse(raw) as RiffmeshSample[]) : [];
      localStorage.setItem(LOCAL_UPLOADS_KEY, JSON.stringify([created, ...list]));
    } catch {
      // ignore
    }
  }

  return created;
}

export async function fetchCommunitySamples(): Promise<RiffmeshSample[]> {
  const local: RiffmeshSample[] = [];
  if (browser) {
    try {
      const raw = localStorage.getItem(LOCAL_UPLOADS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RiffmeshSample[];
        if (Array.isArray(parsed)) local.push(...parsed);
      }
    } catch {
      // ignore
    }
  }

  const { db } = await getFirebaseServicesAsync();
  if (isFirebaseConfigured && db) {
    try {
      const { collection, getDocs, limit, orderBy, query, where } = await import(
        'firebase/firestore'
      );
      const q = query(
        collection(db, 'samples'),
        where('status', '==', 'ready'),
        orderBy('createdAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      const remote = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? 'Untitled'),
          description: data.description ? String(data.description) : undefined,
          source: 'riffmesh' as const,
          sourceUrl: `${window.location.origin}/library?sample=${d.id}`,
          audioUrl: String(data.audioUrl ?? ''),
          authorName: String(data.authorName ?? 'Riffmesh Creator'),
          license: (data.license as OpenLicenseCode) ?? 'CC-BY-4.0',
          attributionRequired: data.license !== 'CC0' && data.license !== 'PD',
          attributionText: String(data.attributionText ?? ''),
          type: (data.type as SampleType) ?? 'sfx',
          mimeType: String(data.mimeType ?? 'audio/wav'),
          durationSec: Number(data.durationSec) || 10,
          bpm: data.bpm ? Number(data.bpm) : null,
          musicalKey: data.musicalKey ? String(data.musicalKey) : null,
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          peaks: Array.isArray(data.peaks) ? data.peaks.map(Number) : undefined
        };
      });

      const mergedMap = new Map<string, RiffmeshSample>();
      [...remote, ...local].forEach((s) => mergedMap.set(s.id, s));
      return Array.from(mergedMap.values());
    } catch {
      // fall back to local
    }
  }

  return local;
}
