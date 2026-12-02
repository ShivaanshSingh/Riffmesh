<script lang="ts">
  import {
    ChevronDown,
    Copy,
    Plus,
    Power,
    RotateCcw,
    Scissors,
    Sliders,
    Sparkles,
    Trash2,
    X
  } from 'lucide-svelte';
  import {
    EFFECT_CATALOG,
    getEnabledEffects,
    isEffectActive,
    type EffectModuleId,
    type TimelineClip,
    type TrackChannel,
    type TrackEffects
  } from '@riffmesh/audio-engine';

  interface Props {
    track: TrackChannel | null;
    clip: TimelineClip | null;
    meterPeak?: number;
    onUpdateClip: (patch: Partial<TimelineClip>) => void;
    onUpdateTrack: (patch: Partial<TrackChannel>) => void;
    onUpdateTrackFx: (patch: Partial<TrackEffects>) => void;
    onSplitClip: () => void;
    onDuplicateClip: () => void;
    onDeleteClip: () => void;
  }

  let {
    track,
    clip,
    meterPeak = 0,
    onUpdateClip,
    onUpdateTrack,
    onUpdateTrackFx,
    onSplitClip,
    onDuplicateClip,
    onDeleteClip
  }: Props = $props();

  let selectedFxToAdd = $state<EffectModuleId | ''>('');
  let selectedPreset = $state('');

  const enabledEffects = $derived(track ? getEnabledEffects(track.effects) : []);
  const availableToAdd = $derived(
    EFFECT_CATALOG.filter((entry) => !enabledEffects.includes(entry.id))
  );

  function addEffectModule(id: EffectModuleId) {
    if (!track) return;
    const fx = track.effects;
    const nextEnabled = enabledEffects.includes(id)
      ? enabledEffects
      : [...enabledEffects, id];
    const nextBypassed = (fx.bypassedEffects ?? []).filter((b) => b !== id);

    // Seed audible musical defaults when first inserted so the effect is heard immediately
    const patch: Partial<TrackEffects> = {
      enabledEffects: nextEnabled,
      bypassedEffects: nextBypassed
    };

    if (id === 'eq' && fx.eqLowDb === 0 && fx.eqMidDb === 0 && fx.eqHighDb === 0) {
      patch.eqLowDb = 2;
      patch.eqHighDb = 2;
    } else if (id === 'filter' && fx.filterHz >= 19500) {
      patch.filterType = fx.filterType ?? 'lowpass';
      patch.filterHz = 3200;
      patch.filterQ = fx.filterQ ?? 1.8;
    } else if (id === 'compressor' && fx.compressorThresholdDb === -18 && !fx.compressorRatio) {
      patch.compressorThresholdDb = -20;
      patch.compressorRatio = 4;
    } else if (id === 'delay' && fx.delayMix === 0) {
      patch.delayMix = 0.28;
      patch.delayTimeSec = fx.delayTimeSec ?? 0.28;
      patch.delayFeedback = fx.delayFeedback ?? 0.35;
    } else if (id === 'reverb' && fx.reverbMix === 0) {
      patch.reverbMix = 0.3;
      patch.reverbDecaySec = fx.reverbDecaySec ?? 1.6;
    } else if (id === 'drive' && (fx.driveAmount ?? 0) === 0) {
      patch.driveAmount = 0.28;
    }

    onUpdateTrackFx(patch);
    selectedFxToAdd = '';
  }

  function removeEffectModule(id: EffectModuleId) {
    if (!track) return;
    const nextEnabled = enabledEffects.filter((e) => e !== id);
    const nextBypassed = (track.effects.bypassedEffects ?? []).filter((b) => b !== id);
    const resetPatch: Partial<TrackEffects> = {
      enabledEffects: nextEnabled,
      bypassedEffects: nextBypassed
    };

    if (id === 'eq') {
      resetPatch.eqLowDb = 0;
      resetPatch.eqMidDb = 0;
      resetPatch.eqHighDb = 0;
    } else if (id === 'filter') {
      resetPatch.filterType = 'lowpass';
      resetPatch.filterHz = 20000;
      resetPatch.filterQ = 1.0;
    } else if (id === 'compressor') {
      resetPatch.compressorThresholdDb = -18;
      resetPatch.compressorRatio = 4;
    } else if (id === 'delay') {
      resetPatch.delayMix = 0;
    } else if (id === 'reverb') {
      resetPatch.reverbMix = 0;
    } else if (id === 'drive') {
      resetPatch.driveAmount = 0;
    }

    onUpdateTrackFx(resetPatch);
  }

  function toggleBypass(id: EffectModuleId) {
    if (!track) return;
    const cur = track.effects.bypassedEffects ?? [];
    const nextBypassed = cur.includes(id) ? cur.filter((b) => b !== id) : [...cur, id];
    onUpdateTrackFx({ bypassedEffects: nextBypassed });
  }

  function applyChannelPreset(presetId: string) {
    if (!track || !presetId) return;
    if (presetId === 'reset') {
      onUpdateTrackFx({
        enabledEffects: [],
        bypassedEffects: [],
        eqLowDb: 0,
        eqMidDb: 0,
        eqHighDb: 0,
        filterType: 'lowpass',
        filterHz: 20000,
        filterQ: 1.0,
        compressorThresholdDb: -18,
        compressorRatio: 4,
        delayMix: 0,
        reverbMix: 0,
        driveAmount: 0
      });
    } else if (presetId === 'warm-lofi') {
      onUpdateTrackFx({
        enabledEffects: ['eq', 'filter', 'drive'],
        bypassedEffects: [],
        eqLowDb: 3,
        eqMidDb: -2,
        eqHighDb: -5,
        filterType: 'lowpass',
        filterHz: 2600,
        filterQ: 1.6,
        driveAmount: 0.35
      });
    } else if (presetId === 'spatial-wash') {
      onUpdateTrackFx({
        enabledEffects: ['eq', 'delay', 'reverb'],
        bypassedEffects: [],
        eqLowDb: -2,
        eqMidDb: 1,
        eqHighDb: 3,
        delayMix: 0.32,
        delayTimeSec: 0.34,
        delayFeedback: 0.45,
        reverbMix: 0.48,
        reverbDecaySec: 2.6
      });
    } else if (presetId === 'punchy-drums') {
      onUpdateTrackFx({
        enabledEffects: ['eq', 'compressor', 'drive'],
        bypassedEffects: [],
        eqLowDb: 4,
        eqMidDb: -1,
        eqHighDb: 3,
        compressorThresholdDb: -24,
        compressorRatio: 6,
        driveAmount: 0.22
      });
    }
    selectedPreset = '';
  }

  function formatPan(pan: number): string {
    if (Math.abs(pan) < 0.04) return 'CENTER';
    const pct = Math.round(Math.abs(pan) * 100);
    return pan < 0 ? `L ${pct}%` : `R ${pct}%`;
  }

  function eqCurvePath(fx: TrackEffects): string {
    const lowY = 20 - (fx.eqLowDb / 12) * 14;
    const midY = 20 - (fx.eqMidDb / 12) * 14;
    const highY = 20 - (fx.eqHighDb / 12) * 14;
    return `M 4 ${lowY.toFixed(1)} C 32 ${lowY.toFixed(1)}, 42 ${midY.toFixed(1)}, 60 ${midY.toFixed(
      1
    )} C 78 ${midY.toFixed(1)}, 88 ${highY.toFixed(1)}, 116 ${highY.toFixed(1)}`;
  }

  function filterCurvePath(fx: TrackEffects): string {
    const type = fx.filterType ?? 'lowpass';
    const norm = Math.log10(Math.max(80, fx.filterHz) / 80) / Math.log10(20000 / 80);
    const cutoffX = 10 + norm * 96;
    const qBump = Math.min(12, ((fx.filterQ ?? 1) - 0.5) * 1.1);
    const peakY = Math.max(4, 14 - qBump);

    if (type === 'lowpass') {
      return `M 4 14 L ${Math.max(10, cutoffX - 14).toFixed(1)} 14 Q ${cutoffX.toFixed(
        1
      )} ${peakY.toFixed(1)} ${Math.min(116, cutoffX + 18).toFixed(1)} 34`;
    }
    return `M ${Math.max(4, cutoffX - 18).toFixed(1)} 34 Q ${cutoffX.toFixed(
      1
    )} ${peakY.toFixed(1)} ${Math.min(110, cutoffX + 14).toFixed(1)} 14 L 116 14`;
  }

  function driveCurvePath(amount: number): string {
    const pts: string[] = [];
    const k = 1 + amount * 10;
    const norm = Math.tanh(k);
    for (let i = 0; i <= 20; i++) {
      const xNorm = (i / 20) * 2 - 1;
      const yNorm = amount > 0.01 ? Math.tanh(k * xNorm) / norm : xNorm;
      const sx = 6 + (i / 20) * 108;
      const sy = 20 - yNorm * 14;
      pts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
    }
    return pts.join(' ');
  }
</script>

<aside
  aria-label="Mixing Console and Clip Inspector"
  class="flex h-full w-full min-w-0 flex-col gap-4 overflow-y-auto overflow-x-hidden border-l border-[var(--border)] bg-[var(--bg-elevated)] p-3.5"
>
  {#if track}
    <!-- 1. Track Channel Strip (Mixer Header) -->
    <section
      aria-label="Track channel mixer"
      class="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg)] p-3.5 shadow-sm"
    >
      <div
        class="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent opacity-70"
      ></div>

      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span
              class="h-2 w-2 shrink-0 rounded-full {track.muted
                ? 'bg-red-500/70'
                : 'bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]'}"
            ></span>
            <h2 class="truncate text-xs font-semibold text-[var(--text)]">{track.name}</h2>
          </div>
          <p class="mt-0.5 font-mono-spec text-[10px] text-[var(--text-muted)]">
            MIX CHANNEL · {track.clips.length} {track.clips.length === 1 ? 'CLIP' : 'CLIPS'}
          </p>
        </div>

        <div class="flex items-center gap-1">
          <button
            type="button"
            onclick={() => onUpdateTrack({ muted: !track.muted })}
            class="rounded-md px-2 py-0.5 font-mono-spec text-[10px] font-semibold transition cursor-pointer {track.muted
              ? 'bg-red-500/20 text-red-500 border border-red-500/40'
              : 'border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'}"
          >
            M
          </button>
          <button
            type="button"
            onclick={() => onUpdateTrack({ solo: !track.solo })}
            class="rounded-md px-2 py-0.5 font-mono-spec text-[10px] font-semibold transition cursor-pointer {track.solo
              ? 'bg-[var(--accent)] text-[var(--accent-fg)] border border-[var(--accent)]'
              : 'border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'}"
          >
            S
          </button>
        </div>
      </div>

      <!-- Connected Mesh Signal Path Visualizer -->
      <div class="mt-3 flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono-spec text-[9px]">
        <span class="text-[var(--text-muted)]">IN</span>
        <span class="text-[var(--border-strong)]">→</span>
        {#if enabledEffects.length === 0}
          <span class="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent)]">
            DIRECT
          </span>
        {:else}
          {#each enabledEffects as modId, idx (modId)}
            {@const entry = EFFECT_CATALOG.find((e) => e.id === modId)}
            {@const active = isEffectActive(track.effects, modId)}
            <span
              class="rounded px-1.5 py-0.5 {active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30'
                : 'border border-[var(--border)] text-[var(--text-muted)] line-through opacity-60'}"
            >
              {entry?.shortLabel ?? modId.toUpperCase()}
            </span>
            {#if idx < enabledEffects.length - 1}
              <span class="text-[var(--border-strong)]">→</span>
            {/if}
          {/each}
        {/if}
        <span class="text-[var(--border-strong)]">→</span>
        <span class="text-[var(--text)]">OUT</span>
      </div>

      <!-- Gain + Stereo Pan -->
      <div class="mt-3.5 grid grid-cols-2 gap-3">
        <div class="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-2.5">
          <div class="flex items-center justify-between font-mono-spec text-[10px]">
            <span class="text-[var(--text-muted)]">LEVEL</span>
            <span class="font-semibold text-[var(--text)]">{Math.round(track.gain * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1.2"
            step="0.02"
            aria-label="Channel Gain"
            value={track.gain}
            oninput={(e) => onUpdateTrack({ gain: Number(e.currentTarget.value) })}
            class="mt-2 w-full accent-[var(--accent)]"
          />
          <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
            <div
              class="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-teal-300 transition-[width] duration-75"
              style="width: {track.muted ? 0 : Math.min(100, Math.round(meterPeak * track.gain * 110))}%;"
            ></div>
          </div>
        </div>

        <div class="rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-2.5">
          <div class="flex items-center justify-between font-mono-spec text-[10px]">
            <span class="text-[var(--text-muted)]">PAN</span>
            <button
              type="button"
              onclick={() => onUpdateTrack({ pan: 0 })}
              title="Reset Pan to Center"
              class="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {formatPan(track.pan)}
            </button>
          </div>
          <input
            type="range"
            min="-1"
            max="1"
            step="0.05"
            aria-label="Channel Stereo Pan"
            value={track.pan}
            oninput={(e) => onUpdateTrack({ pan: Number(e.currentTarget.value) })}
            class="mt-2 w-full accent-[var(--accent)]"
          />
          <div class="mt-1 flex justify-between font-mono-spec text-[9px] text-[var(--text-muted)]">
            <span>L</span>
            <span>C</span>
            <span>R</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. Modular Effects Rack with Dropdown Selector -->
    <section aria-label="Track effects rack" class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <Sliders class="h-3.5 w-3.5 text-[var(--accent)]" />
          <h3 class="font-mono-spec text-[11px] font-semibold text-[var(--text)] uppercase tracking-wider">
            Effects Rack
          </h3>
        </div>

        <!-- Quick Preset Dropdown -->
        <div class="relative">
          <select
            aria-label="Apply channel FX preset"
            bind:value={selectedPreset}
            onchange={() => applyChannelPreset(selectedPreset)}
            class="appearance-none rounded-lg border border-[var(--border)] bg-[var(--bg)] py-1 pl-2 pr-6 font-mono-spec text-[10px] text-[var(--text-muted)] hover:border-[var(--border-strong)] focus:outline-none cursor-pointer"
          >
            <option value="">Presets…</option>
            <option value="warm-lofi">Warm Lo-Fi</option>
            <option value="spatial-wash">Spatial Wash</option>
            <option value="punchy-drums">Punchy Drums</option>
            <option value="reset">Clear All FX</option>
          </select>
          <Sparkles class="pointer-events-none absolute right-1.5 top-1.5 h-3 w-3 text-[var(--accent)]" />
        </div>
      </div>

      <!-- Add Effect Dropdown Bar -->
      <div class="relative">
        <select
          aria-label="Add audio effect to selected track"
          bind:value={selectedFxToAdd}
          onchange={() => {
            if (selectedFxToAdd) addEffectModule(selectedFxToAdd);
          }}
          disabled={availableToAdd.length === 0}
          class="w-full appearance-none rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] py-2 pl-9 pr-8 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent)] focus:outline-none disabled:opacity-50 cursor-pointer"
        >
          <option value="">
            {availableToAdd.length === 0
              ? 'All 6 FX modules active on track'
              : `+ Add effect to ${track.name}…`}
          </option>
          {#each EFFECT_CATALOG as entry (entry.id)}
            <option value={entry.id} disabled={enabledEffects.includes(entry.id)}>
              {entry.name} {enabledEffects.includes(entry.id) ? '(Added)' : ''}
            </option>
          {/each}
        </select>
        <Plus class="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--accent)]" />
        <ChevronDown class="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-[var(--accent)]" />
      </div>

      {#if enabledEffects.length === 0}
        <div class="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg)]/60 p-4 text-center">
          <p class="text-xs font-medium text-[var(--text)]">Clean Signal Path</p>
          <p class="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Select an effect from the dropdown above — EQ, Filter, Compressor, Delay, Reverb, or Tape Drive.
          </p>
        </div>
      {:else}
        <div class="space-y-2.5">
          {#each enabledEffects as modId (modId)}
            {@const entry = EFFECT_CATALOG.find((e) => e.id === modId)}
            {@const active = isEffectActive(track.effects, modId)}
            <div
              class="rounded-2xl border bg-[var(--bg)] p-3 transition {active
                ? 'border-[var(--border-strong)]'
                : 'border-[var(--border)] opacity-60'}"
            >
              <!-- Module Header -->
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span
                    class="rounded-md px-1.5 py-0.5 font-mono-spec text-[9px] font-bold {active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--border)] text-[var(--text-muted)]'}"
                  >
                    {entry?.shortLabel ?? modId.toUpperCase()}
                  </span>
                  <span class="text-xs font-semibold text-[var(--text)]">
                    {entry?.name ?? modId}
                  </span>
                </div>

                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    title={active ? 'Bypass effect' : 'Enable effect'}
                    aria-label={active ? `Bypass ${entry?.name}` : `Enable ${entry?.name}`}
                    onclick={() => toggleBypass(modId)}
                    class="rounded-lg border p-1 transition cursor-pointer {active
                      ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'}"
                  >
                    <Power class="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Remove effect"
                    aria-label={`Remove ${entry?.name}`}
                    onclick={() => removeEffectModule(modId)}
                    class="rounded-lg border border-[var(--border)] p-1 text-[var(--text-muted)] hover:border-red-400 hover:text-red-500 cursor-pointer"
                  >
                    <X class="h-3 w-3" />
                  </button>
                </div>
              </div>

              <!-- Module-Specific DSP Controls & Visualizers -->
              {#if modId === 'eq'}
                <div class="mt-2.5 space-y-2.5">
                  <svg viewBox="0 0 120 40" class="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]">
                    <line x1="0" y1="20" x2="120" y2="20" stroke="var(--border-strong)" stroke-dasharray="2 2" stroke-width="0.8" />
                    <path d={eqCurvePath(track.effects)} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
                  </svg>
                  <div class="grid grid-cols-3 gap-2">
                    <label class="block text-[10px] text-[var(--text-muted)]">
                      <span class="flex justify-between font-mono-spec">
                        <span>LOW</span>
                        <span class="text-[var(--text)]">{track.effects.eqLowDb}dB</span>
                      </span>
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="1"
                        value={track.effects.eqLowDb}
                        oninput={(e) => onUpdateTrackFx({ eqLowDb: Number(e.currentTarget.value) })}
                        class="mt-1 w-full accent-[var(--accent)]"
                      />
                    </label>
                    <label class="block text-[10px] text-[var(--text-muted)]">
                      <span class="flex justify-between font-mono-spec">
                        <span>MID</span>
                        <span class="text-[var(--text)]">{track.effects.eqMidDb}dB</span>
                      </span>
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="1"
                        value={track.effects.eqMidDb}
                        oninput={(e) => onUpdateTrackFx({ eqMidDb: Number(e.currentTarget.value) })}
                        class="mt-1 w-full accent-[var(--accent)]"
                      />
                    </label>
                    <label class="block text-[10px] text-[var(--text-muted)]">
                      <span class="flex justify-between font-mono-spec">
                        <span>HIGH</span>
                        <span class="text-[var(--text)]">{track.effects.eqHighDb}dB</span>
                      </span>
                      <input
                        type="range"
                        min="-12"
                        max="12"
                        step="1"
                        value={track.effects.eqHighDb}
                        oninput={(e) => onUpdateTrackFx({ eqHighDb: Number(e.currentTarget.value) })}
                        class="mt-1 w-full accent-[var(--accent)]"
                      />
                    </label>
                  </div>
                </div>
              {:else if modId === 'filter'}
                <div class="mt-2.5 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <div class="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-0.5 font-mono-spec text-[10px]">
                      <button
                        type="button"
                        onclick={() => onUpdateTrackFx({ filterType: 'lowpass' })}
                        class="rounded-md px-2 py-0.5 cursor-pointer {(track.effects.filterType ?? 'lowpass') === 'lowpass'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'text-[var(--text-muted)]'}"
                      >
                        LPF
                      </button>
                      <button
                        type="button"
                        onclick={() => onUpdateTrackFx({ filterType: 'highpass' })}
                        class="rounded-md px-2 py-0.5 cursor-pointer {track.effects.filterType === 'highpass'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'text-[var(--text-muted)]'}"
                      >
                        HPF
                      </button>
                    </div>
                    <span class="font-mono-spec text-[10px] text-[var(--accent)]">
                      {Math.round(track.effects.filterHz)} Hz · Q {(track.effects.filterQ ?? 1).toFixed(1)}
                    </span>
                  </div>

                  <svg viewBox="0 0 120 40" class="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]">
                    <path d={filterCurvePath(track.effects)} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
                  </svg>

                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>CUTOFF</span>
                      <span class="text-[var(--text)]">{Math.round(track.effects.filterHz)} Hz</span>
                    </span>
                    <input
                      type="range"
                      min="100"
                      max="20000"
                      step="50"
                      value={track.effects.filterHz}
                      oninput={(e) => onUpdateTrackFx({ filterHz: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>

                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>RESONANCE (Q)</span>
                      <span class="text-[var(--text)]">{(track.effects.filterQ ?? 1).toFixed(1)}</span>
                    </span>
                    <input
                      type="range"
                      min="0.5"
                      max="12"
                      step="0.25"
                      value={track.effects.filterQ ?? 1}
                      oninput={(e) => onUpdateTrackFx({ filterQ: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                </div>
              {:else if modId === 'compressor'}
                <div class="mt-2.5 space-y-2.5">
                  <div class="flex items-center justify-between font-mono-spec text-[10px] text-[var(--text-muted)]">
                    <span>THRESHOLD {track.effects.compressorThresholdDb} dB</span>
                    <span class="text-[var(--accent)]">{(track.effects.compressorRatio ?? 4).toFixed(1)}:1</span>
                  </div>
                  <div class="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] border border-[var(--border)]">
                    <div
                      class="h-full rounded-full bg-[var(--accent)] transition-all"
                      style="width: {Math.round((Math.abs(track.effects.compressorThresholdDb) / 48) * 100)}%;"
                    ></div>
                  </div>
                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>THRESHOLD</span>
                      <span class="text-[var(--text)]">{track.effects.compressorThresholdDb} dB</span>
                    </span>
                    <input
                      type="range"
                      min="-48"
                      max="0"
                      step="1"
                      value={track.effects.compressorThresholdDb}
                      oninput={(e) =>
                        onUpdateTrackFx({ compressorThresholdDb: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>RATIO</span>
                      <span class="text-[var(--text)]">{(track.effects.compressorRatio ?? 4).toFixed(1)}:1</span>
                    </span>
                    <input
                      type="range"
                      min="1"
                      max="16"
                      step="0.5"
                      value={track.effects.compressorRatio ?? 4}
                      oninput={(e) =>
                        onUpdateTrackFx({ compressorRatio: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                </div>
              {:else if modId === 'delay'}
                <div class="mt-2.5 space-y-2.5">
                  <div class="flex h-7 items-end gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5">
                    {#each [0, 1, 2, 3, 4] as tap (tap)}
                      {@const fb = track.effects.delayFeedback ?? 0.32}
                      {@const hPct = Math.max(12, Math.pow(fb, tap) * track.effects.delayMix * 100)}
                      <div
                        class="flex-1 rounded-sm bg-[var(--accent)] transition-all"
                        style="height: {Math.min(100, hPct)}%; opacity: {1 - tap * 0.16};"
                      ></div>
                    {/each}
                  </div>
                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>WET MIX</span>
                      <span class="text-[var(--text)]">{Math.round(track.effects.delayMix * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={track.effects.delayMix}
                      oninput={(e) => onUpdateTrackFx({ delayMix: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                  <div class="grid grid-cols-2 gap-2">
                    <label class="block text-[10px] text-[var(--text-muted)]">
                      <span class="flex justify-between font-mono-spec">
                        <span>TIME</span>
                        <span class="text-[var(--text)]">{Math.round((track.effects.delayTimeSec ?? 0.28) * 1000)}ms</span>
                      </span>
                      <input
                        type="range"
                        min="0.06"
                        max="0.9"
                        step="0.02"
                        value={track.effects.delayTimeSec ?? 0.28}
                        oninput={(e) =>
                          onUpdateTrackFx({ delayTimeSec: Number(e.currentTarget.value) })}
                        class="mt-1 w-full accent-[var(--accent)]"
                      />
                    </label>
                    <label class="block text-[10px] text-[var(--text-muted)]">
                      <span class="flex justify-between font-mono-spec">
                        <span>FEEDBACK</span>
                        <span class="text-[var(--text)]">{Math.round((track.effects.delayFeedback ?? 0.32) * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="0.75"
                        step="0.03"
                        value={track.effects.delayFeedback ?? 0.32}
                        oninput={(e) =>
                          onUpdateTrackFx({ delayFeedback: Number(e.currentTarget.value) })}
                        class="mt-1 w-full accent-[var(--accent)]"
                      />
                    </label>
                  </div>
                </div>
              {:else if modId === 'reverb'}
                {@const tailW = 24 + ((track.effects.reverbDecaySec ?? 1.6) / 4.0) * 90}
                <div class="mt-2.5 space-y-2.5">
                  <svg viewBox="0 0 120 34" class="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]">
                    <path
                      d="M 4 30 L 10 6 Q {(10 + tailW * 0.35).toFixed(1)} 18 {(10 + tailW).toFixed(1)} 30 Z"
                      fill="var(--accent-soft)"
                      stroke="var(--accent)"
                      stroke-width="1.4"
                    />
                  </svg>
                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>REVERB MIX</span>
                      <span class="text-[var(--text)]">{Math.round(track.effects.reverbMix * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={track.effects.reverbMix}
                      oninput={(e) => onUpdateTrackFx({ reverbMix: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>ROOM DECAY</span>
                      <span class="text-[var(--text)]">{(track.effects.reverbDecaySec ?? 1.6).toFixed(1)}s</span>
                    </span>
                    <input
                      type="range"
                      min="0.4"
                      max="3.8"
                      step="0.1"
                      value={track.effects.reverbDecaySec ?? 1.6}
                      oninput={(e) =>
                        onUpdateTrackFx({ reverbDecaySec: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                </div>
              {:else if modId === 'drive'}
                <div class="mt-2.5 space-y-2.5">
                  <svg viewBox="0 0 120 40" class="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]">
                    <line x1="6" y1="34" x2="114" y2="6" stroke="var(--border)" stroke-dasharray="2 2" stroke-width="0.9" />
                    <path d={driveCurvePath(track.effects.driveAmount ?? 0)} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
                  </svg>
                  <label class="block text-[10px] text-[var(--text-muted)]">
                    <span class="flex justify-between font-mono-spec">
                      <span>SATURATION</span>
                      <span class="text-[var(--text)]">{Math.round((track.effects.driveAmount ?? 0) * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.02"
                      value={track.effects.driveAmount ?? 0}
                      oninput={(e) => onUpdateTrackFx({ driveAmount: Number(e.currentTarget.value) })}
                      class="mt-1 w-full accent-[var(--accent)]"
                    />
                  </label>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </section>
  {:else}
    <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 text-xs text-[var(--text-muted)]">
      Select any track to open its mixing strip and add effects.
    </div>
  {/if}

  <!-- 3. Selected Clip Controls -->
  {#if clip}
    <section
      aria-label="Selected clip parameters"
      class="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="truncate text-xs font-semibold text-[var(--text)]">{clip.title}</p>
        <span class="font-mono-spec text-[10px] text-[var(--accent)]">CLIP</span>
      </div>

      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          onclick={onSplitClip}
          class="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
        >
          <Scissors class="h-3 w-3" /> Split
        </button>
        <button
          type="button"
          onclick={onDuplicateClip}
          class="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
        >
          <Copy class="h-3 w-3" /> Duplicate
        </button>
        <button
          type="button"
          onclick={onDeleteClip}
          class="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-red-500 hover:border-red-400 cursor-pointer"
        >
          <Trash2 class="h-3 w-3" /> Delete
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <label class="block text-[10px] text-[var(--text-muted)]">
          <span class="flex justify-between font-mono-spec">
            <span>FADE IN</span>
            <span class="text-[var(--text)]">{clip.fadeInSec.toFixed(2)}s</span>
          </span>
          <input
            type="range"
            min="0"
            max="3"
            step="0.05"
            value={clip.fadeInSec}
            oninput={(e) => onUpdateClip({ fadeInSec: Number(e.currentTarget.value) })}
            class="mt-1 w-full accent-[var(--accent)]"
          />
        </label>

        <label class="block text-[10px] text-[var(--text-muted)]">
          <span class="flex justify-between font-mono-spec">
            <span>FADE OUT</span>
            <span class="text-[var(--text)]">{clip.fadeOutSec.toFixed(2)}s</span>
          </span>
          <input
            type="range"
            min="0"
            max="3"
            step="0.05"
            value={clip.fadeOutSec}
            oninput={(e) => onUpdateClip({ fadeOutSec: Number(e.currentTarget.value) })}
            class="mt-1 w-full accent-[var(--accent)]"
          />
        </label>
      </div>

      <label class="block text-[10px] text-[var(--text-muted)]">
        <span class="flex justify-between font-mono-spec">
          <span>PITCH SHIFT</span>
          <span class="text-[var(--text)]">
            {clip.pitchSemitones > 0 ? `+${clip.pitchSemitones}` : clip.pitchSemitones} st
          </span>
        </span>
        <input
          type="range"
          min="-12"
          max="12"
          step="1"
          value={clip.pitchSemitones}
          oninput={(e) => onUpdateClip({ pitchSemitones: Number(e.currentTarget.value) })}
          class="mt-1 w-full accent-[var(--accent)]"
        />
      </label>

      <label class="block text-[10px] text-[var(--text-muted)]">
        <span class="flex justify-between font-mono-spec">
          <span>TIME STRETCH</span>
          <span class="text-[var(--text)]">{clip.stretchRatio.toFixed(2)}x</span>
        </span>
        <input
          type="range"
          min="0.5"
          max="1.8"
          step="0.05"
          value={clip.stretchRatio}
          oninput={(e) => onUpdateClip({ stretchRatio: Number(e.currentTarget.value) })}
          class="mt-1 w-full accent-[var(--accent)]"
        />
      </label>

      <div class="flex items-center justify-between pt-1">
        <label class="inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
          <input
            type="checkbox"
            checked={clip.loop}
            onchange={(e) => onUpdateClip({ loop: e.currentTarget.checked })}
            class="accent-[var(--accent)]"
          />
          Loop Clip
        </label>

        {#if clip.pitchSemitones !== 0 || clip.stretchRatio !== 1}
          <button
            type="button"
            onclick={() => onUpdateClip({ pitchSemitones: 0, stretchRatio: 1 })}
            class="inline-flex items-center gap-1 font-mono-spec text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
          >
            <RotateCcw class="h-3 w-3" /> Reset Warp
          </button>
        {/if}
      </div>
    </section>
  {:else}
    <div class="rounded-2xl border border-[var(--border)] bg-[var(--bg)]/60 p-3 text-[11px] text-[var(--text-muted)]">
      Tip: Click a clip on the timeline to edit fades, pitch, or stretch.
    </div>
  {/if}
</aside>
