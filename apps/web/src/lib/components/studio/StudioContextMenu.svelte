<script lang="ts">
  import {
    Copy,
    Eraser,
    Layers,
    Pencil,
    Plus,
    Repeat,
    RotateCcw,
    Scissors,
    Trash2,
    VolumeX
  } from 'lucide-svelte';

  export interface ContextMenuState {
    x: number;
    y: number;
    target: 'track' | 'clip' | 'lane' | 'empty';
    trackId: string | null;
    trackName: string;
    trackMuted: boolean;
    trackSolo: boolean;
    trackClipCount: number;
    totalTracks: number;
    clipId: string | null;
    clipTitle: string | null;
    clipLoop: boolean;
    hasSelectedClip: boolean;
    timeSec: number;
  }

  interface Props {
    menu: ContextMenuState | null;
    onClose: () => void;
    onSplitClip: (trackId: string, clipId: string, atSec: number) => void;
    onDuplicateClip: (trackId: string, clipId: string) => void;
    onToggleClipLoop: (trackId: string, clipId: string) => void;
    onResetClipWarp: (trackId: string, clipId: string) => void;
    onDeleteClip: (clipId: string) => void;
    onSeekHere: (sec: number) => void;
    onPasteSelectedClipHere: (trackId: string, atSec: number) => void;
    onPasteClipOnNewTrack: (atSec: number) => void;
    onRenameTrack: (trackId: string) => void;
    onDuplicateTrack: (trackId: string) => void;
    onAddEmptyTrack: () => void;
    onAddMultipleTracks: (count: number) => void;
    onAddTrackBelow: (trackId: string) => void;
    onToggleTrackMute: (trackId: string) => void;
    onToggleTrackSolo: (trackId: string) => void;
    onClearTrackClips: (trackId: string) => void;
    onDeleteTrack: (trackId: string) => void;
  }

  let {
    menu,
    onClose,
    onSplitClip,
    onDuplicateClip,
    onToggleClipLoop,
    onResetClipWarp,
    onDeleteClip,
    onSeekHere,
    onPasteSelectedClipHere,
    onPasteClipOnNewTrack,
    onRenameTrack,
    onDuplicateTrack,
    onAddEmptyTrack,
    onAddMultipleTracks,
    onAddTrackBelow,
    onToggleTrackMute,
    onToggleTrackSolo,
    onClearTrackClips,
    onDeleteTrack
  }: Props = $props();

  const clampedX = $derived(
    menu ? Math.min(menu.x, typeof window !== 'undefined' ? window.innerWidth - 236 : menu.x) : 0
  );
  const clampedY = $derived(
    menu ? Math.min(menu.y, typeof window !== 'undefined' ? window.innerHeight - 320 : menu.y) : 0
  );

  function run(fn: () => void) {
    fn();
    onClose();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && menu) onClose();
  }}
  onpointerdown={(e) => {
    if (!menu) return;
    const el = e.target as HTMLElement | null;
    if (!el?.closest('[data-riffmesh-context-menu]')) {
      onClose();
    }
  }}
/>

{#if menu}
  <div
    data-riffmesh-context-menu
    role="menu"
    aria-label="Studio context menu"
    style="left: {Math.max(8, clampedX)}px; top: {Math.max(8, clampedY)}px;"
    class="glass-surface fixed z-[70] w-56 rounded-2xl p-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.45)]"
  >
    {#if menu.target === 'empty' || !menu.trackId}
      <div class="px-2.5 py-1 font-mono-spec text-[10px] text-[var(--text-muted)] uppercase">
        Timeline Space
      </div>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onAddEmptyTrack())}
        class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <Plus class="h-3.5 w-3.5 text-[var(--accent)]" /> Add Track
      </button>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onAddMultipleTracks(4))}
        class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <Layers class="h-3.5 w-3.5 text-[var(--accent)]" /> Add 4 Empty Tracks
      </button>

      {#if menu.timeSec >= 0}
        <div class="my-1 h-px bg-[var(--border)]"></div>
        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onSeekHere(menu.timeSec))}
          class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <span>Move Playhead Here</span>
          <span class="font-mono-spec text-[10px] text-[var(--text-muted)]">
            {menu.timeSec.toFixed(1)}s
          </span>
        </button>
      {/if}

      {#if menu.hasSelectedClip}
        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onPasteClipOnNewTrack(Math.max(0, menu.timeSec)))}
          class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <Copy class="h-3.5 w-3.5 text-[var(--accent)]" /> Paste Clip on New Track
        </button>
      {/if}
    {:else}
      {@const trackId = menu.trackId}
      {#if menu.target === 'clip' && menu.clipId}
        {@const clipId = menu.clipId}
        <div class="px-2.5 py-1 font-mono-spec text-[10px] text-[var(--accent)] uppercase truncate">
          Clip: {menu.clipTitle}
        </div>

        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onSplitClip(trackId, clipId, menu.timeSec))}
          class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <Scissors class="h-3.5 w-3.5 text-[var(--accent)]" /> Split at Pointer
        </button>

        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onDuplicateClip(trackId, clipId))}
          class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <Copy class="h-3.5 w-3.5 text-[var(--accent)]" /> Duplicate Clip
        </button>

        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onToggleClipLoop(trackId, clipId))}
          class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <span class="inline-flex items-center gap-2">
            <Repeat class="h-3.5 w-3.5 text-[var(--accent)]" /> Loop Clip
          </span>
          <span class="font-mono-spec text-[10px] text-[var(--text-muted)]">
            {menu.clipLoop ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onResetClipWarp(trackId, clipId))}
          class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <RotateCcw class="h-3.5 w-3.5 text-[var(--accent)]" /> Reset Pitch &amp; Stretch
        </button>

        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onDeleteClip(clipId))}
          class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-red-500 hover:bg-red-500/10 cursor-pointer"
        >
          <span class="inline-flex items-center gap-2">
            <Trash2 class="h-3.5 w-3.5" /> Delete Clip
          </span>
          <span class="font-mono-spec text-[10px]">Del</span>
        </button>

        <div class="my-1 h-px bg-[var(--border)]"></div>
      {:else if menu.target === 'lane'}
        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onSeekHere(menu.timeSec))}
          class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          <span>Move Playhead Here</span>
          <span class="font-mono-spec text-[10px] text-[var(--text-muted)]">
            {menu.timeSec.toFixed(1)}s
          </span>
        </button>

        {#if menu.hasSelectedClip}
          <button
            type="button"
            role="menuitem"
            onclick={() => run(() => onPasteSelectedClipHere(trackId, menu.timeSec))}
            class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
          >
            <Copy class="h-3.5 w-3.5 text-[var(--accent)]" /> Place Copy of Selected Clip
          </button>
        {/if}

        <div class="my-1 h-px bg-[var(--border)]"></div>
      {/if}

      <!-- Track Options (always accessible) -->
      <div class="px-2.5 py-1 font-mono-spec text-[10px] text-[var(--text-muted)] uppercase truncate">
        {menu.trackName}
      </div>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onRenameTrack(trackId))}
        class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <Pencil class="h-3.5 w-3.5 text-[var(--accent)]" /> Rename Track
      </button>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onDuplicateTrack(trackId))}
        class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <Layers class="h-3.5 w-3.5 text-[var(--accent)]" /> Duplicate Track
      </button>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onAddTrackBelow(trackId))}
        class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <Plus class="h-3.5 w-3.5 text-[var(--accent)]" /> Add Track Below
      </button>

      <div class="my-1 h-px bg-[var(--border)]"></div>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onToggleTrackMute(trackId))}
        class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <span class="inline-flex items-center gap-2">
          <VolumeX class="h-3.5 w-3.5 text-[var(--text-muted)]" /> {menu.trackMuted ? 'Unmute Track' : 'Mute Track'}
        </span>
        <span class="font-mono-spec text-[10px] text-[var(--text-muted)]">M</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onclick={() => run(() => onToggleTrackSolo(trackId))}
        class="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <span>{menu.trackSolo ? 'Unsolo Track' : 'Solo Track'}</span>
        <span class="font-mono-spec text-[10px] text-[var(--text-muted)]">S</span>
      </button>

      {#if menu.trackClipCount > 0}
        <button
          type="button"
          role="menuitem"
          onclick={() => run(() => onClearTrackClips(trackId))}
          class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[var(--text-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--text)] cursor-pointer"
        >
          <Eraser class="h-3.5 w-3.5" /> Clear Track Clips ({menu.trackClipCount})
        </button>
      {/if}

      <button
        type="button"
        role="menuitem"
        disabled={menu.totalTracks <= 1}
        onclick={() => run(() => onDeleteTrack(trackId))}
        class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-red-500 hover:bg-red-500/10 disabled:opacity-40 cursor-pointer"
      >
        <Trash2 class="h-3.5 w-3.5" />
        {menu.totalTracks <= 1 ? 'Delete Track (min 1)' : 'Delete Track'}
      </button>
    {/if}
  </div>
{/if}
