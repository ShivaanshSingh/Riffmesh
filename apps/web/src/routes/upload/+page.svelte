<script lang="ts">
  import { resolve } from '$app/paths';
  import { CheckCircle2, UploadCloud } from 'lucide-svelte';
  import type { OpenLicenseCode, SampleType } from '@riffmesh/commons-client';
  import { contributeToCommonsEnabled } from '$lib/firebase/client';
  import { publishCommunitySample } from '$lib/firebase/samplesRepo';
  import { authStore } from '$lib/stores/auth.svelte';

  const MAX_SIZE_BYTES = 50 * 1024 * 1024;

  let file = $state<File | null>(null);
  let title = $state('');
  let description = $state('');
  let license = $state<OpenLicenseCode>('CC-BY-4.0');
  let type = $state<SampleType>('loop');
  let bpm = $state('');
  let musicalKey = $state('');
  let tagsInput = $state('');
  let rightsConfirmed = $state(false);
  let contributeToCommons = $state(false);
  let dragging = $state(false);
  let submitting = $state(false);
  let errorMsg = $state<string | null>(null);
  let publishedTitle = $state<string | null>(null);

  function validateAndSelectFile(candidate: File | null) {
    errorMsg = null;
    if (!candidate) return;
    if (!candidate.type.startsWith('audio/') && !/\.(wav|mp3|ogg|opus|flac|m4a)$/i.test(candidate.name)) {
      errorMsg = 'Please choose a valid audio file (WAV, MP3, OGG, Opus, FLAC, or M4A).';
      return;
    }
    if (candidate.size > MAX_SIZE_BYTES) {
      errorMsg = 'File exceeds 50 MB maximum upload size.';
      return;
    }
    file = candidate;
    if (!title.trim()) {
      title = candidate.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ');
    }
  }

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    errorMsg = null;
    publishedTitle = null;

    if (!file) {
      errorMsg = 'Select an audio file to upload.';
      return;
    }
    if (!rightsConfirmed) {
      errorMsg = 'Please confirm you hold the rights to publish under this open license.';
      return;
    }

    submitting = true;
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 12);

      const created = await publishCommunitySample({
        file,
        title: title.trim(),
        description: description.trim(),
        license,
        type,
        bpm: bpm ? Number(bpm) : null,
        musicalKey: musicalKey.trim() || null,
        tags,
        ownerUid: authStore.user?.uid ?? authStore.profile?.uid ?? 'anonymous-local',
        authorName: authStore.profile?.displayName ?? 'Riffmesh Creator',
        contributeToCommons
      });

      publishedTitle = created.title;
      file = null;
      title = '';
      description = '';
      bpm = '';
      musicalKey = '';
      tagsInput = '';
      rightsConfirmed = false;
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Upload failed.';
    } finally {
      submitting = false;
    }
  }
</script>

<svelte:head>
  <title>Upload — Riffmesh</title>
</svelte:head>

<section class="mx-auto max-w-3xl px-5 py-12 sm:px-8">
  <p class="font-mono-spec text-xs text-[var(--accent)] uppercase">
    Community Contribution
  </p>
  <h1 class="mt-1 text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
    Upload Open Audio
  </h1>
  <p class="mt-2 text-sm text-[var(--text-muted)]">
    Share stems, field recordings, loops, or SFX under CC0, CC BY, or CC BY-SA.
  </p>

  <form onsubmit={handleSubmit} class="mt-8 space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 sm:p-8">
    <!-- Drag-and-drop dropzone -->
    <div
      role="region"
      aria-label="Audio file dropzone"
      ondragover={(e) => {
        e.preventDefault();
        dragging = true;
      }}
      ondragleave={() => (dragging = false)}
      ondrop={(e) => {
        e.preventDefault();
        dragging = false;
        validateAndSelectFile(e.dataTransfer?.files?.[0] ?? null);
      }}
      class="rounded-2xl border-2 border-dashed p-8 text-center transition-colors {dragging
        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
        : 'border-[var(--border-strong)] bg-[var(--bg)]'}"
    >
      <UploadCloud class="mx-auto h-8 w-8 text-[var(--accent)]" />
      <p class="mt-3 text-sm font-medium text-[var(--text)]">
        {file ? `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)` : 'Drag and drop an audio file here'}
      </p>
      <p class="mt-1 text-xs text-[var(--text-muted)]">WAV, FLAC, OGG, Opus, MP3 · Up to 50 MB</p>
      <label class="mt-4 inline-block rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer">
        Browse File
        <input
          type="file"
          accept="audio/*"
          class="hidden"
          onchange={(e) => validateAndSelectFile(e.currentTarget.files?.[0] ?? null)}
        />
      </label>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label for="upload-title" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
          Title *
        </label>
        <input
          id="upload-title"
          type="text"
          required
          minlength={2}
          maxlength={120}
          bind:value={title}
          placeholder="Kyoto Rain Canopy"
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      <div>
        <label for="upload-license" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
          Open License *
        </label>
        <select
          id="upload-license"
          bind:value={license}
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="CC0">CC0 1.0 (Public Domain Dedication)</option>
          <option value="CC-BY-4.0">CC BY 4.0 (Attribution Required)</option>
          <option value="CC-BY-SA-4.0">CC BY-SA 4.0 (Share-Alike)</option>
        </select>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-3">
      <div>
        <label for="upload-type" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
          Type
        </label>
        <select
          id="upload-type"
          bind:value={type}
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
        >
          <option value="sfx">SFX</option>
          <option value="loop">Loop</option>
          <option value="one-shot">One-Shot</option>
          <option value="instrument">Instrument</option>
          <option value="ambience">Ambience</option>
          <option value="speech">Speech</option>
          <option value="music">Music</option>
        </select>
      </div>

      <div>
        <label for="upload-bpm" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
          BPM (optional)
        </label>
        <input
          id="upload-bpm"
          type="number"
          min={30}
          max={300}
          bind:value={bpm}
          placeholder="120"
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
        />
      </div>

      <div>
        <label for="upload-key" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
          Key (optional)
        </label>
        <input
          id="upload-key"
          type="text"
          maxlength={8}
          bind:value={musicalKey}
          placeholder="Fm"
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
        />
      </div>
    </div>

    <div>
      <label for="upload-tags" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
        Tags (comma separated, max 12)
      </label>
      <input
        id="upload-tags"
        type="text"
        bind:value={tagsInput}
        placeholder="field-recording, rain, stereo, ambient"
        class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
      />
    </div>

    <div>
      <label for="upload-desc" class="mb-1.5 block text-xs font-medium text-[var(--text)]">
        Commons-Compatible Description
      </label>
      <textarea
        id="upload-desc"
        rows={3}
        bind:value={description}
        placeholder="Recording location, microphone/synth chain, or performance notes..."
        class="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]"
      ></textarea>
    </div>

    {#if contributeToCommonsEnabled}
      <label class="flex items-start gap-2.5 text-xs text-[var(--text)] cursor-pointer">
        <input type="checkbox" bind:checked={contributeToCommons} class="mt-0.5 accent-[var(--accent)]" />
        <span>Also stage for Wikimedia Commons upload via authenticated MediaWiki OAuth.</span>
      </label>
    {/if}

    <label class="flex items-start gap-2.5 text-xs text-[var(--text-muted)] cursor-pointer">
      <input
        type="checkbox"
        required
        bind:checked={rightsConfirmed}
        class="mt-0.5 accent-[var(--accent)]"
      />
      <span>
        I confirm that I am the creator or hold sufficient rights to publish this audio under the
        selected open license ({license}).
      </span>
    </label>

    {#if errorMsg}
      <p class="text-xs text-red-500">{errorMsg}</p>
    {/if}

    <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
      <button
        type="submit"
        disabled={submitting}
        class="accent-shift rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-medium text-[var(--accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
      >
        {submitting ? 'Uploading & Analyzing Peaks…' : 'Publish Sample'}
      </button>

      {#if publishedTitle}
        <div class="inline-flex items-center gap-2 text-xs text-[var(--accent)]">
          <CheckCircle2 class="h-4 w-4" />
          <span>Published “{publishedTitle}”.</span>
          <a href={resolve('/library')} class="underline">View in Library →</a>
        </div>
      {/if}
    </div>
  </form>
</section>
