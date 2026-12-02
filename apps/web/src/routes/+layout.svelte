<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { LogOut, Moon, Sun, User } from 'lucide-svelte';
  import RiffmeshLogo from '$lib/components/brand/RiffmeshLogo.svelte';
  import MeshShaderBg from '$lib/components/brand/MeshShaderBg.svelte';
  import MiniPlayer from '$lib/components/player/MiniPlayer.svelte';
  import AuthDialog from '$lib/components/auth/AuthDialog.svelte';
  import { authStore } from '$lib/stores/auth.svelte';
  import { themeStore } from '$lib/stores/theme.svelte';

  let { children } = $props();
  let authOpen = $state(false);

  onMount(() => {
    themeStore.sync();
    authStore.init();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  });

  onNavigate((navigation) => {
    if (!document.startViewTransition) return;
    return new Promise((resolveNav) => {
      document.startViewTransition(async () => {
        resolveNav();
        await navigation.complete;
      });
    });
  });

  const navItems = [
    { href: '/library', label: 'Library' },
    { href: '/studio', label: 'Studio' },
    { href: '/upload', label: 'Upload' }
  ] as const;
</script>

<div class="relative flex min-h-screen flex-col">
  <div
    aria-hidden="true"
    class="scroll-thread pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-[var(--accent)]"
  ></div>

  <MeshShaderBg />

  <!-- Minimal App Header -->
  <header class="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg-glass)] backdrop-blur-md">
    <div class="mx-auto flex h-15 max-w-6xl items-center justify-between px-5 sm:px-8">
      <a href={resolve('/')} class="rounded-lg py-1 transition-opacity hover:opacity-85">
        <RiffmeshLogo />
      </a>

      <nav aria-label="Primary" class="flex items-center gap-6 text-sm font-medium">
        {#each navItems as item (item.href)}
          {@const active = page.url.pathname === item.href}
          <a
            href={resolve(item.href)}
            class="transition-colors duration-200 {active
              ? 'text-[var(--text)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'}"
          >
            {item.label}
          </a>
        {/each}
      </nav>

      <div class="flex items-center gap-2.5">
        {#if authStore.isSignedIn && authStore.profile}
          <a
            href={resolve('/profile/[handle]', { handle: authStore.profile.handle })}
            class="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] sm:inline-flex"
          >
            <User class="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>@{authStore.profile.handle}</span>
          </a>
          <button
            type="button"
            onclick={() => authStore.signOutUser()}
            aria-label="Sign out"
            class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <LogOut class="h-3.5 w-3.5" />
          </button>
        {:else}
          <button
            type="button"
            onclick={() => (authOpen = true)}
            class="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--accent-soft)] cursor-pointer"
          >
            Sign In
          </button>
        {/if}

        <button
          type="button"
          onclick={() => themeStore.toggleMode()}
          aria-label="Toggle color theme"
          class="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer"
        >
          {#if themeStore.mode === 'dark'}
            <Sun class="h-4 w-4" />
          {:else}
            <Moon class="h-4 w-4" />
          {/if}
        </button>
      </div>
    </div>
  </header>

  <main class="relative z-10 flex-1 pb-24">
    {@render children()}
  </main>

  <MiniPlayer />
  <AuthDialog open={authOpen} onClose={() => (authOpen = false)} />

  <footer class="relative z-10 border-t border-[var(--border)] py-8">
    <div class="mx-auto flex max-w-6xl flex-col gap-4 px-5 text-xs text-[var(--text-muted)] sm:px-8">
      <div class="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div class="flex items-center gap-3">
          <RiffmeshLogo size={22} />
          <span class="font-mono-spec">Open sounds, woven together.</span>
        </div>
        <div class="flex items-center gap-5">
          <a href={resolve('/library')} class="hover:text-[var(--text)]">Library</a>
          <a href={resolve('/studio')} class="hover:text-[var(--text)]">Studio</a>
          <a href={resolve('/terms')} class="hover:text-[var(--text)]">Terms &amp; Licensing</a>
          <a
            href="https://commons.wikimedia.org"
            target="_blank"
            rel="external noreferrer"
            class="hover:text-[var(--text)]"
          >
            Wikimedia Commons
          </a>
        </div>
      </div>

      <p class="border-t border-[var(--border)] pt-4 leading-relaxed">
        Riffmesh is an independent open-source project and is not officially affiliated with or
        endorsed by the Wikimedia Foundation.
      </p>
    </div>
  </footer>
</div>
