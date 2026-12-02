<script lang="ts">
  import { onMount } from 'svelte';
  import type { Application, Graphics } from 'pixi.js';
  import type { TimelineClip, TrackChannel } from '@riffmesh/audio-engine';
  import { themeStore } from '$lib/stores/theme.svelte';

  interface Props {
    tracks: TrackChannel[];
    selectedTrackId: string;
    selectedClipId: string | null;
    playheadSec: number;
    bpm: number;
    snapEnabled: boolean;
    loopEnabled: boolean;
    loopStartSec: number;
    loopEndSec: number;
    meterPeak: number;
    onSelectClip: (trackId: string, clipId: string | null) => void;
    onMoveClip: (clipId: string, fromTrackId: string, toTrackId: string, newStartSec: number) => void;
    onTrimClip: (trackId: string, clipId: string, newDurationSec: number) => void;
    onSeek: (sec: number) => void;
    onDropSampleData: (trackId: string, startSec: number, payload: string) => void;
    onDropLocalFiles: (trackId: string, startSec: number, files: FileList) => void;
    onContextMenu?: (info: {
      clientX: number;
      clientY: number;
      trackId: string | null;
      clipId: string | null;
      timeSec: number;
    }) => void;
  }

  let {
    tracks,
    selectedTrackId,
    selectedClipId,
    playheadSec,
    bpm,
    snapEnabled,
    loopEnabled,
    loopStartSec,
    loopEndSec,
    meterPeak,
    onSelectClip,
    onMoveClip,
    onTrimClip,
    onSeek,
    onDropSampleData,
    onDropLocalFiles,
    onContextMenu
  }: Props = $props();

  const TRACK_HEIGHT = 86;
  const RULER_HEIGHT = 28;

  let wrapperEl: HTMLDivElement | null = $state(null);
  let canvasEl: HTMLCanvasElement | null = $state(null);
  let pxPerSec = $state(48);
  let scrollX = $state(0);
  let rendererLabel = $state('Initializing Canvas…');

  let pixiApp: Application | null = null;
  let stageGraphics: Graphics | null = null;
  let overlayGraphics: Graphics | null = null;

  let dragState: {
    mode: 'move' | 'trim';
    clipId?: string;
    trackId?: string;
    startClientX: number;
    origStartSec: number;
    origDurationSec: number;
  } | null = null;

  function snapSec(sec: number): number {
    if (!snapEnabled) return Math.max(0, sec);
    const beatSec = 60 / Math.max(40, bpm);
    const step = beatSec / 2;
    return Math.max(0, Math.round(sec / step) * step);
  }

  function redrawCanvas() {
    if (!pixiApp || !stageGraphics) return;
    const g = stageGraphics;
    const w = pixiApp.screen.width;
    const h = pixiApp.screen.height;
    g.clear();

    const isDark = themeStore.mode === 'dark';
    const rawHex = isDark ? themeStore.accent.hexDark : themeStore.accent.hexLight;
    const accentHex = Number.parseInt(rawHex.slice(1), 16) || (isDark ? 0x22d3ee : 0x0891b2);
    const bgGrid = isDark ? 0x162028 : 0xd2e6ed;
    const laneBg = isDark ? 0x080b0e : 0xffffff;
    const laneBgAlt = isDark ? 0x0c1116 : 0xf2f8fa;
    const selectedLane = isDark ? 0x122229 : 0xdcf4fa;
    const emptyBg = isDark ? 0x06090c : 0xeaf4f7;
    const clipFill = isDark ? 0x13333d : 0xc7eef7;
    const clipSelected = isDark ? 0x164e63 : 0xa0e1f2;
    const waveColor = isDark ? accentHex : 0x0e7490;
    const rulerBg = isDark ? 0x0d1318 : 0xe4f1f5;

    // 1. Ruler background
    g.rect(0, 0, w, RULER_HEIGHT).fill({ color: rulerBg });
    g.moveTo(0, RULER_HEIGHT).lineTo(w, RULER_HEIGHT).stroke({ color: bgGrid, width: 1 });

    // 2. Track lanes & bottom empty space
    const lanesBottom = RULER_HEIGHT + tracks.length * TRACK_HEIGHT;
    if (h > lanesBottom) {
      g.rect(0, lanesBottom, w, h - lanesBottom).fill({ color: emptyBg });
    }

    tracks.forEach((track, idx) => {
      const y = RULER_HEIGHT + idx * TRACK_HEIGHT;
      const fill =
        track.id === selectedTrackId
          ? selectedLane
          : idx % 2 === 1
          ? laneBgAlt
          : laneBg;
      g.rect(0, y, w, TRACK_HEIGHT).fill({ color: fill });
      g.moveTo(0, y + TRACK_HEIGHT).lineTo(w, y + TRACK_HEIGHT).stroke({ color: bgGrid, width: 1 });
    });

    // 3. Beat grid lines (contained within active track lanes + ruler)
    const beatSec = 60 / Math.max(40, bpm);
    const firstBeat = Math.floor(scrollX / pxPerSec / beatSec);
    const visibleSec = w / pxPerSec;
    const lastBeat = Math.ceil((scrollX / pxPerSec + visibleSec) / beatSec);

    for (let b = firstBeat; b <= lastBeat; b++) {
      if (b < 0) continue;
      const x = b * beatSec * pxPerSec - scrollX;
      const isBar = b % 4 === 0;
      g.moveTo(x, isBar ? 0 : RULER_HEIGHT)
        .lineTo(x, lanesBottom)
        .stroke({ color: bgGrid, width: isBar ? 1.2 : 0.7, alpha: isBar ? 0.95 : 0.55 });
    }

    // 4. Loop region band
    if (loopEnabled && loopEndSec > loopStartSec) {
      const lx = loopStartSec * pxPerSec - scrollX;
      const lw = (loopEndSec - loopStartSec) * pxPerSec;
      g.rect(lx, 0, lw, RULER_HEIGHT).fill({ color: accentHex, alpha: 0.25 });
      g.rect(lx, RULER_HEIGHT, lw, Math.max(0, lanesBottom - RULER_HEIGHT)).fill({
        color: accentHex,
        alpha: 0.06
      });
    }

    // 5. Clips & time-accurate interpolated waveform peaks
    tracks.forEach((track, idx) => {
      const laneTop = RULER_HEIGHT + idx * TRACK_HEIGHT + 8;
      const clipH = TRACK_HEIGHT - 16;
      const midY = laneTop + clipH / 2;

      for (const clip of track.clips) {
        const cx = clip.startSec * pxPerSec - scrollX;
        const cw = Math.max(18, clip.durationSec * pxPerSec);
        if (cx + cw < 0 || cx > w) continue;

        const isSel = clip.id === selectedClipId;
        g.roundRect(cx, laneTop, cw, clipH, 10)
          .fill({ color: isSel ? clipSelected : clipFill })
          .stroke({ color: accentHex, width: isSel ? 2 : 1, alpha: isSel ? 1 : 0.72 });

        const peaks = clip.peaks.length > 0 ? clip.peaks : [0];
        const innerPadX = 3;
        const innerW = Math.max(8, cw - innerPadX * 2);
        const barStep = 2.5;
        const barW = 1.65;
        const barCount = Math.max(6, Math.floor(innerW / barStep));
        const sourceDur = Math.max(0.1, clip.sourceDurationSec ?? clip.durationSec);
        const stretch = Math.max(0.25, clip.stretchRatio || 1);
        const maxAmpH = clipH - 12;

        // Subtle center reference line (renders cleanly across quiet/silent tails)
        g.moveTo(cx + innerPadX, midY)
          .lineTo(cx + cw - innerPadX, midY)
          .stroke({ color: waveColor, width: 1, alpha: 0.28 });

        for (let b = 0; b < barCount; b++) {
          const tNorm = barCount > 1 ? b / (barCount - 1) : 0;
          const clipTime = tNorm * clip.durationSec;
          let srcTime = clip.offsetSec + clipTime * stretch;

          if (clip.loop) {
            srcTime = ((srcTime % sourceDur) + sourceDur) % sourceDur;
          }

          let amp = 0;
          if (srcTime >= 0 && srcTime <= sourceDur && peaks.length > 0) {
            const idxF = Math.max(0, Math.min(1, srcTime / sourceDur)) * (peaks.length - 1);
            const i0 = Math.floor(idxF);
            const i1 = Math.min(peaks.length - 1, i0 + 1);
            const frac = idxF - i0;
            amp = peaks[i0] + (peaks[i1] - peaks[i0]) * frac;
          }

          if (clip.fadeInSec > 0 && clipTime < clip.fadeInSec) {
            amp *= Math.max(0.05, clipTime / clip.fadeInSec);
          }
          const distFromEnd = clip.durationSec - clipTime;
          if (clip.fadeOutSec > 0 && distFromEnd < clip.fadeOutSec) {
            amp *= Math.max(0.05, distFromEnd / clip.fadeOutSec);
          }

          if (amp > 1) {
            const bh = Math.max(2, (amp / 100) * maxAmpH);
            const bx = cx + innerPadX + b * barStep;
            g.rect(bx, midY - bh / 2, barW, bh).fill({
              color: waveColor,
              alpha: isSel ? 0.96 : 0.82
            });
          }
        }

        // Fade-in & Fade-out envelope shading
        if (clip.fadeInSec > 0) {
          const fw = Math.min(cw * 0.45, clip.fadeInSec * pxPerSec);
          g.moveTo(cx, laneTop + clipH)
            .lineTo(cx, laneTop)
            .lineTo(cx + fw, laneTop)
            .closePath()
            .fill({ color: isDark ? 0x080b0e : 0xffffff, alpha: 0.35 });
        }
        if (clip.fadeOutSec > 0) {
          const fw = Math.min(cw * 0.45, clip.fadeOutSec * pxPerSec);
          g.moveTo(cx + cw, laneTop + clipH)
            .lineTo(cx + cw, laneTop)
            .lineTo(cx + cw - fw, laneTop)
            .closePath()
            .fill({ color: isDark ? 0x080b0e : 0xffffff, alpha: 0.35 });
        }
      }
    });

    // Playhead & stereo meter drawn separately by overlayGraphics so 60fps ticks do zero waveform rebuilds
  }

  function redrawOverlay() {
    if (!pixiApp || !overlayGraphics) return;
    const g = overlayGraphics;
    const w = pixiApp.screen.width;
    const h = pixiApp.screen.height;
    g.clear();

    const isDark = themeStore.mode === 'dark';
    const rawHex = isDark ? themeStore.accent.hexDark : themeStore.accent.hexLight;
    const accentHex = Number.parseInt(rawHex.slice(1), 16) || (isDark ? 0x22d3ee : 0x0891b2);
    const bgGrid = isDark ? 0x162028 : 0xd2e6ed;

    // 6. Playhead with soft trail
    const px = playheadSec * pxPerSec - scrollX;
    if (px >= -24 && px <= w + 24) {
      g.rect(px - 18, RULER_HEIGHT, 18, h - RULER_HEIGHT).fill({
        color: accentHex,
        alpha: 0.1
      });
      g.moveTo(px, 0).lineTo(px, h).stroke({ color: accentHex, width: 2 });
      g.circle(px, RULER_HEIGHT / 2, 4.5).fill({ color: accentHex });
    }

    // 7. Eased top-right stereo meter indicator
    const meterW = Math.min(120, Math.max(2, meterPeak * 120));
    g.roundRect(w - 132, 8, 120, 10, 5).fill({ color: bgGrid });
    g.roundRect(w - 132, 8, meterW, 10, 5).fill({ color: accentHex });
  }

  onMount(() => {
    let mounted = true;
    (async () => {
      if (!canvasEl || !wrapperEl) return;
      const PIXI = await import('pixi.js');
      const app = new PIXI.Application();
      await app.init({
        canvas: canvasEl,
        resizeTo: wrapperEl,
        preference: 'webgpu',
        antialias: true,
        backgroundAlpha: 0
      });
      if (!mounted) {
        app.destroy(true);
        return;
      }

      pixiApp = app;
      stageGraphics = new PIXI.Graphics();
      overlayGraphics = new PIXI.Graphics();
      app.stage.addChild(stageGraphics);
      app.stage.addChild(overlayGraphics);
      rendererLabel = app.renderer.type === PIXI.RendererType.WEBGPU ? 'WebGPU Canvas' : 'WebGL2 Canvas';
      redrawCanvas();
      redrawOverlay();
    })();

    const observer =
      wrapperEl && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (pixiApp) {
              pixiApp.resize();
              redrawCanvas();
              redrawOverlay();
            }
          })
        : null;
    if (observer && wrapperEl) {
      observer.observe(wrapperEl);
    }

    return () => {
      mounted = false;
      observer?.disconnect();
      pixiApp?.destroy(true);
      pixiApp = null;
      stageGraphics = null;
      overlayGraphics = null;
    };
  });

  $effect(() => {
    const trackCount = tracks.length;
    void trackCount;
    if (pixiApp && wrapperEl) {
      requestAnimationFrame(() => {
        pixiApp?.resize();
        redrawCanvas();
        redrawOverlay();
      });
    }
  });

  $effect(() => {
    void themeStore.mode;
    void themeStore.accent;
    void tracks;
    void selectedTrackId;
    void selectedClipId;
    void bpm;
    void loopEnabled;
    void loopStartSec;
    void loopEndSec;
    void pxPerSec;
    void scrollX;
    redrawCanvas();
  });

  $effect(() => {
    void playheadSec;
    void meterPeak;
    void pxPerSec;
    void scrollX;
    void themeStore.mode;
    void themeStore.accent;
    redrawOverlay();
  });

  function hitTestClip(clientX: number, clientY: number): {
    track: TrackChannel;
    clip: TimelineClip;
    nearRightEdge: boolean;
  } | null {
    if (!canvasEl) return null;
    const rect = canvasEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (y < RULER_HEIGHT) return null;

    const trackIdx = Math.floor((y - RULER_HEIGHT) / TRACK_HEIGHT);
    const track = tracks[trackIdx];
    if (!track) return null;

    const sec = (x + scrollX) / pxPerSec;
    for (let i = track.clips.length - 1; i >= 0; i--) {
      const clip = track.clips[i];
      if (sec >= clip.startSec && sec <= clip.startSec + clip.durationSec) {
        const rightEdgePx = (clip.startSec + clip.durationSec) * pxPerSec - scrollX;
        return { track, clip, nearRightEdge: Math.abs(x - rightEdgePx) <= 10 };
      }
    }
    return null;
  }

  function handlePointerDown(e: PointerEvent) {
    if (e.button !== 0 || !canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (y <= RULER_HEIGHT) {
      dragState = null;
      onSeek(snapSec((x + scrollX) / pxPerSec));
      return;
    }

    const hit = hitTestClip(e.clientX, e.clientY);
    if (hit) {
      onSelectClip(hit.track.id, hit.clip.id);
      dragState = {
        mode: hit.nearRightEdge ? 'trim' : 'move',
        clipId: hit.clip.id,
        trackId: hit.track.id,
        startClientX: e.clientX,
        origStartSec: hit.clip.startSec,
        origDurationSec: hit.clip.durationSec
      };
    } else {
      dragState = null;
      const rawIdx = Math.floor((y - RULER_HEIGHT) / TRACK_HEIGHT);
      if (rawIdx >= 0 && rawIdx < tracks.length) {
        onSelectClip(tracks[rawIdx].id, null);
      }
      onSeek(snapSec((x + scrollX) / pxPerSec));
    }
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragState || !canvasEl) return;
    if ((e.buttons & 1) === 0) {
      dragState = null;
      return;
    }
    const rect = canvasEl.getBoundingClientRect();
    const dxSec = (e.clientX - dragState.startClientX) / pxPerSec;

    if (dragState.mode === 'move' && dragState.clipId && dragState.trackId) {
      const y = e.clientY - rect.top;
      const targetIdx = Math.max(
        0,
        Math.min(tracks.length - 1, Math.floor((y - RULER_HEIGHT) / TRACK_HEIGHT))
      );
      const toTrackId = tracks[targetIdx]?.id ?? dragState.trackId;
      onMoveClip(
        dragState.clipId,
        dragState.trackId,
        toTrackId,
        snapSec(dragState.origStartSec + dxSec)
      );
      dragState.trackId = toTrackId;
    } else if (dragState.mode === 'trim' && dragState.clipId && dragState.trackId) {
      const nextDur = Math.max(0.25, snapSec(dragState.origDurationSec + dxSec));
      onTrimClip(dragState.trackId, dragState.clipId, nextDur);
    }
  }

  function handlePointerUp() {
    dragState = null;
  }

  function handleWheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.88;
      pxPerSec = Math.max(16, Math.min(220, pxPerSec * factor));
    } else {
      scrollX = Math.max(0, scrollX + e.deltaX + (e.shiftKey ? e.deltaY : 0));
    }
  }

  function handleDrop(e: DropEventWithDrag) {
    e.preventDefault();
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const trackIdx = Math.max(
      0,
      Math.min(tracks.length - 1, Math.floor((y - RULER_HEIGHT) / TRACK_HEIGHT))
    );
    const targetTrackId = tracks[trackIdx]?.id ?? selectedTrackId;
    const startSec = snapSec((x + scrollX) / pxPerSec);

    const samplePayload = e.dataTransfer?.getData('application/x-riffmesh-sample');
    if (samplePayload) {
      onDropSampleData(targetTrackId, startSec, samplePayload);
      return;
    }

    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      onDropLocalFiles(targetTrackId, startSec, e.dataTransfer.files);
    }
  }

  function handleContextMenu(e: MouseEvent) {
    e.preventDefault();
    if (!canvasEl || !onContextMenu) return;
    const rect = canvasEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const timeSec = snapSec((x + scrollX) / pxPerSec);
    const hit = hitTestClip(e.clientX, e.clientY);

    if (hit) {
      onSelectClip(hit.track.id, hit.clip.id);
      onContextMenu({
        clientX: e.clientX,
        clientY: e.clientY,
        trackId: hit.track.id,
        clipId: hit.clip.id,
        timeSec
      });
      return;
    }

    const rawTrackIdx = Math.floor((y - RULER_HEIGHT) / TRACK_HEIGHT);
    if (rawTrackIdx < 0 || rawTrackIdx >= tracks.length) {
      onContextMenu({
        clientX: e.clientX,
        clientY: e.clientY,
        trackId: null,
        clipId: null,
        timeSec
      });
      return;
    }

    const track = tracks[rawTrackIdx];
    if (track) {
      onSelectClip(track.id, null);
      onContextMenu({
        clientX: e.clientX,
        clientY: e.clientY,
        trackId: track.id,
        clipId: null,
        timeSec
      });
    }
  }

  const canvasMinHeight = $derived(Math.max(420, RULER_HEIGHT + tracks.length * TRACK_HEIGHT + 160));

  type DropEventWithDrag = DragEvent;
</script>

<svelte:window onpointerup={handlePointerUp} onpointercancel={handlePointerUp} />

<div class="flex min-w-0 flex-1 flex-col overflow-hidden">
  <div class="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-1.5 font-mono-spec text-[10px] text-[var(--text-muted)]">
    <span>{rendererLabel} · Drag samples onto tracks · Right-click track, clip, or empty space</span>
    <span>Zoom: {Math.round(pxPerSec)}px/s (Ctrl+Scroll)</span>
  </div>

  <div
    bind:this={wrapperEl}
    role="region"
    aria-label="Multi-track timeline canvas"
    style="min-height: {canvasMinHeight}px;"
    ondragover={(e) => e.preventDefault()}
    ondrop={handleDrop}
    class="relative flex-1 overflow-hidden bg-[var(--bg)]"
  >
    <canvas
      bind:this={canvasEl}
      onpointerdown={handlePointerDown}
      onpointermove={handlePointerMove}
      onpointerup={handlePointerUp}
      onpointercancel={handlePointerUp}
      onwheel={handleWheel}
      oncontextmenu={handleContextMenu}
      class="block h-full w-full cursor-crosshair touch-none"
    ></canvas>
  </div>
</div>
