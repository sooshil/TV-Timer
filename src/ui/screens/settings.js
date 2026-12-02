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
import { createHeader, createHints } from './header.js';
import { rowLabel, SECTIONS, stepValue, valueLabel } from './settings-model.js';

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
      value = h('span', { class: 'row__value' }, left, val, right);
      update = () => {
        const v = settings.get(row.key);
        setText(val, valueLabel(row.key, v, t));
        toggleClass(left, 'is-off', stepValue(row.values, v, -1) === undefined);
        toggleClass(right, 'is-off', stepValue(row.values, v, 1) === undefined);
      };
    } else if (row.kind === 'toggle') {
      value = h('span', { class: 'switch', role: 'switch' }, h('span', { class: 'switch__knob' }));
      update = () => {
        const on = settings.get(row.key);
        toggleClass(value, 'is-on', on);
        value.setAttribute('aria-checked', String(on));
      };
    } else if (row.kind === 'info') {
      value = h('span', { class: 'row__value row__value--muted' }, t('settings.version', { v: ctx.version }));
    } else {
      value = null;
    }

    const el = h('div', { class: 'row focusable', tabindex: '-1' }, text, value);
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
    } else if (row.kind === 'choice') {
      const next = stepValue(row.values, settings.get(row.key), dir);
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
    onShow: header.start,
    onHide: header.stop,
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
      } else return false;
      return true;
    },
  };
}
