# cobalt desktop

Electron wrapper that ships cobalt as a native desktop app for macOS, Windows and Linux.

The app is self-contained: it starts its own local cobalt api (bundled, listening on a random `127.0.0.1` port) and serves the built frontend from a second local port, then opens the UI in an Electron window. No hosted instance, no browser needed; the "community instance" defaults to the local api. The settings page still lets you point at a custom instance if you want.

## what's included

- `main.mjs` – Electron main process: spawns the bundled api (`ELECTRON_RUN_AS_NODE`), serves `resources/web` with the `Cross-Origin-Opener-Policy`/`Cross-Origin-Embedder-Policy` headers cobalt needs, native save dialog for downloads, external links open in the default browser, single-instance lock, menu.
- `preload.cjs` – injects the local api address (`window.COBALT_API_URL`) and a `window.cobaltDesktop.downloadURL()` bridge so file urls go through the native save dialog.
- `electron-builder.yml` – packaging config: dmg + zip (arm64, x64), NSIS installer + portable exe (x64), AppImage (x64).
- `scripts/afterPack.cjs` – ad-hoc signs the macOS app (no Developer ID required, but the app is unsigned; see notes below).
- `scripts/stage.mjs` – copies `web/build` into `resources/web`.

## local development

```bash
pnpm install

# 1. build the frontend (the default api url is overridden at runtime by the desktop shell)
WEB_DEFAULT_API=http://127.0.0.1:47100 pnpm --filter @imput/cobalt-web build

# 2. stage the frontend + icon
node desktop/scripts/stage.mjs

# 3. stage the api (standalone production tree with ffmpeg for this OS)
mkdir -p desktop/resources/api
pnpm --filter @imput/cobalt-api deploy --prod desktop/resources/api/app

# 4. run the app
pnpm --filter cobalt-desktop start
```

Package for the current OS:

```bash
pnpm --filter cobalt-desktop exec electron-builder --linux   # or --mac / --win
# artifacts land in desktop/dist/
```

macOS and Windows installers are built in CI (`.github/workflows/desktop.yml`) on macOS and Windows runners; pushing a `v*` tag publishes a GitHub release with every artifact.

## desktop-specific changes to upstream

- `api/src/processing/services/spotify.js` – new service. Spotify track links are matched to the same track on YouTube (public metadata from Spotify's embed page + YouTube search + duration/artist scoring) and downloaded through the existing YouTube audio pipeline, because Spotify's own streams are DRM-protected. Album/playlist links return a friendly "not supported yet" error.
- `api/src/processing/services/soundcloud.js` – fixed: SoundCloud now only serves HLS (fragmented AAC) transcodings for most tracks, so the service falls back to the best HLS stream (`aac_160k` etc.) and cobalt's ffmpeg converts it to the requested format.
- `api/src/processing/services/youtube.js` – exported `searchYouTube()` for the Spotify matcher.
- downloads: `settings → downloads` lets you pick a save folder (persisted in `<userData>/settings.json` via IPC in `main.mjs`/`preload.cjs`). When set, downloads go straight into that folder without the save dialog, and name collisions get `(1)`, `(2)` suffixes instead of overwriting; unset falls back to the native save dialog.
- `web/src/routes/supported/+page.svelte` – "supported services" section in the app listing every service with descriptions, formats, notes (incl. how Spotify works) and credits.
- `web/i18n/en/about/credits.md` – credits: desktop app by Samuel Aberenika (github.com/saberenika), thank-you to the cobalt team (imput). macOS About panel carries the same credits.
- `api/package.json` – removed `isolated-vm` (native module). `api/src/processing/services/youtube.js` now uses node's built-in `vm` for the youtube.js eval shim.
- `api/src/misc/crypto.js` – tunnel payload cipher uses canonical `aes-256-cbc` (Electron bundles BoringSSL, which rejects OpenSSL's `aes256` alias).
- `api/src/core/api.js` – git info falls back gracefully when there is no `.git` directory (packaged builds).
- `web/src/lib/api/api-url.ts` – prefers `window.COBALT_API_URL` injected by the desktop preload.
- `web/src/lib/download.ts`, `web/src/components/dialog/SavingDialog.svelte` – download urls are handed to the native save dialog in the desktop app.

## signing notes

Artifacts are **unsigned**:

- macOS: ad-hoc signed so Apple Silicon accepts it; Gatekeeper will warn. Right-click → Open, or run `xattr -dr com.apple.quarantine /Applications/cobalt.app`.
- Windows: SmartScreen will warn ("More info" → "Run anyway").

## testing hook

Set `COBALT_AUTOSAVE_DIR=/some/dir` to skip the native save dialog and save downloads straight to that directory (used for headless QA).
