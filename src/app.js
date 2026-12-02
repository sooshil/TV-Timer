// App bootstrap. Phase 0 only proves the pipeline (bundle, fonts, tokens,
// Back-to-exit); screens, router and timer engine arrive in Phases 1–4.
import { formatCountdown } from './core/format.js';

const BACK = 10009;

function exitApp() {
  try {
    if (window.tizen && tizen.application) {
      tizen.application.getCurrentApplication().exit();
      return;
    }
  } catch (err) {
    console.warn('tizen exit failed', err);
  }
  window.close();
}

function start() {
  document.getElementById('time').textContent = formatCountdown(60 * 60 * 1000);
  document.querySelector('.shell__note').textContent = `TV Timer v${__APP_VERSION__} — Phase 0 scaffold`;

  document.addEventListener('keydown', (e) => {
    if (e.keyCode === BACK) {
      e.preventDefault();
      exitApp();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
