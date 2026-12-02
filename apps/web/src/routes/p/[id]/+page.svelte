<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { GitFork, Pause, Play } from 'lucide-svelte';
  import { RiffmeshAudioEngine } from '@riffmesh/audio-engine';
  import { loadSharedProject, type RiffmeshProjectDoc } from '$lib/audio/opfsProjects';
  import { isTextEntryTarget } from '$lib/stores/player.svelte';

  const projectId = $derived(page.params.id ?? '');
  let project = $state<RiffmeshProjectDoc | null>(null);
  let loading = $state(true);
  let isPlaying = $state(false);
  let engine: RiffmeshAudioEngine | null = null;

  onMount(() => {
    engine = new RiffmeshAudioEngine((snap) => {
      isPlaying = snap.isPlaying;
    });

    loadSharedProject(projectId).then(async (doc) => {
      project = doc;
      loading = false;
      if (doc && engine) {
        engine.setBpm(doc.bpm);
        for (const s of doc.usedSamples) {
          await engine.loadSampleBuffer(s.id, s.audioUrl);
        }
      }
    });

    return () => {
      engine?.stop();
    };
  });
</script>

<svelte:head>
  <title>{project ? `${project.title} — Riffmesh` : 'Shared Composition — Riffmesh'}</title>
</svelte:head>

<svelte:window
  onkeydown={(e) => {
    if (!project || !engine || isTextEntryTarget(e.target)) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (e.target instanceof HTMLElement) e.target.blur();
      if (isPlaying) engine.pause();
      else void engine.play(project.tracks);
    }
  }}
/>

<section class="mx-auto max-w-4xl px-5 py-14 sm:px-8">
  {#if loading}
    <p class="font-mono-spec text-xs text-[var(--text-muted)]">Loading shared Riffmesh project…</p>
  {:else if !project}
    <div class="rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-8 text-center">
      <h1 class="text-2xl font-semibold text-[var(--text)]">Project not found</h1>
      <p class="mt-2 text-sm text-[var(--text-muted)]">
        This project may be private or stored locally in another browser.
      </p>
      <a
        href={resolve('/studio')}
        class="mt-6 inline-block rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-fg)]"
      >
        Open Riffmesh Studio
      </a>
    </div>
  {:else}
    <div class="rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 sm:p-8 space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span class="font-mono-spec text-[11px] text-[var(--accent)] uppercase">
            Shared Riffmesh Project · {project.derivedLicense}
          </span>
          <h1 class="mt-1 text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
            {project.title}
          </h1>
          <p class="mt-1 font-mono-spec text-xs text-[var(--text-muted)]">
            {project.bpm} BPM · {project.tracks.length} tracks
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            onclick={() => {
              if (!project || !engine) return;
              if (isPlaying) engine.pause();
              else void engine.play(project.tracks);
            }}
            class="accent-shift inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
          >
            {#if isPlaying}
              <Pause class="h-4 w-4 fill-current" /> Pause
            {:else}
              <Play class="h-4 w-4 fill-current" /> Play Mix
            {/if}
          </button>

          <button
            type="button"
            onclick={() => {
              localStorage.setItem('riffmesh-remix-id', project!.id);
              goto(resolve('/studio'));
            }}
            class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg)] px-4 py-2.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
          >
            <GitFork class="h-3.5 w-3.5 text-[var(--accent)]" />
            Remix in Studio
          </button>
        </div>
      </div>

      <div class="border-t border-[var(--border)] pt-5">
        <h2 class="text-xs font-semibold text-[var(--text)] uppercase font-mono-spec">
          Attribution &amp; Sample Credits ({project.usedSamples.length})
        </h2>
        <ul class="mt-3 space-y-2 text-xs text-[var(--text-muted)]">
          {#each project.usedSamples as s (s.id)}
            <li class="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono-spec">
              {s.attributionText}
            </li>
          {/each}
        </ul>
      </div>
    </div>
  {/if}
</section>
