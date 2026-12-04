// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatLength, formatShort } from '../src/core/format.js';
import { isTypingKey } from '../src/platform/keys.js';
import { createI18n } from '../src/services/i18n.js';
import { loadRoutines, newId, removeRoutine, saveRoutines, upsertRoutine } from '../src/services/routines.js';
import { createSettings } from '../src/services/settings.js';
import { createStorage } from '../src/services/storage.js';
import { askText } from '../src/ui/components/text-input.js';
import { createFocus } from '../src/ui/focus.js';
import { fromTemplate, picture, stepName, TEMPLATES } from '../src/ui/pictures.js';
import { createRouter } from '../src/ui/router.js';
import { homeScreen, soonScreen } from '../src/ui/screens/home.js';
import { routineBuilderScreen } from '../src/ui/screens/routine-builder.js';
import { routineMeta, routineName, stepsSummary, stepTime } from '../src/ui/screens/routine-text.js';
import { HOLD_MS, routinesScreen } from '../src/ui/screens/routines.js';
import { stepPictureScreen, stepTimeScreen } from '../src/ui/screens/step-edit.js';
import { timerRunScreen } from '../src/ui/screens/timer-run.js';

const MIN = 60_000;
const t = createI18n('en').t;
const S = (pic, ms, label) => (label ? { pic, ms, label } : { pic, ms });
const mine = (over = {}) => Object.assign({ id: 'r1', name: null, steps: [S('play', 30 * MIN), S('homework', 25 * MIN)], repeat: 1, advance: 'auto', chime: true }, over);

function makeApp({ routines = [], settings: preset = {} } = {}) {
  document.body.innerHTML = '<div id="stage"><div id="screens"></div><div id="layers"></div></div>';
  const storage = createStorage(undefined);
  const settings = createSettings(storage);
  for (const k of Object.keys(preset)) settings.set(k, preset[k]);
  const audio = {
    alarmPlaying: false,
    startAlarm: vi.fn(() => { audio.alarmPlaying = true; }),
    stopAlarm: vi.fn(() => { audio.alarmPlaying = false; }),
    cue: vi.fn(),
    play: vi.fn(),
    setVolume: vi.fn(),
  };
  const ctx = {
    t,
    clock: { now: () => Date.now(), epoch: () => Date.now() },
    settings,
    audio,
    saver: { keepAwake: vi.fn() },
    session: { countdown: null, stopwatch: null, routine: null, recents: [] },
    persist: vi.fn(),
    routines: routines.slice(),
    saveRoutines: vi.fn((list) => { ctx.routines = list; }),
    version: 'test',
    toast: { show: vi.fn() },
    tickerSlack: 0,
    tickerEnv: { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id), requestAnimationFrame: (fn) => fn() },
  };
  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    screens: { home: homeScreen, soon: soonScreen, routines: routinesScreen, builder: routineBuilderScreen, stepPicture: stepPictureScreen, stepTime: stepTimeScreen, run: timerRunScreen },
    ctx,
    focus: createFocus(),
    onExit: vi.fn(),
  });
  ctx.router = router;
  return { ctx, router, settings, audio };
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const text = (s) => $(s).textContent;
const active = () => document.activeElement;
const flush = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};
const press = (router) => {
  router.dispatch('ok');
  vi.advanceTimersByTime(HOLD_MS);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 2, 16, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('routine helpers', () => {
  it('names, summaries and times', () => {
    expect(routineName(mine(), t)).toBe('Play → Homework');
    expect(routineName(mine({ name: 'After school' }), t)).toBe('After school');
    expect(routineName(mine({ steps: [S('bath', MIN), S('teeth', MIN), S('read', MIN), S('bed', MIN)] }), t)).toBe('Bath → Brush teeth → Read …');
    expect(routineName({ steps: [] }, t)).toBe('New routine');
    expect(routineMeta(mine(), t)).toBe('55 min · 2 steps');
    expect(routineMeta(mine({ steps: [S('play', MIN)] }), t)).toBe('1 min · 1 step');
    const game = fromTemplate(TEMPLATES[2], t);
    expect(stepsSummary(game, t)).toBe('Round 2 → Break 0:30  ×5');
    expect(routineMeta(game, t)).toBe('12 min 30 s · repeats ×5');
    expect(stepTime(90_000)).toBe('1:30');
    expect(stepName(S('star', MIN, 'Lego'), t)).toBe('Lego');
    expect(picture('nope', 40)).toContain('width:40px');
    expect(formatLength(0)).toBe('0 s');
    expect(formatLength(95 * MIN)).toBe('1 hr 35 min');
    expect(formatShort(30 * MIN)).toBe('30m');
    expect(formatShort(90 * MIN)).toBe('1h 30m');
    expect(formatShort(2 * 3600_000)).toBe('2h');
    expect(formatShort(150_000)).toBe('2:30');
    expect(formatShort(45_000)).toBe('45s');
  });

  it('saved routines: load, upsert, remove', () => {
    const storage = createStorage(undefined);
    expect(loadRoutines(storage)).toEqual([]);
    saveRoutines(storage, [mine(), mine(), mine({ id: 'r2' }), { bad: true }, mine({ id: '' })]);
    expect(loadRoutines(storage).map((r) => r.id)).toEqual(['r1', 'r2']);
    let list = upsertRoutine([], mine());
    list = upsertRoutine(list, mine({ name: 'New name' }));
    expect(list.length).toBe(1);
    expect(list[0].name).toBe('New name');
    const full = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => mine({ id: `r${n}x` }));
    expect(upsertRoutine(full, mine({ id: 'r9' }))).toBeNull();
    expect(removeRoutine(list, 'r1')).toEqual([]);
    expect(newId(0)).not.toBe(newId(0));
  });

  it('text fields keep their editing keys', () => {
    const input = document.createElement('input');
    const key = (keyCode, target = input) => ({ keyCode, target });
    expect(isTypingKey(key(8))).toBe(true); // Backspace
    expect(isTypingKey(key(37))).toBe(true);
    expect(isTypingKey(key(53))).toBe(true);
    expect(isTypingKey(key(13))).toBe(false); // Enter is Done
    expect(isTypingKey(key(40))).toBe(false);
    expect(isTypingKey(key(8, document.body))).toBe(false);
    expect(isTypingKey({ keyCode: 8, target: null })).toBe(false);
  });
});

describe('routines list', () => {
  it('shows yours, New routine and the ready-made ones', () => {
    const { router } = makeApp({ routines: [mine()] });
    router.push('home');
    router.dispatch('right');
    $$('.tile')[3].focus();
    router.dispatch('ok');
    expect(router.current).toBe('routines');
    expect($$('.rcard').length).toBe(5);
    expect(text('.rcard__name')).toBe('Play → Homework');
    expect(text('.rcard__meta')).toBe('55 min · 2 steps');
    expect($$('.rcard__time').map((e) => e.textContent)).toEqual(['30m', '25m']);
    expect(active()).toBe($('.rcard'));
  });

  it('OK starts a routine once it is clear OK is not being held', () => {
    const { router } = makeApp({ routines: [mine()] });
    router.push('routines');
    router.dispatch('ok');
    expect(router.current).toBe('routines');
    vi.advanceTimersByTime(HOLD_MS);
    expect(router.current).toBe('run');
    expect(text('.nn--now .nn__name')).toBe('Play');
  });

  it('holding OK opens a menu: duplicate, then delete', async () => {
    const { router, ctx } = makeApp({ routines: [mine()] });
    router.push('routines');
    router.dispatch('ok');
    router.dispatch('ok', { repeat: true });
    router.dispatch('ok', { repeat: true }); // still held: once is enough
    vi.advanceTimersByTime(HOLD_MS);
    expect(router.current).toBe('routines');
    expect($$('.dialog__btn').map((b) => b.textContent)).toEqual(['Edit', 'Duplicate', 'Delete', 'Cancel']);
    $$('.dialog__btn')[1].click();
    await flush();
    expect(ctx.routines.length).toBe(2);
    expect(ctx.routines[1].name).toBe('Play → Homework (copy)');
    expect(active().textContent).toContain('(copy)');
    router.dispatch('red');
    expect(text('.dialog__title')).toBe('Delete “Play → Homework (copy)”?');
    $('.dialog__btn--danger').click();
    await flush();
    expect(ctx.routines.length).toBe(1);
    expect(ctx.toast.show).toHaveBeenCalledWith('Deleted “Play → Homework (copy)”');
    router.dispatch('red');
    $('.dialog__btn--danger').click();
    await flush();
    expect(ctx.routines.length).toBe(0);
    expect(active().textContent).toBe('New routine');
  });

  it('ready-made: OK starts, Yellow opens a copy, Red is refused; the list can be full', async () => {
    const full = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => mine({ id: `r${n}` }));
    const { router, ctx } = makeApp({ routines: full });
    router.push('routines');
    const ready = $$('.rcard--ready');
    ready[0].focus();
    router.dispatch('red');
    expect(ctx.toast.show).toHaveBeenCalledWith('Ready-made routines can’t be deleted');
    router.dispatch('yellow');
    expect(ctx.toast.show).toHaveBeenCalledWith('That’s the most routines there can be (8). Delete one first.');
    $('.rcard--new').focus();
    press(router);
    expect(router.current).toBe('routines');
    router.dispatch('red'); // nothing on New
    router.dispatch('ok');
    router.dispatch('ok', { repeat: true }); // no menu on New
    await flush();
    expect($('.dialog')).toBeNull();
    $$('.rcard--ready')[1].focus();
    router.dispatch('ok');
    router.dispatch('ok', { repeat: true });
    expect($$('.dialog__btn').map((b) => b.textContent)).toEqual(['Edit', 'Cancel']);
    router.dispatch('back');
    await flush();
    press(router);
    expect(router.current).toBe('run');
    expect(text('.nn__of')).toBe('Step 1 of 6');
    router.dispatch('digit:1'); // ignored
  });

  it('Yellow edits yours; the page keeps the focused card in view', () => {
    const { router } = makeApp({ routines: [mine()] });
    router.push('routines');
    const body = $('.routines__body');
    Object.defineProperty(body, 'clientHeight', { configurable: true, get: () => 300 });
    const last = $$('.rcard--ready')[2];
    Object.defineProperty(last, 'offsetTop', { configurable: true, get: () => 600 });
    Object.defineProperty(last, 'offsetHeight', { configurable: true, get: () => 200 });
    last.focus();
    expect(body.scrollTop).toBeGreaterThan(0);
    $('.rcard').focus();
    expect(body.scrollTop).toBe(0);
    router.dispatch('yellow');
    expect(router.current).toBe('builder');
    expect(text('.builder__title')).toBe('Edit routine');
    router.dispatch('blue'); // unhandled
  });
});

describe('routine builder', () => {
  function addStep(router, picIndex, chipIndex) {
    router.dispatch('ok'); // on Add step
    expect(router.current).toBe('stepPicture');
    $$('.ptile')[picIndex].click();
    expect(router.current).toBe('stepTime');
    $$('.chip-time')[chipIndex].click();
    expect(router.current).toBe('builder');
  }

  it('builds a routine with arrows and OK, then saves it', () => {
    const { router, ctx } = makeApp();
    router.push('routines');
    $('.rcard--new').focus();
    press(router);
    expect(router.current).toBe('builder');
    expect(active().textContent).toBe('Add step');
    addStep(router, 0, 5); // Play 30
    expect(active().textContent).toContain('Play');
    router.dispatch('right');
    addStep(router, 1, 4); // Homework 25
    expect(text('.bname__val')).toBe('Play → Homework');
    expect(text('.builder__total')).toBe('Total 55 min');
    expect($$('.bcard__time').map((e) => e.textContent)).toEqual(['30 min', '25 min']);
    // rows
    router.dispatch('down');
    expect(active().textContent).toContain('Repeat the steps');
    router.dispatch('right');
    router.dispatch('right');
    expect(active().textContent).toContain('3 times');
    router.dispatch('left');
    router.dispatch('down');
    router.dispatch('left'); // Automatically
    expect($('.seg__opt.is-on').textContent).toBe('Automatically');
    router.dispatch('ok'); // flips back
    expect($('.seg__opt.is-on').textContent).toBe('When I press OK');
    router.dispatch('down');
    router.dispatch('ok'); // chime off
    expect($('.switch').classList.contains('is-on')).toBe(false);
    router.dispatch('right');
    expect($('.switch').classList.contains('is-on')).toBe(true);
    router.dispatch('down'); // buttons
    expect(active().textContent).toBe('Save & start');
    router.dispatch('right');
    router.dispatch('right');
    router.dispatch('right'); // stays on Cancel
    expect(active().textContent).toBe('Cancel');
    router.dispatch('left');
    router.dispatch('up');
    expect(active().textContent).toContain('Chime');
    router.dispatch('down');
    router.dispatch('right');
    router.dispatch('ok'); // Save
    expect(router.current).toBe('routines');
    expect(ctx.routines.length).toBe(1);
    expect(ctx.routines[0]).toMatchObject({ name: null, repeat: 2, advance: 'ok', chime: true });
    expect(ctx.toast.show).toHaveBeenCalledWith('Saved “Play → Homework”');
    expect(active().getAttribute('data-id')).toBe(ctx.routines[0].id);
  });

  it('edit a step, move it, remove it; Back asks before throwing changes away', async () => {
    const { router, ctx } = makeApp({ routines: [mine()] });
    router.push('builder', { routine: ctx.routines[0] });
    expect(active().textContent).toContain('Play');
    router.dispatch('ok'); // edit Play
    expect(router.current).toBe('stepTime');
    expect(text('.step__context')).toBe('STEP 1 OF PLAY → HOMEWORK');
    expect($('.chip-time.is-on').textContent).toBe('30 min');
    $$('.chip-time')[0].click(); // 5 min
    expect(text('.bcard__time')).toBe('5 min');
    // move Play to the right
    router.dispatch('yellow');
    expect(text('.builder__moving')).toContain('Moving “Play”');
    router.dispatch('right');
    router.dispatch('right'); // can't pass the end
    router.dispatch('up'); // swallowed while moving
    router.dispatch('ok');
    expect($$('.bcard__name').map((e) => e.textContent)).toEqual(['Homework', 'Play', 'Add step']);
    expect($('.is-moving')).toBeNull();
    // remove Play
    router.dispatch('red');
    router.dispatch('back'); // cancel
    await flush();
    router.dispatch('red');
    $('.dialog__btn--danger').click();
    await flush();
    expect($$('.bcard__name').map((e) => e.textContent)).toEqual(['Homework', 'Add step']);
    router.dispatch('yellow'); // one step: nothing to move
    expect($('.is-moving')).toBeNull();
    router.dispatch('up');
    expect(active()).toBe($('.bname'));
    router.dispatch('left'); // swallowed
    router.dispatch('down');
    router.dispatch('back');
    expect(text('.dialog__title')).toBe('Leave without saving?');
    router.dispatch('back'); // keep editing
    await flush();
    expect(router.current).toBe('builder');
    router.dispatch('back');
    $('.dialog__btn--danger').click();
    await flush();
    expect(ctx.routines[0].steps.length).toBe(2); // unchanged
  });

  it('Save & start replaces the builder with the run; empty and full cases', () => {
    const { router, ctx } = makeApp();
    router.push('routines');
    router.push('builder', {});
    $$('.bbtn')[1].click(); // Save with no steps
    expect(ctx.toast.show).toHaveBeenCalledWith('Add a step first');
    expect(active().textContent).toBe('Add step');
    router.dispatch('red'); // not a step
    addStep(router, 7, 2); // Bed 15
    $$('.bbtn')[0].click();
    expect(router.current).toBe('run');
    expect(text('.nn__of')).toBe('LAST STEP');
    router.dispatch('back');
    $('.dialog__btn--danger').click();
  });

  it('stops adding at eight steps; a full list refuses to save', () => {
    const steps = [1, 2, 3, 4, 5, 6, 7, 8].map(() => S('read', MIN));
    const full = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => mine({ id: `r${n}` }));
    const { router, ctx } = makeApp({ routines: full });
    router.push('builder', { routine: { id: null, name: 'Lots', steps, repeat: 1, advance: 'ok', chime: true } });
    for (let i = 0; i < 9; i++) router.dispatch('right');
    expect(active().textContent).toBe('Add step');
    expect($('.bstrip__inner').style.transform).toBe('translateX(-1296px)');
    router.dispatch('ok');
    expect(ctx.toast.show).toHaveBeenCalledWith('That’s the most steps there can be (8)');
    for (let i = 0; i < 9; i++) router.dispatch('left');
    expect($('.bstrip__inner').style.transform).toBe('translateX(0px)');
    $$('.bbtn')[1].click();
    expect(ctx.toast.show).toHaveBeenCalledWith('That’s the most routines there can be (8). Delete one first.');
  });

  it('renames with the on-screen keyboard, or goes back to the made-up name', async () => {
    const { router } = makeApp({ routines: [mine()] });
    router.push('builder', { routine: mine() });
    router.dispatch('up');
    router.dispatch('ok'); // falls through to the button's click: the dialog opens
    const input = $('.text-field');
    expect(active()).toBe(input);
    input.value = '  After school ';
    router.dispatch('left'); // the field keeps arrows
    router.dispatch('ok'); // keyboard Done: the dialog stays, Save takes focus
    expect($('.text-field')).not.toBeNull();
    expect(active()).toBe($$('.dialog__btn')[0]);
    router.dispatch('ok'); // Save
    await flush();
    expect(text('.bname__val')).toBe('After school');
    expect(text('.bname__note')).toContain('OK to rename');
    $('.bname').click();
    expect($$('.dialog__btn').map((b) => b.textContent)).toEqual(['Save', 'Use the steps', 'Cancel']);
    router.dispatch('down');
    router.dispatch('right'); // move between buttons via the router
    router.dispatch('up');
    expect(active()).toBe($('.text-field'));
    router.dispatch('down');
    router.dispatch('digit:1'); // swallowed on buttons
    $$('.dialog__btn')[1].click();
    await flush();
    expect(text('.bname__val')).toBe('Play → Homework');
    $('.bname').click();
    router.dispatch('back'); // out of the field
    router.dispatch('back'); // cancel
    await flush();
    expect($('.dialog')).toBeNull();
  });
});

describe('step screens', () => {
  it('picture: type a name; time: change picture, the dial, too short', async () => {
    const done = vi.fn();
    const { router, ctx } = makeApp();
    router.push('home');
    router.push('stepPicture', { context: 'STEP 1 OF NEW ROUTINE', current: 'bed', onPick: (pic, label) => done(pic, label) });
    expect(active().getAttribute('data-pic')).toBe('bed');
    $('.step__type').click();
    $('.text-field').value = '';
    router.dispatch('ok'); // keyboard Done
    router.dispatch('ok'); // Save, empty: nothing
    await flush();
    expect(done).not.toHaveBeenCalled();
    $('.step__type').click();
    $('.text-field').value = 'Lego';
    $$('.dialog__btn')[0].click();
    await flush();
    expect(done).toHaveBeenCalledWith('star', 'Lego');

    const onDone = vi.fn();
    router.replace('stepTime', { context: 'X', step: { pic: 'teeth' }, isNew: true, steps: [S('bath', 15 * MIN)], onDone });
    expect(text('.step__title')).toBe('How long for Brush teeth?');
    expect(text('.stime__summary')).toContain('Bath 15→Brush teeth 3');
    expect(text('.stime__confirm')).toBe('Add step');
    $('.stime__change').click();
    expect(router.current).toBe('stepPicture');
    $$('.ptile')[2].click(); // Read
    expect(router.current).toBe('stepTime');
    expect(text('.stime__name')).toBe('Read');
    $('.stime__dial').click();
    expect($('.step').classList.contains('is-dial')).toBe(true);
    router.dispatch('up'); // minutes +1 → 4 min
    expect(text('.stime__wheel .start')).toBe('Use 4:00');
    router.dispatch('back'); // leaves the dial, not the screen
    expect(router.current).toBe('stepTime');
    expect($('.step').classList.contains('is-dial')).toBe(false);
    $('.stime__dial').click();
    $$('.wheel__col')[1].focus();
    for (let i = 0; i < 3; i++) router.dispatch('down'); // 0 min
    router.dispatch('ok');
    expect(ctx.toast.show).toHaveBeenCalledWith('A step needs at least 5 seconds');
    $$('.wheel__col')[2].focus();
    router.dispatch('digit:4');
    router.dispatch('digit:5');
    router.dispatch('ok');
    expect(onDone).toHaveBeenCalledWith({ pic: 'read', ms: 45_000 });
    router.dispatch('left'); // not in the dial: the router moves focus
    $('.stime__confirm').click();
    expect(onDone).toHaveBeenLastCalledWith({ pic: 'read', ms: 45_000 });
  });

  it('a typed step keeps its name until another picture is picked', () => {
    const onDone = vi.fn();
    const { router } = makeApp();
    router.push('home');
    router.push('stepTime', { context: 'X', step: S('star', MIN, 'Lego'), index: 0, steps: [S('star', MIN, 'Lego')], onDone });
    expect(text('.stime__confirm')).toBe('Save step');
    $('.stime__confirm').click();
    expect(onDone).toHaveBeenCalledWith({ pic: 'star', ms: MIN, label: 'Lego' });
    $('.stime__change').click();
    $$('.ptile')[0].click();
    expect(text('.stime__name')).toBe('Play');
  });

  it('askText resolves null on Back', async () => {
    const { router } = makeApp();
    router.push('home');
    const p = askText(router, { t, title: 'Name', value: 'Lego' });
    router.dispatch('back'); // keyboard Cancel: only leaves the field
    expect(active()).toBe($$('.dialog__btn')[0]);
    expect($('.text-field').value).toBe('Lego');
    router.dispatch('back');
    expect(await p).toBeNull();
  });
});

describe('running a routine', () => {
  function start(routine, opts) {
    const app = makeApp(opts);
    app.router.push('home');
    app.router.push('run', { routine });
    return app;
  }

  it('auto: the next step starts on time with a chime; All done at the end', () => {
    const { router, ctx, audio } = start(mine({ steps: [S('play', 5000), S('bed', 5000)] }));
    expect(text('.nn--now .nn__name')).toBe('Play');
    expect(text('.nn--next .nn__name')).toBe('Bed');
    expect(text('.nn__of')).toBe('Step 1 of 2');
    expect(ctx.session.routine.index).toBe(0);
    expect(ctx.session.countdown).toBeNull();
    expect(ctx.session.recents).toEqual([]);
    vi.advanceTimersByTime(5000);
    expect(audio.cue).toHaveBeenCalledWith('transition');
    expect(text('.nn--now .nn__name')).toBe('Bed');
    expect($('.nn--next').style.display).toBe('none');
    expect(text('.run__digits')).toBe('5');
    vi.advanceTimersByTime(5000);
    expect($('.run').classList.contains('is-done')).toBe(true);
    expect(text('.done__title')).toBe('All done!');
    expect(audio.startAlarm).toHaveBeenCalled();
    router.dispatch('ok'); // silence
    expect(active().textContent).toBe('Again');
    router.dispatch('ok');
    expect($('.run').classList.contains('is-done')).toBe(false);
    expect(text('.nn--now .nn__name')).toBe('Play');
    expect(ctx.session.recents).toEqual([]);
  });

  it('ok: waits with "Time for …!", OK starts the next step', () => {
    const { router, ctx, audio } = start(mine({ advance: 'ok', chime: false, steps: [S('play', 5000), S('star', 7000, 'Lego')] }));
    vi.advanceTimersByTime(5000);
    expect($('.run').classList.contains('is-waiting')).toBe(true);
    expect(text('.wait__title')).toBe('Time for Lego!');
    expect(text('.wait__btn')).toBe('Start Lego · 7 s');
    expect(active()).toBe($('.wait__btn'));
    expect(audio.cue).not.toHaveBeenCalledWith('transition');
    expect(ctx.saver.keepAwake).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(60_000);
    expect($('.run').classList.contains('is-waiting')).toBe(true);
    router.dispatch('left'); // nothing while waiting
    router.dispatch('ok');
    expect($('.run').classList.contains('is-waiting')).toBe(false);
    expect(text('.run__digits')).toBe('7');
    expect(active()).toBe($('.run'));
  });

  it('Yellow skips a step; on the last it ends the routine', () => {
    const { router } = start(mine());
    router.dispatch('yellow');
    expect(text('.nn--now .nn__name')).toBe('Homework');
    expect(text('.run__digits')).toBe('25:00');
    router.dispatch('yellow');
    expect(text('.done__title')).toBe('All done!');
  });

  it('Back asks to stop the routine; while waiting too', async () => {
    const { router, ctx } = start(mine({ advance: 'ok', steps: [S('play', 5000), S('bed', 5000)] }));
    router.dispatch('back');
    expect(text('.dialog__title')).toBe('Stop the routine?');
    expect(text('.dialog__body')).toBe('5 left of Play → Bed.');
    router.dispatch('back');
    await flush();
    vi.advanceTimersByTime(5000);
    router.dispatch('red');
    expect(text('.dialog__title')).toBe('Stop the routine?');
    $('.dialog__btn--danger').click();
    await flush();
    expect(router.current).toBe('home');
    expect(ctx.session.routine).toBeNull();
  });

  it('resumes a saved run, waiting or mid-step', () => {
    const app = makeApp();
    app.router.push('home');
    const clock = app.ctx.clock;
    const routine = mine({ advance: 'ok', steps: [S('play', 5000), S('bed', 5000)] });
    const cdDone = { status: 'finished', durationMs: 5000, totalMs: 5000, endAt: clock.now() - 1000, endAtEpoch: clock.epoch() - 1000 };
    app.router.push('run', { run: { routine, index: 0, waiting: true, cd: cdDone } });
    expect(active()).toBe($('.wait__btn'));
    expect(text('.wait__title')).toBe('Time for Bed!');
  });

  it('after the app was hidden it catches up on steps', () => {
    const { router } = start(mine({ steps: [S('play', 5000), S('bed', 10_000)] }));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(8000);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(text('.nn--now .nn__name')).toBe('Bed');
    expect(text('.run__digits')).toBe('7');
    delete document.hidden;
    void router;
  });
});
