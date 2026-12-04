# TV Timer

A big, friendly countdown timer, stopwatch and routine timer for Samsung Tizen TVs, used entirely with the remote.

![Home screen](store/screenshots/01-home.jpg)

It's built for three kinds of use:
- **Teaching kids patience.** "When the pie is empty, we go to the park." Children can *see* time passing, with no need to read `58:12`.
- **Everyday household timing.** Cooking, homework blocks, screen-time limits, bedtime.
- **A public timer for groups.** Game nights and parties, readable from across the room.

This is version 2, rewritten from scratch. `main` holds it and is the source of truth; new work goes on a branch off `main` and comes back through a pull request, and each store version is prepared on a `release/X.Y` branch (see [docs/RELEASING.md](docs/RELEASING.md)). The first version (a simple 42-button countdown, never published) survives only in git history, up to commit `37e4ee2`.

**Contents:** [Features](#features) · [Remote control](#remote-control) · [Settings](#settings) · [Privacy](#privacy) · [Development](#development) · [Credits](#credits)

---

## Features

### Home

Five big tiles (**Timer**, **Stopwatch**, **Until**, **Routines**, **Settings**) and a **Recent** row with your last five timers, each with its picture or name. A recent timer starts with one press.

Coloured buttons are shortcuts on Home: **green** sets a timer, **red** opens the stopwatch, **blue** opens Settings, and **yellow** runs your most recent timer again.

### Timer (count down)

![Set a timer](store/screenshots/02-set-a-timer.jpg)

- **Quick picks:** one press starts a common time. The defaults are 1, 2, 5, 10, 15, 20, 30 and 45 minutes, 1 hour and 1½ hours; you can edit the list (up to 12) in Settings.
- **Custom time:** an hours / minutes / seconds wheel. ▲ ▼ turn a column and the number keys type straight into it, for any time up to 99:59:59.
- **Picture or name (optional):** pick a picture such as Park, Read, Meal or Bed, or type a name with the remote's keyboard. It shows while the timer runs and when it ends, and is kept with the timer in Recent.
- **Remember the last timer:** the wheel opens at the time you used last.

### While it runs

![Running timer with the Ring style and a picture](store/screenshots/03-ring.jpg)

- **Huge digits** in fixed-width figures, so the numbers never jiggle. The time shrinks to fit when hours appear; in the big-digit styles (Frame, Bar, Blocks, Digits only) it grows for the final 10 seconds.
- **Six progress styles** (Settings → Progress):

  | Ring | Pie | Blocks |
  |---|---|---|
  | ![Ring](store/screenshots/03-ring.jpg) | ![Pie](store/screenshots/04-pie.jpg) | ![Blocks](store/screenshots/05-blocks.jpg) |
  | A circle that empties. Works for everyone. | A disc that shrinks to nothing, easiest for young children. | Tiles that go out one by one: one per minute for whole-minute timers of 2–12 minutes, otherwise ten. For kids who can count. |

  | Frame | Bar | Digits only |
  |---|---|---|
  | ![Frame](store/screenshots/06-frame.jpg) | ![Bar](store/screenshots/07-bar.jpg) | — |
  | A border round the whole screen that drains back to the top. Great across a big room. | Big digits with a line underneath. Clean for parties. | Just the big time. |

- **Colour phases:** calm green, then amber when it's "getting close" (25 % left by default), then coral when it's "almost done" (10 %, and always for the last 10 seconds). Both thresholds can be changed, or the colours turned off. The brightness changes as well as the hue, so the phases also work for colour-blind viewers.
- **Final seconds:** the last 10 seconds turn coral, with a "FINAL SECONDS" label in the big-digit styles, a gentle pulse when Animations is Full, and an optional tick sound.
- **Warning chimes** at 5 minutes and/or 1 minute before the end. The two sound different, and a "5 min left" or "1 min left" note appears on screen.
- **Change the time while it runs:** ▲ ▼ add or take away 1 minute, ◀ ▶ 5 minutes. OK pauses and resumes; a big PAUSED label makes it obvious.
- **Stop asks first** ("Stop the timer? 4:12 is left."), so a stray Back press doesn't lose it.
- **Wall clock** in the corner (12- or 24-hour) if you want it.
- The key hints fade after a few seconds so the screen is just the timer.

### Time's up

![Time's up](store/screenshots/08-times-up.jpg)

- A big "Time's up!" with confetti (it bursts out from the badge; with Animations set to Full it floats for a while).
- **Seven alarm sounds:** Chime, Bell, Beeps, Marimba, Classic alarm, Music box and Fanfare. A **Gentle start** fades the alarm in over 3 seconds, and it **stops by itself** after 30 seconds, 1, 2 or 5 minutes, or never.
- **Kid-proof:** the first button press only silences the alarm, so mashing buttons can't leave the screen by accident. Then **Again** restarts the same timer, and **Done** goes home.
- **Overtime:** after zero it counts up in red ("+2:15 since it ended"), so you know how late you are.
- If the TV was off or another app was open when time ran out, it says so honestly ("Time's up — ended 3 min ago") and doesn't ring for an old timer.

### Stopwatch

![Stopwatch with laps](store/screenshots/09-stopwatch.jpg)

- Big `12:35.7` digits with tenths of a second (tenths can be turned off). OK starts and pauses.
- **Laps** with the green button: up to 99. The newest five show beside the clock, newest first. ▲ ▼ move through older ones.
- The **fastest and slowest** laps are marked in the list and spelled out under the clock, big enough to read across the room.
- Until the first lap, the clock has the screen to itself.
- Back or red asks "Reset the stopwatch?" before throwing the time away.

### Until (count down to a clock time)

| Pick a time | Running |
|---|---|
| ![Until setup](store/screenshots/12-until-setup.jpg) | ![Until running](store/screenshots/13-until-running.jpg) |

"We leave for the park at **5:30 PM**." The next four half hours are one-press picks, or set any time on the clock picker (12- or 24-hour, following the clock setting; a time that has already passed today means tomorrow). While running it shows "until 5:30 PM", and at the end "It's 5:30 PM!". It follows the real clock, so it stays right even after the TV has been off.

### Routines

| Routines | Running a routine |
|---|---|
| ![Routines list](store/screenshots/10-routines.jpg) | ![Routine running with Now and Next](store/screenshots/11-routine-running.jpg) |

A routine is a chain of steps, such as **Homework 25 min → Break 5 min, three times**.

- **Three ready-made routines:** Bedtime (Bath → Brush teeth → Read), Homework blocks (25 + 5, ×3) and Game rounds (2 min rounds with 30 s breaks, ×5). Start one as it is, or open it and change it.
- **Your own routines:** up to 8, each with up to 8 steps. Build them with the arrows and OK alone, with no typing needed:
  - each step has a **picture** (Play, Homework, Read, Park, Meal, Bath, Brush teeth, Bed, Tidy up, Screen time, Music, Break, Car ride…) or a typed name, and a time of at least 5 seconds;
  - **repeat** the steps up to 10 times;
  - **start the next step** automatically, or only when you press OK (a "Time for Bath!" screen waits for you);
  - an optional **chime between steps**;
  - **move** or **remove** steps, and **edit**, **duplicate** or **delete** whole routines. A routine's name is made from its steps unless you type one.
- **While running:** a **Now → Next** strip shows the current and next step with their pictures, plus "Step 3 of 6". **Yellow** skips to the next step. The alarm and celebration come at the end ("All done!").
- Remotes without coloured buttons: **hold OK** on a routine for Edit / Duplicate / Delete.

### Works the way a TV app should

- **Picks up where it left off.** A running timer, Until countdown, routine or stopwatch is saved at every change. If the TV restarts the app (pressing Home and coming back does this on many models), it comes straight back, with any time that passed counted.
- **Keeps time precisely.** The timer runs from a fixed deadline, not by counting ticks, so it never drifts, even over many hours.
- **Keeps the screen on** while a timer runs (the screensaver is held off), and lets it sleep again when paused or done.
- **Burn-in protection** for OLED TVs: the picture shifts a few pixels every minute and dims after 30 minutes without a button press.
- **Readable from 5 metres:** heavy fonts, high contrast, and a 5 % safe margin from every screen edge.

---

## Remote control

| Button | Home & menus | Timer running | Time's up | Stopwatch | Routine running |
|---|---|---|---|---|---|
| Arrows | Move | ▲ ▼ ±1 min · ◀ ▶ ±5 min | Silence, then choose | ▲ ▼ move through laps | ▲ ▼ ±1 min · ◀ ▶ ±5 min |
| OK | Select | Pause / resume | Silence, then Again / Done | Start / pause | Pause / resume; OK on "Time for …!" starts the step |
| Back | Up a level; exits from Home | "Stop the timer?" | Silence, then Done | "Reset the stopwatch?" | "Stop the routine?" |
| 0–9 | Type into the time wheel | — | Silence | — | — |
| Play / Pause | — | Pause / resume | Silence | Start / pause | Pause / resume |
| Stop | — | "Stop the timer?" | Done | "Reset the stopwatch?" | "Stop the routine?" |
| CH + / − | — | ±5 min | — | — | ±5 min |
| 🟢 Green | Set a timer | +1 min | — | Lap | +1 min |
| 🔴 Red | Stopwatch (on a routine: delete) | "Stop the timer?" | — | "Reset the stopwatch?" | "Stop the routine?" |
| 🟡 Yellow | Run the last recent timer (on a routine: edit) | — | — | — | Next step |
| 🔵 Blue | Settings | — | — | — | — |

---

## Settings

![Settings](store/screenshots/14-settings.jpg)

Every change applies and saves straight away. ◀ ▶ change a value; the alarm sound and volume play a preview.

| Section | Setting | Choices (default in **bold**) |
|---|---|---|
| **Display** | Theme | **Midnight**, Daylight, OLED black, High contrast |
| | Accent colour | **Mint**, Sky, Indigo, Violet, Lime, Pearl |
| | Font for the digits | **Rounded** (Nunito), Classic (Inter), Digital (JetBrains Mono) |
| | Time format | **Compact (4:59)**, Always 00:04:59 |
| | Clock on the timer screen | **Off**, 12-hour, 24-hour |
| **Progress** | Progress style | **Ring**, Pie, Bar, Frame, Blocks, Digits only (picture cards) |
| | Colour changes as time runs low | **On** / Off |
| | "Getting close" at | 10–50 % left (**25 %**) |
| | "Almost done" at | 5–20 % left (**10 %**) |
| | Smooth progress | **Off** / On (glides instead of stepping) |
| **Sound** | Alarm sound | **Chime**, Bell, Beeps, Marimba, Classic alarm, Music box, Fanfare |
| | Volume | 1–10 (**7**) |
| | Gentle start (fade in) | **On** / Off |
| | Stop the alarm after | 30 s, **1 min**, 2 min, 5 min, Never |
| | Warning chimes | **Off**, 1 min before, 5 min before, 5 and 1 min before |
| | Tick in the last 10 seconds | **Off** / On |
| **Motion** | Animations | Off, **Subtle**, Full |
| | Celebration when time is up | **On** / Off |
| **Timer** | Count overtime | **On** / Off |
| | Remember the last timer | **On** / Off |
| | Quick picks | Edit the list: ◀ ▶ change a pick, OK removes it, add up to 12, restore the defaults |
| | Stopwatch tenths of a second | **On** / Off |
| **Screen** | Keep the screen on while running | **On** / Off |
| | Burn-in protection | **On** / Off |
| **General** | Language | English |
| | Reset all settings | asks first; timers and routines are kept |
| | About | version, privacy and licences |

---

## Privacy

TV Timer collects nothing. It has no accounts, no analytics and no network access at all. Settings, routines, recent timers and a running timer are saved only on the TV, in the app's own storage. The only permission it asks for is `tv.inputdevice`, to receive the remote's number, colour and media buttons.

---

## Development

### Requirements

- Node 20 or newer.
- To install on a TV: the Tizen VS Code extension or Tizen Studio, with a Samsung certificate profile.
- `npm run screenshots` also needs Google Chrome (or set `CHROME`) and macOS (`sips` converts the images).

**Minimum TV:** Tizen 5.0 (2019 models, Chromium 63). The build lowers modern JavaScript to that version, and `npm run lint` rejects CSS and browser APIs that Chromium 63 doesn't support. Tested on a 2021 Tizen 6.0 TV.

### Commands

| Command | What it does |
|---|---|
| `npm install` | Install the dev tools (esbuild, Vitest, ESLint, happy-dom, fonts). |
| `npm run build` | Production build into `dist/`: just the app, ready to package. Checks that every file `config.xml` and the page reference exists, and that bundle sizes fit the budget. |
| `npm run build:dev` | Unminified build with source maps (includes the spike and debug pages). |
| `npm run build:spike` | Build `dist/` so the TV launches the platform check page instead of the app. |
| `npm run build:debug` | Build `dist/` so the TV launches the debug screen (sounds, keys, screensaver). |
| `npm run serve` | Dev build, then serve `dist/` at http://localhost:8080 (spike at `/spike.html`, debug at `/debug.html`). |
| `npm test` | Unit and UI tests (Vitest; UI tests run in happy-dom). |
| `npm run coverage` | The tests with a coverage report. |
| `npm run lint` | ESLint plus the Chromium 63 CSS compatibility check. |
| `npm run check` | Lint, test and build: run this before committing. |
| `npm run package` | Build and package a signed `.wgt` with the Tizen CLI. Set `TIZEN_CLI` if it isn't on PATH, and optionally `TIZEN_PROFILE`. |
| `npm run icon` | Regenerate the app icon (`src/assets/icon.png`, 512 × 423) and the store artwork in `store/` (logo, icon background, detail-page background). |
| `npm run screenshots` | Regenerate the screenshots in `store/screenshots/` (1920 × 1080 JPG) in headless Chrome. |

### Running on a TV

1. Run `npm run build`.
2. Open the **`dist/`** folder (not the repo root) as the Tizen project. The build generates `dist/tizen_web_project.yaml` listing every packaged file.
3. Build, sign and run it on the emulator or a TV in developer mode.

### Project layout

```
config.xml          Tizen app manifest (copied into dist/; version synced from package.json)
scripts/            build, CSS compatibility check, packaging, icon and screenshot generators
src/
  index.html        the app page
  app.js            bootstrap: services, settings, router, resume on relaunch
  core/             pure timing logic, no DOM: clock, countdown, stopwatch, routine,
                    until, ticker, format, recents, tag
  services/         storage (versioned, with migrations), settings, session, routines,
                    audio (Web Audio), sounds, i18n
  platform/         the only code that touches Tizen APIs: keys, lifecycle, screensaver, exit
  ui/               router, spatial focus, DOM helpers, icons, pictures,
                    components/ (progress visuals, wheel, clock picker, dialog, toast, confetti, …),
                    screens/ (home, timer setup and run, stopwatch, until, routines, builder, settings, …)
  strings/          on-screen text (English)
  styles/           design tokens (4 themes, 6 accents), components, screens, motion
  assets/           app icon and the recorded alarm sounds (fonts come from @fontsource at build time)
  spike/, debug/    Phase 0 platform check and Phase 2 debug pages (dev builds only)
store/              Seller Office material: listing, privacy policy, release checklist,
                    tester guide, artwork, and screenshots (also used by this README)
test/               Vitest tests
docs/               plan and platform notes
dist/               build output (gitignored), which is what gets packaged
```

### Docs

- **Branches, versions and releases** (where changes go, how a version reaches the store): [docs/RELEASING.md](docs/RELEASING.md)
- Plan, decisions and roadmap: [docs/REWRITE_PLAN.md](docs/REWRITE_PLAN.md)
- Phase 0 platform check on a real TV: [docs/PHASE0_PLATFORM_CHECK.md](docs/PHASE0_PLATFORM_CHECK.md)

---

## Credits

- **Fonts:** Nunito, Inter and JetBrains Mono, all under the SIL Open Font License 1.1.
- **Sounds:** most are generated by the app with Web Audio. Classic alarm and Music box use CC0 recordings by Joseph Sardin ([BigSoundBank](https://bigsoundbank.com)); Fanfare is "STEEL02" from Kenney's CC0 [Music Jingles](https://kenney.nl/assets/music-jingles). Details in [src/assets/sounds/CREDITS.md](src/assets/sounds/CREDITS.md).
