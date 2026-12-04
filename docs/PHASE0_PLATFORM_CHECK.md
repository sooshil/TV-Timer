# Phase 0 — Platform check

The spike page (`src/spike/`) answers the questions that have to be settled before Phase 1. It covers:
- which web engine the TV runs
- which CSS and JS features are safe to use
- Web Audio
- remote key registration
- the screensaver API
- lifecycle events
- whether digits stay the same width
- how accurate a once-per-second timer is

## How to run it

**On a TV or the emulator**

1. Run `npm run build:spike`. This makes `dist/` launch `spike.html` instead of the app.
2. Open `dist/` as the Tizen project in the Tizen VS Code extension, then build and run it. With the Tizen CLI available, `npm run package -- --spike` works instead.
3. On the TV, do the following:
   - Press **Play test chime** and confirm you heard it.
   - Press **Screensaver OFF**, then **ON**.
   - Press the number, colour and Play/Pause keys and watch the "Last keys pressed" list.
   - Switch to another app and back.
   - Run **Ticker test (20 s)** with the screen in view.
4. Copy the results into the table below. The raw JSON is printed at the bottom of the page, and also logged to the console if you use Remote Inspector.

**In a desktop browser (baseline only)**

Run `npm run serve`, then open http://localhost:8080/spike.html.

Run `npm run build` (without `--spike`) afterwards so `dist/` points at the app again.

## Results

Pass criteria: every "needed" row must pass on the TV. The "we avoid" rows are for information only. If something we avoid turns out to be supported on all target TVs, we can relax the lint rule later.

| Check | Pass criteria | Desktop Chromium (baseline) | Emulator | Real TV (Tizen 6.0, 2021 model) |
|---|---|---|---|---|
| Chromium version | ≥ M63 | M156 ✅ | | M76 ✅ (page said "unknown", see note) |
| Tizen version | ≥ 5.0 | n/a | | 6.0 ✅ |
| `webapis.js` loads | yes | n/a (404 on desktop) | | ✅ |
| TV model (`productinfo`) | info | n/a | | ⚠️ "You do not have the privilege" (not needed, see note) |
| CSS Grid | yes | ✅ | | ✅ |
| CSS custom properties | yes | ✅ | | ✅ |
| `tabular-nums` | yes | ✅ | | ✅ |
| Flex `gap` / `clamp()` / `inset` / `backdrop-filter` / `conic-gradient` | info (we avoid them) | all supported | | ✗ / ✗ / ✗ / ✓ / ✓ |
| `performance.now` | yes | ✅ | | ✅ |
| localStorage read/write | yes | ✅ | | ✅ |
| Web Audio available | yes | ✅ (48 kHz, 5.3 ms base latency) | | ✅ (44.1 kHz, 50 ms base latency) |
| Test chime audible | heard | not tested (no audio in the pane) | | ✅ |
| Nunito 900 loads from the package | yes | ✅ | | ✅ |
| Digit width spread with `tnum` | < 0.5 px | 0.00 px ✅ | | 0.00 px ✅ (plain also 0.00) |
| Remote key registration (0–9, colours, media, CH±) | all registered | n/a | | ✅ |
| Number and colour keys arrive as keydown | yes | n/a | | ✅ (digits, colours, Play/Pause, CH±) |
| Screensaver OFF/ON calls succeed | success callback | n/a | | ✅ (no extra privilege needed) |
| `visibilitychange` fires on app switch | yes | ✅ | | ⚠️ never seen: Home → relaunch restarted the app, see note |
| Ticker accuracy (20 s) | max < 50 ms late | not meaningful, see note | | ✅ avg 0.7 / max 1.8 ms; rerun avg 0.5 / max 2.3 ms |

**Phase 2 debug screen on the TV (2026-12-01)** — everything worked: all 7 alarm sounds, the looping alarm, the 3 cues (tested at low volume), Keep awake ON/OFF updated the status from the real API callbacks, and every remote key showed up as its decoded action. Exit and reopen showed only "launched" again, confirming the app restarts rather than resumes.

**Notes from the second TV run (2026-12-01, Tizen 6.0) — all checks done**

- **Every "needed" row passes.** Phase 0's platform questions are answered.
- **Screensaver control works with only `tv.inputdevice`.** No extra privilege is needed for `webapis.appcommon.setScreenSaver`.
- **`productinfo.getRealModel()` needs a privilege we don't request.** The app doesn't need the TV model, so we leave it out (the plan says no unused privileges).
- **The ticker is accurate to ~2 ms worst case.** A plain `setTimeout` aimed at the next whole second, recomputed from `performance.now()` each tick, is enough. Phase 1 needs no extra correction step.
- **Home, then opening the timer again, restarted the app from scratch.** No `visibilitychange` was seen. So on this TV (and with the custom home launcher) *relaunch*, not suspend/resume, is the normal path back. Restoring a running timer from storage on launch (REWRITE_PLAN §9 "Relaunch") is therefore core Phase 1 work, not an edge case. Decided: resume a running timer automatically on launch (REWRITE_PLAN §9).
- **Key codes** weren't recorded; Samsung's are standard (digits 48–57, colours 403–406, Play/Pause 10252, CH± 427/428). `platform/keys.js` maps by key name with those codes as fallback and will be checked on the TV in Phase 2 (its debug screen shows decoded keys).

**Notes from the first TV run (2026-12-01, Tizen 6.0)**

- **The lint rules are confirmed by a real TV.** Even this 2021 TV lacks flex `gap`, `clamp()`, `inset` and `String#replaceAll`, and needs optional chaining and `??` lowered by the build.
- **The page reported the Chromium version as "unknown".** Samsung's user agent has no `Chrome/` token; it ends `(KHTML, like Gecko) 76.0.3809… TV Safari`. The spike now reads that form too.
- **`webapis` didn't load, or one of its calls threw.** The page hid which. The spike now shows the real error, so the next run tells us whether a permission is missing.
- **50 ms audio latency** is fine for alarms and chimes, and too large for anything needing tight sync. We don't need tight sync.
- **The lower half of the page didn't fit on screen** (keys, screensaver, lifecycle, fonts, ticker). The spike now scrolls with ▲ ▼.

**Notes from the desktop run (2026-12-01)**

- **Nunito's digits are equal width even without `tnum`.** Both measurements gave a 0.00 px spread. We keep `font-variant-numeric: tabular-nums` anyway, so the Classic and Digital fonts behave the same.
- **The ticker result is not meaningful yet.** It came out at an average of 393 ms late (max 947 ms), but the browser pane was hidden during the run. Hidden pages throttle timers and `requestAnimationFrame` heavily. Run the ticker test on the TV with the screen visible. That is the number that matters.
- **Lint now enforces the Chromium 63 floor.** `npm run lint` rejects CSS and JS that M63 lacks, using `scripts/check-css.mjs` and the restricted-API rules in `eslint.config.js`.

## Questions this run had to answer on a real TV (answered — see the notes above)

1. **Do `webapis.appcommon.setScreenSaver` and `webapis.productinfo` work with only the `tv.inputdevice` permission?** If either fails with a permission error, add the matching Samsung permission to `config.xml`. Add only the one that's needed.
2. **Which keys can be registered?** Some remotes have no colour keys (e.g. the Smart Remote / One Remote). That confirms the "hold OK" fallback in the Routines mockups is needed.
3. **Ticker accuracy on real hardware.** This decides whether the Phase 1 ticker needs a correction step.
4. **Profile name: `tv` or `tv-samsung`?** `config.xml` keeps v1's `tv`, which is known to install. Re-check it if the Samsung APIs misbehave.

## Decisions taken for Phase 0 (defaults from REWRITE_PLAN §11)

| # | Decision | Adopted |
|---|---|---|
| 1 | Minimum TV | Tizen 5.0 / Chromium 63 (2019+). esbuild target `chrome63` and `required_version="5.0"`. |
| 2 | Build tooling | Node + esbuild + Vitest + ESLint (dev-only). |
| 3 | App name & package id | Application id `sukajeecom.tvtimer`: package `sukajeecom` (exactly 10 letters/digits, as Tizen requires), widget id `http://sukajee.com/tvtimer`. The display name was a placeholder "Timer" at the time; it became "TV Timer" (2026-12-04). |
| 4 | Launch languages | English. The i18n scaffold arrives in Phase 2. |
| 5 | Fonts | Nunito (Rounded) is the default and bundled from `@fontsource/nunito` (OFL). Inter and JetBrains Mono get added when the font setting lands (Phase 5). |
| 6 | Sounds | Generated Web Audio tones plus CC0 samples. v1's `alarm.mp3` was removed because its licence is unknown, and it is still in git history. |
| 7 | Branch | v2 work is on the `v2` branch. `main` stays as the v1 reference. *(Superseded 2026-12-04: v2 was merged into `main`, which is now the source of truth.)* |
