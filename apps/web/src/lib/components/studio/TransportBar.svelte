<script lang="ts">
  import {
    Download,
    Magnet,
    Pause,
    Play,
    Redo2,
    Repeat,
    Save,
    Share2,
    Square,
    Undo2
  } from 'lucide-svelte';
  import { formatAudioTime } from '$lib/stores/player.svelte';

  interface Props {
    isPlaying: boolean;
    playheadSec: number;
    bpm: number;
    loopEnabled: boolean;
    metronomeEnabled: boolean;
    snapEnabled: boolean;
    canUndo: boolean;
    canRedo: boolean;
    autosaveStatus: string;
    onTogglePlay: () => void;
    onStop: () => void;
    onBpmChange: (bpm: number) => void;
    onToggleLoop: () => void;
    onToggleMetronome: () => void;
    onToggleSnap: () => void;
    onUndo: () => void;
    onRedo: () => void;
    onCloudSave: () => void;
    onShare: () => void;
    onOpenExport: () => void;
  }

  let {
    isPlaying,
    playheadSec,
    bpm,
    loopEnabled,
    metronomeEnabled,
    snapEnabled,
    canUndo,
    canRedo,
    autosaveStatus,
    onTogglePlay,
    onStop,
    onBpmChange,
    onToggleLoop,
    onToggleMetronome,
    onToggleSnap,
    onUndo,
    onRedo,
    onCloudSave,
    onShare,
    onOpenExport
  }: Props = $props();
</script>

<div class="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2.5">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <!-- Left: Transport -->
    <div class="flex items-center gap-2">
      <button
        type="button"
        onclick={onTogglePlay}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        class="accent-shift flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
      >
        {#if isPlaying}
          <Pause class="h-4 w-4 fill-current" />
        {:else}
          <Play class="h-4 w-4 translate-x-[1px] fill-current" />
        {/if}
      </button>

      <button
        type="button"
        onclick={onStop}
        aria-label="Stop"
        class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
      >
        <Square class="h-3.5 w-3.5 fill-current" />
      </button>

      <span class="ml-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono-spec text-xs text-[var(--text)]">
        {formatAudioTime(playheadSec)}
      </span>

      <label class="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 font-mono-spec text-xs text-[var(--text-muted)]">
        <span>BPM</span>
        <input
          type="number"
          min={40}
          max={240}
          value={bpm}
          oninput={(e) => onBpmChange(Number(e.currentTarget.value) || 120)}
          class="w-11 bg-transparent text-right text-[var(--text)] focus:outline-none"
        />
      </label>
    </div>

    <!-- Center: Modes & Undo/Redo -->
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onclick={onToggleLoop}
        aria-pressed={loopEnabled}
        class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer {loopEnabled
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'}"
      >
        <Repeat class="h-3.5 w-3.5" /> Loop
      </button>

      <button
        type="button"
        onclick={onToggleMetronome}
        aria-pressed={metronomeEnabled}
        class="rounded-lg border px-2.5 py-1.5 font-mono-spec text-xs cursor-pointer {metronomeEnabled
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'}"
      >
        Click
      </button>

      <button
        type="button"
        onclick={onToggleSnap}
        aria-pressed={snapEnabled}
        class="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer {snapEnabled
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'}"
      >
        <Magnet class="h-3.5 w-3.5" /> Snap
      </button>

      <button
        type="button"
        onclick={onUndo}
        disabled={!canUndo}
        aria-label="Undo"
        class="rounded-lg border border-[var(--border)] p-1.5 text-[var(--text)] disabled:opacity-35 cursor-pointer"
      >
        <Undo2 class="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onclick={onRedo}
        disabled={!canRedo}
        aria-label="Redo"
        class="rounded-lg border border-[var(--border)] p-1.5 text-[var(--text)] disabled:opacity-35 cursor-pointer"
      >
        <Redo2 class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- Right: Save, Share, Export -->
    <div class="flex items-center gap-2">
      <span class="hidden font-mono-spec text-[10px] text-[var(--text-muted)] xl:inline">
        {autosaveStatus}
      </span>

      <button
        type="button"
        onclick={onCloudSave}
        class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
      >
        <Save class="h-3.5 w-3.5" /> Save
      </button>

      <button
        type="button"
        onclick={onShare}
        class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
      >
        <Share2 class="h-3.5 w-3.5" /> Share
      </button>

      <button
        type="button"
        onclick={onOpenExport}
        class="accent-shift inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
      >
        <Download class="h-3.5 w-3.5" /> Export Mix
      </button>
    </div>
  </div>
</div>
