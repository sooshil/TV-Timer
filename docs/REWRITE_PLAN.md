# TV Timer v2 — Rewrite Plan

A ground-up rewrite of the Samsung TV countdown timer. It should work well for three audiences:

1. **Kids learning patience.** "When the timer ends, we go to the park." They need to *see* time passing, not read `58:12`.
2. **Everyday household use.** Cooking, homework blocks, screen-time limits.
3. **Groups.** Game nights and parties need a big public timer readable from across the room.

It should also be good enough to publish on the Samsung TV app store.

---

## 1. Guiding principles

| Principle | What it means in practice |
|---|---|
| **Readable from 5 metres** | Huge digits, high contrast, tabular figures, no thin weights. |
| **Understandable without reading** | Progress visual + color phases + icons, so a 4-year-old gets it. |
| **Remote-first** | Every action reachable with arrows + OK + Back. Number keys and color keys are shortcuts, never requirements. |
| **Cheap to run for hours** | 1 render per second while counting, zero JS work otherwise. Only `transform`/`opacity` animations. No blur filters. |
| **Never wrong about time** | Monotonic clock in-session, absolute end-time for persistence, survives suspend/resume and relaunch. |
| **Motion is optional** | Every decorative animation sits behind a setting, and the default is calm. |
| **Store-ready from day one** | Correct Back/Exit behaviour, multitasking, no unused privileges, no native `alert/confirm`. |

---

## 2. Lessons carried over from v1

| v1 problem | v2 answer |
|---|---|
| `alarm.mp3` & `icon.png` missing from the package | Build script copies everything into `dist/` and verifies the asset list. |
| Display rounded down, so a 0 showed for 1s before the alarm and `1:00:00` was never shown | Display rounds **up**. The alarm fires exactly when `0` appears. Unit-tested. |
| OK couldn't dismiss the alarm, and the alarm looped forever | Any key dismisses the alarm. Auto-stop after a configurable duration. |
| No paused/finished visuals | Explicit state machine with a distinct look for every state. |
| `Date.now()` jumps when the TV clock syncs | `performance.now()` while running. Wall clock only for persistence/"until" mode. |
| Focus list rebuilt 2–3× per key press, forcing layout | Focus graph built once per screen render. Geometry cached. |
| `transform: scale(3)` + `backdrop-filter` on digits | Real font sizes in viewport units. No backdrop blur anywhere. |
| Modern CSS on a declared Tizen 2.3 target | Explicit minimum target (§3) and a build that enforces it. |
| No custom digit entry | Number keys registered. Digit-wheel picker. |
| Screen saver could cover a running timer | Screen saver disabled while a timer is active, restored afterwards. |
| ~15 loose global flags | Pure state machines in `core/`, UI subscribes to state. |
| Native `confirm()` dialog | Custom, focus-trapped, themed dialog component. |
| README out of date | README generated from the feature list during release prep. |

---

## 3. Platform target & tooling

### Minimum TV (decision needed — see §11)

**Recommendation: Tizen 5.0+ (2019 TVs and newer, Chromium M63).**

That gives us ES2017, CSS Grid, CSS custom properties, Web Audio, and `woff2` fonts. It covers the large majority of TVs still in use.

To keep that floor, we **avoid** these: `clamp()`, `min()`/`max()` in CSS, `inset`, flexbox `gap`, `conic-gradient`, `backdrop-filter`, `:focus-visible`, ES modules at runtime, optional chaining in shipped code. esbuild down-levels the JS. CSS is hand-written to the M63 feature set.

### Tooling

- **No UI framework.** The app is small. Plain JS with a tiny render helper keeps the bundle ~30–50 KB and gives full control on weak TV CPUs.
- **esbuild** bundles `src/` into one `app.js` (target `chrome63`) and one `app.css`. This is a dev-only Node dependency. Nothing extra runs on the TV.
- **Vitest** for unit tests of everything in `core/`, using a fake clock.
- **ESLint** with a small rule set.
- **`npm run package`** runs build, then `tizen build-web`, then `tizen package` and produces a signed `.wgt` from `dist/`.

### Project layout

```
config.xml                  # copied into dist/ by the build
package.json
scripts/
  build.mjs                 # esbuild + asset copy + asset-list verification
  package.sh                # tizen CLI build + sign
src/
  index.html
  app.js                    # bootstrap
  core/                     # PURE logic, no DOM — fully unit-tested
    clock.js                # monotonic now(), wall-clock helpers
    countdown.js            # state machine: idle → running ⇄ paused → ringing → overtime
    stopwatch.js            # idle → running ⇄ paused, laps
    routine.js              # sequence of steps (later phase)
    ticker.js               # sleep-until-next-second-boundary scheduler
    format.js               # ms → "1:00:00", "4:59", "9"
  platform/                 # the ONLY place that touches Tizen APIs
    tizen.js                # feature detection, exit()
    keys.js                 # registerKey, keyCode → semantic action map
    lifecycle.js            # visibilitychange, suspend/resume
    screensaver.js          # webapis.appcommon on/off
  services/
    storage.js              # versioned localStorage wrapper with migrations
    settings.js             # schema, defaults, validation, change events
    audio.js                # Web Audio: preload, generated tones, fade-in, volume
    i18n.js                 # string tables
  ui/
    router.js               # screen stack, owns Back behaviour
    focus.js                # spatial navigation over cached rects
    dom.js                  # tiny h()/render helpers
    components/             # digits, progress-ring, progress-bar, pie, blocks,
                            # wheel-picker, dialog, toast, icon
    screens/                # home, timer-setup, timer-run, stopwatch,
                            # until-setup, routines, settings, about
  styles/
    tokens.css              # colors, spacing, type scale per theme
    base.css, components.css, screens.css, motion.css
  assets/
    fonts/                  # subsetted woff2, OFL licensed
    sounds/                 # CC0 / self-made short files
    icons/                  # SVG activity icons (no emoji — Tizen emoji support varies)
test/
docs/
dist/                       # build output (gitignored) — what gets packaged
```

---

## 4. Features

Each feature is tagged with its release: **v1.0** (first store release), **v1.1**, or **Later**.

### 4.1 Countdown timer — v1.0

**Setting the time**
- Quick-pick chips: 1, 2, 5, 10, 15, 20, 30, 45, 60, 90 min. The list is editable in Settings.
- A **Custom** wheel picker (H : M : S). Up/Down change a column, Left/Right switch columns, and number keys type directly.
- **Recent** row: the last 5 timers used, for one-press restart.

**Running screen**
- Huge time, rounded up. Format `H:MM:SS`, `M:SS`, or `S`, with an optional "always HH:MM:SS".
- Progress visual (§4.3).
- An optional **label + icon** ("Park time 🌳"), picked from a built-in icon set.

**Controls while running**
- OK: pause/resume. There is a clear **PAUSED** state, with dimmed digits and an icon.
- Up / Down: +1 min / −1 min. CH+ / CH− (or Right): +5 min / −5 min.
- Back: custom "Stop timer?" dialog.

**When time runs out**
- Warning chimes before the end (e.g. at 5 min and 1 min left). Configurable, and off by default.
- Color phases: calm, then "getting close", then "almost done". Thresholds are configurable.
- Final 10 seconds: emphasis. Bigger seconds, an optional gentle pulse, an optional tick sound.
- **Time's up** state: big message + icon, the alarm, and an optional celebration animation.
  - Any key silences the alarm.
  - OK then offers **Restart same timer** / **Done**.
- Optional **overtime**: after zero, count up in red (`+2:15`), so you know how late you are.
- Alarm auto-stops after a configurable time (default 1 min).

### 4.2 Stopwatch — v1.0

- Start/pause (OK), lap (Down or Green key), reset (Back → confirm, or Red key).
- `M:SS.t` display with an optional tenths digit. Tenths update at ~10 fps only while running. This is the one deliberate exception to the 1 Hz rule.
- Lap list showing the last 5 laps, with the best and worst laps highlighted. Up to 99 laps are stored.

### 4.3 Progress visuals — v1.0

These are the heart of the "patience" goal. All are selectable in Settings:

| Style | Good for | Rendering |
|---|---|---|
| **Ring** around the digits (default) | Everyone | SVG circle, `stroke-dashoffset` |
| **Draining pie** (disc shrinks to nothing) | Young kids | SVG arc path |
| **Bar** under the digits | Party / minimal | `transform: scaleX()`. GPU only, the cheapest option |
| **Frame**: a rounded rectangle outline around the digits that drains clockwise from top-center | Party / game night, fills the screen | SVG path with `pathLength`, `stroke-dashoffset` |
| **Blocks** (e.g. 10 tiles disappearing one by one) | Kids who can count | Opacity toggle on discrete tiles |
| **None** | Pure big digits | — |

**Efficiency rule:** a progress visual updates only when its visible change is ≥ 1 device pixel. For a 1-hour ring that is about every 3–4 s, not 60× a second. An optional **Smooth progress** setting uses a linear CSS transition between updates. It is off by default.

### 4.4 Count down to a clock time ("Until") — v1.1

"We leave for the park at **4:30 PM**." Pick a wall-clock time and the app counts down to it. This uses wall-clock time and re-syncs on resume.

### 4.5 Routines (sequences) — v1.1

A named chain of steps, such as **Play 30 min, then Tidy up 5 min, then Study 25 min**.
- A "Now / Next" strip on the running screen shows the current and next icons, which helps kids anticipate.
- Each transition plays a chime. Steps can auto-advance or wait for OK.
- Built-in examples are included and user routines are saved locally.
- Doubles as an **interval timer** for games and workouts (rounds × work/rest).

### 4.6 Idle clock & ambient — Later

When nothing is running, optionally show a large clock.

### 4.7 Ideas parked for later

- Multiple simultaneous timers.
- A turn timer for board games (chess-clock style for 2–6 players).
- A "random fun fact while you wait" panel for kids.

---

## 5. Settings — v1.0

Settings are grouped into sections. Each change applies instantly and is saved in versioned storage.

| Section | Setting | Options (default **bold**) |
|---|---|---|
| **Display** | Theme | **Midnight** (dark), Daylight (light), OLED Black, High Contrast |
| | Accent color | 6 swatches |
| | Font | **Rounded** (friendly), Classic, Digital — see §7 |
| | Time format | **Compact** (`4:59`), Always `HH:MM:SS` |
| | Show current clock on timer screen | **Off** / 12h / 24h |
| **Progress** | Style | **Ring**, Pie, Bar, Frame, Blocks, None |
| | Color phases | **On** / Off |
| | Phase thresholds | "Getting close" at **25 %**, "Almost done" at **10 %** |
| | Smooth progress | **Off** / On |
| **Sound** | Alarm sound | 6–8 choices with a preview |
| | Volume | 10 steps, **7** |
| | Gentle start (fade in) | **On** / Off |
| | Auto-stop alarm after | 30 s, **1 min**, 2 min, 5 min, Never |
| | Warning chimes | **Off**, 1 min, 5 min, 5 + 1 min |
| | Last-10-seconds tick | **Off** / On |
| **Motion** | Animations | Off, **Subtle**, Full |
| | Celebration at end | **On** (when animations ≠ Off) |
| **Timer** | Overtime counting | **On** / Off |
| | Quick-pick presets | Edit list |
| | Remember last timer | **On** / Off |
| **Screen** | Keep screen awake while running | **On** |
| | Burn-in protection (slow pixel drift + dim after 30 min) | **On** — matters for OLED TVs and hours-long timers |
| **General** | Language | English (more later) |
| | Reset all settings | confirm dialog |
| | About / licenses / version | — |

The **Motion** setting drives one attribute, `<html data-motion="off|subtle|full">`. All animations in `motion.css` are scoped under it, so turning motion off is one switch with no JS branches.

---

## 6. Sounds — v1.0

- **Generated tones (Web Audio):** chime, bell, soft beeps, marimba-like arpeggio. These are zero bytes, have no licensing issues, and are perfect for warnings and ticks.
- **2–4 sampled sounds:** e.g. classic alarm, gentle wake, kids' fanfare. They must be CC0/public-domain or self-recorded. Each is mono, 64–96 kbps, under 100 KB, and stored as a short loop.
- All sounds are decoded at startup into `AudioBuffer`s, so playback is instant with no `<audio>` element latency.
- Fade-in over ~3 s when "Gentle start" is on.
- Every sound has a preview in Settings.

---

## 7. Visual design direction

- **Fonts:** proportional fonts with **tabular figures** (`font-variant-numeric: tabular-nums`) look better than true monospace. Digits still never shift width. Candidates (all OFL, bundled locally, subset to Latin + digits):
  - *Rounded* — Nunito or Baloo 2: friendly for kids.
  - *Classic* — Inter or Manrope: clean and neutral.
  - *Digital* — JetBrains Mono or Space Mono: scoreboard feel.

  Phase 0 checks that each candidate actually ships `tnum`. Total font payload target is under 150 KB.
- **Layout:** the running screen is ~70 % digits plus progress. Labels, icons, and the clock sit in quiet corners. No cards-on-cards, glass, or blur.
- **Color phases** use hue *and* brightness changes so they work for color-blind viewers. The High Contrast theme drops gradients entirely.
- **Focus:** a thick, high-contrast focus ring plus a slight scale. The scale is a `transform` only, and is skipped when motion is off.
- **Home screen:** big mode tiles (Timer, Stopwatch, Until, Routines, Settings), with a Recent/Favorites row underneath. That replaces the v1 42-button grid, which was hard to navigate with a remote and heavy to render.
- **Safe area:** keep content 5 % in from every edge (TV overscan).

Before coding the UI we do a **mockup pass**: home, timer setup, running (each progress style), paused, time's up, stopwatch, and settings. We lock the look before building it.

---

## 8. Remote control map

| Key | Home / menus | Timer running | Time's up | Stopwatch |
|---|---|---|---|---|
| Arrows | Move focus | Up/Down ±1 min | Silence alarm | Down: lap |
| OK | Select | Pause / resume | Silence, then Restart/Done | Start / pause |
| Back | Up one level; on Home, exit | "Stop timer?" dialog | Silence, then Done | Reset dialog |
| 0–9 | Direct entry in the picker | — | Silence | — |
| Play/Pause | — | Pause / resume | Silence | Start / pause |
| Stop | — | Stop dialog | Done | Reset dialog |
| CH+ / CH− | Page | ±5 min | — | — |
| Red / Green / Yellow / Blue | Shortcuts (Stopwatch / Timer / Restart last / Settings) | Red: stop, Green: +1 min | — | Red: reset, Green: lap |

On the time's-up screen, the **first key press only silences the alarm**. That way a kid mashing buttons doesn't accidentally navigate away.

Keys are registered via `tizen.tvinputdevice.registerKey` (needs the `tv.inputdevice` privilege) and mapped to semantic actions in `platform/keys.js`. Screens only ever see actions like `"up"`, `"ok"`, `"back"`, `"digit:5"`.

---

## 9. Reliability & lifecycle

- **Time source:**
  - A running timer stores `endAt` as a **monotonic** deadline (`performance.now()`) for display.
  - It also stores a wall-clock `endAtEpoch` for persistence.
  - Pausing stores the remaining milliseconds.
- **Ticker:** sleep until the next second boundary, render in `requestAnimationFrame`, repeat. There is no `setInterval`. No timer, no tick.
- **Suspend/resume** (`visibilitychange`): the ticker is paused while hidden. On resume, the remaining time is recomputed. If the deadline passed while hidden, the app shows **"Time's up — ended 3 min ago"** with overtime.
- **Relaunch:** an active timer or stopwatch is saved to storage at every state change (not every tick). On launch, the app **resumes it automatically**, straight onto its running (or time's-up) screen. Decided 2026-12-01: the Phase 0 TV restarts the app on Home → reopen, so relaunch is the normal way back and an extra prompt would just be in the way. Back from that screen goes to Home as usual.
- **Screen saver:** turned off when a timer or stopwatch is running and restored on pause, finish, or exit.
- **Background limitation (documented to users):** TV apps can't ring while another app is in the foreground. The "ended X ago" view covers this honestly.

---

## 10. Phased delivery

Each phase ends with something that runs on the emulator and passing tests.

**Branches (2026-12-04):** v2 was merged into `main` (PR #3), so `main` is now the source of truth and the v1 code is gone from it (it stays in git history, up to `37e4ee2`). Work continues on short-lived branches off `main`, merged back by pull request. The `v2` and `store-prep` branches are finished with. **Release plan (2026-12-04):** the first store release is **version 1.0.0** (the v1 app was never published, so numbering starts fresh). The old app is tagged `v1-legacy` (`37e4ee2`); store prep happens on `release/1.0`, cut from `main`, and the exact commit submitted to Seller Office gets the tag `v1.0.0`. The full process is in [RELEASING.md](RELEASING.md).

**Status (2026-12-03):** Phases 0–8 are done (then on the `v2` branch). Phase 0: mockups, tooling, spike passed on a real Tizen 6.0 TV ([PHASE0_PLATFORM_CHECK.md](PHASE0_PLATFORM_CHECK.md)). Phase 1: `core/` plus storage, settings, session. Phase 2: `platform/`, generated-sound audio, i18n, debug screen (passed on the TV). Phase 3: router, focus, dialog, toast, motion; Home and Settings. Phase 4: Timer MVP (tested on the TV; skipped-second and colour-sync fixes followed). Phase 5: digit fonts, accent colours, progress-style cards, quick-picks editor, About. Phase 6: Stopwatch with laps, Pie / Frame / Blocks, celebration. Phase 7: Routines — list with three ready-made ones, builder (arrows + OK; optional typed names), step picture and time screens, Now / Next while running, "Time for …!" between steps or automatic advance, skip with Yellow, resume on relaunch with catch-up. Phase 8: Until — next half hours as quick picks, a clock picker (12/24 h with the clock setting; a passed time means tomorrow), "until 4:30 PM" while running, "It's 4:30 PM!" at the end. 263 tests, ~98 % coverage. Phase 9 (2026-12-03, first part): an optional picture or typed name for single timers (shown while running and at Time's up, kept through relaunch), the 1-minute warning sounds different from the 5-minute one and both show a "5 min left" note on screen, and the classic / gentle / fanfare stand-ins were rebuilt from layered partials. Classic plays a CC0 mechanical alarm-clock bell from BigSoundBank, and Gentle became "Music box": a short original tune arranged from BigSoundBank's CC0 single music-box notes (the dreamcatcher chimes were too quiet and didn't feel like an alarm; credits in src/assets/sounds/CREDITS.md), falling back to the generated notes until loaded or if the TV can't decode them. Fanfare plays Kenney's CC0 steel-drum jingle STEEL02 (15 KB). Phases 5–9 still need a run on the TV. Languages: English only for now (decided 2026-12-02); others only if the app gets popular after publishing, and not Nepali.

**Update (2026-12-04):** the app is now called **TV Timer** (name chosen 2026-12-01). New icon: an amber stopwatch with a mint time-left wedge, 512 × 423 (the store size), drawn by `npm run icon`. `npm run screenshots` captures 14 screens in headless Chrome into `store/screenshots/` (1920 × 1080 JPG, all under 500 KB), used by the README and the store listing. The in-app header logo matches the icon. The production build no longer packages the spike and debug pages. Fixed: the Pie and Frame stayed green to the end (a CSS ordering bug hid their amber and coral phases). The README now lists every feature. Still from `store-prep`: the 1920 × 1080 store background image; the rest of that branch is superseded.

**Order changed 2026-12-02:** the owner wants every planned feature built and tested at home before publishing, so Routines, Until and labels come before store prep. The store-prep work started earlier was parked on the `store-prep` branch; its name and screenshot script have since been brought over (2026-12-04) and the rest is superseded. Deferred: sampled CC0 sounds (part of Phase 9).

The mockups added two things that aren't reflected in the table below:
- The **Frame** progress style, alongside Pie and Blocks.
- A **routine builder** design: arrows + OK only, no typing. It belongs to Phase 8 (v1.1).

| Phase | Scope | Done when |
|---|---|---|
| **0. Foundations** | New branch `v2`. Package/tooling (esbuild, Vitest, ESLint). Remove v1 files. Platform capability spike on the emulator and one real TV: engine version, Web Audio, key registration, screensaver API, `tnum` in fonts. **UI mockups** approved. | `npm run build && npm test` work. Mockups signed off. Spike results noted in `docs/`. |
| **1. Core engine** | `clock`, `format`, `ticker`, `countdown` and `stopwatch` state machines, storage + settings schema with migrations. | ~100 % unit-test coverage of `core/`, including rounding, pause, overtime and resume edge cases. |
| **2. Platform & services** | keys, lifecycle, screensaver, exit, audio (generated tones + buffers), i18n scaffold. | A debug screen can play every sound, show the decoded key actions, and toggle the screensaver. |
| **3. UI shell** | router + Back stack, spatial focus, themes/tokens, fonts, dialog, toast, motion system. | You can navigate Home → Settings → back → exit using the remote alone. |
| **4. Timer (MVP)** | quick picks, wheel picker, recents, running screen with ring/bar, pause, ±time, color phases, time's up + alarm + restart, overtime. | A family can use it end to end. A 24-hour run shows flat memory. |
| **5. Settings** | All of §5 wired up, with live preview. | Every setting persists across relaunches. |
| **6. Stopwatch + more progress styles** | Stopwatch with laps. Pie and Blocks styles. Celebration animation. | Feature-complete for **v1.0**. |
| **7. Routines** | Routines list + ready-made, builder, step picture/time, Now / Next, waiting between steps, repeats. | Done 2026-12-02. |
| **8. Until** | Count down to a clock time ("park at 4:30 PM"), wall-clock based, re-syncs on resume. | Done 2026-12-02. |
| **9. Labels & polish** | Label + picture for single timers, warning chimes polish, sampled CC0 sounds. (English only.) | Every planned feature tested on the TV at home. |
| **10. Store prep** | On `release/1.0`. Done: app name, icon, screenshots, README, store artwork (logo, icon background, detail background), listing text, privacy policy, release checklist, tester guide content (all in `store/`). Still to do: the tester guide as .pptx, Seller Office account and country decision (Public Sellers: US only), the signed package, a second TV model year, submission. Track it in `store/CHECKLIST.md`. | `.wgt` submitted to Seller Office. |

### Performance budget (checked in phases 4 and 6)

- Bundle: JS < 120 KB min, CSS < 40 KB (raised in Phase 7 when Routines, Until and labels moved ahead of store prep; the original 60 / 25 KB were set for the smaller v1.0. 90 KB of JS is about 25 KB gzipped and parses in a few ms on the TV), fonts < 150 KB, sounds < 400 KB total.
- Key press to focus visible: < 50 ms on a 2019 TV.
- While a timer runs: one DOM text write per second, and the progress writes only when it changes by ≥ 1 px. No layout thrash (no reading geometry after writes).
- 24-hour soak test: no memory growth, display never drifts more than 0.1 s from the real deadline.

---

## 11. Decisions needed before Phase 0

Phase 0 went ahead with these recommendations as defaults. For #3 you chose application id `sukajeecom.tvtimer`, with package `sukajeecom`. See [PHASE0_PLATFORM_CHECK.md](PHASE0_PLATFORM_CHECK.md) for what was adopted.

| # | Decision | Recommendation |
|---|---|---|
| 1 | **Minimum TV year** | 2019+ (Tizen 5.0). Going back to 2017–2018 costs CSS Grid and more JS down-leveling. |
| 2 | **Build tooling** (Node + esbuild + Vitest, dev-only) | Yes. Tests on the timing core are what keep v2 honest. |
| 3 | **Final app name & package id** | Decide before the first store upload. The Tizen package id **cannot change** after publishing. The current `sukajee123.timer` is probably not what you want long-term. |
| 4 | **Launch languages** | English at v1.0, with i18n built in so more are cheap. |
| 5 | **Fonts** | Shortlist 3 from §7 in the mockup pass. |
| 6 | **Sound sourcing** | Generated tones + 2–4 CC0 samples. |
| 7 | **v1 branch** | Keep `main` as the v1 reference. Build v2 on a fresh `v2` branch, then replace `main` when v2 reaches Phase 4. *Done 2026-12-04: v2 replaced `main` (PR #3).* |
