// Typing a name (routine names, "Something else?" steps). A dialog with a
// text field: focusing it brings up the TV's on-screen keyboard. Closing
// the keyboard (Done arrives as OK, Cancel as Back) only moves focus to
// Save, so the family sees what they typed and saves it on purpose; tested
// on the TV, closing the whole dialog with the keyboard was confusing.
// ▼ moves to the buttons, ▲ back to the field. Back on a button cancels.
//
//   const name = await askText(router, { title, value, maxLength, clearLabel });
//   // a trimmed string, '' when cleared (clearLabel), or null (cancelled)

import { h } from '../dom.js';

export function askText(router, opts) {
  const { t } = opts;
  return new Promise((resolve) => {
    let close = null;
    const finish = (value) => {
      if (!close) return;
      const c = close;
      close = null;
      c();
      resolve(value);
    };
    const input = h('input', {
      class: 'text-field focusable',
      type: 'text',
      maxlength: String(opts.maxLength || 24),
      autocomplete: 'off',
      spellcheck: 'false',
    });
    input.value = opts.value || '';
    const save = () => finish(input.value.trim() ? input.value.trim() : null);
    const buttons = [
      h('button', { class: 'dialog__btn dialog__btn--primary focusable', on: { click: save } }, t('text.save')),
      opts.clearLabel ? h('button', { class: 'dialog__btn dialog__btn--plain focusable', on: { click: () => finish('') } }, opts.clearLabel) : null,
      h('button', { class: 'dialog__btn dialog__btn--plain focusable', on: { click: () => finish(null) } }, t('common.cancel')),
    ].filter(Boolean);

    const el = h('div', { class: 'scrim' },
      h('div', { class: 'dialog dialog--text', role: 'dialog', 'aria-modal': 'true' },
        h('h1', { class: 'dialog__title' }, opts.title),
        input,
        h('p', { class: 'dialog__body' }, t('text.note')),
        h('div', { class: 'dialog__actions' }, buttons)));

    close = router.openLayer({
      el,
      focusFirst() {
        input.focus();
        input.select(); // typing replaces the old name
      },
      onAction(action, info = {}) {
        if (info.repeat && action === 'ok') return true;
        const inField = document.activeElement === input;
        if ((action === 'ok' || action === 'back' || action === 'down') && inField) {
          input.blur(); // hides the on-screen keyboard
          buttons[0].focus();
        } else if (action === 'back') finish(null);
        else if (action === 'up' && !inField) input.focus();
        else if (inField) return true; // the field keeps everything else
        else return !(action === 'left' || action === 'right' || action === 'ok');
        return true;
      },
    });
  });
}
