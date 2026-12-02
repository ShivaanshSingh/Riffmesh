<script lang="ts">
  import { Heart, Pause, Play } from 'lucide-svelte';
  import { generateSeedPeaks } from '@riffmesh/audio-engine';
  import type { RiffmeshSample } from '@riffmesh/commons-client';
  import { formatAudioTime, playerStore } from '$lib/stores/player.svelte';

  interface Props {
    sample: RiffmeshSample;
    peaks?: number[];
    isFavorite?: boolean;
    onOpenDetail: (sample: RiffmeshSample) => void;
    onToggleFavorite: (id: string) => void;
  }

  let {
    sample,
    peaks,
    isFavorite = false,
    onOpenDetail,
    onToggleFavorite
  }: Props = $props();

  const bars = $derived(peaks && peaks.length > 0 ? peaks : generateSeedPeaks(sample.id, 36));
  const isActive = $derived(playerStore.currentSample?.id === sample.id);
  const playingThis = $derived(isActive && playerStore.isPlaying);
</script>

<article
  style="view-transition-name: sample-{sample.id.replace(/[^a-zA-Z0-9_-]/g, '-')}"
  class="riff-card-container group flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 {isActive
    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
    : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'}"
>
  <div>
    <div class="flex items-start justify-between gap-3">
      <div class="flex min-w-0 items-start gap-3">
        <button
          type="button"
          onclick={() => playerStore.playSample(sample)}
          aria-label={playingThis ? `Pause ${sample.title}` : `Preview ${sample.title}`}
          class="accent-shift flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 cursor-pointer {isActive
            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
            : 'bg-[var(--accent-soft)] text-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-fg)]'}"
        >
          {#if playingThis}
            <Pause class="h-3.5 w-3.5 fill-current" />
          {:else}
            <Play class="h-3.5 w-3.5 translate-x-[1px] fill-current" />
          {/if}
        </button>

        <div class="min-w-0">
          <button
            type="button"
            onclick={() => onOpenDetail(sample)}
            class="block w-full truncate text-left text-sm font-semibold text-[var(--text)] hover:text-[var(--accent)] cursor-pointer"
          >
            {sample.title}
          </button>
          <p class="mt-0.5 truncate text-xs text-[var(--text-muted)]">
            {sample.authorName}
          </p>
        </div>
      </div>

      <button
        type="button"
        onclick={() => onToggleFavorite(sample.id)}
        aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
        class="rounded-full p-1.5 transition-colors cursor-pointer {isFavorite
          ? 'text-[var(--accent)]'
          : 'text-[var(--text-muted)] hover:text-[var(--text)]'}"
      >
        <Heart class="h-3.5 w-3.5 {isFavorite ? 'fill-current' : ''}" />
      </button>
    </div>

    <!-- Precomputed Waveform Bars -->
    <button
      type="button"
      onclick={() => onOpenDetail(sample)}
      aria-label={`Inspect waveform for ${sample.title}`}
      class="mt-4 flex h-10 w-full items-center gap-[2px] cursor-pointer"
    >
      {#each bars as h, i (i)}
        <span
          class="flex-1 rounded-full transition-colors"
          style="height: {h}%; background-color: {isActive
            ? 'var(--accent)'
            : 'var(--border-strong)'};"
        ></span>
      {/each}
    </button>
  </div>

  <div class="riff-card-meta mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
    <div class="flex items-center gap-1.5">
      <span class="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono-spec text-[10px] text-[var(--text)]">
        {sample.license}
      </span>
      <span class="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono-spec text-[10px] text-[var(--accent)] uppercase">
        {sample.type}
      </span>
    </div>

    <span class="font-mono-spec text-[11px] text-[var(--text-muted)]">
      {sample.source === 'commons' ? 'Commons' : 'Riffmesh'} · {formatAudioTime(sample.durationSec)}
    </span>
  </div>
</article>
