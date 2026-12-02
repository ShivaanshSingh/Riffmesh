<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowRight, AudioWaveform, GitFork, Layers, ShieldCheck } from 'lucide-svelte';
  import { ACCENT_PRESETS, themeStore } from '$lib/stores/theme.svelte';

  const SAMPLE_NODES = [
    {
      title: 'Kyoto Rain Field',
      license: 'CC0',
      source: 'Wikimedia Commons',
      spec: '01:12 · 48kHz',
      preset: ACCENT_PRESETS[0],
      peaks: [22, 48, 72, 44, 86, 60, 35, 92, 68, 42, 76, 52, 28, 84, 58, 40]
    },
    {
      title: 'Prophet Brass Swell',
      license: 'CC-BY-4.0',
      source: 'Riffmesh Community',
      spec: '96 BPM · Fm',
      preset: ACCENT_PRESETS[1],
      peaks: [35, 62, 84, 70, 50, 90, 74, 46, 82, 66, 38, 78, 60, 44, 68, 30]
    },
    {
      title: 'Analog Tape Rimshot',
      license: 'CC-BY-SA-4.0',
      source: 'Riffmesh Community',
      spec: 'One-Shot · 0:02',
      preset: ACCENT_PRESETS[2],
      peaks: [96, 78, 54, 38, 26, 18, 14, 12, 10, 8, 8, 6, 6, 5, 5, 4]
    }
  ];

  let selectedNodeIdx = $state(0);

  function selectNode(idx: number) {
    selectedNodeIdx = idx;
    themeStore.setAccent(SAMPLE_NODES[idx].preset);
  }
</script>

<svelte:head>
  <title>Riffmesh — Open sounds, woven together.</title>
  <meta
    name="description"
    content="Riffmesh is an open-source, browser-based audio library and lightweight multi-track DAW powered by Wikimedia Commons."
  />
</svelte:head>

<section class="mx-auto max-w-6xl px-5 pt-16 pb-20 sm:px-8 sm:pt-24 sm:pb-24">
  <div class="enter-rise mx-auto max-w-3xl text-center">
    <div
      class="accent-shift inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-1 font-mono-spec text-[11px] text-[var(--text-muted)]"
    >
      <span
        class="accent-shift h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
        aria-hidden="true"
      ></span>
      <span>OPEN AUDIO LIBRARY + BROWSER DAW</span>
    </div>

    <h1 class="mt-6 text-4xl font-semibold tracking-[-0.03em] text-[var(--text)] sm:text-6xl leading-[1.05]">
      Open sounds,
      <span class="accent-shift text-[var(--accent)]">woven together.</span>
    </h1>

    <p class="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
      Browse open-licensed audio from Wikimedia Commons and community creators, arrange tracks on a
      canvas timeline, and export with automatic attribution.
    </p>

    <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
      <a
        href={resolve('/library')}
        class="accent-shift inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-medium text-[var(--accent-fg)] shadow-sm transition-transform duration-200 hover:-translate-y-0.5"
      >
        Explore Library
        <ArrowRight class="h-4 w-4" />
      </a>
      <a
        href={resolve('/studio')}
        class="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 py-2.5 text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--accent-soft)]"
      >
        Open Studio
      </a>
    </div>
  </div>

  <!-- Interactive Mesh Node Preview (Samples as Nodes -> Composition Mesh) -->
  <div class="enter-rise mt-14">
    <div class="glass-surface mx-auto max-w-4xl rounded-3xl p-5 sm:p-7">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
        <div class="flex items-center gap-2 font-mono-spec text-[11px] text-[var(--text-muted)]">
          <AudioWaveform class="accent-shift h-4 w-4 text-[var(--accent)]" />
          <span>MESH PREVIEW · SELECT A SAMPLE NODE TO SHIFT ACCENT</span>
        </div>
        <span class="font-mono-spec text-[11px] text-[var(--text-muted)]">
          ACTIVE: {SAMPLE_NODES[selectedNodeIdx].preset.label.toUpperCase()}
        </span>
      </div>

      <div class="mt-5 grid gap-3 sm:grid-cols-3">
        {#each SAMPLE_NODES as node, idx (node.title)}
          {@const selected = idx === selectedNodeIdx}
          <button
            type="button"
            onclick={() => selectNode(idx)}
            class="riff-card-container accent-shift group rounded-2xl border p-4 text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer {selected
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'}"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono-spec text-[10px] font-semibold text-[var(--text-muted)]">
                NODE 0{idx + 1}
              </span>
              <span
                class="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono-spec text-[10px] text-[var(--text)]"
              >
                {node.license}
              </span>
            </div>

            <p class="mt-2.5 truncate text-sm font-semibold text-[var(--text)]">
              {node.title}
            </p>
            <p class="mt-0.5 truncate text-xs text-[var(--text-muted)]">{node.source}</p>

            <!-- Precomputed waveform peak bars -->
            <div class="mt-4 flex h-8 items-center gap-[3px]" aria-hidden="true">
              {#each node.peaks as h, pIdx (pIdx)}
                <span
                  class="accent-shift flex-1 rounded-full"
                  style="height: {h}%; background-color: {selected
                    ? 'var(--accent)'
                    : 'var(--border-strong)'};"
                ></span>
              {/each}
            </div>

            <div class="riff-card-meta mt-3 flex flex-col gap-1 font-mono-spec text-[11px] text-[var(--text-muted)]">
              <span>{node.spec}</span>
            </div>
          </button>
        {/each}
      </div>
    </div>
  </div>
</section>

<!-- Core Architecture Pillars -->
<section class="mx-auto max-w-6xl border-t border-[var(--border)] px-5 py-16 sm:px-8 sm:py-20">
  <div class="grid gap-5 md:grid-cols-3">
    <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
      <div class="accent-shift inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
        <Layers class="h-4 w-4" />
      </div>
      <h2 class="mt-4 text-base font-semibold text-[var(--text)]">Wikimedia Commons + Uploads</h2>
      <p class="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
        Unified search across Wikimedia Commons open audio and Riffmesh community uploads, filtered
        to CC0, CC BY, CC BY-SA, and Public Domain.
      </p>
    </div>

    <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
      <div class="accent-shift inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
        <AudioWaveform class="h-4 w-4" />
      </div>
      <h2 class="mt-4 text-base font-semibold text-[var(--text)]">Canvas Timeline &amp; AudioWorklet</h2>
      <p class="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
        GPU-rendered timeline waveforms and off-main-thread DSP for glitch-free multi-track
        arranging, effects, and offline rendering.
      </p>
    </div>

    <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
      <div class="accent-shift inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
        <ShieldCheck class="h-4 w-4" />
      </div>
      <h2 class="mt-4 text-base font-semibold text-[var(--text)]">Auto-Attribution &amp; Remix</h2>
      <p class="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
        Every exported mix automatically bundles <code class="font-mono-spec">ATTRIBUTION.txt</code>
        with author credits, source URLs, and share-alike license guidance.
      </p>
    </div>
  </div>

  <div class="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] px-6 py-4">
    <div class="flex items-center gap-2.5 text-sm text-[var(--text-muted)]">
      <GitFork class="h-4 w-4 text-[var(--accent)]" />
      <span>Open-source under MIT License. Phase 2 scaffold active.</span>
    </div>
    <a href={resolve('/terms')} class="font-mono-spec text-xs text-[var(--accent)] hover:underline">
      Read Open Licensing Terms →
    </a>
  </div>
</section>
