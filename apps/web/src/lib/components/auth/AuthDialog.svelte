<script lang="ts">
  import { Mail, X } from 'lucide-svelte';
  import { authStore } from '$lib/stores/auth.svelte';

  interface Props {
    open: boolean;
    onClose: () => void;
  }

  let { open, onClose }: Props = $props();
  let email = $state('');

  async function handleEmailSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    await authStore.sendEmailLink(email);
    if (authStore.isSignedIn && !authStore.authError) {
      onClose();
    }
  }
</script>

{#if open}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Riffmesh"
      class="enter-rise w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 shadow-2xl"
    >
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="font-mono-spec text-[11px] text-[var(--accent)] uppercase">
            Riffmesh Account
          </p>
          <h2 class="mt-1 text-xl font-semibold tracking-tight text-[var(--text)]">
            Sign in to weave &amp; publish
          </h2>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Browse and edit locally anytime without an account. Sign in to upload samples or sync
            projects.
          </p>
        </div>

        <button
          type="button"
          onclick={onClose}
          aria-label="Close sign in dialog"
          class="rounded-full border border-[var(--border)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="mt-6 space-y-3">
        <button
          type="button"
          onclick={async () => {
            await authStore.signInWithGoogle();
            if (authStore.isSignedIn) onClose();
          }}
          class="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-4 py-2.5 text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--accent-soft)] cursor-pointer"
        >
          Continue with Google
        </button>

        <button
          type="button"
          onclick={async () => {
            await authStore.signInWithWikimedia();
            if (authStore.isSignedIn) onClose();
          }}
          class="accent-shift flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-fg)] transition-opacity hover:opacity-90 cursor-pointer"
        >
          Continue with Wikimedia (OAuth 2.0)
        </button>
      </div>

      <div class="my-5 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
        <span class="h-px flex-1 bg-[var(--border)]"></span>
        <span class="font-mono-spec">OR EMAIL LINK</span>
        <span class="h-px flex-1 bg-[var(--border)]"></span>
      </div>

      <form onsubmit={handleEmailSubmit} class="space-y-3">
        <div class="relative">
          <Mail class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="email"
            required
            bind:value={email}
            placeholder="you@example.org"
            class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2.5 pr-4 pl-10 text-sm text-[var(--text)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] cursor-pointer"
        >
          Send Passwordless Sign-In Link
        </button>
      </form>

      {#if authStore.emailLinkSent}
        <p class="mt-3 text-xs text-[var(--accent)]">
          Sign-in link dispatched. Check your inbox (or Emulator Auth log).
        </p>
      {/if}

      {#if authStore.authError}
        <p class="mt-3 text-xs text-red-500">{authStore.authError}</p>
      {/if}
    </div>
  </div>
{/if}
