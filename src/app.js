// App bootstrap: builds the services, applies settings to the page, and
// starts the router on Home (timer, stopwatch, routines, settings).

import { createClock } from './core/clock.js';
import { listenKeys, registerKeys } from './platform/keys.js';
import { createScreensaver } from './platform/screensaver.js';
import { exitApp } from './platform/tizen.js';
import { createAudio } from './services/audio.js';
import { createI18n } from './services/i18n.js';
import { loadRoutines, saveRoutines } from './services/routines.js';
import { loadSession, saveSession } from './services/session.js';
import { createSettings } from './services/settings.js';
import { createStorage } from './services/storage.js';
import { createToaster } from './ui/components/toast.js';
import { createFocus } from './ui/focus.js';
import { createRouter } from './ui/router.js';
import { homeScreen, soonScreen } from './ui/screens/home.js';
import { aboutScreen, presetsScreen } from './ui/screens/presets.js';
import { routineBuilderScreen } from './ui/screens/routine-builder.js';
import { routinesScreen } from './ui/screens/routines.js';
import { settingsScreen } from './ui/screens/settings.js';
import { stepPictureScreen, stepTimeScreen } from './ui/screens/step-edit.js';
import { stopwatchScreen } from './ui/screens/stopwatch.js';
import { timerRunScreen } from './ui/screens/timer-run.js';
import { timerSetupScreen } from './ui/screens/timer-setup.js';
import { untilSetupScreen } from './ui/screens/until-setup.js';
import { applyLook, fitStage } from './ui/stage.js';

function start() {
  const clock = createClock();
  const storage = createStorage();
  const settings = createSettings(storage);
  const i18n = createI18n(settings.get('general.language'));
  const audio = createAudio();
  const saver = createScreensaver();
  const session = loadSession(storage, clock);

  applyLook(settings);
  audio.setVolume(settings.get('sound.volume'));
  settings.subscribe((changes) => {
    if ('display.theme' in changes || 'motion.level' in changes || 'display.font' in changes || 'display.accent' in changes) applyLook(settings);
    if ('general.language' in changes) i18n.setLang(changes['general.language']);
  });

  const stage = document.getElementById('stage');
  fitStage(stage);

  const ctx = {
    t: i18n.t,
    clock,
    storage,
    settings,
    audio,
    saver,
    // What survives a relaunch: the running timer and recent durations.
    session,
    persist: () => saveSession(storage, clock, session),
    // Saved routines; saveRoutines() replaces the list and stores it.
    routines: loadRoutines(storage),
    saveRoutines(list) {
      ctx.routines = list;
      saveRoutines(storage, list);
    },
    version: __APP_VERSION__,
    toast: createToaster(document.getElementById('layers')),
    router: null,
  };

  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    screens: { home: homeScreen, settings: settingsScreen, soon: soonScreen, timer: timerSetupScreen, run: timerRunScreen, stopwatch: stopwatchScreen, until: untilSetupScreen, routines: routinesScreen, builder: routineBuilderScreen, stepPicture: stepPictureScreen, stepTime: stepTimeScreen, presets: presetsScreen, about: aboutScreen },
    ctx,
    focus: createFocus(),
    onExit() {
      audio.stopAlarm();
      saver.keepAwake(false);
      exitApp();
    },
  });
  ctx.router = router;

  registerKeys();
  listenKeys((action, info) => router.dispatch(action, info));
  router.push('home');
  // The TV restarts the app on Home → reopen: put a running timer or
  // stopwatch straight back on screen (decided 2026-12-01, REWRITE_PLAN §9).
  // With both, the timer goes on top; Back from it shows the stopwatch.
  if (session.stopwatch) router.push('stopwatch', { state: session.stopwatch });
  if (session.routine) router.push('run', { run: session.routine });
  else if (session.countdown) router.push('run', { state: session.countdown, until: session.until, tag: session.tag });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
