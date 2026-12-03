// Stopwatch (mockup "Stopwatch"): big M:SS.t digits on the left, laps on
// the right (five at a time, newest first) with the fastest and slowest
// marked, and spelled out under the digits too (easier to see across a room).
// Until the first lap the clock has the screen to itself, centred, with a
// "Press green to record a lap" card under it; the first lap brings in the
// laps column (class sw--solo is the lap-less layout).
//
// Keys (REWRITE_PLAN §8):
//   OK / Play-Pause   start or pause         Green       lap (while running)
//   ▲ ▼               move the highlight one lap (▼ older, ▲ newer); the list scrolls
//                     to keep it in view, and a new lap jumps back to the top
//   Back              leave; if it has time on it, "Reset the stopwatch?" first
//   Stop / Red        "Reset the stopwatch?", then stay, ready to start again
//
// The tenths digit (Settings → Timer) updates ten times a second while
// running, the one deliberate exception to the once-a-second rule.
//
// params: { state } to resume one restored at launch.

import { formatStopwatch } from '../../core/format.js';
import * as sw from '../../core/stopwatch.js';
import { createTicker } from '../../core/ticker.js';
import { watchVisibility } from '../../platform/lifecycle.js';
import { confirm } from '../components/dialog.js';
import { h, setDigits, setText, toggleClass } from '../dom.js';
import { createHeader, createHints } from './header.js';
import { createScreenCare } from './screen-care.js';

export const SHOWN_LAPS = 5;
/** Digit scale while there are no laps and the clock is alone. */
export const SOLO_SCALE = 1.3;

/** Main digits shrink once hours appear. */
export function stopwatchDigitSize(main) {
  return main.length <= 5 ? 300 : main.length <= 7 ? 230 : 196;
}

/** "1:38.2", or "1:38" without tenths. */
export function lapText(ms, tenths) {
  const f = formatStopwatch(ms);
  return tenths ? `${f.main}.${f.tenths}` : f.main;
}

export function stopwatchScreen(ctx, params = {}) {
  const { t, settings, router, clock } = ctx;
  const tenths = settings.get('stopwatch.tenths');
  let state = params.state || sw.create();
  let shownLaps = -1;
  let lapOffset = 0; // how many of the newest laps are scrolled past
  let lapSel = 0; // the highlighted lap, counted from the newest
  let shownSize = 0;

  // ---------- DOM ----------
  const header = createHeader(ctx, { title: t('stopwatch.title'), big: true });
  const pill = h('span', { class: 'sw-pill' }, h('span', { class: 'sw-pill__dot' }), h('span', { class: 'sw-pill__text' }));
  header.el.firstChild.appendChild(pill);

  const main = h('span', { class: 'sw__main' });
  const tenth = h('span', { class: 'sw__tenths' });
  const digits = h('div', { class: 'sw__digits digits' }, main, tenths ? tenth : null);

  const lapCount = h('span', null);
  const lapMore = h('p', { class: 'laps__more' });
  const lapList = h('ol', { class: 'laps__list digits' });
  const laps = h('section', { class: 'laps' },
    h('h2', { class: 'laps__head' }, h('span', null, t('stopwatch.laps')), lapCount),
    lapList,
    lapMore);

  const hints = createHints([
    ['OK', t('hint.start')],
    ['dot:green', t('hint.lap')],
    ['▲ ▼', t('hint.laps')],
    [t('common.back').toUpperCase(), t('hint.back')],
    ['dot:red', t('hint.reset')],
  ]);
  hints.classList.add('sw__hints');
  const okHint = hints.firstChild.lastChild; // the "Start"/"Pause" text node

  // Fastest and slowest, under the digits (two or more laps).
  const statBest = h('span', { class: 'sw-stat sw-stat--best' });
  const statWorst = h('span', { class: 'sw-stat sw-stat--worst' });
  const stats0 = h('div', { class: 'sw__stats digits' }, statBest, statWorst);

  const lapPrompt = h('p', { class: 'sw__prompt' },
    t('stopwatch.promptBefore'), h('span', { class: 'hint__dot hint__dot--green' }), t('stopwatch.promptAfter'));

  const stage = h('div', { class: 'sw__body' },
    h('div', { class: 'sw__left' }, h('div', { class: 'sw__clock' }, digits), lapPrompt, stats0),
    laps);
  const lapsHint = hints.children[2]; // "▲ ▼ Move through laps": only with laps
  const el = h('div', { class: 'sw sw--solo', tabindex: '-1' }, header.el, stage, hints);
  const care = createScreenCare({ el, stage, hints, settings });

  // ---------- Rendering ----------

  function renderLaps(force) {
    if (state.laps.length === shownLaps && !force) return;
    const added = state.laps.length > shownLaps && shownLaps !== -1;
    if (state.laps.length !== shownLaps) {
      lapOffset = 0; // a new lap (or reset): back to the newest
      lapSel = 0;
    }
    shownLaps = state.laps.length;
    toggleClass(el, 'sw--solo', !state.laps.length);
    lapsHint.style.display = state.laps.length ? '' : 'none';
    setText(lapCount, state.laps.length ? String(state.laps.length) : '');
    while (lapList.firstChild) lapList.removeChild(lapList.firstChild);
    const all = sw.lapTimes(state);
    if (!all.length) {
      lapList.appendChild(h('li', { class: 'laps__empty' }, t('stopwatch.noLaps')));
      setText(lapMore, '');
      renderStats(null, all);
      return;
    }
    const stats = sw.lapStats(state);
    renderStats(stats, all);
    const newest = all.slice().reverse();
    setText(lapMore, newest.length > SHOWN_LAPS
      ? t('stopwatch.showing', { from: newest[lapOffset].n, to: newest[Math.min(newest.length, lapOffset + SHOWN_LAPS) - 1].n, total: newest.length })
      : '');
    newest.slice(lapOffset, lapOffset + SHOWN_LAPS).forEach((l, i) => {
      const kind = stats && l.n === stats.best ? 'best' : stats && l.n === stats.worst ? 'worst' : '';
      const latest = i === 0 && lapOffset === 0;
      const sel = lapOffset + i === lapSel;
      lapList.appendChild(h('li', { class: `lap${sel ? ' is-sel' : ''}${latest && added ? ' is-new' : ''}${kind ? ` lap--${kind}` : ''}` },
        h('span', { class: 'lap__name' }, t('stopwatch.lap', { n: l.n }),
          kind ? h('span', { class: 'lap__tag' }, t(`stopwatch.${kind}`)) : null),
        h('span', { class: 'lap__time' }, lapText(l.lapMs, tenths))));
    });
  }

  function renderStats(stats, all) {
    stats0.style.visibility = stats ? '' : 'hidden';
    if (!stats) return;
    const ms = (n) => all.filter((l) => l.n === n)[0].lapMs;
    setText(statBest, t('stopwatch.statBest', { n: stats.best, time: lapText(ms(stats.best), tenths) }));
    setText(statWorst, t('stopwatch.statWorst', { n: stats.worst, time: lapText(ms(stats.worst), tenths) }));
  }

  function render() {
    const f = formatStopwatch(sw.elapsed(state, clock));
    // Bigger while the clock has the screen to itself (no laps yet).
    const size = Math.round(stopwatchDigitSize(f.main) * (state.laps.length ? 1 : SOLO_SCALE));
    setDigits(main, f.main);
    if (size !== shownSize) {
      shownSize = size;
      main.style.fontSize = `${size}px`;
      tenth.style.fontSize = `${size / 2}px`;
    }
    if (tenths) setText(tenth, `.${f.tenths}`);
    setText(pill.lastChild, t(`stopwatch.${state.status === 'idle' ? 'ready' : state.status}`));
    pill.className = `sw-pill sw-pill--${state.status}`;
    toggleClass(el, 'is-paused', state.status === 'paused');
    setText(okHint, t(state.status === 'running' ? 'hint.pause' : 'hint.start'));
    renderLaps();
  }

  // ---------- State changes ----------

  const ticker = createTicker({
    nextDelay: () => sw.nextChangeIn(state, clock, tenths ? 100 : 1000),
    onTick: render,
    env: ctx.tickerEnv,
    slack: ctx.tickerSlack,
  });

  function persist() {
    ctx.session.stopwatch = state.status === 'idle' ? null : state;
    ctx.persist();
  }

  function syncAwake() {
    ctx.saver.keepAwake(!!(settings.get('screen.keepAwake') && state.status === 'running'));
  }

  function change(next) {
    if (next === state) return;
    state = next;
    persist();
    syncAwake();
    render();
    ticker.kick();
  }

  /** ▲▼: move the highlight by one lap, scrolling to keep it in view. */
  function moveLap(dir) {
    const next = Math.max(0, Math.min(state.laps.length - 1, lapSel + dir));
    if (next === lapSel || next < 0) return;
    lapSel = next;
    if (lapSel < lapOffset) lapOffset = lapSel;
    if (lapSel >= lapOffset + SHOWN_LAPS) lapOffset = lapSel - SHOWN_LAPS + 1;
    renderLaps(true);
  }

  function lap() {
    if (state.status !== 'running') return;
    if (state.laps.length >= sw.MAX_LAPS) {
      ctx.toast.show(t('stopwatch.maxLaps'));
      return;
    }
    change(sw.lap(state, clock));
  }

  /** Ask before throwing time away; resolves true if it was reset. */
  async function askReset() {
    const choice = await confirm(router, {
      icon: 'reset',
      tone: 'danger',
      title: t('stopwatch.resetTitle'),
      body: t('stopwatch.resetBody', { time: lapText(sw.elapsed(state, clock), tenths) }),
      actions: [
        { label: t('stopwatch.keepGoing'), value: null, kind: 'primary' },
        { label: t('stopwatch.reset'), value: 'reset', kind: 'danger' },
      ],
    });
    if (choice !== 'reset') return false;
    change(sw.reset());
    return true;
  }

  // ---------- Lifecycle ----------

  const unwatch = watchVisibility({
    onHide() {
      ticker.stop();
      persist();
    },
    onShow() {
      state = sw.resync(state, clock);
      render();
      ticker.kick();
    },
  });

  render();

  return {
    el,
    focusFirst: () => el.focus(),
    onShow() {
      header.start();
      care.start();
      syncAwake();
      ticker.start();
    },
    onHide() {
      header.stop();
      care.stop();
      ticker.stop();
    },
    destroy() {
      unwatch();
      ctx.saver.keepAwake(false);
    },
    onAction(action) {
      care.wake();
      switch (action) {
        case 'ok':
        case 'playpause':
          change(sw.toggle(state, clock));
          break;
        case 'play':
          change(sw.start(state, clock));
          break;
        case 'pause':
          change(sw.pause(state, clock));
          break;
        case 'green':
          lap();
          break;
        case 'down':
        case 'up':
          moveLap(action === 'down' ? 1 : -1);
          break;
        case 'back':
          if (state.status === 'idle') router.back();
          else askReset().then((done) => done && router.back());
          break;
        case 'stop':
        case 'red':
          if (state.status !== 'idle') askReset();
          break;
        default:
          break; // nothing to focus on this screen
      }
      return true;
    },
  };
}
