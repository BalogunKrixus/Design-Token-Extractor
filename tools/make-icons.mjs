/**
 * Generates the extension icons: three swatch chips stacked back to front.
 *
 *   node tools/make-icons.mjs
 *
 * Rasterised with 4x4 supersampled signed-distance coverage — no canvas, no
 * dependencies — and written as 8-bit RGBA PNGs.
 *
 * The chips are separated by a transparent gap rather than by opacity, so the
 * stack stays legible at 16px against a light or a dark toolbar. Opacity ramps
 * look better at 128px and turn to mush at the size that actually ships.
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');

/* ------------------------------------------------------ geometry (24 units) */

/** Back to front. Each chip is a rounded square, offset up and to the right. */
const CHIPS = [
  { x: 2.4, y: 8.6, size: 10.6, r: 2.7, rgb: [0xF0, 0xCE, 0x9B] },
  { x: 6.7, y: 6.1, size: 10.6, r: 2.7, rgb: [0xD9, 0x9C, 0x46] },
  { x: 11.0, y: 3.6, size: 10.6, r: 2.7, rgb: [0xA9, 0x6A, 0x18] },
];

/** Signed distance to a rounded rectangle: negative inside. */
function sdRoundRect(px, py, chip) {
  const hx = chip.size / 2;
  const hy = chip.size / 2;
  const cx = chip.x + hx;
  const cy = chip.y + hy;

  const qx = Math.abs(px - cx) - (hx - chip.r);
  const qy = Math.abs(py - cy) - (hy - chip.r);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return outside + Math.min(Math.max(qx, qy), 0) - chip.r;
}

/* -------------------------------------------------------------- rasterise */

function render(size) {
  // The gap has to hold at least one device pixel at every size, or the chips
  // fuse into one blob exactly where the stack needs to read as three.
  const gap = Math.max(0.9, (24 / size) * 1.25);

  const SS = 4;
  const scale = 24 / size;
  const px = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Accumulate premultiplied colour across the subsamples so an edge
      // between two chips antialiases between their two colours, not between
      // a colour and black.
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const ux = (x + (sx + 0.5) / SS) * scale;
          const uy = (y + (sy + 0.5) / SS) * scale;

          // Frontmost chip covering this subsample wins.
          let hit = -1;
          for (let i = CHIPS.length - 1; i >= 0; i--) {
            if (sdRoundRect(ux, uy, CHIPS[i]) <= 0) {
              hit = i;
              break;
            }
          }
          if (hit === -1) continue;

          // Knock out a gap wherever a chip in front comes close.
          let shadowed = false;
          for (let i = hit + 1; i < CHIPS.length; i++) {
            if (sdRoundRect(ux, uy, CHIPS[i]) <= gap) {
              shadowed = true;
              break;
            }
          }
          if (shadowed) continue;

          const c = CHIPS[hit].rgb;
          r += c[0];
          g += c[1];
          b += c[2];
          a += 1;
        }
      }

      if (a === 0) continue;
      const i = (y * size + x) * 4;
      px[i] = Math.round(r / a);
      px[i + 1] = Math.round(g / a);
      px[i + 2] = Math.round(b / a);
      px[i + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return px;
}

/* ------------------------------------------------------------- PNG encoder */

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // truecolour + alpha
  ihdr[10] = 0;  // deflate
  ihdr[11] = 0;  // adaptive filtering
  ihdr[12] = 0;  // no interlace

  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter type 0 per scanline
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* -------------------------------------------------------------------- run */

mkdirSync(OUT, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  const file = join(OUT, `icon-${size}.png`);
  writeFileSync(file, encodePng(size, render(size)));
  console.log(`  icon-${size}.png`);
}
// The store listing wants the mark at 128 with breathing room around it.
writeFileSync(join(OUT, 'store-icon-128.png'), encodePng(128, render(128)));
console.log('  store-icon-128.png');
