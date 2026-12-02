// Progress visuals for the running timer (REWRITE_PLAN §4.3): Ring, Pie,
// Bar, Frame and Blocks.
//
// Each visual is { el, update(fraction, phase, totalMs) }. update() writes to
// the DOM only when the visible change is at least one device pixel (the
// plan's efficiency rule), so a 1-hour ring touches the DOM every few seconds.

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

// ---------- Pie (mockup "Running — Draining pie") ----------
// Drawn as a circle of radius R/2 with a stroke R wide, so the stroke fills
// the whole disc. Emptying the stroke with stroke-dashoffset (like the
// ring) makes the slice, and lets Smooth progress glide it with CSS.

export const PIE_SIZE = 800;
const PIE_R = 330;
const PIE_C = PIE_SIZE / 2;
export const PIE_DASH = 2 * Math.PI * (PIE_R / 2);

export function createPie() {
  const ticks = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const s = Math.sin(a);
    const co = Math.cos(a);
    ticks.push(svg('line', {
      x1: (PIE_C + 352 * s).toFixed(1), y1: (PIE_C - 352 * co).toFixed(1),
      x2: (PIE_C + 378 * s).toFixed(1), y2: (PIE_C - 378 * co).toFixed(1),
    }));
  }
  const fill = svg('circle', {
    class: 'pie__fill',
    cx: PIE_C,
    cy: PIE_C,
    r: PIE_R / 2,
    fill: 'none',
    'stroke-width': PIE_R,
    'stroke-dasharray': PIE_DASH.toFixed(2),
    transform: `rotate(-90 ${PIE_C} ${PIE_C})`,
  });
  const el = svg('svg', { class: 'pie', width: PIE_SIZE, height: PIE_SIZE, viewBox: `0 0 ${PIE_SIZE} ${PIE_SIZE}`, 'aria-hidden': 'true' },
    svg('g', { class: 'pie__ticks', 'stroke-width': 8, 'stroke-linecap': 'round' }, ticks),
    svg('circle', { class: 'pie__track', cx: PIE_C, cy: PIE_C, r: PIE_R }),
    fill,
    svg('circle', { class: 'pie__hub', cx: PIE_C, cy: PIE_C, r: 36 }));
  const step = 1 / (2 * Math.PI * PIE_R); // one pixel along the rim
  let last = null;
  let lastPhase = null;
  return {
    el,
    update(fraction, phase) {
      if (last === null || Math.abs(fraction - last) >= step || (fraction === 0 && last !== 0)) {
        fill.setAttribute('stroke-dashoffset', (PIE_DASH * (1 - fraction)).toFixed(2));
        last = fraction;
      }
      if (phase !== lastPhase) {
        fill.setAttribute('class', `pie__fill phase-${phase}`);
        lastPhase = phase;
      }
    },
  };
}

// ---------- Frame (mockup "Running — Frame") ----------
// A rounded rectangle around the whole screen that drains back towards
// 12 o'clock. Its length is worked out here rather than with pathLength,
// which older TV engines don't apply to dashes.

export const FRAME = { x0: 64, y0: 40, x1: 1856, y1: 960, r: 64 };

export function framePath(f = FRAME) {
  const cx = (f.x0 + f.x1) / 2;
  return `M${cx} ${f.y0} H${f.x1 - f.r} A${f.r} ${f.r} 0 0 1 ${f.x1} ${f.y0 + f.r} V${f.y1 - f.r} `
    + `A${f.r} ${f.r} 0 0 1 ${f.x1 - f.r} ${f.y1} H${f.x0 + f.r} A${f.r} ${f.r} 0 0 1 ${f.x0} ${f.y1 - f.r} `
    + `V${f.y0 + f.r} A${f.r} ${f.r} 0 0 1 ${f.x0 + f.r} ${f.y0} Z`;
}

export function frameLength(f = FRAME) {
  return 2 * (f.x1 - f.x0 - 2 * f.r) + 2 * (f.y1 - f.y0 - 2 * f.r) + 2 * Math.PI * f.r;
}

export function createFrame() {
  const d = framePath();
  const len = frameLength();
  const fill = svg('path', { class: 'frame__fill', d, fill: 'none', 'stroke-width': 28, 'stroke-linecap': 'round', 'stroke-dasharray': len.toFixed(2) });
  const el = svg('svg', { class: 'frame', width: 1920, height: 1080, viewBox: '0 0 1920 1080', 'aria-hidden': 'true' },
    svg('path', { class: 'frame__track', d, fill: 'none', 'stroke-width': 28 }), fill);
  let lastOffset = null;
  let lastPhase = null;
  return {
    el,
    update(fraction, phase) {
      const offset = len * (1 - fraction);
      if (lastOffset === null || Math.abs(offset - lastOffset) >= 1 || (fraction === 0 && lastOffset !== len)) {
        fill.setAttribute('stroke-dashoffset', offset.toFixed(2));
        fill.style.opacity = fraction > 0 ? '' : '0';
        lastOffset = offset;
      }
      if (phase !== lastPhase) {
        fill.setAttribute('class', `frame__fill phase-${phase}`);
        lastPhase = phase;
      }
    },
  };
}

// ---------- Blocks ----------
// Tiles that go out one by one. A whole-minute timer of 2–12 minutes gets
// one tile per minute, so a child can count the minutes left; anything
// else gets ten tiles.

export const MAX_BLOCKS = 12;

export function blockCount(totalMs) {
  const min = totalMs / 60_000;
  return min === Math.floor(min) && min >= 2 && min <= MAX_BLOCKS ? min : 10;
}

/** How many tiles are still lit. */
export function blocksLit(fraction, count) {
  if (fraction <= 0) return 0;
  return Math.min(count, Math.ceil(fraction * count - 1e-9));
}

export function createBlocks(doc = document) {
  const el = doc.createElement('div');
  el.className = 'blocks';
  el.setAttribute('role', 'progressbar');
  let tiles = [];
  let count = 0;
  let lastLit = null;
  let lastPhase = null;

  function build(n) {
    while (el.firstChild) el.removeChild(el.firstChild);
    tiles = [];
    for (let i = 0; i < n; i++) {
      const fill = doc.createElement('span');
      fill.className = 'block__fill';
      const tile = doc.createElement('span');
      tile.className = 'block';
      tile.appendChild(fill);
      el.appendChild(tile);
      tiles.push(fill);
    }
    count = n;
    lastLit = null;
    lastPhase = null;
  }

  return {
    el,
    update(fraction, phase, totalMs) {
      const n = blockCount(totalMs || 0);
      if (n !== count) build(n);
      const lit = blocksLit(fraction, n);
      if (lit !== lastLit) {
        tiles.forEach((t, i) => {
          if (i < lit) t.classList.remove('is-out');
          else t.classList.add('is-out');
        });
        el.setAttribute('aria-valuenow', String(lit));
        el.setAttribute('aria-valuemax', String(n));
        lastLit = lit;
      }
      if (phase !== lastPhase) {
        el.setAttribute('class', `blocks blocks--${phase}`);
        lastPhase = phase;
      }
    },
  };
}
