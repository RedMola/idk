// Generates the pixel-art app icons as PNG files without any external packages.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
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

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hex(color) {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

// 32x32 pixel-art source: an ember sword over a dark dungeon tile.
const N = 32;
function buildSource(maskable) {
  const px = new Uint8Array(N * N * 4);
  const put = (x, y, color, alpha = 255) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = (y * N + x) * 4;
    const [r, g, b] = hex(color);
    if (alpha >= 255) {
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    } else {
      // simple alpha blend over what is already there
      const a = alpha / 255;
      px[i] = Math.round(px[i] * (1 - a) + r * a);
      px[i + 1] = Math.round(px[i + 1] * (1 - a) + g * a);
      px[i + 2] = Math.round(px[i + 2] * (1 - a) + b * a);
      px[i + 3] = 255;
    }
  };
  const rect = (x, y, w, h, color, alpha = 255) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, color, alpha);
  };

  // Background with a warm glow behind the blade.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x - 16;
      const dy = y - 19;
      const d = Math.sqrt(dx * dx + dy * dy * 0.85);
      let color = '#100a1c';
      if (d < 17) color = '#1a0f24';
      if (d < 13) color = '#2a1020';
      if (d < 9.5) color = '#451522';
      if (d < 6.5) color = '#69201f';
      // subtle checker tiles on the corners
      if ((x + y) % 2 === 0 && d > 19) color = '#150e24';
      put(x, y, color);
    }
  }
  // ember sparks
  const sparks = [
    [7, 10, '#ff8a3a'], [10, 6, '#ffd166'], [24, 14, '#ff7a2f'], [23, 24, '#ffb347'],
    [6, 20, '#c9432c'], [15, 4, '#ff8a3a'], [27, 8, '#ffd166'], [8, 27, '#ff8a3a'],
  ];
  for (const [x, y, c] of sparks) rect(x, y, x % 3 === 0 ? 2 : 1, 1, c);
  // dark floor shadow
  rect(9, 25, 17, 3, '#07050d', 150);

  // Sword: diagonal pixel blade from lower-left to upper-right.
  const blade = [
    [9, 23, 3, '#ff7a2f'], [10, 21, 3, '#ff9b45'], [11, 19, 3, '#ffd166'], [12, 17, 3, '#fff1c4'],
    [13, 15, 3, '#fff1c4'], [14, 13, 3, '#fff8e0'], [15, 11, 3, '#fff8e0'], [16, 9, 3, '#ffffff'],
    [17, 7, 2, '#ffffff'], [19, 5, 2, '#ffd166'],
  ];
  for (const [x, y, w, c] of blade) {
    rect(x, y, w, 2, '#2a0d16');
  }
  for (const [x, y, w, c] of blade) {
    rect(x, y, w, 1, c);
    rect(x + 1, y + 1, Math.max(1, w - 1), 1, c === '#ff7a2f' ? '#c9432c' : c);
  }
  // bright core
  rect(13, 17, 1, 1, '#ffffff');
  rect(16, 12, 1, 1, '#ffffff');
  // crossguard
  rect(8, 21, 7, 2, '#2a0d16');
  rect(8, 21, 6, 1, '#ffd166');
  rect(9, 22, 5, 1, '#ff9b45');
  rect(12, 24, 2, 3, '#2a0d16');
  rect(13, 24, 1, 2, '#ffd166');
  // grip and pommel
  rect(7, 27, 4, 3, '#2a0d16');
  rect(8, 27, 3, 1, '#8a4d2c');
  rect(8, 28, 2, 1, '#6b3a20');
  rect(6, 28, 2, 2, '#2a0d16');
  rect(7, 28, 1, 1, '#ffd166');

  if (!maskable) {
    // Frame and corner studs for the regular icon.
    rect(0, 0, N, 2, '#07050c');
    rect(0, N - 2, N, 2, '#07050c');
    rect(0, 0, 2, N, '#07050c');
    rect(N - 2, 0, 2, N, '#07050c');
    for (let i = 2; i < N - 2; i++) {
      put(i, 2, '#4a2b52');
      put(2, i, '#3a2145');
      put(i, N - 3, '#24142e');
      put(N - 3, i, '#24142e');
    }
    for (const [x, y] of [[3, 3], [27, 3], [3, 27], [27, 27]]) rect(x, y, 2, 2, '#ffd166');
  }
  return px;
}

function sample(src, size, zoom, bg) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // map destination pixel to the 32x32 source, zooming about the center
      let sx = Math.floor((x + 0.5) / size * N - N / 2) / zoom + N / 2;
      let sy = Math.floor((y + 0.5) / size * N - N / 2) / zoom + N / 2;
      sx = Math.max(0, Math.min(N - 1, Math.floor(sx)));
      sy = Math.max(0, Math.min(N - 1, Math.floor(sy)));
      const si = (sy * N + sx) * 4;
      const di = (y * size + x) * 4;
      if (zoom < 1) {
        // fill the extra border with the dark background color
        const inside = Math.abs(sx - 15.5) < 16 * zoom - 0.5 && Math.abs(sy - 15.5) < 16 * zoom - 0.5;
        if (!inside) {
          const [r, g, b] = hex(bg);
          out[di] = r; out[di + 1] = g; out[di + 2] = b; out[di + 3] = 255;
          continue;
        }
      }
      out[di] = src[si]; out[di + 1] = src[si + 1]; out[di + 2] = src[si + 2]; out[di + 3] = src[si + 3];
    }
  }
  return out;
}

const regular = buildSource(false);
const maskable = buildSource(true);

const targets = [
  ['icon-192.png', 192, regular, 1],
  ['icon-512.png', 512, regular, 1],
  ['apple-touch-icon.png', 180, regular, 1],
  ['favicon-32.png', 32, regular, 1],
  ['icon-maskable-512.png', 512, maskable, 0.76],
];

for (const [name, size, src, zoom] of targets) {
  const rgba = sample(src, size, zoom, '#100a1c');
  writeFileSync(resolve(outDir, name), encodePng(size, size, rgba));
  console.log('wrote', name, size);
}
