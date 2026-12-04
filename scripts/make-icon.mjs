// Generates src/assets/icon.png: an amber stopwatch whose mint wedge is the
// time left (like the Pie style), with an amber hand outlined in the dark
// face colour so it stands out from the mint. 512 x 423, the size Samsung's
// TV store asks for (keep it under 300 KB). Chosen 2026-12-04.
//
// No image libraries: each pixel is 4 x 4 supersampled against simple
// shapes, and the PNG is written by hand.
//   node scripts/make-icon.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

const W = 512;
const H = 423;
const SS = 4;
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

// ---------- The stopwatch, drawn bottom layer first ----------

const cx = 256;
const cy = 236;
const R = 136; // case radius
const LEFT = (2 / 3) * TAU; // time left: 12 o'clock round to 8 o'clock
const top = cy - R - 52;

const LAYERS = [
  [any(segment(cx, top + 40, cx, top + 18, 24), segment(cx - 26, top + 8, cx + 26, top + 8, 26)), AMBER], // crown
  [radial(cx, cy, R + 6, R + 30, TAU / 8, 24), AMBER], // side button
  [disk(cx, cy, R + 14), AMBER], // case
  [disk(cx, cy, R - 12), FACE],
  [wedge(cx, cy, R - 30, 0, LEFT), MINT],
  [any(...[0, 1, 2, 3].map((i) => radial(cx, cy, R - 24, R - 6, (i * TAU) / 4, 10))), AMBER], // 12, 3, 6, 9
  [any(radial(cx, cy, 0, R - 26, LEFT, 30), disk(cx, cy, 26)), FACE], // the hand's dark outline
  [any(radial(cx, cy, 0, R - 30, LEFT, 16), disk(cx, cy, 18)), AMBER], // hand and hub
];

function colourAt(x, y) {
  let c = TOP.map((t, i) => t + (BOTTOM[i] - t) * (y / H));
  for (const [shape, colour] of LAYERS) if (shape(x, y)) c = colour;
  return c;
}

// ---------- Raster and PNG ----------

const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 3 + 1)] = 0; // filter: none
  for (let x = 0; x < W; x++) {
    const sum = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = colourAt(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
        sum[0] += c[0];
        sum[1] += c[1];
        sum[2] += c[2];
      }
    }
    const o = y * (W * 3 + 1) + 1 + x * 3;
    for (let i = 0; i < 3; i++) raw[o + i] = Math.round(sum[i] / (SS * SS));
  }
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

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // RGB
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = new URL('../src/assets/icon.png', import.meta.url);
await mkdir(new URL('.', out), { recursive: true });
await writeFile(out, png);
console.log(`Wrote src/assets/icon.png (${W} x ${H}, ${(png.length / 1024).toFixed(1)} KB)`);
