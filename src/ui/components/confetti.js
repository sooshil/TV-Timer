// Time's up celebration (Settings → Motion → Celebration). Confetti bursts
// out from behind the badge and settles where the mockup puts it; with
// Motion = Full it then floats gently for a few seconds. Only transform and
// opacity are animated (cheap on the TV), through element.animate(), which
// Chromium has had since long before the TV floor. Without it, or with
// Motion = Off, the bits simply appear (or, for Off, stay hidden via CSS).

import { h } from '../dom.js';

// [left, top, width, height, colour, rotation°] in screen pixels.
export const BITS = [
  [220, 160, 28, 14, '#3DDBB4', -24],
  [360, 330, 18, 18, '#FBBF24', 0],
  [180, 560, 28, 14, '#A5B4FC', 40],
  [400, 760, 28, 14, '#FB7185', -60],
  [270, 900, 16, 16, '#3DDBB4', 0],
  [560, 120, 28, 14, '#FFD447', 18],
  [1360, 140, 28, 14, '#FB7185', 30],
  [1540, 300, 18, 18, '#3DDBB4', 0],
  [1700, 180, 28, 14, '#FBBF24', -35],
  [1640, 560, 28, 14, '#FFD447', 65],
  [1480, 780, 16, 16, '#A5B4FC', 0],
  [1720, 880, 28, 14, '#3DDBB4', -15],
  [1300, 940, 28, 14, '#FB7185', 50],
  [620, 960, 18, 18, '#FBBF24', 0],
];

/** Where the burst starts: the middle of the Time's up badge. */
const ORIGIN = { x: 960, y: 330 };
const FLOAT_ROUNDS = 6;

export function createConfetti() {
  const bits = BITS.map(([left, top, w, ht, colour, rot]) => {
    const el = h('span', { class: 'confetti__bit' });
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.width = `${w}px`;
    el.style.height = `${ht}px`;
    el.style.borderRadius = `${Math.min(w, ht) / 2}px`;
    el.style.background = colour;
    el.style.transform = `rotate(${rot}deg)`;
    return { el, left, top, rot };
  });
  const el = h('div', { class: 'confetti', 'aria-hidden': 'true' }, bits.map((b) => b.el));
  let running = [];

  function stop() {
    running.forEach((a) => a.finish()); // finish, not cancel: cancel rejects the animation’s promise
    running = [];
  }

  return {
    el,
    stop,
    /** Burst (and, for 'full', float). Returns the number of animations started. */
    play(level) {
      stop();
      if (level === 'off') return 0;
      const full = level === 'full';
      bits.forEach((b, i) => {
        if (typeof b.el.animate !== 'function') return;
        const dx = ORIGIN.x - b.left;
        const dy = ORIGIN.y - b.top;
        const rest = `rotate(${b.rot}deg)`;
        running.push(b.el.animate([
          { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(0.2)`, opacity: 0 },
          { transform: rest, opacity: 1 },
        ], { duration: full ? 1100 : 600, delay: full ? i * 30 : 0, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' }));
        if (full) {
          running.push(b.el.animate([
            { transform: rest },
            { transform: `translate(0, ${i % 2 ? 18 : -18}px) rotate(${b.rot + (i % 2 ? 24 : -24)}deg)` },
          ], { duration: 1800 + (i % 5) * 200, delay: 1100 + i * 30, iterations: FLOAT_ROUNDS, direction: 'alternate', easing: 'ease-in-out' }));
        }
      });
      return running.length;
    },
  };
}
