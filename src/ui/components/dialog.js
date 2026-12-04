// Confirm dialog (mockup: "Stop the timer?"). Replaces native alert/confirm,
// which Samsung's store rules don't allow.
//
//   const choice = await confirm(router, {
//     icon: 'stop', tone: 'danger',
//     title: 'Stop the timer?', body: '42:00 is left.',
//     actions: [{ label: 'Keep going', value: 'keep', kind: 'primary' },
//               { label: 'Stop timer', value: 'stop', kind: 'danger' }],
//   });
//   // choice === 'stop' | 'keep' | null (Back)
//
// Focus starts on the first action, the safe choice. ◀ ▶ move between
// actions, OK picks, Back cancels.

import { h } from '../dom.js';
import { icon } from '../icons.js';

export function confirm(router, opts) {
  return new Promise((resolve) => {
    let close = null;
    const finish = (value) => {
      if (!close) return;
      const c = close;
      close = null;
      c();
      resolve(value);
    };

    const buttons = opts.actions.map((a) =>
      h('button', { class: `dialog__btn dialog__btn--${a.kind || 'plain'} focusable`, on: { click: () => finish(a.value) } }, a.label));

    const el = h('div', { class: 'scrim' },
      h('div', { class: `dialog dialog--${opts.tone || 'plain'}`, role: 'dialog', 'aria-modal': 'true' },
        opts.icon ? h('span', { class: 'dialog__icon', html: icon(opts.icon, 64) }) : null,
        h('h1', { class: 'dialog__title' }, opts.title),
        opts.body ? h('p', { class: 'dialog__body' }, opts.body) : null,
        h('div', { class: 'dialog__actions' }, buttons)));

    close = router.openLayer({
      el,
      focusFirst: () => buttons[0].focus(),
      onAction(action, info = {}) {
        // A held key (OK held to open a menu, a child leaning on the remote)
        // must not press a button in the dialog it just opened.
        if (info.repeat) return true;
        if (action === 'back') {
          finish(null);
          return true;
        }
        // Everything except arrows and OK is swallowed while the dialog is up.
        return !(action === 'left' || action === 'right' || action === 'ok');
      },
    });
  });
}
