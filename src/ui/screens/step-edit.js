// Adding or changing a routine step (mockups "Add step — pick a picture"
// and "Add step — how long").
//
// stepPictureScreen  twelve pictures plus "Something else? Type a name".
//   params { context, onPick(pic, label) } — the caller decides where to go next.
// stepTimeScreen     the picture on the left, quick times on the right, the
//   dial for any other time, and the routine so far along the bottom.
//   params { context, step, isNew, steps, index, onDone(step) }
//   OK on a quick time uses it straight away. Back cancels.

import { formatCountdown, formatLength } from '../../core/format.js';
import { MAX_LABEL, MIN_STEP_MS } from '../../core/routine.js';
import { askText } from '../components/text-input.js';
import { createWheel } from '../components/wheel.js';
import { h, setText, toggleClass } from '../dom.js';
import { icon } from '../icons.js';
import { DEFAULT_STEP_MIN, picture, PICTURE_IDS, stepName } from '../pictures.js';
import { createHints } from './header.js';
import { stepTime } from './routine-text.js';
import { presetLabel } from './timer-setup.js';

const MIN = 60_000;
/** Quick times on the step-time screen, in minutes (mockup). */
export const QUICK_MIN = [5, 10, 15, 20, 25, 30, 45, 60];

function stepHeader(context, title) {
  return h('header', { class: 'step__head' },
    h('span', { class: 'step__context' }, context),
    h('h1', { class: 'step__title' }, title));
}

export function stepPictureScreen(ctx, params) {
  const { t, router } = ctx;
  const tiles = PICTURE_IDS.map((id) =>
    h('button', { class: 'ptile focusable', data: { pic: id }, on: { click: () => params.onPick(id) } },
      h('span', { html: picture(id, 140) }),
      h('span', { class: 'ptile__name' }, t(`pic.${id}`))));
  const typeBtn = h('button', { class: 'step__type focusable', html: `${icon('keyboard', 32)}<span>${t('step.typeName')}</span>`, on: { click: typeName } });

  async function typeName() {
    const label = await askText(router, { t, title: t('text.stepTitle'), maxLength: MAX_LABEL });
    if (label) params.onPick('star', label);
  }

  const el = h('div', { class: 'step' },
    stepHeader(params.context, t('step.pictureTitle')),
    h('div', { class: 'ptiles' }, tiles),
    h('footer', { class: 'step__foot' },
      createHints([['OK', t('hint.pick')], [t('common.back').toUpperCase(), t('hint.backToRoutine')]]),
      typeBtn));

  return {
    el,
    focusFirst() {
      const cur = tiles.filter((x) => x.getAttribute('data-pic') === params.current)[0];
      (cur || tiles[0]).focus();
    },
  };
}

export function stepTimeScreen(ctx, params) {
  const { t, router } = ctx;
  const step = Object.assign({}, params.step);
  if (!step.ms) step.ms = (DEFAULT_STEP_MIN[step.pic] || 15) * MIN;
  let dialMode = false;

  const title = h('h1', { class: 'step__title' });
  const picBox = h('span');
  const picName = h('span', { class: 'stime__name' });
  const changeBtn = h('button', { class: 'stime__change focusable', on: { click: changePicture } }, t('step.changePicture'));

  const chips = QUICK_MIN.map((m) => {
    const label = presetLabel(m, t);
    return h('button', { class: 'chip-time focusable', data: { ms: String(m * MIN) }, on: { click: () => done(m * MIN) } },
      label.n, ' ', h('span', { class: 'chip-time__unit' }, label.unit));
  });
  const dialBtn = h('button', { class: 'stime__dial focusable', html: `${icon('dial', 40, 2.4)}<span>${t('step.otherTime')}</span>`, on: { click: () => setDial(true) } });
  const quick = h('div', { class: 'stime__quick' }, h('div', { class: 'stime__chips' }, chips), dialBtn);

  const wheel = createWheel({ t, value: step.ms, onChange: () => renderUse() });
  const useLabel = h('span');
  const useBtn = h('button', { class: 'start focusable', on: { click: () => done(wheel.value) } },
    h('span', { class: 'start__icon', html: icon('check', 40, 3) }), useLabel);
  const dial = h('div', { class: 'stime__wheel' }, wheel.el, useBtn);

  const summary = h('div', { class: 'stime__summary digits' });
  const confirmBtn = h('button', { class: 'stime__confirm focusable', html: `${icon('check', 40, 3)}<span>${t(params.isNew ? 'step.add' : 'step.save')}</span>`, on: { click: () => done(step.ms) } });

  const el = h('div', { class: 'step' },
    h('header', { class: 'step__head' }, h('span', { class: 'step__context' }, params.context), title),
    h('div', { class: 'stime__body' },
      h('div', { class: 'stime__card' }, picBox, picName, changeBtn),
      quick, dial),
    h('div', { class: 'stime__foot' }, summary, confirmBtn));

  function renderUse() {
    setText(useLabel, t('step.useTime', { time: formatCountdown(wheel.value) }));
  }

  function render() {
    const name = stepName(step, t);
    setText(title, t('step.timeTitle', { name }));
    picBox.innerHTML = picture(step.pic, 220);
    setText(picName, name);
    chips.forEach((c) => toggleClass(c, 'is-on', Number(c.getAttribute('data-ms')) === step.ms));
    // The routine so far, this step highlighted.
    while (summary.firstChild) summary.removeChild(summary.firstChild);
    const all = params.steps.slice();
    const at = params.index === undefined ? all.length : params.index;
    all[at] = step;
    summary.appendChild(h('span', { class: 'stime__label' }, t('step.routine')));
    all.forEach((s, i) => {
      if (i) summary.appendChild(h('span', { class: 'stime__arrow' }, '→'));
      summary.appendChild(h('span', { class: i === at ? 'is-this' : null }, `${stepName(s, t)} ${stepTime(s.ms)}`));
    });
    summary.appendChild(h('span', { class: 'stime__total' }, t('builder.total', { time: formatLength(all.reduce((n, s) => n + s.ms, 0)) })));
    renderUse();
  }

  function setDial(on) {
    dialMode = on;
    toggleClass(el, 'is-dial', on);
    if (on) {
      wheel.set(step.ms);
      renderUse();
      wheel.columns[1].focus();
    } else dialBtn.focus();
    router.invalidateFocus();
  }

  function done(ms) {
    if (!(ms >= MIN_STEP_MS)) {
      ctx.toast.show(t('step.tooShort'));
      return;
    }
    step.ms = Math.round(ms / 1000) * 1000;
    const out = { pic: step.pic, ms: step.ms };
    if (step.label) out.label = step.label;
    params.onDone(out);
  }

  function changePicture() {
    router.push('stepPicture', {
      context: params.context,
      current: step.pic,
      onPick(pic, label) {
        step.pic = pic;
        if (label) step.label = label;
        else delete step.label;
        router.back();
        render();
      },
    });
  }

  render();

  return {
    el,
    focusFirst() {
      const cur = chips.filter((c) => c.classList.contains('is-on'))[0];
      (cur || chips[2]).focus();
    },
    onAction(action) {
      const focused = document.activeElement;
      if (dialMode) {
        if (wheel.handle(action, focused)) return true;
        if (action === 'ok' && wheel.columns.indexOf(focused) !== -1) {
          done(wheel.value);
          return true;
        }
        if (action === 'back') {
          setDial(false);
          return true;
        }
      }
      return false;
    },
  };
}
