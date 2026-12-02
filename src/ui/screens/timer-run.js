// Running timer (mockups "Running — Ring", "Running — Bar", "Paused",
// "Time's up"). One screen covers running, paused and time's up, so the
// timer state machine (core/countdown.js) stays the single source of truth.
//
// Keys while running or paused (REWRITE_PLAN §8):
//   OK / Play-Pause    pause or resume        ▲ ▼ / Green   ±1 min (Green: +1)
//   ▶ ◀ / CH+ CH−      ±5 min                 Back / Stop / Red   "Stop the timer?"
// Time's up:
//   the first key only silences the alarm, so a kid mashing buttons can't
//   leave by accident. Then OK picks Again / Done; Back is Done.
//
// params: { durationMs } to start a new timer, or { state } to resume one
// restored at launch.

import * as cd from '../../core/countdown.js';
import { formatCountdown, formatOvertime, remainingSeconds } from '../../core/format.js';
import { addRecent } from '../../core/recents.js';
import { createTicker } from '../../core/ticker.js';
import { watchVisibility } from '../../platform/lifecycle.js';
import { confirm } from '../components/dialog.js';
import { createBar, createRing } from '../components/progress.js';
import { h, setText, toggleClass } from '../dom.js';
import { icon } from '../icons.js';
import { createHints, createWallClock } from './header.js';

const MIN = 60_000;
const HINTS_FADE_MS = 5000;
const FINAL_MS = 10_000;
const DRIFT_MS = 60_000;
const DIM_AFTER_MS = 30 * MIN;
/** A timer found already finished (relaunch, resume) rings only if it ended this recently. */
export const RING_IF_ENDED_WITHIN_MS = MIN;

/** Ring digits shrink as the text gets longer (mockup sizes). */
export function ringDigitSize(text) {
  return text.length <= 2 ? 320 : text.length <= 5 ? 232 : 168;
}

/** Bar digits are bigger, and biggest in the final seconds. */
export function barDigitSize(text, final) {
  if (final) return 600;
  return text.length <= 2 ? 520 : text.length <= 5 ? 440 : 300;
}

/** Warning thresholds (ms before the end) for the sound.warnings setting. */
export function warningPoints(setting) {
  return { off: [], 1: [MIN], 5: [5 * MIN], '5+1': [5 * MIN, MIN] }[setting] || [];
}

export function timerRunScreen(ctx, params) {
  const { t, settings, router, clock, audio } = ctx;
  const style = settings.get('progress.style') === 'bar' ? 'bar' : settings.get('progress.style') === 'none' ? 'none' : 'ring';
  const fmt = settings.get('display.timeFormat');
  // Digits and progress share one colour phase. The final 10 seconds always
  // count as "almost done", so the coral digits and coral ring arrive together.
  const thresholds = {
    close: settings.get('progress.closeAt') / 100,
    almost: settings.get('progress.almostAt') / 100,
    almostMs: FINAL_MS,
  };

  let state = params.state || cd.start(cd.create(params.durationMs), clock);
  let silenced = false;
  let lastRem = null;
  let shownPhase = 'calm';

  // ---------- DOM ----------
  const digits = h('span', { class: 'run__digits digits' });
  const ofTotal = h('span', { class: 'run__of digits' });
  const pausedPill = h('span', { class: 'pill pill--paused', html: `${icon('pause', 36)}<span>${t('timer.pausedCaps')}</span>` });
  const finalTag = h('span', { class: 'run__final' }, t('timer.final'));
  const visual = style === 'ring' ? createRing() : style === 'bar' ? createBar() : null;

  let live;
  if (style === 'ring') {
    live = h('div', { class: 'run__live run__live--ring' },
      h('div', { class: 'ring-wrap' }, visual.el,
        h('div', { class: 'ring-wrap__center' }, pausedPill, digits, ofTotal)));
  } else {
    live = h('div', { class: `run__live run__live--${style}` },
      h('div', { class: 'run__center' }, pausedPill, digits, finalTag, ofTotal),
      visual ? visual.el : null,
      visual ? h('div', { class: 'bar__scale digits' }, h('span', null, '0'), h('span', { class: 'bar__total' })) : null);
  }

  const clockEl = h('span', { class: 'run__clock digits' });
  const wallClock = createWallClock(ctx, clockEl);
  const showClock = settings.get('display.clock') !== 'off';

  // Time's up view
  const alarmPill = h('div', { class: 'pill pill--alarm' });
  const overText = h('p', { class: 'done__over digits' });
  const againBtn = h('button', { class: 'done__again focusable', on: { click: () => again() } });
  const doneBtn = h('button', { class: 'done__done focusable', on: { click: () => done() } }, t('timer.done'));
  const confetti = h('div', { class: 'confetti', 'aria-hidden': 'true' },
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => h('span', { class: `confetti__bit confetti__bit--${i}` })));
  const doneView = h('div', { class: 'run__done' },
    settings.get('motion.celebrate') ? confetti : null,
    alarmPill,
    h('div', { class: 'done__badge', html: icon('timer', 140, 2) }),
    h('h1', { class: 'done__title' }, t('timer.timesUp')),
    overText,
    h('div', { class: 'done__actions' }, againBtn, doneBtn));

  const hints = createHints([
    ['OK', t('hint.pause')],
    ['▲ ▼', t('hint.plusMinus1')],
    ['◀ ▶', t('hint.plusMinus5')],
    [t('common.back').toUpperCase(), t('hint.stop')],
  ]);
  hints.classList.add('run__hints');

  const stage = h('div', { class: 'run__stage' }, live, doneView);
  // The screen itself holds focus while the timer runs (no buttons to focus).
  const el = h('div', { class: `run run--${style} tone-calm`, tabindex: '-1' }, stage, showClock ? clockEl : null, hints);
  if (settings.get('progress.smooth')) el.classList.add('is-smooth');

  // ---------- Persistence & side effects ----------

  function persist() {
    ctx.session.countdown = state.status === 'idle' ? null : state;
    ctx.persist();
  }

  function syncAwake() {
    const want = settings.get('screen.keepAwake') && (state.status === 'running' || (state.status === 'finished' && audio.alarmPlaying));
    ctx.saver.keepAwake(!!want);
  }

  function ring() {
    silenced = false;
    audio.startAlarm(settings.get('sound.alarm'), {
      fadeIn: settings.get('sound.fadeIn'),
      autoStopSec: settings.get('sound.autoStopSec'),
      onAutoStop: () => {
        render();
        syncAwake();
      },
    });
  }

  function silence() {
    audio.stopAlarm();
    silenced = true;
    syncAwake();
  }

  // ---------- Rendering ----------

  function cues(rem) {
    if (lastRem !== null && state.status === 'running') {
      for (const p of warningPoints(settings.get('sound.warnings'))) {
        if (lastRem > p && rem <= p && state.totalMs > p) audio.cue('warning');
      }
      const before = remainingSeconds(lastRem);
      const now = remainingSeconds(rem);
      if (settings.get('sound.lastTenTick') && now !== before && now > 0 && now <= 10) audio.cue('tick');
    }
    lastRem = rem;
  }

  function renderLive() {
    const rem = cd.remaining(state, clock);
    const text = formatCountdown(rem, fmt);
    const final = state.status === 'running' && rem > 0 && rem <= FINAL_MS;
    const phase = settings.get('progress.colorPhases') ? cd.phase(state, clock, thresholds) : 'calm';
    setText(digits, text);
    digits.style.fontSize = `${style === 'ring' ? ringDigitSize(text) : barDigitSize(text, final)}px`;
    setText(ofTotal, t('timer.of', { total: formatCountdown(state.totalMs, fmt) }));
    toggleClass(el, 'is-paused', state.status === 'paused');
    toggleClass(el, 'is-final', final);
    if (phase !== shownPhase) {
      el.classList.remove(`tone-${shownPhase}`);
      el.classList.add(`tone-${phase}`);
      shownPhase = phase;
    }
    if (visual) visual.update(cd.progress(state, clock), phase);
    if (style !== 'ring') {
      const total = el.querySelector('.bar__total');
      if (total) setText(total, formatCountdown(state.totalMs));
    }
    cues(rem);
  }

  function renderDone() {
    const alarm = audio.alarmPlaying;
    alarmPill.innerHTML = `${icon('bell', 34, 2.4)}<span></span>`;
    setText(alarmPill.lastChild, alarm ? t('timer.alarmRinging') : t('timer.alarmQuiet'));
    toggleClass(alarmPill, 'is-quiet', !alarm);
    const over = cd.overtime(state, clock);
    setText(overText, settings.get('timer.overtime') ? t('timer.since', { over: formatOvertime(over) }) : '');
    setText(againBtn, t('timer.again', { time: formatCountdown(state.durationMs) }));
  }

  function render() {
    const finished = state.status === 'finished';
    toggleClass(el, 'is-done', finished);
    if (finished) renderDone();
    else renderLive();
  }

  // ---------- Ticking ----------

  function onTick() {
    const before = state.status;
    state = cd.update(state, clock);
    if (before === 'running' && state.status === 'finished') finish();
    else render();
  }

  /** The deadline passed: ring (unless it ended long ago), show Time's up, focus Again. */
  function finish() {
    persist();
    if (cd.overtime(state, clock) < RING_IF_ENDED_WITHIN_MS) ring();
    else silenced = true;
    syncAwake();
    render(); // shows the Time's up view, so its buttons can take focus
    if (!router.layerOpen) againBtn.focus();
  }

  const ticker = createTicker({ nextDelay: () => cd.nextChangeIn(state, clock), onTick, env: ctx.tickerEnv, slack: ctx.tickerSlack });

  function change(next) {
    if (next === state) return;
    state = next;
    persist();
    syncAwake();
    ticker.kick();
  }

  // ---------- Actions ----------

  async function askStop() {
    const choice = await confirm(router, {
      icon: 'stop',
      tone: 'danger',
      title: t('timer.stopTitle'),
      body: t('timer.stopBody', { left: formatCountdown(cd.remaining(state, clock), fmt) }),
      actions: [
        { label: t('timer.keepGoing'), value: 'keep', kind: 'primary' },
        { label: t('timer.stop'), value: 'stop', kind: 'danger' },
      ],
    });
    if (choice === 'stop') leave();
  }

  function leave() {
    state = cd.reset(state);
    persist();
    router.back();
  }

  function again() {
    silence();
    change(cd.restart(state, clock));
    remember();
  }

  function done() {
    silence();
    leave();
  }

  function remember() {
    ctx.session.recents = addRecent(ctx.session.recents, state.durationMs);
    ctx.persist();
  }

  // ---------- Hints fade, burn-in drift and dim ----------

  let hintsTimer = null;
  let driftTimer = null;
  let dimTimer = null;
  let driftStep = 0;
  const DRIFT = [[0, 0], [8, 4], [0, 8], [-8, 4], [-8, -4], [0, -8], [8, -4]];

  function wake() {
    hints.classList.remove('is-faded');
    el.classList.remove('is-dim');
    clearTimeout(hintsTimer);
    hintsTimer = setTimeout(() => hints.classList.add('is-faded'), HINTS_FADE_MS);
    if (settings.get('screen.burnIn')) {
      clearTimeout(dimTimer);
      dimTimer = setTimeout(() => el.classList.add('is-dim'), DIM_AFTER_MS);
    }
  }

  function drift() {
    driftStep = (driftStep + 1) % DRIFT.length;
    stage.style.transform = `translate(${DRIFT[driftStep][0]}px, ${DRIFT[driftStep][1]}px)`;
    driftTimer = setTimeout(drift, DRIFT_MS);
  }

  // ---------- Lifecycle ----------

  const unwatch = watchVisibility({
    onHide() {
      ticker.stop();
      state = cd.anchor(state, clock);
      persist();
    },
    onShow() {
      const before = state.status;
      state = cd.resync(state, clock);
      if (before === 'running' && state.status === 'finished') finish();
      ticker.kick();
    },
  });

  if (params.durationMs) remember();
  persist();
  if (state.status === 'finished') {
    // Restored at launch after it ended.
    if (cd.overtime(state, clock) < RING_IF_ENDED_WITHIN_MS) ring();
    else silenced = true;
  }
  render(); // before focusFirst(), so the right view (and its buttons) is showing

  return {
    el,
    focusFirst() {
      if (state.status === 'finished') againBtn.focus();
      else el.focus();
    },
    onShow() {
      ticker.start();
      wallClock.start();
      wake();
      syncAwake();
      if (settings.get('screen.burnIn')) driftTimer = setTimeout(drift, DRIFT_MS);
    },
    onHide() {
      ticker.stop();
      wallClock.stop();
      clearTimeout(hintsTimer);
      clearTimeout(driftTimer);
      clearTimeout(dimTimer);
    },
    destroy() {
      unwatch();
      audio.stopAlarm();
      ctx.saver.keepAwake(false);
    },
    onAction(action) {
      wake();
      if (state.status === 'finished') {
        if (audio.alarmPlaying && !silenced) {
          silence();
          render();
          return true;
        }
        if (action === 'back') {
          done();
          return true;
        }
        if (action === 'left' || action === 'right') {
          (action === 'left' ? againBtn : doneBtn).focus();
          return true;
        }
        return false; // OK presses the focused button
      }
      switch (action) {
        case 'ok':
        case 'playpause':
          change(cd.toggle(state, clock));
          break;
        case 'play':
          change(cd.start(state, clock));
          break;
        case 'pause':
          change(cd.pause(state, clock));
          break;
        case 'up':
        case 'green':
          change(cd.adjust(state, MIN, clock));
          break;
        case 'down':
          change(cd.adjust(state, -MIN, clock));
          break;
        case 'right':
        case 'chup':
          change(cd.adjust(state, 5 * MIN, clock));
          break;
        case 'left':
        case 'chdown':
          change(cd.adjust(state, -5 * MIN, clock));
          break;
        case 'back':
        case 'stop':
        case 'red':
          askStop();
          break;
        default:
          break; // digits, colours: nothing while running
      }
      return true;
    },
  };
}
