// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatClock } from '../src/core/format.js';
import { createI18n } from '../src/services/i18n.js';
import { createSettings } from '../src/services/settings.js';
import { createStorage } from '../src/services/storage.js';
import { confirm } from '../src/ui/components/dialog.js';
import { createToaster } from '../src/ui/components/toast.js';
import { clear, h, setDigits, setText, svg, toggleClass } from '../src/ui/dom.js';
import { createFocus, pickNext } from '../src/ui/focus.js';
import { icon, ICON_NAMES } from '../src/ui/icons.js';
import { createRouter } from '../src/ui/router.js';
import { homeScreen, soonScreen } from '../src/ui/screens/home.js';
import { aboutScreen, presetsScreen } from '../src/ui/screens/presets.js';
import { settingsScreen } from '../src/ui/screens/settings.js';
import { rowLabel, SECTIONS, stepValue, valueLabel } from '../src/ui/screens/settings-model.js';
import { applyLook, fitScale, fitStage } from '../src/ui/stage.js';

const R = (left, top, w = 100, hgt = 100) => ({ left, top, right: left + w, bottom: top + hgt, width: w, height: hgt });

// happy-dom has no layout: give elements fixed rects.
function placeAt(el, rect) {
  el.getBoundingClientRect = () => rect;
  return el;
}

describe('pickNext', () => {
  const from = R(100, 100);

  it('picks the nearest element in the direction', () => {
    const rects = [R(250, 100), R(400, 100), R(100, 250), R(-100, 100), R(100, -100)];
    expect(pickNext(from, rects, 'right')).toBe(0);
    expect(pickNext(from, rects, 'down')).toBe(2);
    expect(pickNext(from, rects, 'left')).toBe(3);
    expect(pickNext(from, rects, 'up')).toBe(4);
  });

  it('prefers aligned elements over slightly closer diagonal ones', () => {
    const rects = [R(220, 260), R(300, 110)];
    expect(pickNext(from, rects, 'right')).toBe(1);
  });

  it('returns -1 when nothing lies that way', () => {
    expect(pickNext(from, [R(100, 300)], 'right')).toBe(-1);
    expect(pickNext(from, [], 'up')).toBe(-1);
  });

  it('measures misalignment on both sides', () => {
    expect(pickNext(from, [R(100, 400), R(400, 250)], 'down')).toBe(0);
    expect(pickNext(from, [R(350, 250), R(-100, 250)], 'down')).toBe(1);
    expect(pickNext(from, [R(250, -150), R(250, 300)], 'right')).toBe(1);
  });
});

describe('createFocus', () => {
  let root;
  let a;
  let b;
  let c;
  beforeEach(() => {
    root = h('div');
    a = placeAt(h('button', { class: 'focusable' }, 'a'), R(0, 0));
    b = placeAt(h('button', { class: 'focusable' }, 'b'), R(200, 0));
    c = placeAt(h('button', { class: 'focusable' }, 'c'), R(0, 200));
    const hidden = placeAt(h('button', { class: 'focusable' }, 'x'), R(0, 0, 0, 0));
    const off = placeAt(h('button', { class: 'focusable', disabled: true }, 'off'), R(400, 0));
    root.append(a, b, c, hidden, off);
    document.body.appendChild(root);
  });
  afterEach(() => root.remove());

  it('moves between elements in scope and stops at the edge', () => {
    const f = createFocus();
    f.setScope(root);
    expect(f.scope).toBe(root);
    expect(f.move('right')).toBe(true); // nothing focused yet: first element
    expect(document.activeElement).toBe(a);
    f.move('right');
    expect(document.activeElement).toBe(b);
    expect(f.move('right')).toBe(false); // disabled and hidden ones don't count
    f.move('left');
    f.move('down');
    expect(f.current()).toBe(c);
  });

  it('first() and focus()', () => {
    const f = createFocus();
    expect(f.first()).toBe(false); // no scope
    f.setScope(root);
    expect(f.first()).toBe(true);
    expect(document.activeElement).toBe(a);
    expect(f.focus(null)).toBe(false);
  });

  it('caches rects until invalidated', () => {
    const f = createFocus();
    f.setScope(root);
    f.first();
    f.move('down'); // measures, focuses c
    f.focus(a);
    placeAt(b, R(0, 400)); // b moves below c
    f.move('right');
    expect(document.activeElement).toBe(b); // still uses the old rect
    f.focus(a);
    f.invalidate();
    f.move('right');
    expect(document.activeElement).toBe(a); // nothing to the right any more
    f.move('down');
    expect(document.activeElement).toBe(c);
  });

  it('measures nothing without a scope', () => {
    const f = createFocus();
    expect(f.move('down')).toBe(false);
  });

  it('measures the focused element when it is not in the cache', () => {
    const f = createFocus();
    f.setScope(root);
    f.move('down'); // builds cache, focuses a
    const d = placeAt(h('button', { class: 'focusable' }, 'd'), R(200, 200));
    root.appendChild(d);
    d.focus();
    f.move('left');
    expect(document.activeElement).toBe(c);
  });
});

// A test app: real router, focus, settings and i18n on happy-dom.
function makeApp(extraScreens = {}) {
  document.body.innerHTML = '<div id="stage"><div id="screens"></div><div id="layers"></div></div>';
  const settings = createSettings(createStorage(undefined));
  const ctx = {
    t: createI18n('en').t,
    settings,
    audio: { play: vi.fn(), cue: vi.fn(), setVolume: vi.fn() },
    session: { countdown: null, stopwatch: null, recents: [] },
    persist: vi.fn(),
    version: '9.9.9',
    toast: { show: vi.fn() },
  };
  const onExit = vi.fn();
  const router = createRouter({
    screensEl: document.getElementById('screens'),
    layersEl: document.getElementById('layers'),
    // Timer screens are tested in ui-timer.test.js; stubs here.
    screens: Object.assign({
      home: homeScreen,
      settings: settingsScreen,
      soon: soonScreen,
      timer: () => ({ el: h('div') }),
      run: (c, p) => ({ el: h('div', { 'data-ms': p.durationMs }) }),
      stopwatch: () => ({ el: h('div') }),
      presets: presetsScreen,
      about: aboutScreen,
    }, extraScreens),
    ctx,
    focus: createFocus(),
    onExit,
  });
  ctx.router = router;
  return { ctx, router, onExit, settings };
}

const active = () => document.activeElement;

describe('router', () => {
  afterEach(() => {
    localStorage.clear(); // settings persist in happy-dom's localStorage
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('Home → Settings → Back → Back exits, with focus restored', () => {
    const { router, onExit } = makeApp();
    router.push('home');
    expect(router.current).toBe('home');
    expect(active().getAttribute('data-id')).toBe('timer');
    const settingsTile = document.querySelector('[data-id="settings"]');
    settingsTile.focus();
    router.dispatch('ok');
    expect(router.current).toBe('settings');
    expect(router.depth).toBe(2);
    expect(document.querySelector('.home').classList.contains('is-hidden')).toBe(true);
    router.dispatch('back');
    expect(router.current).toBe('home');
    expect(active()).toBe(settingsTile);
    router.dispatch('back');
    expect(onExit).toHaveBeenCalled();
  });

  it('replace swaps the screen; unknown screens throw', () => {
    const { router } = makeApp();
    router.push('home');
    router.replace('soon', { title: 'Later' });
    expect(router.current).toBe('soon');
    expect(router.depth).toBe(1);
    expect(document.querySelectorAll('.screen').length).toBe(1);
    expect(() => router.push('nope')).toThrow('Unknown screen');
    const r2 = makeApp().router;
    r2.replace('home');
    expect(r2.current).toBe('home');
  });

  it('sends unhandled arrows to spatial focus, and does nothing with no screen', () => {
    const { router } = makeApp({
      grid: () => {
        const a = placeAt(h('button', { class: 'focusable' }, 'a'), R(0, 0));
        const b = placeAt(h('button', { class: 'focusable' }, 'b'), R(200, 0));
        return { el: h('div', null, a, b) };
      },
    });
    expect(router.current).toBeNull();
    router.dispatch('ok'); // no screen, no focus: harmless
    router.push('grid');
    router.dispatch('right');
    expect(active().textContent).toBe('b');
    router.dispatch('digit:5'); // ignored
    router.dispatch('back');
  });

  it('home colour keys are shortcuts', () => {
    const { router, ctx } = makeApp();
    router.push('home');
    router.dispatch('blue');
    expect(router.current).toBe('settings');
    router.back();
    router.dispatch('green');
    expect(router.current).toBe('timer');
    router.back();
    router.dispatch('red');
    expect(router.current).toBe('stopwatch');
    router.back();
    router.dispatch('yellow');
    expect(ctx.toast.show).toHaveBeenCalledWith('No recent timer yet');
  });

  it('home shows recent timers when there are some', () => {
    const { router, ctx } = makeApp();
    ctx.session.recents = [5 * 60_000, 90_000];
    router.push('home');
    const chips = document.querySelectorAll('.chip');
    expect(Array.from(chips).map((c) => c.textContent)).toEqual(['5:00', '1:30']);
    chips[1].click();
    expect(router.current).toBe('run');
    expect(document.querySelector('[data-ms]').getAttribute('data-ms')).toBe('90000');
    router.back();
    router.dispatch('yellow');
    expect(document.querySelectorAll('[data-ms]')[0].getAttribute('data-ms')).toBe('300000');
    router.back();
    // A new recent while away: the row is rebuilt on return, focus kept on a chip.
    document.querySelector('.chip').focus();
    router.push('soon', { title: 'x' });
    ctx.session.recents = [60_000];
    router.back();
    expect(Array.from(document.querySelectorAll('.chip')).map((c) => c.textContent)).toEqual(['1:00']);
    expect(document.activeElement.textContent).toBe('1:00');
  });

  it('header clock ticks while shown and stops when covered', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 16, 12, 30));
    const { router, settings } = makeApp();
    router.push('home');
    const clock = document.querySelector('.header__clock');
    expect(clock.textContent).toBe('4:12 PM');
    settings.set('display.clock', '24h');
    vi.advanceTimersByTime(31_000);
    expect(clock.textContent).toBe('16:13');
    router.push('settings');
    expect(vi.getTimerCount()).toBe(1); // only the settings header clock
    router.back();
  });
});

describe('dialog', () => {
  afterEach(() => {
    localStorage.clear(); // settings persist in happy-dom's localStorage
    document.body.innerHTML = '';
  });

  it('resolves with the chosen action and restores focus', async () => {
    const { router } = makeApp();
    router.push('home');
    const before = active();
    const p = confirm(router, {
      icon: 'stop',
      tone: 'danger',
      title: 'Stop?',
      body: 'Sure?',
      actions: [{ label: 'Keep', value: 'keep', kind: 'primary' }, { label: 'Stop', value: 'stop', kind: 'danger' }],
    });
    expect(router.layerOpen).toBe(true);
    expect(active().textContent).toBe('Keep');
    router.dispatch('blue'); // swallowed: no navigation behind the dialog
    expect(router.current).toBe('home');
    active().nextSibling.focus();
    router.dispatch('ok');
    expect(await p).toBe('stop');
    expect(router.layerOpen).toBe(false);
    expect(active()).toBe(before);
  });

  it('Back cancels with null; a plain dialog has no icon or body', async () => {
    const { router } = makeApp();
    router.push('home');
    const p = confirm(router, { title: 'Hi', actions: [{ label: 'OK', value: 1 }] });
    expect(document.querySelector('.dialog__icon')).toBeNull();
    router.dispatch('back');
    expect(await p).toBeNull();
    expect(router.current).toBe('home'); // Back closed the dialog only
  });

  it('closing twice is harmless; a dialog over a dialog returns focus to the first', async () => {
    const { router } = makeApp();
    router.push('home');
    const p1 = confirm(router, { title: 'One', actions: [{ label: 'A', value: 'a' }] });
    const first = active();
    const p2 = confirm(router, { title: 'Two', actions: [{ label: 'B', value: 'b' }] });
    active().click();
    expect(await p2).toBe('b');
    expect(active()).toBe(first);
    first.click();
    first.click();
    expect(await p1).toBe('a');
  });

  it('a layer over no screen closes cleanly', () => {
    const { router } = makeApp();
    const close = router.openLayer({ el: h('div', null, h('button', { class: 'focusable' }, 'x')) });
    router.dispatch('back'); // layer without onAction: nothing happens
    close();
    close();
    expect(router.layerOpen).toBe(false);
  });
});

describe('settings screen', () => {
  afterEach(() => {
    localStorage.clear(); // settings persist in happy-dom's localStorage
    document.body.innerHTML = '';
  });

  function open() {
    const app = makeApp();
    app.router.push('home');
    app.router.push('settings');
    return app;
  }
  const rows = () => Array.from(document.querySelectorAll('.pane .row'));
  const navText = () => active().textContent;

  it('section list: ▲▼ switch sections, ▶ enters rows, Back leaves', () => {
    const { router } = open();
    expect(navText()).toBe('Display');
    router.dispatch('down');
    expect(navText()).toBe('Progress');
    expect(rows()[0].textContent).toContain('Progress style');
    router.dispatch('up');
    router.dispatch('up'); // clamps at the top
    expect(navText()).toBe('Display');
    expect(router.dispatch('left')).toBeUndefined();
    router.dispatch('right');
    expect(active()).toBe(rows()[0]);
    router.dispatch('back');
    expect(navText()).toBe('Display');
    router.dispatch('back');
    expect(router.current).toBe('home');
  });

  it('choice rows step with ◀▶ and save', () => {
    const { router, settings } = open();
    router.dispatch('ok');
    router.dispatch('right');
    expect(settings.get('display.theme')).toBe('daylight');
    expect(rows()[0].textContent).toContain('Daylight');
    router.dispatch('left');
    router.dispatch('left'); // named options wrap around: first → last
    expect(settings.get('display.theme')).toBe('contrast');
    router.dispatch('right'); // and last → first
    expect(settings.get('display.theme')).toBe('midnight');
    expect(rows()[0].querySelector('.row__arrow').classList.contains('is-off')).toBe(false);
    router.dispatch('up'); // clamps
    router.dispatch('down');
    expect(active()).toBe(rows()[1]);
    expect(rows()[1].querySelector('.swatch')).not.toBeNull(); // accent preview
    expect(rows()[2].querySelector('.font-sample').textContent).toBe('12:30');
  });

  it('numbers stop at the ends (no volume 1 → 10 jump)', () => {
    const { router, settings } = open();
    router.dispatch('down');
    router.dispatch('down'); // Sound
    router.dispatch('right');
    router.dispatch('down'); // volume
    settings.set('sound.volume', 1);
    router.dispatch('left');
    expect(settings.get('sound.volume')).toBe(1);
    expect(stepValue(['a', 'b', 'c'], 'a', -1, true)).toBe('c');
    expect(stepValue(['a', 'b', 'c'], 'c', 1, true)).toBe('a');
  });

  it('toggle rows flip with OK and set with ◀▶', () => {
    const { router, settings } = open();
    router.dispatch('down'); // Progress
    router.dispatch('right');
    router.dispatch('down'); // colour phases (on)
    router.dispatch('ok');
    expect(settings.get('progress.colorPhases')).toBe(false);
    router.dispatch('right');
    expect(settings.get('progress.colorPhases')).toBe(true);
    router.dispatch('left');
    expect(settings.get('progress.colorPhases')).toBe(false);
    expect(rows()[1].querySelector('.switch').getAttribute('aria-checked')).toBe('false');
  });

  it('refuses an "almost done" threshold at or above "getting close"', () => {
    const { router, settings, ctx } = open();
    settings.set('progress.closeAt', 20);
    router.dispatch('down');
    router.dispatch('right');
    for (let i = 0; i < 3; i++) router.dispatch('down'); // almostAt row
    router.dispatch('right'); // 15
    router.dispatch('right'); // 20: refused
    expect(settings.get('progress.almostAt')).toBe(15);
    expect(ctx.toast.show).toHaveBeenCalled();
  });

  it('sound rows preview the change', () => {
    const { router, ctx } = open();
    router.dispatch('down');
    router.dispatch('down'); // Sound
    router.dispatch('right');
    router.dispatch('right');
    expect(ctx.audio.play).toHaveBeenCalledWith('bell');
    router.dispatch('down');
    router.dispatch('left');
    expect(ctx.audio.setVolume).toHaveBeenCalledWith(6);
    expect(ctx.audio.cue).toHaveBeenCalledWith('warning');
  });

  it('OK on a section enters it; keys with no meaning fall through', () => {
    const { router } = open();
    document.querySelectorAll('.nav__item')[3].click();
    expect(rows()[0].textContent).toContain('Animations');
    expect(active()).toBe(rows()[0]);
    router.dispatch('digit:1'); // unhandled in rows, ignored
    router.dispatch('ok'); // a choice row: OK does nothing
    document.body.focus();
    active().blur();
    router.dispatch('left'); // no focused row
  });

  it('Reset asks first, then resets and reports', async () => {
    const { router, settings, ctx } = open();
    settings.set('display.theme', 'oled');
    for (let i = 0; i < 6; i++) router.dispatch('down');
    router.dispatch('right');
    router.dispatch('down');
    router.dispatch('ok'); // opens the dialog
    expect(router.layerOpen).toBe(true);
    router.dispatch('back'); // cancel
    await Promise.resolve();
    expect(settings.get('display.theme')).toBe('oled');
    router.dispatch('ok');
    active().nextSibling.click(); // Reset
    await Promise.resolve();
    expect(settings.get('display.theme')).toBe('midnight');
    expect(ctx.toast.show).toHaveBeenCalledWith('Settings reset');
    router.dispatch('down'); // About row
    expect(rows()[2].textContent).toContain('Version 9.9.9');
    router.dispatch('ok'); // opens About
    expect(router.current).toBe('about');
    expect(document.querySelector('.about__lead').textContent).toBe('TV Timer, version 9.9.9');
    router.dispatch('back');
    expect(router.current).toBe('settings');
  });

  it('starts from the section list when the nav has lost focus', () => {
    const { router } = open();
    active().blur();
    router.dispatch('down');
    expect(navText()).toBe('Progress');
    active().blur();
    router.dispatch('right');
    expect(active()).toBe(rows()[0]);
  });
});

describe('settings model', () => {
  const t = createI18n('en').t;

  it('every row has a label and every choice value has text', () => {
    for (const s of SECTIONS) {
      expect(t(`section.${s.id}`)).not.toBe(`section.${s.id}`);
      for (const row of s.rows) {
        expect(rowLabel(row, t)).not.toMatch(/^set\.|^settings\./);
        if (row.note) expect(t(row.note)).not.toBe(row.note);
        if (row.kind === 'choice') for (const v of row.values) expect(valueLabel(row.key, v, t)).not.toMatch(/^set\./);
      }
    }
    expect(valueLabel('progress.smooth', true, t)).toBe('On');
    expect(valueLabel('progress.smooth', false, t)).toBe('Off');
  });

  it('steps without wrapping, and from unlisted values to the nearest', () => {
    expect(stepValue([1, 2, 3], 2, 1)).toBe(3);
    expect(stepValue([1, 2, 3], 3, 1)).toBeUndefined();
    expect(stepValue([1, 2, 3], 1, -1)).toBeUndefined();
    expect(stepValue([5, 10, 15], 12, 1)).toBe(15);
    expect(stepValue([5, 10, 15], 12, -1)).toBe(10);
    expect(stepValue(['a', 'b'], 'zzz', 1)).toBe('a');
  });
});

describe('small UI helpers', () => {
  afterEach(() => {
    localStorage.clear(); // settings persist in happy-dom's localStorage
    document.body.innerHTML = '';
  });

  it('h / svg / setText / toggleClass / clear', () => {
    const onClick = vi.fn();
    const el = h('div', { class: 'x', data: { id: 7 }, hidden: true, title: null, on: { click: onClick } },
      'a', 1, null, false, [h('b', null, 'c')]);
    expect(el.outerHTML).toBe('<div class="x" data-id="7" hidden="">a1<b>c</b></div>');
    el.click();
    expect(onClick).toHaveBeenCalled();
    const s = svg('circle', { r: 3 });
    expect(s.namespaceURI).toBe('http://www.w3.org/2000/svg');
    setText(el, 'z');
    setText(el, 'z');
    expect(el.textContent).toBe('z');
    toggleClass(el, 'on', true);
    expect(el.classList.contains('on')).toBe(true);
    toggleClass(el, 'on', false);
    expect(el.classList.contains('on')).toBe(false);
    clear(el);
    expect(el.childNodes.length).toBe(0);
    expect(h('span', { html: '<i>i</i>' }).innerHTML).toBe('<i>i</i>');
  });

  it('icons', () => {
    for (const name of ICON_NAMES) expect(icon(name)).toContain('<svg');
    expect(icon('nope')).toContain('></svg>');
  });

  it('toast shows, replaces, and hides', () => {
    vi.useFakeTimers();
    const toaster = createToaster(document.body);
    toaster.show('one');
    toaster.show('two', 1000);
    expect(toaster.el.textContent).toBe('two');
    expect(toaster.el.classList.contains('is-shown')).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(toaster.el.classList.contains('is-shown')).toBe(false);
    vi.useRealTimers();
  });

  it('stage scales to fit and applies the look', () => {
    expect(fitScale(1920, 1080)).toBe(1);
    expect(fitScale(960, 1080)).toBe(0.5);
    const stage = h('div');
    const win = { innerWidth: 1920, innerHeight: 1080, addEventListener: vi.fn() };
    const apply = fitStage(stage, win);
    expect(stage.style.transform).toBe('');
    win.innerWidth = 960;
    apply();
    expect(stage.style.transform).toBe('scale(0.5)');
    fitStage(h('div')); // real window
    const settings = createSettings(createStorage(undefined));
    settings.set('display.theme', 'oled');
    applyLook(settings);
    expect(document.documentElement.getAttribute('data-theme')).toBe('oled');
    expect(document.documentElement.getAttribute('data-motion')).toBe('subtle');
  });

  it('formatClock', () => {
    expect(formatClock(new Date(2026, 0, 1, 0, 5), '12h')).toBe('12:05 AM');
    expect(formatClock(new Date(2026, 0, 1, 12, 0))).toBe('12:00 PM');
    expect(formatClock(new Date(2026, 0, 1, 23, 59), '24h')).toBe('23:59');
  });
});

describe('setDigits', () => {
  it('puts each colon in its own span and keeps the text', () => {
    const el = h('span');
    setDigits(el, '1:05:00');
    expect(el.textContent).toBe('1:05:00');
    expect(el.querySelectorAll('.colon').length).toBe(2);
    const first = el.firstChild;
    setDigits(el, '1:05:00'); // unchanged: nodes kept
    expect(el.firstChild).toBe(first);
    setDigits(el, '59');
    expect(el.innerHTML).toBe('59');
  });
});
