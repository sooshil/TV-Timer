// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as cd from '../src/core/countdown.js';
import { createI18n } from '../src/services/i18n.js';
import { createSettings } from '../src/services/settings.js';
import { createStorage } from '../src/services/storage.js';
import { createConfetti } from '../src/ui/components/confetti.js';
import { blockCount, blocksLit, createBar, createBlocks, createFrame, createPie, createRing, frameLength, PIE_DASH, RING_C } from '../src/ui/components/progress.js';
import { createWheel, splitMs, typeDigit } from '../src/ui/components/wheel.js';
import { createFocus } from '../src/ui/focus.js';
import { createRouter } from '../src/ui/router.js';
import { homeScreen, soonScreen } from '../src/ui/screens/home.js';
import { settingsScreen } from '../src/ui/screens/settings.js';
import { lapText, stopwatchDigitSize, stopwatchScreen } from '../src/ui/screens/stopwatch.js';
import { barDigitSize, pieDigitSize, ringDigitSize, timerRunScreen, warningPoints } from '../src/ui/screens/timer-run.js';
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
    screens: { home: homeScreen, settings: settingsScreen, soon: soonScreen, timer: timerSetupScreen, run: timerRunScreen, stopwatch: stopwatchScreen },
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
  localStorage.clear(); // settings live in happy-dom's localStorage; don't leak between tests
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

  it('a picture or a typed name goes with the timer', async () => {
    const flush = async () => { for (let i = 0; i < 3; i++) await Promise.resolve(); };
    const all = (q) => Array.from(document.querySelectorAll(q));
    const { router } = makeApp();
    router.push('timer');
    const btns = all('.tagbtn');
    expect(btns.length).toBe(8); // none, six pictures, type
    expect(btns[0].classList.contains('is-on')).toBe(true);
    $('[data-col="s"]').focus();
    router.dispatch('right'); // past the seconds: down to the pictures
    expect(active()).toBe(btns[0]);
    router.dispatch('up');
    expect(active().getAttribute('data-col')).toBe('m');
    btns[1].click(); // Park
    expect(btns[1].classList.contains('is-on')).toBe(true);
    expect(text('.tagrow__name')).toBe('· Park');
    btns[7].click(); // type a name: keeps the picture
    $('.text-field').value = '  Swings ';
    all('.dialog__btn')[0].click();
    await flush();
    expect(text('.tagrow__name')).toBe('· Swings');
    expect(btns[7].classList.contains('is-on')).toBe(true);
    btns[7].click();
    router.dispatch('back'); // leaves the field…
    router.dispatch('back'); // …then cancels: unchanged
    await flush();
    expect(text('.tagrow__name')).toBe('· Swings');
    $('.pick').click();
    expect(text('.run__tag .nn__name')).toBe('Swings');
    expect($('.run__tag .pic')).not.toBeNull();
    router.back();
    router.push('timer');
    all('.tagbtn')[7].click(); // nothing chosen: a star
    $('.text-field').value = 'Piano';
    all('.dialog__btn')[0].click();
    await flush();
    all('.tagbtn')[7].click();
    all('.dialog__btn')[1].click(); // "No name": back to no picture
    await flush();
    expect(text('.tagrow__name')).toBe('');
    expect(all('.tagbtn')[0].classList.contains('is-on')).toBe(true);
    $('.start').click();
    expect($('.run__tag')).toBeNull();
  });

  it('a timer with a picture is remembered with it, and runs again with it from Home', () => {
    const { router, ctx } = makeApp();
    router.push('home');
    router.push('run', { durationMs: 3 * MIN, tag: { pic: 'park' } });
    expect(ctx.session.recents).toEqual([{ ms: 3 * MIN, tag: { pic: 'park' } }]);
    router.back();
    expect(text('.chip__time')).toBe('3:00');
    expect(text('.chip__name')).toBe('Park');
    $('.chip').click();
    expect(text('.run__tag .nn__name')).toBe('Park');
    router.back();
    router.dispatch('yellow'); // the newest recent, picture included
    expect(text('.run__tag .nn__name')).toBe('Park');
    router.back();
    router.push('timer'); // "remember last" brings the picture back too
    expect(text('.start')).toBe('Start 3:00');
    expect(text('.tagrow__name')).toBe('· Park');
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
    expect(ctx.audio.cues).toEqual(['warning', 'warning1']); // the 1-minute one sounds different
    expect(ctx.toast.show.mock.calls.map((c) => c[0])).toEqual(['5 min left', '1 min left']);
    vi.advanceTimersByTime(49_000);
    expect(ctx.audio.cues.filter((c) => c === 'tick').length).toBe(0); // 11 s left
    vi.advanceTimersByTime(11_000);
    expect(ctx.audio.cues.filter((c) => c === 'tick').length).toBe(10); // 10 … 1
  });

  it('a timer with a picture shows it while running and at Time\'s up, and resumes with it', () => {
    const { router, ctx } = makeApp();
    router.push('home');
    router.push('run', { durationMs: 2000, tag: { pic: 'park' } });
    expect(text('.run__tag .nn__name')).toBe('Park');
    expect(ctx.session.tag).toEqual({ pic: 'park' });
    vi.advanceTimersByTime(2000);
    expect(text('.done__name')).toBe('Park');
    expect($('.done__badge--pic .pic')).not.toBeNull();
    router.dispatch('ok'); // silence
    $('.done__again').click();
    expect(text('.run__tag .nn__name')).toBe('Park'); // Again keeps it
    router.back();
    router.push('run', { state: cd.start(cd.create(MIN), ctx.clock), tag: { pic: 'nope!', label: 1 } });
    expect($('.run__tag')).toBeNull(); // not a tag
    expect(ctx.session.tag).toBeNull();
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
    vi.advanceTimersByTime(29 * MIN);
    expect($('.run__stage').style.transform).toBe(''); // not every minute any more
    vi.advanceTimersByTime(MIN);
    expect($('.run__stage').style.transform).toBe('translate(8px, 4px)');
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

describe('pie, frame and blocks', () => {
  it('pie slices and block counts', () => {
    expect(blockCount(5 * MIN)).toBe(5);
    expect(blockCount(12 * MIN)).toBe(12);
    expect(blockCount(MIN)).toBe(10);
    expect(blockCount(90_000)).toBe(10);
    expect(blockCount(30 * MIN)).toBe(10);
    expect(blocksLit(1, 5)).toBe(5);
    expect(blocksLit(0.8, 5)).toBe(4); // exactly 4 minutes left: 4 tiles
    expect(blocksLit(0.79, 5)).toBe(4);
    expect(blocksLit(0.01, 5)).toBe(1);
    expect(blocksLit(0, 5)).toBe(0);
    expect(frameLength()).toBeCloseTo(2 * 1664 + 2 * 792 + 2 * Math.PI * 64, 5);
    expect(pieDigitSize('45')).toBe(320);
    expect(pieDigitSize('12:34')).toBe(240);
    expect(pieDigitSize('1:00:00')).toBe(150);
  });

  it('pie and frame write only on a visible change', () => {
    const pie = createPie();
    const fill = pie.el.querySelector('.pie__fill');
    const off = () => Number(fill.getAttribute('stroke-dashoffset'));
    pie.update(1, 'calm');
    expect(off()).toBe(0);
    pie.update(0.99999, 'calm'); // well under a pixel
    expect(off()).toBe(0);
    pie.update(0.5, 'close');
    expect(off()).toBeCloseTo(PIE_DASH / 2, 1);
    expect(fill.getAttribute('class')).toBe('pie__fill phase-close');
    pie.update(0, 'almost');
    expect(off()).toBeCloseTo(PIE_DASH, 1);

    const frame = createFrame();
    const ff = frame.el.querySelector('.frame__fill');
    frame.update(1, 'calm');
    expect(ff.getAttribute('stroke-dashoffset')).toBe('0.00');
    frame.update(0.99999, 'calm');
    expect(ff.getAttribute('stroke-dashoffset')).toBe('0.00');
    frame.update(0.5, 'calm');
    expect(Number(ff.getAttribute('stroke-dashoffset'))).toBeCloseTo(frameLength() / 2, 1);
    frame.update(0, 'almost');
    expect(ff.style.opacity).toBe('0');
    expect(ff.getAttribute('class')).toBe('frame__fill phase-almost');
  });

  it('blocks go out one by one and rebuild when the total changes', () => {
    const b = createBlocks();
    b.update(1, 'calm', 5 * MIN);
    expect(b.el.querySelectorAll('.block').length).toBe(5);
    expect(b.el.querySelectorAll('.is-out').length).toBe(0);
    b.update(0.6, 'calm', 5 * MIN);
    expect(b.el.querySelectorAll('.is-out').length).toBe(2);
    expect(b.el.getAttribute('aria-valuenow')).toBe('3');
    b.update(0.6, 'close', 5 * MIN);
    expect(b.el.getAttribute('class')).toBe('blocks blocks--close');
    b.update(0.5, 'close', 6 * MIN); // +1 min: six tiles now
    expect(b.el.querySelectorAll('.block').length).toBe(6);
    expect(b.el.querySelectorAll('.is-out').length).toBe(3);
  });

  function start(style, ms = 5 * MIN) {
    const app = makeApp({ settings: { 'progress.style': style } });
    app.router.push('home');
    app.router.push('run', { durationMs: ms });
    return app;
  }

  it('each style runs the real visual', () => {
    start('pie');
    expect($('.run').className).toContain('run--pie');
    expect($('.pie-side .run__digits').textContent).toBe('5:00');
    expect($('.run__digits').style.fontSize).toBe('240px');
    vi.advanceTimersByTime(150_000);
    expect(Number($('.pie__fill').getAttribute('stroke-dashoffset'))).toBeCloseTo(PIE_DASH / 2, 0); // half gone

    start('frame');
    expect($('.run__live--frame .frame')).not.toBeNull();
    expect($('.run__digits').style.fontSize).toBe('440px');

    start('blocks', 4 * MIN);
    expect(document.querySelectorAll('.block').length).toBe(4);
    vi.advanceTimersByTime(MIN);
    expect(document.querySelectorAll('.block__fill.is-out').length).toBe(1);
    vi.advanceTimersByTime(3 * MIN - 5000);
    expect($('.run').classList.contains('is-final')).toBe(true);
    expect(document.querySelectorAll('.block__fill.is-out').length).toBe(3);
  });
});

describe('celebration', () => {
  it('confetti bursts, floats with Full motion, and stays still with Off', () => {
    const c = createConfetti();
    expect(c.el.children.length).toBe(14);
    expect(c.play('off')).toBe(0);
    expect(c.play('subtle')).toBe(14);
    expect(c.play('full')).toBe(28);
    c.stop();
    expect(c.el.firstChild.style.transform).toBe('rotate(-24deg)');
  });

  it('plays when time is up, with the motion setting', () => {
    const app = makeApp({ settings: { 'motion.level': 'full' } });
    app.router.push('home');
    app.router.push('run', { durationMs: 1000 });
    const bit = $('.confetti__bit');
    const spy = vi.spyOn(bit, 'animate');
    vi.advanceTimersByTime(1000);
    expect(spy).toHaveBeenCalledTimes(2);
    app.router.dispatch('ok'); // silence
    app.router.dispatch('ok'); // Again
    expect($('.run').classList.contains('is-done')).toBe(false);
  });
});

describe('stopwatch', () => {
  function open(opts) {
    const app = makeApp(opts);
    app.router.push('home');
    app.router.dispatch('red');
    return app;
  }
  const lapRows = () => Array.from(document.querySelectorAll('.lap')).map((l) => l.textContent);

  it('helpers', () => {
    expect(stopwatchDigitSize('12:34')).toBe(300);
    expect(stopwatchDigitSize('1:23:45')).toBe(230);
    expect(stopwatchDigitSize('12:34:56')).toBe(196);
    expect(lapText(98_250, true)).toBe('1:38.2');
    expect(lapText(98_250, false)).toBe('1:38');
  });

  it('starts, counts in tenths, pauses and resumes', () => {
    const { router, ctx } = open();
    expect(router.current).toBe('stopwatch');
    expect(text('.sw__main')).toBe('0:00');
    expect(text('.sw__tenths')).toBe('.0');
    expect(text('.sw-pill')).toBe('Ready');
    expect(text('.laps__empty')).toContain('green button');
    router.dispatch('ok');
    expect(text('.sw-pill')).toBe('Running');
    expect(text('.sw__hints .hint')).toBe('OKPause');
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(true);
    expect(ctx.session.stopwatch.status).toBe('running');
    vi.advanceTimersByTime(1300);
    expect(text('.sw__main')).toBe('0:01');
    expect(text('.sw__tenths')).toBe('.3');
    router.dispatch('playpause');
    expect(text('.sw-pill')).toBe('Paused');
    expect($('.sw').classList.contains('is-paused')).toBe(true);
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(false);
    vi.advanceTimersByTime(5000);
    expect(text('.sw__tenths')).toBe('.3');
    router.dispatch('play');
    vi.advanceTimersByTime(700);
    expect(text('.sw__main')).toBe('0:02');
    router.dispatch('pause');
    router.dispatch('left'); // nothing to do, but handled
    expect(text('.sw-pill')).toBe('Paused');
  });

  it('laps: newest first, last five, fastest and slowest marked', () => {
    const { router, ctx } = open();
    router.dispatch('green'); // not running: no lap
    router.dispatch('ok');
    const gaps = [3000, 2000, 5000, 4000, 4500, 3500];
    gaps.forEach((g) => {
      vi.advanceTimersByTime(g);
      router.dispatch('green');
    });
    expect(text('.laps__head')).toBe('Laps6');
    const rows = lapRows();
    expect(rows.length).toBe(5);
    expect(rows[0]).toBe('Lap 60:03.5');
    expect(rows[4]).toBe('Lap 2Fastest0:02.0');
    expect(rows[2]).toBe('Lap 4' + '0:04.0');
    expect(rows[3]).toBe('Lap 3Slowest0:05.0');
    expect($('.lap').classList.contains('is-new')).toBe(true);
    expect(ctx.session.stopwatch.laps.length).toBe(6);
    expect(text('.laps__more')).toBe('Laps 6–2 of 6 · ▲ ▼ for more');
    // Fastest and slowest are also spelled out under the digits.
    expect(text('.sw-stat--best')).toBe('Fastest · Lap 2 · 0:02.0');
    expect(text('.sw-stat--worst')).toBe('Slowest · Lap 3 · 0:05.0');
    // ▼ moves the highlight one lap at a time; the list scrolls only to keep it in view.
    const sel = () => $('.lap.is-sel .lap__name').textContent;
    expect(sel()).toBe('Lap 6');
    router.dispatch('down');
    expect(sel()).toBe('Lap 5');
    expect(lapRows()[0]).toBe('Lap 60:03.5'); // no scroll yet
    for (let i = 0; i < 3; i++) router.dispatch('down');
    expect(sel()).toBe('Lap 2Fastest');
    router.dispatch('down'); // past the bottom row: scrolls by one
    expect(sel()).toBe('Lap 1');
    expect(lapRows()[0]).toBe('Lap 5' + '0:04.5');
    expect(lapRows()[4]).toBe('Lap 1' + '0:03.0');
    expect(text('.laps__more')).toBe('Laps 5–1 of 6 · ▲ ▼ for more');
    router.dispatch('down'); // the oldest: stays
    expect(sel()).toBe('Lap 1');
    for (let i = 0; i < 4; i++) router.dispatch('up');
    expect(sel()).toBe('Lap 5');
    expect(lapRows()[0]).toBe('Lap 5' + '0:04.5'); // still in view: no scroll
    router.dispatch('up');
    expect(sel()).toBe('Lap 6');
    expect(lapRows()[0]).toBe('Lap 60:03.5');
    router.dispatch('up'); // the newest: stays
    vi.advanceTimersByTime(1000);
    router.dispatch('down');
    router.dispatch('green'); // a new lap jumps back to the newest
    expect(lapRows()[0]).toBe('Lap 7Fastest0:01.0');
  });

  it('the clock is alone and bigger until the first lap brings in the laps', async () => {
    const { router } = open();
    const sw = $('.sw');
    expect(sw.classList.contains('sw--solo')).toBe(true);
    expect(text('.sw__prompt')).toBe('Press  to record a lap');
    expect(Array.from(document.querySelectorAll('.hint')).map((x) => x.style.display)).toContain('none'); // no "move through laps"
    expect($('.sw__main').style.fontSize).toBe('390px');
    router.dispatch('ok');
    vi.advanceTimersByTime(1000);
    router.dispatch('green');
    expect(sw.classList.contains('sw--solo')).toBe(false);
    expect($('.sw__main').style.fontSize).toBe('300px');
    router.dispatch('red'); // reset: alone again
    $('.dialog__btn--danger').click();
    for (let i = 0; i < 3; i++) await Promise.resolve();
    expect(sw.classList.contains('sw--solo')).toBe(true);
  });

  it('stops at 99 laps with a note', () => {
    const laps = [];
    for (let i = 1; i <= 99; i++) laps.push(i * 1000);
    const { router, ctx } = open();
    router.back();
    router.push('stopwatch', { state: { status: 'paused', elapsedMs: 100_000, laps } });
    router.dispatch('ok');
    vi.advanceTimersByTime(1000);
    router.dispatch('green');
    expect(ctx.toast.show).toHaveBeenCalledWith('That’s 99 laps, the most it can keep');
  });

  it('Back asks before resetting, then leaves; Red resets in place', async () => {
    const { router, ctx } = open();
    router.dispatch('back'); // idle: just leaves
    expect(router.current).toBe('home');
    router.dispatch('red');
    router.dispatch('ok');
    vi.advanceTimersByTime(2000);
    router.dispatch('back');
    expect(text('.dialog__title')).toBe('Reset the stopwatch?');
    expect(text('.dialog__body')).toBe('It’s at 0:02.0.');
    router.dispatch('back'); // cancel: keep it
    await Promise.resolve();
    expect(router.current).toBe('stopwatch');
    expect(ctx.session.stopwatch.status).toBe('running');
    router.dispatch('red');
    $('.dialog__btn--danger').click();
    await Promise.resolve();
    await Promise.resolve();
    expect(router.current).toBe('stopwatch');
    expect(text('.sw__main')).toBe('0:00');
    expect(ctx.session.stopwatch).toBeNull();
    router.dispatch('stop'); // idle: nothing to reset
    expect(document.querySelector('.dialog')).toBeNull();
    router.dispatch('ok');
    vi.advanceTimersByTime(1000);
    router.dispatch('back');
    $('.dialog__btn--danger').click();
    await Promise.resolve();
    await Promise.resolve();
    expect(router.current).toBe('home');
  });

  it('without tenths it ticks once a second; resumes a saved run', () => {
    const { router } = open({ settings: { 'stopwatch.tenths': false } });
    expect($('.sw__tenths')).toBeNull();
    router.back();
    router.push('stopwatch', { state: { status: 'running', elapsedMs: 3_600_000, startAt: Date.now(), startEpoch: Date.now(), laps: [] } });
    expect(text('.sw__main')).toBe('1:00:00');
    expect($('.sw__main').style.fontSize).toBe('299px'); // 230 with hours, ×1.3 with no laps
    vi.advanceTimersByTime(1000);
    expect(text('.sw__main')).toBe('1:00:01');
  });

  it('resyncs after the app was hidden', () => {
    const { router } = open();
    router.dispatch('ok');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(4000);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(text('.sw__main')).toBe('0:04');
    delete document.hidden;
  });
});
