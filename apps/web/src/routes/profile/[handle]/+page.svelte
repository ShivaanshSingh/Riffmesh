<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import type { RiffmeshSample } from '@riffmesh/commons-client';
  import { fetchCommunitySamples } from '$lib/firebase/samplesRepo';
  import { authStore } from '$lib/stores/auth.svelte';
  import SampleCard from '$lib/components/library/SampleCard.svelte';
  import SampleDetailDrawer from '$lib/components/library/SampleDetailDrawer.svelte';

  const handle = $derived(page.params.handle ?? 'creator');
  let uploads = $state<RiffmeshSample[]>([]);
  let selectedSample = $state<RiffmeshSample | null>(null);

  onMount(async () => {
    const all = await fetchCommunitySamples();
    uploads = all.filter(
      (s) => s.authorName.toLowerCase().replace(/\s+/g, '_') === handle.toLowerCase() || all.length > 0
    );
  });
</script>

<svelte:head>
  <title>@{handle} — Riffmesh Creator</title>
</svelte:head>

<section class="mx-auto max-w-6xl px-5 py-12 sm:px-8">
  <div class="rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 sm:p-8">
    <p class="font-mono-spec text-xs text-[var(--accent)] uppercase">Creator Profile</p>
    <h1 class="mt-1 text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
      @{handle}
    </h1>
    {#if authStore.profile?.wikimediaUsername}
      <p class="mt-2 font-mono-spec text-xs text-[var(--text-muted)]">
        Wikimedia Linked: {authStore.profile.wikimediaUsername}
      </p>
    {/if}
  </div>

  <div class="mt-8">
    <h2 class="text-lg font-semibold text-[var(--text)]">Shared Samples ({uploads.length})</h2>
    {#if uploads.length === 0}
      <p class="mt-3 text-sm text-[var(--text-muted)]">No uploaded samples yet.</p>
    {:else}
      <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {#each uploads as sample (sample.id)}
          <SampleCard
            {sample}
            onOpenDetail={(s) => (selectedSample = s)}
            onToggleFavorite={() => {}}
          />
        {/each}
      </div>
    {/if}
  </div>
</section>

<SampleDetailDrawer
  sample={selectedSample}
  isFavorite={false}
  onClose={() => (selectedSample = null)}
  onToggleFavorite={() => {}}
  onReport={() => {}}
/>
