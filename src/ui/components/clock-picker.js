// Clock-time picker for Until: hour : minute (: AM/PM in 12-hour mode),
// built like the timer's wheel and styled with the same classes.
//   ▲ ▼   hour ±1 · minute to the next / previous 5 · AM ⇄ PM
//   0–9   type the hour or minute ("4" "5" → 45)
// value is { h: 0–23, m: 0–59 } whichever way it's shown.

import { h, setText } from '../dom.js';
import { typeDigit } from './wheel.js';

const TYPE_RESET_MS = 2000;
const pad2 = (n) => (n < 10 ? '0' + n : String(n));

/** Shown hour for 24h value `h`: 0–23, or 1–12. */
export function shownHour(h24, twelve) {
  return twelve ? h24 % 12 || 12 : h24;
}

/** Back to 0–23 from a 12-hour hour and AM/PM. */
export function toH24(h12, pm) {
  return (h12 % 12) + (pm ? 12 : 0);
}

/** Next (dir 1) or previous (−1) multiple of five minutes, wrapping. */
export function stepMinute(m, dir) {
  if (dir > 0) return (Math.floor(m / 5) * 5 + 5) % 60;
  return m % 5 ? Math.floor(m / 5) * 5 : (m + 55) % 60;
}

export function createClockPicker({ t, value, twelve, onChange, now = () => Date.now() }) {
  let v = { h: value.h, m: value.m };
  let typedAt = 0;
  let typedCol = null;

  function column(id, unit) {
    const above = h('span', { class: 'wheel__near' });
    const cur = h('span', { class: 'wheel__value digits' });
    const below = h('span', { class: 'wheel__near' });
    const el = h('div', { class: `wheel__col focusable${id === 'ap' ? ' wheel__col--ap' : ''}`, tabindex: '-1', data: { col: id } },
      h('span', { class: 'wheel__chev wheel__chev--up' }),
      above, cur, unit ? h('span', { class: 'wheel__unit' }, unit) : null, below,
      h('span', { class: 'wheel__chev wheel__chev--down' }));
    return { id, el, above, cur, below };
  }

  const cols = [column('h', t('wheel.hour')), column('m', t('wheel.min'))];
  if (twelve) cols.push(column('ap', null));
  const el = h('div', { class: 'wheel clockpick' },
    cols[0].el, h('span', { class: 'wheel__sep' }, ':'), cols[1].el, twelve ? cols[2].el : null);

  const hourText = (h24) => (twelve ? String(shownHour(h24, true)) : pad2(h24));
  const ap = (h24) => (h24 < 12 ? 'AM' : 'PM');

  function render() {
    setText(cols[0].cur, hourText(v.h));
    setText(cols[0].above, hourText((v.h + 23) % 24));
    setText(cols[0].below, hourText((v.h + 1) % 24));
    setText(cols[1].cur, pad2(v.m));
    setText(cols[1].above, pad2(stepMinute(v.m, -1)));
    setText(cols[1].below, pad2(stepMinute(v.m, 1)));
    if (twelve) {
      setText(cols[2].cur, ap(v.h));
      setText(cols[2].above, ap((v.h + 12) % 24));
      setText(cols[2].below, ap((v.h + 12) % 24));
    }
  }

  function set(next) {
    if (next.h === v.h && next.m === v.m) return;
    v = { h: next.h, m: next.m };
    render();
    if (onChange) onChange(v);
  }

  render();

  return {
    el,
    columns: cols.map((c) => c.el),
    get value() {
      return { h: v.h, m: v.m };
    },
    set(next) {
      v = { h: next.h, m: next.m };
      render();
    },
    handle(action, focused) {
      const col = cols.filter((c) => c.el === focused)[0];
      if (!col) return false;
      if (action === 'up' || action === 'down') {
        const dir = action === 'up' ? 1 : -1;
        if (col.id === 'h') set({ h: (v.h + dir + 24) % 24, m: v.m });
        else if (col.id === 'm') set({ h: v.h, m: stepMinute(v.m, dir) });
        else set({ h: (v.h + 12) % 24, m: v.m });
        typedCol = null;
        return true;
      }
      if (action.indexOf('digit:') === 0) {
        if (col.id === 'ap') return true;
        const d = Number(action.slice(6));
        const t0 = now();
        const fresh = typedCol !== col.id || t0 - typedAt > TYPE_RESET_MS;
        typedCol = col.id;
        typedAt = t0;
        if (col.id === 'm') {
          set({ h: v.h, m: typeDigit(v.m, d, 59, fresh) });
        } else if (twelve) {
          const n = typeDigit(shownHour(v.h, true), d, 12, fresh);
          if (n > 0) set({ h: toH24(n, v.h >= 12), m: v.m });
        } else {
          set({ h: typeDigit(v.h, d, 23, fresh), m: v.m });
        }
        return true;
      }
      return false;
    },
  };
}
