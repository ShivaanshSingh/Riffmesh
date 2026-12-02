<script lang="ts">
  import { MoveHorizontal } from 'lucide-svelte';

  interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    invert?: boolean;
    onChange: (nextWidth: number) => void;
    onReset?: () => void;
  }

  let { label, value, min, max, invert = false, onChange, onReset }: Props = $props();

  let dragging = $state(false);
  let startX = 0;
  let startWidth = 0;

  function clampWidth(next: number): number {
    return Math.round(Math.max(min, Math.min(max, next)));
  }

  function handlePointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startWidth = value;

    if (typeof document !== 'undefined') {
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    }
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const delta = invert ? -dx : dx;
    onChange(clampWidth(startWidth + delta));
  }

  function stopDrag() {
    if (!dragging) return;
    dragging = false;
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    const step = e.shiftKey ? 32 : 16;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(clampWidth(value + (invert ? step : -step)));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(clampWidth(value + (invert ? -step : step)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onReset?.();
    }
  }
</script>

<svelte:window onpointermove={handlePointerMove} onpointerup={stopDrag} onpointercancel={stopDrag} />

<button
  type="button"
  role="slider"
  aria-orientation="vertical"
  aria-label={label}
  aria-valuemin={min}
  aria-valuemax={max}
  aria-valuenow={value}
  title={`${label} (drag arrow or double-click to reset)`}
  onpointerdown={handlePointerDown}
  ondblclick={() => onReset?.()}
  onkeydown={handleKeyDown}
  class="group relative z-20 hidden w-2.5 shrink-0 cursor-col-resize select-none items-center justify-center border-0 bg-transparent p-0 lg:flex {dragging
    ? 'bg-[var(--accent-soft)]'
    : 'hover:bg-[var(--accent-soft)]/50'}"
>
  <!-- Hairline track -->
  <span
    class="h-full w-px transition-colors {dragging
      ? 'bg-[var(--accent)]'
      : 'bg-[var(--border)] group-hover:bg-[var(--accent)]'}"
  ></span>

  <!-- Draggable two-way arrow handle -->
  <span
    class="pointer-events-none absolute flex h-9 w-4 items-center justify-center rounded-full border transition-all {dragging
      ? 'scale-105 border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-[0_0_14px_rgba(var(--accent-rgb),0.55)]'
      : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-muted)] shadow-xs group-hover:border-[var(--accent)] group-hover:text-[var(--accent)] group-hover:shadow-[0_0_10px_rgba(var(--accent-rgb),0.3)]'}"
  >
    <MoveHorizontal class="h-3 w-3" />
  </span>
</button>
