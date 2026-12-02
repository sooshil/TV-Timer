# TV Timer (v2, in progress)

A big, remote-friendly countdown timer and stopwatch for Samsung Tizen TVs.

It's built for three kinds of use:
- **Teaching kids patience.** "When the ring is empty, we go to the park."
- **Everyday household timing.**
- **A public timer for game nights.**

v2 is a ground-up rewrite on the `v2` branch. The v1 app lives on `main`.

- Plan and roadmap: [docs/REWRITE_PLAN.md](docs/REWRITE_PLAN.md)
- Phase 0 platform check: [docs/PHASE0_PLATFORM_CHECK.md](docs/PHASE0_PLATFORM_CHECK.md)
- Approved UI mockups: the "TV Timer v2 Mockups" design canvas (link in the plan discussion)

## Requirements

- Node 20 or newer
- To install on a TV: the Tizen VS Code extension or Tizen Studio, with a Samsung certificate profile

**Minimum TV:** Tizen 5.0 (2019 models, Chromium 63). The build lowers modern JavaScript syntax to that version, and `npm run lint` rejects CSS and browser APIs that Chromium 63 doesn't support.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install the dev tools (esbuild, Vitest, ESLint, Nunito font). |
| `npm run build` | Production build into `dist/`. It checks that every file `config.xml` and the pages reference is present, and that bundle sizes fit the budget. |
| `npm run build:dev` | Unminified build with source maps. |
| `npm run build:spike` | Build `dist/` so the TV launches the platform check page instead of the app. |
| `npm run build:debug` | Build `dist/` so the TV launches the debug screen (sounds, keys, screensaver). |
| `npm run coverage` | Run the tests with a coverage report. |
| `npm run serve` | Dev build, then serve `dist/` at http://localhost:8080 (the spike is at `/spike.html`). |
| `npm test` | Unit tests (Vitest). |
| `npm run lint` | ESLint plus the CSS compatibility check. |
| `npm run check` | Lint, test and build: run this before committing. |
| `npm run package` | Build and package a signed `.wgt` with the Tizen CLI. Set `TIZEN_CLI` if it isn't on PATH, and optionally `TIZEN_PROFILE`. |
| `npm run icon` | Regenerate the placeholder app icon. |

## Running on a TV

1. Run `npm run build`.
2. Open the **`dist/`** folder (not the repo root) as the Tizen project. The build generates `dist/tizen_web_project.yaml` listing every packaged file.
3. Build, sign and run it on the emulator or a TV in developer mode.

## Project layout

```
config.xml        Tizen app manifest (copied into dist/; version synced from package.json)
scripts/          build, CSS compatibility check, packaging, icon generator
src/
  index.html      app page
  app.js          bootstrap
  core/           pure timing logic (no DOM), fully unit-tested
  styles/         design tokens (4 themes), base styles
  assets/         icon (fonts come from @fontsource/nunito at build time)
  spike/          Phase 0 platform check page
test/             Vitest unit tests
docs/             plan and phase notes
dist/             build output (gitignored), which is what gets packaged
```
