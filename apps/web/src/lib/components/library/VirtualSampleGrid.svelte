<script lang="ts">
  import { onMount } from 'svelte';
  import type { RiffmeshSample } from '@riffmesh/commons-client';
  import SampleCard from './SampleCard.svelte';

  interface Props {
    samples: RiffmeshSample[];
    loading: boolean;
    peaksById: Record<string, number[]>;
    favoriteIds: string[];
    hasMore: boolean;
    loadingMore: boolean;
    onLoadMore: () => void;
    onOpenDetail: (sample: RiffmeshSample) => void;
    onToggleFavorite: (id: string) => void;
  }

  let {
    samples,
    loading,
    peaksById,
    favoriteIds,
    hasMore,
    loadingMore,
    onLoadMore,
    onOpenDetail,
    onToggleFavorite
  }: Props = $props();

  const ROW_HEIGHT_PX = 210;
  let cols = $state(3);
  let visibleRowStart = $state(0);
  let visibleRowEnd = $state(12);
  let containerEl: HTMLDivElement | null = $state(null);

  function updateVirtualWindow() {
    const w = window.innerWidth;
    cols = w >= 1024 ? 3 : w >= 640 ? 2 : 1;

    if (!containerEl) return;
    const rect = containerEl.getBoundingClientRect();
    const scrollIntoGrid = Math.max(0, -rect.top);
    const viewportRows = Math.ceil(window.innerHeight / ROW_HEIGHT_PX) + 4;
    const startRow = Math.max(0, Math.floor(scrollIntoGrid / ROW_HEIGHT_PX) - 2);

    visibleRowStart = startRow;
    visibleRowEnd = startRow + viewportRows;
  }

  onMount(() => {
    updateVirtualWindow();
    window.addEventListener('scroll', updateVirtualWindow, { passive: true });
    window.addEventListener('resize', updateVirtualWindow, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateVirtualWindow);
      window.removeEventListener('resize', updateVirtualWindow);
    };
  });

  const totalRows = $derived(Math.ceil(samples.length / cols));
  const startIdx = $derived(Math.min(samples.length, visibleRowStart * cols));
  const endIdx = $derived(Math.min(samples.length, (visibleRowEnd + 1) * cols));
  const visibleSlice = $derived(samples.slice(startIdx, endIdx));
  const topSpacerPx = $derived(visibleRowStart * ROW_HEIGHT_PX);
  const bottomSpacerPx = $derived(
    Math.max(0, (totalRows - Math.min(totalRows, visibleRowEnd + 1)) * ROW_HEIGHT_PX)
  );
</script>

{#if loading}
  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
    {#each [0, 1, 2, 3, 4, 5] as idx (idx)}
      <div class="h-44 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
        <div class="flex items-center gap-3">
          <div class="h-9 w-9 rounded-full bg-[var(--border)]"></div>
          <div class="flex-1 space-y-2">
            <div class="h-3.5 w-2/3 rounded bg-[var(--border)]"></div>
            <div class="h-2.5 w-1/3 rounded bg-[var(--border)]"></div>
          </div>
        </div>
        <div class="mt-6 h-8 w-full rounded bg-[var(--border)]"></div>
      </div>
    {/each}
  </div>
{:else if samples.length === 0}
  <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-10 text-center">
    <p class="text-sm font-medium text-[var(--text)]">No matching open-licensed audio found.</p>
    <p class="mt-1 text-xs text-[var(--text-muted)]">
      Try another search term or broaden your license/type filters.
    </p>
  </div>
{:else}
  <div bind:this={containerEl}>
    {#if topSpacerPx > 0}
      <div style="height: {topSpacerPx}px" aria-hidden="true"></div>
    {/if}

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each visibleSlice as sample (sample.id)}
        <SampleCard
          {sample}
          peaks={peaksById[sample.id]}
          isFavorite={favoriteIds.includes(sample.id)}
          {onOpenDetail}
          {onToggleFavorite}
        />
      {/each}
    </div>

    {#if bottomSpacerPx > 0}
      <div style="height: {bottomSpacerPx}px" aria-hidden="true"></div>
    {/if}
  </div>

  {#if hasMore}
    <div class="mt-8 flex justify-center">
      <button
        type="button"
        onclick={onLoadMore}
        disabled={loadingMore}
        class="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 py-2.5 text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--accent-soft)] disabled:opacity-50 cursor-pointer"
      >
        {loadingMore ? 'Loading more samples…' : 'Load More from Wikimedia Commons'}
      </button>
    </div>
  {/if}
{/if}
