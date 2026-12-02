// Routine builder (mockup "Routine builder"): arrows and OK only, no typing
// needed (a name is optional; without one it's made from the steps).
//
//   Name         OK renames (on-screen keyboard)
//   Steps strip  ◀ ▶ move between steps · OK change picture or time
//                Yellow move the step (◀ ▶, then OK) · Red remove it
//                the last card adds a step
//   Rows         Repeat · Start the next step · Chime — ◀ ▶ change, OK flips
//   Buttons      Save & start · Save · Cancel
//   Back         leaves (asks first if something changed)
//
// params: { routine } to edit (a saved one keeps its id; a ready-made one
// has no id and becomes a new routine), or nothing for a new one.

import { formatLength } from '../../core/format.js';
import { MAX_REPEAT, MAX_STEPS, sanitize, totalMs } from '../../core/routine.js';
import { newId, upsertRoutine } from '../../services/routines.js';
import { confirm } from '../components/dialog.js';
import { askText } from '../components/text-input.js';
import { h, setText, toggleClass } from '../dom.js';
import { icon } from '../icons.js';
import { picture, stepName } from '../pictures.js';
import { createHints } from './header.js';
import { routineName } from './routine-text.js';

/** Step cards shown at once; more scroll sideways. */
export const VISIBLE_CARDS = 5;
const CARD_PITCH = 324; // card 260 + arrow slot 64

export function routineBuilderScreen(ctx, params = {}) {
  const { t, router } = ctx;
  const src = params.routine;
  const draft = src
    ? JSON.parse(JSON.stringify(src))
    : { id: null, name: null, steps: [], repeat: 1, advance: 'ok', chime: true };
  let dirty = false;
  let cardIndex = 0; // focused card in the strip (steps.length = Add)
  let firstVisible = 0;
  let moving = false;
  let backToStrip = false; // returning from a step screen: focus the step card

  // ---------- DOM ----------
  const title = h('h1', { class: 'builder__title' }, t(draft.id ? 'builder.edit' : 'builder.new'));
  const nameVal = h('span', { class: 'bname__val' });
  const nameNote = h('span', { class: 'bname__note' });
  const nameBtn = h('button', { class: 'bname focusable', on: { click: rename } },
    h('span', null, `${t('builder.name')}: `), nameVal, nameNote);
  const total = h('span', { class: 'builder__total digits' });

  const inner = h('div', { class: 'bstrip__inner' });
  const strip = h('div', { class: 'bstrip' }, inner);
  let cards = [];

  const repeatVal = h('span', { class: 'row__val' });
  const repeatRow = h('div', { class: 'row focusable', tabindex: '-1' },
    h('span', { class: 'row__label' }, t('builder.repeat')),
    h('span', { class: 'row__value' }, h('span', { class: 'row__arrow' }, '◀'), repeatVal, h('span', { class: 'row__arrow' }, '▶')));
  const segAuto = h('span', { class: 'seg__opt' }, t('builder.advance.auto'));
  const segOk = h('span', { class: 'seg__opt' }, t('builder.advance.ok'));
  const advanceRow = h('div', { class: 'row focusable', tabindex: '-1' },
    h('span', { class: 'row__label' }, t('builder.advance')),
    h('span', { class: 'seg', role: 'radiogroup' }, segAuto, segOk));
  const chimeSwitch = h('span', { class: 'switch', role: 'switch' }, h('span', { class: 'switch__knob' }));
  const chimeRow = h('div', { class: 'row focusable', tabindex: '-1' },
    h('span', { class: 'row__label' }, t('builder.chime')), chimeSwitch);
  const rows = [repeatRow, advanceRow, chimeRow];

  const buttons = [
    h('button', { class: 'bbtn bbtn--primary focusable', html: `${icon('play', 36)}<span>${t('builder.saveStart')}</span>`, on: { click: () => save(true) } }),
    h('button', { class: 'bbtn focusable', on: { click: () => save(false) } }, t('builder.save')),
    h('button', { class: 'bbtn bbtn--plain focusable', on: { click: leave } }, t('builder.cancel')),
  ];

  const stepHints = createHints([
    ['OK', t('hint.change')],
    ['◀ ▶', t('hint.select')],
    ['dot:yellow', t('hint.move')],
    ['dot:red', t('hint.remove')],
    [t('common.back').toUpperCase(), t('hint.back')],
  ]);
  const movingNote = h('p', { class: 'builder__moving' });

  const el = h('div', { class: 'builder' },
    h('header', { class: 'builder__head' }, h('div', { class: 'builder__titles' }, title, nameBtn), total),
    strip,
    movingNote,
    h('div', { class: 'builder__rows' }, rows),
    h('div', { class: 'builder__buttons' }, buttons),
    stepHints);

  // ---------- Rendering ----------

  function renderHead() {
    setText(nameVal, routineName(draft, t));
    setText(nameNote, ` · ${t(draft.name ? 'builder.nameOwn' : 'builder.nameAuto')}`);
    setText(total, draft.steps.length ? t('builder.total', { time: formatLength(totalMs(draft)) }) : '');
  }

  function renderRows() {
    setText(repeatVal, draft.repeat === 1 ? t('builder.repeat.1') : t('builder.repeat.n', { n: draft.repeat }));
    const arrows = repeatRow.querySelectorAll('.row__arrow');
    toggleClass(arrows[0], 'is-off', draft.repeat <= 1);
    toggleClass(arrows[1], 'is-off', draft.repeat >= MAX_REPEAT);
    toggleClass(segAuto, 'is-on', draft.advance === 'auto');
    toggleClass(segOk, 'is-on', draft.advance === 'ok');
    toggleClass(chimeSwitch, 'is-on', draft.chime);
    chimeSwitch.setAttribute('aria-checked', String(draft.chime));
  }

  function renderStrip() {
    while (inner.firstChild) inner.removeChild(inner.firstChild);
    cards = draft.steps.map((s, i) => {
      const card = h('button', { class: 'bcard focusable', on: { click: () => editStep(i) } },
        h('span', { class: 'bcard__n' }, t('builder.step', { n: i + 1 })),
        h('span', { html: picture(s.pic, 120) }),
        h('span', { class: 'bcard__name' }, stepName(s, t)),
        h('span', { class: 'bcard__time' }, formatLength(s.ms)));
      if (i) inner.appendChild(h('span', { class: 'bstrip__arrow', html: icon('next', 44, 2.6) }));
      inner.appendChild(card);
      return card;
    });
    const add = h('button', { class: `bcard bcard--add focusable${draft.steps.length >= MAX_STEPS ? ' is-off' : ''}`, on: { click: addStep } },
      h('span', { class: 'bcard__plus', html: icon('plus', 52, 3) }),
      h('span', { class: 'bcard__name' }, t('builder.addStep')));
    if (cards.length) inner.appendChild(h('span', { class: 'bstrip__arrow', html: icon('next', 44, 2.6) }));
    inner.appendChild(add);
    cards.push(add);
    cardIndex = Math.min(cardIndex, cards.length - 1);
    scrollStrip();
  }

  function scrollStrip() {
    if (cardIndex < firstVisible) firstVisible = cardIndex;
    if (cardIndex > firstVisible + VISIBLE_CARDS - 1) firstVisible = cardIndex - VISIBLE_CARDS + 1;
    firstVisible = Math.max(0, Math.min(firstVisible, cards.length - VISIBLE_CARDS));
    inner.style.transform = `translateX(${-firstVisible * CARD_PITCH}px)`;
  }

  function render() {
    renderHead();
    renderRows();
    renderStrip();
  }

  function focusCard(i) {
    cardIndex = Math.max(0, Math.min(cards.length - 1, i));
    scrollStrip();
    cards[cardIndex].focus();
  }

  function changed() {
    dirty = true;
    renderHead();
  }

  // ---------- Steps ----------

  function stepContext(n) {
    const name = draft.name || (draft.id ? routineName(draft, t) : t('builder.new'));
    return t('step.of', { n, name: name.toUpperCase() });
  }

  function addStep() {
    if (draft.steps.length >= MAX_STEPS) {
      ctx.toast.show(t('builder.maxSteps'));
      return;
    }
    const n = draft.steps.length + 1;
    backToStrip = true;
    router.push('stepPicture', {
      context: stepContext(n),
      onPick(pic, label) {
        router.replace('stepTime', {
          context: stepContext(n),
          step: label ? { pic, label } : { pic },
          isNew: true,
          steps: draft.steps,
          onDone(step) {
            draft.steps.push(step);
            cardIndex = draft.steps.length - 1;
            changed();
            renderStrip();
            router.back();
          },
        });
      },
    });
  }

  function editStep(i) {
    backToStrip = true;
    router.push('stepTime', {
      context: stepContext(i + 1),
      step: Object.assign({}, draft.steps[i]),
      index: i,
      steps: draft.steps,
      onDone(step) {
        draft.steps[i] = step;
        cardIndex = i;
        changed();
        renderStrip();
        router.back();
      },
    });
  }

  async function removeStep(i) {
    const name = stepName(draft.steps[i], t);
    const choice = await confirm(router, {
      title: t('builder.removeTitle', { name }),
      actions: [
        { label: t('common.cancel'), value: null, kind: 'primary' },
        { label: t('builder.remove'), value: 'remove', kind: 'danger' },
      ],
    });
    if (choice !== 'remove') return;
    draft.steps.splice(i, 1);
    changed();
    renderStrip();
    focusCard(Math.min(i, cards.length - 1));
  }

  function setMoving(on) {
    moving = on;
    toggleClass(el, 'is-moving', on);
    setText(movingNote, on ? t('builder.moving', { name: stepName(draft.steps[cardIndex], t) }) : '');
    if (on) cards[cardIndex].classList.add('is-moving');
    else cards.forEach((c) => c.classList.remove('is-moving'));
  }

  function moveStep(dir) {
    const j = cardIndex + dir;
    if (j < 0 || j >= draft.steps.length) return;
    const s = draft.steps[cardIndex];
    draft.steps[cardIndex] = draft.steps[j];
    draft.steps[j] = s;
    cardIndex = j;
    changed();
    renderStrip();
    cards[cardIndex].classList.add('is-moving');
    cards[cardIndex].focus();
  }

  // ---------- Name, rows, save ----------

  async function rename() {
    const name = await askText(router, {
      t,
      title: t('text.routineTitle'),
      value: draft.name || '',
      maxLength: 24,
      clearLabel: draft.name ? t('text.clear') : null,
    });
    if (name === null) return;
    draft.name = name || null;
    changed();
  }

  function changeRow(row, dir) {
    if (row === repeatRow) {
      const n = draft.repeat + (dir === 0 ? 1 : dir);
      draft.repeat = dir === 0 && n > MAX_REPEAT ? 1 : Math.max(1, Math.min(MAX_REPEAT, n));
    } else if (row === advanceRow) {
      draft.advance = dir === 0 ? (draft.advance === 'auto' ? 'ok' : 'auto') : dir < 0 ? 'auto' : 'ok';
    } else {
      draft.chime = dir === 0 ? !draft.chime : dir > 0;
    }
    changed();
    renderRows();
  }

  function save(andStart) {
    if (!draft.steps.length) {
      ctx.toast.show(t('builder.needStep'));
      focusCard(0);
      return;
    }
    const routine = sanitize(draft);
    routine.id = draft.id || newId();
    const list = upsertRoutine(ctx.routines, routine);
    if (!list) {
      ctx.toast.show(t('routines.full'));
      return;
    }
    ctx.saveRoutines(list);
    ctx.focusRoutineId = routine.id;
    dirty = false;
    if (andStart) router.replace('run', { routine });
    else {
      ctx.toast.show(t('builder.saved', { name: routineName(routine, t) }));
      router.back();
    }
  }

  async function leave() {
    if (dirty) {
      const choice = await confirm(router, {
        title: t('builder.discardTitle'),
        actions: [
          { label: t('builder.keepEditing'), value: null, kind: 'primary' },
          { label: t('builder.discard'), value: 'leave', kind: 'danger' },
        ],
      });
      if (choice !== 'leave') return;
    }
    router.back();
  }

  render();

  // ---------- Keys ----------

  function where() {
    const a = document.activeElement;
    if (a === nameBtn) return { zone: 'name' };
    let i = cards.indexOf(a);
    if (i !== -1) return { zone: 'strip', i };
    i = rows.indexOf(a);
    if (i !== -1) return { zone: 'rows', i };
    i = buttons.indexOf(a);
    if (i !== -1) return { zone: 'buttons', i };
    return { zone: null };
  }

  return {
    el,
    focusFirst: () => focusCard(draft.steps.length ? 0 : cards.length - 1),
    onShow() {
      router.invalidateFocus();
      if (backToStrip) {
        backToStrip = false;
        focusCard(cardIndex);
      }
    },
    onAction(action) {
      const w = where();
      if (moving) {
        if (action === 'left' || action === 'right') moveStep(action === 'right' ? 1 : -1);
        else if (action === 'ok' || action === 'yellow' || action === 'back') setMoving(false);
        return true;
      }
      if (action === 'back') {
        leave();
        return true;
      }
      if (w.zone === 'name') {
        if (action === 'ok') return false; // the button's click renames
        if (action === 'down') focusCard(cardIndex);
        return true;
      }
      if (w.zone === 'strip') {
        const isStep = w.i < draft.steps.length;
        if (action === 'left' || action === 'right') focusCard(w.i + (action === 'right' ? 1 : -1));
        else if (action === 'up') nameBtn.focus();
        else if (action === 'down') rows[0].focus();
        else if (action === 'ok') (isStep ? editStep(w.i) : addStep());
        else if (action === 'yellow' && isStep && draft.steps.length > 1) setMoving(true);
        else if (action === 'red' && isStep) removeStep(w.i);
        else return false;
        return true;
      }
      if (w.zone === 'rows') {
        const row = rows[w.i];
        if (action === 'up') (w.i ? rows[w.i - 1].focus() : focusCard(cardIndex));
        else if (action === 'down') (w.i < rows.length - 1 ? rows[w.i + 1] : buttons[0]).focus();
        else if (action === 'left' || action === 'right') changeRow(row, action === 'right' ? 1 : -1);
        else if (action === 'ok') changeRow(row, 0);
        else return false;
        return true;
      }
      if (w.zone === 'buttons') {
        if (action === 'up') rows[rows.length - 1].focus();
        else if (action === 'left' || action === 'right') {
          const j = w.i + (action === 'right' ? 1 : -1);
          if (j >= 0 && j < buttons.length) buttons[j].focus();
        } else return false; // OK clicks the button
        return true;
      }
      return false;
    },
  };
}
