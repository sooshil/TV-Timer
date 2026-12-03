// Phase 2 debug screen: exercises every platform module and service on the
// TV. "Done when" for Phase 2: it can play every sound, show the decoded key
// actions, and toggle the screensaver. Build with `npm run build:debug`.

import { listenKeys, registerKeys } from '../platform/keys.js';
import { watchVisibility } from '../platform/lifecycle.js';
import { createScreensaver } from '../platform/screensaver.js';
import { exitApp } from '../platform/tizen.js';
import { createAudio } from '../services/audio.js';
import { createI18n } from '../services/i18n.js';
import { ALARM_IDS } from '../services/sounds.js';

const audio = createAudio();
const saver = createScreensaver();
const { t } = createI18n('en');

let volume = 7;
let selected = 'chime';
let failedKeys = [];
let tickTimer = null;

// ---------- Logs & status ----------

function pushLog(id, line, max = 14) {
  const ol = document.getElementById(id);
  const li = document.createElement('li');
  li.textContent = line;
  ol.insertBefore(li, ol.firstChild);
  while (ol.children.length > max) ol.removeChild(ol.lastChild);
}

function time() {
  const d = new Date();
  const p = (x) => (x < 10 ? '0' + x : x);
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function renderStatus() {
  const rows = [
    ['Version', __APP_VERSION__],
    ['Web Audio', audio.available ? 'available' : 'NOT available'],
    ['Alarm sound / volume', `${t(`sound.${selected}`)} / ${volume}`],
    ['Alarm', audio.alarmPlaying ? 'playing' : 'stopped'],
    ['Screensaver API', saver.available ? 'available' : 'unavailable'],
    ['Keep awake', `${saver.awake ? 'ON' : 'OFF'} (${saver.status})`],
    ['Keys not registered', failedKeys.length ? failedKeys.join(', ') : 'none'],
    ['i18n sample', t('timer.endedAgo', { ago: '3 min' })],
  ];
  const dl = document.getElementById('status');
  dl.textContent = '';
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.appendChild(dt);
    dl.appendChild(dd);
  }
}

// ---------- Rows of buttons ----------

function stopTicks() {
  if (tickTimer !== null) clearTimeout(tickTimer);
  tickTimer = null;
}

function tickTen() {
  stopTicks();
  let left = 10;
  (function next() {
    audio.cue('tick');
    left -= 1;
    tickTimer = left > 0 ? setTimeout(next, 1000) : null;
  })();
}

const ROWS = [
  {
    label: 'Alarm sounds',
    buttons: ALARM_IDS.map((id) => ({
      text: t(`sound.${id}`),
      on: () => id === selected,
      run: () => {
        selected = id;
        audio.play(id);
      },
    })),
  },
  {
    label: 'Alarm loop',
    buttons: [
      { text: 'Start (gentle fade-in)', run: () => audio.startAlarm(selected, { fadeIn: true, autoStopSec: 60, onAutoStop: renderAll }) },
      { text: 'Start (full volume)', run: () => audio.startAlarm(selected, { fadeIn: false, autoStopSec: 60, onAutoStop: renderAll }) },
      { text: 'Stop alarm', run: () => audio.stopAlarm() },
      { text: 'Volume −', run: () => audio.setVolume((volume = Math.max(1, volume - 1))) },
      { text: 'Volume +', run: () => audio.setVolume((volume = Math.min(10, volume + 1))) },
    ],
  },
  {
    label: 'Cues',
    buttons: [
      { text: t('cue.warning'), run: () => audio.cue('warning') },
      { text: t('cue.warning1'), run: () => audio.cue('warning1') },
      { text: t('cue.tick'), run: () => audio.cue('tick') },
      { text: 'Tick × 10 (last 10 s)', run: tickTen },
      { text: t('cue.transition'), run: () => audio.cue('transition') },
    ],
  },
  {
    label: 'Screensaver',
    buttons: [
      { text: 'Keep awake ON', on: () => saver.awake, run: () => saver.keepAwake(true) },
      { text: 'Keep awake OFF', on: () => !saver.awake, run: () => saver.keepAwake(false) },
    ],
  },
];

let grid = []; // grid[row][col] = <button>

function buildRows() {
  const root = document.getElementById('rows');
  grid = ROWS.map((row) => {
    const div = document.createElement('div');
    div.className = 'row';
    const label = document.createElement('span');
    label.className = 'row__label';
    label.textContent = row.label;
    div.appendChild(label);
    const buttons = row.buttons.map((b) => {
      const el = document.createElement('button');
      el.textContent = b.text;
      el.addEventListener('click', () => {
        b.run();
        renderAll();
        // Screensaver callbacks arrive asynchronously; refresh once they're in.
        setTimeout(renderAll, 300);
      });
      div.appendChild(el);
      return el;
    });
    root.appendChild(div);
    return buttons;
  });
  grid[0][0].focus();
}

function renderAll() {
  ROWS.forEach((row, r) => row.buttons.forEach((b, c) => {
    grid[r][c].className = b.on && b.on() ? 'is-on' : '';
  }));
  renderStatus();
}

function position() {
  for (let r = 0; r < grid.length; r++) {
    const c = grid[r].indexOf(document.activeElement);
    if (c !== -1) return { r, c };
  }
  return { r: 0, c: 0 };
}

function move(dr, dc) {
  const { r, c } = position();
  const nr = Math.max(0, Math.min(grid.length - 1, r + dr));
  const nc = dr ? Math.min(c, grid[nr].length - 1) : Math.max(0, Math.min(grid[nr].length - 1, c + dc));
  grid[nr][nc].focus();
}

// ---------- Wiring ----------

function onAction(action, { repeat, event }) {
  pushLog('keys', `${action}${repeat ? ' (repeat)' : ''}  · keyCode ${event.keyCode}`);
  if (action === 'up') move(-1, 0);
  else if (action === 'down') move(1, 0);
  else if (action === 'left') move(0, -1);
  else if (action === 'right') move(0, 1);
  else if (action === 'ok') document.activeElement.click();
  else if (action === 'back') {
    audio.stopAlarm();
    saver.keepAwake(false);
    exitApp();
  }
}

function start() {
  failedKeys = registerKeys();
  buildRows();
  listenKeys(onAction);
  watchVisibility({
    onHide: () => pushLog('life', `${time()}  hidden`),
    onShow: () => pushLog('life', `${time()}  visible`),
  });
  pushLog('life', `${time()}  launched`);
  audio.setVolume(volume);
  renderAll();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
