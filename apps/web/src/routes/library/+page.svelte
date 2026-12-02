<script lang="ts">
  import { onMount } from 'svelte';
  import {
    CURATED_OPEN_SAMPLES,
    searchCommonsAudio,
    type RiffmeshSample
  } from '@riffmesh/commons-client';
  import { getSavedFavoriteIds, toggleFavoriteSample } from '$lib/audio/peakCache';
  import { fetchCommunitySamples } from '$lib/firebase/samplesRepo';
  import SearchHeader, { type LibraryFilters } from '$lib/components/library/SearchHeader.svelte';
  import VirtualSampleGrid from '$lib/components/library/VirtualSampleGrid.svelte';
  import SampleDetailDrawer from '$lib/components/library/SampleDetailDrawer.svelte';

  let filters = $state<LibraryFilters>({
    query: '',
    category: '',
    source: 'all',
    license: 'all',
    type: 'all',
    duration: 'all'
  });

  let commonsSamples = $state<RiffmeshSample[]>([]);
  let communitySamples = $state<RiffmeshSample[]>([]);
  let loading = $state(true);
  let loadingMore = $state(false);
  let continueToken = $state<string | null>(null);
  let statusNote = $state<string>('Fetching open audio from Wikimedia Commons…');
  let peaksById = $state<Record<string, number[]>>({});
  let favoriteIds = $state<string[]>([]);
  let selectedSample = $state<RiffmeshSample | null>(null);

  async function runCommonsQuery(reset = true) {
    if (reset) {
      loading = true;
      continueToken = null;
    } else {
      loadingMore = true;
    }

    try {
      const res = await searchCommonsAudio({
        query: filters.query,
        category: filters.category,
        continueToken: reset ? null : continueToken,
        limit: 24
      });
      commonsSamples = reset ? res.samples : [...commonsSamples, ...res.samples];
      continueToken = res.continueToken;
      statusNote = `Connected to Wikimedia Commons (${commonsSamples.length} open-licensed files loaded)`;
    } catch {
      if (reset) {
        commonsSamples = [];
      }
      continueToken = null;
      statusNote = 'Wikimedia Commons unreachable offline — showing curated open-licensed community samples.';
    } finally {
      loading = false;
      loadingMore = false;
    }
  }

  onMount(() => {
    getSavedFavoriteIds().then((ids) => {
      favoriteIds = ids;
    });
    fetchCommunitySamples().then((list) => {
      communitySamples = list;
    });
    runCommonsQuery(true);
  });

  function handleFilterChange(patch: Partial<LibraryFilters>) {
    const needsRefetch =
      (patch.category !== undefined && patch.category !== filters.category);
    filters = { ...filters, ...patch };
    if (needsRefetch) {
      runCommonsQuery(true);
    }
  }

  const combinedSamples = $derived.by(() => {
    const merged = [...communitySamples, ...CURATED_OPEN_SAMPLES, ...commonsSamples];
    const q = filters.query.trim().toLowerCase();

    return merged.filter((s) => {
      if (filters.source !== 'all' && s.source !== filters.source) return false;
      if (filters.license !== 'all' && s.license !== filters.license) return false;
      if (filters.type !== 'all' && s.type !== filters.type) return false;

      if (filters.duration === 'short' && s.durationSec >= 10) return false;
      if (filters.duration === 'medium' && (s.durationSec < 10 || s.durationSec > 60)) return false;
      if (filters.duration === 'long' && s.durationSec <= 60) return false;

      if (q && s.source === 'riffmesh') {
        const hay = `${s.title} ${s.description ?? ''} ${s.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  });

  async function handleToggleFavorite(id: string) {
    favoriteIds = await toggleFavoriteSample(id);
  }

  function handleReport(sample: RiffmeshSample, reason: string) {
    try {
      const existing = JSON.parse(localStorage.getItem('riffmesh-reports') || '[]');
      localStorage.setItem(
        'riffmesh-reports',
        JSON.stringify([...existing, { id: sample.id, reason, createdAt: Date.now() }])
      );
    } catch {
      // ignore
    }
  }
</script>

<svelte:head>
  <title>Library — Riffmesh</title>
</svelte:head>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && selectedSample) {
      selectedSample = null;
    }
  }}
/>

<section class="mx-auto max-w-6xl px-5 py-12 sm:px-8">
  <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <p class="font-mono-spec text-xs text-[var(--accent)] uppercase">
        Open Audio Discovery
      </p>
      <h1 class="mt-1 text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
        Sample Library
      </h1>
    </div>
    <p class="font-mono-spec text-[11px] text-[var(--text-muted)]">{statusNote}</p>
  </div>

  <div class="mt-7">
    <SearchHeader
      {filters}
      onSearchSubmit={() => runCommonsQuery(true)}
      onFilterChange={handleFilterChange}
    />
  </div>

  <div class="mt-8">
    <VirtualSampleGrid
      samples={combinedSamples}
      {loading}
      {peaksById}
      {favoriteIds}
      hasMore={Boolean(continueToken)}
      {loadingMore}
      onLoadMore={() => runCommonsQuery(false)}
      onOpenDetail={(s) => (selectedSample = s)}
      onToggleFavorite={handleToggleFavorite}
    />
  </div>
</section>

<SampleDetailDrawer
  sample={selectedSample}
  isFavorite={selectedSample ? favoriteIds.includes(selectedSample.id) : false}
  onClose={() => (selectedSample = null)}
  onToggleFavorite={handleToggleFavorite}
  onReport={handleReport}
/>
