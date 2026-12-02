// Progress visuals for the running timer (REWRITE_PLAN §4.3). Phase 4 has
// Ring and Bar; Pie, Frame and Blocks arrive in Phase 6 (until then they
// fall back to Ring).
//
// Each visual is { el, update(fraction, phase) }. update() writes to the DOM
// only when the visible change is at least one device pixel (the plan's
// efficiency rule), so a 1-hour ring touches the DOM every few seconds.

import { svg } from '../dom.js';

export const RING_SIZE = 840;
const RING_R = 388;
const RING_STROKE = 36;
export const RING_C = 2 * Math.PI * RING_R;
export const BAR_WIDTH = 1696; // 1920 − 2 × 112 px side padding

export function createRing() {
  const track = svg('circle', { class: 'ring__track', cx: 420, cy: 420, r: RING_R, 'stroke-width': RING_STROKE, fill: 'none' });
  const fill = svg('circle', {
    class: 'ring__fill',
    cx: 420,
    cy: 420,
    r: RING_R,
    'stroke-width': RING_STROKE,
    fill: 'none',
    'stroke-linecap': 'round',
    'stroke-dasharray': RING_C.toFixed(2),
    transform: 'rotate(-90 420 420)',
  });
  const el = svg('svg', { class: 'ring', width: RING_SIZE, height: RING_SIZE, viewBox: `0 0 ${RING_SIZE} ${RING_SIZE}`, 'aria-hidden': 'true' }, track, fill);
  let lastOffset = null;
  let lastPhase = null;
  return {
    el,
    update(fraction, phase) {
      const offset = RING_C * (1 - fraction);
      if (lastOffset === null || Math.abs(offset - lastOffset) >= 1 || (fraction === 0 && lastOffset !== RING_C)) {
        fill.setAttribute('stroke-dashoffset', offset.toFixed(2));
        // A round cap would leave a dot at 0 %: hide the stroke instead.
        fill.style.opacity = fraction > 0 ? '' : '0';
        lastOffset = offset;
      }
      if (phase !== lastPhase) {
        fill.setAttribute('class', `ring__fill phase-${phase}`);
        lastPhase = phase;
      }
    },
  };
}

export function createBar(doc = document) {
  const fill = doc.createElement('div');
  fill.className = 'bar__fill';
  const el = doc.createElement('div');
  el.className = 'bar';
  el.setAttribute('role', 'progressbar');
  el.appendChild(fill);
  let lastPx = null;
  let lastPhase = null;
  return {
    el,
    update(fraction, phase) {
      const px = Math.round(BAR_WIDTH * fraction);
      if (px !== lastPx) {
        fill.style.transform = `scaleX(${fraction})`;
        el.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
        lastPx = px;
      }
      if (phase !== lastPhase) {
        fill.className = `bar__fill phase-${phase}`;
        lastPhase = phase;
      }
    },
  };
}
