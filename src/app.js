// App bootstrap. Still the placeholder shell: screens and the router arrive
// in Phases 3–4. It already uses the Phase 2 platform layer for keys and exit.
import { formatCountdown } from './core/format.js';
import { listenKeys, registerKeys } from './platform/keys.js';
import { exitApp } from './platform/tizen.js';

function start() {
  document.getElementById('time').textContent = formatCountdown(60 * 60 * 1000);
  document.querySelector('.shell__note').textContent = `TV Timer v${__APP_VERSION__} — work in progress`;
  registerKeys();
  listenKeys((action) => {
    if (action === 'back') exitApp();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
