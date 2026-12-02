// Generates src/assets/icon.png (512x512): the ring logo from the mockups on
// the Midnight background. No image libraries — draws with 4x4 supersampling
// and writes the PNG by hand. Placeholder until store artwork (Phase 7).
//   node scripts/make-icon.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';

const SIZE = 512;
const SS = 4;
const BG = [0x0b, 0x10, 0x20];
const TRACK = [0x1e, 0x27, 0x40];
const ACCENT = [0x3d, 0xdb, 0xb4];

const cx = SIZE / 2;
const cy = SIZE / 2;
const R = 170; // ring centre radius
const W = 56; // ring thickness
const CORNER = 112; // background corner radius
const ARC_END = (300 / 360) * Math.PI * 2; // accent arc: from 12 o'clock, clockwise 300°

function sample(x, y) {
  // Rounded-square background; outside it is transparent.
  const qx = Math.max(Math.abs(x - cx) - (cx - CORNER), 0);
  const qy = Math.max(Math.abs(y - cy) - (cy - CORNER), 0);
  if (qx * qx + qy * qy > CORNER * CORNER) return null;

  const dx = x - cx;
  const dy = y - cy;
  const d = Math.sqrt(dx * dx + dy * dy);
  const inBand = Math.abs(d - R) <= W / 2;
  if (inBand) {
    let a = Math.atan2(dx, -dy); // 0 at 12 o'clock, clockwise
    if (a < 0) a += Math.PI * 2;
    if (a <= ARC_END) return ACCENT;
  }
  // Round caps on the accent arc (checked before the track so they overlap it).
  for (const t of [0, ARC_END]) {
    const ex = cx + R * Math.sin(t);
    const ey = cy - R * Math.cos(t);
    if ((x - ex) ** 2 + (y - ey) ** 2 <= (W / 2) ** 2) return ACCENT;
  }
  return inBand ? TRACK : BG;
}

const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = sample(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }
      }
    }
    const n = SS * SS;
    const covered = a / 255;
    const o = y * (SIZE * 4 + 1) + 1 + x * 4;
    raw[o] = covered ? Math.round(r / covered) : 0;
    raw[o + 1] = covered ? Math.round(g / covered) : 0;
    raw[o + 2] = covered ? Math.round(b / covered) : 0;
    raw[o + 3] = Math.round(a / n);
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
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = new URL('../src/assets/icon.png', import.meta.url);
await mkdir(new URL('.', out), { recursive: true });
await writeFile(out, png);
console.log(`Wrote src/assets/icon.png (${(png.length / 1024).toFixed(1)} KB)`);
