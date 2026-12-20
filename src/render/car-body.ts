// Each car's body, as numbers: nine cars told apart by their shape and not their paint alone (2026-12-15, as the user
// asked). What is seen of a car is all here: its body, its brake lamps, its wheels, what hangs on a rover's wheels, a fan
// car's rotors and the crew of an open rover. car-view.ts puts them together and moves what moves.
//
// Eight of them are closed, round the one cabin (glass.ts: GREENHOUSE), which the cockpit, its glass, the wiper and the
// drops go by: they differ in everything round it, the nose, the tail, the arches, the sills, the roof, the lamps and the
// wheels. The Moon rover has no cabin: it is open, as the Apollo rover was, its crew in suits. Nothing here is read by
// the simulation, whose hull is as it was: a part stands inside it, or is thin. Every measure is chosen, but where a
// line says what it was taken from (docs/notes/cars-and-worlds.md, The cars' look).

import { TAU, lerp, vadd, vcross, vdot, vnorm, vscale, vsub, type Vec3 } from '../sim/util.ts';
import type { SkyPanel, TyreMaterial, Vehicle } from '../sim/vehicle.ts';
import { GREENHOUSE, OPENINGS, OUTER, PANELS, panelAt } from './glass.ts';
import { MeshB, type MeshData } from './mesh.ts';
import { CG, SEAT_X, WHEEL_HUB, quadF, shiftMesh, triF } from './models.ts';
import { L } from './theme.ts';

const UP: Vec3 = [0, 1, 0], DOWN: Vec3 = [0, -1, 0], FR: Vec3 = [0, 0, -1], BK: Vec3 = [0, 0, 1], X: Vec3 = [1, 0, 0];
const BLACK: Vec3 = [0.06, 0.062, 0.066], RUBBER: Vec3 = [0.1, 0.104, 0.11], STEEL: Vec3 = [0.6, 0.61, 0.63], CHROME: Vec3 = [0.8, 0.81, 0.82];
const LAMP: Vec3 = [0.95, 0.93, 0.8], YELLOW: Vec3 = [0.98, 0.84, 0.3], TAIL: Vec3 = [0.5, 0.06, 0.05], AMBER: Vec3 = [0.85, 0.45, 0.1];
const WHITE: Vec3 = [0.93, 0.93, 0.91], CELLS: Vec3 = [0.07, 0.09, 0.17], FOIL: Vec3 = [0.8, 0.62, 0.26], ORANGE: Vec3 = [0.86, 0.36, 0.1];

/** A point of a body's outline from the side: how far back, the height of its top there and half its width. */
type Station = readonly [z: number, y: number, w: number];
/** A brake lamp on the right (the left is its mirror): from x0, y0 to x1, y1, at z. */
type Lamp = readonly [x0: number, y0: number, x1: number, y1: number, z: number];
interface Look {
  paint: Vec3;
  /** The roof's colour, and the bonnet's, where they are not the paint. */
  roof?: Vec3; bonnet?: Vec3;
  /** The outline from the nose back to the screen's foot, and from the hatch's foot back to the tail. */
  nose: readonly Station[]; tail: readonly Station[];
  /** The height of the body's bottom, and of the top of the dirty band along it. */
  sill: number; band: number;
  arch: 'square' | 'round' | 'wide' | 'flush' | 'none';
  lamps: readonly Lamp[];
  /** Half a tyre's width, and the colour of the rim (the texture's own times this). */
  tyre: number; rim: Vec3;
  /** A smooth disc over the rim. */
  covers?: boolean;
  /** Where the exhaust's pipe ends: a car with an engine alone has one. */
  pipe?: Vec3;
  /** Mirrors, and flaps behind the wheels. */
  mirrors?: boolean; flaps?: boolean;
  /** No cabin: buildOpenRover draws it. */
  open?: boolean;
  /** How far back a panel that faces the sky may reach over the roof, where something stands behind it. */
  panelTo?: number;
}

const yC = GREENHOUSE.A[1], zC = GREENHOUSE.A[2], yH = GREENHOUSE.B[1], zH = GREENHOUSE.B[2], HW = 0.79;
const LOOKS: Readonly<Record<string, Look>> = {
  // four-wheel drive: a turbocharged hatch of the kind that rallies are won in, with boxed-out arches, a scoop and a deep bumper
  'rally-car': {
    paint: [0.77, 0.875, 0.32], nose: [[-1.9, 0.7, HW]], tail: [[1.9, 0.86, HW]], sill: 0.3, band: 0.42, arch: 'wide',
    lamps: [[0.36, 0.64, 0.77, 0.84, 1.9]], tyre: 0.1, rim: [1, 1, 1], pipe: [0.45, 0.255, 2.02], mirrors: true, flaps: true,
  },
  // rear-wheel drive: a saloon of the 1970s, upright at both ends, with a black bonnet, four round lamps and bright bumpers
  classic: {
    paint: [0.93, 0.92, 0.88], bonnet: [0.09, 0.09, 0.1], nose: [[-1.95, 0.76, 0.75], [-1.88, 0.79, 0.77], [-1.2, 0.83, HW]], tail: [[1.98, 0.9, 0.77], [2.05, 0.93, 0.75]], sill: 0.32, band: 0.38, arch: 'round',
    lamps: [[0.46, 0.62, 0.73, 0.8, 2.05]], tyre: 0.12, rim: [1, 0.82, 0.42], pipe: [0.45, 0.255, 2.12], mirrors: true, flaps: true,
  },
  // front-wheel drive: a small hatch, short at both ends, with a white roof, plastic round its arches and upright lamps
  front: {
    paint: [0.86, 0.42, 0.2], roof: WHITE, nose: [[-1.7, 0.58, 0.7], [-1.62, 0.7, 0.76], [-1.25, 0.79, HW]], tail: [[1.78, 0.88, 0.77]], sill: 0.28, band: 0.36, arch: 'round',
    lamps: [[0.6, 0.52, 0.76, 0.86, 1.78]], tyre: 0.09, rim: [1, 1, 1], pipe: [0.45, 0.255, 1.88], mirrors: true,
  },
  // electric: a smooth nose with no grille, a strip of light across each end, a dark roof and covered wheels
  electric: {
    paint: [0.3, 0.6, 0.88], roof: [0.08, 0.09, 0.11], nose: [[-1.94, 0.5, 0.6], [-1.84, 0.63, 0.72], [-1.45, 0.74, HW]], tail: [[1.84, 0.93, 0.78], [1.93, 0.84, 0.74]], sill: 0.24, band: 0.36, arch: 'flush',
    lamps: [[0, 0.76, 0.72, 0.81, 1.93]], tyre: 0.1, rim: [1, 1, 1], covers: true,
  },
  // the fan car: a wedge to the ground in front, and behind a slab of a tail, as the Chaparral 2J's, for two fans
  fan: {
    paint: [0.82, 0.16, 0.22], bonnet: WHITE, nose: [[-1.98, 0.34, 0.74], [-1.7, 0.5, 0.78], [-1.2, 0.7, HW]], tail: [[1.74, 0.98, HW], [1.95, 1.0, HW]], sill: 0.26, band: 0.34, arch: 'flush',
    lamps: [[0.08, 0.93, 0.74, 0.98, 1.95]], tyre: 0.11, rim: [0.5, 0.5, 0.55], covers: true,
  },
  // the Moon rover: open, a frame with two seats and a cage, as the Apollo rover and the rovers made for Artemis
  'moon-rover': {
    paint: FOIL, nose: [[-1.9, 0.5, 0.5]], tail: [[1.85, 0.5, 0.5]], sill: 0.4, band: 0.42, arch: 'none', open: true,
    lamps: [[0.3, 0.52, 0.5, 0.6, 1.86]], tyre: 0.12, rim: [1, 1, 1],
  },
  // the Mars rover: a cabin that holds its air, high on a frame, with a camera's mast, radiators and stores on the outside
  'mars-rover': {
    paint: [0.92, 0.92, 0.9], nose: [[-1.4, 0.66, 0.62], [-1.28, 0.8, 0.72]], tail: [[1.76, 0.88, 0.74]], sill: 0.5, band: 0.56, arch: 'none',
    lamps: [[0.62, 0.54, 0.73, 0.72, 1.76]], tyre: 0.125, rim: [1, 0.86, 0.6], panelTo: 0.93,
  },
  // the Titan rover: a closed drop of a body for an air 4.5 times as dense as Earth's, with fairings over its tall wheels
  'titan-rover': {
    paint: [0.6, 0.82, 0.9], nose: [[-2.0, 0.42, 0.34], [-1.88, 0.54, 0.48], [-1.6, 0.67, 0.62], [-1.2, 0.78, 0.73]], tail: [[1.84, 0.84, 0.66], [2.0, 0.7, 0.46]], sill: 0.3, band: 0.4, arch: 'none',
    lamps: [[0, 0.6, 0.42, 0.65, 2.0]], tyre: 0.11, rim: [0.9, 0.95, 1], covers: true,
  },
  // the high-gravity car: low and heavy, with a bar round its nose, a cage outside, wide arches and tyres, and air to its brakes
  'high-g': {
    paint: [0.16, 0.42, 0.3], bonnet: [0.1, 0.13, 0.12], nose: [[-1.88, 0.62, HW], [-1.6, 0.74, HW]], tail: [[1.8, 0.92, HW], [1.92, 0.9, HW]], sill: 0.22, band: 0.4, arch: 'wide',
    lamps: [[0.28, 0.76, 0.74, 0.85, 1.92]], tyre: 0.135, rim: [0.45, 0.45, 0.48], flaps: true,
  },
};
/** How a car looks, by its id (a tuned car keeps its car's): one that is not here looks like the four-wheel-drive car. */
const lookOf = (car: Vehicle): Look => LOOKS[car.id] ?? LOOKS['rally-car']!;
/** Whether the car has no cabin: no glass, no wiper, and its crew seen from outside. */
export const isOpen = (car: Vehicle): boolean => !!lookOf(car).open;
/** Half the width of the car's tyres, m. */
export const tyreHalf = (car: Vehicle): number => lookOf(car).tyre;
/** Where the exhaust's pipe ends, from the ground as the models are: null for a car with no engine. */
export const exhaustOf = (car: Vehicle): Vec3 | null => car.powertrain === 'combustion' ? lookOf(car).pipe ?? LOOKS['rally-car']!.pipe! : null;

// ---- shapes ----

/** A disc of `n` sides in a plane across the car, round `c`, facing `face` along z (−1 forward). */
function disc(mb: MeshB, c: Vec3, r: number, face: number, n = 10): void {
  const p = (k: number): Vec3 => [c[0] + r * Math.cos(k * TAU / n), c[1] + r * Math.sin(k * TAU / n), c[2]];
  for (let k = 0; k < n; k++) triF(mb, c, p(k), p(k + 1), [0, 0, face], [0.5, 0.5], [0, 0], [1, 0]);
}
/** A round lamp: its rim and its glass, `out` before `c`. */
function lamp(mb: MeshB, c: Vec3, r: number, face: number, glass: Vec3, rim: Vec3 = BLACK): void {
  mb.layer = L.WHITE; mb.col = rim; tube(mb, c, r, 0.06, face, 10); disc(mb, [c[0], c[1], c[2] + face * 0.03], r, face); disc(mb, [c[0], c[1], c[2] - face * 0.03], r, -face);
  mb.col = glass; disc(mb, [c[0], c[1], c[2] + face * 0.034], r * 0.82, face);
}
/** A tube along z, `long` in all, round `c`: its outside, and its inside too where `inner`. */
function tube(mb: MeshB, c: Vec3, r: number, long: number, face: number, n: number, inner = false): void {
  const p = (k: number, z: number): Vec3 => [c[0] + r * Math.cos(k * TAU / n), c[1] + r * Math.sin(k * TAU / n), c[2] + z];
  for (let k = 0; k < n; k++) {
    const m = (k + 0.5) * TAU / n, out: Vec3 = [Math.cos(m), Math.sin(m), 0], z0 = -face * long / 2, z1 = face * long / 2;
    quadF(mb, p(k, z0), p(k + 1, z0), p(k + 1, z1), p(k, z1), out);
    if (inner) quadF(mb, p(k, z0), p(k + 1, z0), p(k + 1, z1), p(k, z1), vscale(out, -1));
  }
}
/** Half the width, and the height of the top, of a body at z along its outline. */
function outline(stations: readonly Station[], z: number): { y: number; w: number } {
  let i = 0;
  while (i + 2 < stations.length && stations[i + 1]![0] < z) i++;
  const a = stations[i]!, b = stations[i + 1]!, t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  return { y: lerp(a[1], b[1], t), w: lerp(a[2], b[2], t) };
}

// ---- the body ----

export function buildCarBody(car: Vehicle): MeshData {
  const mb = new MeshB(6144), look = lookOf(car);
  if (look.open) buildOpenRover(mb, car);
  else buildClosed(mb, car, look);
  return shiftMesh(mb, 0, -CG, 0).data();                                                              // the wiper moves: buildWiper
}

function buildClosed(mb: MeshB, car: Vehicle, look: Look): void {
  const C = look.paint, { A, D, E, B } = GREENHOUSE, { sill: yB, band: yM } = look;
  const paint = (c: Vec3 = C, k = 1): void => { mb.layer = L.PAINT; mb.col = [c[0] * k, c[1] * k, c[2] * k]; };
  const flat = (c: Vec3): void => { mb.layer = L.WHITE; mb.col = c; };
  const both = (f: () => void): void => { for (const m of [false, true]) { mb.mirror = m; f(); } mb.mirror = false; };
  const mud: Vec3 = [C[0] * 0.5 + 0.1, C[1] * 0.48 + 0.1, C[2] * 0.5 + 0.08], mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
  // the outline from nose to tail; at the cabin the body is as wide as its foot needs
  const cowl: Station = [zC, yC, HW], foot: Station = [zH, yH, HW], all = [...look.nose, cowl, foot, ...look.tail];
  const front = all[0]!, back = all[all.length - 1]!, zN = front[0], zT = back[0];
  // a pane of glass set into a painted quad p00, p10, p11, p01 (s runs p00 -> p10, t runs p00 -> p01), OUTER out of
  // the cabin's shell, seen from outside: the cabin has its own (buildGlass)
  const pane = (p: readonly Vec3[], o: { readonly s: readonly number[]; readonly t: readonly number[] }, dir: Vec3): void => {
    const n = vnorm(vcross(vsub(p[1]!, p[0]!), vsub(p[3]!, p[0]!))), off = vscale(vdot(n, dir) < 0 ? vscale(n, -1) : n, OUTER);
    const P = (s: number, t: number): Vec3 => vadd(panelAt(p, s, t), off), [s0, s1] = o.s as [number, number], [t0, t1] = o.t as [number, number];
    mb.layer = L.GLASS; mb.col = [1, 1, 1]; quadF(mb, P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1), dir, 0, 1, 1, 0);
  };
  both(() => {
    // the sides, station by station, with a dirty band along the sill
    for (let i = 0; i + 1 < all.length; i++) {
      const [z0, y0, w0] = all[i]!, [z1, y1, w1] = all[i + 1]!, u = (z1 - z0) / 1.2, out: Vec3 = [z1 - z0, 0, w0 - w1];
      paint(); quadF(mb, [w0, yM, z0], [w1, yM, z1], [w1, y1, z1], [w0, y0, z0], out, 0, 0, u, 0.4);
      paint(mud); quadF(mb, [w0, yB, z0], [w1, yB, z1], [w1, yM, z1], [w0, yM, z0], out, 0, 0, u, 0.2);
    }
    // the shoulder: from the top of the side in to the foot of the greenhouse, which stands 4 cm inside it (without it
    // the ground showed through the car along its waist: the user's picture of 2026-12-11)
    paint(); quadF(mb, A, [HW, yC, zC], [HW, yH, zH], B, UP, 0, 0, 2, 0.1);
    // greenhouse side and its two windows
    paint(C, 0.97); quadF(mb, B, A, D, E, X, 0, 0, 2, 0.5);
    pane(PANELS.side, OPENINGS.front, X); pane(PANELS.side, OPENINGS.rear, X);
    for (const zw of [-car.a, car.b]) arch(mb, look, car, zw, outline(all, zw).w, paint, flat);
    if (look.mirrors) { flat(RUBBER); mb.box(HW - 0.02, 0.87, -0.74, HW + 0.13, 0.96, -0.66, 0, 'l'); }
  });
  // what faces up, from nose to tail but for the cabin, and the floor under it all
  for (let i = 0; i + 1 < all.length; i++) {
    const [z0, y0, w0] = all[i]!, [z1, y1, w1] = all[i + 1]!;
    if (all[i] !== cowl) { paint(i < look.nose.length ? look.bonnet ?? C : C); quadF(mb, [-w1, y1, z1], [w1, y1, z1], [w0, y0, z0], [-w0, y0, z0], [0, 1, (y0 - y1) / (z1 - z0)], 0, 0, 1, (z1 - z0) / 1.1); }
    flat(BLACK); quadF(mb, [-w0, yB, z0], [w0, yB, z0], [w1, yB, z1], [-w1, yB, z1], DOWN);
  }
  paint(look.roof ?? C); quadF(mb, mx(E), E, D, mx(D), UP, 0, 0, 1, 1);                                   // roof
  paint(look.roof ?? C, 0.98);
  quadF(mb, A, mx(A), mx(D), D, [0, 0.5, -1], 0, 0, 1, 1);                                              // windscreen frame
  pane(PANELS.screen, OPENINGS.screen, [0, 0.5, -1]);
  paint(C, 0.98); quadF(mb, mx(B), B, E, mx(E), [0, 0.5, 1], 0, 0, 1, 1);                               // hatch
  pane(PANELS.hatch, OPENINGS.hatch, [0, 0.5, 1]);
  // the nose and the tail, painted: each car's own parts are laid on them
  paint();
  quadF(mb, [front[2], yB, zN], [-front[2], yB, zN], [-front[2], front[1], zN], [front[2], front[1], zN], FR, 0, 0, 1, 0.3);
  quadF(mb, [-back[2], yB, zT], [back[2], yB, zT], [back[2], back[1], zT], [-back[2], back[1], zT], BK, 0, 0, 1, 0.4);
  for (const [x0, y0, x1, y1, z] of look.lamps) for (const s of [-1, 1]) {
    flat(TAIL); quadF(mb, [s * x0, y0, z + 0.004], [s * x1, y0, z + 0.004], [s * x1, y1, z + 0.004], [s * x0, y1, z + 0.004], BK);
  }
  const pipe = exhaustOf(car);
  if (pipe) { flat([0.3, 0.3, 0.31]); mb.box(pipe[0] - 0.05, pipe[1] - 0.035, zT - 0.05, pipe[0] + 0.05, pipe[1] + 0.035, pipe[2], 0); }
  (DRESS[car.id] ?? DRESS['rally-car']!)({ mb, paint, flat, both, zN, zT, C });
  kit(mb, car, all, zN, zT, paint, flat);
  // over the roof, between its front and back edges (D, E), clear of what stands behind it
  const p = skyPanelOn(car);
  if (p) skyPanel(mb, p, PANEL_Y, Math.min((D[2] + E[2]) / 2, (look.panelTo ?? Infinity) - p.length / 2), E[1], flat);
}

/** How high the panel that faces the sky stands over a closed car's roof, m: clear of what is on the roofs. */
export const PANEL_Y = 1.45;
/** The car's panel that faces the sky (vehicle.ts: SkyPanel), if it has one. */
const skyPanelOn = (car: Vehicle): SkyPanel | undefined => car.powertrain === 'electric' ? car.skyPanel : undefined;
/** Its tiles: silver behind glass, as an optical solar reflector's (they give back the sky), in cells of about 20 cm. */
const MIRROR: Vec3 = [0.8, 0.83, 0.86], FRAME: Vec3 = [0.2, 0.21, 0.22];
/** A panel that faces the sky, `p.width` by `p.length`, its face `y` up and its middle `z` back: tiles in a frame, on
 *  four posts down to `foot`. */
function skyPanel(mb: MeshB, p: SkyPanel, y: number, z: number, foot: number, flat: (c: Vec3) => void): void {
  const w = p.width / 2, l = p.length / 2, nx = Math.max(2, Math.round(p.width / 0.2)), nz = Math.max(2, Math.round(p.length / 0.2)), gap = 0.008;
  flat(STEEL);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.bar([sx * (w - 0.1), foot, z + sz * (l - 0.12)], [sx * (w - 0.1), y - 0.03, z + sz * (l - 0.12)], 0.03);
  flat(FRAME); mb.box(-w, y - 0.035, z - l, w, y, z + l, 0);
  flat(MIRROR);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x0 = -w + (2 * w * i) / nx + gap, x1 = -w + (2 * w * (i + 1)) / nx - gap, z0 = z - l + (2 * l * k) / nz + gap, z1 = z - l + (2 * l * (k + 1)) / nz - gap;
    quadF(mb, [x0, y + 0.002, z1], [x1, y + 0.002, z1], [x1, y + 0.002, z0], [x0, y + 0.002, z0], UP);
  }
}

/** The opening for a wheel at zw in a side that is `w` out, and what stands round it. */
function arch(mb: MeshB, look: Look, car: Vehicle, zw: number, w: number, paint: (c?: Vec3, k?: number) => void, flat: (c: Vec3) => void): void {
  const bottom = Math.max(0.2, look.sill - 0.08);
  if (look.arch === 'wide' || look.arch === 'square') {
    // a dark opening under a box that stands out over the tyre
    const out = look.arch === 'wide' ? Math.max(0.075, car.track + look.tyre + 0.015 - w) : 0.065, top = 0.68;
    flat(BLACK); quadF(mb, [w + 0.004, bottom, zw + 0.4], [w + 0.004, bottom, zw - 0.4], [w + 0.004, top, zw - 0.4], [w + 0.004, top, zw + 0.4], X);
    paint(undefined, 0.94);
    mb.box(w, top, zw - 0.43, w + out, top + 0.06, zw + 0.43, 0, 'l');
    for (const s of [-1, 1]) {
      // each end falls away from the box to the side
      const z0 = zw + s * 0.39, z1 = zw + s * 0.43, z2 = zw + s * 0.62;
      quadF(mb, [w + out, 0.34, z0], [w + out, 0.34, z1], [w + out, top, z1], [w + out, top, z0], X);
      quadF(mb, [w, 0.34, z0], [w + out, 0.34, z0], [w + out, top, z0], [w, top, z0], [0, 0, -s]);
      quadF(mb, [w + out, 0.34, z1], [w, 0.34, z2], [w, top - 0.04, z2], [w + out, top + 0.06, z1], [1, 0, s * 0.3]);
      triF(mb, [w + out, top + 0.06, z1], [w, top + 0.06, z1], [w, top - 0.04, z2], UP, [0, 0], [1, 0], [1, 1]);
    }
  } else if (look.arch === 'round' || look.arch === 'flush') {
    // a dark half circle, and round it a lip: plastic on the round ones, the body's own edge on the flush ones
    const r = car.R + 0.085, n = 8, cy = car.R + 0.02, lip = look.arch === 'round' ? 0.06 : 0.02, out = look.arch === 'round' ? Math.max(0.03, car.track + look.tyre + 0.025 - w) : 0.012;
    const at = (k: number, q: number, x: number): Vec3 => [x, cy + q * Math.sin(k * Math.PI / n), zw - q * Math.cos(k * Math.PI / n)];
    flat(BLACK);
    quadF(mb, [w + 0.004, bottom, zw + r], [w + 0.004, bottom, zw - r], [w + 0.004, cy, zw - r], [w + 0.004, cy, zw + r], X);
    for (let k = 0; k < n; k++) triF(mb, [w + 0.004, cy, zw], at(k, r, w + 0.004), at(k + 1, r, w + 0.004), X, [0.5, 0], [0, 0], [1, 0]);
    if (look.arch === 'round' && look.roof) flat(RUBBER); else paint(undefined, 0.92);
    for (let k = 0; k < n; k++) {
      const m = (k + 0.5) * Math.PI / n, away: Vec3 = [0, Math.sin(m), -Math.cos(m)];
      quadF(mb, at(k, r, w + out), at(k + 1, r, w + out), at(k + 1, r + lip, w + out), at(k, r + lip, w + out), X);
      quadF(mb, at(k, r + lip, w), at(k + 1, r + lip, w), at(k + 1, r + lip, w + out), at(k, r + lip, w + out), away);
      quadF(mb, at(k, r, w), at(k + 1, r, w), at(k + 1, r, w + out), at(k, r, w + out), vscale(away, -1));
    }
  }
  if (look.flaps) { flat(RUBBER); mb.box(0.63, 0.12, zw + 0.36, 0.86, 0.34, zw + 0.38, 0); }
}

// ---- what each closed car has on it ----

interface Dress { mb: MeshB; paint: (c?: Vec3, k?: number) => void; flat: (c: Vec3) => void; both: (f: () => void) => void; zN: number; zT: number; C: Vec3 }
/** A stripe along the right side, at the foot of the windows; `both` lays the left's. */
const stripe = (d: Dress, c: Vec3, y0: number, y1: number, z0: number, z1: number, x = HW + 0.003): void => { d.paint(c); quadF(d.mb, [x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], X, 0, 0, 2, 0.1); };
/** The spoiler at the roof's rear edge, `deep` from front to back. */
function roofSpoiler(d: Dress, c: Vec3, deep: number): void {
  d.flat(BLACK); for (const x of [-0.45, 0.45]) d.mb.box(x - 0.025, 1.34, 1.0, x + 0.025, 1.395, 1.1, 0, 'u');
  d.paint(c); d.mb.box(-0.66, 1.39, 0.94, 0.66, 1.415, 0.94 + deep, 0);
}
const DRESS: Readonly<Record<string, (d: Dress) => void>> = {
  'rally-car': d => {
    const { mb, flat, both, zN, zT } = d;
    mb.layer = L.GRILLE; mb.col = [1, 1, 1];
    quadF(mb, [HW, 0.45, zN - 0.004], [-HW, 0.45, zN - 0.004], [-HW, 0.7, zN - 0.004], [HW, 0.7, zN - 0.004], FR, 0, 0.47, 1, 0.03);
    flat(RUBBER); mb.box(-0.84, 0.25, -1.99, 0.84, 0.44, -1.82, 0); mb.box(-0.84, 0.27, 1.82, 0.84, 0.48, 1.97, 0);
    flat(STEEL); quadF(mb, [0.42, 0.29, -1.994], [-0.42, 0.29, -1.994], [-0.42, 0.41, -1.994], [0.42, 0.41, -1.994], FR);      // the charge air's cooler
    for (const x of [-0.42, -0.14, 0.14, 0.42]) lamp(mb, [x, 0.56, -2.0], 0.1, -1, YELLOW);
    flat(BLACK); mb.box(-0.17, 1.33, -0.14, 0.17, 1.43, 0.2, 0, 'u');                                    // roof scoop
    flat(BLACK); for (const x of [-0.36, 0.36]) quadF(mb, [x - 0.15, 0.803, -1.1], [x + 0.15, 0.803, -1.1], [x + 0.15, 0.763, -1.42], [x - 0.15, 0.763, -1.42], UP);      // vents in the bonnet
    roofSpoiler(d, [0.12, 0.12, 0.13], 0.3);
    both(() => { stripe(d, [0.12, 0.13, 0.14], 0.56, 0.7, -0.68, 0.9); });
    flat(BLACK); quadF(mb, [-0.34, 0.5, zT + 0.004], [0.34, 0.5, zT + 0.004], [0.34, 0.8, zT + 0.004], [-0.34, 0.8, zT + 0.004], BK);
  },
  classic: d => {
    const { mb, flat, both, zN, zT } = d, RED: Vec3 = [0.72, 0.12, 0.1], BLUE: Vec3 = [0.12, 0.2, 0.46];
    flat(BLACK); quadF(mb, [0.71, 0.5, zN - 0.004], [-0.71, 0.5, zN - 0.004], [-0.71, 0.74, zN - 0.004], [0.71, 0.74, zN - 0.004], FR);
    flat(CHROME); for (const y of [0.49, 0.745]) mb.box(-0.72, y - 0.008, zN - 0.02, 0.72, y + 0.008, zN, 0, 'b');
    for (const s of [-1, 1]) { lamp(mb, [s * 0.58, 0.62, zN - 0.03], 0.105, -1, LAMP, CHROME); lamp(mb, [s * 0.33, 0.62, zN - 0.03], 0.085, -1, LAMP, CHROME); }
    flat(CHROME);      // bumpers: a thin blade at each end, turned round the corners
    for (const [z0, z1] of [[zN - 0.1, zN - 0.05], [zT + 0.03, zT + 0.08]] as const) mb.box(-0.8, 0.37, z0, 0.8, 0.46, z1, 0);
    for (const s of [-1, 1]) { mb.box(s * 0.8 - 0.015, 0.37, zN - 0.1, s * 0.8 + 0.015, 0.46, zN + 0.22, 0); mb.box(s * 0.8 - 0.015, 0.37, zT - 0.22, s * 0.8 + 0.015, 0.46, zT + 0.08, 0); }
    for (const s of [-1, 1]) { flat(AMBER); quadF(mb, [s * 0.34, 0.62, zT + 0.005], [s * 0.45, 0.62, zT + 0.005], [s * 0.45, 0.8, zT + 0.005], [s * 0.34, 0.8, zT + 0.005], BK); }
    d.paint([0.09, 0.09, 0.1]); quadF(mb, [-0.73, 0.944, zT + 0.02], [0.73, 0.944, zT + 0.02], [0.75, 0.905, 1.85], [-0.75, 0.905, 1.85], UP); mb.box(-0.73, 0.9, zT - 0.02, 0.73, 0.944, zT + 0.02, 0);      // the lip on the boot
    both(() => { stripe(d, RED, 0.62, 0.68, -0.7, 0.82); stripe(d, BLUE, 0.54, 0.6, -0.7, 0.82); });
    d.paint(RED); quadF(mb, [-0.22, 1.349, 1.0], [-0.08, 1.349, 1.0], [-0.08, 1.336, -0.27], [-0.22, 1.336, -0.27], UP); d.paint(BLUE); quadF(mb, [0.08, 1.349, 1.0], [0.22, 1.349, 1.0], [0.22, 1.336, -0.27], [0.08, 1.336, -0.27], UP);
  },
  front: d => {
    const { mb, flat, both, zN, zT } = d;
    flat(RUBBER); mb.box(-0.76, 0.24, zN - 0.08, 0.76, 0.42, zN + 0.12, 0); mb.box(-0.79, 0.26, zT - 0.1, 0.79, 0.46, zT + 0.08, 0);
    flat(BLACK); quadF(mb, [0.4, 0.43, zN - 0.004], [-0.4, 0.43, zN - 0.004], [-0.4, 0.56, zN - 0.004], [0.4, 0.56, zN - 0.004], FR);
    for (const s of [-1, 1]) { lamp(mb, [s * 0.54, 0.54, zN - 0.04], 0.125, -1, LAMP, CHROME); lamp(mb, [s * 0.2, 0.52, zN - 0.07], 0.095, -1, YELLOW); }
    roofSpoiler(d, WHITE, 0.4);
    d.paint(WHITE); quadF(mb, [0.22, 0.845, -0.86], [0.42, 0.845, -0.86], [0.42, 0.794, -1.25], [0.22, 0.794, -1.25], [0, 1, -0.1]);      // a stripe on the bonnet, over the driver's other side
    both(() => { flat(RUBBER); mb.box(HW, 0.24, -0.5, HW + 0.05, 0.34, 0.98, 0, 'l'); stripe(d, WHITE, 0.46, 0.6, -0.4, 0.94); });
  },
  electric: d => {
    const { mb, flat, both, zN, zT } = d;
    flat(WHITE); mb.box(-0.6, 0.455, zN - 0.012, 0.6, 0.485, zN, 0, 'b');                                 // a strip of light, and the lamps at its ends
    flat(LAMP); for (const s of [-1, 1]) mb.box(s * 0.5 - 0.1, 0.39, zN - 0.02, s * 0.5 + 0.1, 0.445, zN, 0, 'b');
    flat(BLACK); mb.box(-0.5, 0.24, zN - 0.03, 0.5, 0.31, zN + 0.05, 0);
    mb.box(-0.72, 0.24, zT - 0.05, 0.72, 0.42, zT + 0.04, 0); for (const x of [-0.45, -0.15, 0.15, 0.45]) mb.box(x - 0.012, 0.2, zT - 0.2, x + 0.012, 0.36, zT + 0.07, 0);      // the diffuser
    both(() => { flat(BLACK); mb.box(HW, 0.235, -0.78, HW + 0.045, 0.3, 0.82, 0, 'l'); stripe(d, [0.75, 0.95, 0.3], 0.31, 0.335, -0.78, 0.82); flat(BLACK); mb.box(HW - 0.02, 0.89, -0.72, HW + 0.12, 0.92, -0.69, 0, 'l'); });
    d.paint([0.08, 0.09, 0.11]); quadF(mb, [-0.5, 0.845, -0.83], [0.5, 0.845, -0.83], [0.34, 0.75, -1.44], [-0.34, 0.75, -1.44], [0, 1, -0.16]);      // a dark panel in the bonnet
  },
  fan: d => {
    const { mb, flat, both, zN, zT } = d;
    flat(BLACK); mb.box(-0.8, 0.2, zN - 0.03, 0.8, 0.26, zN + 0.2, 0);
    for (const s of [-1, 1]) { flat(LAMP); quadF(mb, [s * 0.46, 0.418, -1.86], [s * 0.7, 0.418, -1.86], [s * 0.7, 0.462, -1.78], [s * 0.46, 0.462, -1.78], [0, 1, -0.5]); }
    // the ducts of the two fans, each a ring with a dark well; the rotors turn in them (buildFan)
    for (const at of FANS) {
      flat(BLACK); disc(mb, [at[0], at[1], zT + 0.006], FAN_R + 0.02, 1, 18);
      flat(STEEL); tube(mb, [at[0], at[1], zT + 0.06], FAN_R + 0.045, 0.12, 1, 18); flat([0.2, 0.2, 0.21]); tube(mb, [at[0], at[1], zT + 0.06], FAN_R + 0.02, 0.12, 1, 18, true);
      flat(STEEL); ring(mb, [at[0], at[1], zT + 0.12], FAN_R + 0.02, FAN_R + 0.045, 18);
    }
    both(() => {
      // skirts down to the ground along the sills, a louvred slab over the rear wheel, the engine room's side
      flat([0.16, 0.16, 0.17]); mb.box(HW - 0.02, 0.05, -1.62, HW + 0.02, 0.27, 1.62, 0, 'l');
      flat([0.95, 0.75, 0.1]); mb.box(HW + 0.02, 0.24, -0.78, HW + 0.026, 0.27, 0.8, 0, 'l');
      stripe(d, WHITE, 0.5, 0.74, -0.7, 0.74);
    });
    flat([0.16, 0.16, 0.17]); mb.box(-HW, 0.05, 1.58, HW, 0.27, 1.62, 0, 'u');                            // the skirt behind
    flat(BLACK); for (const x of [-0.55, 0, 0.55]) mb.box(x - 0.2, 0.985, 1.76, x + 0.2, 1.012, 1.9, 0, 'u');      // louvres on the tail
  },
  'mars-rover': d => {
    const { mb, flat, both, zN, zT } = d;
    // the frame: two rails under the cabin from bar to bar, and what stands on its ends
    flat(STEEL);
    for (const s of [-1, 1]) { mb.bar([s * 0.46, 0.42, -1.92], [s * 0.46, 0.42, 1.92], 0.09); mb.bar([s * 0.46, 0.42, -1.9], [s * 0.4, 0.74, zN + 0.06], 0.045); }
    for (const z of [-1.92, -1.15, 0, 1.15, 1.92]) mb.bar([-0.62, 0.42, z], [0.62, 0.42, z], 0.07);
    mb.bar([-0.62, 0.62, -1.92], [0.62, 0.62, -1.92], 0.05); for (const s of [-1, 1]) mb.bar([s * 0.6, 0.42, -1.92], [s * 0.6, 0.62, -1.92], 0.05);
    for (const x of [-0.45, -0.15, 0.15, 0.45]) lamp(mb, [x, 0.62, -1.96], 0.085, -1, LAMP);
    // the nose's end: a hatch, and an orange band round it
    flat([0.7, 0.7, 0.68]); mb.box(-0.3, 0.53, zN - 0.02, 0.3, 0.64, zN, 0, 'b');
    both(() => {
      stripe(d, ORANGE, 0.72, 0.79, -0.78, 1.66);
      flat(WHITE); mb.box(HW, 0.5, -0.46, HW + 0.05, 0.7, 0.52, 0, 'l');                                  // a radiator: a white plate, ribbed
      flat([0.62, 0.62, 0.6]); for (let k = 0; k < 6; k++) mb.box(HW + 0.05, 0.52, -0.4 + k * 0.16, HW + 0.056, 0.68, -0.36 + k * 0.16, 0, 'l');
    });
    // on the roof: lamps in front, a deck of solar cells, and the camera's head on its mast, as Perseverance carries one
    flat(BLACK); mb.box(-0.5, 1.345, -0.26, 0.5, 1.41, -0.2, 0, 'u'); flat(LAMP); for (const x of [-0.36, -0.12, 0.12, 0.36]) quadF(mb, [x + 0.08, 1.355, -0.264], [x - 0.08, 1.355, -0.264], [x - 0.08, 1.4, -0.264], [x + 0.08, 1.4, -0.264], FR);
    flat(STEEL); mb.box(-0.56, 1.35, 0.06, 0.56, 1.385, 0.92, 0, 'u'); flat(CELLS); for (const x of [-0.28, 0.28]) for (const z of [0.28, 0.71]) mb.box(x - 0.26, 1.385, z - 0.2, x + 0.26, 1.39, z + 0.2, 0, 'u');
    flat(STEEL); mb.bar([0.48, 1.34, 0.98], [0.48, 1.62, 0.98], 0.05); flat(WHITE); mb.box(0.35, 1.62, 0.9, 0.61, 1.74, 1.06, 0); flat(BLACK); for (const x of [0.42, 0.54]) disc(mb, [x, 1.68, 0.896], 0.04, -1, 8);
    flat(STEEL); mb.bar([-0.52, 1.34, 0.98], [-0.52, 1.8, 1.02], 0.018);                                  // a whip aerial
    // behind: stores strapped to the frame, and a spare wheel between them
    flat(FOIL); mb.box(-0.6, 0.47, zT + 0.01, -0.28, 0.78, 1.98, 0); flat([0.75, 0.75, 0.72]); mb.box(0.28, 0.47, zT + 0.01, 0.6, 0.54, 1.98, 0);
    flat(ORANGE); mb.box(-0.5, 0.465, zT, -0.46, 0.785, 1.985, 0); mb.box(-0.42, 0.465, zT, -0.38, 0.785, 1.985, 0);
    flat(RUBBER); tube(mb, [0.02, 0.72, 1.86], 0.27, 0.16, 1, 12); disc(mb, [0.02, 0.72, 1.94], 0.27, 1, 12); flat(STEEL); disc(mb, [0.02, 0.72, 1.944], 0.16, 1, 10);
  },
  'titan-rover': d => {
    const { mb, flat, both, zN, zT } = d;
    flat(LAMP); mb.box(-0.3, 0.36, zN - 0.012, 0.3, 0.395, zN, 0, 'b');
    both(() => {
      // a quilt of insulation along the body's foot, and a dark line that carries the cabin's windows to the tail
      flat([0.2, 0.22, 0.25]); mb.box(HW, 0.31, -0.5, HW + 0.02, 0.5, 0.6, 0, 'l');
      flat([0.32, 0.35, 0.39]); for (let k = 0; k < 5; k++) mb.box(HW + 0.02, 0.325, -0.48 + k * 0.215, HW + 0.028, 0.485, -0.29 + k * 0.215, 0, 'l');
      stripe(d, [0.1, 0.2, 0.34], 0.7, 0.76, -0.7, 1.6);
    });
    // two fins on the tail, which keep it straight in a thick air, clear of the look through the hatch
    d.paint([0.1, 0.2, 0.34]);
    for (const s of [-1, 1]) {
      const x = s * 0.56, p = [[x, 0.84, 1.3], [x * 0.86, 0.7, 1.98], [x * 1.04, 1.12, 1.98], [x * 1.04, 1.12, 1.72]] as const satisfies readonly Vec3[];
      for (const side of [-1, 1]) quadF(mb, p[0], p[1], p[2], p[3], [side, 0, 0]);
    }
    flat(BLACK); mb.box(-0.2, 0.36, zT, 0.2, 0.5, zT + 0.01, 0, 'f');
  },
  'high-g': d => {
    const { mb, flat, both, zN, zT } = d, { A, D, E, B } = GREENHOUSE;
    // the nose: nearly all of it open, for the brakes and the battery, behind a bar
    flat(BLACK); quadF(mb, [0.76, 0.24, zN - 0.004], [-0.76, 0.24, zN - 0.004], [-0.76, 0.5, zN - 0.004], [0.76, 0.5, zN - 0.004], FR);
    flat(STEEL); for (const y of [0.3, 0.37, 0.44]) mb.box(-0.74, y - 0.008, zN - 0.02, 0.74, y + 0.008, zN, 0, 'b');
    flat(LAMP); for (const s of [-1, 1]) mb.box(s * 0.58 - 0.16, 0.53, zN - 0.015, s * 0.58 + 0.16, 0.59, zN, 0, 'b');
    flat([0.22, 0.23, 0.24]);
    mb.bar([-0.6, 0.3, -2.0], [0.6, 0.3, -2.0], 0.06); mb.bar([-0.5, 0.64, -1.98], [0.5, 0.64, -1.98], 0.06);
    for (const s of [-1, 1]) { mb.bar([s * 0.6, 0.3, -2.0], [s * 0.5, 0.64, -1.98], 0.06); mb.bar([s * 0.5, 0.64, -1.98], [s * 0.5, 0.64, -1.78], 0.05); mb.bar([s * 0.6, 0.3, -2.0], [s * 0.6, 0.3, -1.85], 0.05); }
    both(() => {
      // the cage outside the cabin, from the bonnet over the roof's edge to the tail, and a hoop behind the doors
      const out = (p: Vec3, up = 0.035): Vec3 => [p[0] + 0.035, p[1] + up, p[2]];
      flat([0.22, 0.23, 0.24]);
      mb.bar(out(A), out(D), 0.05); mb.bar(out(D), out(E), 0.05); mb.bar(out(E), out(B), 0.05); mb.bar([HW + 0.02, 0.3, 0.42], [0.665, 1.37, 0.42], 0.05);
      mb.box(HW, 0.22, -0.7, HW + 0.09, 0.34, 0.82, 0, 'l');                                              // a step along the sill, over the battery
      flat(BLACK); for (let k = 0; k < 3; k++) mb.box(HW, 0.5 + k * 0.07, 0.5, HW + 0.012, 0.54 + k * 0.07, 0.76, 0, 'l');      // louvres before the rear wheel
    });
    flat([0.22, 0.23, 0.24]); for (const p of [D, E]) mb.bar([-p[0] - 0.035, p[1] + 0.035, p[2]], [p[0] + 0.035, p[1] + 0.035, p[2]], 0.05);
    flat(BLACK); for (const x of [-0.3, 0.3]) mb.box(x - 0.2, 0.845, -1.1, x + 0.2, 0.87, -0.92, 0, 'u');
    flat(RUBBER); mb.box(-0.84, 0.24, zT - 0.08, 0.84, 0.5, zT + 0.06, 0); flat(STEEL); for (const y of [0.56, 0.62, 0.68]) mb.box(-0.5, y, zT, 0.5, y + 0.025, zT + 0.012, 0, 'f');
    d.paint([0.85, 0.7, 0.15]); for (const s of [-1, 1]) quadF(mb, [s * 0.1 + 0.05, 0.79, -1.2], [s * 0.1 - 0.05, 0.79, -1.2], [s * 0.1 - 0.05, 0.744, -1.6], [s * 0.1 + 0.05, 0.744, -1.6], UP);
  },
};
/** A flat ring from r0 to r1 round `c`, facing back. */
function ring(mb: MeshB, c: Vec3, r0: number, r1: number, n: number): void {
  const p = (k: number, r: number): Vec3 => [c[0] + r * Math.cos(k * TAU / n), c[1] + r * Math.sin(k * TAU / n), c[2]];
  for (let k = 0; k < n; k++) quadF(mb, p(k, r0), p(k, r1), p(k + 1, r1), p(k + 1, r0), BK);
}

/** The aero kit, on any body: the wing, the splitter, the dive planes and the strakes (vehicle.ts: Wing, Floor). */
function kit(mb: MeshB, car: Vehicle, all: readonly Station[], zN: number, zT: number, paint: (c?: Vec3, k?: number) => void, flat: (c: Vec3) => void): void {
  const wing = car.wing;
  if (wing) {
    // the rear wing: its chord tilted by its setting, nose down, on two stays from the tail deck, with end plates
    const span = Math.sqrt(wing.area * wing.aspect), chord = wing.area / span, y = CG + wing.y, z = wing.z, tilt = 0.05 + 0.35 * wing.cl / wing.clMax;
    const c = Math.cos(tilt) * chord / 2, s = Math.sin(tilt) * chord / 2, foot = zT - 0.12;
    flat(RUBBER);
    for (const side of [-1, 1]) {
      mb.bar([side * span * 0.3, outline(all, foot).y + 0.01, foot], [side * span * 0.3, y - s, z + 0.05], 0.025);      // stay
      mb.box(side * span / 2 - 0.012, y - 0.12, z - c - 0.03, side * span / 2 + 0.012, y + 0.1, z + c + 0.03, 0);     // end plate
    }
    paint(undefined, 0.9);
    const lead = (x: number): Vec3 => [x, y + s, z - c], trail = (x: number): Vec3 => [x, y - s, z + c], th: Vec3 = [0, 0.018, 0];
    quadF(mb, vadd(lead(-span / 2), th), vadd(lead(span / 2), th), vadd(trail(span / 2), th), vadd(trail(-span / 2), th), UP, 0, 0, 1, 1);
    quadF(mb, lead(span / 2), lead(-span / 2), trail(-span / 2), trail(span / 2), DOWN, 0, 0, 1, 1);
    quadF(mb, lead(-span / 2), lead(span / 2), vadd(lead(span / 2), th), vadd(lead(-span / 2), th), FR, 0, 0, 1, 1);
    quadF(mb, trail(span / 2), trail(-span / 2), vadd(trail(-span / 2), th), vadd(trail(span / 2), th), BK, 0, 0, 1, 1);
  }
  if (car.floor) {
    // the aero kit's floor (vehicle.ts: Floor): a splitter that stands out under the front bumper, a dive plane at each
    // of its corners, and the diffuser's strakes under the rear bumper; in carbon
    const w = Math.min(0.86, outline(all, zN + 0.15).w + 0.07);
    flat(BLACK);
    mb.box(-w, 0.205, zN - 0.16, w, 0.225, zN + 0.12, 0);                                              // splitter
    if (w > 0.8) for (const side of [-1, 1]) mb.box(side > 0 ? w - 0.16 : -w, 0.34, zN - 0.1, side > 0 ? w : 0.16 - w, 0.352, zN, 0);      // dive planes
    for (const x of [-0.5, -0.17, 0.17, 0.5]) if (Math.abs(x) < all[all.length - 1]![2]) mb.box(x - 0.012, 0.2, zT - 0.2, x + 0.012, 0.3, zT + 0.09, 0);      // strakes
  }
}

// ---- the open rover ----

/** The Moon rover: a frame with its battery and its electronics under foil, two seats, a panel and a cage round them,
 *  stores behind and a dish over them. The Apollo rover had the two seats side by side, woven wheels under fenders and
 *  a dish on a mast in front; here the dish is behind, clear of the driver's look. The cage is a rally car's. The same
 *  mesh is seen from the seat, so its parts are closed on every side. */
function buildOpenRover(mb: MeshB, car: Vehicle): void {
  const flat = (c: Vec3): void => { mb.layer = L.WHITE; mb.col = c; }, TUBE: Vec3 = [0.72, 0.73, 0.75];
  const y = 0.4;
  flat(STEEL);
  for (const s of [-1, 1]) mb.bar([s * 0.5, y, -1.88], [s * 0.5, y, 1.84], 0.08);
  for (const z of [-1.88, -car.a, -0.62, 0.6, car.b, 1.84]) mb.bar([-0.54, y, z], [0.54, y, z], 0.07);
  flat([0.3, 0.31, 0.33]); mb.box(-0.7, y + 0.03, -0.8, 0.7, y + 0.06, 0.62, 0);                          // the floor
  // the nose: the battery in foil behind a bar, with the lamps on it
  flat(FOIL); mb.box(-0.46, y + 0.04, -1.78, 0.46, 0.64, -1.02, 0); flat([0.68, 0.5, 0.18]); mb.box(-0.47, 0.5, -1.79, 0.47, 0.53, -1.01, 0);
  flat(WHITE); mb.box(-0.4, 0.64, -1.7, 0.4, 0.665, -1.1, 0);                                             // its radiator, which looks at the sky
  flat(TUBE); mb.bar([-0.55, 0.3, -1.95], [0.55, 0.3, -1.95], 0.05); mb.bar([-0.55, 0.6, -1.93], [0.55, 0.6, -1.93], 0.05);
  for (const s of [-1, 1]) { mb.bar([s * 0.55, 0.3, -1.95], [s * 0.55, 0.6, -1.93], 0.05); mb.bar([s * 0.5, y, -1.88], [s * 0.55, 0.3, -1.95], 0.05); mb.bar([s * 0.55, 0.6, -1.93], [s * 0.66, 0.84, -0.78], 0.04); }
  for (const x of [-0.4, -0.15, 0.15, 0.4]) lamp(mb, [x, 0.6, -1.97], 0.085, -1, LAMP);
  // the panel before the driver, on a post, and a rail across at its foot
  flat(TUBE); mb.bar([-0.66, 0.84, -0.78], [0.66, 0.84, -0.78], 0.045);
  flat([0.24, 0.25, 0.27]); mb.box(-0.62, 0.78, -0.76, 0.06, 0.9, -0.5, 0); mb.box(-0.1, y + 0.06, -0.7, 0.06, 0.78, -0.56, 0);
  mb.col = [0.1, 0.104, 0.11]; mb.box(WHEEL_HUB[0] - 0.175, 0.885, -0.56, WHEEL_HUB[0] + 0.175, 1.02, -0.5, 0); mb.col = [0.24, 0.25, 0.27];      // what the dials stand before
  mb.bar([WHEEL_HUB[0], WHEEL_HUB[1] - 0.08, -0.52], [WHEEL_HUB[0], WHEEL_HUB[1], WHEEL_HUB[2] - 0.01], 0.05);
  // the seats: a frame with webbing, open behind for a suit's pack
  for (const x of [SEAT_X, -SEAT_X]) {
    flat([0.42, 0.43, 0.45]); mb.box(x - 0.22, y + 0.08, -0.06, x + 0.22, y + 0.13, 0.4, 0); mb.box(x - 0.2, y + 0.13, 0.42, x + 0.2, 0.95, 0.46, 0);
    flat(ORANGE); for (const t of [-0.1, 0.1]) mb.box(x + t - 0.025, y + 0.13, 0.405, x + t + 0.025, 0.95, 0.42, 0);
  }
  // the cage: the screen's bars with no screen, the roof's, the hoop behind the seats and its stays
  flat(TUBE);
  for (const s of [-1, 1]) {
    mb.bar([s * 0.66, y, -0.78], [s * 0.66, 0.84, -0.78], 0.045); mb.bar([s * 0.66, 0.84, -0.78], [s * 0.6, 1.36, -0.3], 0.045); mb.bar([s * 0.6, 1.36, -0.3], [s * 0.6, 1.36, 0.66], 0.045);
    mb.bar([s * 0.68, y, 0.62], [s * 0.6, 1.36, 0.66], 0.045); mb.bar([s * 0.6, 1.36, 0.66], [s * 0.5, y + 0.02, 1.7], 0.045); mb.bar([s * 0.67, 0.62, 0.6], [s * 0.66, 0.62, -0.78], 0.035);
  }
  mb.bar([-0.6, 1.36, -0.3], [0.6, 1.36, -0.3], 0.045); mb.bar([-0.6, 1.36, 0.66], [0.6, 1.36, 0.66], 0.045); mb.bar([-0.6, 1.36, 0.66], [0.67, 0.5, 0.62], 0.035);
  // on the cage's roof, a panel that faces the sky, where the rover has one (as a sunshade too)
  const p = skyPanelOn(car);
  if (p) skyPanel(mb, p, 1.43, 0.18, 1.36, flat);
  // behind: stores, a rack of tools, and the dish on its mast, turned up to Earth
  flat(FOIL); mb.box(-0.46, y + 0.04, 0.78, 0.1, 0.72, 1.5, 0); flat(WHITE); mb.box(0.14, y + 0.04, 0.82, 0.46, 0.6, 1.5, 0);
  flat(ORANGE); for (const z of [0.95, 1.3]) mb.box(-0.465, y + 0.035, z, 0.105, 0.725, z + 0.04, 0);
  flat(STEEL); mb.bar([0.3, 0.6, 1.2], [0.3, 1.42, 1.2], 0.035);
  const c: Vec3 = [0.3, 1.46, 1.2], n = 12, up = vnorm([0.1, 1, 0.55]), across = vnorm(vcross(up, [0, 0, 1])), along = vcross(up, across);
  const rim = (k: number): Vec3 => vadd(vadd(vadd(c, vscale(across, 0.34 * Math.cos(k * TAU / n))), vscale(along, 0.34 * Math.sin(k * TAU / n))), vscale(up, 0.1));
  for (let k = 0; k < n; k++) for (const side of [1, -1]) { flat(side > 0 ? FOIL : [0.6, 0.48, 0.24]); triF(mb, c, rim(k), rim(k + 1), vscale(up, side), [0.5, 0.5], [0, 0], [1, 0]); }
  flat(WHITE); mb.bar(c, vadd(c, vscale(up, 0.22)), 0.02);
  // the tail's bar, with the brake lamps on it
  flat([0.24, 0.25, 0.27]); mb.box(-0.54, 0.5, 1.79, 0.54, 0.62, 1.855, 0);
  for (const s of [-1, 1]) { flat(TAIL); quadF(mb, [s * 0.3, 0.52, 1.859], [s * 0.5, 0.52, 1.859], [s * 0.5, 0.6, 1.859], [s * 0.3, 0.6, 1.859], BK); }
}

/** The crew of the open rover in their suits, the driver on the left with the hands on the wheel: seen from outside,
 *  and not from the driver's own seat. */
export function buildCrew(): MeshData {
  const mb = new MeshB(1024), y = 0.53, SUIT: Vec3 = [0.88, 0.88, 0.86], VISOR: Vec3 = [0.75, 0.52, 0.16];
  mb.layer = L.WHITE;
  for (const x of [SEAT_X, -SEAT_X]) {
    mb.col = SUIT;
    mb.box(x - 0.19, y + 0.02, 0.04, x + 0.19, 0.98, 0.3, 0);                                             // the trunk
    mb.box(x - 0.16, y + 0.06, 0.3, x + 0.16, 1.04, 0.41, 0);                                             // the pack
    for (const s of [-1, 1]) {
      mb.bar([x + s * 0.1, y + 0.1, 0.1], [x + s * 0.12, 0.7, -0.3], 0.15); mb.bar([x + s * 0.12, 0.7, -0.3], [x + s * 0.12, 0.5, -0.5], 0.13);
      if (x === SEAT_X) { mb.bar([x + s * 0.22, 0.92, 0.14], [x + s * 0.2, 0.82, -0.18], 0.11); } else { mb.bar([x + s * 0.23, 0.92, 0.14], [x + s * 0.2, 0.7, -0.1], 0.11); }
    }
    mb.col = x === SEAT_X ? ORANGE : SUIT; mb.box(x - 0.195, 0.84, 0.035, x + 0.195, 0.88, 0.305, 0);          // the driver's band
    // the helmet: eight sides, its crown drawn in, the visor before it
    const n = 8, p = (k: number, r: number, h: number): Vec3 => [x + r * Math.sin((k + 0.5) * TAU / n), h, 0.14 - r * Math.cos((k + 0.5) * TAU / n)];
    for (let k = 0; k < n; k++) {
      const m = (k + 1) * TAU / n, dir: Vec3 = [Math.sin(m), 0.3, -Math.cos(m)], ahead = k === 7 || k === 0 || k === 6;
      mb.col = ahead ? VISOR : SUIT; quadF(mb, p(k, 0.15, 1.02), p(k + 1, 0.15, 1.02), p(k + 1, 0.15, 1.2), p(k, 0.15, 1.2), dir);
      mb.col = SUIT; quadF(mb, p(k, 0.15, 1.2), p(k + 1, 0.15, 1.2), p(k + 1, 0.08, 1.29), p(k, 0.08, 1.29), dir);
      triF(mb, [x, 1.3, 0.14], p(k, 0.08, 1.29), p(k + 1, 0.08, 1.29), UP, [0.5, 0.5], [0, 0], [1, 0]);
    }
  }
  return shiftMesh(mb, 0, -CG, 0).data();
}

// ---- what moves ----

/** The middles of the fan car's two fans, in their ducts on the tail, from the ground as the models are; their radius
 *  and how fast they are seen to turn, rad/s. The Chaparral 2J's two fans stood so, side by side on its tail. Their size
 *  is what the tail has room for; a real fan's turns at thousands of revs a minute, which a picture 60 times a second
 *  cannot show, so it is slowed to what reads as turning (chosen). */
export const FAN_R = 0.275;
export const FANS: readonly Vec3[] = [[-0.375, 0.61, 1.95], [0.375, 0.61, 1.95]];
export const FAN_TURN = 9;
/** A fan's rotor round its hub at the origin, its axle along z, seen from behind: nine blades set at an angle. */
export function buildFan(): MeshData {
  const mb = new MeshB(512), n = 9; mb.layer = L.WHITE;
  for (let k = 0; k < n; k++) {
    const a = k * TAU / n, wide = TAU / n * 0.62, p = (r: number, b: number, z: number): Vec3 => [r * Math.cos(a + b), r * Math.sin(a + b), z];
    // one blade is light, so that the turning shows
    mb.col = k ? [0.42, 0.43, 0.46] : [0.92, 0.78, 0.2];
    const q = [p(0.07, 0, 0.09), p(FAN_R, 0, 0.09), p(FAN_R, wide, 0.03), p(0.07, wide, 0.03)] as const;
    quadF(mb, q[0], q[1], q[2], q[3], BK, 0, 0, 1, 1); quadF(mb, q[0], q[1], q[2], q[3], FR, 0, 0, 1, 1);
  }
  mb.col = STEEL; tube(mb, [0, 0, 0.06], 0.08, 0.09, 1, 10); disc(mb, [0, 0, 0.105], 0.08, 1, 10);
  mb.col = [0.82, 0.16, 0.22]; disc(mb, [0, 0, 0.108], 0.045, 1, 8);
  return mb.data();
}

/** Whether the car's wheels stand out beside its body (a rover's, vehicle.ts: MOON_ROVER), on arms that are seen. */
export const onArms = (car: Vehicle): boolean => lookOf(car).arch === 'none';
/** Where an arm is hinged to the frame, from the car's middle, and its height from the ground as the models are. */
export const ARM_AT: readonly [x: number, y: number] = [0.48, 0.42];
/** A wheel's arm, 1 m long along x from its hinge at the origin: two bars, spread at the hinge, that meet at the hub, as
 *  a wishbone; car-view.ts turns it to the hub and makes it as long. */
export function buildArm(): MeshData {
  const mb = new MeshB(128); mb.layer = L.WHITE; mb.col = [0.3, 0.31, 0.33];
  for (const s of [-1, 1]) mb.bar([0, 0, s * 0.2], [1, 0, s * 0.03], 0.05);
  return mb.data();
}
/** The spring over an arm, 1 m long along x from its top on the frame to the hub: a damper in a coil. */
export const SPRING_AT: readonly [x: number, y: number] = [0.5, 0.78];
export function buildStrut(): MeshData {
  const mb = new MeshB(512); mb.layer = L.WHITE;
  mb.col = STEEL; mb.bar([0, 0, 0], [1, 0, 0], 0.035);
  mb.col = [0.85, 0.2, 0.12]; for (let k = 0; k < 5; k++) mb.box(0.14 + k * 0.12, -0.045, -0.045, 0.19 + k * 0.12, 0.045, 0.045, 0);
  return mb.data();
}
/** What covers a rover's wheel and goes up and down with it: a fender over the tyre, as the Apollo rover's kept the dust
 *  down; on the Titan rover a fairing, which leads that thick air round the wheel. Round the hub at the origin. */
export function buildFender(car: Vehicle): MeshData {
  const mb = new MeshB(512), look = lookOf(car), faired = car.id === 'titan-rover', w = look.tyre + (faired ? 0.015 : 0.03), r = car.R + (faired ? 0.03 : 0.05);
  const c: Vec3 = car.id === 'moon-rover' ? ORANGE : look.paint, n = 8, a0 = faired ? -0.02 : 0.12, a1 = faired ? 0.5 : 0.46;
  // round the top of the tyre from its front (the share of a turn from straight ahead, upward)
  const p = (k: number, q: number, x: number): Vec3 => { const a = (a0 + (a1 - a0) * k / n) * TAU; return [x, q * Math.sin(a), -q * Math.cos(a)]; };
  mb.layer = L.PAINT; mb.col = c;
  for (let k = 0; k < n; k++) {
    const a = (a0 + (a1 - a0) * (k + 0.5) / n) * TAU, out: Vec3 = [0, Math.sin(a), -Math.cos(a)];
    for (const s of [1, -1]) quadF(mb, p(k, r, -w), p(k, r, w), p(k + 1, r, w), p(k + 1, r, -w), vscale(out, s), 0, 0, 1, 0.3, s > 0 ? 1 : 0.4);
    // its cheeks: a narrow edge, or the fairing's sides down past the rim
    const inner = faired ? car.R * 0.42 : r - 0.06;
    for (const s of [1, -1]) for (const side of faired ? [s] : [1, -1]) quadF(mb, p(k, r, s * w), p(k + 1, r, s * w), p(k + 1, inner, s * w), p(k, inner, s * w), [side, 0, 0]);
  }
  if (faired) {
    // the fairing runs out behind to an edge, as a drop does
    const tip: Vec3 = [0, 0.1, r + 0.34], top = (s: number): Vec3 => [s * w, r * 0.8, r * 0.6], low = (s: number): Vec3 => [s * w, 0, r];
    for (const s of [1, -1]) triF(mb, top(s), low(s), tip, [s, 0, 0.3], [0, 0], [1, 0], [0.5, 1]);
    triF(mb, top(1), top(-1), tip, [0, 1, 0.5], [0, 0], [1, 0], [0.5, 1]); triF(mb, low(1), low(-1), tip, DOWN, [0, 0], [1, 0], [0.5, 1]);
  }
  return mb.data();
}

/** The lit brake lamps, over the dark ones. */
export function buildBrakeGlow(car: Vehicle): MeshData {
  const mb = new MeshB(32); mb.layer = L.LIGHTS; mb.col = [1, 1, 1];
  for (const [x0, y0, x1, y1, z] of lookOf(car).lamps) for (const s of [-1, 1]) quadF(mb, [s * x0, y0, z + 0.012], [s * x1, y0, z + 0.012], [s * x1, y1, z + 0.012], [s * x0, y1, z + 0.012], BK);
  return shiftMesh(mb, 0, -CG, 0).data();
}

/** Of the wheel's radius, the share that its rim fills on the wheel's texture (textures.ts: L.WHEEL, 41 of 64). */
const RIM = 41 / 64;
// Axis along X, centred. The rim texture is on both faces. The tread is rubber's, or a spring tyre's (TyreMaterial),
// whose sidewall is its springs too. `segments` round it: 12, or 16 for a wheel over 0.35 m, unless given (a flat tyre
// is drawn with more, dents.ts: FLAT_SEGMENTS).
export function buildWheel(car: Vehicle, material: TyreMaterial['id'] = 'rubber', segments?: number): MeshData {
  const look = lookOf(car), mb = new MeshB(512), R = car.R, w = look.tyre, n = segments ?? (R > 0.35 ? 16 : 12);
  for (let j = 0; j < n; j++) {
    const a0 = j / n * TAU, a1 = (j + 1) / n * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), am = (a0 + a1) / 2;
    mb.layer = material === 'spring' ? L.SPRING : L.TREAD; mb.col = [1, 1, 1];
    quadF(mb, [-w, R * c0, R * s0], [w, R * c0, R * s0], [w, R * c1, R * s1], [-w, R * c1, R * s1], [0, Math.cos(am), Math.sin(am)], 0, j / 3, 1, (j + 1) / 3);
    // the rim, and round it rubber's sidewall, or a spring tyre's woven springs
    const r = RIM * R, k = 0.5 * RIM;
    for (const s of [-1, 1]) {
      mb.layer = L.WHEEL; mb.col = look.rim;
      triF(mb, [s * w, 0, 0], [s * w, r * c0, r * s0], [s * w, r * c1, r * s1], [s, 0, 0], [0.5, 0.5], [0.5 + k * s0 * s, 0.5 - k * c0], [0.5 + k * s1 * s, 0.5 - k * c1]);
      mb.col = [1, 1, 1];
      if (material === 'spring') { mb.layer = L.SPRING; quadF(mb, [s * w, r * c0, r * s0], [s * w, R * c0, R * s0], [s * w, R * c1, R * s1], [s * w, r * c1, r * s1], [s, 0, 0], 0, j / 3, 0.4, (j + 1) / 3); }
      else {
        const e = (q: number, c: number, t: number): [number, number] => [0.5 + 0.5 * q * t * s, 0.5 - 0.5 * q * c];
        triF(mb, [s * w, r * c0, r * s0], [s * w, R * c0, R * s0], [s * w, R * c1, R * s1], [s, 0, 0], e(RIM, c0, s0), e(1, c0, s0), e(1, c1, s1));
        triF(mb, [s * w, r * c0, r * s0], [s * w, R * c1, R * s1], [s * w, r * c1, r * s1], [s, 0, 0], e(RIM, c0, s0), e(1, c1, s1), e(RIM, c1, s1));
      }
      if (look.covers) {
        // a smooth disc over the rim, with four dark slots that show it turn
        const q = r * 1.04, dark = j % (n / 4) === 0;
        mb.layer = L.WHITE; mb.col = dark ? [0.12, 0.125, 0.13] : [0.62, 0.63, 0.65];
        triF(mb, [s * (w + 0.008), 0, 0], [s * (w + 0.008), q * c0, q * s0], [s * (w + 0.008), q * c1, q * s1], [s, 0, 0], [0.5, 0.5], [0, 0], [1, 0]);
      }
    }
  }
  return mb.data();
}
