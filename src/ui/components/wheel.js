// Wheel picker (mockup "Set a timer" → Custom time): three columns, hours :
// minutes : seconds. A focused column changes with ▲▼ (wrapping like a
// wheel), and number keys type into it: "4" then "5" gives 45. Typing
// starts fresh after a pause or when focus moves.

import { h, setText } from '../dom.js';

const COLUMNS = [
  { id: 'h', max: 99, unit: 'hours' },
  { id: 'm', max: 59, unit: 'min' },
  { id: 's', max: 59, unit: 'sec' },
];
const TYPE_RESET_MS = 2000;

const pad = (n, id) => (id === 'h' ? String(n) : n < 10 ? '0' + n : String(n));

/** Split ms into whole { h, m, s } (rounded down to the second). */
export function splitMs(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}

/** One typed digit into a column value: shift left, keep two digits, clamp. */
export function typeDigit(value, digit, max, fresh) {
  const next = fresh ? digit : (value % 10) * 10 + digit;
  return Math.min(max, next);
}

/**
 * createWheel({ t, value: ms, onChange(ms) }) → { el, columns, value,
 * set(ms), handle(action, columnEl) }. handle() returns true when it used
 * the key (▲▼ and digits on a focused column).
 */
export function createWheel({ t, value = 0, onChange, now = () => Date.now() }) {
  let v = splitMs(value);
  let typedAt = 0;
  let typedCol = null;

  const cols = COLUMNS.map((c) => {
    const above = h('span', { class: 'wheel__near' });
    const cur = h('span', { class: 'wheel__value digits' });
    const below = h('span', { class: 'wheel__near' });
    const el = h('div', { class: 'wheel__col focusable', tabindex: '-1', data: { col: c.id } },
      h('span', { class: 'wheel__chev wheel__chev--up' }),
      above, cur, h('span', { class: 'wheel__unit' }, t(`wheel.${c.unit}`)), below,
      h('span', { class: 'wheel__chev wheel__chev--down' }));
    return { c, el, above, cur, below };
  });

  const el = h('div', { class: 'wheel' },
    cols[0].el, h('span', { class: 'wheel__sep' }, ':'), cols[1].el, h('span', { class: 'wheel__sep' }, ':'), cols[2].el);

  function ms() {
    return ((v.h * 60 + v.m) * 60 + v.s) * 1000;
  }

  function render() {
    for (const col of cols) {
      const { id, max } = col.c;
      const n = v[id];
      setText(col.cur, pad(n, id));
      setText(col.above, pad(n === 0 ? max : n - 1, id));
      setText(col.below, pad(n === max ? 0 : n + 1, id));
    }
  }

  function setPart(id, n) {
    if (v[id] === n) return;
    v = Object.assign({}, v);
    v[id] = n;
    render();
    if (onChange) onChange(ms());
  }

  render();

  return {
    el,
    columns: cols.map((c) => c.el),
    get value() {
      return ms();
    },
    set(next) {
      v = splitMs(next);
      render();
    },
    handle(action, focused) {
      const col = cols.filter((c) => c.el === focused)[0];
      if (!col) return false;
      const { id, max } = col.c;
      if (action === 'up' || action === 'down') {
        const step = action === 'up' ? 1 : -1;
        setPart(id, (v[id] + step + max + 1) % (max + 1));
        typedCol = null;
        return true;
      }
      if (action.indexOf('digit:') === 0) {
        const t0 = now();
        const fresh = typedCol !== id || t0 - typedAt > TYPE_RESET_MS;
        setPart(id, typeDigit(v[id], Number(action.slice(6)), max, fresh));
        typedCol = id;
        typedAt = t0;
        return true;
      }
      return false;
    },
  };
}
