// Low-polygon models, built in code: the car, its cabin, its glass, its wiper and its wheels, trees, rocks and ground
// cover.

import { TAU, lerp, rng, smooth, vadd, vcross, vdot, vnorm, vscale, vsub, type Vec3 } from '../sim/util.ts';
import type { BaseKind, BuildingKind, LifeKind } from '../sim/stage.ts';
import type { TyreMaterial, Vehicle } from '../sim/vehicle.ts';
import { BASE_SPREAD, BUILDING, FOUNDATION } from '../sim/world.ts';
import { GREENHOUSE, OPENINGS, OUTER, PANELS, PANES, WIPER, panelAt } from './glass.ts';
import { MeshB, type MeshData } from './mesh.ts';
import { L, type Theme } from './theme.ts';

// The paint of each vehicle, by its id. One that is not here is lime.
const PAINT: Record<string, Vec3> = { 'rally-car': [0.77, 0.875, 0.32], classic: [0.93, 0.92, 0.88], front: [0.86, 0.42, 0.2], electric: [0.3, 0.6, 0.88], fan: [0.82, 0.16, 0.22], 'moon-rover': [0.86, 0.7, 0.32], 'mars-rover': [0.92, 0.92, 0.9], 'titan-rover': [0.6, 0.82, 0.9], 'high-g': [0.16, 0.42, 0.3] };      // lime, an old white, rust orange, sky blue, red, foil gold, white, ice blue and deep green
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
  // greenhouse corners (right side): windscreen base and top, roof rear, hatch base (glass.ts)
  const { A, D, E, B } = GREENHOUSE;
  const HW = 0.79, zN = -1.9, zC = A[2], zH = B[2], zT = 1.9, yN = 0.7, yC = A[1], yH = B[1], yT = 0.86, yB = 0.3, yM = 0.42;
  const mud: Vec3 = [C[0] * 0.5 + 0.1, C[1] * 0.48 + 0.1, C[2] * 0.5 + 0.08];
  const mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
  // a pane of glass set into a painted quad p00, p10, p11, p01 (s runs p00 -> p10, t runs p00 -> p01), OUTER out of
  // the cabin's shell, seen from outside: the cabin has its own (buildGlass)
  const pane = (p: readonly Vec3[], o: { readonly s: readonly number[]; readonly t: readonly number[] }, dir: Vec3): void => {
    const n = vnorm(vcross(vsub(p[1]!, p[0]!), vsub(p[3]!, p[0]!))), off = vscale(vdot(n, dir) < 0 ? vscale(n, -1) : n, OUTER);
    const P = (s: number, t: number): Vec3 => vadd(panelAt(p, s, t), off), [s0, s1] = o.s as [number, number], [t0, t1] = o.t as [number, number];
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
    // the shoulder: from the top of the side in to the foot of the greenhouse, which stands 4 cm inside it (without it
    // the ground showed through the car along its waist: the user's picture of 2026-12-11)
    quadF(mb, A, [HW, yC, zC], [HW, yH, zH], B, [0, 1, 0], 0, 0, 2, 0.1);
    // greenhouse side and its two windows
    paint(0.97);
    quadF(mb, B, A, D, E, X, 0, 0, 2, 0.5);
    pane(PANELS.side, OPENINGS.front, X);
    pane(PANELS.side, OPENINGS.rear, X);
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
  pane(PANELS.screen, OPENINGS.screen, [0, 0.5, -1]);
  quadF(mb, mx(B), B, E, mx(E), [0, 0.5, 1], 0, 0, 1, 1);                                               // hatch
  pane(PANELS.hatch, OPENINGS.hatch, [0, 0.5, 1]);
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
  if (car.floor) {
    // the aero kit's floor (vehicle.ts: Floor): a splitter that stands out under the front bumper, a dive plane at each
    // of its corners, and the diffuser's strakes under the rear bumper; in carbon
    flat(0.06);
    mb.box(-0.86, 0.205, -2.08, 0.86, 0.225, -1.8, 0);                                                 // splitter
    for (const side of [-1, 1]) mb.box(side * 0.7, 0.34, -2.0, side * 0.86, 0.352, -1.9, 0);            // dive planes
    for (const x of [-0.5, -0.17, 0.17, 0.5]) mb.box(x - 0.012, 0.2, 1.7, x + 0.012, 0.3, 1.99, 0);      // strakes
  }
  if (car.fan) {
    // a fan car's fans (vehicle.ts: Fan): two in housings on the tail, and the skirts along the sills down to the ground
    for (const x of [-0.36, 0.36]) {
      flat(0.07); mb.box(x - 0.22, 0.27, 1.9, x + 0.22, 0.71, 1.99, 0);                                 // housing
      flat(0.45); mb.box(x - 0.05, 0.44, 1.99, x + 0.05, 0.54, 2.01, 0);                                // hub
      flat(0.2); for (const t of [-1, 1]) mb.box(x - 0.2, 0.485 + t * 0.12, 1.99, x + 0.2, 0.495 + t * 0.12, 2.0, 0);   // guard
    }
    flat(0.05);
    for (const side of [-1, 1]) mb.box(side > 0 ? HW - 0.04 : -HW, 0.05, -1.55, side > 0 ? HW : -HW + 0.04, yB, 1.55, 0);   // skirts
  }
  if (car.track - 0.12 > HW) {
    // wheels that stand out beside the body (a rover's, vehicle.ts: MOON_ROVER): an arm out to each hub, and a fender
    // over each wheel; at rest the hub is R over the ground, which is CG - cgH below the model's ground
    const hub = car.R + CG - car.setups.gravel.cgH, r = car.R;
    for (const side of [-1, 1]) for (const z of [-car.a, car.b]) {
      flat(0.12); mb.box(side > 0 ? HW - 0.02 : -car.track + 0.1, hub - 0.04, z - 0.05, side > 0 ? car.track - 0.1 : -HW + 0.02, hub + 0.04, z + 0.05, 0);   // arm
      paint(); mb.box(side * car.track - 0.15, hub + r + 0.05, z - r * 0.95, side * car.track + 0.15, hub + r + 0.08, z + r * 0.95, 0);              // fender
    }
  }
  if (!car.home) { flat(0.3, 0.3, 0.31); mb.box(0.4, 0.22, 1.9, 0.5, 0.29, 2.02, 0); }      // exhaust (a world's car has none)
  return shiftMesh(mb, 0, -CG, 0).data();                                                              // the wiper moves: buildWiper
}

/** Where the exhaust's pipe ends, at the back on the right (the box drawn in buildCarBody), before the shift by CG. */
export const EXHAUST: Vec3 = [0.45, 0.255, 2.02];
/** Anti-lag's flame at the pipe (game/bangs.ts): it is gone `for` s after a bang (chosen: a flash, as such flames are
 *  seen on film, from memory), and at full strength reaches `long` m out of the pipe and is `wide` times the model's
 *  width. */
export const FLAME = { for: 0.08, long: 0.75, wide: 1.2 } as const;
/** How big the flame is, 0 to 1, `age` s after a bang of this strength (bangs.ts: 0.35 to 0.85). */
export const flameSize = (age: number, strength: number): number => age < 0 || age >= FLAME.for ? 0 : strength * (1 - age / FLAME.for);

/** The flame, 1 m long out along +z from the pipe's end at the origin: two blades crossed, each an orange sheath, 0.16 m
 *  across at its widest, round a yellow core; both faces of each, as it is seen from any side; and across them at the
 *  pipe a glow that faces back, as from behind the blades are seen edge on. car-view.ts sizes it. */
export function buildFlame(): MeshData {
  const mb = new MeshB(96); mb.layer = L.WHITE;
  const blade = (w: number, len: number, col: Vec3, alpha: number): void => {
    mb.col = col; mb.alpha = alpha;
    for (const across of [[1, 0, 0], [0, 1, 0]] as Vec3[]) {
      const at = (x: number, z: number): Vec3 => [across[0] * x, across[1] * x, z], n: Vec3 = [across[1], -across[0], 0];
      const root = [at(-w * 0.35, 0), at(w * 0.35, 0)] as const, belly = [at(-w, len * 0.3), at(w, len * 0.3)] as const, tip = at(0, len);
      for (const side of [n, vscale(n, -1)]) {
        quadF(mb, root[0], root[1], belly[1], belly[0], side);
        triF(mb, belly[0], belly[1], tip, side, [0, 0], [1, 0], [0.5, 1]);
      }
    }
  };
  blade(0.08, 1, [1, 0.42, 0.08], 0.75);
  blade(0.04, 0.55, [1, 0.86, 0.45], 0.95);
  mb.col = [1, 0.7, 0.3]; mb.alpha = 0.85;
  const glow = (x: number, y: number): Vec3 => [x, y, 0.04];
  for (const side of [[0, 0, 1], [0, 0, -1]] as Vec3[]) quadF(mb, glow(0, -0.08), glow(0.08, 0), glow(0, 0.08), glow(-0.08, 0), side);
  return mb.data();
}

export function buildBrakeGlow(): MeshData {
  const mb = new MeshB(16); mb.layer = L.LIGHTS; mb.col = [1, 1, 1];
  for (const s of [-1, 1]) quadF(mb, [s * 0.365, 0.662, 1.908], [s * 0.765, 0.662, 1.908], [s * 0.765, 0.832, 1.908], [s * 0.365, 0.832, 1.908], [0, 0, 1]);
  return shiftMesh(mb, 0, -CG, 0).data();
}

/** Of the wheel's radius, the share that its rim fills on the wheel's texture (textures.ts: L.WHEEL, 41 of 64). */
const RIM = 41 / 64;
// Axis along X, centred. The rim texture is on both faces. The tread is rubber's, or a spring tyre's (TyreMaterial),
// whose sidewall is its springs too.
export function buildWheel(car: Vehicle, material: TyreMaterial['id'] = 'rubber'): MeshData {
  const mb = new MeshB(256), R = car.R, w = 0.1, n = 12;
  for (let j = 0; j < n; j++) {
    const a0 = j / n * TAU, a1 = (j + 1) / n * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), am = (a0 + a1) / 2;
    mb.layer = material === 'spring' ? L.SPRING : L.TREAD; mb.col = [1, 1, 1];
    quadF(mb, [-w, R * c0, R * s0], [w, R * c0, R * s0], [w, R * c1, R * s1], [-w, R * c1, R * s1], [0, Math.cos(am), Math.sin(am)], 0, j / 3, 1, (j + 1) / 3);
    mb.layer = L.WHEEL;
    if (material !== 'spring') {
      for (const s of [-1, 1]) triF(mb, [s * w, 0, 0], [s * w, R * c0, R * s0], [s * w, R * c1, R * s1], [s, 0, 0], [0.5, 0.5], [0.5 + 0.5 * s0 * s, 0.5 - 0.5 * c0], [0.5 + 0.5 * s1 * s, 0.5 - 0.5 * c1]);
      continue;
    }
    // a spring tyre: the rim as rubber's wheel has it, and round it, where rubber's sidewall is, the woven springs
    const r = RIM * R, k = 0.5 * RIM;
    for (const s of [-1, 1]) {
      mb.layer = L.WHEEL;
      triF(mb, [s * w, 0, 0], [s * w, r * c0, r * s0], [s * w, r * c1, r * s1], [s, 0, 0], [0.5, 0.5], [0.5 + k * s0 * s, 0.5 - k * c0], [0.5 + k * s1 * s, 0.5 - k * c1]);
      mb.layer = L.SPRING;
      quadF(mb, [s * w, r * c0, r * s0], [s * w, R * c0, R * s0], [s * w, R * c1, R * s1], [s * w, r * c1, r * s1], [s, 0, 0], 0, j / 3, 0.4, (j + 1) / 3);
    }
  }
  return mb.data();
}

// ---- the cabin ----
// What the driver sees from the seat (camera.ts: the cockpit). The body's panels are drawn from outside only, so from
// inside there is nothing of them: the cabin is its own shell, the panels' inner faces with their windows open, and in
// it the dashboard, the cage, the seats and the levers. The steering wheel, the dials' needles and the gear's digit are
// meshes of their own, which the car's view turns and switches (car-view.ts). Every measure is chosen.

/** Where the steering wheel's hub is in the car (from the ground, as the models are), and how far its column leans
 *  back from level, rad: the wheel faces the driver's chest. */
export const WHEEL_HUB: Vec3 = [-0.36, 0.81, -0.21];
export const WHEEL_LEAN = 0.42;
/** The middle of the instruments' panel, and how far it leans back. The dials lie in its plane, x to the driver's
 *  right and y up, each a circle of `DIAL_R` at `DIALS`; the gear's digit is between them. */
export const PANEL_AT: Vec3 = [-0.36, 0.955, -0.47];
export const PANEL_LEAN = 0.3;
export const DIAL_R = 0.043;
export const DIALS: readonly [revs: number, speed: number] = [-0.1, 0.1];
/** A dial's needle at a share of its scale: from lower left, clockwise through three quarters of a turn; rad from the
 *  panel's x axis, anticlockwise. */
export const needleAngle = (share: number): number => (225 - 270 * Math.min(1, Math.max(0, share))) * TAU / 360;
/** The speed at the end of the speed dial's scale, m/s (252 km/h). */
export const DIAL_SPEED = 70;

export function buildCockpit(car: Vehicle): MeshData {
  const mb = new MeshB(2048);
  const flat = (r: number, g?: number, b?: number): void => { mb.layer = L.WHITE; mb.col = [r, g == null ? r * 1.04 : g, b == null ? r * 1.1 : b]; };
  const { A, D, E, B } = GREENHOUSE, { screen, hatch, front, rear } = OPENINGS;      // the greenhouse, as buildCarBody has it
  const mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
  // a panel seen from inside: the quad p00, p10, p11, p01 cut into cells at the shares `ss` and `ts`, less the cells
  // that are open for glass (buildGlass)
  const frame = (p: readonly Vec3[], ss: readonly number[], ts: readonly number[], glass: (i: number, j: number) => boolean, dir: Vec3): void => {
    const P = (s: number, t: number): Vec3 => panelAt(p, s, t);
    for (let i = 0; i + 1 < ss.length; i++) for (let j = 0; j + 1 < ts.length; j++) {
      if (!glass(i, j)) quadF(mb, P(ss[i]!, ts[j]!), P(ss[i + 1]!, ts[j]!), P(ss[i + 1]!, ts[j + 1]!), P(ss[i]!, ts[j + 1]!), dir);
    }
  };
  const IN: Vec3 = [-1, 0, 0], UP: Vec3 = [0, 1, 0], DOWN: Vec3 = [0, -1, 0], BACK: Vec3 = [0, 0, 1], FWD: Vec3 = [0, 0, -1];
  for (const m of [false, true]) {
    mb.mirror = m;
    flat(0.34);
    frame(PANELS.side, [0, ...rear.s, ...front.s, 1], [0, ...front.t, 1], (i, j) => j === 1 && (i === 1 || i === 3), IN);      // the side and its two windows
    flat(0.28);
    quadF(mb, [0.75, 0.3, -0.8], [0.75, 0.3, 1.7], B, A, IN);                                    // the door, below the windows
    flat(0.4); mb.box(0.69, 0.6, -0.5, 0.75, 0.66, 0.4, 0, 'r');                                // its armrest
    flat(0.24); mb.box(0.54, 0.3, car.b - 0.44, 0.75, 0.74, Math.min(1.7, car.b + 0.44), 0, 'ru');             // the tub over the rear wheel, which else shows in the cabin
    // the cage: up the screen's pillar, along the roof, the hoop behind the seats, a stay to the tail, a cross in the door
    flat(0.8, 0.81, 0.82);
    mb.bar([0.68, 0.3, -0.72], [0.585, 1.3, -0.27], 0.04); mb.bar([0.585, 1.3, -0.27], [0.57, 1.31, 0.62], 0.04);
    mb.bar([0.66, 0.3, 0.62], [0.57, 1.31, 0.62], 0.04); mb.bar([0.57, 1.31, 0.62], [0.6, 0.55, 1.62], 0.04);
    mb.bar([0.67, 0.42, -0.68], [0.65, 0.78, 0.62], 0.035); mb.bar([0.675, 0.78, -0.6], [0.655, 0.42, 0.62], 0.035);
  }
  mb.mirror = false;
  flat(0.34);
  frame(PANELS.screen, [0, ...screen.s, 1], [0, ...screen.t, 1], (i, j) => i === 1 && j === 1, [0, -0.5, 1]);            // the screen's frame
  frame(PANELS.hatch, [0, ...hatch.s, 1], [0, ...hatch.t, 1], (i, j) => i === 1 && j === 1, [0, -0.5, -1]);              // the hatch's
  flat(0.5); quadF(mb, mx(E), E, D, mx(D), DOWN);                                                // the roof's lining
  flat(0.2);
  quadF(mb, [-0.75, 0.3, -0.8], [0.75, 0.3, -0.8], [0.75, 0.3, 1.7], [-0.75, 0.3, 1.7], UP);     // the floor
  quadF(mb, [-0.75, 0.3, -0.8], [0.75, 0.3, -0.8], [0.75, 0.84, -0.8], [-0.75, 0.84, -0.8], BACK);      // under the dashboard
  quadF(mb, [-0.75, 0.3, 1.7], [0.75, 0.3, 1.7], [0.75, 0.9, 1.7], [-0.75, 0.9, 1.7], FWD);      // behind the load space
  flat(0.8, 0.81, 0.82);
  mb.bar([-0.585, 1.3, -0.27], [0.585, 1.3, -0.27], 0.04); mb.bar([-0.57, 1.31, 0.62], [0.57, 1.31, 0.62], 0.04);          // the cage across, at the screen and at the hoop
  mb.bar([-0.64, 0.5, 0.62], [0.58, 1.22, 0.62], 0.035);                                         // and the hoop's diagonal
  // the dashboard: a top that falls toward the driver, and its face
  flat(0.3);
  quadF(mb, [-0.75, 0.855, -0.8], [0.75, 0.855, -0.8], [0.75, 0.89, -0.44], [-0.75, 0.89, -0.44], UP);
  flat(0.26);
  quadF(mb, [-0.75, 0.89, -0.44], [0.75, 0.89, -0.44], [0.75, 0.62, -0.4], [-0.75, 0.62, -0.4], [0, -0.2, 1]);
  quadF(mb, [-0.75, 0.62, -0.4], [0.75, 0.62, -0.4], [0.75, 0.62, -0.8], [-0.75, 0.62, -0.8], DOWN);
  // the instruments' hood, open to the driver, and the panel in it (the dials are a mesh of their own, lit by themselves)
  const cp = Math.cos(PANEL_LEAN), sp = Math.sin(PANEL_LEAN), at = (x: number, y: number, out: number): Vec3 => [PANEL_AT[0] + x, PANEL_AT[1] + y * cp + out * sp, PANEL_AT[2] - y * sp + out * cp];
  flat(0.1); quadF(mb, at(-0.17, -0.065, -0.004), at(0.17, -0.065, -0.004), at(0.17, 0.058, -0.004), at(-0.17, 0.058, -0.004), [0, sp, cp]);
  flat(0.24);
  quadF(mb, at(-0.18, 0.062, -0.09), at(0.18, 0.062, -0.09), at(0.18, 0.062, 0.03), at(-0.18, 0.062, 0.03), UP);
  quadF(mb, at(-0.18, 0.062, -0.09), at(0.18, 0.062, -0.09), at(0.18, 0.062, 0.03), at(-0.18, 0.062, 0.03), DOWN);
  for (const x of [-0.18, 0.18]) for (const dir of [IN, [1, 0, 0] as Vec3]) quadF(mb, at(x, -0.07, -0.09), at(x, 0.062, -0.09), at(x, 0.062, 0.03), at(x, -0.07, 0.02), dir);
  // the steering column, from the dashboard to the wheel's hub
  flat(0.2); mb.bar([WHEEL_HUB[0], WHEEL_HUB[1] - 0.08, -0.42], [WHEEL_HUB[0], WHEEL_HUB[1], WHEEL_HUB[2] - 0.01], 0.07);
  // the tunnel between the seats, the gear lever and the tall handbrake
  flat(0.25); mb.box(-0.13, 0.3, -0.62, 0.13, 0.5, 1.0, 0, 'u');
  flat(0.55, 0.55, 0.57); mb.bar([0.0, 0.5, -0.12], [-0.03, 0.76, -0.17], 0.022); mb.bar([0.1, 0.5, 0.06], [0.09, 0.88, -0.02], 0.022);
  flat(0.12); mb.box(-0.055, 0.75, -0.195, -0.005, 0.8, -0.145, 0);
  flat(0.55, 0.12, 0.08); mb.box(0.07, 0.86, -0.045, 0.115, 0.95, 0.0, 0);
  // the seats: the co-driver's, a bucket with wings at the head, and the driver's own, whose back stays under the eye
  const seat = (x: number, top: number, head: boolean): void => {
    flat(0.22);
    mb.box(x - 0.21, 0.36, -0.08, x + 0.21, 0.5, 0.44, 0, 'u');
    mb.box(x - 0.21, 0.5, 0.36, x + 0.21, top, 0.48, 0, 'u');
    flat(0.18);
    for (const s of [-1, 1]) {
      mb.box(x + s * 0.21 - 0.03, 0.5, -0.02, x + s * 0.21 + 0.03, 0.6, 0.4, 0, 'u');
      if (head) mb.box(x + s * 0.17 - 0.03, 0.98, 0.26, x + s * 0.17 + 0.03, top, 0.4, 0);
    }
  };
  seat(-SEAT_X, 1.2, true); seat(SEAT_X, 0.98, false);
  flat(0.15); mb.box(-0.075, 1.245, -0.33, 0.075, 1.285, -0.315, 0);                                  // the mirror on the screen
  return shiftMesh(mb, 0, -CG, 0).data();
}
/** How far the seats are from the car's middle: the driver's on the left. */
export const SEAT_X = -0.36;

/** The cabin's glass: a pane in each opening of its shell (glass.ts: PANES), facing in, so that it is drawn from the
 *  seat only. Its normal is the way out of the car, where the dust lies and the sun falls (gl.ts: glassMaterial); u is
 *  1 on the screen, which has the tinted band, and v the share of the pane's height. */
export function buildGlass(): MeshData {
  const mb = new MeshB(32);
  mb.layer = L.WHITE; mb.col = [1, 1, 1];
  for (const p of PANES) {
    const u = p.id === 'screen' ? 1 : 0, [a, b, c, d] = p.corners;
    mb.normal = p.out;
    quadF(mb, a, b, c, d, vscale(p.out, -1), u, 0, u, 1);
  }
  mb.normal = null;
  return shiftMesh(mb, 0, -CG, 0).data();
}

/** The wiper in its own frame: from its pivot along x, with the screen's glass in the plane z = 0 and its outside
 *  toward −z. The arm stands off the glass; the blade lies on it. */
export function buildWiper(): MeshData {
  const mb = new MeshB(128);
  mb.layer = L.WHITE; mb.col = [0.05, 0.052, 0.055];
  mb.box(-0.025, -0.025, -0.045, 0.025, 0.025, 0, 0);                                                  // the pivot's cap
  mb.bar([0, 0, -0.035], [WIPER.reach, 0, -0.02], 0.018);                                               // the arm
  mb.bar([WIPER.blade, 0, -0.008], [WIPER.reach, 0, -0.008], 0.016);                                    // the blade
  return mb.data();
}

/** The steering wheel, in its own plane: x to the driver's right, y up, z toward the driver, its hub at the origin.
 *  A mark at the top says how far it is turned. */
export function buildSteeringWheel(): MeshData {
  const mb = new MeshB(512), R = 0.165, n = 16;
  mb.layer = L.WHITE; mb.col = [0.16, 0.16, 0.17];
  const at = (a: number, r = R): Vec3 => [r * Math.sin(a), r * Math.cos(a), 0];
  for (let i = 0; i < n; i++) mb.bar(at(i / n * TAU), at((i + 1) / n * TAU), 0.03);
  mb.col = [0.38, 0.38, 0.4];
  for (const a of [TAU / 4, TAU / 2, 3 * TAU / 4]) mb.bar([0, 0, -0.012], vadd(at(a, R - 0.01), [0, 0, 0]), 0.026);
  mb.box(-0.045, -0.045, -0.03, 0.045, 0.045, 0.012, 0);
  mb.col = [0.85, 0.78, 0.2];
  mb.bar(at(-0.05, R), at(0.05, R), 0.032);
  return mb.data();
}

/** The dials' faces and scales, in the panel's plane (x to the driver's right, y up, z toward the driver): the revs on
 *  the left, red from the redline (`red`, as a share of the scale), and the speed on the right. */
export function buildDials(red: number): MeshData {
  const mb = new MeshB(512), Z: Vec3 = [0, 0, 1];
  mb.layer = L.WHITE;
  const dial = (cx: number, ticks: number, redFrom: number): void => {
    mb.col = [0.035, 0.04, 0.045];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * TAU, b = (i + 1) / 20 * TAU;
      triF(mb, [cx, 0, 0], [cx + DIAL_R * Math.cos(a), DIAL_R * Math.sin(a), 0], [cx + DIAL_R * Math.cos(b), DIAL_R * Math.sin(b), 0], Z, [0, 0], [1, 0], [1, 1]);
    }
    for (let i = 0; i <= ticks; i++) {
      const share = i / ticks, a = needleAngle(share), c = Math.cos(a), s = Math.sin(a), w = i % 2 ? 0.0012 : 0.002, r0 = DIAL_R * (i % 2 ? 0.8 : 0.7), r1 = DIAL_R * 0.94;
      mb.col = share >= redFrom ? [0.95, 0.2, 0.14] : [0.86, 0.9, 0.92];
      quadF(mb, [cx + r0 * c + w * s, r0 * s - w * c, 0.001], [cx + r1 * c + w * s, r1 * s - w * c, 0.001], [cx + r1 * c - w * s, r1 * s + w * c, 0.001], [cx + r0 * c - w * s, r0 * s + w * c, 0.001], Z);
    }
  };
  dial(DIALS[0], 16, red); dial(DIALS[1], 14, 2);
  return mb.data();
}

/** A dial's needle, pointing along x from the dial's middle. */
export function buildNeedle(): MeshData {
  const mb = new MeshB(16), Z: Vec3 = [0, 0, 1];
  mb.layer = L.WHITE; mb.col = [1, 0.42, 0.12];
  quadF(mb, [-0.008, -0.0022, 0.003], [DIAL_R * 0.86, -0.0009, 0.003], [DIAL_R * 0.86, 0.0009, 0.003], [-0.008, 0.0022, 0.003], Z);
  return mb.data();
}

/** The gear's digit: its seven segments, each a mesh, in the panel's plane about the digit's middle. In the usual
 *  order: the top, the two on the right from the top, the bottom, the two on the left from the bottom, the middle. */
export function buildSegments(): MeshData[] {
  const w = 0.011, h = 0.02, t = 0.0045, Z: Vec3 = [0, 0, 1], lift = 0.012;      // a little above the dials' middles, clear of the wheel's rim
  const bar = (x0: number, y0: number, x1: number, y1: number): MeshData => {
    const mb = new MeshB(8); mb.layer = L.WHITE; mb.col = [0.77, 0.875, 0.32];
    quadF(mb, [x0, y0 + lift, 0.001], [x1, y0 + lift, 0.001], [x1, y1 + lift, 0.001], [x0, y1 + lift, 0.001], Z);
    return mb.data();
  };
  const across = (y: number): MeshData => bar(-w + t / 2, y - t / 2, w - t / 2, y + t / 2), up = (x: number, y0: number): MeshData => bar(x - t / 2, y0 + t / 2, x + t / 2, y0 + h - t / 2);
  return [across(h), up(w, 0), up(w, -h), across(-h), up(-w, -h), up(-w, 0), across(0)];
}
/** Which segments are lit for each gear: 1 to 8, and r, n and d as such a digit can write them. */
export const SEGMENTS: Record<string, string> = { 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', R: 'eg', N: 'ceg', D: 'bcdeg' };
/** What the gear's digit shows. */
export const gearSign = (gear: number, electric: boolean): string => gear < 0 ? 'R' : gear === 0 ? 'N' : electric ? 'D' : String(Math.min(8, gear));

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

/** The life of LHS 1140 b (sim/world.ts: life), at scale 1. Dark, as a photosynthesizer under a red dwarf may be
 *  (Kiang et al. 2007): a purple black, with a lighter rim where a cushion grows out over the snow. Shapes and colours
 *  chosen. A mat: a flat patch 1.2 m across, its edge ragged, lying on the ground. A cushion: a low mound 1 m across and
 *  0.3 m high, its sides in bands as a stromatolite's layers are. A frond: a stout stalk and a broad blade with a rib,
 *  0.55 m high, leaning. */
export const LIFE_DARK: Vec3 = [0.1, 0.05, 0.08], LIFE_RIM: Vec3 = [0.3, 0.2, 0.18], LIFE_MAT: Vec3 = [0.22, 0.07, 0.09];
export function buildLife(kind: LifeKind): MeshData {
  const mb = new MeshB(512);
  mb.layer = L.WHITE; mb.layerB = L.WHITE;
  if (kind === 'mat') {
    // a fan of triangles from the middle, its rim at a radius that wanders
    const N = 12, rim = Array.from({ length: N }, (_, j) => 0.6 * (0.7 + 0.3 * Math.abs(Math.sin(j * 2.3 + 0.4)) + 0.12 * Math.sin(j * 5.1)));
    mb.col = LIFE_MAT; mb.normal = [0, 1, 0];
    for (let j = 0; j < N; j++) {
      const a0 = j / N * 2 * Math.PI, a1 = (j + 1) / N * 2 * Math.PI, r0 = rim[j]!, r1 = rim[(j + 1) % N]!;
      mb.tri([0, 0, 0], [Math.cos(a1) * r1, 0, Math.sin(a1) * r1], [Math.cos(a0) * r0, 0, Math.sin(a0) * r0], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]);
    }
    mb.normal = null;
    return mb.data();
  }
  if (kind === 'cushion') {
    // rings of a squashed dome, the lowest the rim's colour, the upper ones darker, a band of the rim's halfway up
    const N = 10, rings = [[0.5, 0], [0.48, 0.09], [0.42, 0.17], [0.32, 0.24], [0.17, 0.29], [0, 0.31]] as const;
    const cols: Vec3[] = [LIFE_RIM, LIFE_DARK, LIFE_RIM, LIFE_DARK, LIFE_DARK];
    for (let k = 0; k + 1 < rings.length; k++) {
      const [r0, y0] = rings[k]!, [r1, y1] = rings[k + 1]!;
      mb.col = cols[k]!;
      for (let j = 0; j < N; j++) {
        const a0 = j / N * 2 * Math.PI, a1 = (j + 1) / N * 2 * Math.PI, w = (a: number, r: number): number => r * (1 + 0.08 * Math.sin(a * 3 + 1));
        const p = (a: number, r: number, y: number): Vec3 => [Math.cos(a) * w(a, r), y, Math.sin(a) * w(a, r)];
        if (r1 > 0) mb.quad(p(a0, r0, y0), p(a0, r1, y1), p(a1, r1, y1), p(a1, r0, y0));
        else mb.tri(p(a0, r0, y0), [0, y1, 0], p(a1, r0, y0), [0, 0], [0.5, 1], [1, 0]);
      }
    }
    return mb.data();
  }
  // a frond: the stalk, a bar leaning a little, and the blade, a diamond with a rib, both faces
  mb.col = LIFE_RIM; mb.bar([0, -0.05, 0], [0, 0.18, 0.04], 0.07);
  mb.col = LIFE_DARK;
  const base: Vec3 = [0, 0.16, 0.04], tip: Vec3 = [0, 0.55, 0.16], l: Vec3 = [-0.16, 0.36, 0.1], r: Vec3 = [0.16, 0.36, 0.1];
  mb.quad(base, r, tip, l); mb.quad(base, l, tip, r);
  mb.col = LIFE_RIM; mb.bar(base, tip, 0.025);
  return mb.data();
}

/** A spectator, standing or sitting on the ground, facing +z, 1.72 m tall at scale 1: boxes for the legs, the body,
 *  the arms and the head. The colours of the jacket, the trousers and the skin are marks (JACKET, TROUSERS, SKIN)
 *  that the shader puts each person's own colours in place of, by its tint (gl.ts: WATCH). Sizes chosen. */
export const JACKET: Vec3 = [1, 0, 1], TROUSERS: Vec3 = [0, 1, 1], SKIN: Vec3 = [1, 1, 0];
export function buildPerson(sitting: boolean): MeshData {
  const mb = new MeshB(256);
  mb.layer = L.WHITE;
  const box = (col: Vec3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = 'u'): void => { mb.col = col; mb.box(x0, y0, z0, x1, y1, z1, 0, skip); };
  if (!sitting) {
    box(TROUSERS, -0.17, 0, -0.08, -0.03, 0.86, 0.08); box(TROUSERS, 0.03, 0, -0.08, 0.17, 0.86, 0.08);
    box(JACKET, -0.21, 0.84, -0.12, 0.21, 1.46, 0.12);
    box(JACKET, -0.3, 0.88, -0.07, -0.21, 1.43, 0.07, 'u'); box(JACKET, 0.21, 0.88, -0.07, 0.3, 1.43, 0.07, 'u');
    box(SKIN, -0.1, 1.48, -0.1, 0.1, 1.72, 0.11);
  } else {
    // on the ground, the knees up, the arms round them
    box(TROUSERS, -0.17, 0, -0.05, -0.03, 0.17, 0.32); box(TROUSERS, 0.03, 0, -0.05, 0.17, 0.17, 0.32);
    box(TROUSERS, -0.17, 0, 0.32, -0.03, 0.42, 0.46); box(TROUSERS, 0.03, 0, 0.32, 0.17, 0.42, 0.46);
    box(JACKET, -0.21, 0.08, -0.2, 0.21, 0.68, 0.04);
    box(JACKET, -0.29, 0.3, -0.1, -0.2, 0.62, 0.36); box(JACKET, 0.2, 0.3, -0.1, 0.29, 0.62, 0.36);
    box(SKIN, -0.1, 0.7, -0.15, 0.1, 0.94, 0.06);
  }
  return mb.data();
}

/** A camera on a stand, where a group of spectators would stand on Earth (sim/world.ts: spectators, AU of
 *  docs/PLAN.md): the rally on the other worlds is watched from afar. Three legs to a head 1.3 m up, a body, a lens
 *  and its hood that face +z, and a red lamp on top, lit while it records. It turns to follow the car as the people do
 *  (gl.ts: WATCH), legs and all. Sizes and colours chosen. */
const CAM_BODY: Vec3 = [0.13, 0.13, 0.14], CAM_LEG: Vec3 = [0.42, 0.43, 0.45], CAM_GLASS: Vec3 = [0.04, 0.06, 0.1], CAM_LAMP: Vec3 = [0.95, 0.08, 0.06];
export function buildCamera(): MeshData {
  const mb = new MeshB(128);
  mb.layer = L.WHITE;
  const box = (col: Vec3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = 'u'): void => { mb.col = col; mb.box(x0, y0, z0, x1, y1, z1, 0, skip); };
  for (const [x, z] of [[-0.32, -0.22], [0.32, -0.22], [0, 0.34]] as const) box(CAM_LEG, x - 0.02, 0, z - 0.02, x + 0.02, 1.3, z + 0.02);
  box(CAM_LEG, -0.34, 1.28, -0.24, 0.34, 1.32, 0.36, '');
  box(CAM_BODY, -0.12, 1.32, -0.26, 0.12, 1.58, 0.16, '');
  box(CAM_BODY, -0.075, 1.37, 0.16, 0.075, 1.52, 0.36, 'f');
  box(CAM_BODY, -0.1, 1.52, 0.24, 0.1, 1.55, 0.42, 'f');
  box(CAM_GLASS, -0.06, 1.38, 0.36, 0.06, 1.51, 0.37, 'f');
  box(CAM_LAMP, -0.025, 1.58, 0.1, 0.025, 1.61, 0.14, '');
  return mb.data();
}

// Buildings (sim/world.ts: farms), each one model drawn for every instance of its kind. Its walls, its roof and its
// door are marked in these colours, for which the shader puts the paint that the instance's tint picks (gl.ts: BUILT).
export const WALL: Vec3 = [1, 0, 1], ROOF: Vec3 = [0, 1, 1], DOOR: Vec3 = [1, 1, 0];
const TRIM: Vec3 = [0.92, 0.91, 0.88], STONE: Vec3 = [0.6, 0.59, 0.56], EAVES: Vec3 = [0.3, 0.27, 0.24], BRICK: Vec3 = [0.52, 0.3, 0.24];
/** The floor stands this far above the highest ground under the building; the foundation goes FOUNDATION below it. */
export const FLOOR = 0.4;
type Side = 'front' | 'back' | 'left' | 'right';
interface Opening { side: Side; at: number; y: number; w: number; h: number; door?: boolean }
// Each kind's walls to the eaves (m), the roof's pitch (degrees) and how far it reaches past the walls, a chimney (where
// along the ridge), and its windows and doors: on which side, where along it (the model's x on the front and the
// back, its z on the sides), the height of its middle, and its size. The front faces +z. Chosen.
const SHAPES: Readonly<Record<BuildingKind, { eave: number; pitch: number; over: number; chimney?: number; openings: Opening[] }>> = {
  house: {
    eave: 5.6, pitch: 38, over: 0.5, chimney: 2,
    openings: [
      { side: 'front', at: 0, y: FLOOR + 1.05, w: 1, h: 2.1, door: true },
      ...[-3.9, -2.2, 2.2, 3.9].map(at => ({ side: 'front' as const, at, y: 2.1, w: 0.9, h: 1.25 })),
      ...[-3.6, -1.2, 1.2, 3.6].flatMap(at => [{ side: 'front' as const, at, y: 4.4, w: 0.9, h: 1.2 }, { side: 'back' as const, at, y: 2.1, w: 0.9, h: 1.25 }, { side: 'back' as const, at, y: 4.4, w: 0.9, h: 1.2 }]),
      ...(['left', 'right'] as const).flatMap(side => [{ side, at: -1.5, y: 2.1, w: 0.9, h: 1.25 }, { side, at: 1.5, y: 2.1, w: 0.9, h: 1.25 }, { side, at: 0, y: 4.4, w: 0.9, h: 1.2 }, { side, at: 0, y: 6.6, w: 0.6, h: 0.7 }]),
    ],
  },
  barn: {
    eave: 4.4, pitch: 40, over: 0.4,
    openings: [
      { side: 'front', at: 0, y: FLOOR + 1.7, w: 3.6, h: 3.4, door: true },
      { side: 'front', at: -6.5, y: FLOOR + 1, w: 1, h: 2, door: true }, { side: 'front', at: 6.5, y: FLOOR + 1, w: 1, h: 2, door: true },
      ...[-8.5, -4, 4, 8.5].map(at => ({ side: 'front' as const, at, y: 3.4, w: 0.7, h: 0.5 })),
      ...(['left', 'right'] as const).flatMap(side => [{ side, at: 0, y: 5.6, w: 1.6, h: 1.4, door: true }, { side, at: -3, y: 2, w: 0.7, h: 0.5 }, { side, at: 3, y: 2, w: 0.7, h: 0.5 }]),
    ],
  },
  shed: {
    eave: 2.3, pitch: 25, over: 0.3,
    openings: [{ side: 'front', at: 0.9, y: FLOOR + 0.95, w: 0.9, h: 1.9, door: true }, { side: 'front', at: -1.2, y: 1.6, w: 0.6, h: 0.5 }],
  },
};

export function buildBuilding(kind: BuildingKind): MeshData {
  const { w, d } = BUILDING[kind], sh = SHAPES[kind], hx = w / 2, hz = d / 2, slope = sh.pitch * TAU / 360;
  const rise = hz * Math.tan(slope), top = sh.eave + rise, mb = new MeshB(1024);
  // the foundation, of stone, from below the lowest ground to the floor
  mb.layer = L.ROCK; mb.col = STONE; mb.box(-hx, -FOUNDATION - 0.3, -hz, hx, FLOOR, hz, 2, 'tu');
  // the walls, of boards, and the gables (the ridge runs along x)
  mb.layer = L.BOARDS; mb.col = WALL; mb.box(-hx, FLOOR, -hz, hx, sh.eave, hz, 2, 'tu');
  for (const sx of [-1, 1]) triF(mb, [sx * hx, sh.eave, -hz], [sx * hx, sh.eave, hz], [sx * hx, top, 0], [sx, 0, 0], [0, sh.eave / 2], [d / 2, sh.eave / 2], [hz / 2, top / 2]);
  // white boards at the corners
  mb.layer = L.WHITE; mb.col = TRIM;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * hx - 0.09, FLOOR, sz * hz - 0.09, sx * hx + 0.09, sh.eave, sz * hz + 0.09, 0, 'tu');
  // the roof: a slope each way from the eaves, past the walls, to the ridge; under it the eaves, dark, and at its edges
  // white boards
  const ex = hx + sh.over, ez = hz + sh.over, ey = sh.eave - sh.over * Math.tan(slope), len = Math.hypot(ez, top - ey), t = 0.16;
  for (const sz of [-1, 1]) {
    const up: Vec3 = [0, Math.cos(slope), sz * Math.sin(slope)];
    mb.layer = L.ROOF; mb.col = ROOF;
    quadF(mb, [-ex, ey, sz * ez], [ex, ey, sz * ez], [ex, top, 0], [-ex, top, 0], up, 0, 0, ex, len / 2);
    mb.layer = L.WHITE; mb.col = EAVES;
    quadF(mb, [-ex, ey - t, sz * ez], [ex, ey - t, sz * ez], [ex, top - t, 0], [-ex, top - t, 0], vscale(up, -1));
    mb.col = TRIM;
    quadF(mb, [-ex, ey - t, sz * ez], [ex, ey - t, sz * ez], [ex, ey, sz * ez], [-ex, ey, sz * ez], [0, 0, sz]);
    for (const sx of [-1, 1]) quadF(mb, [sx * ex, ey - t, sz * ez], [sx * ex, top - t, 0], [sx * ex, top, 0], [sx * ex, ey, sz * ez], [sx, 0, 0]);
  }
  // a chimney of brick through the ridge
  if (sh.chimney !== undefined) { mb.layer = L.WHITE; mb.col = BRICK; mb.box(sh.chimney - 0.3, top - 1.2, -0.3, sh.chimney + 0.3, top + 0.9, 0.3, 0, 'u'); }
  // the windows and the doors, each a picture a little out from its wall: a window as it is, a door in its paint
  mb.layer = L.OPENINGS;
  for (const o of sh.openings) {
    const n: Vec3 = o.side === 'front' ? [0, 0, 1] : o.side === 'back' ? [0, 0, -1] : o.side === 'right' ? [1, 0, 0] : [-1, 0, 0];
    // the right of one who looks at the wall from outside
    const r: Vec3 = [n[2], 0, -n[0]], off = 0.03;
    const c: Vec3 = o.side === 'front' || o.side === 'back' ? [o.at, o.y, n[2] * (hz + off)] : [n[0] * (hx + off), o.y, o.at];
    const p = (s: number, u: number): Vec3 => [c[0] + r[0] * s * o.w / 2, c[1] + u * o.h / 2, c[2] + r[2] * s * o.w / 2];
    mb.col = o.door ? DOOR : [1, 1, 1];
    quadF(mb, p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), n, o.door ? 0.5 : 0, 1, o.door ? 1 : 0.5, 0);
  }
  // a step of stone before the house's door
  if (kind === 'house') { mb.layer = L.ROCK; mb.col = STONE; mb.box(-0.8, FLOOR - 0.6, hz, 0.8, FLOOR - 0.05, hz + 0.8, 2, 'u'); }
  return mb.data();
}

// A camp's things (sim/world.ts: camps), each one model drawn for every instance of its kind, in colours of their own
// (the BUILT shader leaves a colour that is not a paint's mark as it is). Its front faces +z. The sizes are those of
// sim/world.ts (from search summaries: docs/notes/stages.md, Camps); the shapes and the colours are chosen.
const HULL: Vec3 = [0.86, 0.86, 0.83], METAL: Vec3 = [0.58, 0.59, 0.61], DARK: Vec3 = [0.13, 0.13, 0.14], GOLD: Vec3 = [0.8, 0.62, 0.26];
const CELLS: Vec3 = [0.07, 0.09, 0.17], STRAP: Vec3 = [0.66, 0.66, 0.64];
/** How far below its floor each thing reaches, so that it stands on ground that falls BASE_SPREAD under it. */
const SKIRT = BASE_SPREAD + 0.2;

/** A cylinder about the vertical line through (x, z), from y0 to y1, of n sides, with its top and its bottom. */
function cylinder(mb: MeshB, x: number, z: number, r: number, y0: number, y1: number, n: number, ends = 'tu'): void {
  const p = (k: number, y: number): Vec3 => [x + r * Math.sin(k * TAU / n), y, z + r * Math.cos(k * TAU / n)];
  for (let k = 0; k < n; k++) {
    const m = k + 0.5;
    quadF(mb, p(k, y0), p(k + 1, y0), p(k + 1, y1), p(k, y1), [Math.sin(m * TAU / n), 0, Math.cos(m * TAU / n)], k / n * 4, 0, (k + 1) / n * 4, 1);
    if (ends.includes('t')) triF(mb, [x, y1, z], p(k, y1), p(k + 1, y1), [0, 1, 0], [0.5, 0.5], [0, 0], [1, 0]);
    if (ends.includes('u')) triF(mb, [x, y0, z], p(k, y0), p(k + 1, y0), [0, -1, 0], [0.5, 0.5], [0, 0], [1, 0]);
  }
}
/** A cone's side, about the vertical line through (x, z), from radius r0 at y0 to r1 at y1. */
function frustum(mb: MeshB, x: number, z: number, r0: number, y0: number, r1: number, y1: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const a = k * TAU / n, b = (k + 1) * TAU / n, m = (k + 0.5) * TAU / n, up = (r0 - r1) / Math.max(1e-6, y1 - y0);
    quadF(mb, [x + r0 * Math.sin(a), y0, z + r0 * Math.cos(a)], [x + r0 * Math.sin(b), y0, z + r0 * Math.cos(b)], [x + r1 * Math.sin(b), y1, z + r1 * Math.cos(b)], [x + r1 * Math.sin(a), y1, z + r1 * Math.cos(a)],
      vnorm([Math.sin(m), up, Math.cos(m)]));
  }
}
/** A wheel whose axle runs along x, at (x, y, z), of radius r and width w, with a tyre dark and a hub of `hub`. */
function wheelX(mb: MeshB, x: number, y: number, z: number, r: number, w: number, hub: Vec3, n = 10): void {
  const p = (k: number, sx: number, rr: number): Vec3 => [x + sx * w / 2, y + rr * Math.cos(k * TAU / n), z + rr * Math.sin(k * TAU / n)];
  mb.layer = L.WHITE;
  for (let k = 0; k < n; k++) {
    const m = (k + 0.5) * TAU / n;
    mb.col = DARK; quadF(mb, p(k, -1, r), p(k + 1, -1, r), p(k + 1, 1, r), p(k, 1, r), [0, Math.cos(m), Math.sin(m)]);
    mb.col = hub;
    for (const sx of [-1, 1]) triF(mb, [x + sx * w / 2, y, z], p(k, sx, r), p(k + 1, sx, r), [sx, 0, 0], [0.5, 0.5], [0, 0], [1, 0]);
  }
}

export function buildBase(kind: BaseKind): MeshData {
  const mb = new MeshB(2048);
  mb.layer = L.WHITE;
  switch (kind) {
    case 'habitat': {
      // a metal part 4.4 m across and 2.6 m high on the ground, and on it the inflatable, 6.5 m across and 5.2 m high,
      // with straps round it, a rounded top, an airlock's hatch and three small windows (the arrangement chosen)
      mb.col = METAL; cylinder(mb, 0, 0, 2.2, -SKIRT, 2.6, 16);
      mb.col = HULL; cylinder(mb, 0, 0, 3.25, 2.6, 7.2, 20, 'u'); frustum(mb, 0, 0, 3.25, 7.2, 2.4, 7.8, 20); cylinder(mb, 0, 0, 2.4, 7.8, 7.8, 20, 't');
      mb.col = STRAP; for (const y of [3.7, 5.0, 6.3]) cylinder(mb, 0, 0, 3.3, y, y + 0.12, 20, '');
      mb.col = METAL; mb.box(-0.8, 0, 2.05, 0.8, 2.3, 2.9, 0, 'u');
      mb.col = DARK; mb.box(-0.5, 0.1, 2.9, 0.5, 2.0, 2.94, 0, 'u');
      for (const a of [-0.5, 0, 0.5]) {
        const r = 3.27, c = Math.cos(a), s = Math.sin(a), tx = c * 0.25, tz = -s * 0.25;
        quadF(mb, [r * s - tx, 5.4, r * c - tz], [r * s + tx, 5.4, r * c + tz], [r * s + tx, 5.9, r * c + tz], [r * s - tx, 5.9, r * c - tz], [s, 0, c]);
      }
      break;
    }
    case 'lander': {
      // a descent stage 4.3 m across its widest and 3.23 m high on its legs: an octagonal body in gold foil from 1.2 to
      // 3.1 m, a deck on it (the ascent stage gone, as at the Apollo sites), the engine's bell under it, and four legs out
      // to footpads 0.94 m across, 9.45 m apart across the diagonal
      mb.col = GOLD; cylinder(mb, 0, 0, 2.15, 1.2, 3.1, 8, '');
      mb.col = DARK; cylinder(mb, 0, 0, 2.17, 1.6, 2.7, 4, '');
      mb.col = METAL; cylinder(mb, 0, 0, 2.15, 3.1, 3.23, 8, 't'); cylinder(mb, 0, 0, 2.15, 1.05, 1.2, 8, 'u');
      mb.col = DARK; frustum(mb, 0, 0, 0.75, 0.55, 0.35, 1.05, 10);
      for (let k = 0; k < 4; k++) {
        const a = (k + 0.5) * TAU / 4, sx = Math.sin(a), sz = Math.cos(a), foot: Vec3 = [4.25 * sx, 0.35, 4.25 * sz];
        mb.col = GOLD; mb.bar([1.9 * sx, 2.8, 1.9 * sz], foot, 0.16);
        mb.col = METAL; mb.bar([1.7 * sx + 0.8 * sz, 1.2, 1.7 * sz - 0.8 * sx], vadd(foot, [0, 0.5, 0]), 0.08); mb.bar([1.7 * sx - 0.8 * sz, 1.2, 1.7 * sz + 0.8 * sx], vadd(foot, [0, 0.5, 0]), 0.08);
        mb.col = METAL; cylinder(mb, foot[0], foot[2], 0.47, -SKIRT, 0.35, 10, 't');
      }
      break;
    }
    case 'buggy': {
      // an open rover 3.1 m long (along +z) and 1.8 m wide, its wheels 0.8 m across, 2.3 m apart along it: a frame, two
      // seats, fenders, the controls between the seats and a dish on a mast in front (the dish and its mast chosen)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheelX(mb, sx * 0.78, 0.4, sz * 1.15, 0.4, 0.23, METAL);
      mb.col = METAL; mb.box(-0.6, 0.42, -1.55, 0.6, 0.55, 1.55, 0);
      mb.col = GOLD; for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * 0.78 - 0.115, 0.82, sz * 1.15 - 0.45, sx * 0.78 + 0.115, 0.86, sz * 1.15 + 0.45, 0);
      mb.col = DARK; for (const sx of [-1, 1]) { mb.box(sx * 0.35 - 0.24, 0.55, -0.55, sx * 0.35 + 0.24, 0.65, -0.05, 0); mb.box(sx * 0.35 - 0.24, 0.65, -0.6, sx * 0.35 + 0.24, 1.1, -0.52, 0); }
      mb.col = METAL; mb.box(-0.15, 0.55, 0.05, 0.15, 1.0, 0.3, 0);
      mb.bar([0, 0.55, 0.95], [0, 1.55, 0.95], 0.05);
      mb.col = HULL; frustum(mb, 0, 0.95, 0.5, 1.55, 0.06, 1.75, 10);
      break;
    }
    case 'rover': {
      // a rover 3 m long (along +z), 2.7 m wide and 2.2 m high at its mast's head: a white body, six wheels 0.52 m
      // across on rockers, a mast at the front with its head, an arm folded in front, and its generator at the back
      for (const sx of [-1, 1]) for (const z of [-1.05, 0, 1.05]) wheelX(mb, sx * 1.15, 0.26, z, 0.26, 0.4, METAL);
      mb.col = METAL; for (const sx of [-1, 1]) { mb.bar([sx * 1.0, 0.75, -1.05], [sx * 1.0, 0.95, 0], 0.08); mb.bar([sx * 1.0, 0.95, 0], [sx * 1.0, 0.75, 1.05], 0.08); }
      mb.col = HULL; mb.box(-0.85, 0.7, -1.05, 0.85, 1.35, 1.0, 0);
      mb.col = METAL; mb.box(-0.9, 1.35, -1.1, 0.9, 1.42, 1.05, 0, 'u');
      mb.bar([0.6, 1.42, 0.85], [0.6, 2.0, 0.85], 0.12);
      mb.col = HULL; mb.box(0.35, 2.0, 0.7, 0.85, 2.2, 1.0, 0);
      mb.col = DARK; mb.box(0.4, 2.05, 1.0, 0.8, 2.15, 1.03, 0, 'u');
      mb.col = METAL; mb.bar([-0.5, 1.0, 1.1], [0.3, 1.0, 1.45], 0.1); mb.bar([0.3, 1.0, 1.45], [0.3, 0.6, 1.45], 0.1);
      mb.col = DARK; mb.bar([0, 1.1, -1.0], [0, 1.35, -1.3], 0.4);
      break;
    }
    case 'rotorcraft': {
      // a lander that flies, 3.85 m square across its rotors and 1.75 m high: a body on two skids, four arms, and on
      // each a pair of rotors, one over the other, of two blades 1.35 m across (the layout of the rotors chosen);
      // its generator at the back
      mb.col = METAL; for (const sx of [-1, 1]) { mb.bar([sx * 0.7, 0.08, -1.1], [sx * 0.7, 0.08, 1.1], 0.08); for (const z of [-0.7, 0.7]) mb.bar([sx * 0.7, 0.08, z], [sx * 0.55, 0.6, z], 0.06); }
      mb.col = HULL; mb.box(-0.6, 0.6, -1.2, 0.6, 1.4, 1.2, 0);
      mb.col = DARK; mb.box(-0.3, 0.9, -1.5, 0.3, 1.25, -1.2, 0);
      mb.col = METAL;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const cx = sx * 1.25, cz = sz * 1.25;
        mb.bar([sx * 0.55, 1.35, sz * 0.9], [cx, 1.5, cz], 0.08);
        cylinder(mb, cx, cz, 0.08, 1.45, 1.75, 6, 't');
        for (const [y, a] of [[1.58, 0.4], [1.72, 1.2]] as const) { mb.col = DARK; mb.bar([cx - 0.675 * Math.cos(a), y, cz - 0.675 * Math.sin(a)], [cx + 0.675 * Math.cos(a), y, cz + 0.675 * Math.sin(a)], 0.05); }
        mb.col = METAL;
      }
      break;
    }
    case 'array': {
      // a panel 4 m wide and 2 m deep, tilted 30° to face +z, its low edge 0.5 m up, on four legs
      const t = 30 * TAU / 360, lo: number = 0.5, hi = lo + 2 * Math.sin(t), zf = Math.cos(t), up: Vec3 = [0, Math.cos(t), Math.sin(t)];
      mb.col = CELLS; quadF(mb, [-2, lo, zf], [2, lo, zf], [2, hi, -zf], [-2, hi, -zf], up);
      mb.col = METAL; quadF(mb, [-2, lo - 0.04, zf], [2, lo - 0.04, zf], [2, hi - 0.04, -zf], [-2, hi - 0.04, -zf], vscale(up, -1));
      for (const x of [-1.6, 1.6]) { mb.bar([x, -SKIRT, zf - 0.1], [x, lo, zf - 0.1], 0.08); mb.bar([x, -SKIRT, -zf + 0.1], [x, hi, -zf + 0.1], 0.08); }
      mb.col = STRAP; for (const x of [-1, 0, 1]) quadF(mb, [x - 0.015, lo + 0.005, zf], [x + 0.015, lo + 0.005, zf], [x + 0.015, hi + 0.005, -zf], [x - 0.015, hi + 0.005, -zf], up);
      break;
    }
    case 'mast': {
      // a lattice mast 12 m high, three legs on a triangle 0.6 m a side, braced every 1.5 m, with a dish and a whip
      // aerial at its top (chosen)
      const leg = (k: number, y: number): Vec3 => [0.35 * Math.sin(k * TAU / 3), y, 0.35 * Math.cos(k * TAU / 3)];
      mb.col = METAL;
      for (let k = 0; k < 3; k++) {
        mb.bar(leg(k, -SKIRT), leg(k, 12), 0.06);
        for (let y = 0; y < 12; y += 1.5) mb.bar(leg(k, y), leg(k + 1, y + 1.5), 0.03);
      }
      mb.box(-0.4, -SKIRT, -0.4, 0.4, 0.1, 0.4, 0, 'u');
      mb.bar([0, 12, 0], [0, 14, 0], 0.03);
      mb.col = HULL; frustum(mb, 0, 0.65, 0.6, 11.2, 0.05, 11.45, 12);
      break;
    }
  }
  return mb.data();
}
