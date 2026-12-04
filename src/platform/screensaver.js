// Screen saver control (REWRITE_PLAN §9): off while a timer or stopwatch
// runs, back on when paused, finished or exiting. Works with only the
// tv.inputdevice privilege (Phase 0 TV run). A no-op off-TV.
//
//   const saver = createScreensaver();
//   saver.keepAwake(true);   // timer started
//   saver.keepAwake(false);  // paused / done / exit
//
// Calls are made only when the wanted state changes, and the last result is
// kept for the debug screen.

import { hasWebapis } from './tizen.js';

export function createScreensaver(api = hasWebapis() ? webapis.appcommon : null) {
  let awake = false;
  let last = api && api.setScreenSaver ? 'not called yet' : 'unavailable';

  function apply(on) {
    if (!api || !api.setScreenSaver) return;
    try {
      const S = api.AppCommonScreenSaverState;
      api.setScreenSaver(
        on ? S.SCREEN_SAVER_OFF : S.SCREEN_SAVER_ON,
        () => {
          last = on ? 'screensaver off' : 'screensaver on';
        },
        (err) => {
          last = `error: ${(err && err.message) || 'unknown'}`;
        },
      );
    } catch (err) {
      last = `error: ${(err && err.message) || String(err)}`;
    }
  }

  return {
    /** true = keep the screen on (screensaver off). */
    keepAwake(on) {
      if (on === awake) return;
      awake = on;
      apply(on);
    },
    get awake() {
      return awake;
    },
    get available() {
      return !!(api && api.setScreenSaver);
    },
    /** Result of the last call, for the debug screen. */
    get status() {
      return last;
    },
  };
}
