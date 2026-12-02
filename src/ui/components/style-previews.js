// Little pictures of each progress style for the Settings cards (mockup
// "Settings" → Progress style). Static, trusted SVG markup; colours come
// from theme variables through the pv-* classes in screens.css.

const T = (y, size, label = '42:00') =>
  `<text x="60" y="${y}" text-anchor="middle" font-size="${size}" font-weight="900" class="pv-text">${label}</text>`;

const FRAME_PATH = 'M60 24 H96 A14 14 0 0 1 110 38 V82 A14 14 0 0 1 96 96 H24 A14 14 0 0 1 10 82 V38 A14 14 0 0 1 24 24 Z';

function blocks() {
  let out = '';
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      const on = row === 0 || col < 2;
      out += `<rect x="${6 + col * 22}" y="${36 + row * 28}" width="18" height="18" rx="5" class="${on ? 'pv-fill' : 'pv-track'}"/>`;
    }
  }
  return out;
}

const PICTURES = {
  ring: '<circle cx="60" cy="60" r="46" fill="none" class="pv-track-s" stroke-width="12"/>'
    + '<circle cx="60" cy="60" r="46" fill="none" class="pv-fill-s" stroke-width="12" stroke-linecap="round" stroke-dasharray="289" stroke-dashoffset="87" transform="rotate(-90 60 60)"/>',
  pie: '<circle cx="60" cy="60" r="52" class="pv-track"/><path d="M60 60 L60 8 A52 52 0 0 1 109.45 76.07 Z" class="pv-fill"/>',
  bar: `${T(48, 28)}<rect x="10" y="68" width="100" height="16" rx="8" class="pv-track"/><rect x="10" y="68" width="70" height="16" rx="8" class="pv-fill"/>`,
  frame: `<path d="${FRAME_PATH}" fill="none" class="pv-track-s" stroke-width="8"/>`
    + `<path d="${FRAME_PATH}" fill="none" class="pv-fill-s" stroke-width="8" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="30"/>${T(69, 26)}`,
  blocks: blocks(),
  none: T(72, 34),
};

export function stylePreview(id) {
  return `<svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">${PICTURES[id] || ''}</svg>`;
}
