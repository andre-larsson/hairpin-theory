// Every texture is made here, 128 x 128, as a layer of one array texture. Low resolution on purpose: the look is
// early-2000s 3D, with texels you can see. It draws some layers with a 2D
// canvas, so it needs a browser.

import { TAU, clamp, hash2, lerp, rng, smooth } from '../sim/util.ts';
import { L } from './theme.ts';

export const TEX = 128;
type RGB = [number, number, number];
type RGBA = [number, number, number, number];
const PAL: Record<'slate' | 'frost' | 'lime', RGB> = { slate: [21, 35, 47], frost: [228, 237, 242], lime: [197, 223, 81] };

export interface Textures {
  /** RGBA, TEX x TEX, L.COUNT layers. */
  pixels: Uint8Array;
  /** One channel, noiseSize x noiseSize: clouds for the sky. */
  noise: Uint8Array; noiseSize: number;
}

export function makeTextures(): Textures {
  const S = TEX, out = new Uint8ClampedArray(S * S * 4 * L.COUNT);
  const grain = (x: number, y: number, seed: number): number => hash2(x, y, seed);
  const pn = (x: number, y: number, cells: number, seed: number): number => {        // tileable value noise, 0..1
    const fx = x / S * cells, fy = y / S * cells, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), x1 = (ix + 1) % cells, y1 = (iy + 1) % cells;
    const a = hash2(ix % cells, iy % cells, seed), b = hash2(x1, iy % cells, seed), c = hash2(ix % cells, y1, seed), d = hash2(x1, y1, seed);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
  };
  const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const add = (c: RGB, k: number): RGB => [c[0] + k, c[1] + k, c[2] + k];
  const px = (layer: number, fn: (x: number, y: number) => RGB | RGBA): void => {
    let o = layer * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = fn(x, y); out[o++] = c[0]; out[o++] = c[1]; out[o++] = c[2]; out[o++] = c.length === 4 ? c[3] : 255; }
  };
  // Draw with a 2D canvas, then copy. `hard` makes the alpha on/off, for cut-out textures.
  const cv = (layer: number, draw: (g: CanvasRenderingContext2D) => void, hard: boolean, grainAmt: number): void => {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true })!; draw(g);
    const d = g.getImageData(0, 0, S, S).data; let o = layer * S * S * 4;
    for (let i = 0; i < S * S; i++) {
      const k = grainAmt ? (grain(i % S >> 1, (i / S | 0) >> 1, layer) - 0.5) * grainAmt : 0;
      out[o++] = d[i * 4]! + k; out[o++] = d[i * 4 + 1]! + k; out[o++] = d[i * 4 + 2]! + k; out[o++] = hard ? (d[i * 4 + 3]! > 100 ? 255 : 0) : d[i * 4 + 3]!;
    }
  };
  const rgb = (c: RGB): string => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const FONT = '"Chakra Petch", "Arial Narrow", sans-serif';

  // ---- ground ----
  // u runs across the road. Loose gravel, as the driving has it (since the playtest of 2026-12-11, where the road read
  // as packed and flat): two lanes that the wheels have swept down to the darker, browner bed, with stones still lying
  // in them, and between and beside them the stones they threw out, heaped pale, each stone a block with its shadow
  px(L.GRAVEL, (x, y) => {
    const t = Math.abs(x / S - 0.5), track = Math.exp(-Math.pow((t - 0.2 + (pn(x, y, 4, 2) - 0.5) * 0.05) / 0.07, 2));
    let c: RGB = mix([172, 168, 158], [122, 112, 96], track * 0.9);
    c = add(c, (pn(x, y, 8, 2) - 0.5) * 18 + (grain(x >> 1, y >> 1, 1) - 0.5) * (40 - 26 * track));
    // stones: many and bright in the heaps, few in the lanes; and the dark between them
    const g = grain(x >> 1, y >> 1, 3), many = 0.3 - 0.24 * track;
    if (g > 1 - many) c = add(c, 18 + 34 * grain(x >> 1, y >> 1, 4)); else if (g < many * 0.7) c = add(c, -46);
    return mix(c, [108, 114, 96], smooth(0.42, 0.5, t + (pn(x, y, 16, 5) - 0.5) * 0.09) * 0.8);
  });
  px(L.SHOULDER, (x, y) => {
    let c = add([122, 121, 108], (grain(x >> 1, y >> 1, 6) - 0.5) * 34 + (pn(x, y, 8, 7) - 0.5) * 20);
    if (grain(x >> 1, y >> 1, 8) > 0.92) c = add(c, grain(x >> 1, y >> 1, 9) > 0.5 ? -38 : 30);
    return mix(c, [92, 106, 74], smooth(0.5, 0.72, pn(x, y, 4, 10) + (grain(x >> 1, y >> 1, 11) - 0.5) * 0.25));
  });
  px(L.FOREST, (x, y) => {
    const n = pn(x, y, 4, 12) * 0.6 + pn(x, y, 16, 13) * 0.4;
    let c = mix([58, 70, 50], [104, 116, 72], smooth(0.28, 0.72, n));
    c = add(c, (grain(x >> 1, y >> 1, 14) - 0.5) * 22);
    const g = grain(x >> 1, y >> 1, 15);
    if (g > 0.93) c = [112, 98, 74]; else if (g < 0.05) c = [44, 52, 42];
    return c;
  });
  const rock = (x: number, y: number, seed: number): RGB => {
    let c = mix([94, 99, 108], [140, 144, 150], pn(x, y, 4, seed) * 0.65 + pn(x, y, 16, seed + 1) * 0.35);
    if (Math.abs(pn(x, y, 8, seed + 2) - 0.5) < 0.035) c = mix(c, [58, 62, 70], 0.7);
    return add(c, (grain(x >> 1, y >> 1, seed + 3) - 0.5) * 18);
  };
  px(L.ROCK, (x, y) => rock(x, y, 16));
  px(L.REGOLITH, (x, y) => {                  // a crater's floor: dark basalt dust, pale pebbles and small dark pits
    let c = mix([84, 84, 86], [118, 117, 114], pn(x, y, 4, 80) * 0.55 + pn(x, y, 16, 81) * 0.45);
    c = add(c, (grain(x >> 1, y >> 1, 82) - 0.5) * 20);
    const g = grain(x >> 1, y >> 1, 83);
    return g > 0.95 ? add(c, 34) : g < 0.04 ? add(c, -30) : c;
  });
  px(L.SNOWROAD, (x, y) => {
    const t = Math.abs(x / S - 0.5), track = Math.exp(-Math.pow((t - 0.2) / 0.07, 2));
    let c = mix([222, 228, 236], [172, 181, 192], track * (0.75 + 0.25 * pn(x, y, 8, 20)));
    c = add(c, (grain(x >> 1, y >> 1, 21) - 0.5) * 10);
    if (track > 0.4 && grain(x >> 1, y >> 1, 22) > 0.93) c = [146, 144, 140];
    return mix(c, [236, 240, 246], smooth(0.38, 0.5, t));
  });
  px(L.SNOW, (x, y) => {
    let c = mix([230, 236, 243], [198, 210, 228], smooth(0.35, 0.8, pn(x, y, 4, 23) * 0.7 + pn(x, y, 16, 24) * 0.3));
    c = add(c, (grain(x >> 1, y >> 1, 25) - 0.5) * 8);
    return grain(x, y, 26) > 0.975 ? [250, 252, 255] : c;
  });
  // Tarmac, since the playtest of 2026-12-12 (a repair as a round dark patch showed in every 6.4 m tile, down the
  // middle, and the cracks were the lines where a noise crossed a level, so they closed into loops): the binder with
  // slow streaks along the road, the aggregate showing as single texels, the wheel paths a little darker where the
  // binder is pressed up; cracks as a road has them, each a line that waves and is open only in stretches: a seam a
  // little off the middle, where two passes of the paver met, one along each edge, and a short one across, which the
  // road's tiles mirror to either side. Anything that stands out shows in every tile, so nothing here does much.
  const crackAt = (d: number, half: number): number => 1 - smooth(half, half + 0.9, Math.abs(d));
  px(L.TARMAC, (x, y) => {
    const u = x / S, t = Math.abs(u - 0.5);
    let c: RGB = add([92, 94, 98], (pn(x * 4, y, 8, 61) - 0.5) * 10 + (pn(x, y, 4, 62) - 0.5) * 8);
    const wheel = Math.exp(-Math.pow((t - 0.13) / 0.06, 2)) + Math.exp(-Math.pow((t - 0.37) / 0.06, 2));
    c = add(c, (grain(x, y, 63) - 0.5) * (24 - 8 * wheel) - 9 * wheel);
    if (grain(x, y, 64) > 0.955 - 0.04 * smooth(0.3, 0.45, t)) c = add(c, 12 + 16 * grain(x, y, 65));
    const seam = crackAt(x - (S * 0.5 + 3 + (pn(7, y, 8, 66) - 0.5) * 7), 0.4) * smooth(0.42, 0.55, pn(3, y, 4, 67));
    const left = crackAt(x - (S * 0.07 + (pn(11, y, 8, 68) - 0.5) * 6), 0.3) * smooth(0.4, 0.55, pn(5, y, 4, 70));
    const right = crackAt(x - (S * 0.93 + (pn(13, y, 8, 69) - 0.5) * 6), 0.3) * smooth(0.4, 0.55, pn(9, y, 4, 71));
    const across = crackAt(y - (S * 0.3 + (pn(x, 17, 8, 72) - 0.5) * 8), 0.3) * smooth(0.56, 0.6, u) * smooth(0.8, 0.74, u) * 0.6;
    c = mix(c, [46, 47, 50], Math.max(seam, left, right, across) * 0.75);
    return mix(c, [124, 122, 112], smooth(0.43, 0.5, t + (grain(x >> 1, y >> 1, 31) - 0.5) * 0.04));
  });
  px(L.SNOWROCK, (x, y) => mix(rock(x, y, 32), [226, 232, 240], smooth(0.42, 0.5, pn(x, y, 4, 36) * 0.7 + pn(x, y, 16, 37) * 0.3)));
  // a field ploughed in the autumn and left over the winter (sim/stage.ts: ZONE_FIELD): ten furrows across a tile of
  // 4 m, the ridges' tops lit and their sides in shadow, clods on them, and a little straw of the last crop
  px(L.FIELD, (x, y) => {
    const v = y / S * 10 + (pn(x, y, 4, 80) - 0.5) * 0.25, f = v - Math.floor(v), ridge = Math.sin(f * Math.PI);
    let c = mix([66, 50, 38], [118, 94, 70], ridge * ridge);
    c = add(c, (pn(x, y, 16, 81) - 0.5) * 22 + (grain(x >> 1, y >> 1, 82) - 0.5) * 26);
    const g = grain(x >> 1, y >> 1, 83);
    if (g > 0.965 && ridge > 0.5) c = [150, 136, 96]; else if (g < 0.04) c = add(c, -24);
    return c;
  });
  // moor: grass gone tawny in the winter, heather dark and purple-brown in clumps, over black peat where it shows
  px(L.MOOR, (x, y) => {
    const n = pn(x, y, 4, 84) * 0.6 + pn(x, y, 16, 85) * 0.4, heather = smooth(0.45, 0.62, pn(x, y, 8, 86));
    let c = mix([112, 104, 68], [96, 100, 64], smooth(0.3, 0.7, n));
    c = mix(c, [78, 58, 62], heather * 0.85);
    c = add(c, (grain(x >> 1, y >> 1, 87) - 0.5) * 24);
    const g = grain(x >> 1, y >> 1, 88);
    if (g > 0.95) c = [140, 128, 86]; else if (g < 0.05) c = [40, 34, 30];
    return c;
  });

  // ---- trees ----
  px(L.BARK, (x, y) => {
    let c = add([84, 72, 60], (grain(x >> 1, y >> 4, 40) - 0.5) * 44 + (grain(x, y, 41) - 0.5) * 12);
    if (grain(x >> 1, y >> 3, 42) > 0.86) c = add(c, -26);
    return c;
  });
  px(L.BIRCH, (x, y) => {
    let c = add([214, 214, 206], (grain(x >> 1, y >> 1, 43) - 0.5) * 16 - 26 * Math.pow(Math.abs(x / S - 0.5) * 2, 3));
    const band = y >> 2, w = 6 + hash2(band, 1, 44) * 30, x0 = hash2(band, 2, 44) * S;
    if (hash2(band, 3, 44) > 0.62 && ((x - x0 + S) % S) < w) c = add([44, 42, 40], (grain(x, y, 45) - 0.5) * 20);
    return c;
  });
  const spruce = (snowy: boolean) => (x: number, y: number): RGBA => {
    const v = y / S, n = grain(x >> 1, y >> 1, 46), m = pn(x, y, 8, 47);
    let c = mix([46, 60, 38], [126, 140, 66], clamp(0.08 + 0.62 * (1 - v) + (n - 0.5) * 0.6 + (m - 0.5) * 0.5, 0, 1));
    if (snowy) c = mix(c, [228, 234, 242], smooth(0.62, 0.5, v + (m - 0.5) * 0.5 + (n - 0.5) * 0.2));
    const bx = x >> 2, tri = Math.abs(((bx / 4) % 1) - 0.5) * 2, tooth = 6 + 22 * tri + 8 * hash2(bx, 3, 48);
    return [c[0], c[1], c[2], y >= S - tooth ? 0 : 255];
  };
  px(L.SPRUCE, spruce(false));
  px(L.SPRUCESNOW, spruce(true));
  px(L.LEAVES, (x, y) => {
    const a = pn(x, y, 8, 50) * 0.62 + grain(x >> 2, y >> 2, 51) * 0.38 > 0.5;
    const c = mix([94, 118, 54], [150, 164, 82], grain(x >> 1, y >> 1, 52));
    return [c[0], c[1], c[2], a ? 255 : 0];
  });
  cv(L.FERN, g => {                              // one frond, growing up the texture
    g.translate(S / 2, S);
    for (let i = 0; i < 26; i++) {
      const y = -6 - i * 4.5, w = (1 - i / 27) * 30 * Math.sin(Math.min(1, (i + 3) / 9) * Math.PI / 2) + 2;
      g.fillStyle = rgb(mix([74, 112, 52], [136, 168, 76], i / 26));
      for (const sgn of [-1, 1]) { g.beginPath(); g.moveTo(0, y + 4); g.lineTo(sgn * w, y - 3); g.lineTo(sgn * w * 0.9, y + 1); g.lineTo(0, y + 7); g.fill(); }
    }
    g.fillStyle = rgb([70, 96, 50]); g.fillRect(-1.5, -S, 3, S);
  }, true, 18);
  cv(L.TUFT, g => {
    const R = rng(77);
    for (let i = 0; i < 46; i++) {
      const x = 6 + R() * (S - 12), h = 40 + R() * 80, lean = (R() - 0.5) * 34;
      g.fillStyle = rgb(mix(mix([96, 118, 66], [150, 150, 96], R()), [176, 168, 110], R() * 0.4));
      g.beginPath(); g.moveTo(x - 3, S); g.lineTo(x + 3, S); g.lineTo(x + lean, S - h); g.fill();
    }
  }, true, 14);
  cv(L.FROST, g => {                             // bare twigs with frost on them
    const R = rng(78);
    g.lineCap = 'round';
    const twig = (x: number, y: number, a: number, len: number, w: number): void => {
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      g.strokeStyle = rgb(mix([96, 88, 84], [214, 222, 232], R() * 0.7 + (w < 2 ? 0.3 : 0))); g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      if (len > 12) for (let k = 0; k < 3; k++) twig(lerp(x, x2, 0.35 + R() * 0.6), lerp(y, y2, 0.35 + R() * 0.6), a + (R() - 0.5) * 1.7, len * (0.45 + R() * 0.25), Math.max(1.4, w * 0.7));
    };
    for (let i = 0; i < 6; i++) twig(20 + R() * 88, S, -Math.PI / 2 + (R() - 0.5) * 0.9, 34 + R() * 26, 3.4);
  }, true, 8);

  // ---- car ----
  px(L.PAINT, (x, y) => add([250, 250, 250], -grain(x >> 1, y >> 1, 60) * 14));
  px(L.GLASS, (x, y) => {
    const v = y / S, streak = smooth(0.12, 0, Math.abs((x + y * 0.6) / S - 0.7));
    return add(mix([70, 88, 104], [26, 34, 44], smooth(0, 0.8, v)), streak * 36 + (grain(x >> 1, y >> 1, 61) - 0.5) * 8);
  });
  px(L.SIDEWIN, (x, y) => add([32, 35, 39], (grain(x >> 1, y >> 1, 62) - 0.5) * 9));
  cv(L.GRILLE, g => {                            // top half: the nose. bottom half: the tail.
    g.fillStyle = '#17191c'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#2c3035'; for (let y = 8; y < 56; y += 7) g.fillRect(36, y, 56, 3);
    for (const x of [4, 94]) { g.fillStyle = '#7d8388'; g.fillRect(x, 8, 30, 46); g.fillStyle = '#ece6bc'; g.fillRect(x + 3, 11, 24, 40); g.fillStyle = '#c9c39a'; g.fillRect(x + 3, 30, 24, 2); g.fillRect(x + 14, 11, 2, 40); }
    for (const x of [4, 90]) {
      g.fillStyle = '#3a1512'; g.fillRect(x, 70, 34, 48); g.fillStyle = '#a82a22'; g.fillRect(x + 2, 72, 30, 28);
      g.fillStyle = '#c47a2a'; g.fillRect(x + 2, 102, 19, 14); g.fillStyle = '#c9cdd0'; g.fillRect(x + 23, 102, 9, 14);
      g.fillStyle = '#7c1c18'; g.fillRect(x + 2, 85, 30, 2);
    }
    g.fillStyle = '#23262a'; g.fillRect(42, 74, 44, 40); g.fillStyle = '#3a3e44'; g.fillRect(42, 92, 44, 3);
  }, false, 10);
  px(L.LIGHTS, () => [255, 96, 70]);
  cv(L.WHEEL, g => {
    g.fillStyle = '#18191b'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#232427'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill();
    g.fillStyle = '#9da2a6'; g.beginPath(); g.arc(64, 64, 41, 0, TAU); g.fill();
    g.fillStyle = '#2b2d30';
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.moveTo(64 + Math.cos(a + 0.2) * 16, 64 + Math.sin(a + 0.2) * 16); g.lineTo(64 + Math.cos(a + 0.12) * 36, 64 + Math.sin(a + 0.12) * 36); g.lineTo(64 + Math.cos(a + 0.92) * 36, 64 + Math.sin(a + 0.92) * 36); g.lineTo(64 + Math.cos(a + 0.84) * 16, 64 + Math.sin(a + 0.84) * 16); g.fill(); }
    g.fillStyle = '#c3c7ca'; g.beginPath(); g.arc(64, 64, 9, 0, TAU); g.fill();
  }, false, 12);
  px(L.WHITE, () => [255, 255, 255]);
  px(L.DOME, (x, y) => {                      // one panel of the dome: frosted glass in a frame of ribs, crossed by two cables (drawn by nothing since the glass was made clear on 2026-12-14)
    const e = Math.min(x, y, S - 1 - x, S - 1 - y), cable = Math.min(Math.abs(x - y), Math.abs(x + y - (S - 1)));
    if (e < 3) return [70, 76, 82];
    if (e < 5) return [150, 156, 160];
    const c = add([236, 238, 236], (pn(x, y, 8, 84) - 0.5) * 10 + (grain(x >> 1, y >> 1, 85) - 0.5) * 5);
    return cable < 1.2 ? mix(c, [120, 126, 132], 0.7) : c;
  });
  // ---- the land of other worlds (sim/land.ts), as it reflects light: light.ts lights it ----
  // a road graded from the ground: two tracks pressed into it, looser stuff in the middle and at its edges
  const graded = (base: RGB, track: RGB, edge: RGB, seed: number) => (x: number, y: number): RGB => {
    const t = Math.abs(x / S - 0.5), tr = Math.exp(-Math.pow((t - 0.2) / 0.075, 2));
    let c = mix(base, track, tr);
    c = add(c, (grain(x >> 1, y >> 1, seed) - 0.5) * 26 * (1 - 0.6 * tr) + (pn(x, y, 8, seed + 1) - 0.5) * 16);
    if (grain(x >> 1, y >> 1, seed + 2) > 0.95 - 0.05 * (1 - tr)) c = add(c, grain(x >> 1, y >> 1, seed + 3) > 0.5 ? -30 : 22);
    return mix(c, edge, smooth(0.4, 0.5, t + (pn(x, y, 16, seed + 4) - 0.5) * 0.09) * 0.8);
  };
  // loose ground: dust and sand, with pale stones and dark pits in it
  const loose = (a: RGB, b: RGB, seed: number, stones: number) => (x: number, y: number): RGB => {
    let c = mix(a, b, pn(x, y, 4, seed) * 0.55 + pn(x, y, 16, seed + 1) * 0.45);
    c = add(c, (grain(x >> 1, y >> 1, seed + 2) - 0.5) * 18);
    const g = grain(x >> 1, y >> 1, seed + 3);
    return g > 1 - stones ? add(c, 30) : g < stones * 0.8 ? add(c, -26) : c;
  };
  const stone = (dark: RGB, light: RGB, seed: number, crack: RGB) => (x: number, y: number): RGB => {
    let c = mix(dark, light, pn(x, y, 4, seed) * 0.65 + pn(x, y, 16, seed + 1) * 0.35);
    if (Math.abs(pn(x, y, 8, seed + 2) - 0.5) < 0.03) c = mix(c, crack, 0.6);
    return add(c, (grain(x >> 1, y >> 1, seed + 3) - 0.5) * 14);
  };
  // The Moon: grey regolith (L.REGOLITH), a road graded from it whose tracks are pressed darker
  px(L.MOON_ROAD, graded([110, 109, 106], [94, 93, 91], [102, 101, 99], 90));
  px(L.MOON_SHOULDER, loose([94, 94, 94], [116, 115, 112], 95, 0.06));
  // Mars: ochre dust and soil over dark basalt
  px(L.MARS, loose([136, 90, 60], [168, 116, 80], 100, 0.05));
  px(L.MARS_ROAD, graded([152, 106, 74], [126, 88, 62], [146, 98, 66], 104));
  px(L.MARS_SHOULDER, loose([128, 86, 58], [158, 108, 74], 108, 0.09));
  px(L.MARS_ROCK, stone([78, 64, 58], [124, 96, 78], 112, [52, 42, 38]));
  // Titan: dark sand of organic grains, and cobbles of water ice
  px(L.TITAN, loose([90, 78, 64], [116, 102, 84], 120, 0.04));
  px(L.TITAN_ROAD, graded([104, 92, 76], [86, 76, 64], [96, 84, 70], 124));
  px(L.TITAN_SHOULDER, loose([94, 82, 68], [118, 104, 86], 128, 0.1));
  // Earth with no air: its mineral soil with nothing growing in it, and the gravel road and its verge with no moss
  px(L.BARE, loose([104, 94, 80], [134, 122, 104], 136, 0.06));
  px(L.BARE_ROAD, graded([168, 164, 154], [126, 118, 104], [118, 112, 100], 140));
  px(L.BARE_SHOULDER, loose([112, 108, 96], [140, 134, 120], 144, 0.09));
  // A building's boards, grey to be painted (gl.ts: BUILT): 2 m across, boards of 25 cm with a batten over each seam,
  // the grain running down them
  px(L.BOARDS, (x, y) => {
    const b = x % 16, seam = b === 0 ? -70 : b === 1 || b === 2 ? 18 : b === 15 ? -40 : 0;
    return add([222, 222, 222], seam + (grain(x, y >> 3, 91) - 0.5) * 14 + (pn(x, y, 4, 92) - 0.5) * 22);
  });
  // a roof of metal sheets, grey to be painted: a standing seam every 50 cm down the slope
  px(L.ROOF, (x, y) => {
    const b = x % 32, seam = b === 0 ? 34 : b === 1 ? 14 : b === 2 ? -46 : 0;
    return add([206, 206, 206], seam + (pn(x, y, 8, 93) - 0.5) * 18 + (grain(x >> 2, y >> 2, 94) - 0.5) * 6);
  });
  // on the left a window of four panes in a white frame, the glass darker toward its foot; on the right a door of
  // boards in a frame, grey to be painted, with a handle
  px(L.OPENINGS, (x, y) => {
    if (x < 64) {
      const frame = x < 6 || x > 57 || y < 6 || y > 121 || Math.abs(x - 32) < 3 || Math.abs(y - 64) < 3;
      return frame ? add([236, 236, 232], (grain(x, y, 95) - 0.5) * 6) : mix([70, 84, 98], [30, 36, 44], y / 128).map(c => c + (grain(x, y, 96) - 0.5) * 4) as RGB;
    }
    const u = x - 64, frame = u < 5 || u > 58 || y < 4;
    if (frame) return [150, 150, 150];
    if (Math.abs(u - 10) < 2 && Math.abs(y - 70) < 5) return [250, 248, 240];
    return add([214, 214, 214], (u % 11 === 0 ? -50 : 0) + (grain(u, y >> 3, 97) - 0.5) * 14);
  });
  // a spring tyre's tread: two sets of wires woven on the diagonal, and riveted over them titanium treads in
  // chevrons, as on the Apollo Lunar Roving Vehicle's wheel (its proportions chosen)
  px(L.SPRING, (x, y) => {
    const chevron = (y + (Math.abs(x - 64) >> 1)) % 32 < 7, wire = (x + y) % 8 < 2 || (x - y + 1024) % 8 < 2;
    return add(chevron ? [192, 190, 184] : wire ? [148, 150, 156] : [30, 30, 34], (grain(x >> 1, y >> 1, 71) - 0.5) * 12);
  });
  px(L.ICE, stone([164, 162, 156], [204, 202, 196], 132, [140, 138, 134]));
  px(L.TREAD, (x, y) => {
    const groove = (y % 16 < 3) || ((x + (y >> 4) * 11) % 22 < 3);
    return add(groove ? [16, 16, 18] : [44, 44, 47], (grain(x >> 1, y >> 1, 63) - 0.5) * 10);
  });
  cv(L.SIGNS, g => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = rgb(PAL.slate); g.fillRect(0, 0, S, 32); g.fillStyle = rgb(PAL.lime); g.fillRect(0, 0, 10, 32); g.fillRect(S - 10, 0, 10, 32);
    g.font = '700 25px ' + FONT; g.fillText('START', 64, 17);
    g.fillStyle = rgb(PAL.frost); g.fillRect(0, 32, S, 32);
    g.fillStyle = rgb(PAL.slate); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) & 1) { g.fillRect(i * 4, 32 + j * 8, 4, 8); g.fillRect(S - 16 + i * 4, 32 + j * 8, 4, 8); }
    g.font = '700 23px ' + FONT; g.fillText('FINISH', 64, 49);
    for (let x = -8; x < S; x += 16) { g.fillStyle = '#c8332b'; g.beginPath(); g.moveTo(x, 72); g.lineTo(x + 8, 72); g.lineTo(x + 16, 64); g.lineTo(x + 8, 64); g.fill(); g.fillStyle = '#e8ecee'; g.beginPath(); g.moveTo(x + 8, 72); g.lineTo(x + 16, 72); g.lineTo(x + 24, 64); g.lineTo(x + 16, 64); g.fill(); }
    // a chevron that points right, on a board 48 px wide (render/roadside.ts: CHEVRON_UV), and the digits of a
    // kilometre's plate, five to a row, 16 by 28 px each (digitUV)
    g.fillStyle = rgb(PAL.slate); g.fillRect(0, 72, 48, 56);
    g.fillStyle = rgb(PAL.lime); g.beginPath(); g.moveTo(9, 80); g.lineTo(25, 80); g.lineTo(39, 100); g.lineTo(25, 120); g.lineTo(9, 120); g.lineTo(23, 100); g.fill();
    g.fillStyle = rgb(PAL.frost); g.fillRect(48, 72, S - 48, 56);
    g.fillStyle = rgb(PAL.slate); g.font = '700 22px ' + FONT;
    for (let d = 0; d < 10; d++) g.fillText(String(d), 48 + (d % 5) * 16 + 8, 72 + Math.floor(d / 5) * 28 + 15);
  }, false, 0);
  // the splits' banners, one to a row of 32 px: SPLIT 1 and SPLIT 2, as the start's, lime on slate
  cv(L.SPLITS, g => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const k of [0, 1]) {
      const y = k * 32;
      g.fillStyle = rgb(PAL.slate); g.fillRect(0, y, S, 32); g.fillStyle = rgb(PAL.lime); g.fillRect(0, y, 10, 32); g.fillRect(S - 10, y, 10, 32);
      g.font = '700 22px ' + FONT; g.fillText(`SPLIT ${k + 1}`, 64, y + 17);
    }
  }, false, 0);
  // the sea of LHS 1140 b at the edge of its ice: dark water, a little lighter in its swell, and floes of ice on it,
  // pale, each with a rim of grey slush, that tile (pn repeats with the texture)
  px(L.SEA, (x, y) => {
    const water: RGB = add([24, 34, 42], (pn(x, y, 4, 61) - 0.5) * 14);
    const floe = pn(x, y, 8, 62) * 0.65 + pn(x, y, 16, 63) * 0.35;
    return floe > 0.66 ? add([214, 222, 228], (pn(x, y, 32, 64) - 0.5) * 20) : floe > 0.62 ? [120, 132, 140] : water;
  });
  cv(L.DASH, g => {
    g.fillStyle = '#121416'; g.fillRect(0, 0, S, S);
    const dial = (cx: number, cy: number, r: number, n: number, red: number): void => {
      g.fillStyle = '#050607'; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.strokeStyle = '#6d747b'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * 0.75 + i / n * Math.PI * 1.5;
        g.strokeStyle = i >= red ? '#e0463a' : '#e4edf2'; g.lineWidth = r > 30 ? 3 : 2;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74); g.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92); g.stroke();
      }
    };
    dial(64, 60, 44, 8, 7); dial(18, 96, 15, 4, 9); dial(110, 96, 15, 4, 3);
  }, false, 0);
  px(L.SHADOW, (x, y) => { const r = Math.hypot((x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5) * 2; return [0, 0, 0, 215 * smooth(1, 0.35, r)]; });
  px(L.DUST, (x, y) => { const r = Math.hypot((x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5) * 2; return [255, 255, 255, 255 * smooth(1, 0.15, r + (pn(x, y, 4, 70) - 0.5) * 0.5) * (0.55 + 0.45 * grain(x >> 3, y >> 3, 71))]; });

  // clouds for the sky
  const N = 64, noise = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) noise[x + y * N] = 255 * (pn(x * 2, y * 2, 4, 80) * 0.5 + pn(x * 2, y * 2, 8, 81) * 0.3 + pn(x * 2, y * 2, 16, 82) * 0.2);
  return { pixels: new Uint8Array(out.buffer), noise, noiseSize: N };
}
