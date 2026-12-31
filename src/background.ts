// Bright pre-rendered pixel stages (sunny meadow, snowy field, twilight castle)
// plus animated campfire / crystal lights. Everything stays crisp pixel art.

export interface FloorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Torch {
  x: number;
  y: number;
}

export interface BgTheme {
  id: string;
  tint: string;
  tintAlpha: number;
  rune: string;
  runeCore: string;
  diamond: string;
  torchLight: [string, string, string];
  flames: [string, string, string, string];
  spark: string;
  emberA: string;
  emberB: string;
  pulseA: string;
  pulseB: string;
}

/** One palette per stage: sunny meadow, snowfield and twilight castle. */
export const BG_THEMES: BgTheme[] = [
  {
    id: 'meadow',
    tint: '',
    tintAlpha: 0,
    rune: '#fff6fb',
    runeCore: '#ff5a8a',
    diamond: '#ffe08a',
    torchLight: ['255,200,120', '255,150,60', '255,110,40'],
    flames: ['#ff8a3a', '#ffc04a', '#ffe08a', '#fff6d8'],
    spark: '#fff1a8',
    emberA: '#fff6d8',
    emberB: '#ffd1e8',
    pulseA: '255,246,251',
    pulseB: '255,90,138',
  },
  {
    id: 'snow',
    tint: '',
    tintAlpha: 0,
    rune: '#ffffff',
    runeCore: '#5bc8ff',
    diamond: '#bff3ff',
    torchLight: ['140,220,255', '80,170,255', '40,100,220'],
    flames: ['#4fb6ff', '#7be8ff', '#c9f6ff', '#ffffff'],
    spark: '#ffffff',
    emberA: '#ffffff',
    emberB: '#c9ecff',
    pulseA: '255,255,255',
    pulseB: '90,200,255',
  },
  {
    id: 'twilight',
    tint: '',
    tintAlpha: 0,
    rune: '#ffd1f4',
    runeCore: '#ffe08a',
    diamond: '#ff9be8',
    torchLight: ['255,120,200', '200,80,220', '140,60,180'],
    flames: ['#c46aff', '#ff7ad0', '#ffb3f0', '#fff0ff'],
    spark: '#ffe08a',
    emberA: '#ffd1f4',
    emberB: '#ff9be8',
    pulseA: '255,209,244',
    pulseB: '255,224,138',
  },
];

export interface Background {
  canvas: HTMLCanvasElement;
  W: number;
  H: number;
  floor: FloorRect;
  torches: Torch[];
  rune: { x: number; y: number; r: number };
  theme: BgTheme;
}

const TAU = Math.PI * 2;

function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function pick<T>(arr: T[], n: number): T {
  return arr[Math.min(arr.length - 1, Math.floor(n * arr.length))];
}

export function getFloor(W: number, H: number): FloorRect {
  return { x: 12, y: 30, w: W - 24, h: H - 42 };
}

interface RingOpts {
  segments?: number;
  size?: number;
  squash?: number;
  rotation?: number;
  from?: number;
  to?: number;
}

/** Pixel-perfect ring drawn from little square pixels (not a smooth arc). */
export function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number,
  opts: RingOpts = {},
): void {
  const segments = opts.segments ?? 16;
  const size = opts.size ?? 2;
  const squash = opts.squash ?? 0.62;
  const rotation = opts.rotation ?? 0;
  const from = opts.from ?? 0;
  const to = opts.to ?? TAU;
  if (alpha <= 0.004 || r <= 0.5) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = color;
  const half = size / 2;
  for (let i = 0; i < segments; i++) {
    const f = (i + 0.5) / segments;
    const a = from + (to - from) * f + rotation;
    const x = Math.round(cx + Math.cos(a) * r - half);
    const y = Math.round(cy + Math.sin(a) * r * squash - half);
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

function drawRune(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  color: string,
  alpha: number,
  core = '#ff5a8a',
  diamond = '#ffe08a',
): void {
  drawPixelRing(g, cx, cy, R, color, alpha, { segments: 28, size: 2, squash: 0.6 });
  drawPixelRing(g, cx, cy, R * 0.72, color, alpha * 0.8, { segments: 20, size: 2, squash: 0.6, rotation: 0.15 });
  drawPixelRing(g, cx, cy, R * 0.38, core, alpha * 0.95, { segments: 12, size: 2, squash: 0.6, rotation: -0.2 });
  // Four cardinal diamonds.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const x = Math.round(cx + Math.cos(a) * R * 0.86);
    const y = Math.round(cy + Math.sin(a) * R * 0.86 * 0.6);
    g.globalAlpha = alpha;
    g.fillStyle = diamond;
    g.fillRect(x - 2, y - 1, 5, 3);
    g.fillRect(x - 1, y - 2, 3, 5);
  }
  g.globalAlpha = 1;
}

/** Small stacked-triangle pine tree for the snow / meadow skylines. */
function drawPine(
  g: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  scale: number,
  cols: [string, string, string],
  snow: boolean,
): void {
  const w = Math.round(7 * scale);
  const h = Math.round(6 * scale);
  g.fillStyle = '#7a5a3a';
  g.fillRect(x - 1, baseY - Math.round(3 * scale), 3, Math.round(3 * scale));
  const tiers: Array<[number, number, string]> = [
    [baseY - Math.round(16 * scale), w, cols[0]],
    [baseY - Math.round(11 * scale), w + 4, cols[1]],
    [baseY - Math.round(6 * scale), w + 8, cols[2]],
  ];
  for (const [topY, width, col] of tiers) {
    for (let i = 0; i < h; i++) {
      const rw = Math.max(1, Math.round(((i + 1) / h) * width));
      g.fillStyle = col;
      g.fillRect(Math.round(x - rw / 2), topY + i, rw, 1);
    }
    if (snow) {
      g.fillStyle = '#ffffff';
      g.fillRect(x - 1, topY, 2, 1);
      g.fillStyle = '#d9eeff';
      g.fillRect(x - 2, topY + 1, 4, 1);
    }
  }
}

function drawFlower(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  petal: string,
  center: string,
): void {
  g.fillStyle = '#3f8f3a';
  g.fillRect(x, y + 2, 1, 3);
  g.fillStyle = petal;
  g.fillRect(x - 2, y, 2, 2);
  g.fillRect(x + 1, y, 2, 2);
  g.fillRect(x - 1, y - 2, 2, 2);
  g.fillRect(x - 1, y + 2, 2, 1);
  g.fillStyle = center;
  g.fillRect(x, y, 1, 2);
}

function star(g: CanvasRenderingContext2D, x: number, y: number, color: string, big = false): void {
  g.fillStyle = color;
  g.fillRect(x - 1, y, 3, 1);
  g.fillRect(x, y - 1, 1, 3);
  if (big) {
    g.fillRect(x - 2, y, 5, 1);
    g.fillRect(x, y - 2, 1, 5);
  }
}

function buildMeadow(g: CanvasRenderingContext2D, W: number, H: number, floor: FloorRect): void {
  const fy = floor.y - 12;

  // Grass surround.
  g.fillStyle = '#69b84c';
  g.fillRect(0, 0, W, H);

  // Bright sky strip on top.
  g.fillStyle = '#b9e9ff';
  g.fillRect(0, 0, W, floor.y - 8);
  g.fillStyle = '#e4f7ff';
  g.fillRect(0, floor.y - 16, W, 8);
  for (let i = 0; i < Math.ceil(W / 72); i++) {
    const cx = ((i * 72 + 18) % Math.max(1, W - 30)) + 4;
    g.fillStyle = '#ffffff';
    g.fillRect(cx, 12, 20, 4);
    g.fillRect(cx + 4, 9, 11, 3);
    g.fillStyle = '#dcf3ff';
    g.fillRect(cx + 2, 16, 16, 2);
  }

  // Wooden fence across the horizon.
  g.fillStyle = '#8a5a32';
  g.fillRect(0, fy, W, 1);
  g.fillStyle = '#efb974';
  g.fillRect(0, fy + 1, W, 3);
  g.fillStyle = '#d29850';
  g.fillRect(0, fy + 4, W, 1);
  g.fillStyle = '#8a5a32';
  g.fillRect(0, fy + 5, W, 1);
  g.fillStyle = '#efb974';
  g.fillRect(0, fy + 6, W, 3);
  g.fillStyle = '#d29850';
  g.fillRect(0, fy + 9, W, 1);
  for (let px = 6; px < W; px += 26) {
    g.fillStyle = '#9a6538';
    g.fillRect(px, fy - 3, 6, floor.y - fy - 1);
    g.fillStyle = '#e8b06a';
    g.fillRect(px + 1, fy - 2, 4, floor.y - fy - 3);
    g.fillStyle = '#7a4a2a';
    g.fillRect(px, fy - 4, 6, 2);
  }
  // Bushes along the fence line.
  for (let bx = 10; bx < W; bx += 52) {
    g.fillStyle = '#4fa83a';
    g.fillRect(bx, fy + 2, 14, 8);
    g.fillRect(bx + 3, fy, 8, 3);
    g.fillStyle = '#62c04a';
    g.fillRect(bx + 2, fy + 3, 5, 2);
    g.fillStyle = '#ffb3c8';
    g.fillRect(bx + 4, fy + 2, 2, 2);
    g.fillRect(bx + 10, fy + 5, 2, 2);
  }

  // Floor tiles: sunny grass with dirt patches, tufts and flowers.
  const cols = ['#8fdc5e', '#86d556', '#98e267', '#80cf50'];
  const ts = 16;
  for (let ty = 0; ty < floor.h; ty += ts) {
    for (let tx = 0; tx < floor.w; tx += ts) {
      const ix = Math.floor(tx / ts);
      const iy = Math.floor(ty / ts);
      const w = Math.min(ts, floor.w - tx);
      const h = Math.min(ts, floor.h - ty);
      const x = floor.x + tx;
      const y = floor.y + ty;
      const hv = hash2(ix, iy, 3);
      g.fillStyle = pick(cols, hv);
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.20)';
      g.fillRect(x, y, w, 1);
      g.fillStyle = 'rgba(47,120,40,0.16)';
      g.fillRect(x, y + h - 1, w, 1);
      g.fillRect(x + w - 1, y, 1, h);

      const r = hash2(ix, iy, 17);
      if (r < 0.16) {
        // Warm dirt patch.
        g.fillStyle = '#ecd196';
        g.fillRect(x + 1, y + 2, w - 3, h - 4);
        g.fillStyle = '#f6e3b4';
        g.fillRect(x + 2, y + 3, w - 6, 2);
        g.fillStyle = '#d2b070';
        g.fillRect(x + 3, y + h - 5, w - 7, 1);
        g.fillRect(x + 6 + Math.floor(hash2(ix, iy, 71) * 5), y + 6, 2, 1);
      } else if (r < 0.24) {
        // Grass tuft.
        g.fillStyle = '#4fa83a';
        g.fillRect(x + 5, y + 9, 1, 4);
        g.fillRect(x + 7, y + 8, 1, 5);
        g.fillRect(x + 9, y + 10, 1, 3);
      } else if (r > 0.86) {
        drawFlower(
          g,
          x + 6 + Math.floor(hash2(ix, iy, 31) * 4),
          y + 6 + Math.floor(hash2(ix, iy, 41) * 3),
          pick(['#ffffff', '#fff1a8', '#ffb3d1', '#c9b3ff'], r),
          '#ffb347',
        );
      } else if (r > 0.8) {
        g.fillStyle = '#ffffff';
        g.fillRect(x + 4, y + 5, 2, 2);
        g.fillRect(x + 5, y + 4, 2, 2);
      }
    }
  }

  // Soft green inner border.
  g.fillStyle = 'rgba(47,120,40,0.22)';
  g.fillRect(floor.x, floor.y, floor.w, 2);
  g.fillRect(floor.x, floor.y + floor.h - 2, floor.w, 2);
  g.fillRect(floor.x, floor.y, 2, floor.h);
  g.fillRect(floor.x + floor.w - 2, floor.y, 2, floor.h);

  // Side grass strips with little (non-colliding) flowers.
  for (let y = floor.y + 2; y < floor.y + floor.h - 4; y += 11) {
    g.fillStyle = '#4fa83a';
    g.fillRect(1 + Math.floor(hash2(y, 3, 9) * 5), y, 4, 3);
    g.fillStyle = '#77cc58';
    g.fillRect(2 + Math.floor(hash2(y, 5, 9) * 4), y, 2, 1);
  }
  for (let y = floor.y + 6; y < floor.y + floor.h - 4; y += 19) {
    drawFlower(g, W - 6, y, '#fff1a8', '#ff8a3a');
    drawFlower(g, 6, y + 9, '#ffffff', '#ffb347');
  }
  // Bottom grass strip.
  const by = floor.y + floor.h;
  g.fillStyle = '#69b84c';
  g.fillRect(0, by, W, H - by);
  g.fillStyle = '#4fa83a';
  for (let x = 6; x < W; x += 17) {
    g.fillRect(x, by + 3 + (x % 3), 5, 2);
    g.fillRect(x + 2, by + 2 + (x % 3), 1, 2);
  }
  for (let x = 14; x < W - 10; x += 46) {
    drawFlower(g, x, by + 4, pick(['#ffffff', '#ffb3d1', '#fff1a8'], hash2(x, 1, 5)), '#ffb347');
  }
}

function buildSnow(g: CanvasRenderingContext2D, W: number, H: number, floor: FloorRect): void {
  // Pale winter surround.
  g.fillStyle = '#cfe6fb';
  g.fillRect(0, 0, W, H);

  // Sky strip with snowy hills.
  g.fillStyle = '#bfe2fb';
  g.fillRect(0, 0, W, floor.y - 12);
  g.fillStyle = '#e2f2ff';
  g.fillRect(0, floor.y - 20, W, 8);
  for (let i = 0; i < Math.ceil(W / 80); i++) {
    const cx = ((i * 80 + 20) % Math.max(1, W - 36)) + 4;
    g.fillStyle = '#ffffff';
    g.fillRect(cx, 10, 22, 4);
    g.fillRect(cx + 5, 7, 12, 3);
    g.fillStyle = '#d3ebff';
    g.fillRect(cx + 2, 14, 18, 2);
  }

  // Pine trees and a frosted fence behind the field.
  for (let px = 16; px < W - 8; px += 38) {
    const s = 0.85 + hash2(px, 2, 5) * 0.35;
    drawPine(g, px, floor.y - 2, s, ['#3f8f78', '#347c64', '#2c6c56'], true);
  }
  const fy = floor.y - 11;
  g.fillStyle = '#6d8fb5';
  g.fillRect(0, fy, W, 1);
  g.fillStyle = '#b9d6f0';
  g.fillRect(0, fy + 1, W, 3);
  g.fillStyle = '#ffffff';
  g.fillRect(0, fy, W, 1);
  g.fillStyle = '#8fb0d2';
  g.fillRect(0, fy + 4, W, 1);
  for (let px = 10; px < W; px += 34) {
    g.fillStyle = '#7c9cc0';
    g.fillRect(px, fy - 2, 5, floor.y - fy - 1);
    g.fillStyle = '#d2e6f8';
    g.fillRect(px + 1, fy - 1, 3, floor.y - fy - 2);
    g.fillStyle = '#ffffff';
    g.fillRect(px - 1, fy - 4, 7, 2);
  }

  // Snow tiles with ice patches and sparkles.
  const cols = ['#f6fbff', '#ecf5ff', '#fbfdff', '#e4f0ff'];
  const ts = 16;
  for (let ty = 0; ty < floor.h; ty += ts) {
    for (let tx = 0; tx < floor.w; tx += ts) {
      const ix = Math.floor(tx / ts);
      const iy = Math.floor(ty / ts);
      const w = Math.min(ts, floor.w - tx);
      const h = Math.min(ts, floor.h - ty);
      const x = floor.x + tx;
      const y = floor.y + ty;
      const hv = hash2(ix, iy, 7);
      g.fillStyle = pick(cols, hv);
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(x, y, w, 1);
      g.fillStyle = 'rgba(108,160,214,0.28)';
      g.fillRect(x, y + h - 1, w, 1);
      g.fillRect(x + w - 1, y, 1, h);

      const r = hash2(ix, iy, 23);
      if (r < 0.15) {
        // Frozen puddle.
        g.fillStyle = '#a9dcf7';
        g.fillRect(x + 1, y + 2, w - 3, h - 4);
        g.fillStyle = '#cdefff';
        g.fillRect(x + 3, y + 4, w - 8, 2);
        g.fillStyle = '#ffffff';
        g.fillRect(x + 5, y + 7, 5, 1);
        g.fillStyle = '#7cc4e8';
        g.fillRect(x + 2, y + h - 4, w - 5, 1);
      } else if (r < 0.24) {
        // Snow mound.
        g.fillStyle = '#ffffff';
        g.fillRect(x + 3, y + 7, 8, 4);
        g.fillRect(x + 5, y + 5, 4, 3);
        g.fillStyle = '#cfe6fa';
        g.fillRect(x + 4, y + 10, 7, 1);
      } else if (r > 0.87) {
        star(g, x + 7 + Math.floor(hash2(ix, iy, 53) * 4), y + 7 + Math.floor(hash2(ix, iy, 59) * 4), '#ffffff');
        g.fillStyle = '#8fd0f5';
        g.fillRect(x + 9, y + 11, 1, 1);
      }
    }
  }

  // Soft blue inner edge.
  g.fillStyle = 'rgba(108,160,214,0.35)';
  g.fillRect(floor.x, floor.y, floor.w, 2);
  g.fillRect(floor.x, floor.y + floor.h - 2, floor.w, 2);
  g.fillRect(floor.x, floor.y, 2, floor.h);
  g.fillRect(floor.x + floor.w - 2, floor.y, 2, floor.h);

  // Snow banks on side / bottom borders.
  const bank = (x: number, y: number, w: number, h: number): void => {
    g.fillStyle = '#eef8ff';
    g.fillRect(x, y, w, h);
    g.fillRect(x + 2, y - 2, Math.max(1, w - 4), 2);
    g.fillStyle = '#c3def7';
    g.fillRect(x, y + h - 2, w, 2);
    g.fillStyle = '#ffffff';
    g.fillRect(x + 2, y, Math.max(1, w - 5), 1);
  };
  g.fillStyle = '#cfe6fb';
  g.fillRect(0, floor.y, floor.x, floor.h);
  g.fillRect(floor.x + floor.w, floor.y, floor.x, floor.h);
  for (let y = floor.y + 2; y < floor.y + floor.h - 6; y += 13) {
    bank(0, y, 11, 9);
    bank(W - 11, y + 4, 11, 9);
  }
  const by = floor.y + floor.h;
  g.fillStyle = '#cfe6fb';
  g.fillRect(0, by, W, H - by);
  for (let x = 0; x < W; x += 21) {
    bank(x, by + 1, 19, 7);
  }
  // A few icy sparkles at the edges.
  for (let x = 10; x < W - 8; x += 43) {
    star(g, x, by + 4, '#ffffff');
  }
}

function buildTwilight(g: CanvasRenderingContext2D, W: number, H: number, floor: FloorRect): void {
  // Deep violet surround.
  g.fillStyle = '#7c5cae';
  g.fillRect(0, 0, W, H);

  // Sunset sky gradient strip with stars and a tiny castle skyline.
  const sky = g.createLinearGradient(0, 0, 0, floor.y - 4);
  sky.addColorStop(0, '#ffb0d8');
  sky.addColorStop(0.55, '#c77be6');
  sky.addColorStop(1, '#8a5cc4');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, floor.y - 6);
  for (let i = 0; i < Math.ceil(W / 26); i++) {
    const sx = Math.floor(hash2(i, 1, 13) * W);
    const sy = 9 + Math.floor(hash2(i, 2, 13) * 12);
    star(g, sx, sy, i % 3 === 0 ? '#ffe08a' : '#fff6fb', i % 5 === 0);
  }
  // Distant castle towers.
  for (let i = 0; i < Math.ceil(W / 86); i++) {
    const bx = i * 86 + 16;
    if (bx > W - 40) break;
    const th = 12 + (i % 2) * 5;
    g.fillStyle = '#6f4a9e';
    g.fillRect(bx, floor.y - 6 - th, 14, th);
    g.fillRect(bx + 20, floor.y - 6 - th - 5, 10, th + 5);
    g.fillStyle = '#ff8ac9';
    for (let k = 0; k < 5; k++) {
      g.fillRect(bx + 7 - k, floor.y - 6 - th - 1 - k, k * 2 + 1, 1);
      g.fillRect(bx + 25 - k, floor.y - 6 - th - 6 - k, k * 2 + 1, 1);
    }
    g.fillStyle = '#ffe08a';
    g.fillRect(bx + 5, floor.y - 6 - th + 4, 3, 4);
    g.fillRect(bx + 23, floor.y - 6 - th - 1, 3, 4);
  }

  // Stone balustrade along the horizon.
  const fy = floor.y - 10;
  g.fillStyle = '#8a63ad';
  g.fillRect(0, fy, W, 1);
  g.fillStyle = '#e3c6f5';
  g.fillRect(0, fy + 1, W, 3);
  g.fillStyle = '#b98fd8';
  g.fillRect(0, fy + 4, W, 1);
  g.fillStyle = '#8a63ad';
  g.fillRect(0, fy + 5, W, 1);
  g.fillStyle = '#e3c6f5';
  g.fillRect(0, fy + 6, W, 2);
  g.fillStyle = '#b98fd8';
  g.fillRect(0, fy + 8, W, 1);
  for (let px = 8; px < W; px += 28) {
    g.fillStyle = '#7c55a0';
    g.fillRect(px, fy - 3, 6, floor.y - fy - 1);
    g.fillStyle = '#d9b6f0';
    g.fillRect(px + 1, fy - 2, 4, floor.y - fy - 3);
    g.fillStyle = '#ffe08a';
    g.fillRect(px + 2, fy - 6, 2, 2);
  }

  // Lavender stone floor with stars, gems and swirl tiles.
  const cols = ['#c49be2', '#b98fda', '#cfa8ea', '#b086d2'];
  const ts = 16;
  for (let ty = 0; ty < floor.h; ty += ts) {
    for (let tx = 0; tx < floor.w; tx += ts) {
      const ix = Math.floor(tx / ts);
      const iy = Math.floor(ty / ts);
      const w = Math.min(ts, floor.w - tx);
      const h = Math.min(ts, floor.h - ty);
      const x = floor.x + tx;
      const y = floor.y + ty;
      const hv = hash2(ix, iy, 11);
      g.fillStyle = pick(cols, hv);
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.30)';
      g.fillRect(x, y, w, 1);
      g.fillRect(x, y, 1, h);
      g.fillStyle = 'rgba(96,54,138,0.38)';
      g.fillRect(x, y + h - 1, w, 1);
      g.fillRect(x + w - 1, y, 1, h);

      const r = hash2(ix, iy, 29);
      if (r < 0.07) {
        star(g, x + 8, y + 8, '#ffe08a', true);
      } else if (r < 0.15) {
        // Pink / cyan gem shard.
        g.fillStyle = r < 0.11 ? '#ff8ac9' : '#8fe6ff';
        g.fillRect(x + 6, y + 5, 3, 5);
        g.fillRect(x + 7, y + 4, 1, 7);
        g.fillStyle = '#ffffff';
        g.fillRect(x + 7, y + 5, 1, 2);
      } else if (r < 0.24) {
        // Tile swirl.
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x + 4, y + 5, 7, 1);
        g.fillRect(x + 10, y + 6, 1, 5);
        g.fillRect(x + 4, y + 10, 6, 1);
      } else if (r > 0.9) {
        g.fillStyle = '#ffe08a';
        g.fillRect(x + 4, y + 9, 2, 2);
        g.fillRect(x + 11, y + 4, 1, 1);
      }
    }
  }

  // Purple inner edge.
  g.fillStyle = 'rgba(96,54,138,0.42)';
  g.fillRect(floor.x, floor.y, floor.w, 2);
  g.fillRect(floor.x, floor.y + floor.h - 2, floor.w, 2);
  g.fillRect(floor.x, floor.y, 2, floor.h);
  g.fillRect(floor.x + floor.w - 2, floor.y, 2, floor.h);

  // Side / bottom violet stone border with gems.
  const block = (x: number, y: number, w: number, h: number): void => {
    g.fillStyle = '#6a4a96';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#9a75c4';
    g.fillRect(x, y, w, 1);
    g.fillRect(x, y, 1, h);
    g.fillStyle = '#4f3678';
    g.fillRect(x, y + h - 1, w, 1);
  };
  g.fillStyle = '#6a4a96';
  g.fillRect(0, floor.y, floor.x, floor.h);
  g.fillRect(floor.x + floor.w, floor.y, floor.x, floor.h);
  for (let y = floor.y; y < floor.y + floor.h; y += 9) {
    block(0, y, 12, 8);
    block(W - 12, y + 4, 12, 8);
  }
  for (let y = floor.y + 8; y < floor.y + floor.h - 4; y += 23) {
    g.fillStyle = '#ff8ac9';
    g.fillRect(4, y, 3, 3);
    g.fillRect(W - 7, y + 11, 3, 3);
    g.fillStyle = '#ffe08a';
    g.fillRect(5, y, 1, 1);
    g.fillRect(W - 6, y + 11, 1, 1);
  }
  const by = floor.y + floor.h;
  g.fillStyle = '#6a4a96';
  g.fillRect(0, by, W, H - by);
  for (let x = 0; x < W; x += 19) {
    block(x, by, 18, Math.max(6, H - by - 2));
  }
  for (let x = 9; x < W - 4; x += 37) {
    g.fillStyle = '#ff8ac9';
    g.fillRect(x, by + 4, 3, 3);
    g.fillStyle = '#ffe08a';
    g.fillRect(x + 1, by + 4, 1, 1);
  }
}

export function buildBackground(W: number, H: number, themeIndex = 0): Background {
  const theme = BG_THEMES[((themeIndex % BG_THEMES.length) + BG_THEMES.length) % BG_THEMES.length];
  const floor = getFloor(W, H);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas not supported');

  g.imageSmoothingEnabled = false;
  if (theme.id === 'meadow') buildMeadow(g, W, H, floor);
  else if (theme.id === 'snow') buildSnow(g, W, H, floor);
  else buildTwilight(g, W, H, floor);

  // ---- Arena magic circle (the gate) ----
  const cx = floor.x + floor.w / 2;
  const cy = floor.y + floor.h / 2;
  const R = Math.max(24, Math.min(42, Math.round(Math.min(floor.w, floor.h) * 0.22)));
  drawRune(g, cx, cy, R, theme.rune, 0.78, theme.runeCore, theme.diamond);

  // ---- Corner light props (campfire / crystal lamp / magic brazier) ----
  const torches: Torch[] = [
    { x: floor.x + 14, y: floor.y + 14 },
    { x: floor.x + floor.w - 14, y: floor.y + 14 },
  ];
  for (const t of torches) {
    const bx = Math.round(t.x);
    const by = Math.round(t.y);
    // soft ground shadow
    g.fillStyle = 'rgba(43,36,64,0.22)';
    g.fillRect(bx - 8, by + 6, 17, 3);
    if (theme.id === 'meadow') {
      // Stone campfire ring + logs.
      g.fillStyle = '#a9a3b8';
      g.fillRect(bx - 7, by + 3, 4, 3);
      g.fillRect(bx + 3, by + 3, 4, 3);
      g.fillRect(bx - 2, by + 5, 5, 2);
      g.fillStyle = '#d9d4e4';
      g.fillRect(bx - 6, by + 3, 2, 1);
      g.fillRect(bx + 4, by + 3, 2, 1);
      g.fillStyle = '#8a5a32';
      g.fillRect(bx - 5, by + 1, 10, 2);
      g.fillStyle = '#d9a05a';
      g.fillRect(bx - 4, by + 1, 8, 1);
      g.fillStyle = '#ffb3d1';
      g.fillRect(bx + 8, by + 4, 2, 2);
    } else if (theme.id === 'snow') {
      // Ice crystal lamp on a snow mound.
      g.fillStyle = '#f4fbff';
      g.fillRect(bx - 8, by + 2, 17, 5);
      g.fillRect(bx - 5, by, 11, 3);
      g.fillStyle = '#c3def7';
      g.fillRect(bx - 6, by + 5, 13, 2);
      g.fillStyle = '#7cc4e8';
      g.fillRect(bx - 3, by - 3, 6, 5);
      g.fillStyle = '#b9ecff';
      g.fillRect(bx - 2, by - 3, 4, 2);
      g.fillStyle = '#ffffff';
      g.fillRect(bx - 1, by - 5, 2, 3);
    } else {
      // Violet stone lantern with a pink gem.
      g.fillStyle = '#5a3f82';
      g.fillRect(bx - 3, by + 1, 7, 8);
      g.fillStyle = '#9a75c4';
      g.fillRect(bx - 2, by + 2, 2, 6);
      g.fillStyle = '#4a3170';
      g.fillRect(bx - 6, by + 8, 13, 2);
      g.fillStyle = '#3a2558';
      g.fillRect(bx - 7, by - 3, 15, 4);
      g.fillRect(bx - 5, by - 5, 11, 2);
      g.fillStyle = '#ff8ac9';
      g.fillRect(bx - 5, by - 2, 11, 2);
      g.fillStyle = '#ffe08a';
      g.fillRect(bx - 1, by - 2, 2, 2);
    }
  }

  return { canvas, W, H, floor, torches, rune: { x: cx, y: cy, r: R }, theme };
}

/** Animated flames + light pools for the corner props, coloured by stage. */
export function drawTorches(ctx: CanvasRenderingContext2D, bg: Background, time: number): void {
  const th = bg.theme;
  for (const t of bg.torches) {
    const bx = t.x;
    const by = t.y;
    // warm light pool
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flick = 0.85 + 0.15 * Math.sin(time * 11 + bx);
    const grad = ctx.createRadialGradient(bx, by - 5, 1, bx, by - 5, 46);
    grad.addColorStop(0, `rgba(${th.torchLight[0]},${0.22 * flick})`);
    grad.addColorStop(0.45, `rgba(${th.torchLight[1]},${0.09 * flick})`);
    grad.addColorStop(1, `rgba(${th.torchLight[2]},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(bx - 50, by - 55, 100, 100);
    ctx.restore();

    const tt = time * 9 + bx * 0.17;
    // layered pixel flame tongues
    const layers: Array<{ c: string; w: number; rows: number; dx: number }> = [
      { c: th.flames[0], w: 8, rows: 5, dx: Math.round(Math.sin(tt) * 1) },
      { c: th.flames[1], w: 6, rows: 5, dx: Math.round(Math.sin(tt * 1.3 + 1) * 1) },
      { c: th.flames[2], w: 4, rows: 4, dx: Math.round(Math.sin(tt * 1.7 + 2) * 1) },
      { c: th.flames[3], w: 2, rows: 2, dx: Math.round(Math.sin(tt * 2.1 + 3) * 1) },
    ];
    let baseY = by - 5;
    for (const l of layers) {
      const hgt = l.rows + (Math.sin(tt * 1.9 + l.rows) > 0.2 ? 1 : 0);
      for (let i = 0; i < hgt; i++) {
        const shrink = i >= hgt - 2 ? 2 : i >= hgt - 4 ? 1 : 0;
        const w = Math.max(1, l.w - shrink);
        const x = bx - Math.floor(w / 2) + (i > 1 ? l.dx : 0);
        ctx.fillStyle = l.c;
        ctx.fillRect(x, Math.round(baseY) - i, w, 1);
      }
      baseY -= 1;
    }
    // floating sparks
    ctx.fillStyle = th.spark;
    for (let i = 0; i < 3; i++) {
      const ph = (time * (0.7 + i * 0.23) + i * 0.4 + bx * 0.01) % 1;
      const px = Math.round(bx + Math.sin(time * 3 + i * 2 + bx) * 7);
      const py = Math.round(by - 12 - ph * 18);
      if (ph < 0.8) ctx.fillRect(px, py, 1 + (i % 2), 1);
    }
  }
}
