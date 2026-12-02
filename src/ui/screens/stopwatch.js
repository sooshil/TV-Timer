// Stopwatch (mockup "Stopwatch"): big M:SS.t digits on the left, the last
// five laps on the right with the fastest and slowest marked.
//
// Keys (REWRITE_PLAN §8):
//   OK / Play-Pause   start or pause         ▼ / Green   lap (while running)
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
import { h, setText, toggleClass } from '../dom.js';
import { createHeader, createHints } from './header.js';
import { createScreenCare } from './screen-care.js';

export const SHOWN_LAPS = 5;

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

  // ---------- DOM ----------
  const header = createHeader(ctx, { title: t('stopwatch.title'), big: true });
  const pill = h('span', { class: 'sw-pill' }, h('span', { class: 'sw-pill__dot' }), h('span', { class: 'sw-pill__text' }));
  header.el.firstChild.appendChild(pill);

  const main = h('span', { class: 'sw__main' });
  const tenth = h('span', { class: 'sw__tenths' });
  const digits = h('div', { class: 'sw__digits digits' }, main, tenths ? tenth : null);

  const lapCount = h('span', null);
  const lapList = h('ol', { class: 'laps__list digits' });
  const laps = h('section', { class: 'laps' },
    h('h2', { class: 'laps__head' }, h('span', null, t('stopwatch.laps')), lapCount),
    lapList);

  const hints = createHints([
    ['OK', t('hint.start')],
    ['▼', t('hint.lap')],
    [t('common.back').toUpperCase(), t('hint.back')],
    ['dot:green', t('hint.lap')],
    ['dot:red', t('hint.reset')],
  ]);
  hints.classList.add('sw__hints');
  const okHint = hints.firstChild.lastChild; // the "Start"/"Pause" text node

  const stage = h('div', { class: 'sw__body' }, digits, laps);
  const el = h('div', { class: 'sw', tabindex: '-1' }, header.el, stage, hints);
  const care = createScreenCare({ el, stage, hints, settings });

  // ---------- Rendering ----------

  function renderLaps() {
    if (state.laps.length === shownLaps) return;
    const added = state.laps.length > shownLaps && shownLaps !== -1;
    shownLaps = state.laps.length;
    setText(lapCount, state.laps.length ? String(state.laps.length) : '');
    while (lapList.firstChild) lapList.removeChild(lapList.firstChild);
    const all = sw.lapTimes(state);
    if (!all.length) {
      lapList.appendChild(h('li', { class: 'laps__empty' }, t('stopwatch.noLaps')));
      return;
    }
    const stats = sw.lapStats(state);
    all.slice(-SHOWN_LAPS).reverse().forEach((l, i) => {
      const kind = stats && l.n === stats.best ? 'best' : stats && l.n === stats.worst ? 'worst' : '';
      lapList.appendChild(h('li', { class: `lap${i === 0 ? ' is-latest' : ''}${i === 0 && added ? ' is-new' : ''}${kind ? ` lap--${kind}` : ''}` },
        h('span', { class: 'lap__name' }, t('stopwatch.lap', { n: l.n }),
          kind ? h('span', { class: 'lap__tag' }, t(`stopwatch.${kind}`)) : null),
        h('span', { class: 'lap__time' }, lapText(l.lapMs, tenths))));
    });
  }

  function render() {
    const f = formatStopwatch(sw.elapsed(state, clock));
    if (main.textContent !== f.main) {
      setText(main, f.main);
      main.style.fontSize = `${stopwatchDigitSize(f.main)}px`;
      tenth.style.fontSize = `${stopwatchDigitSize(f.main) / 2}px`;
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
        case 'down':
        case 'green':
          lap();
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
