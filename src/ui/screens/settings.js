// Settings (mockup "Settings"): section list on the left, rows on the right.
// Every change applies and saves instantly.
//
// Keys:
//   section list  ▲▼ pick a section (shown right away) · ▶ or OK enter its rows · Back leaves
//   rows          ▲▼ move · ◀▶ change the value · OK flips a switch / runs an action
//                 Back returns to the section list
//
// Phase 3 builds every row generically from settings-model.js. Phase 5 adds
// the special widgets (progress-style cards, live previews, preset editor).

import { confirm } from '../components/dialog.js';
import { h, setText, toggleClass } from '../dom.js';
import { icon } from '../icons.js';
import { createHeader, createHints } from './header.js';
import { stylePreview } from '../components/style-previews.js';
import { presetsSummary, rowLabel, SECTIONS, stepValue, valueLabel, wraps } from './settings-model.js';

export function settingsScreen(ctx) {
  const { t, settings, router } = ctx;
  const header = createHeader(ctx, { title: t('settings.title'), big: true });

  let sectionIndex = 0;
  let inRows = false;
  let rowEls = []; // [{ row, el, update() }]

  const navItems = SECTIONS.map((s, i) =>
    h('button', { class: 'nav__item focusable', on: { click: () => enterRows(i) } }, t(`section.${s.id}`)));
  const pane = h('section', { class: 'pane' });

  function buildRow(row) {
    const label = h('span', { class: 'row__label' }, rowLabel(row, t));
    const text = h('span', { class: 'row__text' }, label, row.note ? h('span', { class: 'row__note' }, t(row.note)) : null);
    let value;
    let update = () => {};

    if (row.kind === 'choice') {
      const left = h('span', { class: 'row__arrow' }, '◀');
      const right = h('span', { class: 'row__arrow' }, '▶');
      const val = h('span', { class: 'row__val' });
      // Live previews: the accent's colour, the digits in the chosen font.
      const preview = row.key === 'display.accent' ? h('span', { class: 'swatch' })
        : row.key === 'display.font' ? h('span', { class: 'font-sample digits' }, '12', h('span', { class: 'colon' }, ':'), '30') : null;
      value = h('span', { class: 'row__value' }, preview, left, val, right);
      const wrap = wraps(row);
      update = () => {
        const v = settings.get(row.key);
        setText(val, valueLabel(row.key, v, t));
        toggleClass(left, 'is-off', stepValue(row.values, v, -1, wrap) === undefined);
        toggleClass(right, 'is-off', stepValue(row.values, v, 1, wrap) === undefined);
      };
    } else if (row.kind === 'toggle') {
      value = h('span', { class: 'switch', role: 'switch' }, h('span', { class: 'switch__knob' }));
      update = () => {
        const on = settings.get(row.key);
        toggleClass(value, 'is-on', on);
        value.setAttribute('aria-checked', String(on));
      };
    } else if (row.kind === 'cards') {
      return buildCards(row, label);
    } else if (row.kind === 'link') {
      const summary = h('span', { class: 'row__val row__val--muted' });
      value = h('span', { class: 'row__value' }, summary, h('span', { class: 'row__arrow' }, '▶'));
      update = () => setText(summary, row.key === 'presets'
        ? presetsSummary(settings.get('timer.presets'))
        : t('settings.version', { v: ctx.version }));
    } else {
      value = null;
    }

    const el = h('div', { class: 'row focusable', tabindex: '-1' }, text, value);
    update();
    return { row, el, update };
  }

  // Progress style: a strip of picture cards; ◀▶ pick one, the line under
  // the cards says what it's good for.
  function buildCards(row, label) {
    const cards = row.values.map((v) => h('span', { class: 'card', data: { value: v } },
      h('span', { class: 'card__check', html: icon('check', 22, 3.4) }),
      h('span', { class: 'card__pic', html: stylePreview(v) }),
      h('span', { class: 'card__name' }, valueLabel(row.key, v, t))));
    const note = h('span', { class: 'cards__note' });
    const el = h('div', { class: 'row row--cards focusable', tabindex: '-1' },
      label, h('span', { class: 'cards' }, cards), note);
    const update = () => {
      const v = settings.get(row.key);
      cards.forEach((c) => toggleClass(c, 'is-on', c.getAttribute('data-value') === v));
      setText(note, t(`set.progress.style.${v}.note`));
    };
    update();
    return { row, el, update };
  }

  function showSection(i) {
    sectionIndex = i;
    navItems.forEach((n, j) => toggleClass(n, 'is-current', j === i));
    while (pane.firstChild) pane.removeChild(pane.firstChild);
    rowEls = SECTIONS[i].rows.map(buildRow);
    rowEls.forEach((r) => pane.appendChild(r.el));
  }

  function enterRows(i) {
    if (i !== sectionIndex) showSection(i);
    inRows = true;
    rowEls[0].el.focus();
  }

  function leaveRows() {
    inRows = false;
    navItems[sectionIndex].focus();
  }

  function focusedRow() {
    return rowEls.filter((r) => r.el === document.activeElement)[0] || null;
  }

  function change(r, dir) {
    const { row } = r;
    if (row.kind === 'toggle') {
      const want = dir === 0 ? !settings.get(row.key) : dir > 0;
      settings.set(row.key, want);
    } else if (row.kind === 'choice' || row.kind === 'cards') {
      const next = stepValue(row.values, settings.get(row.key), dir, wraps(row));
      if (next === undefined) return;
      if (!settings.set(row.key, next) && row.key === 'progress.almostAt') ctx.toast.show(t('settings.almostTooHigh'));
    }
    r.update();
  }

  async function runAction(row) {
    if (row.key !== 'reset') return;
    const choice = await confirm(router, {
      icon: 'reset',
      title: t('settings.resetTitle'),
      body: t('settings.resetBody'),
      actions: [
        { label: t('common.cancel'), value: null, kind: 'primary' },
        { label: t('settings.resetConfirm'), value: 'reset', kind: 'danger' },
      ],
    });
    if (choice === 'reset') {
      settings.reset();
      rowEls.forEach((r) => r.update());
      ctx.toast.show(t('settings.resetDone'));
    }
  }

  // Sound rows preview what they change.
  const unsubscribe = settings.subscribe((changes) => {
    if ('sound.alarm' in changes) ctx.audio.play(changes['sound.alarm']);
    if ('sound.warnings' in changes && changes['sound.warnings'] !== 'off') {
      ctx.audio.cue(changes['sound.warnings'] === '1' ? 'warning1' : 'warning');
    }
    if ('sound.volume' in changes) {
      ctx.audio.setVolume(changes['sound.volume']);
      ctx.audio.cue('warning');
    }
  });

  showSection(0);

  const el = h('div', { class: 'settings' },
    header.el,
    h('div', { class: 'settings__body' }, h('nav', { class: 'nav' }, navItems), pane),
    createHints([
      ['◀ ▶', t('hint.change')],
      ['OK', t('hint.select')],
      [t('common.back').toUpperCase(), t('hint.sections')],
    ]));

  return {
    el,
    focusFirst: () => navItems[0].focus(),
    onShow() {
      rowEls.forEach((r) => r.update()); // e.g. back from the Quick picks editor
      header.start();
    },
    onHide() {
      header.stop();
      if (ctx.audio.stopPreview) ctx.audio.stopPreview();
    },
    destroy: unsubscribe,
    onAction(action) {
      if (!inRows) {
        const i = navItems.indexOf(document.activeElement);
        if (action === 'up' || action === 'down') {
          const j = Math.max(0, Math.min(navItems.length - 1, (i === -1 ? sectionIndex : i) + (action === 'down' ? 1 : -1)));
          navItems[j].focus();
          showSection(j);
          return true;
        }
        if (action === 'right' || action === 'ok') {
          enterRows(i === -1 ? sectionIndex : i);
          return true;
        }
        return action === 'left';
      }
      const r = focusedRow();
      const i = rowEls.indexOf(r);
      if (action === 'back') leaveRows();
      else if (action === 'up' || action === 'down') {
        const j = Math.max(0, Math.min(rowEls.length - 1, i + (action === 'down' ? 1 : -1)));
        rowEls[j].el.focus();
      } else if (!r) return false;
      else if (action === 'left' || action === 'right') change(r, action === 'right' ? 1 : -1);
      else if (action === 'ok') {
        if (r.row.kind === 'toggle') change(r, 0);
        else if (r.row.kind === 'action') runAction(r.row);
        else if (r.row.kind === 'link') router.push(r.row.screen);
      } else return false;
      return true;
    },
  };
}
