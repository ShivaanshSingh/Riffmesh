<script lang="ts">
  import { resolve } from '$app/paths';
  import { Check, Copy, Download, ExternalLink, Flag, Heart, Pause, Play, Plus, X } from 'lucide-svelte';
  import { generateSeedPeaks } from '@riffmesh/audio-engine';
  import type { RiffmeshSample } from '@riffmesh/commons-client';
  import { analyzeAudioUrlToPeaks } from '$lib/audio/peakCache';
  import { formatAudioTime, playerStore } from '$lib/stores/player.svelte';
  import { themeStore } from '$lib/stores/theme.svelte';

  interface Props {
    sample: RiffmeshSample | null;
    isFavorite: boolean;
    onClose: () => void;
    onToggleFavorite: (id: string) => void;
    onReport: (sample: RiffmeshSample, reason: string) => void;
  }

  let { sample, isFavorite, onClose, onToggleFavorite, onReport }: Props = $props();

  let waveCanvas: HTMLCanvasElement | null = $state(null);
  let specCanvas: HTMLCanvasElement | null = $state(null);
  let peaks = $state<number[]>([]);
  let spectrogram = $state<number[][]>([]);
  let copiedAttr = $state(false);
  let showReport = $state(false);
  let reportReason = $state('license-mismatch');
  let reportSubmitted = $state(false);
  let addedToStudio = $state(false);

  $effect(() => {
    const active = sample;
    if (!active) return;

    peaks = generateSeedPeaks(active.id, 96);
    spectrogram = [];
    copiedAttr = false;
    showReport = false;
    reportSubmitted = false;
    addedToStudio = false;

    analyzeAudioUrlToPeaks(active.id, active.audioUrl, 96).then((analysis) => {
      if (sample?.id !== active.id) return;
      peaks = analysis.peaks;
      spectrogram = analysis.spectrogram ?? [];
    });
  });

  $effect(() => {
    void themeStore.mode;
    void themeStore.accent;
    if (!waveCanvas || peaks.length === 0) return;
    const ctx = waveCanvas.getContext('2d');
    if (!ctx) return;
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const accent =
      themeStore.mode === 'dark' ? themeStore.accent.hexDark : themeStore.accent.hexLight;

    const barW = w / peaks.length;
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(0, h / 2 - 0.5, w, 1);

    peaks.forEach((p, idx) => {
      if (p <= 1) return;
      const barH = Math.max(2, (p / 100) * (h - 8));
      const x = idx * barW;
      const y = (h - barH) / 2;
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(x + 0.5, y, Math.max(1.25, barW - 1), barH);
    });
    ctx.globalAlpha = 1;
  });

  $effect(() => {
    void themeStore.mode;
    void themeStore.accent;
    if (!specCanvas) return;
    const ctx = specCanvas.getContext('2d');
    if (!ctx) return;
    const w = specCanvas.width;
    const h = specCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const accentRgb =
      themeStore.mode === 'dark' ? themeStore.accent.rgbDark : themeStore.accent.rgbLight;

    const cols = spectrogram.length > 0 ? spectrogram : peaks.slice(0, 48).map((v) =>
      Array.from({ length: 16 }, (_, r) => Math.max(0.06, (v / 100) * (1 - r / 18)))
    );

    const cw = w / cols.length;
    const rh = h / (cols[0]?.length || 16);
    cols.forEach((col, cx) => {
      col.forEach((mag, ry) => {
        ctx.fillStyle = `rgba(${accentRgb}, ${Math.min(0.95, mag)})`;
        ctx.fillRect(cx * cw, h - (ry + 1) * rh, Math.ceil(cw), Math.ceil(rh));
      });
    });
  });

  async function copyAttribution() {
    if (!sample) return;
    try {
      await navigator.clipboard.writeText(sample.attributionText);
      copiedAttr = true;
      window.setTimeout(() => (copiedAttr = false), 2000);
    } catch {
      // ignore
    }
  }

  function downloadAttributionTxt(s: RiffmeshSample) {
    const content = [
      `RIFFMESH SAMPLE ATTRIBUTION`,
      `===========================`,
      `Title: ${s.title}`,
      `Author: ${s.authorName}`,
      `License: ${s.license}`,
      `Source: ${s.sourceUrl}`,
      ``,
      `Recommended credit:`,
      s.attributionText
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${s.title.replace(/[^a-z0-9_-]/gi, '_')}_ATTRIBUTION.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

{#if sample}
  <div class="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs">
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${sample.title}`}
      class="enter-rise flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-[var(--border)] bg-[var(--bg)] p-6 shadow-2xl"
    >
      <div class="space-y-6">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <span class="font-mono-spec text-[11px] text-[var(--accent)] uppercase">
              {sample.source === 'commons' ? 'Wikimedia Commons' : 'Riffmesh Community'} · {sample.type}
            </span>
            <h2 class="mt-1 text-xl font-semibold tracking-tight text-[var(--text)]">
              {sample.title}
            </h2>
            <p class="mt-0.5 text-sm text-[var(--text-muted)]">by {sample.authorName}</p>
          </div>

          <button
            type="button"
            onclick={onClose}
            aria-label="Close detail drawer"
            class="rounded-full border border-[var(--border)] p-2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Play trigger + Waveform & Spectrogram -->
        <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 space-y-4">
          <div class="flex items-center justify-between">
            <button
              type="button"
              onclick={() => playerStore.playSample(sample)}
              class="accent-shift inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
            >
              {#if playerStore.currentSample?.id === sample.id && playerStore.isPlaying}
                <Pause class="h-3.5 w-3.5 fill-current" />
                Pause Preview
              {:else}
                <Play class="h-3.5 w-3.5 fill-current" />
                Play Preview
              {/if}
            </button>
            <span class="font-mono-spec text-xs text-[var(--text-muted)]">
              {formatAudioTime(sample.durationSec)} · {sample.mimeType}
            </span>
          </div>

          <div>
            <p class="mb-1.5 font-mono-spec text-[10px] text-[var(--text-muted)] uppercase">
              Waveform Peaks (Worker Precomputed)
            </p>
            <canvas bind:this={waveCanvas} width="420" height="72" class="h-18 w-full rounded-lg bg-[var(--bg)]"></canvas>
          </div>

          <div>
            <p class="mb-1.5 font-mono-spec text-[10px] text-[var(--text-muted)] uppercase">
              Frequency Spectrogram
            </p>
            <canvas bind:this={specCanvas} width="420" height="64" class="h-16 w-full rounded-lg bg-[var(--bg)]"></canvas>
          </div>
        </div>

        {#if sample.description}
          <p class="text-sm leading-relaxed text-[var(--text-muted)]">{sample.description}</p>
        {/if}

        <!-- License & Attribution -->
        <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-[var(--text)]">License &amp; Attribution</span>
            <span class="rounded-full border border-[var(--border)] px-2.5 py-0.5 font-mono-spec text-[11px] text-[var(--accent)]">
              {sample.license}
            </span>
          </div>

          <p class="rounded-xl bg-[var(--bg)] p-3 font-mono-spec text-[11px] leading-relaxed text-[var(--text-muted)]">
            {sample.attributionText}
          </p>

          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              onclick={copyAttribution}
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
            >
              {#if copiedAttr}
                <Check class="h-3.5 w-3.5 text-[var(--accent)]" />
                Copied Attribution
              {:else}
                <Copy class="h-3.5 w-3.5" />
                Copy Attribution
              {/if}
            </button>

            <a
              href={sample.sourceUrl}
              target="_blank"
              rel="external noreferrer"
              class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text)] hover:border-[var(--border-strong)]"
            >
              View Source <ExternalLink class="h-3 w-3" />
            </a>
          </div>
        </div>

        <!-- Primary Actions -->
        <div class="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onclick={() => {
              playerStore.addToStudioQueue(sample);
              addedToStudio = true;
            }}
            class="accent-shift inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
          >
            <Plus class="h-4 w-4" />
            {addedToStudio ? 'Queued for Studio' : 'Add to Project'}
          </button>

          {#if sample.audioUrl}
            <a
              href={sample.audioUrl}
              download
              target="_blank"
              rel="external noreferrer"
              onclick={() => downloadAttributionTxt(sample)}
              class="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)]"
            >
              <Download class="h-4 w-4" />
              Download + License
            </a>
          {:else}
            <button
              type="button"
              onclick={() => downloadAttributionTxt(sample)}
              class="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
            >
              <Download class="h-4 w-4" />
              Save Attribution
            </button>
          {/if}

          <button
            type="button"
            onclick={() => onToggleFavorite(sample.id)}
            class="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            <Heart class="h-3.5 w-3.5 {isFavorite ? 'fill-current text-[var(--accent)]' : ''}" />
            {isFavorite ? 'Saved in Favorites' : 'Save to Collection'}
          </button>

          <button
            type="button"
            onclick={() => (showReport = !showReport)}
            class="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <Flag class="h-3.5 w-3.5" />
            Report Sample
          </button>
        </div>

        {#if addedToStudio}
          <a
            href={resolve('/studio')}
            class="block text-center font-mono-spec text-xs text-[var(--accent)] hover:underline"
          >
            Open Studio ({playerStore.studioQueue.length} queued) →
          </a>
        {/if}

        {#if showReport}
          <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 space-y-3">
            <p class="text-xs font-medium text-[var(--text)]">Flag sample for moderation</p>
            <select
              bind:value={reportReason}
              class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
            >
              <option value="license-mismatch">License mismatch / Non-open</option>
              <option value="copyright">Copyright concern</option>
              <option value="offensive">Inappropriate content</option>
              <option value="spam">Broken audio / Spam</option>
            </select>
            <button
              type="button"
              onclick={() => {
                onReport(sample, reportReason);
                reportSubmitted = true;
              }}
              class="rounded-full bg-[var(--text)] px-4 py-1.5 text-xs font-medium text-[var(--bg)] cursor-pointer"
            >
              {reportSubmitted ? 'Report Queued' : 'Submit Report'}
            </button>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
