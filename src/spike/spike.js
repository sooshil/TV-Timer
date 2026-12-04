// Phase 0 platform capability check. Built to dist/spike.html; launch it on a
// TV with `npm run build:spike`. It answers the open questions in
// docs/REWRITE_PLAN.md before Phase 1: engine version, CSS/JS support, Web
// Audio, key registration, screensaver API, lifecycle events, font figures
// and timer accuracy.
import { formatCountdown } from '../core/format.js';

const KEYS_TO_REGISTER = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
  'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop',
  'ChannelUp', 'ChannelDown',
];

const groups = {};
const order = [];
const results = {};

function set(group, key, status, value) {
  if (!groups[group]) {
    groups[group] = {};
    order.push(group);
  }
  groups[group][key] = { status, value: String(value) };
  results[`${group} / ${key}`] = `${status.toUpperCase()}: ${value}`;
  render();
  // Echo button-driven results next to the buttons, so they're visible without scrolling.
  if (ECHO_GROUPS.indexOf(group) !== -1 || key === 'Test chime' || key === 'visibilitychange') {
    const line = document.getElementById('status');
    line.className = `status ${status}`;
    line.textContent = `${group} · ${key}: ${value}`;
  }
}
const ECHO_GROUPS = ['Screensaver', 'Ticker'];

function render() {
  const root = document.getElementById('results');
  root.textContent = '';
  for (const name of order) {
    const box = document.createElement('section');
    box.className = 'group';
    const h = document.createElement('h2');
    h.textContent = name;
    box.appendChild(h);
    for (const key of Object.keys(groups[name])) {
      const { status, value } = groups[name][key];
      const row = document.createElement('div');
      row.className = 'row';
      const k = document.createElement('span');
      k.className = 'row__key';
      k.textContent = key;
      const v = document.createElement('span');
      v.className = `row__val ${status}`;
      v.textContent = value;
      row.appendChild(k);
      row.appendChild(v);
      box.appendChild(row);
    }
    root.appendChild(box);
  }
  document.getElementById('json').textContent = JSON.stringify(results, null, 1);
}

function tryCall(fn) {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    return { ok: false, value: err && err.message ? err.message : String(err) };
  }
}

// Why `webapis` is or isn't there: the <script> tag in spike.html records load errors.
function webapisStatus() {
  if (window.webapis) return 'loaded';
  if (window.__webapisLoadError) return 'webapis.js failed to load';
  return 'script loaded, but no webapis object';
}

// ---------- Engine ----------
function checkEngine() {
  const ua = navigator.userAgent;
  // Samsung TVs have no "Chrome/" token: "...(KHTML, like Gecko) 76.0.3809.146/6.0 TV Safari/537.36".
  const chrome = /Chrome\/(\d+)/.exec(ua) || /like Gecko\)\s+(\d+)\.\d+\.\d+/.exec(ua);
  const major = chrome ? Number(chrome[1]) : 0;
  set('Engine', 'Chromium', major >= 63 ? 'ok' : 'fail', major ? `M${major}` : 'unknown');
  set('Engine', 'Window', 'info', `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`);
  const tizenVer = tryCall(() => tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version'));
  set('Engine', 'Tizen version', tizenVer.ok ? 'ok' : 'info', tizenVer.ok ? tizenVer.value : 'not a Tizen device');
  set('Engine', 'webapis.js', window.webapis ? 'ok' : 'fail', webapisStatus());
  const model = tryCall(() => webapis.productinfo.getRealModel());
  set('Engine', 'TV model', model.ok ? 'ok' : 'warn', model.value);
  set('Engine', 'User agent', 'info', ua.length > 90 ? ua.slice(0, 90) + '…' : ua);
}

// ---------- CSS ----------
function measureFlexGap() {
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
  box.appendChild(document.createElement('div'));
  box.appendChild(document.createElement('div'));
  document.body.appendChild(box);
  const works = box.scrollHeight === 1;
  box.remove();
  return works;
}

function checkCss() {
  const supports = (p, v) => window.CSS && CSS.supports(p, v);
  const need = (label, ok) => set('CSS (needed)', label, ok ? 'ok' : 'fail', ok ? 'yes' : 'NO');
  const avoid = (label, ok) => set('CSS (we avoid)', label, 'info', ok ? 'supported' : 'not supported');
  need('Grid', supports('display', 'grid'));
  need('Custom properties', supports('--x', '0'));
  need('tabular-nums', supports('font-variant-numeric', 'tabular-nums'));
  need('transform / opacity', supports('transform', 'scale(1)'));
  avoid('Flex gap', measureFlexGap());
  avoid('clamp()', supports('width', 'clamp(1px, 2px, 3px)'));
  avoid('inset', supports('inset', '0'));
  avoid('backdrop-filter', supports('backdrop-filter', 'blur(1px)') || supports('-webkit-backdrop-filter', 'blur(1px)'));
  avoid('conic-gradient', supports('background-image', 'conic-gradient(red, blue)'));
}

// ---------- JS ----------
function checkJs() {
  const syntax = (label, src) => {
    const r = tryCall(() => new Function(src));
    set('JavaScript', label, 'info', r.ok ? 'native' : 'lowered by build');
  };
  syntax('async/await', 'return (async () => { await 0; })');
  syntax('Object spread', 'return { ...{ a: 1 } }');
  syntax('Optional chaining', 'return ({})?.a');
  syntax('Nullish ??', 'return null ?? 1');
  const api = (label, present) => set('JavaScript', label, 'info', present ? 'present' : 'missing (lint forbids)');
  api('Array#flat', 'flat' in Array.prototype);
  api('Object.fromEntries', 'fromEntries' in Object);
  api('String#replaceAll', 'replaceAll' in String.prototype);
  set('JavaScript', 'performance.now', typeof performance.now === 'function' ? 'ok' : 'fail',
    typeof performance.now === 'function' ? 'yes' : 'NO');
}

// ---------- Storage ----------
function checkStorage() {
  const r = tryCall(() => {
    localStorage.setItem('__spike', '1');
    const v = localStorage.getItem('__spike');
    localStorage.removeItem('__spike');
    return v === '1';
  });
  set('Storage', 'localStorage', r.ok && r.value ? 'ok' : 'fail', r.ok ? (r.value ? 'read/write OK' : 'mismatch') : r.value);
}

// ---------- Fonts ----------
function digitSpread(withTnum) {
  const span = document.createElement('span');
  span.style.cssText = 'position:absolute;visibility:hidden;font:900 200px Nunito;white-space:nowrap';
  if (withTnum) span.className = 'digits';
  document.body.appendChild(span);
  const widths = [];
  for (let d = 0; d <= 9; d++) {
    span.textContent = String(d);
    widths.push(span.getBoundingClientRect().width);
  }
  span.remove();
  return Math.max.apply(null, widths) - Math.min.apply(null, widths);
}

function checkFonts() {
  const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(() => document.fonts.load('900 200px Nunito')).then(() => {
    const loaded = document.fonts.check('900 200px Nunito');
    set('Fonts', 'Nunito 900 loaded', loaded ? 'ok' : 'fail', loaded ? 'yes' : 'NO');
    const tnum = digitSpread(true);
    const plain = digitSpread(false);
    set('Fonts', 'Digit width spread (tnum)', tnum < 0.5 ? 'ok' : 'fail', `${tnum.toFixed(2)} px`);
    set('Fonts', 'Digit width spread (plain)', 'info', `${plain.toFixed(2)} px`);
  }).catch((err) => set('Fonts', 'Nunito', 'fail', err.message));
}

// ---------- Web Audio ----------
let audioCtx = null;
function checkAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  set('Audio', 'Web Audio', Ctx ? 'ok' : 'fail', Ctx ? 'available' : 'NO');
  if (Ctx) audioCtx = new Ctx();
  if (audioCtx) {
    set('Audio', 'State', 'info', audioCtx.state);
    set('Audio', 'Sample rate', 'info', audioCtx.sampleRate);
    set('Audio', 'Base latency', 'info', audioCtx.baseLatency !== undefined ? `${(audioCtx.baseLatency * 1000).toFixed(1)} ms` : 'n/a');
  }
}

function playChime() {
  if (!audioCtx) return;
  const t0 = performance.now();
  const resume = audioCtx.state === 'suspended' ? audioCtx.resume() : Promise.resolve();
  resume.then(() => {
    const now = audioCtx.currentTime;
    [880, 1318.5].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.4, now + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.6);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.65);
    });
    set('Audio', 'Test chime', 'ok', `played (${(performance.now() - t0).toFixed(0)} ms to start) — did you hear it?`);
    set('Audio', 'State', 'info', audioCtx.state);
  }).catch((err) => set('Audio', 'Test chime', 'fail', err.message));
}

// ---------- Keys ----------
function checkKeys() {
  if (!(window.tizen && tizen.tvinputdevice)) {
    set('Remote keys', 'tvinputdevice', 'info', 'not a Tizen device');
    return;
  }
  const supported = tryCall(() => tizen.tvinputdevice.getSupportedKeys().map((k) => k.name));
  set('Remote keys', 'Supported keys', supported.ok ? 'ok' : 'fail',
    supported.ok ? `${supported.value.length} keys` : supported.value);
  const failed = [];
  for (const name of KEYS_TO_REGISTER) {
    const r = tryCall(() => tizen.tvinputdevice.registerKey(name));
    if (!r.ok) failed.push(`${name} (${r.value})`);
  }
  set('Remote keys', 'Registered', failed.length ? 'warn' : 'ok',
    failed.length ? `${KEYS_TO_REGISTER.length - failed.length}/${KEYS_TO_REGISTER.length}; failed: ${failed.join(', ')}` : `all ${KEYS_TO_REGISTER.length}`);
}

const keyLog = [];
function logKey(e) {
  keyLog.unshift(`key="${e.key}"  keyCode=${e.keyCode}  code="${e.code || ''}"`);
  keyLog.length = Math.min(keyLog.length, 10);
  const ol = document.getElementById('keylog');
  ol.textContent = '';
  for (const line of keyLog) {
    const li = document.createElement('li');
    li.textContent = line;
    ol.appendChild(li);
  }
}

// ---------- Screensaver ----------
function setScreenSaver(on) {
  const r = tryCall(() => {
    const S = webapis.appcommon.AppCommonScreenSaverState;
    webapis.appcommon.setScreenSaver(on ? S.SCREEN_SAVER_ON : S.SCREEN_SAVER_OFF,
      () => set('Screensaver', 'Last call', 'ok', `turned ${on ? 'ON' : 'OFF'}`),
      (err) => set('Screensaver', 'Last call', 'fail', err && err.message ? err.message : 'error'));
    return true;
  });
  if (!r.ok) set('Screensaver', 'Last call', 'fail', r.value);
}

function checkScreensaver() {
  let detail;
  if (!window.webapis) detail = webapisStatus();
  else if (!webapis.appcommon) detail = 'webapis.appcommon missing';
  else if (!webapis.appcommon.setScreenSaver) detail = 'setScreenSaver missing';
  else detail = 'available';
  set('Screensaver', 'appcommon API', detail === 'available' ? 'ok' : 'warn', detail);
}

// ---------- Lifecycle ----------
function checkLifecycle() {
  set('Lifecycle', 'visibilitychange', 'info', 'waiting — switch apps and come back');
  document.addEventListener('visibilitychange', () => {
    set('Lifecycle', 'visibilitychange', 'ok', `${document.visibilityState} at ${new Date().toLocaleTimeString()}`);
  });
}

// ---------- Ticker accuracy ----------
function runTickerTest(seconds) {
  set('Ticker', 'Result', 'info', `running ${seconds}s…`);
  const start = performance.now();
  const late = [];
  let n = 0;
  function schedule() {
    n += 1;
    const target = start + n * 1000;
    const delay = Math.max(0, target - performance.now());
    setTimeout(() => {
      requestAnimationFrame(() => {
        late.push(performance.now() - target);
        set('Ticker', 'Countdown', 'info', formatCountdown((seconds - n) * 1000));
        if (n < seconds) schedule();
        else {
          const max = Math.max.apply(null, late);
          const avg = late.reduce((a, b) => a + b, 0) / late.length;
          set('Ticker', 'Result', max < 50 ? 'ok' : 'warn', `avg ${avg.toFixed(1)} ms late, max ${max.toFixed(1)} ms`);
        }
      });
    }, delay);
  }
  schedule();
}

// ---------- Buttons & navigation ----------
const ACTIONS = [
  ['Play test chime', playChime],
  ['Screensaver OFF', () => setScreenSaver(false)],
  ['Screensaver ON', () => setScreenSaver(true)],
  ['Ticker test (20 s)', () => runTickerTest(20)],
  ['Log results to console', () => {
    console.log(JSON.stringify(results, null, 2));
    document.getElementById('status').textContent = 'Results logged to the console (visible in Web Inspector only).';
  }],
];

function buildActions() {
  const bar = document.getElementById('actions');
  for (const [label, fn] of ACTIONS) {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    bar.appendChild(b);
  }
  bar.firstChild.focus();
}

function onKey(e) {
  logKey(e);
  const buttons = Array.prototype.slice.call(document.querySelectorAll('#actions button'));
  const i = buttons.indexOf(document.activeElement);
  // ◀ ▶ choose a button, ▲ ▼ scroll the results (they don't all fit on one screen).
  if (e.keyCode === 37) {
    buttons[Math.max(0, i - 1)].focus();
    e.preventDefault();
  } else if (e.keyCode === 39) {
    buttons[Math.min(buttons.length - 1, i + 1)].focus();
    e.preventDefault();
  } else if (e.keyCode === 38 || e.keyCode === 40) {
    const dy = e.keyCode === 40 ? 400 : -400;
    const before = window.pageYOffset;
    window.scrollBy(0, dy);
    if (window.pageYOffset === before) document.body.scrollTop += dy; // fallback if body is the scroller
    e.preventDefault();
  } else if (e.keyCode === 10009) {
    e.preventDefault();
    const r = tryCall(() => tizen.application.getCurrentApplication().exit());
    if (!r.ok) window.close();
  }
}

function start() {
  buildActions();
  document.addEventListener('keydown', onKey);
  checkEngine();
  checkCss();
  checkJs();
  checkStorage();
  checkAudio();
  checkKeys();
  checkScreensaver();
  checkLifecycle();
  checkFonts();
  set('Ticker', 'Result', 'info', 'not run yet');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
