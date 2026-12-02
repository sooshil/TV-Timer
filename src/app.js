// App bootstrap: builds the services, applies settings to the page, and
// starts the router on Home. Phase 3: Home, Settings and placeholders;
// timer and stopwatch screens arrive in Phases 4 and 6.

import { createClock } from './core/clock.js';
import { listenKeys, registerKeys } from './platform/keys.js';
import { createScreensaver } from './platform/screensaver.js';
import { exitApp } from './platform/tizen.js';
import { createAudio } from './services/audio.js';
import { createI18n } from './services/i18n.js';
import { loadSession } from './services/session.js';
import { createSettings } from './services/settings.js';
import { createStorage } from './services/storage.js';
import { createToaster } from './ui/components/toast.js';
import { createFocus } from './ui/focus.js';
import { createRouter } from './ui/router.js';
import { homeScreen, soonScreen } from './ui/screens/home.js';
import { settingsScreen } from './ui/screens/settings.js';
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
    if ('display.theme' in changes || 'motion.level' in changes || 'display.font' in changes) applyLook(settings);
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
    recents: session.recents,
    version: __APP_VERSION__,
    toast: createToaster(document.getElementById('layers')),
    router: null,
  };

  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    screens: { home: homeScreen, settings: settingsScreen, soon: soonScreen },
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
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
