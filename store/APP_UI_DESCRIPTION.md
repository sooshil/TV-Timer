# TV Timer 1.0: App UI Description (for Samsung's testers)

Samsung's Verification Info asks for an "App Description File" (a PowerPoint) that shows testers how to use the app. That file is [APP_UI_DESCRIPTION.pptx](APP_UI_DESCRIPTION.pptx), 10 slides built from this content and the screenshots in `store/screenshots/`. If the app changes, update this text first, then the slides.

---

## Slide 1: TV Timer

- A countdown timer, stopwatch, clock-time countdown and routine timer for the whole room.
- Used entirely with the remote. No account, no network, no purchases, no ads.
- Version 1.0.0 · Application ID `sukajeecom.tvtimer` · English.
- Picture: `store/screenshots/01-home.jpg`.

## Slide 2: Home

- Five tiles: Timer, Stopwatch, Until, Routines, Settings. Arrows move, OK opens.
- Recent: the last five timers; OK starts one again.
- Coloured buttons: Green opens Timer, Red opens Stopwatch, Blue opens Settings, Yellow runs the most recent timer.
- **Back on Home exits the app.**
- Picture: `01-home.jpg`.

## Slide 3: Setting a timer

- Left: quick picks (1 min … 1½ hours). OK starts one at once.
- Right: an hours / minutes / seconds wheel. ▲ ▼ change the focused column, 0–9 type into it, OK starts.
- Optional picture or typed name under the wheel.
- **Quick test:** pick "1 min" to see the whole run and the alarm in a minute.
- Picture: `02-set-a-timer.jpg`.

## Slide 4: While a timer runs

- OK or Play/Pause pauses and resumes. ▲ ▼ add or take away 1 minute; ◀ ▶ (or CH+ / CH−) 5 minutes.
- Back, Stop or Red asks "Stop the timer?" before stopping.
- Colours go green → amber → coral as time runs low; the final 10 seconds are emphasised.
- The progress style (Ring, Pie, Blocks, Frame, Bar, Digits only) is chosen in Settings → Progress.
- Pictures: `03-ring.jpg`, `04-pie.jpg`.

## Slide 5: Time's up

- The alarm rings with a "Time's up!" screen and confetti.
- **The first button press only silences the alarm** (so children can't leave by accident). Then OK chooses Again or Done; Back is Done.
- The alarm stops by itself after 1 minute by default (Settings → Sound).
- After zero, the time counts up in red (overtime).
- Picture: `08-times-up.jpg`.

## Slide 6: Stopwatch

- OK starts and pauses. Green records a lap (up to 99). ▲ ▼ move through the laps.
- Back or Red asks before resetting.
- Picture: `09-stopwatch.jpg`.

## Slide 7: Until (count down to a clock time)

- Pick one of the next half hours, or set any time with the clock picker (▲ ▼ or 0–9). A time already passed today means tomorrow.
- It runs like a timer and shows "until 5:30 PM"; at the end, "It's 5:30 PM!".
- Pictures: `12-until-setup.jpg`, `13-until-running.jpg`.

## Slide 8: Routines

- Three ready-made routines (Bedtime, Homework blocks, Game rounds); OK starts one.
- "New routine" builds one with arrows and OK: add steps (a picture and a time), repeat, and choose whether steps advance automatically or wait for OK.
- On a routine: Yellow edits, Red deletes. **Remotes without coloured buttons: hold OK** for Edit / Duplicate / Delete.
- While running: Now → Next at the top; Yellow skips to the next step.
- Pictures: `10-routines.jpg`, `11-routine-running.jpg`.

## Slide 9: Settings

- Sections on the left (▲ ▼), rows on the right (▶ or OK to enter, ◀ ▶ to change a value, Back to return to the sections).
- Display (theme, colour, font, clock), Progress, Sound (alarm, volume, warnings), Motion, Timer (quick picks), Screen, General (reset, About).
- Every change saves at once.
- Picture: `14-settings.jpg`.

## Slide 10: Behaviour testers may notice

- **Resume:** a running timer, stopwatch or routine is saved. If the app is closed or restarted (Home → open the app again), it comes straight back on screen with the right time.
- **Screen saver:** kept off while a timer runs; allowed again when paused, finished or closed.
- **Burn-in protection:** the picture shifts a few pixels every minute and dims after 30 minutes without a key press. Any key brings it back.
- **No network:** the app works offline and makes no network requests.
- **Remote keys used:** arrows, OK, Back, 0–9, Play/Pause, Play, Pause, Stop, CH+ / CH−, and the four colour keys (registered through `tv.inputdevice`).
