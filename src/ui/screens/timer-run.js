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
// Routines run here too, one countdown per step (core/routine.js): a
// Now / Next strip shows where you are, Yellow skips to the next step, and
// with "When I press OK" each step ends on a "Time for …!" screen that
// waits for OK. The alarm and celebration come at the end of the routine.
//
// Until (count down to a clock time) is an ordinary countdown whose deadline
// is that time: it shows "until 4:30 PM", ends with "It's 4:30 PM!", and has
// no Again button.
//
// params: { durationMs } to start a new timer, { state } to resume one
// restored at launch, { routine } to start a routine, { run } to resume one;
// add { until: true } to durationMs / state for an Until countdown.

import * as cd from '../../core/countdown.js';
import { formatClock, formatCountdown, formatLength, formatOvertime, remainingSeconds } from '../../core/format.js';
import { addRecent } from '../../core/recents.js';
import * as rt from '../../core/routine.js';
import { createTicker } from '../../core/ticker.js';
import { watchVisibility } from '../../platform/lifecycle.js';
import { confirm } from '../components/dialog.js';
import { createConfetti } from '../components/confetti.js';
import { createBar, createBlocks, createFrame, createPie, createRing } from '../components/progress.js';
import { h, setDigits, setText, toggleClass } from '../dom.js';
import { icon } from '../icons.js';
import { cleanTag } from '../../core/tag.js';
import { picture, stepName } from '../pictures.js';
import { createHints, createWallClock } from './header.js';
import { routineName } from './routine-text.js';
import { createScreenCare } from './screen-care.js';

const MIN = 60_000;
const FINAL_MS = 10_000;
/** A timer found already finished (relaunch, resume) rings only if it ended this recently. */
export const RING_IF_ENDED_WITHIN_MS = MIN;

/** Ring digits shrink as the text gets longer (mockup sizes). */
export function ringDigitSize(text) {
  return text.length <= 2 ? 320 : text.length <= 5 ? 232 : 168;
}

/** Pie digits sit beside the disc, so they're a little smaller. */
export function pieDigitSize(text) {
  return text.length <= 2 ? 320 : text.length <= 5 ? 240 : 150;
}

/** Bar, Frame, Blocks and digits-only: bigger, and biggest in the final seconds. */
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
  const style = settings.get('progress.style');
  const fmt = settings.get('display.timeFormat');
  // Digits and progress share one colour phase. The final 10 seconds always
  // count as "almost done", so the coral digits and coral ring arrive together.
  const thresholds = {
    close: settings.get('progress.closeAt') / 100,
    almost: settings.get('progress.almostAt') / 100,
    almostMs: FINAL_MS,
  };

  let run = params.routine ? rt.start(params.routine, clock) : params.run || null;
  let state = run ? run.cd : params.state || cd.start(cd.create(params.durationMs), clock);
  const waiting = () => !!(run && run.waiting);
  const until = !run && !!params.until;
  /** A single timer's picture and name ("Park"), or null. */
  const tag = run || until ? null : cleanTag(params.tag);
  const clockMode = settings.get('display.clock') === '24h' ? '24h' : '12h';
  /** Until: the clock time it ends, "4:30 PM". */
  const targetText = () => formatClock(new Date(
    state.status === 'running' || state.status === 'finished' ? state.endAtEpoch : clock.epoch() + state.remainingMs), clockMode);
  /** Time's up (for a routine: its last step ended). */
  const ended = () => state.status === 'finished' && !waiting();
  let silenced = false;
  let lastRem = null;
  let shownPhase = 'calm';

  // ---------- DOM ----------
  const digits = h('span', { class: 'run__digits digits' });
  const ofTotal = h('span', { class: 'run__of digits' });
  const pausedPill = h('span', { class: 'pill pill--paused', html: `${icon('pause', 36)}<span>${t('timer.pausedCaps')}</span>` });
  const finalTag = h('span', { class: 'run__final' }, t('timer.final'));
  const makers = { ring: createRing, pie: createPie, bar: createBar, frame: createFrame, blocks: createBlocks };
  const visual = makers[style] ? makers[style]() : null;
  const digitSize = (text, final) => (style === 'ring' ? ringDigitSize(text) : style === 'pie' ? pieDigitSize(text) : barDigitSize(text, final));

  let live;
  if (style === 'ring') {
    live = h('div', { class: 'run__live run__live--ring' },
      h('div', { class: 'ring-wrap' }, visual.el,
        h('div', { class: 'ring-wrap__center' }, pausedPill, digits, ofTotal)));
  } else if (style === 'pie') {
    live = h('div', { class: 'run__live run__live--pie' },
      visual.el,
      h('div', { class: 'pie-side' }, pausedPill, digits, finalTag, ofTotal));
  } else {
    // Bar and Blocks sit under the digits; the Frame goes round the screen.
    live = h('div', { class: `run__live run__live--${style}` },
      style === 'frame' ? visual.el : null,
      h('div', { class: 'run__center' }, pausedPill, digits, finalTag, ofTotal),
      style === 'bar' || style === 'blocks' ? visual.el : null,
      style === 'bar' ? h('div', { class: 'bar__scale digits' }, h('span', null, '0'), h('span', { class: 'bar__total' })) : null);
  }

  const clockEl = h('span', { class: 'run__clock digits' });
  const wallClock = createWallClock(ctx, clockEl);
  const showClock = settings.get('display.clock') !== 'off';

  // Time's up view
  const alarmPill = h('div', { class: 'pill pill--alarm' });
  const overText = h('p', { class: 'done__over digits' });
  const againBtn = h('button', { class: 'done__again focusable', on: { click: () => again() } });
  const doneBtn = h('button', { class: 'done__done focusable', on: { click: () => done() } }, t('timer.done'));
  const confetti = settings.get('motion.celebrate') ? createConfetti() : null;
  const doneTitle = h('h1', { class: 'done__title' }, t(run ? 'run.allDone' : 'timer.timesUp'));
  if (until) againBtn.style.display = 'none'; // that time has passed
  const doneView = h('div', { class: `run__done${tag ? ' has-tag' : ''}` },
    confetti ? confetti.el : null,
    alarmPill,
    tag
      ? h('div', { class: 'done__badge done__badge--pic', html: picture(tag.pic, 240) })
      : h('div', { class: 'done__badge', html: icon(run ? 'check' : until ? 'until' : 'timer', 140, run ? 2.6 : 2) }),
    tag ? h('p', { class: 'done__name' }, stepName(tag, t)) : null,
    doneTitle,
    overText,
    h('div', { class: 'done__actions' }, againBtn, doneBtn));

  // Routine: Now / Next strip, and the view between steps.
  const nowPic = h('span');
  const nowName = h('span', { class: 'nn__name' });
  const nextPic = h('span');
  const nextName = h('span', { class: 'nn__name' });
  const nextBox = h('div', { class: 'nn nn--next' }, nextPic, h('span', { class: 'nn__text' }, h('span', { class: 'nn__k' }, t('run.next')), nextName));
  const nextArrow = h('span', { class: 'nn__arrow', html: icon('next', 40, 2.6) });
  const stepOf = h('span', { class: 'nn__of' });
  const nowNext = run ? h('div', { class: 'nownext' },
    h('div', { class: 'nn nn--now' }, nowPic, h('span', { class: 'nn__text' }, h('span', { class: 'nn__k' }, t('run.now')), nowName)),
    nextArrow, nextBox, stepOf) : null;
  // Single timer with a picture: just the Now pill, without "NOW".
  const tagStrip = tag ? h('div', { class: 'nownext run__tag' },
    h('div', { class: 'nn nn--now' }, h('span', { html: picture(tag.pic, 64) }),
      h('span', { class: 'nn__text' }, h('span', { class: 'nn__name' }, stepName(tag, t))))) : null;
  const waitPic = h('div', { class: 'wait__pic' });
  const waitTitle = h('h1', { class: 'wait__title' });
  const waitBtn = h('button', { class: 'done__again wait__btn focusable', on: { click: () => startNext() } });
  const waitView = run ? h('div', { class: 'run__wait' }, waitPic, waitTitle, h('div', { class: 'done__actions' }, waitBtn)) : null;

  const hints = createHints([
    ['OK', t('hint.pause')],
    ['▲ ▼', t('hint.plusMinus1')],
    ['◀ ▶', t('hint.plusMinus5')],
    run ? ['dot:yellow', t('hint.skip')] : null,
    [t('common.back').toUpperCase(), t('hint.stop')],
  ].filter(Boolean));
  hints.classList.add('run__hints');

  const stage = h('div', { class: 'run__stage' }, nowNext || tagStrip, live, waitView, doneView);
  // The screen itself holds focus while the timer runs (no buttons to focus).
  const el = h('div', { class: `run run--${style} tone-calm${run ? ' is-routine' : ''}`, tabindex: '-1' }, stage, showClock ? clockEl : null, hints);
  if (settings.get('progress.smooth')) el.classList.add('is-smooth');

  // ---------- Persistence & side effects ----------

  function persist() {
    if (run) {
      run = Object.assign({}, run, { cd: state });
      ctx.session.routine = state.status === 'idle' ? null : run;
      ctx.session.countdown = null;
    } else {
      ctx.session.countdown = state.status === 'idle' ? null : state;
      ctx.session.until = until && state.status !== 'idle';
      ctx.session.tag = state.status === 'idle' ? null : tag;
    }
    ctx.persist();
  }

  function syncAwake() {
    const want = settings.get('screen.keepAwake') && (state.status === 'running' || waiting() || (ended() && audio.alarmPlaying));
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

  /** A warning chime, and the same news on screen for anyone who missed it. */
  function warn(point) {
    const mins = Math.round(point / MIN);
    audio.cue(mins === 1 ? 'warning1' : 'warning');
    if (!router.layerOpen) ctx.toast.show(mins === 1 ? t('timer.oneMinLeft') : t('timer.minLeft', { n: mins }));
  }

  function cues(rem) {
    if (lastRem !== null && state.status === 'running') {
      for (const p of warningPoints(settings.get('sound.warnings'))) {
        if (lastRem > p && rem <= p && state.totalMs > p) warn(p);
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
    setDigits(digits, text);
    digits.style.fontSize = `${digitSize(text, final)}px`;
    setText(ofTotal, until ? t('until.until', { time: targetText() }) : t('timer.of', { total: formatCountdown(state.totalMs, fmt) }));
    toggleClass(el, 'is-paused', state.status === 'paused');
    toggleClass(el, 'is-final', final);
    if (phase !== shownPhase) {
      el.classList.remove(`tone-${shownPhase}`);
      el.classList.add(`tone-${phase}`);
      shownPhase = phase;
    }
    if (visual) visual.update(cd.progress(state, clock), phase, state.totalMs);
    if (style === 'bar') setText(el.querySelector('.bar__total'), formatCountdown(state.totalMs));
    cues(rem);
  }

  function renderDone() {
    const alarm = audio.alarmPlaying;
    alarmPill.innerHTML = `${icon('bell', 34, 2.4)}<span></span>`;
    setText(alarmPill.lastChild, alarm ? t('timer.alarmRinging') : t('timer.alarmQuiet'));
    toggleClass(alarmPill, 'is-quiet', !alarm);
    const over = cd.overtime(state, clock);
    setText(overText, settings.get('timer.overtime') ? t('timer.since', { over: formatOvertime(over) }) : '');
    setText(againBtn, run ? t('run.again') : t('timer.again', { time: formatCountdown(state.durationMs) }));
    if (until) setText(doneTitle, t('until.reached', { time: targetText() }));
  }

  function renderNowNext() {
    if (!run) return;
    const cur = rt.current(run);
    const up = rt.upcoming(run);
    nowPic.innerHTML = picture(cur.pic, 64);
    setText(nowName, stepName(cur, t));
    nextBox.style.display = up ? '' : 'none';
    nextArrow.style.display = up ? '' : 'none';
    if (up) {
      nextPic.innerHTML = picture(up.pic, 64);
      setText(nextName, stepName(up, t));
    }
    setText(stepOf, up ? t('run.stepOf', { n: run.index + 1, total: rt.stepCount(run.routine) }) : t('run.last'));
  }

  function renderWaiting() {
    const up = rt.upcoming(run);
    waitPic.innerHTML = picture(up.pic, 260);
    setText(waitTitle, t('run.timeFor', { name: stepName(up, t) }));
    waitBtn.innerHTML = `${icon('play', 40)}<span></span>`;
    setText(waitBtn.lastChild, `${t('run.start', { name: stepName(up, t) })} · ${formatLength(up.ms)}`);
  }

  function render() {
    toggleClass(el, 'is-done', ended());
    toggleClass(el, 'is-waiting', waiting());
    if (ended()) renderDone();
    else if (waiting()) renderWaiting();
    else renderLive();
  }

  // ---------- Ticking ----------

  function onTick() {
    const before = { status: state.status, index: run && run.index, waiting: waiting() };
    state = cd.update(state, clock);
    settle(before);
  }

  /** After the countdown moved on: next step, waiting, or the end. */
  function settle(before) {
    if (run) {
      run = rt.update(Object.assign({}, run, { cd: state }), clock);
      state = run.cd;
      if (rt.isDone(run) && before.status === 'running') finish();
      else if (run.index !== before.index) stepStarted(true);
      else if (run.waiting && !before.waiting) stepEnded();
      else render();
    } else if (before.status === 'running' && state.status === 'finished') finish();
    else render();
  }

  function chime() {
    if (run.routine.chime) audio.cue('transition');
  }

  /** A new step is running (automatically, by OK, or skipped to). */
  function stepStarted(withChime) {
    if (withChime) chime();
    lastRem = null;
    persist();
    syncAwake();
    renderNowNext();
    render();
    if (!router.layerOpen) el.focus();
    ticker.kick();
  }

  /** "When I press OK": the step ended; wait for OK. */
  function stepEnded() {
    chime();
    persist();
    syncAwake();
    render();
    if (!router.layerOpen) waitBtn.focus();
  }

  function startNext() {
    run = rt.next(Object.assign({}, run, { cd: state }), clock);
    state = run.cd;
    stepStarted(false);
  }

  function skipStep() {
    const before = { status: state.status, index: run.index, waiting: waiting() };
    run = rt.skip(Object.assign({}, run, { cd: state }), clock);
    state = run.cd;
    if (rt.isDone(run)) finish();
    else if (run.index !== before.index) stepStarted(true);
  }

  /** The deadline passed: ring (unless it ended long ago), show Time's up, focus Again. */
  function finish() {
    persist();
    if (cd.overtime(state, clock) < RING_IF_ENDED_WITHIN_MS) ring();
    else silenced = true;
    syncAwake();
    render(); // shows the Time's up view, so its buttons can take focus
    if (confetti) confetti.play(settings.get('motion.level'));
    if (!router.layerOpen) (until ? doneBtn : againBtn).focus();
  }

  const ticker = createTicker({ nextDelay: () => (waiting() ? null : cd.nextChangeIn(state, clock)), onTick, env: ctx.tickerEnv, slack: ctx.tickerSlack });

  function change(next) {
    if (next === state) return;
    state = next;
    if (run) run = Object.assign({}, run, { cd: state });
    persist();
    syncAwake();
    ticker.kick();
  }

  // ---------- Actions ----------

  async function askStop() {
    const choice = await confirm(router, {
      icon: 'stop',
      tone: 'danger',
      title: t(run ? 'run.stopTitle' : until ? 'until.stopTitle' : 'timer.stopTitle'),
      body: run
        ? t('run.stopBody', { left: formatCountdown(cd.remaining(state, clock), fmt), name: routineName(run.routine, t) })
        : until
          ? t('until.stopBody', { left: formatCountdown(cd.remaining(state, clock), fmt), time: targetText() })
          : t('timer.stopBody', { left: formatCountdown(cd.remaining(state, clock), fmt) }),
      actions: [
        { label: t('timer.keepGoing'), value: 'keep', kind: 'primary' },
        { label: t(run ? 'run.stop' : 'timer.stop'), value: 'stop', kind: 'danger' },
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
    if (confetti) confetti.stop();
    if (run) {
      run = rt.restart(run, clock);
      state = run.cd;
      stepStarted(false);
      return;
    }
    change(cd.restart(state, clock));
    remember();
  }

  function done() {
    silence();
    leave();
  }

  function remember() {
    ctx.session.recents = addRecent(ctx.session.recents, state.durationMs, tag);
    ctx.persist();
  }

  // ---------- Hints fade, burn-in drift and dim ----------

  const care = createScreenCare({ el, stage, hints, settings });

  // ---------- Lifecycle ----------

  const unwatch = watchVisibility({
    onHide() {
      ticker.stop();
      state = cd.anchor(state, clock);
      persist();
    },
    onShow() {
      const before = { status: state.status, index: run && run.index, waiting: waiting() };
      state = cd.resync(state, clock);
      settle(before);
      ticker.kick();
    },
  });

  if (params.durationMs && !until) remember();
  persist();
  renderNowNext();
  if (ended()) {
    // Restored at launch after it ended.
    if (cd.overtime(state, clock) < RING_IF_ENDED_WITHIN_MS) ring();
    else silenced = true;
  }
  render(); // before focusFirst(), so the right view (and its buttons) is showing

  return {
    el,
    focusFirst() {
      if (ended()) (until ? doneBtn : againBtn).focus();
      else if (waiting()) waitBtn.focus();
      else el.focus();
    },
    onShow() {
      ticker.start();
      wallClock.start();
      care.start();
      syncAwake();
    },
    onHide() {
      ticker.stop();
      wallClock.stop();
      care.stop();
    },
    destroy() {
      unwatch();
      if (confetti) confetti.stop();
      audio.stopAlarm();
      ctx.saver.keepAwake(false);
    },
    onAction(action) {
      care.wake();
      if (waiting()) {
        if (action === 'ok' || action === 'playpause' || action === 'play' || action === 'yellow') startNext();
        else if (action === 'back' || action === 'stop' || action === 'red') askStop();
        return true;
      }
      if (ended()) {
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
          (action === 'left' && !until ? againBtn : doneBtn).focus();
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
        case 'yellow':
          if (run) skipStep();
          break;
        default:
          break; // digits, colours: nothing while running
      }
      return true;
    },
  };
}
