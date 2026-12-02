// Until (REWRITE_PLAN §4.4): count down to a clock time. Laid out like
// "Set a timer": quick picks for the next half hours on the left (one press
// starts), a clock picker on the right. A time that has already passed today
// means tomorrow. The countdown runs on the normal timer screen.
//
// Keys: arrows move (▲▼ on a picker column change it), 0–9 type, OK starts.

import { formatClock, formatLength } from '../../core/format.js';
import { defaultTime, isTomorrow, quickTargets, untilTarget } from '../../core/until.js';
import { createClockPicker } from '../components/clock-picker.js';
import { h, setText } from '../dom.js';
import { icon } from '../icons.js';
import { createHeader, createHints } from './header.js';

const MIN = 60_000;

export function untilSetupScreen(ctx) {
  const { t, settings, router, clock } = ctx;
  const header = createHeader(ctx, { title: t('until.title'), big: true });
  const mode = settings.get('display.clock') === '24h' ? '24h' : '12h';
  const fmt = (ms) => formatClock(new Date(ms), mode);
  /** "in 1 hr 12 min" / "tomorrow, in 23 hr 50 min", rounded to the minute. */
  const inText = (target) => {
    const now = clock.epoch();
    const left = t('until.in', { time: formatLength(Math.max(MIN, Math.round((target - now) / MIN) * MIN)) });
    return isTomorrow(now, target) ? t('until.tomorrow', { left }) : left;
  };

  const start = (target) => {
    const ms = target - clock.epoch();
    if (!(ms > 0)) return;
    router.push('run', { durationMs: ms, until: true });
  };

  // Quick picks, refreshed every minute while the screen shows.
  let targets = quickTargets(clock.epoch());
  const chips = targets.map((_, i) => {
    const time = h('span', { class: 'upick__time digits' });
    const note = h('span', { class: 'upick__note' });
    const el = h('button', { class: 'upick focusable', on: { click: () => start(targets[i]) } }, time, note);
    return { el, time, note };
  });

  const picker = createClockPicker({ t, value: defaultTime(clock.epoch()), twelve: mode === '12h', onChange: () => renderPick() });
  const pickNote = h('p', { class: 'until__note' });
  const startLabel = h('span');
  const startBtn = h('button', { class: 'start focusable', on: { click: () => start(pickedTarget()) } },
    h('span', { class: 'start__icon', html: icon('play', 40) }), startLabel);

  function pickedTarget() {
    const v = picker.value;
    return untilTarget(clock.epoch(), v.h, v.m);
  }

  function renderPick() {
    const target = pickedTarget();
    setText(pickNote, inText(target));
    setText(startLabel, t('until.start', { time: fmt(target) }));
  }

  function renderChips() {
    chips.forEach((c, i) => {
      setText(c.time, fmt(targets[i]));
      setText(c.note, inText(targets[i]));
    });
  }

  let timer = null;
  function tick() {
    const fresh = quickTargets(clock.epoch());
    if (fresh[0] !== targets[0]) targets = fresh;
    renderChips();
    renderPick();
    const now = new Date(clock.epoch());
    timer = setTimeout(tick, MIN - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
  }

  renderChips();
  renderPick();

  const el = h('div', { class: 'setup until' },
    header.el,
    h('div', { class: 'setup__body' },
      h('section', { class: 'setup__picks' },
        h('h2', { class: 'setup__h2' }, t('until.quick')),
        h('div', { class: 'upicks' }, chips.map((c) => c.el))),
      h('section', { class: 'setup__custom' },
        h('h2', { class: 'setup__h2' }, t('until.pick')),
        h('div', { class: 'custom' }, picker.el, pickNote, startBtn))),
    createHints([
      ['▲ ▼', t('hint.change')],
      ['0–9', t('hint.type')],
      ['OK', t('hint.start')],
      [t('common.back').toUpperCase(), t('hint.home')],
    ]));

  return {
    el,
    focusFirst: () => chips[0].el.focus(),
    onShow() {
      header.start();
      clearTimeout(timer);
      tick();
    },
    onHide() {
      header.stop();
      clearTimeout(timer);
      timer = null;
    },
    onAction(action) {
      const focused = document.activeElement;
      if (picker.handle(action, focused)) return true;
      if (action === 'ok' && picker.columns.indexOf(focused) !== -1) {
        start(pickedTarget());
        return true;
      }
      return false;
    },
  };
}
