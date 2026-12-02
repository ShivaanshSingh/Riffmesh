<script lang="ts">
  import { Search } from 'lucide-svelte';
  import {
    COMMONS_AUDIO_CATEGORIES,
    type OpenLicenseCode,
    type SampleType
  } from '@riffmesh/commons-client';

  export interface LibraryFilters {
    query: string;
    category: string;
    source: 'all' | 'commons' | 'riffmesh';
    license: 'all' | OpenLicenseCode;
    type: 'all' | SampleType;
    duration: 'all' | 'short' | 'medium' | 'long';
  }

  interface Props {
    filters: LibraryFilters;
    onSearchSubmit: () => void;
    onFilterChange: (patch: Partial<LibraryFilters>) => void;
  }

  let { filters, onSearchSubmit, onFilterChange }: Props = $props();

  const SAMPLE_TYPES: { id: 'all' | SampleType; label: string }[] = [
    { id: 'all', label: 'All Types' },
    { id: 'sfx', label: 'SFX' },
    { id: 'loop', label: 'Loop' },
    { id: 'one-shot', label: 'One-Shot' },
    { id: 'instrument', label: 'Instrument' },
    { id: 'ambience', label: 'Ambience' },
    { id: 'speech', label: 'Speech' },
    { id: 'music', label: 'Music' }
  ];
</script>

<div class="space-y-4">
  <form
    onsubmit={(e) => {
      e.preventDefault();
      onSearchSubmit();
    }}
    class="flex flex-col gap-3 sm:flex-row"
  >
    <div class="relative flex-1">
      <Search
        class="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
      />
      <input
        type="search"
        value={filters.query}
        oninput={(e) => onFilterChange({ query: e.currentTarget.value })}
        placeholder="Search Wikimedia Commons &amp; Riffmesh (e.g. rain, piano, drum, synth)..."
        aria-label="Search open audio samples"
        class="w-full rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] py-3 pr-4 pl-11 text-sm text-[var(--text)] placeholder-[var(--text-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
      />
    </div>
    <button
      type="submit"
      class="accent-shift rounded-2xl bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)] transition-opacity hover:opacity-90 cursor-pointer"
    >
      Search
    </button>
  </form>

  <!-- Commons Category Pills -->
  <div class="flex flex-wrap items-center gap-2">
    {#each COMMONS_AUDIO_CATEGORIES as cat (cat.id)}
      {@const selected = filters.category === cat.category}
      <button
        type="button"
        onclick={() => onFilterChange({ category: cat.category })}
        class="rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer {selected
          ? 'bg-[var(--text)] text-[var(--bg)]'
          : 'border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]'}"
      >
        {cat.label}
      </button>
    {/each}
  </div>

  <!-- Filter Chips Row -->
  <div class="flex flex-wrap items-center gap-2.5 text-xs">
    <select
      aria-label="Filter by source"
      value={filters.source}
      onchange={(e) =>
        onFilterChange({
          source: e.currentTarget.value as LibraryFilters['source']
        })}
      class="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text)]"
    >
      <option value="all">Source: All</option>
      <option value="commons">Wikimedia Commons</option>
      <option value="riffmesh">Riffmesh Community</option>
    </select>

    <select
      aria-label="Filter by license"
      value={filters.license}
      onchange={(e) =>
        onFilterChange({
          license: e.currentTarget.value as LibraryFilters['license']
        })}
      class="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text)]"
    >
      <option value="all">License: All Open</option>
      <option value="CC0">CC0 (Public Domain)</option>
      <option value="CC-BY-4.0">CC BY</option>
      <option value="CC-BY-SA-4.0">CC BY-SA</option>
      <option value="PD">Public Domain</option>
    </select>

    <select
      aria-label="Filter by sample type"
      value={filters.type}
      onchange={(e) =>
        onFilterChange({
          type: e.currentTarget.value as LibraryFilters['type']
        })}
      class="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text)]"
    >
      {#each SAMPLE_TYPES as t (t.id)}
        <option value={t.id}>{t.label}</option>
      {/each}
    </select>

    <select
      aria-label="Filter by duration"
      value={filters.duration}
      onchange={(e) =>
        onFilterChange({
          duration: e.currentTarget.value as LibraryFilters['duration']
        })}
      class="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text)]"
    >
      <option value="all">Duration: Any</option>
      <option value="short">Short (&lt; 10s)</option>
      <option value="medium">Medium (10s – 60s)</option>
      <option value="long">Long (&gt; 60s)</option>
    </select>
  </div>
</div>
