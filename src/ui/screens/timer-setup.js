// Timer setup (mockup "Set a timer"): quick picks on the left start a timer
// in one press; the custom wheel on the right sets any time up to 99:59:59.
//
// Keys: arrows move (on a wheel column ▲▼ change it), 0–9 type into the
// focused column, OK starts. Under the wheel, an optional picture (or a
// typed name) goes with the timer: shown while it runs and when it ends.
// ▶ on the seconds column moves down to the pictures; ▲ goes back.

import { formatCountdown } from '../../core/format.js';
import { createWheel } from '../components/wheel.js';
import { h, setText, toggleClass } from '../dom.js';
import { askText } from '../components/text-input.js';
import { icon } from '../icons.js';
import { recentMs, recentTag } from '../../core/recents.js';
import { MAX_TAG_LABEL } from '../../core/tag.js';
import { TIMER_PICS, picture, stepName } from '../pictures.js';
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
  let tag = null; // { pic, label? } or null

  const start = (durationMs) => {
    if (!(durationMs > 0)) {
      ctx.toast.show(t('setup.pickFirst'));
      return;
    }
    router.push('run', tag ? { durationMs, tag } : { durationMs });
  };

  const presets = settings.get('timer.presets').slice(0, 10);
  const picks = presets.map((m) => {
    const label = presetLabel(m, t);
    return h('button', { class: 'pick focusable', on: { click: () => start(m * MIN) } },
      label.n, ' ', h('span', { class: 'pick__unit' }, label.unit));
  });

  const recents = ctx.session.recents;
  const last = settings.get('timer.rememberLast') && recents.length ? recents[0] : null;
  const initial = last ? recentMs(last) : DEFAULT_CUSTOM_MS;
  const startLabel = h('span');
  const startBtn = h('button', { class: 'start focusable', on: { click: () => start(wheel.value) } },
    h('span', { class: 'start__icon', html: icon('play', 40) }), startLabel);
  const wheel = createWheel({ t, value: initial, onChange: (ms) => updateStart(ms) });

  function updateStart(ms) {
    setText(startLabel, ms > 0 ? t('setup.start', { time: formatCountdown(ms) }) : t('setup.startEmpty'));
  }
  updateStart(wheel.value);

  // ---------- Picture row ----------
  const tagName = h('span', { class: 'tagrow__name' });
  const noneBtn = h('button', { class: 'tagbtn tagbtn--none focusable', 'aria-label': t('setup.noPicture'), html: icon('none', 40, 2.4), on: { click: () => setTag(null) } });
  const picBtns = TIMER_PICS.map((id) =>
    h('button', { class: 'tagbtn focusable', 'aria-label': t(`pic.${id}`), html: picture(id, 84), on: { click: () => setTag({ pic: id }) } }));
  const typeBtn = h('button', { class: 'tagbtn tagbtn--type focusable', 'aria-label': t('setup.typeName'), html: icon('keyboard', 40), on: { click: () => typeName() } });
  const tagBtns = [noneBtn].concat(picBtns, [typeBtn]);

  function setTag(next) {
    tag = next;
    const on = !tag ? noneBtn : tag.label ? typeBtn : picBtns[TIMER_PICS.indexOf(tag.pic)];
    tagBtns.forEach((b) => toggleClass(b, 'is-on', b === on));
    setText(tagName, tag ? `· ${stepName(tag, t)}` : '');
  }
  setTag(last ? recentTag(last) : null); // "remember last" brings its picture too

  async function typeName() {
    const label = await askText(router, {
      t, title: t('text.timerTitle'), value: tag && tag.label, maxLength: MAX_TAG_LABEL, clearLabel: t('text.noName'),
    });
    if (label === null) return;
    // A typed name keeps the picture already chosen; otherwise a star.
    setTag(label ? { pic: tag ? tag.pic : 'star', label } : null);
  }

  const el = h('div', { class: 'setup' },
    header.el,
    h('div', { class: 'setup__body' },
      h('section', { class: 'setup__picks' },
        h('h2', { class: 'setup__h2' }, t('setup.quick')),
        h('div', { class: 'picks' }, picks)),
      h('section', { class: 'setup__custom' },
        h('h2', { class: 'setup__h2' }, t('setup.custom')),
        h('div', { class: 'custom' }, wheel.el,
          h('h3', { class: 'tagrow__title' }, t('setup.picture'), ' ',
            h('span', { class: 'tagrow__note' }, t('setup.pictureNote')), ' ', tagName),
          h('div', { class: 'tagrow' }, tagBtns),
          startBtn))),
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
      // The wheel keeps ▲▼ for itself: ▶ past the seconds steps down to the pictures.
      if (action === 'right' && focused === wheel.columns[wheel.columns.length - 1]) {
        (tagBtns.filter((b) => b.classList.contains('is-on'))[0] || noneBtn).focus();
        return true;
      }
      if (action === 'up' && tagBtns.indexOf(focused) !== -1) {
        wheel.columns[1].focus();
        return true;
      }
      if (action === 'ok' && wheel.columns.indexOf(focused) !== -1) {
        start(wheel.value);
        return true;
      }
      return false;
    },
  };
}
