// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultTime, isTomorrow, quickTargets, untilTarget } from '../src/core/until.js';
import { createI18n } from '../src/services/i18n.js';
import { createSettings } from '../src/services/settings.js';
import { createStorage } from '../src/services/storage.js';
import { createClockPicker, shownHour, stepMinute, toH24 } from '../src/ui/components/clock-picker.js';
import { createFocus } from '../src/ui/focus.js';
import { createRouter } from '../src/ui/router.js';
import { homeScreen, soonScreen } from '../src/ui/screens/home.js';
import { timerRunScreen } from '../src/ui/screens/timer-run.js';
import { untilSetupScreen } from '../src/ui/screens/until-setup.js';

const MIN = 60_000;
const t = createI18n('en').t;
const at = (h, m, s = 0) => new Date(2026, 11, 2, h, m, s).getTime();

function makeApp(preset = {}) {
  document.body.innerHTML = '<div id="stage"><div id="screens"></div><div id="layers"></div></div>';
  const settings = createSettings(createStorage(undefined));
  for (const k of Object.keys(preset)) settings.set(k, preset[k]);
  const audio = {
    alarmPlaying: false,
    startAlarm: vi.fn(() => { audio.alarmPlaying = true; }),
    stopAlarm: vi.fn(() => { audio.alarmPlaying = false; }),
    cue: vi.fn(),
  };
  const ctx = {
    t,
    clock: { now: () => Date.now(), epoch: () => Date.now() },
    settings,
    audio,
    saver: { keepAwake: vi.fn() },
    session: { countdown: null, until: false, stopwatch: null, routine: null, recents: [] },
    persist: vi.fn(),
    toast: { show: vi.fn() },
    tickerSlack: 0,
    tickerEnv: { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id), requestAnimationFrame: (fn) => fn() },
  };
  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    screens: { home: homeScreen, soon: soonScreen, until: untilSetupScreen, run: timerRunScreen },
    ctx,
    focus: createFocus(),
    onExit: vi.fn(),
  });
  ctx.router = router;
  return { ctx, router, audio };
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const text = (s) => $(s).textContent;
const active = () => document.activeElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(at(16, 0)));
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('until maths', () => {
  it('targets today or tomorrow', () => {
    expect(untilTarget(at(16, 0), 16, 30)).toBe(at(16, 30));
    expect(untilTarget(at(16, 0), 15, 0)).toBe(at(15, 0) + 24 * 60 * MIN);
    expect(untilTarget(at(16, 0), 16, 0)).toBe(at(16, 0) + 24 * 60 * MIN);
    expect(isTomorrow(at(16, 0), at(16, 30))).toBe(false);
    expect(isTomorrow(at(23, 50), untilTarget(at(23, 50), 0, 10))).toBe(true);
  });

  it('starts the picker on a quarter hour at least 15 minutes away', () => {
    expect(defaultTime(at(16, 0))).toEqual({ h: 16, m: 15 });
    expect(defaultTime(at(16, 1))).toEqual({ h: 16, m: 30 });
    expect(defaultTime(at(16, 0, 30))).toEqual({ h: 16, m: 30 });
    expect(defaultTime(at(23, 50))).toEqual({ h: 0, m: 15 });
  });

  it('quick picks are the next half hours at least 10 minutes away', () => {
    expect(quickTargets(at(16, 0))).toEqual([at(16, 30), at(17, 0), at(17, 30), at(18, 0)]);
    expect(quickTargets(at(16, 20))[0]).toBe(at(16, 30));
    expect(quickTargets(at(16, 20, 30))[0]).toBe(at(17, 0));
    expect(quickTargets(at(16, 40), 2)).toEqual([at(17, 0), at(17, 30)]);
  });
});

describe('clock picker', () => {
  it('helpers', () => {
    expect(shownHour(0, true)).toBe(12);
    expect(shownHour(13, true)).toBe(1);
    expect(shownHour(13, false)).toBe(13);
    expect(toH24(12, false)).toBe(0);
    expect(toH24(12, true)).toBe(12);
    expect(toH24(4, true)).toBe(16);
    expect([stepMinute(32, 1), stepMinute(35, 1), stepMinute(59, 1), stepMinute(32, -1), stepMinute(30, -1), stepMinute(0, -1)])
      .toEqual([33, 36, 0, 31, 29, 59]); // one minute at a time, wrapping
  });

  it('12-hour: ▲▼, AM/PM and typing', () => {
    let now = 0;
    const changes = [];
    const p = createClockPicker({ t, value: { h: 16, m: 30 }, twelve: true, onChange: (v) => changes.push(v), now: () => now });
    const [hc, mc, ap] = p.columns;
    const cur = (col) => col.querySelector('.wheel__value').textContent;
    expect([cur(hc), cur(mc), cur(ap)]).toEqual(['4', '30', 'PM']);
    p.handle('up', hc);
    expect(p.value).toEqual({ h: 17, m: 30 });
    p.handle('down', mc);
    expect(p.value.m).toBe(29);
    p.handle('up', ap);
    expect(p.value.h).toBe(5);
    expect(cur(ap)).toBe('AM');
    p.handle('digit:3', ap); // nothing to type on AM/PM
    p.handle('digit:0', hc); // no hour 0 on a 12-hour clock
    expect(p.value.h).toBe(5);
    p.handle('digit:1', hc);
    p.handle('digit:2', hc);
    expect(p.value.h).toBe(0); // 12 AM
    now = 5000;
    p.handle('digit:9', hc); // fresh
    expect(p.value.h).toBe(9);
    p.handle('digit:4', mc);
    p.handle('digit:5', mc);
    expect(p.value).toEqual({ h: 9, m: 45 });
    expect(p.handle('left', hc)).toBe(false);
    expect(p.handle('up', document.body)).toBe(false);
    p.set({ h: 9, m: 45 }); // same: no change event
    expect(changes.length).toBe(7);
  });

  it('24-hour: typed hours clamp to 23', () => {
    const p = createClockPicker({ t, value: { h: 0, m: 0 }, twelve: false });
    expect(p.columns.length).toBe(2);
    p.handle('digit:2', p.columns[0]);
    p.handle('digit:9', p.columns[0]);
    expect(p.value.h).toBe(23);
    expect(p.columns[0].querySelector('.wheel__value').textContent).toBe('23');
    p.handle('down', p.columns[0]);
    p.handle('up', p.columns[0]);
    p.handle('up', p.columns[0]);
    expect(p.value.h).toBe(0);
  });
});

describe('until screens', () => {
  it('a quick pick counts down to that time, then says it is that time', () => {
    const { router, ctx, audio } = makeApp();
    router.push('home');
    $$('.tile')[2].focus();
    router.dispatch('ok');
    expect(router.current).toBe('until');
    expect($$('.upick__time').map((e) => e.textContent)).toEqual(['4:30 PM', '5:00 PM', '5:30 PM', '6:00 PM']);
    expect(text('.upick__note')).toBe('in 30 min');
    expect(active()).toBe($('.upick'));
    router.dispatch('ok');
    expect(router.current).toBe('run');
    expect(text('.run__digits')).toBe('30:00');
    expect(text('.run__of')).toBe('until 4:30 PM');
    expect(ctx.session.until).toBe(true);
    expect(ctx.session.recents).toEqual([]);
    router.dispatch('up'); // +1 min moves the time
    expect(text('.run__of')).toBe('until 4:31 PM');
    router.dispatch('ok'); // pause: the end time follows the clock
    vi.advanceTimersByTime(MIN);
    router.dispatch('ok');
    expect(text('.run__of')).toBe('until 4:32 PM');
    vi.advanceTimersByTime(31 * MIN);
    expect(text('.done__title')).toBe('It’s 4:32 PM!');
    expect($('.done__again').style.display).toBe('none');
    expect(audio.startAlarm).toHaveBeenCalled();
    router.dispatch('ok'); // silence
    expect(active()).toBe($('.done__done'));
    router.dispatch('left'); // no Again to go to
    expect(active()).toBe($('.done__done'));
    router.dispatch('ok');
    expect(router.current).toBe('until');
    expect(ctx.session.countdown).toBeNull();
    expect(ctx.session.until).toBe(false);
  });

  it('the picker: ▲▼ change it, the note follows, a past time is tomorrow', () => {
    const { router } = makeApp();
    router.push('home');
    router.push('until');
    const [hc, mc, ap] = $$('.wheel__col');
    expect(text('.until__note')).toBe('in 15 min');
    expect(text('.until .start')).toBe('Start · until 4:15 PM');
    mc.focus();
    router.dispatch('up');
    expect(text('.until__note')).toBe('in 16 min'); // 4:16 PM: any minute, not just fives
    for (let i = 0; i < 4; i++) router.dispatch('up');
    expect(text('.until__note')).toBe('in 20 min');
    hc.focus();
    router.dispatch('down'); // 3:20 PM: already passed
    expect(text('.until__note')).toBe('tomorrow, in 23 hr 20 min');
    ap.focus();
    router.dispatch('up'); // 3:20 AM tomorrow
    expect(text('.until__note')).toBe('tomorrow, in 11 hr 20 min');
    router.dispatch('digit:5'); // ignored on AM/PM
    router.dispatch('ok');
    expect(router.current).toBe('run');
    expect(text('.run__of')).toBe('until 3:20 AM');
    expect(text('.run__digits')).toBe('11:20:00');
  });

  it('the notes keep up with the clock, and Start uses the picker', () => {
    const { router } = makeApp({ 'display.clock': '24h' });
    router.push('home');
    router.push('until');
    expect(text('.upick__time')).toBe('16:30');
    vi.advanceTimersByTime(MIN + 100); // refreshed just after the minute
    expect(text('.upick__note')).toBe('in 29 min');
    vi.advanceTimersByTime(20 * MIN); // 16:21: the first pick is now 17:00
    expect(text('.upick__time')).toBe('17:00');
    expect(text('.until__note')).toBe('tomorrow, in 23 hr 54 min'); // 16:15 has passed
    $('.until .start').click();
    expect(text('.run__of')).toBe('until 16:15');
    expect(text('.run__digits')).toBe('23:54:00'); // 23:53:59.9, rounded up
    router.back();
    router.dispatch('blue'); // nothing
  });

  it('asks before stopping, and resumes as an Until countdown', async () => {
    const { router, ctx } = makeApp();
    router.push('home');
    router.push('until');
    router.dispatch('ok');
    router.dispatch('back');
    expect(text('.dialog__title')).toBe('Stop counting down?');
    expect(text('.dialog__body')).toBe('30:00 left until 4:30 PM.');
    $('.dialog__btn--danger').click();
    for (let i = 0; i < 3; i++) await Promise.resolve();
    expect(router.current).toBe('until');
    const state = { status: 'running', durationMs: 10 * MIN, totalMs: 10 * MIN, endAt: Date.now() + 10 * MIN, endAtEpoch: Date.now() + 10 * MIN };
    router.push('run', { state, until: true });
    expect(text('.run__of')).toBe('until 4:10 PM');
    vi.advanceTimersByTime(10 * MIN);
    expect(active()).toBe($('.done__done'));
    void ctx;
  });

  it('a picked time that is now has nothing to count', () => {
    const { router } = makeApp();
    router.push('home');
    router.push('until');
    vi.setSystemTime(new Date(at(16, 0)));
    $('.until .start').click(); // 4:15 is still ahead
    expect(router.current).toBe('run');
  });
});
