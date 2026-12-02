<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Pause, Play, Plus, X } from 'lucide-svelte';
  import { formatAudioTime, isTextEntryTarget, playerStore } from '$lib/stores/player.svelte';

  const sample = $derived(playerStore.currentSample);
  const total = $derived(playerStore.duration || sample?.durationSec || 0);
  const pct = $derived(
    total > 0 ? Math.min(100, (playerStore.currentTime / total) * 100) : 0
  );

  function handleGlobalSpacebar(e: KeyboardEvent) {
    if (!sample) return;
    if (page.url.pathname === '/studio' || page.url.pathname.startsWith('/p/')) return;
    if (isTextEntryTarget(e.target)) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (e.target instanceof HTMLElement) e.target.blur();
      playerStore.togglePlay();
    }
  }
</script>

<svelte:window onkeydown={handleGlobalSpacebar} />

{#if sample}
  <aside
    aria-label="Global audio mini player"
    class="fixed inset-x-0 bottom-4 z-50 mx-auto max-w-4xl px-4"
  >
    <div class="glass-surface rounded-2xl px-4 py-3 shadow-[0_16px_48px_rgba(0,0,0,0.45)]">
      <div class="flex items-center justify-between gap-4">
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onclick={() => playerStore.togglePlay()}
            aria-label={playerStore.isPlaying ? 'Pause preview' : 'Play preview'}
            class="accent-shift flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] transition-transform hover:scale-105 cursor-pointer"
          >
            {#if playerStore.isPlaying}
              <Pause class="h-4 w-4 fill-current" />
            {:else}
              <Play class="h-4 w-4 translate-x-[1px] fill-current" />
            {/if}
          </button>

          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <p class="truncate text-sm font-medium text-[var(--text)]">{sample.title}</p>
              <span class="hidden rounded-full border border-[var(--border)] px-2 py-0.5 font-mono-spec text-[10px] text-[var(--text-muted)] sm:inline-block">
                {sample.license}
              </span>
            </div>
            <p class="truncate text-xs text-[var(--text-muted)]">
              {playerStore.isBuffering ? 'Buffering audio…' : `${sample.authorName} · ${sample.source === 'commons' ? 'Wikimedia Commons' : 'Riffmesh'}`}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <a
            href={resolve('/studio')}
            onclick={() => playerStore.addToStudioQueue(sample)}
            class="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
          >
            <Plus class="h-3.5 w-3.5 text-[var(--accent)]" />
            Add to Studio
          </a>
          <button
            type="button"
            onclick={() => playerStore.stop()}
            aria-label="Close mini player"
            class="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--text)] cursor-pointer"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="mt-2.5 flex items-center gap-3">
        <span class="w-9 font-mono-spec text-[11px] text-[var(--text-muted)]">
          {formatAudioTime(playerStore.currentTime)}
        </span>
        <div
          role="slider"
          tabindex="0"
          aria-label="Seek preview"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.floor(playerStore.currentTime)}
          onclick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            playerStore.seek(ratio * total);
          }}
          onkeydown={(e) => {
            if (e.key === 'ArrowRight') playerStore.seek(playerStore.currentTime + 5);
            if (e.key === 'ArrowLeft') playerStore.seek(playerStore.currentTime - 5);
          }}
          class="relative h-1.5 flex-1 cursor-pointer overflow-hidden rounded-full bg-[var(--border)]"
        >
          <div
            class="accent-shift h-full rounded-full bg-[var(--accent)] transition-[width] duration-150"
            style="width: {pct}%"
          ></div>
        </div>
        <span class="w-9 text-right font-mono-spec text-[11px] text-[var(--text-muted)]">
          {formatAudioTime(total)}
        </span>
      </div>
    </div>
  </aside>
{/if}
