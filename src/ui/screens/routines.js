// Routines (mockup "Routines"): your saved routines, a New routine tile,
// and three ready-made ones.
//
// Keys on a routine:  OK start · Yellow edit · Red delete · Back home.
// Remotes without colour keys: hold OK for a menu (Edit / Duplicate / Delete).
// The page scrolls when there are more routines than fit.

import { formatShort } from '../../core/format.js';
import { MAX_ROUTINES } from '../../core/routine.js';
import { newId, removeRoutine, upsertRoutine } from '../../services/routines.js';
import { confirm } from '../components/dialog.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { fromTemplate, picture, TEMPLATES } from '../pictures.js';
import { createHeader, createHints } from './header.js';
import { routineMeta, routineName, stepsSummary } from './routine-text.js';

/** How long OK must be held for the menu. A plain press starts after this. */
export const HOLD_MS = 550;
const SHOWN_PICS = 4;

export function routinesScreen(ctx) {
  const { t, router } = ctx;
  const header = createHeader(ctx, { title: t('routines.title'), big: true });
  const mine = h('div', { class: 'rgrid' });
  const ready = h('div', { class: 'rgrid' });
  const body = h('div', { class: 'routines__body' },
    h('h2', { class: 'routines__head' }, t('routines.yours')), mine,
    h('h2', { class: 'routines__head' }, t('routines.ready'), ' ', h('span', { class: 'routines__note' }, t('routines.readyNote'))), ready);
  let cards = []; // [{ el, kind: 'mine' | 'tpl' | 'new', routine }]
  let pending = null; // OK pressed, waiting to see if it's held
  let held = false;

  function pics(r) {
    const out = [];
    r.steps.slice(0, SHOWN_PICS).forEach((s, i) => {
      if (i) out.push(h('span', { class: 'rcard__arrow', html: icon('next', 32, 2.6) }));
      out.push(h('span', { class: 'rcard__step' }, h('span', { html: picture(s.pic, 72) }), h('span', { class: 'rcard__time' }, formatShort(s.ms))));
    });
    if (r.steps.length > SHOWN_PICS) out.push(h('span', { class: 'rcard__more' }, `+${r.steps.length - SHOWN_PICS}`));
    return out;
  }

  function build(focusId) {
    while (mine.firstChild) mine.removeChild(mine.firstChild);
    while (ready.firstChild) ready.removeChild(ready.firstChild);
    cards = [];
    ctx.routines.forEach((r) => {
      const el = h('button', { class: 'rcard focusable', data: { id: r.id }, on: { click: () => press(card) } },
        h('span', { class: 'rcard__name' }, routineName(r, t)),
        h('span', { class: 'rcard__pics' }, pics(r)),
        h('span', { class: 'rcard__meta' }, routineMeta(r, t)));
      const card = { el, kind: 'mine', routine: r };
      cards.push(card);
      mine.appendChild(el);
    });
    const newEl = h('button', { class: 'rcard rcard--new focusable', on: { click: () => press(newCard) } },
      h('span', { class: 'rcard__plus', html: icon('plus', 56, 3) }),
      h('span', { class: 'rcard__name' }, t('routines.new')));
    const newCard = { el: newEl, kind: 'new', routine: null };
    cards.push(newCard);
    mine.appendChild(newEl);
    TEMPLATES.forEach((tpl) => {
      const r = fromTemplate(tpl, t);
      const el = h('button', { class: 'rcard rcard--ready focusable', data: { id: tpl.id }, on: { click: () => press(card) } },
        h('span', { class: 'rcard__name' }, r.name),
        h('span', { class: 'rcard__summary' }, stepsSummary(r, t)),
        h('span', { class: 'rcard__meta' }, routineMeta(r, t)));
      const card = { el, kind: 'tpl', routine: r };
      cards.push(card);
      ready.appendChild(el);
    });
    router.invalidateFocus();
    if (focusId !== undefined) {
      const c = cards.filter((x) => x.el.getAttribute('data-id') === focusId)[0] || cards[0];
      c.el.focus();
    }
  }

  const focused = () => cards.filter((c) => c.el === document.activeElement)[0] || null;

  // Keep the focused card in view (the body is the scroll container).
  body.addEventListener('focusin', (e) => {
    const el = e.target;
    const top = el.offsetTop - body.offsetTop;
    const pad = 24;
    let next = body.scrollTop;
    if (top - pad < body.scrollTop) next = Math.max(0, top - 80);
    else if (top + el.offsetHeight + pad > body.scrollTop + body.clientHeight) next = top + el.offsetHeight + pad - body.clientHeight;
    if (next !== body.scrollTop) {
      body.scrollTop = next;
      router.invalidateFocus();
    }
  });

  // ---------- Actions ----------

  function press(card) {
    if (card.kind === 'new') {
      if (ctx.routines.length >= MAX_ROUTINES) ctx.toast.show(t('routines.full'));
      else router.push('builder', {});
    } else router.push('run', { routine: card.routine });
  }

  function edit(card) {
    if (card.kind === 'mine') router.push('builder', { routine: card.routine });
    else if (card.kind === 'tpl') {
      if (ctx.routines.length >= MAX_ROUTINES) ctx.toast.show(t('routines.full'));
      else router.push('builder', { routine: card.routine });
    }
  }

  async function remove(card) {
    if (card.kind === 'tpl') {
      ctx.toast.show(t('routines.readyOnly'));
      return;
    }
    if (card.kind !== 'mine') return;
    const name = routineName(card.routine, t);
    const choice = await confirm(router, {
      icon: 'stop',
      tone: 'danger',
      title: t('routines.deleteTitle', { name }),
      actions: [
        { label: t('common.cancel'), value: null, kind: 'primary' },
        { label: t('routines.delete'), value: 'delete', kind: 'danger' },
      ],
    });
    if (choice !== 'delete') return;
    const i = ctx.routines.indexOf(card.routine);
    ctx.saveRoutines(removeRoutine(ctx.routines, card.routine.id));
    const nextMine = ctx.routines[Math.min(i, ctx.routines.length - 1)];
    build(nextMine ? nextMine.id : undefined);
    if (!nextMine) cards[0].el.focus();
    ctx.toast.show(t('routines.deleted', { name }));
  }

  function duplicate(card) {
    const copy = JSON.parse(JSON.stringify(card.routine));
    copy.id = newId();
    copy.name = t('routines.copyOf', { name: routineName(card.routine, t) }).slice(0, 24);
    const list = upsertRoutine(ctx.routines, copy);
    if (!list) {
      ctx.toast.show(t('routines.full'));
      return;
    }
    ctx.saveRoutines(list);
    build(copy.id);
  }

  async function menu(card) {
    if (card.kind === 'new') return;
    const actions = [{ label: t('routines.edit'), value: 'edit', kind: 'primary' }];
    if (card.kind === 'mine') {
      actions.push({ label: t('routines.duplicate'), value: 'dup', kind: 'plain' });
      actions.push({ label: t('routines.delete'), value: 'delete', kind: 'danger' });
    }
    actions.push({ label: t('common.cancel'), value: null, kind: 'plain' });
    const choice = await confirm(router, { title: routineName(card.routine, t), actions });
    if (choice === 'edit') edit(card);
    else if (choice === 'dup') duplicate(card);
    else if (choice === 'delete') remove(card);
  }

  const el = h('div', { class: 'routines' },
    header.el,
    body,
    createHints([
      ['OK', t('hint.start')],
      ['dot:yellow', t('hint.edit')],
      ['dot:red', t('hint.delete')],
      [t('common.back').toUpperCase(), t('hint.home')],
      ['', t('hint.more')],
    ]));

  build();

  return {
    el,
    focusFirst: () => cards[0].el.focus(),
    onShow() {
      // Back from the builder: focus what was just saved.
      const c = focused();
      const id = ctx.focusRoutineId || (c ? c.el.getAttribute('data-id') : null);
      ctx.focusRoutineId = null;
      build(id || undefined);
      if (!id && c && c.kind === 'new') cards.filter((x) => x.kind === 'new')[0].el.focus();
      header.start();
    },
    onHide() {
      clearTimeout(pending);
      pending = null;
      header.stop();
    },
    onAction(action, info = {}) {
      const card = focused();
      if (action === 'ok') {
        if (!card) return false;
        if (info.repeat) {
          if (pending !== null && !held) {
            clearTimeout(pending);
            pending = null;
            held = true;
            menu(card);
          }
          return true;
        }
        held = false;
        clearTimeout(pending);
        pending = setTimeout(() => {
          pending = null;
          press(card);
        }, HOLD_MS);
        return true;
      }
      if (!card) return false;
      if (action === 'yellow') edit(card);
      else if (action === 'red') remove(card);
      else return false;
      return true;
    },
  };
}
