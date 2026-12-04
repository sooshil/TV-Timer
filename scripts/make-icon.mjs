// Draws the app's artwork: an amber stopwatch whose mint wedge is the time
// left (like the Pie style), with an amber hand outlined in the dark face
// colour so it stands out from the mint. Design chosen 2026-12-04.
//
//   src/assets/icon.png                    512 x 423  app icon (config.xml; Seller Office 512x423 icon)
//   store/logo-1920x1080.png              1920 x 1080 Seller Office logo: transparent RGBA, inside the squircle mask
//   store/icon-background-1920x1080.png   1920 x 1080 Seller Office background behind that logo (RGB)
//   store/background-1920x1080.jpg        1920 x 1080 Seller Office detail-page background; the left 40 %
//                                                     gets Samsung's dark overlay, so the picture sits right
//
// Samsung's limits: PNGs under 300 KB, the detail background under 2 MB.
// No image libraries: each pixel is supersampled against simple shapes, and
// the PNG is written by hand (macOS `sips` makes the JPG).
//   node scripts/make-icon.mjs
import { execFileSync } from 'node:child_process';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

const TAU = Math.PI * 2;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const TOP = hex('#0B1020'); // Midnight background, a little lighter at the bottom
const BOTTOM = hex('#161E3A');
const FACE = hex('#10162B');
const AMBER = hex('#FBBF24');
const MINT = hex('#3DDBB4');

// ---------- Shapes: (x, y) => inside? ----------

const disk = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const angleOf = (cx, cy, x, y) => {
  const a = Math.atan2(x - cx, cy - y); // 0 at 12 o'clock, clockwise
  return a < 0 ? a + TAU : a;
};
const wedge = (cx, cy, r, a0, a1) => (x, y) => disk(cx, cy, r)(x, y) && angleOf(cx, cy, x, y) >= a0 && angleOf(cx, cy, x, y) <= a1;
const polar = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
/** A line with round ends (a capsule). */
const segment = (x0, y0, x1, y1, w) => (x, y) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2 <= (w / 2) ** 2;
};
const radial = (cx, cy, r0, r1, a, w) => segment(...polar(cx, cy, r0, a), ...polar(cx, cy, r1, a), w);
const any = (...shapes) => (x, y) => shapes.some((s) => s(x, y));

// ---------- The stopwatch ----------

/**
 * Layers, bottom first, for a stopwatch whose case centre is (cx, cy) at
 * scale s. At s = 1 it spans 351 px tall: 201 above the centre (to the top
 * of the crown) and 150 below.
 */
function stopwatch(cx, cy, s) {
  const R = 136 * s; // case radius
  const k = (n) => n * s;
  const LEFT = (2 / 3) * TAU; // time left: 12 o'clock round to 8 o'clock
  const top = cy - R - k(52);
  return [
    [any(segment(cx, top + k(40), cx, top + k(18), k(24)), segment(cx - k(26), top + k(8), cx + k(26), top + k(8), k(26))), AMBER], // crown
    [radial(cx, cy, R + k(6), R + k(30), TAU / 8, k(24)), AMBER], // side button
    [disk(cx, cy, R + k(14)), AMBER], // case
    [disk(cx, cy, R - k(12)), FACE],
    [wedge(cx, cy, R - k(30), 0, LEFT), MINT],
    [any(...[0, 1, 2, 3].map((i) => radial(cx, cy, R - k(24), R - k(6), (i * TAU) / 4, k(10)))), AMBER], // 12, 3, 6, 9
    [any(radial(cx, cy, 0, R - k(26), LEFT, k(30)), disk(cx, cy, k(26))), FACE], // the hand's dark outline
    [any(radial(cx, cy, 0, R - k(30), LEFT, k(16)), disk(cx, cy, k(18))), AMBER], // hand and hub
  ];
}

// ---------- Raster and PNG ----------

/**
 * Render layers at w x h. With `transparent`, pixels no shape covers are
 * see-through (RGBA); otherwise they show the Midnight gradient (RGB).
 */
function render(w, h, layers, { transparent = false, ss = 4 } = {}) {
  const ch = transparent ? 4 : 3;
  const raw = Buffer.alloc((w * ch + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * ch + 1)] = 0; // filter: none
    const bg = TOP.map((t, i) => t + (BOTTOM[i] - t) * (y / h));
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      let covered = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = x + (sx + 0.5) / ss;
          const py = y + (sy + 0.5) / ss;
          let c = transparent ? null : bg;
          for (const [shape, colour] of layers) if (shape(px, py)) c = colour;
          if (c) {
            sum[0] += c[0];
            sum[1] += c[1];
            sum[2] += c[2];
            covered++;
          }
        }
      }
      const o = y * (w * ch + 1) + 1 + x * ch;
      for (let i = 0; i < 3; i++) raw[o + i] = covered ? Math.round(sum[i] / covered) : 0;
      if (transparent) raw[o + 3] = Math.round((255 * covered) / (ss * ss));
    }
  }
  return png(w, h, raw, transparent);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, raw, alpha) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = alpha ? 6 : 2; // RGBA or RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Files ----------

const root = new URL('..', import.meta.url).pathname;

async function save(path, data, limitKb) {
  await mkdir(new URL('.', new URL(path, `file://${root}`)), { recursive: true });
  await writeFile(root + path, data);
  report(path, data.length, limitKb);
}

function report(path, bytes, limitKb) {
  const kb = bytes / 1024;
  console.log(`Wrote ${path} (${kb.toFixed(1)} KB)${kb > limitKb ? `  <- over Samsung's ${limitKb} KB limit` : ''}`);
}

// The app icon: the stopwatch fills the 512 x 423 frame.
await save('src/assets/icon.png', render(512, 423, stopwatch(256, 236, 1)), 300);

// Seller Office logo: about 600 px tall, centred, well inside the squircle mask.
await save('store/logo-1920x1080.png', render(1920, 1080, stopwatch(960, 583, 1.7), { transparent: true, ss: 3 }), 300);

// Seller Office background behind that logo: just the Midnight gradient.
await save('store/icon-background-1920x1080.png', render(1920, 1080, [], { ss: 1 }), 300);

// Detail-page background: a big stopwatch in the right 60 %.
const detailPng = root + 'store/.background-1920x1080.png';
await writeFile(detailPng, render(1920, 1080, stopwatch(1340, 584, 2.2), { ss: 3 }));
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', detailPng, '--out', root + 'store/background-1920x1080.jpg'], { stdio: 'ignore' });
await rm(detailPng);
report('store/background-1920x1080.jpg', (await stat(root + 'store/background-1920x1080.jpg')).size, 2048);
