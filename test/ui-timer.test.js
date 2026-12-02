// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as cd from '../src/core/countdown.js';
import { createI18n } from '../src/services/i18n.js';
import { createSettings } from '../src/services/settings.js';
import { createStorage } from '../src/services/storage.js';
import { createBar, createRing, RING_C } from '../src/ui/components/progress.js';
import { createWheel, splitMs, typeDigit } from '../src/ui/components/wheel.js';
import { createFocus } from '../src/ui/focus.js';
import { createRouter } from '../src/ui/router.js';
import { homeScreen, soonScreen } from '../src/ui/screens/home.js';
import { settingsScreen } from '../src/ui/screens/settings.js';
import { barDigitSize, ringDigitSize, timerRunScreen, warningPoints } from '../src/ui/screens/timer-run.js';
import { presetLabel, timerSetupScreen } from '../src/ui/screens/timer-setup.js';

const MIN = 60_000;
const t = createI18n('en').t;

function fakeAudio() {
  const a = {
    alarmPlaying: false,
    alarms: [],
    cues: [],
    startAlarm: vi.fn((id, opts) => {
      a.alarmPlaying = true;
      a.alarms.push({ id, opts });
    }),
    stopAlarm: vi.fn(() => {
      a.alarmPlaying = false;
    }),
    cue: vi.fn((id) => a.cues.push(id)),
    play: vi.fn(),
    setVolume: vi.fn(),
  };
  return a;
}

// The whole app on happy-dom with fake timers driving both the clock and the ticker.
function makeApp({ settings: preset = {}, session = {} } = {}) {
  document.body.innerHTML = '<div id="stage"><div id="screens"></div><div id="layers"></div></div>';
  const storage = createStorage(undefined);
  const settings = createSettings(storage);
  for (const k of Object.keys(preset)) settings.set(k, preset[k]);
  const clock = { now: () => Date.now(), epoch: () => Date.now() };
  const ctx = {
    t,
    clock,
    settings,
    audio: fakeAudio(),
    saver: { keepAwake: vi.fn() },
    session: Object.assign({ countdown: null, stopwatch: null, recents: [] }, session),
    persist: vi.fn(),
    version: 'test',
    toast: { show: vi.fn() },
    tickerSlack: 0, // exact boundaries keep these tests simple; ticker.test.js covers the slack
    tickerEnv: {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id),
      requestAnimationFrame: (fn) => fn(),
    },
  };
  const onExit = vi.fn();
  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    screens: { home: homeScreen, settings: settingsScreen, soon: soonScreen, timer: timerSetupScreen, run: timerRunScreen },
    ctx,
    focus: createFocus(),
    onExit,
  });
  ctx.router = router;
  return { ctx, router, settings, clock };
}

const $ = (sel) => document.querySelector(sel);
const text = (sel) => $(sel).textContent;
const active = () => document.activeElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 1, 16, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('wheel', () => {
  it('splits ms and types digits', () => {
    expect(splitMs(3_723_999)).toEqual({ h: 1, m: 2, s: 3 });
    expect(splitMs(-5)).toEqual({ h: 0, m: 0, s: 0 });
    expect(typeDigit(0, 4, 59, true)).toBe(4);
    expect(typeDigit(4, 5, 59, false)).toBe(45);
    expect(typeDigit(45, 7, 59, false)).toBe(57);
    expect(typeDigit(7, 9, 59, false)).toBe(59); // 79 clamps
  });

  it('▲▼ wrap, digits type, and typing restarts after a pause', () => {
    let now = 0;
    const changes = [];
    const w = createWheel({ t, value: 0, onChange: (ms) => changes.push(ms), now: () => now });
    const [hCol, mCol, sCol] = w.columns;
    expect(w.handle('down', mCol)).toBe(true);
    expect(w.value).toBe(59 * MIN);
    w.handle('up', mCol);
    expect(w.value).toBe(0);
    w.handle('digit:4', mCol);
    w.handle('digit:5', mCol);
    expect(w.value).toBe(45 * MIN);
    now = 5000;
    w.handle('digit:2', mCol); // fresh after 2 s
    expect(w.value).toBe(2 * MIN);
    w.handle('digit:3', sCol); // new column: fresh
    expect(w.value).toBe(2 * MIN + 3000);
    w.handle('up', hCol);
    expect(mCol.querySelector('.wheel__value').textContent).toBe('02');
    expect(hCol.querySelector('.wheel__value').textContent).toBe('1');
    expect(w.handle('left', mCol)).toBe(false);
    expect(w.handle('up', document.body)).toBe(false);
    w.set(90 * MIN);
    expect(w.value).toBe(90 * MIN);
    w.handle('digit:0', mCol);
    w.handle('digit:0', mCol);
    expect(changes.length).toBeGreaterThan(4);
  });
});

describe('progress visuals', () => {
  it('ring only touches the DOM on visible changes and hides at zero', () => {
    const ring = createRing();
    const fill = ring.el.querySelector('.ring__fill');
    ring.update(1, 'calm');
    expect(fill.getAttribute('stroke-dashoffset')).toBe('0.00');
    const spy = vi.spyOn(fill, 'setAttribute');
    ring.update(1 - 0.5 / RING_C, 'calm'); // half a pixel: skipped
    expect(spy).not.toHaveBeenCalled();
    ring.update(0.5, 'close');
    expect(fill.getAttribute('class')).toBe('ring__fill phase-close');
    ring.update(0, 'done');
    expect(fill.style.opacity).toBe('0');
  });

  it('bar scales and reports progress', () => {
    const bar = createBar();
    bar.update(0.5, 'calm');
    expect(bar.el.firstChild.style.transform).toBe('scaleX(0.5)');
    expect(bar.el.getAttribute('aria-valuenow')).toBe('50');
    bar.update(0.5, 'almost');
    expect(bar.el.firstChild.className).toBe('bar__fill phase-almost');
  });

  it('digit sizes and warning points', () => {
    expect(ringDigitSize('9')).toBe(320);
    expect(ringDigitSize('45:00')).toBe(232);
    expect(ringDigitSize('1:00:00')).toBe(168);
    expect(barDigitSize('9', true)).toBe(600);
    expect(barDigitSize('59', false)).toBe(520);
    expect(barDigitSize('2:00', false)).toBe(440);
    expect(barDigitSize('1:00:00', false)).toBe(300);
    expect(warningPoints('5+1')).toEqual([5 * MIN, MIN]);
    expect(warningPoints('off')).toEqual([]);
    expect(warningPoints('weird')).toEqual([]);
  });
});

describe('timer setup', () => {
  it('labels presets', () => {
    expect(presetLabel(5, t)).toEqual({ n: '5', unit: 'min' });
    expect(presetLabel(60, t)).toEqual({ n: '1', unit: 'hour' });
    expect(presetLabel(120, t)).toEqual({ n: '2', unit: 'hours' });
    expect(presetLabel(90, t)).toEqual({ n: '1½', unit: 'hours' });
    expect(presetLabel(75, t)).toEqual({ n: '75', unit: 'min' });
  });

  it('a quick pick starts a timer and adds it to recents', () => {
    const { router, ctx } = makeApp();
    router.push('home');
    router.dispatch('ok'); // Timer tile
    expect(router.current).toBe('timer');
    expect(document.querySelectorAll('.pick').length).toBe(10);
    document.querySelectorAll('.pick')[2].click(); // 5 min
    expect(router.current).toBe('run');
    expect(ctx.session.recents).toEqual([5 * MIN]);
    expect(ctx.session.countdown.status).toBe('running');
    expect(text('.run__digits')).toBe('5:00');
  });

  it('the wheel sets a custom time; OK starts it; zero is refused', () => {
    const { router, ctx } = makeApp();
    router.push('timer');
    expect(active().getAttribute('data-col')).toBe('m');
    expect(text('.start')).toBe('Start 10:00');
    router.dispatch('digit:0');
    router.dispatch('digit:0');
    expect(text('.start')).toBe('Pick a time');
    router.dispatch('ok');
    expect(ctx.toast.show).toHaveBeenCalledWith('Pick a time first');
    $('[data-col="s"]').focus(); // happy-dom has no layout for spatial focus
    router.dispatch('digit:3');
    router.dispatch('digit:0');
    router.dispatch('ok');
    expect(router.current).toBe('run');
    expect(text('.run__digits')).toBe('30');
  });

  it('remembers the last timer when that setting is on', () => {
    const on = makeApp({ session: { recents: [25 * MIN] } });
    on.router.push('timer');
    expect(text('.start')).toBe('Start 25:00');
    const off = makeApp({ settings: { 'timer.rememberLast': false }, session: { recents: [25 * MIN] } });
    off.router.push('timer');
    expect(text('.start')).toBe('Start 10:00');
  });

  it('home recents and the yellow key start timers directly', () => {
    const { router, ctx } = makeApp({ session: { recents: [3 * MIN] } });
    router.push('home');
    $('.chip').click();
    expect(router.current).toBe('run');
    router.dispatch('back'); // stop dialog
    $('.dialog__btn--danger').click();
    return Promise.resolve().then(() => {
      expect(router.current).toBe('home');
      router.dispatch('yellow');
      expect(router.current).toBe('run');
      expect(ctx.session.recents).toEqual([3 * MIN]);
    });
  });
});

describe('running timer', () => {
  function startTimer(ms, opts) {
    const app = makeApp(opts);
    app.router.push('home');
    app.router.push('run', { durationMs: ms });
    return app;
  }

  it('counts down once per second, then rings and shows Time\'s up', () => {
    const { ctx } = startTimer(3000);
    expect(text('.run__digits')).toBe('3');
    expect(text('.run__of')).toBe('of 3');
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(1000);
    expect(text('.run__digits')).toBe('2');
    expect($('.run').classList.contains('is-final')).toBe(true);
    vi.advanceTimersByTime(2000);
    expect($('.run').classList.contains('is-done')).toBe(true);
    expect(ctx.audio.alarms[0]).toEqual({ id: 'chime', opts: expect.objectContaining({ fadeIn: true, autoStopSec: 60 }) });
    expect(active()).toBe($('.done__again'));
    expect(text('.pill--alarm')).toContain('Alarm ringing');
    expect(ctx.session.countdown.status).toBe('finished');
    vi.advanceTimersByTime(42_000);
    expect(text('.done__over')).toBe('+0:42 since it ended');
  });

  it('the first key only silences; then Done leaves and clears the session', () => {
    const { router, ctx } = startTimer(1000);
    vi.advanceTimersByTime(1000);
    router.dispatch('back');
    expect(ctx.audio.alarmPlaying).toBe(false);
    expect(router.current).toBe('run'); // still here
    expect(text('.pill--alarm')).toBe('Alarm off');
    router.dispatch('right');
    expect(active()).toBe($('.done__done'));
    router.dispatch('left');
    expect(active()).toBe($('.done__again'));
    router.dispatch('right');
    router.dispatch('ok');
    expect(router.current).toBe('home');
    expect(ctx.session.countdown).toBeNull();
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(false);
  });

  it('Again restarts the same timer; Back after silencing is Done', () => {
    const { router, ctx } = startTimer(2000);
    vi.advanceTimersByTime(2500);
    router.dispatch('ok'); // silence
    router.dispatch('ok'); // Again
    expect($('.run').classList.contains('is-done')).toBe(false);
    expect(text('.run__digits')).toBe('2');
    expect(ctx.session.recents).toEqual([2000]);
    vi.advanceTimersByTime(2000);
    router.dispatch('digit:1'); // silence
    router.dispatch('back');
    expect(router.current).toBe('home');
  });

  it('auto-stop updates the pill and lets the screen sleep', () => {
    const { ctx } = startTimer(1000);
    vi.advanceTimersByTime(1000);
    ctx.audio.alarmPlaying = false;
    ctx.audio.alarms[0].opts.onAutoStop();
    expect(text('.pill--alarm')).toBe('Alarm off');
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(false);
  });

  it('pause, resume and ±time', () => {
    const { router, ctx } = startTimer(10 * MIN);
    router.dispatch('ok');
    expect($('.run').classList.contains('is-paused')).toBe(true);
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(5 * MIN);
    expect(text('.run__digits')).toBe('10:00');
    router.dispatch('up');
    expect(text('.run__digits')).toBe('11:00');
    expect(text('.run__of')).toBe('of 11:00');
    router.dispatch('right');
    expect(text('.run__digits')).toBe('16:00');
    router.dispatch('chdown');
    router.dispatch('down');
    expect(text('.run__digits')).toBe('10:00');
    router.dispatch('green');
    router.dispatch('chup');
    router.dispatch('left');
    expect(text('.run__digits')).toBe('11:00');
    router.dispatch('play');
    expect($('.run').classList.contains('is-paused')).toBe(false);
    router.dispatch('pause');
    expect($('.run').classList.contains('is-paused')).toBe(true);
    router.dispatch('playpause');
    router.dispatch('digit:5'); // ignored, still consumed
    expect(ctx.session.countdown.status).toBe('running');
  });

  it('Stop asks first; Keep going carries on', async () => {
    const { router } = startTimer(10 * MIN);
    router.dispatch('stop');
    expect(router.layerOpen).toBe(true);
    expect(text('.dialog__body')).toBe('10:00 is left.');
    $('.dialog__btn--primary').click();
    await Promise.resolve();
    expect(router.current).toBe('run');
    router.dispatch('red');
    router.dispatch('back'); // Back closes the dialog = keep going
    await Promise.resolve();
    expect(router.current).toBe('run');
  });

  it('finishing behind the stop dialog does not steal its focus', async () => {
    const { router } = startTimer(1000);
    router.dispatch('back');
    const keep = $('.dialog__btn--primary');
    vi.advanceTimersByTime(1000);
    expect(active()).toBe(keep);
    keep.click();
    await Promise.resolve();
    expect($('.run').classList.contains('is-done')).toBe(true);
  });

  it('warning chimes and the last-ten tick follow the settings', () => {
    const { ctx } = startTimer(6 * MIN, { settings: { 'sound.warnings': '5+1', 'sound.lastTenTick': true } });
    vi.advanceTimersByTime(MIN);
    expect(ctx.audio.cues).toEqual(['warning']);
    vi.advanceTimersByTime(4 * MIN);
    expect(ctx.audio.cues).toEqual(['warning', 'warning']);
    vi.advanceTimersByTime(49_000);
    expect(ctx.audio.cues.filter((c) => c === 'tick').length).toBe(0); // 11 s left
    vi.advanceTimersByTime(11_000);
    expect(ctx.audio.cues.filter((c) => c === 'tick').length).toBe(10); // 10 … 1
  });

  it('digits change colour together with the ring', () => {
    startTimer(60_000);
    const run = $('.run');
    const ring = $('.ring__fill');
    vi.advanceTimersByTime(44_000);
    expect(run.classList.contains('tone-calm')).toBe(true);
    vi.advanceTimersByTime(1000); // 15 s left
    expect(run.classList.contains('tone-close')).toBe(true);
    expect(ring.getAttribute('class')).toBe('ring__fill phase-close');
    vi.advanceTimersByTime(5000); // 10 s left
    expect(run.classList.contains('tone-almost')).toBe(true);
    expect(run.classList.contains('tone-close')).toBe(false);
    expect(ring.getAttribute('class')).toBe('ring__fill phase-almost');
  });

  it('no colour phases, no overtime and no confetti when switched off', () => {
    startTimer(1000, { settings: { 'progress.colorPhases': false, 'timer.overtime': false, 'motion.celebrate': false } });
    expect($('.ring__fill').getAttribute('class')).toBe('ring__fill phase-calm');
    vi.advanceTimersByTime(5000);
    expect(text('.done__over')).toBe('');
    expect($('.confetti')).toBeNull();
  });

  it('bar and digits-only styles, the clock, and smooth progress', () => {
    startTimer(2 * MIN, { settings: { 'progress.style': 'bar', 'display.clock': '24h', 'progress.smooth': true } });
    expect($('.run').className).toContain('run--bar');
    expect($('.run').classList.contains('is-smooth')).toBe(true);
    expect(text('.bar__total')).toBe('2:00');
    expect(text('.run__clock')).toBe('16:00');
    expect($('.run__digits').style.fontSize).toBe('440px');
    startTimer(MIN, { settings: { 'progress.style': 'none' } });
    expect($('.run').className).toContain('run--none');
    expect($('.bar')).toBeNull();
    startTimer(MIN, { settings: { 'progress.style': 'pie' } }); // until Phase 6
    expect($('.run').className).toContain('run--ring');
  });

  it('hints fade after 5 s and come back on a key', () => {
    const { router } = startTimer(10 * MIN);
    const hints = $('.run__hints');
    vi.advanceTimersByTime(5000);
    expect(hints.classList.contains('is-faded')).toBe(true);
    router.dispatch('ok');
    expect(hints.classList.contains('is-faded')).toBe(false);
  });

  it('burn-in protection drifts the picture and dims after 30 min', () => {
    const { router } = startTimer(60 * MIN);
    vi.advanceTimersByTime(MIN);
    expect($('.run__stage').style.transform).toBe('translate(8px, 4px)');
    vi.advanceTimersByTime(29 * MIN);
    expect($('.run').classList.contains('is-dim')).toBe(true);
    router.dispatch('up');
    expect($('.run').classList.contains('is-dim')).toBe(false);
    const off = startTimer(60 * MIN, { settings: { 'screen.burnIn': false } });
    vi.advanceTimersByTime(31 * MIN);
    expect($('.run__stage').style.transform).toBe('');
    void off;
  });

  it('keep-awake follows the setting', () => {
    const { ctx } = startTimer(MIN, { settings: { 'screen.keepAwake': false } });
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(false);
  });

  it('covered and uncovered: the ticker stops and restarts', () => {
    const { router } = startTimer(10 * MIN);
    router.push('soon', { title: 'x' });
    vi.advanceTimersByTime(3000);
    router.back();
    expect(text('.run__digits')).toBe('9:57');
  });
});

describe('relaunch and visibility', () => {
  it('a restored running timer resumes where it was', () => {
    const app = makeApp();
    const state = cd.start(cd.create(10 * MIN), app.clock);
    vi.advanceTimersByTime(MIN);
    app.router.push('home');
    app.router.push('run', { state });
    expect(text('.run__digits')).toBe('9:00');
    expect(app.ctx.session.recents).toEqual([]); // resuming isn't a new use
  });

  it('a timer that just ended rings; one that ended long ago does not', () => {
    const recent = makeApp();
    let state = cd.start(cd.create(MIN), recent.clock);
    vi.advanceTimersByTime(MIN + 10_000);
    state = cd.update(state, recent.clock);
    recent.router.push('run', { state });
    expect(recent.ctx.audio.alarmPlaying).toBe(true);
    expect(active()).toBe($('.done__again'));

    const old = makeApp();
    let s2 = cd.start(cd.create(MIN), old.clock);
    vi.advanceTimersByTime(10 * MIN);
    s2 = cd.update(s2, old.clock);
    old.router.push('run', { state: s2 });
    expect(old.ctx.audio.alarmPlaying).toBe(false);
    expect(text('.pill--alarm')).toBe('Alarm off');
    old.router.dispatch('right'); // no silencing needed
    expect(active()).toBe($('.done__done'));
  });

  it('hide saves an anchored state; show resyncs and can finish', () => {
    const { ctx } = (() => {
      const app = makeApp();
      app.router.push('home');
      app.router.push('run', { durationMs: 2 * MIN });
      return app;
    })();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(ctx.persist).toHaveBeenCalled();
    vi.advanceTimersByTime(3 * MIN); // ticker stopped while hidden
    expect(text('.run__digits')).toBe('2:00');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect($('.run').classList.contains('is-done')).toBe(true);
    expect(ctx.audio.alarmPlaying).toBe(false); // ended a minute ago: past the ring window
    delete document.visibilityState;
  });

  it('showing again while still running just carries on', () => {
    const app = makeApp();
    app.router.push('run', { durationMs: 5 * MIN });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    vi.advanceTimersByTime(1000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(text('.run__digits')).toBe('4:59');
    delete document.visibilityState;
  });
});
