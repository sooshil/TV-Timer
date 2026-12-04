// Toast: a short message at the bottom of the screen ("Settings reset").
// Never takes focus. One at a time; a new toast replaces the current one.

import { h, setText } from '../dom.js';

export function createToaster(parent, setT = (fn, ms) => setTimeout(fn, ms), clearT = (id) => clearTimeout(id)) {
  const el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
  parent.appendChild(el);
  let timer = null;

  return {
    el,
    show(text, ms = 2500) {
      setText(el, text);
      el.classList.add('is-shown');
      if (timer !== null) clearT(timer);
      timer = setT(() => {
        timer = null;
        el.classList.remove('is-shown');
      }, ms);
    },
  };
}
