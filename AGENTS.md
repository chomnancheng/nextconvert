# AGENTS.md

## Package manager

**Bun** — use `bun install`, `bun run`, `bun add`. Do not use `npm`, `yarn`, or `pnpm`.

## Key commands

```bash
bun run dev            # prepare ffmpeg sidecar + `tauri dev` (starts Vite on 127.0.0.1:5173 itself)
bun run build          # prepare ffmpeg sidecar + `tauri build` → src-tauri/target/release/bundle/{macos,dmg,nsis}
bun run typecheck      # tsc --noEmit (renderer)
bun run check:rust     # cargo check on src-tauri
bun run lint           # ESLint (flat config: eslint.config.mjs)
cargo test --manifest-path src-tauri/Cargo.toml              # unit tests
cargo test --manifest-path src-tauri/Cargo.toml -- --ignored # real ffmpeg encodes (needs prepare:ffmpeg)
```

Requires a Rust toolchain (`rustup`). `vite build` fails without `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL` (public Neon Auth / Data API URLs; never the Postgres connection string).

## Architecture

**Tauri 2** desktop app (migrated from Electron):

| Layer | Source | Notes |
|---|---|---|
| Renderer | `app/renderer/` | React SPA built by Vite → `dist/renderer/` (`tsconfig.json`) |
| Backend | `src-tauri/src/` | Rust: `lib.rs` (commands, window, setup), `ffmpeg.rs`, `media.rs`, `store.rs`, `updates.rs` |
| Bridge | `app/renderer/lib/nativeApi.ts` | Installs `window.nativeAPI` (typed in `env.d.ts`) using `invoke()` / `listen()` |

- **FFmpeg** ships as a Tauri sidecar (`bundle.externalBin: binaries/ffmpeg`). `scripts/prepare-ffmpeg.mjs` copies the `ffmpeg-static` binary to `src-tauri/binaries/ffmpeg-<target-triple>` (gitignored); `--target <triple>` downloads another arch. At runtime it sits next to the app executable (`ffmpeg::ffmpeg_bin()`, override with `NEXTCONVERT_FFMPEG`).
- **Window** is frameless (`decorations(false)`), created in `setup` in `lib.rs`. Title-bar dragging uses `data-tauri-drag-region` (on the element itself, not children).
- **Dev:** `WebviewUrl::App` → `build.devUrl` **`http://127.0.0.1:5173`** (matches `vite.config.ts` `server.host`).
- **Production:** renderer is served from **`http://localhost:41923`** (fallback: random free port) via `tauri-plugin-localhost`, because Neon Auth needs an http origin. That origin counts as *remote* for Tauri's ACL, so **every command must be listed in `src-tauri/build.rs` (`AppManifest`) and in `src-tauri/permissions/app-commands.toml`** — otherwise it works in dev and fails silently in production with "not allowed by ACL".
- **Drag & drop:** Tauri intercepts OS file drops; `DropZone.tsx` uses `getCurrentWebview().onDragDropEvent` and `nativeAPI.expandImagePaths` (folders → images).
- **Persistence:** `store.rs` reads/writes the same JSON file Electron used — `<data_dir>/nextconvert/nextconvert-settings.json` — so settings, templates and `deviceId` (device licensing) carry over. Don't move it.

## Auth & device activation (Neon Auth / Better Auth)

- Client: `app/renderer/lib/neon.ts` (`@neondatabase/neon-js`, React adapter). Sign-in UI: `components/AuthScreen.tsx` (email/password + Google). Gate: `components/DeviceGate.tsx` + `hooks/useDeviceCheck.ts`.
- Activation is enforced server-side by the `check_device` SQL function (`docs/neon_activation.sql`): account must be `activated`, and each machine (`deviceId` from the store) counts against `max_devices`. Clients can only read their own `profiles`/`devices` rows (RLS); all writes go through `SECURITY DEFINER` functions.
- Admin: in-app **Admin page** (`pages/Admin.tsx`, `hooks/useAdminUsers.ts`, title-bar shield button, `AppPage` `"admin"`) — shown only when `check_device` returns `is_admin`. It lists every Neon Auth (Better Auth) user from `neon_auth."user"` joined with `profiles`/`devices`: Activate / Block, device limit, remove device. All through `SECURITY DEFINER` functions in **`docs/neon_admin.sql`** (`admin_list_users`, `admin_update_user`, `admin_remove_device`) that raise `forbidden` unless the caller is admin — run that file once in the Neon SQL Editor. Granting admin stays SQL-only: `update public.profiles set is_admin = true where email = '...';`.

## Videos tab (video → MP4)

- `pages/Videos.tsx` + `hooks/useVideoConvert.ts`; backend `ffmpeg::convert_video` / command `video_convert_run` (progress on `convert:progress`, cancel via `convert_cancel`).
- Accounts (`Template` profiles) carry optional `video` defaults (`VideoProfileSettings`: quality, maxHeight, mute, QR link/seconds, caption). Selecting an account on the Videos tab auto-fills them plus `outputDir`.
- **QR end card:** Rust builds a W×H PGM card (`qrcode` crate, matrix only) and `concat`s it after the scaled video; audio is `apad`ed with silence. **Caption** ("Scan this QR now") is a canvas-rendered PNG (`lib/captionPng.ts`, saved via `saveParagraphTempImage`) overlaid on the main segment only — canvas, not `drawtext`, so any script renders.

## Folder structure

```
app/
  renderer/     React SPA — index.html, main.tsx, App.tsx, globals.css
  renderer/components/   UI components
  renderer/pages/        Page-level components
  renderer/lib/nativeApi.ts  Tauri bridge (window.nativeAPI)
  lib/          utils.ts (cn) — shared renderer helpers
src-tauri/      Rust backend, tauri.conf.json, capabilities/, permissions/, icons/
scripts/        prepare-ffmpeg.mjs
docs/           APP_SPEC.md, AI_INSTRUCTIONS.md, UPDATE_WORKFLOW.md (some still describe Electron)
.cursor/rules/ nextconvert.mdc  — short agent context (Reel Stories UI, FFmpeg, persistence)
dist/           Renderer build output (gitignored)
```

## Tailwind + shadcn/ui

- Tailwind 3 with CSS variable tokens defined in `app/renderer/globals.css`.
- `components.json` is configured for shadcn/ui CLI: `npx shadcn@latest add <component>` places components in `app/renderer/components/ui/` and uses `app/lib/utils.ts` for `cn()`.
- **After any `shadcn add`**, verify the generated file imports `cn` as `@/lib/utils`, not `app/lib/utils` — the CLI sometimes emits the bare path, which Vite cannot resolve.
- `postcss.config.js` uses `module.exports` (CJS syntax). Do **not** convert it to ESM — the package has no `"type": "module"`, so Vite's PostCSS loader expects CJS.

## Critical quirks

- `postcss.config.js` must stay as CJS (`module.exports = ...`); the package has no `"type": "module"`.
- `tailwind.config.ts` content glob targets `app/renderer/**/*.{ts,tsx}` — add paths here if new directories are added outside `app/renderer/`.
- `vite.config.ts` sets `root: "app/renderer"` and `base: "./"`.
- Bundle identifier is `com.nextconvert.desktop` (Tauri warns on IDs ending in `.app`).
- Updates are the manual flow in `updates.rs`: it reads **`release/nextconvert/latest.json`** from the Neon S3 release bucket (public read; `{version, notes, pub_date, assets:[{name,url}]}`; override with `NEXTCONVERT_UPDATE_URL`), falling back to GitHub Releases. Versions restarted at **1.0.0** (must stay above 0.1.23 so old installs see updates). `choose_asset` accepts Tauri (`_aarch64.dmg`, `_x64.dmg`, `-setup.exe`) and legacy `-arm64.dmg` names.

## Platform / CI

`.github/workflows/build-desktop.yml` builds macOS arm64, macOS x64 (cross-compiled, ffmpeg via `--target`) and Windows x64, and on `v*` tags publishes `.dmg` / NSIS `.exe` to a GitHub Release **and** the bucket (job `publish-bucket`: installers under `nextconvert/<version>/`, then `latest.json` last). The tag must equal `package.json` version. Secrets: `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` (+ `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL` as secrets or vars). Release: bump `package.json` + `src-tauri/Cargo.toml`, commit, `git tag vX.Y.Z && git push origin vX.Y.Z`. Builds are unsigned.

---

## Reel Stories UI (renderer)

| Area | Files / notes |
|------|----------------|
| Shell tab label | **`Layout.tsx`**: tab **“Image to Reels”** (formerly Reel Stories), value **`reel-stories`**; Videos tab label is **“Video Converter”** (value `videos`) |
| Main surface | **`pages/ImageToReels.tsx`** |
| Mode switch | **By Images** (shipped): drop zone + `MediaTable` + `ConvertBar`. **By Paragraph** (stub): placeholder + same **`SettingsPanel`**. |
| Settings panel | **`pages/Settings.tsx`**: accordion **`CollapseGroup`**s; **`SETTINGS_GROUP_IDS`**; one text toggle **Expand all ↔ Collapse all**; **default all sections collapsed**; each group header shows a count badge of active / changed-from-default options (`activeByGroup`, tooltip lists them) |
| Account ↔ sidebar | `Template.reelSettings` (`ProfileReelSettings`: everything except output folder, encoder, parallel jobs). **`hooks/useAccountSettings.ts`** loads it once per account/mapping change, only on the visible tab (`useAppNav().page`) since both tabs share `settingsApi`; strip under the panel header offers **Save to account / Update account / Unlink**. Image to Reels uses the By Images profile or the By Paragraph account (`ParagraphTab onAccountChange`). |
| Convert footer | **`components/ConvertBar.tsx`**: compact progress **`done/total`** while running; success line + **Show in Finder** only (no per-file list) |

**Clear all** on `MediaTable` calls **`clearFiles()`** plus **`reset()`** from **`useConvert`** so “Done — N videos” and progress maps do not linger.

---

## AI Reels tab

- **`pages/AiReels.tsx`** → `ParagraphTab variant="ai-reels"`: AI only (topic field in `AIGeneratePanel withTopic`), scripts are editable inline in `ParagraphQueueList`, each script → layout PNG → one MP4.
- Length comes from **`ReelDurationPicker`** (59s default or custom 5–600s, localStorage `ai-reels-duration`) and overrides `settings.duration` for that run only; the tab's `SettingsPanel` uses `hideDuration`.
- Layouts (`hooks/useLayoutTemplates.ts`): **Facebook Posts** plus built-ins in `layouts/builtinLayouts.ts` (Story Card — default for AI Reels, Highlight, Midnight, Paper Note, Chat Bubble, Cinematic). Built-ins (incl. Facebook Posts, id `builtin-facebook-posts` or the legacy random-id copy named "Facebook Posts") are always present: `withBuiltins` re-adds any missing one on load, `deleteTemplate` refuses them, and the UI offers **Reset to original** (`resetTemplate`) instead of Delete. Layout vars are pinned to their defaults on the layout root at render time, because the app theme's own `--accent` / `--muted` etc. would otherwise leak in. Every layout blurs + frosts the name/handle like Facebook Posts (`BLUR()` helper; Design → Name blur / Name frost = 0 to show it). Layouts are listed grouped by `sortLayouts` / `layoutGroup`: social (Facebook, Instagram, TikTok, X, Threads, Reddit, LinkedIn) → styles → user's own. Saved built-ins are upgraded to the current HTML only while unedited (`builtinHtmlHash`). Social look-alikes (X, Threads, Instagram, Reddit, LinkedIn, TikTok reply) use no logos or verified badges; `{{handle}}` = profile name slug. Post text is passed through `sanitizePostHtml` (drops AI font/size/spacing/background styles; keeps bold/italic/color); `data-plain-text` also drops colors. `data-autofit` shrinks to 55% then cuts at a word with "…". Layout HTML supports `{{tokens}}`, `data-if="token"` (drop element when empty), `data-autofit` (shrink text to fit) and `var(--name, default)` → a control in the editor's **Design** tab; overrides are saved in `LayoutTemplate.vars`.
- **Account → layout:** `Template.layoutId` (set in `AccountSheet`, shown as a column on Accounts). Selecting that account on AI Reels / By Paragraph switches to its layout (effect in `ParagraphTab`, applied once per account/mapping change, so a manual pick still works); the Layout row shows an "Account's layout" badge.
- **Writing styles** (AI prompts, `hooks/useWritingStyles.ts`, localStorage `writing-styles`): managed on the **Writing Styles page** (`pages/WritingStyles.tsx`, title-bar ✎ button, `AppPage` `"writing-styles"`; editor is `WritingStyleFormModal` with `inline`). Changes sync via the `writing-styles:changed` window event. A **Preview** panel (`WritingStylePreview.tsx`) writes one sample with the editor's unsaved prompt (`onDraftChange` → `callAI`) and draws it with `AccountLayoutPreview` (chosen account + its layout or a picked one); the last sample per style is kept in localStorage `writing-style-samples` and shown as text in `AccountSheet`. **Account → style:** `Template.writingStyleId` (set in `AccountSheet`, column on Accounts); `AIGeneratePanel` gets `account` from `ParagraphTab` and switches to that style once per account/mapping change (badge "Account's style").
- **Layouts page** (`pages/Layouts.tsx`, title-bar button next to Accounts, `AppPage` `"layouts"`): thumbnail list + the editor rendered `inline`. Layout changes sync to every `useLayoutTemplates` via the `layouts:changed` window event.
- Layout editor (`LayoutTemplateFormModal.tsx`): Design / HTML (CodeMirror) / Counts tabs + live `LayoutPreview`, which runs the same `fillTemplate` + `finalizeTemplateRoot` steps as the PNG export.
- `useSettings()` is called once in `Layout.tsx` (`WorkspaceTabs`) and passed as `settingsApi` to both Reel Stories and AI Reels, so their settings panels stay in sync.

---

## Reel Stories & conversion pipeline (authoritative behavior)

High-level mental model:

1. **By Images:** user adds **JPG / PNG / WEBP** (each logical row → **one MP4**). Parallel encodes obey **`settings.concurrentJobs`** (1–8, default **4**).
2. **Optional B-roll** (folder + **Music & video background** in Settings → **Enable video background**): random clip **looped** under the composited photo. **Photo layout** (**`photoFit`**): **cover** (default), **contain** (letterbox / inset overlay), **stretch**.
3. **Optional music**: **non-repeating shuffle** (`ShuffleQueue` in **`hooks/useConvert.ts`**). FFmpeg **never** `-map`s B-roll audio; only optional music stream.

### FFmpeg (`src-tauri/src/ffmpeg.rs`)

- `ffmpeg::convert` / command **`convert_run`** — one MP4 per call; cancel via **`convert_cancel`** (kills the child).
- **Still:** `-loop 1` image → **`stillImageVF`** (fit mode) → optional AAC from music input.
- **Video-bg:** `-stream_loop -1` input 0; optional `-loop 1` overlay PNG; **`filter_complex`**: scaled/cropped bg, optional color wash (`drawbox`), overlay with **`format=yuva420p`** where needed.
- **Quality:** UI 0–100 maps to **`qualityToCrf`** ≈ **CRF 35 (small)** … **18 (sharp)** — *not* the old linear 0→51 scale (avoid multi‑100 MB short reels).
- **Audio:** AAC **128k** when music enabled.
- **Overlay box:** **`overlayImageMaxPercent`** **50–100%** (app default **100** unless user changed saved prefs).
- **`outputSizeBytes`:** **`stat`** after encode for MediaTable column.

### Renderer orchestration (`hooks/useConvert.ts`)

- Worker pool size: **`effectiveConcurrency(settings.concurrentJobs, tasks.length)`**.
- **`batchDir`** naming once per batch; **`convert:progress`** event keyed by **`jobId`**.

### Settings / persistence (`useSettings.ts` + **`src-tauri/src/lib.rs`**)

- **`saveAllSettings`** persists **`PersistedSettings` / settingsV2** including **`photoFit`**, **`concurrentJobs`**, **`videoBgOverlay`** (`overlayColor`, `overlayOpacity`, `overlayImageMaxPercent`), plus watermark/music/output/metadata/encoder/etc.
- **Folder paths / enabled flags:** still via **`videobg_*`** and **`music_*`** commands / store keys; **`getSavedVideoBgFolder`** → merge **`{ …cur.videoBg, enabled, folderPath, files, fileCount }`** without dropping overlay_* fields populated from **`videoBgOverlay`** / local state.

### Auxiliary IPC

- **`file_get_sizes(paths)`** (`nativeAPI.getFileSizes`): map path → byte size.

### AI content generation

- **Settings → AI** (`pages/AppSettings.tsx`, title-bar ⚙) configures DeepSeek (default), OpenAI, Groq or a custom OpenAI-compatible endpoint: key, model, base URL, creativity (temperature).
- All requests run in **`src-tauri/src/ai.rs`** (`ai_chat`, `ai_test`, `ai_list_models`) — API keys are stored in the settings file under `aiKeys` and are **never returned to the renderer** (only `hasKey` + last 4 chars).
- Renderer state: **`hooks/useAiSettings.ts`** (shared store; migrates old `groq-key` / `oai-key` localStorage keys once). `AIGeneratePanel` only picks writing style + count and calls `nativeAPI.aiChat`.

### New command checklist

1. `#[tauri::command]` in **`src-tauri/src/lib.rs`** + add to `generate_handler!`
2. Add the name to **`src-tauri/build.rs`** `COMMANDS` and `allow-<kebab-name>` to **`src-tauri/permissions/app-commands.toml`**
3. Expose it in **`app/renderer/lib/nativeApi.ts`** and type it under **`window.nativeAPI`** in **`app/renderer/env.d.ts`**

