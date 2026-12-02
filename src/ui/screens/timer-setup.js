// Timer setup (mockup "Set a timer"): quick picks on the left start a timer
// in one press; the custom wheel on the right sets any time up to 99:59:59.
//
// Keys: arrows move (on a wheel column ▲▼ change it), 0–9 type into the
// focused column, OK starts. The picture row from the mockup arrives with
// labels and icons in v1.1.

import { formatCountdown } from '../../core/format.js';
import { createWheel } from '../components/wheel.js';
import { h, setText } from '../dom.js';
import { icon } from '../icons.js';
import { createHeader, createHints } from './header.js';

const MIN = 60_000;
const DEFAULT_CUSTOM_MS = 10 * MIN;

/** "5 min", "1 hour", "1½ hours", "75 min". */
export function presetLabel(minutes, t) {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hrs = minutes / 60;
    return { n: String(hrs), unit: t(hrs === 1 ? 'setup.hour' : 'setup.hours') };
  }
  if (minutes > 60 && minutes % 60 === 30) return { n: `${Math.floor(minutes / 60)}½`, unit: t('setup.hours') };
  return { n: String(minutes), unit: t('setup.min') };
}

export function timerSetupScreen(ctx) {
  const { t, settings, router } = ctx;
  const header = createHeader(ctx, { title: t('setup.title'), big: true });

  const start = (durationMs) => {
    if (!(durationMs > 0)) {
      ctx.toast.show(t('setup.pickFirst'));
      return;
    }
    router.push('run', { durationMs });
  };

  const presets = settings.get('timer.presets').slice(0, 10);
  const picks = presets.map((m) => {
    const label = presetLabel(m, t);
    return h('button', { class: 'pick focusable', on: { click: () => start(m * MIN) } },
      label.n, ' ', h('span', { class: 'pick__unit' }, label.unit));
  });

  const recents = ctx.session.recents;
  const initial = settings.get('timer.rememberLast') && recents.length ? recents[0] : DEFAULT_CUSTOM_MS;
  const startLabel = h('span');
  const startBtn = h('button', { class: 'start focusable', on: { click: () => start(wheel.value) } },
    h('span', { class: 'start__icon', html: icon('play', 40) }), startLabel);
  const wheel = createWheel({ t, value: initial, onChange: (ms) => updateStart(ms) });

  function updateStart(ms) {
    setText(startLabel, ms > 0 ? t('setup.start', { time: formatCountdown(ms) }) : t('setup.startEmpty'));
  }
  updateStart(wheel.value);

  const el = h('div', { class: 'setup' },
    header.el,
    h('div', { class: 'setup__body' },
      h('section', { class: 'setup__picks' },
        h('h2', { class: 'setup__h2' }, t('setup.quick')),
        h('div', { class: 'picks' }, picks)),
      h('section', { class: 'setup__custom' },
        h('h2', { class: 'setup__h2' }, t('setup.custom')),
        h('div', { class: 'custom' }, wheel.el, startBtn))),
    createHints([
      ['▲ ▼', t('hint.change')],
      ['0–9', t('hint.type')],
      ['OK', t('hint.start')],
      [t('common.back').toUpperCase(), t('hint.home')],
    ]));

  return {
    el,
    // Start on the minutes column: most custom timers are minutes.
    focusFirst: () => wheel.columns[1].focus(),
    onShow: header.start,
    onHide: header.stop,
    onAction(action) {
      const focused = document.activeElement;
      if (wheel.handle(action, focused)) return true;
      if (action === 'ok' && wheel.columns.indexOf(focused) !== -1) {
        start(wheel.value);
        return true;
      }
      return false;
    },
  };
}
