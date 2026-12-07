// Low-polygon models, built in code: the car and its wheels, trees, rocks and ground cover. From Loose Gravel's
// 08-models.js. The cockpit (interior, steering wheel, rev needle) is not ported yet.

import { TAU, lerp, rng, smooth, vadd, vcross, vdot, vlerp, vnorm, vscale, vsub, type Vec3 } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import { MeshB, type MeshData } from './mesh.ts';
import { L, type Theme } from './theme.ts';

// The paint of each vehicle, by its id. One that is not here is lime.
const PAINT: Record<string, Vec3> = { 'rally-car': [0.77, 0.875, 0.32], classic: [0.93, 0.92, 0.88], front: [0.86, 0.42, 0.2], electric: [0.3, 0.6, 0.88] };      // lime, an old white, rust orange and sky blue
/** Model heights are from the ground; the car's origin is its centre of mass. */
export const CG = 0.5;
type UV = [u: number, v: number];

// A quad whose winding is chosen so that it faces `dir`.
function quadF(mb: MeshB, a: Vec3, b: Vec3, c: Vec3, d: Vec3, dir: Vec3, u0?: number, v0?: number, u1?: number, v1?: number, shade?: number): void {
  if (u0 == null) { u0 = 0; v0 = 0; u1 = 1; v1 = 1; }
  const n = vcross(vsub(c, a), vsub(d, b));
  if (vdot(n, dir) >= 0) mb.quad(a, b, c, d, u0, v0, u1, v1, shade); else mb.quad(b, a, d, c, u1, v0, u0, v1, shade);
}
function triF(mb: MeshB, a: Vec3, b: Vec3, c: Vec3, dir: Vec3, ta: UV, tb: UV, tc: UV, shade?: number): void {
  if (vdot(vcross(vsub(b, a), vsub(c, a)), dir) >= 0) mb.tri(a, b, c, ta, tb, tc, shade); else mb.tri(a, c, b, ta, tc, tb, shade);
}
function shiftMesh(mb: MeshB, dx: number, dy: number, dz: number): MeshB { for (let i = 0; i < mb.n; i++) { mb.f[i * 8]! += dx; mb.f[i * 8 + 1]! += dy; mb.f[i * 8 + 2]! += dz; } return mb; }

export function buildCarBody(car: Vehicle): MeshData {
  const mb = new MeshB(4096), C = PAINT[car.id] ?? PAINT['rally-car']!;
  const paint = (k?: number): void => { mb.layer = L.PAINT; mb.col = k ? [C[0] * k, C[1] * k, C[2] * k] : C; };
  const flat = (r: number, g?: number, b?: number): void => { mb.layer = L.WHITE; mb.col = [r, g == null ? r * 1.04 : g, b == null ? r * 1.1 : b]; };
  const glass = (): void => { mb.layer = L.GLASS; mb.col = [1, 1, 1]; };
  const HW = 0.79, zN = -1.9, zC = -0.8, zH = 1.7, zT = 1.9, yN = 0.7, yC = 0.84, yH = 0.9, yT = 0.86, yB = 0.3, yM = 0.42;
  const mud: Vec3 = [C[0] * 0.5 + 0.1, C[1] * 0.48 + 0.1, C[2] * 0.5 + 0.08];
  // greenhouse corners (right side): windscreen base and top, roof rear, hatch base
  const A: Vec3 = [0.75, yC, zC], D: Vec3 = [0.62, 1.33, -0.28], E: Vec3 = [0.62, 1.345, 1.02], B: Vec3 = [0.75, yH, zH];
  const mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
  // a pane of glass set into a painted quad p00, p10, p11, p01 (s runs p00 -> p10, t runs p00 -> p01)
  const pane = (p00: Vec3, p10: Vec3, p11: Vec3, p01: Vec3, s0: number, s1: number, t0: number, t1: number, dir: Vec3): void => {
    const n = vnorm(vcross(vsub(p10, p00), vsub(p01, p00))), off = vscale(vdot(n, dir) < 0 ? vscale(n, -1) : n, 0.012);
    const P = (s: number, t: number): Vec3 => vadd(vlerp(vlerp(p00, p10, s), vlerp(p01, p11, s), t), off);
    glass(); quadF(mb, P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1), dir, 0, 1, 1, 0);
  };

  for (const m of [false, true]) {
    mb.mirror = m;
    const X: Vec3 = [1, 0, 0];
    // lower body side, with a dirty band along the sill
    paint();
    quadF(mb, [HW, yM, zC], [HW, yM, zN], [HW, yN, zN], [HW, yC, zC], X, 0, 0, 1, 0.4);
    quadF(mb, [HW, yM, zH], [HW, yM, zC], [HW, yC, zC], [HW, yH, zH], X, 0, 0, 2, 0.4);
    quadF(mb, [HW, yM, zT], [HW, yM, zH], [HW, yH, zH], [HW, yT, zT], X, 0, 0, 0.3, 0.4);
    mb.layer = L.PAINT; mb.col = mud;
    quadF(mb, [HW, yB, zT], [HW, yB, zN], [HW, yM, zN], [HW, yM, zT], X, 0, 0, 3, 0.2);
    // greenhouse side and its two windows
    paint(0.97);
    quadF(mb, B, A, D, E, X, 0, 0, 2, 0.5);
    pane(B, A, D, E, 0.47, 0.9, 0.1, 0.87, X);
    pane(B, A, D, E, 0.13, 0.42, 0.1, 0.87, X);
    // wheel arches: a dark opening and a square flare
    for (const zw of [-car.a, car.b]) {
      flat(0.04);
      quadF(mb, [HW + 0.004, 0.2, zw + 0.4], [HW + 0.004, 0.2, zw - 0.4], [HW + 0.004, 0.66, zw - 0.4], [HW + 0.004, 0.66, zw + 0.4], X);
      paint(0.94);
      mb.box(HW, 0.66, zw - 0.47, HW + 0.065, 0.725, zw + 0.47, 0, 'l');
      mb.box(HW, 0.36, zw - 0.47, HW + 0.065, 0.66, zw - 0.4, 0, 'l');
      mb.box(HW, 0.36, zw + 0.4, HW + 0.065, 0.66, zw + 0.47, 0, 'l');
      flat(0.13); mb.box(0.63, 0.12, zw + 0.36, 0.84, 0.34, zw + 0.38, 0);                  // mud flap
    }
    flat(0.09); mb.box(HW - 0.02, 0.87, -0.74, HW + 0.13, 0.96, -0.66, 0, 'l');             // mirror
    flat(0.08); mb.box(0.42, 1.34, 1.0, 0.47, 1.395, 1.1, 0, 'u');                          // spoiler stay
    // tail lamp cluster (the lit lamps are a separate mesh: buildBrakeGlow)
    mb.layer = L.GRILLE; mb.col = [1, 1, 1];
    quadF(mb, [0.34, 0.5, zT], [HW, 0.5, zT], [HW, yT, zT], [0.34, yT, zT], [0, 0, 1], 0.7, 0.98, 0.97, 0.53);
  }
  mb.mirror = false;
  const UP: Vec3 = [0, 1, 0], FR: Vec3 = [0, 0, -1], BK: Vec3 = [0, 0, 1];
  paint();
  quadF(mb, [-HW, yC, zC], [HW, yC, zC], [HW, yN, zN], [-HW, yN, zN], UP, 0, 0, 1, 1);                  // bonnet
  quadF(mb, [-HW, yT, zT], [HW, yT, zT], [HW, yH, zH], [-HW, yH, zH], UP, 0, 0, 1, 0.3);                // tail deck
  quadF(mb, mx(E), E, D, mx(D), UP, 0, 0, 1, 1);                                                        // roof
  quadF(mb, [-0.34, 0.5, zT], [0.34, 0.5, zT], [0.34, yT, zT], [-0.34, yT, zT], BK, 0, 0, 1, 0.4);      // panel between the lamps
  paint(0.98);
  quadF(mb, A, mx(A), mx(D), D, [0, 0.5, -1], 0, 0, 1, 1);                                              // windscreen frame
  pane(A, mx(A), mx(D), D, 0.05, 0.95, 0.04, 0.93, [0, 0.5, -1]);
  quadF(mb, mx(B), B, E, mx(E), [0, 0.5, 1], 0, 0, 1, 1);                                               // hatch
  pane(mx(B), B, E, mx(E), 0.09, 0.91, 0.14, 0.9, [0, 0.5, 1]);
  // nose
  mb.layer = L.GRILLE; mb.col = [1, 1, 1];
  quadF(mb, [HW, 0.45, zN], [-HW, 0.45, zN], [-HW, yN, zN], [HW, yN, zN], FR, 0, 0.47, 1, 0.03);
  flat(0.1);
  quadF(mb, [HW, yB, zN], [-HW, yB, zN], [-HW, 0.45, zN], [HW, 0.45, zN], FR);
  quadF(mb, [-HW, yB, zT], [HW, yB, zT], [HW, 0.5, zT], [-HW, 0.5, zT], BK);
  mb.box(-0.82, 0.25, -1.97, 0.82, 0.44, -1.82, 0);                                                    // bumpers
  mb.box(-0.82, 0.27, 1.82, 0.82, 0.48, 1.97, 0);
  flat(0.05); quadF(mb, [-HW, yB - 0.02, zN], [HW, yB - 0.02, zN], [HW, yB - 0.02, zT], [-HW, yB - 0.02, zT], [0, -1, 0]);   // floor
  flat(0.07); mb.box(-0.17, 1.33, -0.14, 0.17, 1.415, 0.2, 0, 'u');                                    // roof scoop
  flat(0.02); quadF(mb, [0.15, 1.345, -0.142], [-0.15, 1.345, -0.142], [-0.15, 1.405, -0.142], [0.15, 1.405, -0.142], FR);
  flat(0.08); mb.box(-0.72, 1.395, 0.94, 0.72, 1.42, 1.16, 0);                                         // spoiler
  const wing = car.wing;
  if (wing) {
    // the rear wing: its chord tilted by its setting, nose down, on two stays from the tail deck, with end plates
    const span = Math.sqrt(wing.area * wing.aspect), chord = wing.area / span, y = CG + wing.y, z = wing.z, tilt = 0.05 + 0.35 * wing.cl / wing.clMax;
    const c = Math.cos(tilt) * chord / 2, s = Math.sin(tilt) * chord / 2;
    flat(0.1);
    for (const side of [-1, 1]) {
      mb.bar([side * span * 0.3, yT + 0.02, zT - 0.12], [side * span * 0.3, y - s, z + 0.05], 0.025);                // stay
      mb.box(side * span / 2 - 0.012, y - 0.12, z - c - 0.03, side * span / 2 + 0.012, y + 0.1, z + c + 0.03, 0);     // end plate
    }
    paint(0.9);
    const lead = (x: number): Vec3 => [x, y + s, z - c], trail = (x: number): Vec3 => [x, y - s, z + c], th: Vec3 = [0, 0.018, 0];
    quadF(mb, vadd(lead(-span / 2), th), vadd(lead(span / 2), th), vadd(trail(span / 2), th), vadd(trail(-span / 2), th), UP, 0, 0, 1, 1);
    quadF(mb, lead(span / 2), lead(-span / 2), trail(-span / 2), trail(span / 2), [0, -1, 0], 0, 0, 1, 1);
    quadF(mb, lead(-span / 2), lead(span / 2), vadd(lead(span / 2), th), vadd(lead(-span / 2), th), FR, 0, 0, 1, 1);
    quadF(mb, trail(span / 2), trail(-span / 2), vadd(trail(-span / 2), th), vadd(trail(span / 2), th), BK, 0, 0, 1, 1);
  }
  flat(0.3, 0.3, 0.31); mb.box(0.4, 0.22, 1.9, 0.5, 0.29, 2.02, 0);                                    // exhaust
  flat(0.05); mb.bar([-0.3, 0.872, -0.79], [0.4, 0.9, -0.755], 0.022);                                 // wiper
  return shiftMesh(mb, 0, -CG, 0).data();
}

export function buildBrakeGlow(): MeshData {
  const mb = new MeshB(16); mb.layer = L.LIGHTS; mb.col = [1, 1, 1];
  for (const s of [-1, 1]) quadF(mb, [s * 0.365, 0.662, 1.908], [s * 0.765, 0.662, 1.908], [s * 0.765, 0.832, 1.908], [s * 0.365, 0.832, 1.908], [0, 0, 1]);
  return shiftMesh(mb, 0, -CG, 0).data();
}

// Axis along X, centred. The rim texture is on both faces.
export function buildWheel(car: Vehicle): MeshData {
  const mb = new MeshB(256), R = car.R, w = 0.1, n = 12;
  for (let j = 0; j < n; j++) {
    const a0 = j / n * TAU, a1 = (j + 1) / n * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), am = (a0 + a1) / 2;
    mb.layer = L.TREAD; mb.col = [1, 1, 1];
    quadF(mb, [-w, R * c0, R * s0], [w, R * c0, R * s0], [w, R * c1, R * s1], [-w, R * c1, R * s1], [0, Math.cos(am), Math.sin(am)], 0, j / 3, 1, (j + 1) / 3);
    mb.layer = L.WHEEL;
    for (const s of [-1, 1]) triF(mb, [s * w, 0, 0], [s * w, R * c0, R * s0], [s * w, R * c1, R * s1], [s, 0, 0], [0.5, 0.5], [0.5 + 0.5 * s0 * s, 0.5 - 0.5 * c0], [0.5 + 0.5 * s1 * s, 0.5 - 0.5 * c1]);
  }
  return mb.data();
}

// ---- scenery ----
function coneTier(mb: MeshB, yb: number, yt: number, rb: number, rt: number, n: number, cap: boolean, shade: number, twist: number): void {
  const ring = (r: number, y: number): Vec3[] => { const a: Vec3[] = []; for (let j = 0; j <= n; j++) { const an = (j + twist) / n * TAU; a.push([Math.cos(an) * r, y, Math.sin(an) * r]); } return a; };
  const lo = ring(rb, yb), hi = ring(rt, yt), mid = ring(lerp(rb, rt, 0.34), lerp(yb, yt, 0.34));
  for (let j = 0; j < n; j++) {
    const am = (j + 0.5 + twist) / n * TAU;
    quadF(mb, lo[j]!, lo[j + 1]!, hi[j + 1]!, hi[j]!, [Math.cos(am), 0.4, Math.sin(am)], j * 0.5, 1, (j + 1) * 0.5, 0.04, shade);
    if (cap) {            // the underside, tucked up inside the fringe
      const l = mb.layer, c = mb.col; mb.layer = L.WHITE; mb.col = [0.13, 0.17, 0.11];
      triF(mb, [0, mid[j]![1] + 0.2, 0], mid[j]!, mid[j + 1]!, [0, -1, 0], [0, 0], [0, 0], [0, 0]);
      mb.layer = l; mb.col = c;
    }
  }
}
export function buildSpruce(th: Theme, lod: number): MeshData {
  const mb = new MeshB(512), sides = lod ? 4 : 6, tiers = lod ? 3 : 4, H = 12;
  mb.layer = L.BARK; mb.col = [1, 1, 1];
  const tn = lod ? 3 : 4;
  for (let j = 0; j < tn; j++) {
    const a0 = j / tn * TAU, a1 = (j + 1) / tn * TAU, am = (a0 + a1) / 2, r0 = 0.24, r1 = 0.1, h = H * 0.6;
    quadF(mb, [Math.cos(a0) * r0, 0, Math.sin(a0) * r0], [Math.cos(a1) * r0, 0, Math.sin(a1) * r0], [Math.cos(a1) * r1, h, Math.sin(a1) * r1], [Math.cos(a0) * r1, h, Math.sin(a0) * r1], [Math.cos(am), 0, Math.sin(am)], j / tn, 3, (j + 1) / tn, 0);
  }
  mb.layer = th.spruce; mb.sway = 0;
  const y0 = 1.7, step = (H - y0) / (tiers + 0.35);
  for (let k = 0; k < tiers; k++) {
    const yb = y0 + k * step, f = k / tiers, rb = 2.7 * (1 - f * 0.78), last = k === tiers - 1;
    mb.sway = 0.1 + 0.3 * f;
    coneTier(mb, yb, last ? H : yb + step * 1.55, rb, last ? 0.02 : rb * 0.22, sides, !lod, 0.72 + 0.28 * f, k * 0.37);
  }
  mb.sway = 0;
  return mb.data();
}
export function buildBirch(th: Theme): MeshData {
  const mb = new MeshB(512), pts: [number, number, number, number][] = [[0, 0, 0, 0.14], [0.16, 3.4, 0.05, 0.115], [0.08, 6.8, -0.1, 0.075], [0.26, 10, 0.02, 0.03]], n = 5;
  mb.layer = L.BIRCH; mb.col = [1, 1, 1];
  for (let s = 0; s < pts.length - 1; s++) {
    const p = pts[s]!, q = pts[s + 1]!;
    for (let j = 0; j < n; j++) {
      const a0 = j / n * TAU, a1 = (j + 1) / n * TAU, am = (a0 + a1) / 2;
      quadF(mb, [p[0]! + Math.cos(a0) * p[3]!, p[1]!, p[2]! + Math.sin(a0) * p[3]!], [p[0]! + Math.cos(a1) * p[3]!, p[1]!, p[2]! + Math.sin(a1) * p[3]!],
        [q[0]! + Math.cos(a1) * q[3]!, q[1]!, q[2]! + Math.sin(a1) * q[3]!], [q[0]! + Math.cos(a0) * q[3]!, q[1]!, q[2]! + Math.sin(a0) * q[3]!], [Math.cos(am), 0, Math.sin(am)], j / n, s + 1, (j + 1) / n, s);
    }
  }
  mb.layer = th.leaves;
  const R = rng(5), blobs: [number, number, number, number][] = [[0.2, 6.2, 0.1, 1.5], [-0.7, 7.4, 0.5, 1.3], [0.9, 8.0, -0.4, 1.4], [0.1, 9.3, 0.2, 1.5], [0.3, 10.5, -0.1, 1.0], [-0.5, 5.2, -0.6, 1.0]];
  for (const b of blobs) {
    mb.sway = 0.5; const r = b[3], top: Vec3 = [b[0], b[1] + r * 0.8, b[2]], bot: Vec3 = [b[0], b[1] - r * 0.7, b[2]], ring: Vec3[] = [];
    for (let j = 0; j < 5; j++) { const a = (j + R()) / 5 * TAU, rr = r * (0.8 + R() * 0.4); ring.push([b[0] + Math.cos(a) * rr, b[1] + (R() - 0.5) * r * 0.4, b[2] + Math.sin(a) * rr]); }
    for (let j = 0; j < 5; j++) {
      const p = ring[j]!, q = ring[(j + 1) % 5]!, out = vsub(vscale(vadd(p, q), 0.5), [b[0], b[1], b[2]]);
      triF(mb, p, q, top, vadd(out, [0, 0.5, 0]), [0, 1], [1, 1], [0.5, 0], 1);
      triF(mb, p, q, bot, vadd(out, [0, -0.5, 0]), [0, 0], [1, 0], [0.5, 1], 0.7);
    }
  }
  mb.sway = 0;
  return mb.data();
}
export function buildRock(th: Theme, seed: number): MeshData {
  const mb = new MeshB(512), R = rng(seed), t = (1 + Math.sqrt(5)) / 2;
  let v = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as Vec3[]).map(vnorm);
  const f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = new Map<string, number>(), m = (a: number, b: number): number => { const k = a < b ? a + '_' + b : b + '_' + a; if (!mid.has(k)) { mid.set(k, v.length); v.push(vnorm(vadd(v[a]!, v[b]!))); } return mid.get(k)!; };
  const f2: [number, number, number][] = []; for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); f2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
  v = v.map(p => vscale(p, 0.78 + R() * 0.44));
  const snow = th.rock === L.SNOWROCK;
  for (const [a, b, c] of f2) {
    const n = vnorm(vcross(vsub(v[b]!, v[a]!), vsub(v[c]!, v[a]!))), up = smooth(0.35, 0.8, n[1]), k = 0.82 + R() * 0.18;
    mb.layer = snow && up > 0.5 ? L.SNOW : snow ? L.ROCK : th.rock;
    mb.col = snow || !th.moss ? [k, k, k] : [lerp(k, 0.62, up), lerp(k, 0.78, up), lerp(k, 0.5, up)];       // moss on top, where it grows
    const uv = (p: Vec3): [number, number] => Math.abs(n[1]) > 0.6 ? [p[0] * 0.5, p[2] * 0.5] : Math.abs(n[0]) > Math.abs(n[2]) ? [p[2] * 0.5, p[1] * 0.5] : [p[0] * 0.5, p[1] * 0.5];
    triF(mb, v[a]!, v[b]!, v[c]!, n, uv(v[a]!), uv(v[b]!), uv(v[c]!));
  }
  return mb.data();
}
/** A stone or a cobble: an icosahedron, its corners pushed in and out, of the land's rock. 20 faces: there are many. */
export function buildStone(th: Theme, seed: number): MeshData {
  const mb = new MeshB(64), R = rng(seed), t = (1 + Math.sqrt(5)) / 2;
  const v = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as Vec3[]).map(p => vscale(vnorm(p), 0.75 + R() * 0.5));
  const f: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  mb.layer = th.rock;
  for (const [a, b, c] of f) {
    const n = vnorm(vcross(vsub(v[b]!, v[a]!), vsub(v[c]!, v[a]!))), k = 0.82 + R() * 0.18;
    mb.col = [k, k, k];
    triF(mb, v[a]!, v[b]!, v[c]!, n, [v[a]![0] * 0.5, v[a]![2] * 0.5], [v[b]![0] * 0.5, v[b]![2] * 0.5], [v[c]![0] * 0.5, v[c]![2] * 0.5]);
  }
  return mb.data();
}
// Flat cut-out cards, seen from both sides, lit as if they faced up.
function card(mb: MeshB, a: Vec3, b: Vec3, c: Vec3, d: Vec3, u0: number, v0: number, u1: number, v1: number): void { mb.quad(a, b, c, d, u0, v0, u1, v1); mb.quad(b, a, d, c, u1, v0, u0, v1); }
export function buildFern(th: Theme): MeshData {
  const mb = new MeshB(256); mb.layer = th.fern; mb.col = [1, 1, 1]; mb.normal = [0, 1, 0]; mb.sway = 0.25;
  const snow = th.fern === L.FROST, n = snow ? 3 : 5;
  for (let j = 0; j < n; j++) {
    const a = j / n * TAU + 0.3, dx = Math.cos(a), dz = Math.sin(a), sx = -dz * 0.3, sz = dx * 0.3;
    if (snow) card(mb, [-dz * 0.5, 0, dx * 0.5], [dz * 0.5, 0, -dx * 0.5], [dz * 0.5 + dx * 0.2, 1.0, -dx * 0.5 + dz * 0.2], [-dz * 0.5 + dx * 0.2, 1.0, dx * 0.5 + dz * 0.2], 0, 1, 1, 0);
    else {
      card(mb, [-sx * 0.3, 0, -sz * 0.3], [sx * 0.3, 0, sz * 0.3], [dx * 0.5 + sx, 0.55, dz * 0.5 + sz], [dx * 0.5 - sx, 0.55, dz * 0.5 - sz], 0, 1, 1, 0.5);
      card(mb, [dx * 0.5 - sx, 0.55, dz * 0.5 - sz], [dx * 0.5 + sx, 0.55, dz * 0.5 + sz], [dx * 1.05 + sx * 0.4, 0.4, dz * 1.05 + sz * 0.4], [dx * 1.05 - sx * 0.4, 0.4, dz * 1.05 - sz * 0.4], 0, 0.5, 1, 0);
    }
  }
  return mb.data();
}
export function buildTuft(th: Theme): MeshData {
  const mb = new MeshB(64); mb.layer = th.tuft; mb.col = [1, 1, 1]; mb.normal = [0, 1, 0]; mb.sway = 0.5;
  for (let j = 0; j < 3; j++) { const a = j / 3 * Math.PI + 0.2, dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5; card(mb, [-dx, 0, -dz], [dx, 0, dz], [dx, 0.75, dz], [-dx, 0.75, -dz], 0, 1, 1, 0); }
  return mb.data();
}
