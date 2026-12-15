// What stands beside the road (sim/world.ts: roadside) as one mesh, in chunks of CELL m: a fence's posts and rails, a
// line's poles, cross-arms and wires, chevron boards, kilometre posts and the poles that mark a road in snow. Numbers
// only, so the tests build it. Every size here is chosen, about as such things are (from memory): a field's fence of
// posts and two rails 1.2 m high; a wooden pole 8 m high and 24 cm across with a cross-arm for three wires, which sag
// by 2% of their span; a board 0.6 m wide with a chevron, its foot 1 m up; a kilometre's plate under a metre up; a
// marker pole of plastic 1.6 m high, orange with a black tip; in a village a wall of stones 0.9 m high and 0.6 m thick
// at its foot, narrower at its top (sim/world.ts: villages, which makes it a wall that stops a car).

import { TOPS, type RoadsideThing, type Stage } from '../sim/stage.ts';
import type { Vec3 } from '../sim/util.ts';
import { MeshB } from './mesh.ts';
import type { Chunk, ChunkedMesh } from './stage-mesh.ts';
import { L } from './theme.ts';

const CELL = 120;
export const FENCE_TOP = TOPS.fence, FENCE_RAILS = [0.5, 1.05] as const, POLE_TOP = TOPS.pole, ARM_Y = 7.6, ARM = 0.75, SAG = 0.02, SPANS = 8;
const WOOD: Vec3 = [0.46, 0.39, 0.31], POLE_WOOD: Vec3 = [0.3, 0.23, 0.17], METAL: Vec3 = [0.55, 0.57, 0.58], WIRE: Vec3 = [0.12, 0.12, 0.13];
const ORANGE: Vec3 = [0.95, 0.42, 0.06], BLACK: Vec3 = [0.08, 0.08, 0.09], STONE: Vec3 = [0.62, 0.61, 0.58];
export const STONE_TOP = TOPS.stone;
// where the signs' texture (textures.ts: L.SIGNS) has a chevron that points right, and its digits
export const CHEVRON_UV = { u0: 0, u1: 48 / 128, v0: 72 / 128, v1: 1 } as const;
export const digitUV = (d: number): { u0: number; u1: number; v0: number; v1: number } => {
  const u0 = (48 + (d % 5) * 16) / 128, v0 = (72 + Math.floor(d / 5) * 28) / 128;
  return { u0, u1: u0 + 16 / 128, v0, v1: v0 + 28 / 128 };
};

/** A sign's face: a rectangle `w` by `h` m whose middle is `c`, facing along the level unit vector (fx, fz), with a
 *  piece of the signs' texture on it (mirrored when `mirror`), and a plain back. */
function face(mb: MeshB, c: Vec3, fx: number, fz: number, w: number, h: number, uv: { u0: number; u1: number; v0: number; v1: number }, mirror = false): void {
  // the right of one who looks at it, along (−fx, −fz)
  const rx = fz * w / 2, rz = -fx * w / 2, up = h / 2, ox = fx * 0.02, oz = fz * 0.02;
  const p = (s: number, t: number, o: number): Vec3 => [c[0] + rx * s + ox * o, c[1] + up * t, c[2] + rz * s + oz * o];
  mb.layer = L.SIGNS; mb.col = [1, 1, 1];
  const u0 = mirror ? uv.u1 : uv.u0, u1 = mirror ? uv.u0 : uv.u1;
  mb.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), u0, uv.v1, u1, uv.v0);
  mb.layer = L.WHITE; mb.col = METAL;
  mb.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), 0, 0, 1, 1);
}

/** Where a fence's post and its rails to the next post are in the mesh's indices: [post from, post to, rails from,
 *  rails to], so that a post that breaks can be taken out of the picture with the rails on it (stage-view.ts). */
export type FenceSpan = [number, number, number, number];

function drawThing(mb: MeshB, t: RoadsideThing, next: RoadsideThing | undefined, spans: Map<RoadsideThing, FenceSpan>): void {
  const { x, y, z } = t;
  mb.layer = L.WHITE;
  switch (t.kind) {
    case 'fence': {
      const a = mb.ni;
      mb.col = WOOD; mb.bar([x, y - 0.3, z], [x, y + FENCE_TOP, z], 0.1);
      const b = mb.ni;
      if (t.len > 0) for (const h of FENCE_RAILS) mb.bar([x, y + h, z], [x + t.ax * t.len, t.y1 + h, z + t.az * t.len], 0.06);
      spans.set(t, [a, b, b, mb.ni]);
      break;
    }
    case 'pole': {
      mb.col = POLE_WOOD; mb.bar([x, y - 0.5, z], [x, y + POLE_TOP, z], 0.24);
      // the cross-arm, across the line; the wires hang from its ends and its middle to the next pole's
      const arm = (p: RoadsideThing): [number, number] => [-p.az * ARM, p.ax * ARM];
      const [nx, nz] = arm(t);
      mb.col = POLE_WOOD; mb.bar([x - nx, y + ARM_Y, z - nz], [x + nx, y + ARM_Y, z + nz], 0.1);
      if (t.len > 0 && next) {
        const [mx, mz] = arm(next), sag = SAG * t.len;
        mb.col = WIRE;
        for (const k of [-1, 0, 1]) {
          const a: Vec3 = [x + nx * k, y + ARM_Y + 0.06, z + nz * k], b: Vec3 = [next.x + mx * k, next.y + ARM_Y + 0.06, next.z + mz * k];
          let prev = a;
          for (let j = 1; j <= SPANS; j++) {
            const u = j / SPANS, q: Vec3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * sag * u * (1 - u), a[2] + (b[2] - a[2]) * u];
            mb.bar(prev, q, 0.03); prev = q;
          }
        }
      }
      break;
    }
    case 'chevron': {
      mb.col = METAL; mb.bar([x, y - 0.3, z], [x, y + 1.65, z], 0.06);
      face(mb, [x + t.ax * 0.04, y + 1.35, z + t.az * 0.04], t.ax, t.az, 0.6, 0.7, CHEVRON_UV, t.n < 0);
      break;
    }
    case 'km': {
      mb.col = [0.85, 0.87, 0.88]; mb.bar([x, y - 0.3, z], [x, y + TOPS.km, z], 0.08);
      const digits = String(t.n), w = 0.16;
      for (let i = 0; i < digits.length; i++) {
        const o = (i - (digits.length - 1) / 2) * w, rx = t.az * o, rz = -t.ax * o;
        face(mb, [x + t.ax * 0.05 + rx, y + 0.86, z + t.az * 0.05 + rz], t.ax, t.az, w, 0.28, digitUV(Number(digits[i])));
      }
      break;
    }
    case 'snowpole': {
      mb.col = ORANGE; mb.bar([x, y - 0.2, z], [x, y + 1.35, z], 0.035);
      mb.col = BLACK; mb.bar([x, y + 1.35, z], [x, y + 1.6, z], 0.035);
      break;
    }
    case 'stone': {
      // a stretch to the next of its run: its sides lean in from 0.3 m at the foot to 0.22 m at the top, its foot in
      // the ground; a little lighter or darker by where it stands
      if (!t.len) break;
      const bx = x + t.ax * t.len, bz = z + t.az * t.len, nx = -t.az, nz = t.ax, k = 0.9 + 0.2 * (((Math.floor(x * 7) * 31 + Math.floor(z * 7) * 17) % 13 + 13) % 13) / 12;
      mb.layer = L.ROCK; mb.col = [STONE[0] * k, STONE[1] * k, STONE[2] * k];
      const P = (u: number, side: number, up: number): Vec3 => {
        const half = up > 0 ? 0.22 : 0.3, px = u ? bx : x, pz = u ? bz : z, py = (u ? t.y1 : y) + (up > 0 ? STONE_TOP : -0.3);
        return [px + nx * side * half, py, pz + nz * side * half];
      };
      const v = t.len / 2;
      for (const side of [-1, 1]) {
        const a = P(0, side, -1), b = P(1, side, -1), c = P(1, side, 1), d = P(0, side, 1);
        if (side > 0) mb.quad(a, b, c, d, 0, 0, v, 0.6); else mb.quad(b, a, d, c, 0, 0, v, 0.6);
      }
      mb.quad(P(0, 1, 1), P(1, 1, 1), P(1, -1, 1), P(0, -1, 1), 0, 0, v, 0.25);
      // its ends, which a gate's gap shows
      mb.quad(P(0, -1, -1), P(0, 1, -1), P(0, 1, 1), P(0, -1, 1), 0, 0, 0.3, 0.6);
      mb.quad(P(1, 1, -1), P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), 0, 0, 0.3, 0.6);
      break;
    }
  }
}

/** The stage's roadside things as one mesh, in chunks of the land around them; null when there are none. */
export function buildRoadsideMesh(st: Pick<Stage, 'roadside'>): (ChunkedMesh & { spans: Map<RoadsideThing, FenceSpan> }) | null {
  const list = st.roadside;
  if (!list.length) return null;
  // a pole's wires go to the next pole of the list, which placed it after this one
  const nextPole = new Map<RoadsideThing, RoadsideThing>();
  let last: RoadsideThing | null = null;
  for (const t of list) if (t.kind === 'pole') { if (last && last.len > 0) nextPole.set(last, t); last = t; }
  const cells = new Map<number, RoadsideThing[]>();
  for (const t of list) {
    const k = Math.floor(t.x / CELL) + Math.floor(t.z / CELL) * 65536;
    let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(t);
  }
  const mb = new MeshB(8192), chunks: Chunk[] = [], spans = new Map<RoadsideThing, FenceSpan>();
  for (const things of cells.values()) {
    const start = mb.ni;
    let cx = 0, cy = 0, cz = 0;
    for (const t of things) { drawThing(mb, t, nextPole.get(t), spans); cx += t.x; cy += t.y; cz += t.z; }
    cx /= things.length; cy /= things.length; cz /= things.length;
    // round all of it: a wire's far end too, and from a post's foot to a pole's top
    let r = 0;
    for (const t of things) {
      const up = Math.abs(t.y - cy) + POLE_TOP;
      r = Math.max(r, Math.hypot(t.x - cx, t.z - cz, up), Math.hypot(t.x + t.ax * t.len - cx, t.z + t.az * t.len - cz, Math.abs(t.y1 - cy) + POLE_TOP));
    }
    chunks.push({ x: cx, y: cy, z: cz, r: r + 1, off: start, count: mb.ni - start });
  }
  return { mesh: mb.data(), chunks, spans };
}
