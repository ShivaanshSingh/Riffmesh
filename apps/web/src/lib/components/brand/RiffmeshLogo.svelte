<script lang="ts">
  interface Props {
    size?: number;
    showWordmark?: boolean;
  }

  let { size = 30, showWordmark = true }: Props = $props();
</script>

<span class="inline-flex items-center gap-2.5 select-none">
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    class="shrink-0"
  >
    <!-- Waveform resolving into connected node graph -->
    <path
      d="M3 20H7.5L10.5 11.5L14 28.5L17.5 8L21 25L24.5 17"
      stroke="var(--accent)"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="accent-shift"
    />
    <path
      d="M24.5 17L30.5 11M24.5 17L34 20M24.5 17L30 28M30.5 11L34 20M34 20L30 28"
      stroke="currentColor"
      stroke-opacity="0.45"
      stroke-width="1.35"
      stroke-linecap="round"
    />
    <circle cx="24.5" cy="17" r="2.2" fill="currentColor" />
    <circle cx="30.5" cy="11" r="2.4" fill="var(--accent)" class="accent-shift" />
    <circle cx="34" cy="20" r="2.4" fill="var(--accent)" class="accent-shift" />
    <circle cx="30" cy="28" r="2.2" fill="currentColor" fill-opacity="0.8" />
  </svg>

  {#if showWordmark}
    <span class="text-[15px] font-semibold tracking-[-0.02em] text-[var(--text)]">
      Riffmesh
    </span>
  {/if}
</span>
