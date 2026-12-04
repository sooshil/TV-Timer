// Shared screen header: title on the left, a live wall clock on the right.
// The clock wakes once per minute, on the minute, and only while its screen
// is showing.

import { formatClock } from '../../core/format.js';
import { h, setText } from '../dom.js';

// The app icon in small (scripts/make-icon.mjs draws the big one): an amber
// stopwatch whose mint wedge is the time left, the hand outlined in the
// background colour. Fixed brand colours, not the accent.
const LOGO = '<svg class="header__logo" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
  + '<rect x="9.4" y="0.6" width="5.2" height="2.2" rx="1.1" fill="#FBBF24"/>'
  + '<rect x="11" y="2" width="2" height="3" fill="#FBBF24"/>'
  + '<path d="M18.7 6.8l1.5-1.5" stroke="#FBBF24" stroke-width="2.2" stroke-linecap="round"/>'
  + '<circle cx="12" cy="13.5" r="8.6" stroke="#FBBF24" stroke-width="2"/>'
  + '<path d="M12 13.5V7.6a5.9 5.9 0 1 1-5.11 8.85z" fill="#3DDBB4"/>'
  + '<path d="M12 13.5L6.37 16.75" stroke="var(--bg)" stroke-width="3.2" stroke-linecap="round"/>'
  + '<path d="M12 13.5L6.37 16.75" stroke="#FBBF24" stroke-width="1.6" stroke-linecap="round"/>'
  + '<circle cx="12" cy="13.5" r="1.5" fill="#FBBF24"/></svg>';

/**
 * A live wall clock in `el`, honouring the display.clock setting (24h, else
 * 12h). It wakes once per minute, on the minute, between start() and stop().
 */
export function createWallClock(ctx, el) {
  let timer = null;
  function tick() {
    const now = new Date();
    const mode = ctx.settings.get('display.clock') === '24h' ? '24h' : '12h';
    setText(el, formatClock(now, mode));
    timer = setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
  }
  return {
    start() {
      if (timer === null) tick();
    },
    stop() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

export function createHeader(ctx, { title, big = false, logo = false }) {
  const clockEl = h('span', { class: 'header__clock digits' });
  const el = h('header', { class: 'header' },
    h('div', { class: 'header__brand' },
      logo ? h('span', { html: LOGO }) : null,
      h('h1', { class: `header__title${big ? ' header__title--big' : ''}` }, title)),
    clockEl);
  const clock = createWallClock(ctx, clockEl);
  return { el, start: clock.start, stop: clock.stop };
}

/** Footer key hints. items: [['OK', 'Select'], ['dot:green', 'Quick timer'], ['', 'a plain note'], …] */
export function createHints(items) {
  return h('footer', { class: 'hints' }, items.map(([key, text]) =>
    h('span', { class: key ? 'hint' : 'hint hint--note' },
      !key ? null : key.indexOf('dot:') === 0 ? h('span', { class: `hint__dot hint__dot--${key.slice(4)}` }) : h('kbd', null, key),
      text)));
}
