# Riffmesh

> **Open sounds, woven together.**

Riffmesh is an open-source, browser-based open audio library and lightweight multi-track DAW for the Wikimedia ecosystem — built with **SvelteKit 5 (runes)**, **Tailwind CSS v4**, **Web Audio API (`AudioWorklet` + `OfflineAudioContext`)**, **PixiJS v8 (WebGPU/WebGL2)**, and **Firebase**.

## Monorepo Architecture
- `apps/web` (`@riffmesh/web`) — SvelteKit 5 + Vite + Tailwind CSS v4 + PWA + PixiJS v8 single-canvas DAW
- `packages/audio-engine` (`@riffmesh/audio-engine`) — `AudioWorklet` mixer, Worker peak/spectrogram analysis, command undo/redo, `OfflineAudioContext` WAV + `ATTRIBUTION.txt` bundler
- `packages/commons-client` (`@riffmesh/commons-client`) — Wikimedia Commons Action API client (`origin=*`, `Api-User-Agent`), open-license filtering (`CC0`, `CC BY`, `CC BY-SA`, `PD`), attribution builder
- `functions` (`@riffmesh/functions`) — 2nd-gen Firebase Cloud Functions (`processUploadedAudio`, `commonsProxy`, `wikimediaOAuthStart`/`Callback`, `handleModerationReport`, `incrementDownloadCount`)

## Setup & Local Development
```bash
npm install
cp .env.example apps/web/.env.local
npm run dev
```

### Firebase Emulator Suite
```bash
npm run emulators
```
Set `PUBLIC_USE_FIREBASE_EMULATORS=true` in `apps/web/.env.local` to run Auth, Firestore, Cloud Storage, Functions, and Hosting locally at `$0`.

### MediaWiki OAuth 2.0 (Optional Production Auth)
Register an OAuth 2.0 consumer on Meta-Wiki and configure Firebase Functions secrets:
```bash
firebase functions:secrets:set WIKIMEDIA_CLIENT_ID
firebase functions:secrets:set WIKIMEDIA_CLIENT_SECRET
```

## Testing & Verification
```bash
npm test         # Vitest unit tests (@riffmesh/commons-client, @riffmesh/audio-engine)
npm run check    # SvelteKit sync + svelte-check (TypeScript strict)
npm run lint     # ESLint across all workspaces
npm run build    # Build all packages + static SvelteKit bundle
npm run test:e2e # Playwright E2E flow (search -> preview -> add to track -> export)
```

## Deployment (Firebase Hosting + Functions)
```bash
npm run build
npm --workspace=@riffmesh/functions run build
firebase deploy
```

## Legal & Attribution
- Riffmesh source code is licensed under the [MIT License](./LICENSE).
- Audio samples retain their original open licenses (`CC0`, `CC BY`, `CC BY-SA`, or `PD`), and every DAW export bundles `ATTRIBUTION.txt` with license propagation warnings.
- Riffmesh is an independent open-source project and is not officially affiliated with or endorsed by the Wikimedia Foundation.
