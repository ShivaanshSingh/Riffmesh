<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import {
    AlertTriangle,
    FolderOpen,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    Volume2,
    X
  } from 'lucide-svelte';
  import {
    CommandHistory,
    RiffmeshAudioEngine,
    buildAttributionDocument,
    computeBufferWaveformPeaks,
    createDefaultEffects,
    deriveCompositionLicense,
    encodeWav16Bit,
    generateSeedPeaks,
    renderArrangementOffline,
    type TimelineClip,
    type TrackChannel
  } from '@riffmesh/audio-engine';
  import {
    searchCommonsAudio,
    type RiffmeshSample
  } from '@riffmesh/commons-client';
  import { fetchCommunitySamples } from '$lib/firebase/samplesRepo';
  import {
    autosaveProjectLocally,
    loadLocalProject,
    loadSharedProject,
    saveLocalFileToOpfs,
    saveProjectToCloud,
    type RiffmeshProjectDoc
  } from '$lib/audio/opfsProjects';
  import { authStore } from '$lib/stores/auth.svelte';
  import { isTextEntryTarget, playerStore } from '$lib/stores/player.svelte';
  import TimelineCanvas from '$lib/components/studio/TimelineCanvas.svelte';
  import TrackInspector from '$lib/components/studio/TrackInspector.svelte';
  import TransportBar from '$lib/components/studio/TransportBar.svelte';
  import PanelResizer from '$lib/components/studio/PanelResizer.svelte';
  import StudioContextMenu, {
    type ContextMenuState
  } from '$lib/components/studio/StudioContextMenu.svelte';

  let projectId = $state(`proj_${Date.now()}`);
  let projectTitle = $state('Untitled Mesh');
  let visibility = $state<'private' | 'unlisted' | 'public'>('unlisted');
  let remixedFromId = $state<string | null>(null);

  function createDefaultTracks(count = 20): TrackChannel[] {
    return Array.from({ length: count }, (_, idx) => ({
      id: `trk-${idx + 1}`,
      name: `Track ${idx + 1}`,
      gain: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      effects: createDefaultEffects(),
      clips: []
    }));
  }

  let tracks = $state<TrackChannel[]>(createDefaultTracks(20));

  let usedSamples = $state<RiffmeshSample[]>([]);
  let libraryQuery = $state('');
  let libraryItems = $state<RiffmeshSample[]>([]);
  let libraryLoading = $state(true);
  let showLibrary = $state(true);
  let mobilePane = $state<'timeline' | 'library' | 'inspector'>('timeline');

  let selectedTrackId = $state('trk-1');
  let selectedClipId = $state<string | null>(null);

  let isPlaying = $state(false);
  let playheadSec = $state(0);
  let bpm = $state(120);
  let loopEnabled = $state(false);
  let loopStartSec = $state(0);
  let loopEndSec = $state(8);
  let metronomeEnabled = $state(false);
  let snapEnabled = $state(true);
  let meterPeak = $state(0);

  let canUndo = $state(false);
  let canRedo = $state(false);
  let autosaveStatus = $state('Autosave ready');
  let shareUrl = $state<string | null>(null);
  let contextMenu = $state<ContextMenuState | null>(null);
  let renamingTrackId = $state<string | null>(null);
  let renameDraft = $state('');

  const DEFAULT_LIBRARY_WIDTH = 272;
  const DEFAULT_TRACK_HEADER_WIDTH = 204;
  const DEFAULT_INSPECTOR_WIDTH = 340;

  let libraryWidthPx = $state(DEFAULT_LIBRARY_WIDTH);
  let trackHeaderWidthPx = $state(DEFAULT_TRACK_HEADER_WIDTH);
  let inspectorWidthPx = $state(DEFAULT_INSPECTOR_WIDTH);
  let panelWidthsReady = $state(false);

  let showExportModal = $state(false);
  let exportFormat = $state<'wav' | 'ogg'>('wav');
  let exporting = $state(false);

  const history = new CommandHistory();
  let engine: RiffmeshAudioEngine | null = null;

  function syncHistoryFlags() {
    canUndo = history.canUndo;
    canRedo = history.canRedo;
  }

  function snapshotTracks(): TrackChannel[] {
    return JSON.parse(JSON.stringify(tracks)) as TrackChannel[];
  }

  function commitTracksMutation(label: string, nextTracks: TrackChannel[]) {
    const prev = snapshotTracks();
    const next = JSON.parse(JSON.stringify(nextTracks)) as TrackChannel[];
    history.execute({
      label,
      redo: () => {
        tracks = JSON.parse(JSON.stringify(next)) as TrackChannel[];
      },
      undo: () => {
        tracks = JSON.parse(JSON.stringify(prev)) as TrackChannel[];
      }
    });
    syncHistoryFlags();
  }

  function getSelectedTrack(): TrackChannel | null {
    return tracks.find((t) => t.id === selectedTrackId) ?? tracks[0] ?? null;
  }

  function getSelectedClip(): TimelineClip | null {
    for (const t of tracks) {
      const found = t.clips.find((c) => c.id === selectedClipId);
      if (found) return found;
    }
    return null;
  }

  function syncSampleBufferPeaks(sampleId: string, buffer: AudioBuffer) {
    const highResPeaks = computeBufferWaveformPeaks(buffer, 360);
    const trueDur = Math.max(0.25, buffer.duration);

    let changedTracks = false;
    const nextTracks = tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c) => {
        if (c.sampleId !== sampleId) return c;
        changedTracks = true;
        return {
          ...c,
          sourceDurationSec: trueDur,
          peaks: highResPeaks
        };
      })
    }));
    if (changedTracks) {
      tracks = nextTracks;
    }

    usedSamples = usedSamples.map((s) =>
      s.id === sampleId ? { ...s, peaks: highResPeaks, durationSec: trueDur } : s
    );
  }

  function registerSampleAndAddClip(sample: RiffmeshSample, trackId: string, startSec: number) {
    if (!usedSamples.some((s) => s.id === sample.id)) {
      usedSamples = [...usedSamples, sample];
    }

    const existingBuf = engine?.getBuffer(sample.id);
    const initialPeaks = existingBuf
      ? computeBufferWaveformPeaks(existingBuf, 360)
      : sample.peaks && sample.peaks.length >= 96
      ? sample.peaks
      : generateSeedPeaks(sample.id, 180);

    const freqHint =
      sample.type === 'loop' ? 146.83 : sample.type === 'sfx' ? 440 : 220;
    if (!existingBuf && engine) {
      void engine
        .loadSampleBuffer(sample.id, sample.audioUrl, freqHint)
        .then((buf) => syncSampleBufferPeaks(sample.id, buf));
    }

    const sourceDurationSec = existingBuf?.duration ?? (sample.durationSec || 6);
    const newClip: TimelineClip = {
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sampleId: sample.id,
      title: sample.title,
      startSec: Math.max(0, startSec),
      offsetSec: 0,
      durationSec: Math.max(0.5, Math.min(24, sourceDurationSec)),
      sourceDurationSec,
      fadeInSec: 0.02,
      fadeOutSec: 0.05,
      loop: sample.type === 'loop',
      pitchSemitones: 0,
      stretchRatio: 1,
      peaks: initialPeaks
    };

    const next = tracks.map((t) =>
      t.id === trackId ? { ...t, clips: [...t.clips, newClip] } : t
    );
    commitTracksMutation(`Add ${sample.title}`, next);
    selectedTrackId = trackId;
    selectedClipId = newClip.id;
  }

  async function importLocalAudioFiles(trackId: string, startSec: number, files: FileList) {
    let cursor = startSec;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('audio/') && !/\.(wav|mp3|ogg|opus|flac|m4a)$/i.test(file.name)) {
        continue;
      }
      const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const localUrl = await saveLocalFileToOpfs(id, file);
      let durationSec = 8;
      let peaks = generateSeedPeaks(id, 180);

      if (engine) {
        try {
          const decoded = await engine.decodeLocalFile(id, file);
          durationSec = Math.max(0.25, decoded.duration);
          peaks = computeBufferWaveformPeaks(decoded, 360);
        } catch {
          // fallback
        }
      }

      const localSample: RiffmeshSample = {
        id,
        title: file.name.replace(/\.[a-z0-9]{2,5}$/i, ''),
        source: 'riffmesh',
        sourceUrl: 'Device Import (OPFS)',
        audioUrl: localUrl,
        authorName: authStore.profile?.displayName ?? 'Local Device',
        license: 'CC0',
        attributionRequired: false,
        attributionText: `"${file.name}" (Device Import)`,
        type: 'sfx',
        mimeType: file.type || 'audio/wav',
        durationSec,
        tags: ['local'],
        peaks
      };
      registerSampleAndAddClip(localSample, trackId, cursor);
      cursor += Math.min(8, durationSec) + 0.5;
    }
  }

  onMount(() => {
    try {
      const savedWidths = localStorage.getItem('riffmesh-panel-widths');
      if (savedWidths) {
        const parsed = JSON.parse(savedWidths) as Partial<{
          libraryWidthPx: number;
          trackHeaderWidthPx: number;
          inspectorWidthPx: number;
        }>;
        if (typeof parsed.libraryWidthPx === 'number') {
          libraryWidthPx = Math.max(200, Math.min(460, parsed.libraryWidthPx));
        }
        if (typeof parsed.trackHeaderWidthPx === 'number') {
          trackHeaderWidthPx = Math.max(152, Math.min(340, parsed.trackHeaderWidthPx));
        }
        if (typeof parsed.inspectorWidthPx === 'number') {
          inspectorWidthPx = Math.max(272, Math.min(560, parsed.inspectorWidthPx));
        }
      }
    } catch {
      // ignore corrupted panel width cache
    }
    panelWidthsReady = true;

    engine = new RiffmeshAudioEngine((snap, meter) => {
      isPlaying = snap.isPlaying;
      playheadSec = snap.playheadSec;
      meterPeak = Math.max(meter.peakL, meter.peakR);
    });

    // Load queued samples from Library + check remix param or autosaved project
    (async () => {
      const remixId =
        page.url.searchParams.get('remix') || localStorage.getItem('riffmesh-remix-id');
      if (remixId) {
        localStorage.removeItem('riffmesh-remix-id');
        const shared = await loadSharedProject(remixId);
        if (shared) {
          projectTitle = `${shared.title} (Remix)`;
          bpm = shared.bpm;
          tracks = shared.tracks;
          usedSamples = shared.usedSamples;
          remixedFromId = remixId;
          engine?.setBpm(bpm);
        }
      } else {
        const lastId = localStorage.getItem('riffmesh-last-project-id');
        if (lastId) {
          const restored = await loadLocalProject(lastId);
          const hasUserContent =
            restored &&
            restored.tracks.length > 0 &&
            (restored.tracks.some((t) => t.clips.length > 0) ||
              restored.tracks.length >= 20 ||
              restored.title !== 'Untitled Mesh');
          if (hasUserContent && restored) {
            projectId = restored.id;
            projectTitle = restored.title;
            bpm = restored.bpm;
            tracks = restored.tracks;
            usedSamples = restored.usedSamples;
            engine?.setBpm(bpm);
          }
        }
      }

      // Append any samples queued from /library onto the first track
      for (const queued of playerStore.studioQueue) {
        const alreadyPlaced = tracks.some((t) => t.clips.some((c) => c.sampleId === queued.id));
        const targetTrackId = tracks[0]?.id;
        if (!alreadyPlaced && targetTrackId) {
          registerSampleAndAddClip(queued, targetTrackId, 0);
        }
      }

      // Warm up audio buffers & refresh clips with accurate decoded waveform peaks
      for (const s of usedSamples) {
        void engine?.loadSampleBuffer(s.id, s.audioUrl)?.then((buf) => {
          syncSampleBufferPeaks(s.id, buf);
        });
      }

      // Load live Wikimedia Commons + community samples into the studio sidebar
      void searchLibrary();
    })();

    const autosaveTimer = window.setInterval(async () => {
      const { derivedLicense } = deriveCompositionLicense(usedSamples.map((s) => s.license));
      const docPayload: RiffmeshProjectDoc = {
        id: projectId,
        title: projectTitle,
        ownerUid: authStore.user?.uid ?? authStore.profile?.uid ?? 'local',
        visibility,
        bpm,
        tracks: snapshotTracks(),
        usedSamples,
        derivedLicense,
        remixedFromId,
        updatedAtMs: Date.now()
      };
      await autosaveProjectLocally(docPayload);
      autosaveStatus = `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }, 4000);

    return () => {
      window.clearInterval(autosaveTimer);
      engine?.stop();
    };
  });

  async function searchLibrary() {
    libraryLoading = true;
    const q = libraryQuery.trim().toLowerCase();
    try {
      const [community, commons] = await Promise.all([
        fetchCommunitySamples().catch(() => [] as RiffmeshSample[]),
        searchCommonsAudio({ query: libraryQuery, limit: 20 })
      ]);
      const matchingCommunity = community.filter((s) => {
        if (!q) return true;
        const hay = `${s.title} ${s.description ?? ''} ${s.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      });
      libraryItems = [...matchingCommunity, ...commons.samples];
    } catch {
      const community = await fetchCommunitySamples().catch(() => [] as RiffmeshSample[]);
      libraryItems = community.filter((s) => {
        if (!q) return true;
        const hay = `${s.title} ${s.description ?? ''} ${s.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      });
    } finally {
      libraryLoading = false;
    }
  }

  function handleMoveClip(clipId: string, fromTrackId: string, toTrackId: string, newStartSec: number) {
    let movedClip: TimelineClip | null = null;
    const stripped = tracks.map((t) => {
      if (t.id !== fromTrackId) return t;
      const found = t.clips.find((c) => c.id === clipId);
      if (found) movedClip = { ...found, startSec: Math.max(0, newStartSec) };
      return { ...t, clips: t.clips.filter((c) => c.id !== clipId) };
    });

    if (!movedClip) return;
    tracks = stripped.map((t) =>
      t.id === toTrackId ? { ...t, clips: [...t.clips, movedClip!] } : t
    );
  }

  function handleTrimClip(trackId: string, clipId: string, newDurationSec: number) {
    tracks = tracks.map((t) =>
      t.id === trackId
        ? {
            ...t,
            clips: t.clips.map((c) =>
              c.id === clipId ? { ...c, durationSec: Math.max(0.25, newDurationSec) } : c
            )
          }
        : t
    );
  }

  function handleSplitSelectedClip() {
    const clip = getSelectedClip();
    const track = tracks.find((t) => t.clips.some((c) => c.id === clip?.id));
    if (!clip || !track) return;

    const splitPoint = playheadSec;
    if (splitPoint <= clip.startSec + 0.1 || splitPoint >= clip.startSec + clip.durationSec - 0.1) {
      return;
    }

    const leftDur = splitPoint - clip.startSec;
    const rightDur = clip.durationSec - leftDur;
    const leftClip: TimelineClip = { ...clip, durationSec: leftDur };
    const rightClip: TimelineClip = {
      ...clip,
      id: `clip_${Date.now()}_split`,
      startSec: splitPoint,
      offsetSec: clip.offsetSec + leftDur,
      durationSec: rightDur
    };

    const next = tracks.map((t) =>
      t.id === track.id
        ? {
            ...t,
            clips: [...t.clips.filter((c) => c.id !== clip.id), leftClip, rightClip]
          }
        : t
    );
    commitTracksMutation('Split clip', next);
    selectedClipId = rightClip.id;
  }

  function handleDuplicateSelectedClip() {
    const clip = getSelectedClip();
    const track = tracks.find((t) => t.clips.some((c) => c.id === clip?.id));
    if (!clip || !track) return;
    const copy: TimelineClip = {
      ...clip,
      id: `clip_${Date.now()}_dup`,
      startSec: clip.startSec + clip.durationSec + 0.25
    };
    const next = tracks.map((t) =>
      t.id === track.id ? { ...t, clips: [...t.clips, copy] } : t
    );
    commitTracksMutation('Duplicate clip', next);
    selectedClipId = copy.id;
  }

  function handleDeleteSelectedClip() {
    if (!selectedClipId) return;
    const next = tracks.map((t) => ({
      ...t,
      clips: t.clips.filter((c) => c.id !== selectedClipId)
    }));
    commitTracksMutation('Delete clip', next);
    selectedClipId = null;
  }

  function addTrack(afterTrackId?: string) {
    const num = tracks.length + 1;
    const nextTrack: TrackChannel = {
      id: `trk-${Date.now()}`,
      name: `Track ${num}`,
      gain: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      effects: createDefaultEffects(),
      clips: []
    };

    let updated: TrackChannel[];
    if (afterTrackId) {
      const idx = tracks.findIndex((t) => t.id === afterTrackId);
      updated =
        idx >= 0
          ? [...tracks.slice(0, idx + 1), nextTrack, ...tracks.slice(idx + 1)]
          : [...tracks, nextTrack];
    } else {
      updated = [...tracks, nextTrack];
    }

    commitTracksMutation('Add track', updated);
    selectedTrackId = nextTrack.id;
  }

  function addMultipleTracks(count: number) {
    const startNum = tracks.length;
    const batch: TrackChannel[] = Array.from({ length: count }, (_, idx) => ({
      id: `trk-${Date.now()}-${idx}`,
      name: `Track ${startNum + idx + 1}`,
      gain: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      effects: createDefaultEffects(),
      clips: []
    }));
    commitTracksMutation(`Add ${count} tracks`, [...tracks, ...batch]);
    selectedTrackId = batch[0]?.id ?? selectedTrackId;
  }

  function deleteTrack(trackId: string) {
    if (tracks.length <= 1) return;
    const next = tracks.filter((t) => t.id !== trackId);
    commitTracksMutation('Delete track', next);
    if (selectedTrackId === trackId) {
      selectedTrackId = next[0]?.id ?? '';
      selectedClipId = null;
    }
  }

  function duplicateTrack(trackId: string) {
    const idx = tracks.findIndex((t) => t.id === trackId);
    if (idx < 0) return;
    const orig = tracks[idx];
    const cloned: TrackChannel = {
      ...orig,
      id: `trk-${Date.now()}`,
      name: `${orig.name} (Copy)`,
      effects: { ...orig.effects },
      clips: orig.clips.map((c, cIdx) => ({
        ...c,
        id: `clip_${Date.now()}_${cIdx}`
      }))
    };
    const next = [...tracks.slice(0, idx + 1), cloned, ...tracks.slice(idx + 1)];
    commitTracksMutation('Duplicate track', next);
    selectedTrackId = cloned.id;
  }

  function clearTrackClips(trackId: string) {
    const next = tracks.map((t) => (t.id === trackId ? { ...t, clips: [] } : t));
    commitTracksMutation('Clear track clips', next);
    if (selectedTrackId === trackId) selectedClipId = null;
  }

  function splitClipAt(trackId: string, clipId: string, splitPoint: number) {
    const track = tracks.find((t) => t.id === trackId);
    const clip = track?.clips.find((c) => c.id === clipId);
    if (!track || !clip) return;
    if (splitPoint <= clip.startSec + 0.1 || splitPoint >= clip.startSec + clip.durationSec - 0.1) {
      return;
    }
    const leftDur = splitPoint - clip.startSec;
    const rightDur = clip.durationSec - leftDur;
    const leftClip: TimelineClip = { ...clip, durationSec: leftDur };
    const rightClip: TimelineClip = {
      ...clip,
      id: `clip_${Date.now()}_split`,
      startSec: splitPoint,
      offsetSec: clip.offsetSec + leftDur,
      durationSec: rightDur
    };
    const next = tracks.map((t) =>
      t.id === trackId
        ? { ...t, clips: [...t.clips.filter((c) => c.id !== clipId), leftClip, rightClip] }
        : t
    );
    commitTracksMutation('Split clip', next);
    selectedClipId = rightClip.id;
  }

  function pasteSelectedClipAt(targetTrackId: string, startSec: number) {
    const clip = getSelectedClip();
    if (!clip) return;
    const copy: TimelineClip = {
      ...clip,
      id: `clip_${Date.now()}_paste`,
      startSec: Math.max(0, startSec)
    };
    const next = tracks.map((t) =>
      t.id === targetTrackId ? { ...t, clips: [...t.clips, copy] } : t
    );
    commitTracksMutation('Paste clip', next);
    selectedTrackId = targetTrackId;
    selectedClipId = copy.id;
  }

  function pasteSelectedClipOnNewTrack(startSec: number) {
    const clip = getSelectedClip();
    if (!clip) return;
    const newTrack: TrackChannel = {
      id: `trk-${Date.now()}`,
      name: `Track ${tracks.length + 1}`,
      gain: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      effects: createDefaultEffects(),
      clips: [
        {
          ...clip,
          id: `clip_${Date.now()}_paste`,
          startSec: Math.max(0, startSec)
        }
      ]
    };
    commitTracksMutation('Paste clip on new track', [...tracks, newTrack]);
    selectedTrackId = newTrack.id;
    selectedClipId = newTrack.clips[0].id;
  }

  function openContextMenuAt(
    clientX: number,
    clientY: number,
    target: 'track' | 'clip' | 'lane' | 'empty',
    trackId: string | null,
    clipId: string | null,
    timeSec: number
  ) {
    if (target === 'empty' || !trackId) {
      contextMenu = {
        x: clientX,
        y: clientY,
        target: 'empty',
        trackId: null,
        trackName: '',
        trackMuted: false,
        trackSolo: false,
        trackClipCount: 0,
        totalTracks: tracks.length,
        clipId: null,
        clipTitle: null,
        clipLoop: false,
        hasSelectedClip: Boolean(selectedClipId),
        timeSec
      };
      return;
    }

    const track = tracks.find((t) => t.id === trackId);
    if (!track) return;
    const clip = clipId ? track.clips.find((c) => c.id === clipId) ?? null : null;
    selectedTrackId = track.id;
    if (clip) selectedClipId = clip.id;

    contextMenu = {
      x: clientX,
      y: clientY,
      target: clip ? 'clip' : target,
      trackId: track.id,
      trackName: track.name,
      trackMuted: track.muted,
      trackSolo: track.solo,
      trackClipCount: track.clips.length,
      totalTracks: tracks.length,
      clipId: clip?.id ?? null,
      clipTitle: clip?.title ?? null,
      clipLoop: clip?.loop ?? false,
      hasSelectedClip: Boolean(selectedClipId),
      timeSec
    };
  }

  function commitTrackRename() {
    if (!renamingTrackId) return;
    const trimmed = renameDraft.trim();
    if (trimmed) {
      const next = tracks.map((t) =>
        t.id === renamingTrackId ? { ...t, name: trimmed } : t
      );
      commitTracksMutation('Rename track', next);
    }
    renamingTrackId = null;
  }

  async function saveAndShare(openShareBanner: boolean) {
    const { derivedLicense } = deriveCompositionLicense(usedSamples.map((s) => s.license));
    const docPayload: RiffmeshProjectDoc = {
      id: projectId,
      title: projectTitle,
      ownerUid: authStore.user?.uid ?? authStore.profile?.uid ?? 'local',
      visibility: 'public',
      bpm,
      tracks: snapshotTracks(),
      usedSamples,
      derivedLicense,
      remixedFromId,
      updatedAtMs: Date.now()
    };
    await saveProjectToCloud(docPayload);
    autosaveStatus = 'Synced';
    if (openShareBanner) {
      shareUrl = `${window.location.origin}/p/${projectId}`;
    }
  }

  async function handleExportMix() {
    if (!engine) return;
    exporting = true;
    try {
      for (const s of usedSamples) {
        await engine.loadSampleBuffer(s.id, s.audioUrl);
      }

      let maxEnd = 8;
      for (const t of tracks) {
        for (const c of t.clips) {
          maxEnd = Math.max(maxEnd, c.startSec + c.durationSec + 0.5);
        }
      }

      const rendered = await renderArrangementOffline(
        tracks,
        engine.getAllBuffers(),
        maxEnd,
        48000
      );

      const channels = [rendered.getChannelData(0), rendered.getChannelData(1)];
      const wavBytes = encodeWav16Bit(channels, rendered.sampleRate);
      const attributionTxt = buildAttributionDocument(projectTitle, usedSamples);

      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const safeName = projectTitle.replace(/[^a-z0-9_-]/gi, '_') || 'riffmesh_mix';
      zip.file(`${safeName}.wav`, wavBytes);
      zip.file('ATTRIBUTION.txt', attributionTxt);

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_riffmesh_bundle.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showExportModal = false;
    } finally {
      exporting = false;
    }
  }

  const licenseSummary = $derived(
    deriveCompositionLicense(usedSamples.map((s) => s.license))
  );
  const selectedTrack = $derived(getSelectedTrack());
  const selectedClip = $derived(getSelectedClip());

  $effect(() => {
    if (!panelWidthsReady || typeof localStorage === 'undefined') return;
    localStorage.setItem(
      'riffmesh-panel-widths',
      JSON.stringify({
        libraryWidthPx,
        trackHeaderWidthPx,
        inspectorWidthPx
      })
    );
  });

  $effect(() => {
    const snapshot = tracks;
    if (isPlaying && engine) {
      engine.updateLiveTracks(snapshot);
    }
  });

  function toggleStudioPlayback() {
    if (isPlaying) {
      engine?.pause();
    } else {
      void engine?.play(tracks);
    }
  }

  function handleStudioKeydown(e: KeyboardEvent) {
    if (isTextEntryTarget(e.target)) return;

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (e.target instanceof HTMLElement) {
        e.target.blur();
      }
      toggleStudioPlayback();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        history.redo();
      } else {
        history.undo();
      }
      syncHistoryFlags();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      history.redo();
      syncHistoryFlags();
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedClipId) {
      e.preventDefault();
      handleDeleteSelectedClip();
    }
  }
</script>

<svelte:head>
  <title>Studio — Riffmesh</title>
</svelte:head>

<svelte:window onkeydown={handleStudioKeydown} />

<div class="flex min-h-[calc(100vh-140px)] flex-col bg-[var(--bg)]">
  <!-- Studio Sub-header -->
  <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2.5">
    <div class="flex items-center gap-2.5">
      <button
        type="button"
        onclick={() => (showLibrary = !showLibrary)}
        aria-label="Toggle library panel"
        class="hidden rounded-lg border border-[var(--border)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] lg:inline-flex cursor-pointer"
      >
        {#if showLibrary}
          <PanelLeftClose class="h-4 w-4" />
        {:else}
          <PanelLeftOpen class="h-4 w-4" />
        {/if}
      </button>

      <input
        type="text"
        aria-label="Project title"
        bind:value={projectTitle}
        class="rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-[var(--text)] hover:border-[var(--border)] focus:border-[var(--accent)] focus:outline-none"
      />

      <span class="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono-spec text-[10px] text-[var(--accent)]">
        {licenseSummary.derivedLicense}
      </span>
    </div>

    <div class="flex items-center gap-2">
      <label class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer">
        <FolderOpen class="h-3.5 w-3.5 text-[var(--accent)]" />
        Import Audio
        <input
          type="file"
          accept="audio/*"
          multiple
          class="hidden"
          onchange={(e) => {
            if (e.currentTarget.files) {
              importLocalAudioFiles(selectedTrackId, playheadSec, e.currentTarget.files);
            }
          }}
        />
      </label>

      <!-- Mobile Pane Switcher -->
      <div class="flex rounded-full border border-[var(--border)] p-0.5 text-[11px] lg:hidden">
        {#each ['library', 'timeline', 'inspector'] as pane (pane)}
          <button
            type="button"
            onclick={() => (mobilePane = pane as typeof mobilePane)}
            class="rounded-full px-2.5 py-1 capitalize {mobilePane === pane
              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
              : 'text-[var(--text-muted)]'}"
          >
            {pane}
          </button>
        {/each}
      </div>
    </div>
  </div>

  {#if shareUrl}
    <div class="flex items-center justify-between border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-2 text-xs text-[var(--text)]">
      <span>
        Share link ready: <a href={resolve('/p/[id]', { id: projectId })} class="font-mono-spec underline">{shareUrl}</a>
      </span>
      <button type="button" onclick={() => (shareUrl = null)} class="cursor-pointer">
        <X class="h-3.5 w-3.5" />
      </button>
    </div>
  {/if}

  <!-- Main 3-Column Resizable DAW Workspace -->
  <div class="flex min-w-0 flex-1 flex-col lg:flex-row">
    <!-- Left Collapsible Library Panel -->
    {#if showLibrary}
      <aside
        aria-label="Studio sample library"
        style="--panel-w: {libraryWidthPx}px;"
        class="{mobilePane === 'library' ? 'flex' : 'hidden'} w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-elevated)] p-3 h-[calc(100vh-195px)] lg:flex lg:w-[var(--panel-w)]"
      >
        <form
          onsubmit={(e) => {
            e.preventDefault();
            searchLibrary();
          }}
          class="flex gap-1.5"
        >
          <input
            type="search"
            bind:value={libraryQuery}
            placeholder="Search samples…"
            class="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--text)]"
          />
          <button
            type="submit"
            class="rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-fg)] cursor-pointer"
          >
            Go
          </button>
        </form>

        <div class="mt-3 flex-1 space-y-2 overflow-y-auto pr-0.5">
          {#if libraryLoading}
            <p class="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-[11px] text-[var(--text-muted)]">
              Loading Wikimedia Commons &amp; community samples…
            </p>
          {:else if libraryItems.length === 0}
            <p class="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
              No samples found. Try another search or import audio files directly from your device.
            </p>
          {:else}
            {#each libraryItems as item (item.id)}
              <div
                draggable="true"
                ondragstart={(e) => {
                  e.dataTransfer?.setData('application/x-riffmesh-sample', JSON.stringify(item));
                }}
                role="listitem"
                class="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs hover:border-[var(--border-strong)] cursor-grab"
              >
                <div class="min-w-0">
                  <p class="truncate font-medium text-[var(--text)]">{item.title}</p>
                  <p class="truncate font-mono-spec text-[10px] text-[var(--text-muted)]">
                    {item.license} · {item.durationSec}s
                  </p>
                </div>
                <button
                  type="button"
                  onclick={() => registerSampleAndAddClip(item, selectedTrackId, playheadSec)}
                  aria-label={`Add ${item.title} to track`}
                  class="rounded-lg border border-[var(--border)] p-1 text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  <Plus class="h-3.5 w-3.5" />
                </button>
              </div>
            {/each}
          {/if}
        </div>
      </aside>

      <PanelResizer
        label="Resize library panel"
        value={libraryWidthPx}
        min={200}
        max={460}
        onChange={(w) => (libraryWidthPx = w)}
        onReset={() => (libraryWidthPx = DEFAULT_LIBRARY_WIDTH)}
      />
    {/if}

    <!-- Center: Track Controls + Single-Canvas PixiJS Timeline -->
    <div
      class="{mobilePane === 'timeline' ? 'block' : 'hidden'} min-w-0 flex-1 h-[calc(100vh-195px)] overflow-y-auto overflow-x-hidden lg:block"
    >
      <div class="flex min-h-full items-stretch">
        <!-- Track Headers Column -->
        <div
          style="--tracks-w: {trackHeaderWidthPx}px;"
          class="flex w-44 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-elevated)] sm:w-52 lg:w-[var(--tracks-w)]"
        >
          <div class="flex h-[54px] shrink-0 items-center justify-between border-b border-[var(--border)] px-3">
            <span class="font-mono-spec text-[10px] text-[var(--text-muted)] uppercase">
              Tracks ({tracks.length})
            </span>
            <button
              type="button"
              onclick={() => addTrack()}
              class="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
            >
              <Plus class="h-3 w-3" /> Track
            </button>
          </div>

          {#each tracks as track (track.id)}
            <div
              onclick={() => (selectedTrackId = track.id)}
              oncontextmenu={(e) => {
                e.preventDefault();
                openContextMenuAt(e.clientX, e.clientY, 'track', track.id, null, playheadSec);
              }}
              role="button"
              tabindex="0"
              onkeydown={(e) => e.key === 'Enter' && (selectedTrackId = track.id)}
              class="flex h-[86px] shrink-0 flex-col justify-between border-b border-[var(--border)] px-3 py-2 cursor-pointer {track.id === selectedTrackId
                ? 'bg-[var(--accent-soft)]'
                : ''}"
            >
              <div class="flex items-center justify-between gap-1">
                {#if renamingTrackId === track.id}
                  <input
                    type="text"
                    bind:value={renameDraft}
                    onblur={commitTrackRename}
                    onkeydown={(e) => {
                      if (e.key === 'Enter') commitTrackRename();
                      if (e.key === 'Escape') renamingTrackId = null;
                    }}
                    onclick={(e) => e.stopPropagation()}
                    class="w-full rounded border border-[var(--accent)] bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)] focus:outline-none"
                  />
                {:else}
                  <span class="truncate text-xs font-medium text-[var(--text)]">{track.name}</span>
                {/if}
                <div class="flex gap-1">
                  <button
                    type="button"
                    onclick={(e) => {
                      e.stopPropagation();
                      tracks = tracks.map((t) =>
                        t.id === track.id ? { ...t, muted: !t.muted } : t
                      );
                    }}
                    class="rounded px-1.5 py-0.5 font-mono-spec text-[10px] cursor-pointer {track.muted
                      ? 'bg-red-500/20 text-red-500'
                      : 'border border-[var(--border)] text-[var(--text-muted)]'}"
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onclick={(e) => {
                      e.stopPropagation();
                      tracks = tracks.map((t) =>
                        t.id === track.id ? { ...t, solo: !t.solo } : t
                      );
                    }}
                    class="rounded px-1.5 py-0.5 font-mono-spec text-[10px] cursor-pointer {track.solo
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border border-[var(--border)] text-[var(--text-muted)]'}"
                  >
                    S
                  </button>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <Volume2 class="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                <input
                  type="range"
                  min="0"
                  max="1.2"
                  step="0.05"
                  aria-label={`${track.name} volume`}
                  value={track.gain}
                  oninput={(e) => {
                    const val = Number(e.currentTarget.value);
                    tracks = tracks.map((t) => (t.id === track.id ? { ...t, gain: val } : t));
                  }}
                  class="w-full accent-[var(--accent)]"
                />
              </div>
            </div>
          {/each}

          <!-- Empty space below tracks: right-click to add tracks -->
          <div
            role="region"
            aria-label="Empty track space below tracks"
            oncontextmenu={(e) => {
              e.preventDefault();
              openContextMenuAt(e.clientX, e.clientY, 'empty', null, null, -1);
            }}
            class="flex min-h-[160px] flex-1 items-start px-3 pt-4 font-mono-spec text-[10px] text-[var(--text-muted)]"
          >
            Right-click below to add tracks
          </div>
        </div>

        <PanelResizer
          label="Resize track headers"
          value={trackHeaderWidthPx}
          min={152}
          max={340}
          onChange={(w) => (trackHeaderWidthPx = w)}
          onReset={() => (trackHeaderWidthPx = DEFAULT_TRACK_HEADER_WIDTH)}
        />

        <!-- Single <canvas> Timeline -->
        <TimelineCanvas
          {tracks}
          {selectedTrackId}
          {selectedClipId}
          {playheadSec}
          {bpm}
          {snapEnabled}
          {loopEnabled}
          {loopStartSec}
          {loopEndSec}
          {meterPeak}
          onSelectClip={(tid, cid) => {
            selectedTrackId = tid;
            selectedClipId = cid;
          }}
          onMoveClip={handleMoveClip}
          onTrimClip={handleTrimClip}
          onSeek={(sec) => engine?.seek(sec, tracks)}
          onDropSampleData={(tid, startSec, payload) => {
            try {
              const parsed = JSON.parse(payload) as RiffmeshSample;
              registerSampleAndAddClip(parsed, tid, startSec);
            } catch {
              // ignore bad drop payload
            }
          }}
          onDropLocalFiles={importLocalAudioFiles}
          onContextMenu={(info) =>
            openContextMenuAt(
              info.clientX,
              info.clientY,
              info.trackId === null ? 'empty' : info.clipId ? 'clip' : 'lane',
              info.trackId,
              info.clipId,
              info.timeSec
            )
          }
        />
      </div>
    </div>

    <PanelResizer
      label="Resize mixing panel"
      value={inspectorWidthPx}
      min={272}
      max={560}
      invert={true}
      onChange={(w) => (inspectorWidthPx = w)}
      onReset={() => (inspectorWidthPx = DEFAULT_INSPECTOR_WIDTH)}
    />

    <!-- Right Inspector -->
    <div
      style="--inspector-w: {inspectorWidthPx}px;"
      class="{mobilePane === 'inspector' ? 'block' : 'hidden'} w-full shrink-0 h-[calc(100vh-195px)] lg:block lg:w-[var(--inspector-w)]"
    >
      <TrackInspector
        track={selectedTrack}
        clip={selectedClip}
        {meterPeak}
        onUpdateClip={(patch) => {
          if (!selectedClipId) return;
          tracks = tracks.map((t) => ({
            ...t,
            clips: t.clips.map((c) => (c.id === selectedClipId ? { ...c, ...patch } : c))
          }));
        }}
        onUpdateTrack={(trackPatch) => {
          tracks = tracks.map((t) =>
            t.id === selectedTrackId ? { ...t, ...trackPatch } : t
          );
        }}
        onUpdateTrackFx={(fxPatch) => {
          tracks = tracks.map((t) =>
            t.id === selectedTrackId ? { ...t, effects: { ...t.effects, ...fxPatch } } : t
          );
        }}
        onSplitClip={handleSplitSelectedClip}
        onDuplicateClip={handleDuplicateSelectedClip}
        onDeleteClip={handleDeleteSelectedClip}
      />
    </div>
  </div>

  <!-- Bottom Transport Bar -->
  <TransportBar
    {isPlaying}
    {playheadSec}
    {bpm}
    {loopEnabled}
    {metronomeEnabled}
    {snapEnabled}
    {canUndo}
    {canRedo}
    {autosaveStatus}
    onTogglePlay={toggleStudioPlayback}
    onStop={() => engine?.stop()}
    onBpmChange={(next) => {
      bpm = next;
      engine?.setBpm(next);
    }}
    onToggleLoop={() => {
      loopEnabled = !loopEnabled;
      engine?.setLoop(loopEnabled, loopStartSec, loopEndSec);
    }}
    onToggleMetronome={() => {
      metronomeEnabled = !metronomeEnabled;
      engine?.setMetronome(metronomeEnabled);
    }}
    onToggleSnap={() => (snapEnabled = !snapEnabled)}
    onUndo={() => {
      history.undo();
      syncHistoryFlags();
    }}
    onRedo={() => {
      history.redo();
      syncHistoryFlags();
    }}
    onCloudSave={() => saveAndShare(false)}
    onShare={() => saveAndShare(true)}
    onOpenExport={() => (showExportModal = true)}
  />
</div>

<!-- Export Mix + ATTRIBUTION.txt Modal -->
{#if showExportModal}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export Riffmesh composition"
      class="enter-rise w-full max-w-lg rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 shadow-2xl space-y-5"
    >
      <div class="flex items-start justify-between">
        <div>
          <p class="font-mono-spec text-[11px] text-[var(--accent)] uppercase">
            OfflineAudioContext Render
          </p>
          <h2 class="mt-1 text-xl font-semibold text-[var(--text)]">
            Export Mix &amp; Attribution Bundle
          </h2>
        </div>
        <button
          type="button"
          onclick={() => (showExportModal = false)}
          aria-label="Close export modal"
          class="rounded-full border border-[var(--border)] p-1.5 text-[var(--text-muted)] cursor-pointer"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      {#if licenseSummary.hasShareAlikeWarning}
        <div class="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-[var(--text)]">
          <AlertTriangle class="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
          <span>
            This composition includes <strong>CC BY-SA</strong> audio. Your exported mix carries
            a derived <strong>{licenseSummary.derivedLicense}</strong> share-alike license.
          </span>
        </div>
      {/if}

      <div class="space-y-2">
        <span class="block text-xs font-medium text-[var(--text)]">Export Bundle Format</span>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            onclick={() => (exportFormat = 'wav')}
            class="rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer {exportFormat === 'wav'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] text-[var(--text-muted)]'}"
          >
            WAV (48kHz 16-bit) + ATTRIBUTION.txt
          </button>
          <button
            type="button"
            onclick={() => (exportFormat = 'ogg')}
            class="rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer {exportFormat === 'ogg'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border)] text-[var(--text-muted)]'}"
          >
            WAV Master + Attribution ZIP
          </button>
        </div>
      </div>

      <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
        <p class="font-mono-spec text-[10px] text-[var(--text-muted)] uppercase">
          Included in ATTRIBUTION.txt ({usedSamples.length} samples)
        </p>
        <ul class="mt-2 max-h-28 space-y-1 overflow-y-auto font-mono-spec text-[11px] text-[var(--text-muted)]">
          {#each usedSamples as s (s.id)}
            <li class="truncate">• {s.title} — {s.authorName} [{s.license}]</li>
          {/each}
        </ul>
      </div>

      <button
        type="button"
        onclick={handleExportMix}
        disabled={exporting}
        class="accent-shift w-full rounded-full bg-[var(--accent)] py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
      >
        {exporting ? 'Rendering Offline Mix…' : 'Render & Download ZIP Bundle'}
      </button>
    </div>
  </div>
{/if}

<StudioContextMenu
  menu={contextMenu}
  onClose={() => (contextMenu = null)}
  onSplitClip={splitClipAt}
  onDuplicateClip={(tid, cid) => {
    selectedTrackId = tid;
    selectedClipId = cid;
    handleDuplicateSelectedClip();
  }}
  onToggleClipLoop={(tid, cid) => {
    const next = tracks.map((t) =>
      t.id === tid
        ? { ...t, clips: t.clips.map((c) => (c.id === cid ? { ...c, loop: !c.loop } : c)) }
        : t
    );
    commitTracksMutation('Toggle clip loop', next);
  }}
  onResetClipWarp={(tid, cid) => {
    const next = tracks.map((t) =>
      t.id === tid
        ? {
            ...t,
            clips: t.clips.map((c) =>
              c.id === cid ? { ...c, pitchSemitones: 0, stretchRatio: 1 } : c
            )
          }
        : t
    );
    commitTracksMutation('Reset clip pitch & stretch', next);
  }}
  onDeleteClip={(cid) => {
    selectedClipId = cid;
    handleDeleteSelectedClip();
  }}
  onSeekHere={(sec) => engine?.seek(sec, tracks)}
  onPasteSelectedClipHere={pasteSelectedClipAt}
  onPasteClipOnNewTrack={pasteSelectedClipOnNewTrack}
  onRenameTrack={(tid) => {
    const trk = tracks.find((t) => t.id === tid);
    if (!trk) return;
    renamingTrackId = tid;
    renameDraft = trk.name;
  }}
  onDuplicateTrack={duplicateTrack}
  onAddEmptyTrack={() => addTrack()}
  onAddMultipleTracks={addMultipleTracks}
  onAddTrackBelow={addTrack}
  onToggleTrackMute={(tid) => {
    tracks = tracks.map((t) => (t.id === tid ? { ...t, muted: !t.muted } : t));
  }}
  onToggleTrackSolo={(tid) => {
    tracks = tracks.map((t) => (t.id === tid ? { ...t, solo: !t.solo } : t));
  }}
  onClearTrackClips={clearTrackClips}
  onDeleteTrack={deleteTrack}
/>
