// Quick picks editor (Settings → Timer → Quick picks). No typing: each
// row's ◀▶ steps through sensible durations, OK on a row offers to remove
// it, and the two buttons add one or restore the defaults. Saved on every
// change; the list stays sorted.

import { DEFAULT_PRESETS, MAX_PRESETS } from '../../services/settings.js';
import { confirm } from '../components/dialog.js';
import { h, setText } from '../dom.js';
import { createHeader, createHints } from './header.js';
import { presetLabel } from './timer-setup.js';

/** The durations a quick pick can step through, in minutes. */
export const STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180, 240, 300, 360, 480];

/** The next step from `value` in `dir`, skipping minutes already in the list. */
export function stepPreset(list, value, dir) {
  const i = STEPS.indexOf(value);
  for (let j = i + dir; j >= 0 && j < STEPS.length; j += dir) {
    if (list.indexOf(STEPS[j]) === -1) return STEPS[j];
  }
  return undefined;
}

/** A value to add: the smallest step not yet used. */
export function nextNewPreset(list) {
  for (const m of STEPS) if (list.indexOf(m) === -1) return m;
  return undefined;
}

export function presetsScreen(ctx) {
  const { t, settings, router } = ctx;
  const header = createHeader(ctx, { title: t('presets.title'), big: true });
  const list = h('div', { class: 'presets__list' });
  const addBtn = h('button', { class: 'presets__btn focusable', on: { click: add } }, t('presets.add'));
  const resetBtn = h('button', { class: 'presets__btn focusable', on: { click: restore } }, t('presets.defaults'));
  let rows = []; // [{ minutes, el }]

  const label = (m) => {
    const l = presetLabel(m, t);
    return `${l.n} ${l.unit}`;
  };

  function render(focusMinutes) {
    const values = settings.get('timer.presets');
    while (list.firstChild) list.removeChild(list.firstChild);
    rows = values.map((m) => {
      const val = h('span', { class: 'row__val' });
      setText(val, label(m));
      const el = h('div', { class: 'row row--preset focusable', tabindex: '-1' },
        h('span', { class: 'row__value' },
          h('span', { class: `row__arrow${stepPreset(values, m, -1) === undefined ? ' is-off' : ''}` }, '◀'),
          val,
          h('span', { class: `row__arrow${stepPreset(values, m, 1) === undefined ? ' is-off' : ''}` }, '▶')));
      list.appendChild(el);
      return { minutes: m, el };
    });
    addBtn.disabled = values.length >= MAX_PRESETS;
    router.invalidateFocus();
    if (focusMinutes !== undefined) {
      const r = rows.filter((x) => x.minutes === focusMinutes)[0];
      (r ? r.el : rows[0].el).focus();
    }
  }

  function save(values, focusMinutes) {
    settings.set('timer.presets', values.slice().sort((a, b) => a - b));
    render(focusMinutes);
  }

  function step(r, dir) {
    const values = settings.get('timer.presets');
    const next = stepPreset(values, r.minutes, dir);
    if (next === undefined) return;
    save(values.map((m) => (m === r.minutes ? next : m)), next);
  }

  function add() {
    const values = settings.get('timer.presets');
    if (values.length >= MAX_PRESETS) {
      ctx.toast.show(t('presets.full'));
      return;
    }
    const m = nextNewPreset(values);
    save(values.concat(m), m);
  }

  async function remove(r) {
    const values = settings.get('timer.presets');
    if (values.length <= 1) {
      ctx.toast.show(t('presets.lastOne'));
      return;
    }
    const choice = await confirm(router, {
      title: t('presets.removeTitle', { label: label(r.minutes) }),
      actions: [
        { label: t('common.cancel'), value: null, kind: 'primary' },
        { label: t('presets.remove'), value: 'remove', kind: 'danger' },
      ],
    });
    if (choice !== 'remove') return;
    const i = values.indexOf(r.minutes);
    const rest = values.filter((m) => m !== r.minutes);
    save(rest, rest[Math.min(i, rest.length - 1)]);
    ctx.toast.show(t('presets.removed', { label: label(r.minutes) }));
  }

  function restore() {
    save(DEFAULT_PRESETS);
    ctx.toast.show(t('presets.restored'));
    addBtn.focus();
  }

  render();

  const el = h('div', { class: 'presets' },
    header.el,
    h('p', { class: 'presets__intro' }, t('presets.intro')),
    h('div', { class: 'presets__body' }, list, h('div', { class: 'presets__side' }, addBtn, resetBtn)),
    createHints([
      ['◀ ▶', t('hint.change')],
      ['OK', t('hint.remove')],
      [t('common.back').toUpperCase(), t('hint.back')],
    ]));

  return {
    el,
    focusFirst: () => rows[0].el.focus(),
    onShow: header.start,
    onHide: header.stop,
    onAction(action) {
      const r = rows.filter((x) => x.el === document.activeElement)[0];
      const i = rows.indexOf(r);
      if (r) {
        if (action === 'left' || action === 'right') step(r, action === 'right' ? 1 : -1);
        else if (action === 'ok') remove(r);
        else if (action === 'up' && i > 0) rows[i - 1].el.focus();
        else if (action === 'down' && i < rows.length - 1) rows[i + 1].el.focus();
        else if (action === 'down' || action === 'up') (action === 'down' ? (addBtn.disabled ? resetBtn : addBtn) : r.el).focus();
        else return false;
        return true;
      }
      const side = [addBtn, resetBtn].filter((b) => !b.disabled);
      const k = side.indexOf(document.activeElement);
      if (k !== -1 && (action === 'up' || action === 'down')) {
        const j = k + (action === 'down' ? 1 : -1);
        if (j >= 0 && j < side.length) side[j].focus();
        else if (j < 0) rows[rows.length - 1].el.focus();
        return true;
      }
      if (k !== -1 && action === 'left') {
        rows[0].el.focus();
        return true;
      }
      return false;
    },
  };
}

/** About (Settings → General → About): version, privacy, licences. */
export function aboutScreen(ctx) {
  const { t } = ctx;
  const header = createHeader(ctx, { title: t('about.title'), big: true });
  const el = h('div', { class: 'about' },
    header.el,
    h('div', { class: 'about__body' },
      h('p', { class: 'about__lead' }, t('about.version', { v: ctx.version })),
      h('p', null, t('about.privacy')),
      h('p', null, t('about.fonts')),
      h('p', null, t('about.sounds'))),
    createHints([[t('common.back').toUpperCase(), t('hint.back')]]));
  return { el, onShow: header.start, onHide: header.stop };
}
