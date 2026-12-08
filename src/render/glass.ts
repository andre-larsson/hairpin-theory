// The cabin's glass, as numbers: where the panes are, what a pane lets through and what it mirrors, the dust on it,
// the drops of rain on the screen and the wiper that clears them, and whether a streak of rain is in the cabin. Nothing
// here is three.js, so the tests run it: models.ts builds the panes and the wiper from it, gl.ts shades the glass (and
// says the same as `pane` here), car-view.ts turns the wiper and lays the drops, and rain.ts leaves out the streaks in
// the cabin.
//
// Glass mirrors by the angle at which the eye meets it (Fresnel). At each of its two faces that is 4% square on, for
// glass's index of 1.5 (as brdf.ts takes it; window glass is nearer 1.52, from memory), rising to all of it at a
// grazing look: Schlick's approximation of Fresnel's equations, which is within 0.02 of them up to 70° (brdf.test.ts).
// The light goes to and fro between the two faces, so a pane mirrors 2R / (1 + R) and lets (1 − R) / (1 + R) through,
// R being one face's. The glass itself is taken to absorb nothing: a clear glass a few millimetres thick takes under a
// hundredth, left out. What it lets through is the world. What it mirrors from the seat is what the mirrored look
// meets as it goes back across the cabin: the cabin's own grey, lit by the sky as the cabin is, or, where it leaves
// the cabin through another pane, the world that way, the sky by its height or the land (gl.ts). So the screen mirrors
// the dark dashboard, and a side window seen at a glancing look mirrors the bright view out of the screen. The seats,
// the cage and the dashboard in the mirrored look's way, and a mirror in a mirror, are left out.
//
// The picture is kept in encoded values (a 2.2 power), in which a share of the light is a share again, but a
// sum is not a sum: what the glass adds is added so that it is right over what is likely behind the pane (gl.ts:
// the sky as the sky draws it, or the land's light). Over a background a quarter as bright it adds about half what it
// should, and over one four times as bright about twice: a faint light, so it is let be.

import { DEG, TAU, hash2, vadd, vcross, vdot, vlerp, vnorm, vscale, vsub, type Vec3 } from '../sim/util.ts';
import { F0_GLOSS, schlick } from './brdf.ts';

/** The greenhouse's corners on the car's right, from the ground as the models are (the left is their mirror): the
 *  foot and the top of the screen's pillar, the roof's rear corner, and the foot of the hatch. */
export const GREENHOUSE: { readonly A: Vec3; readonly D: Vec3; readonly E: Vec3; readonly B: Vec3 } = { A: [0.75, 0.84, -0.8], D: [0.62, 1.33, -0.28], E: [0.62, 1.345, 1.02], B: [0.75, 0.9, 1.7] };
const mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]];
/** The panels that have glass in them, each by its corners p00, p10, p11, p01: a share s runs from p00 to p10 and a
 *  share t from p00 to p01, up. The sides are the right one's; the left is its mirror. */
export const PANELS: { readonly screen: Vec3[]; readonly hatch: Vec3[]; readonly side: Vec3[] } = ((): { screen: Vec3[]; hatch: Vec3[]; side: Vec3[] } => {
  const { A, D, E, B } = GREENHOUSE;
  return { screen: [A, mx(A), mx(D), D], hatch: [mx(B), B, E, mx(E)], side: [B, A, D, E] };
})();
/** The openings for glass, as shares of their panel, s from and to and t from and to (chosen, as the body was drawn):
 *  the screen's, the hatch's, and in each side a window in front and one behind, alike in height. */
export const OPENINGS = {
  screen: { s: [0.05, 0.95], t: [0.04, 0.93] }, hatch: { s: [0.09, 0.91], t: [0.14, 0.9] },
  front: { s: [0.47, 0.9], t: [0.1, 0.87] }, rear: { s: [0.13, 0.42], t: [0.1, 0.87] },
} as const;
/** The point of a panel at the shares s and t. */
export const panelAt = (p: readonly Vec3[], s: number, t: number): Vec3 => vlerp(vlerp(p[0]!, p[1]!, s), vlerp(p[3]!, p[2]!, s), t);
/** The body's own panes, which are seen from outside, stand this far out of the cabin's shell: the glass and its seal
 *  (chosen). The cabin's panes are in the shell. */
export const OUTER = 0.012;

export interface Pane {
  id: 'screen' | 'hatch' | 'left front' | 'left rear' | 'right front' | 'right rear';
  /** Its corners at the shares (s0, t0), (s1, t0), (s1, t1), (s0, t1) of its opening, from the ground as the models are. */
  corners: [Vec3, Vec3, Vec3, Vec3];
  /** The way out of the car, square to it. */
  out: Vec3;
}
/** The six panes, one in each opening. */
export const PANES: readonly Pane[] = ((): Pane[] => {
  const middle: Vec3 = [0, 1, 0.45], left = PANELS.side.map(mx);
  const pane = (id: Pane['id'], p: readonly Vec3[], o: { readonly s: readonly number[]; readonly t: readonly number[] }): Pane => {
    const [s0, s1] = o.s as [number, number], [t0, t1] = o.t as [number, number];
    const corners: Pane['corners'] = [panelAt(p, s0, t0), panelAt(p, s1, t0), panelAt(p, s1, t1), panelAt(p, s0, t1)];
    const n = vnorm(vcross(vsub(corners[1], corners[0]), vsub(corners[3], corners[0]))), mid = vscale(vadd(vadd(corners[0], corners[1]), vadd(corners[2], corners[3])), 0.25);
    return { id, corners, out: vdot(n, vsub(mid, middle)) < 0 ? vscale(n, -1) : n };
  };
  return [
    pane('screen', PANELS.screen, OPENINGS.screen), pane('hatch', PANELS.hatch, OPENINGS.hatch),
    pane('right front', PANELS.side, OPENINGS.front), pane('right rear', PANELS.side, OPENINGS.rear),
    pane('left front', left, OPENINGS.front), pane('left rear', left, OPENINGS.rear),
  ];
})();

// ---- what a pane does to the light ----

/** What one face of glass mirrors, the eye meeting it at `cos` from square on. */
export const faceMirrors = (cos: number): number => schlick(F0_GLOSS, cos);
/** What a pane mirrors and what it lets through, both faces and the light between them. */
export function pane(cos: number): { mirrors: number; through: number } {
  const r = faceMirrors(cos);
  return { mirrors: 2 * r / (1 + r), through: (1 - r) / (1 + r) };
}
/** A film of dust on the glass's outside: its optical depth square on, the share of the light through it that it
 *  scatters, and its asymmetry (Henyey-Greenstein), how far forward it scatters. It absorbs nothing. Both chosen: a
 *  thin film, so that straight ahead the screen still lets nine tenths of the light through (its two faces take 8.8%
 *  there, at the screen's slope, which leaves the film about a hundredth), and grains larger than the dust in Mars's
 *  air, which scatters with 0.67 (light.ts), so further forward. It shows toward the sun. */
export const FILM = { depth: 0.005, g: 0.8 };
/** The share of the light from behind a pane that reaches the eye at `cos`: the glass's, and the film's along the
 *  look (Beer-Lambert). Without the band. */
export const letThrough = (cos: number): number => pane(cos).through * Math.exp(-FILM.depth / cos);
/** A band of tinted glass along the top of the screen: it begins at `from` of the glass's height and is whole at
 *  `whole`, and lets `through` of the light by channel: blue-green, about two thirds of it. Chosen. */
export const BAND: { from: number; whole: number; through: Vec3 } = { from: 0.8, whole: 0.88, through: [0.55, 0.68, 0.72] };
/** What the glass mirrors from the seat: the cabin's grey, the dashboard's top as buildCockpit colours it (sRGB). The
 *  doors that the side windows mirror are as dark, within a tenth. */
export const MIRRORED: Vec3 = [0.3, 0.312, 0.33];

// ---- the screen, the wiper and the drops ----

/** The screen's own axes, from the middle of its foot: across to the car's right, up along the glass, and out of the
 *  car; and how long the panel is up the glass, m. */
export const SCREEN = ((): { at: Vec3; across: Vec3; up: Vec3; out: Vec3; length: number } => {
  const { A, D } = GREENHOUSE, rise: Vec3 = [0, D[1] - A[1], D[2] - A[2]], up = vnorm(rise), across: Vec3 = [1, 0, 0];
  return { at: [0, A[1], A[2]], across, up, out: vcross(up, across), length: Math.hypot(rise[1], rise[2]) };
})();
/** A point of the screen, `x` across and `w` up the glass from the middle of its foot, `lift` out of the shell. */
export const onScreen = (x: number, w: number, lift: number): Vec3 => [0, 1, 2].map(k => SCREEN.at[k]! + SCREEN.across[k]! * x + SCREEN.up[k]! * w + SCREEN.out[k]! * lift) as Vec3;
/** Where the screen's glass is: from `foot` to `top` up it, and half as wide as `half(w)` at w. */
export const GLASS = {
  foot: OPENINGS.screen.t[0] * SCREEN.length, top: OPENINGS.screen.t[1] * SCREEN.length,
  half: (w: number): number => (1 - 2 * OPENINGS.screen.s[0]) * (GREENHOUSE.A[0] + (GREENHOUSE.D[0] - GREENHOUSE.A[0]) * w / SCREEN.length),
};

/** One wiper on the screen: its pivot, `at` across and up the glass (on the frame under the glass, a little right of
 *  the middle); its arm's `reach` and where on it the blade begins; where it lies `park`ed (along the screen's foot,
 *  toward the driver), and how far it sweeps up from there, rad; and how long a sweep out and back takes, s. Every
 *  number chosen: the blade clears the driver's view ahead and leaves the screen's top corners. */
export const WIPER = { at: [0.12, -0.01] as const, reach: 0.62, blade: 0.17, park: Math.PI, sweep: 105 * DEG, period: 1.3 };
/** The arm's angle at `t` seconds, from the screen's across toward its up, rad: out and back once a period, slowest at
 *  each end, as a crank moves it. */
export const wiperAngle = (t: number): number => WIPER.park - WIPER.sweep * (1 - Math.cos(TAU * t / WIPER.period)) / 2;
/** Whether the blade passes over the point x, w of the screen. */
export function inArc(x: number, w: number): boolean {
  const dx = x - WIPER.at[0], dw = w - WIPER.at[1], r = Math.hypot(dx, dw), a = Math.atan2(dw, dx);
  return r >= WIPER.blade && r <= WIPER.reach && a >= WIPER.park - WIPER.sweep && a <= WIPER.park;
}
/** The last time at or before `t` that the blade passed over the point x, w; −Infinity where it does not pass. */
export function lastWipe(t: number, x: number, w: number): number {
  if (!inArc(x, w)) return -Infinity;
  // the blade is at the angle a when (1 − cos θ) / 2 is its share of the sweep, θ the phase: going out at θ = b and
  // back at 2π − b
  const q = (WIPER.park - Math.atan2(w - WIPER.at[1], x - WIPER.at[0])) / WIPER.sweep, b = Math.acos(Math.min(1, Math.max(-1, 1 - 2 * q)));
  const turns = t / WIPER.period, theta = (turns - Math.floor(turns)) * TAU, back = TAU - b, k = WIPER.period / TAU;
  return theta >= back ? t - (theta - back) * k : theta >= b ? t - (theta - b) * k : t - (theta + b) * k;
}

/** The drops of rain on the screen: so many land on it in a second, each of a radius between the two, m; each stands
 *  for a while between the two, s, and then runs down the glass at `run`, m/s, and off its foot, unless the blade
 *  clears it first. Chosen: a rain of 3.5 mm an hour in drops of 2 mm (rain.ts) is about 230 drops a second on a
 *  square metre of level ground, and the screen of a car standing still is 0.7 m² seen from above. The radius is
 *  larger than one drop's bead, as beads gather on glass, and large enough that a bead shows in a picture 960 pixels
 *  wide (at 1.5 to 3 mm they did not). The air that drives the drops up the glass at speed, and the more that a car
 *  meets as it drives, are left out. */
export const DROPS = { rate: 150, radius: [0.002, 0.0045] as const, stand: [1, 5] as const, run: 0.08 };
/** The oldest a drop on the screen can be, s: it has stood its longest and run from the glass's top to its foot. */
const OLDEST = DROPS.stand[1] + (GLASS.top - GLASS.foot) / DROPS.run;
const SEED = 9173;

/** The drops on the screen at `t` seconds: x and w on the screen and the radius of each, three numbers to a drop, into
 *  `out`, the newest first, as many as it holds; how many. The drop that lands j-th does so at (j + a share) / rate,
 *  in a place on the glass that j gives, so the screen at any moment is a function of the time alone. */
export function dropsAt(t: number, out: Float32Array): number {
  const most = Math.floor(out.length / 3), first = Math.max(0, Math.floor((t - OLDEST) * DROPS.rate)), d = DROP;
  let n = 0;
  for (let j = Math.floor(t * DROPS.rate); j >= first && n < most; j--) {
    dropOf(j, d);
    if (d.born > t) continue;
    const w = d.h - DROPS.run * Math.max(0, t - d.born - d.stand);
    if (w < GLASS.foot || wiped(t, d.x, d.h, d.born, d.stand)) continue;
    out[n * 3] = d.x; out[n * 3 + 1] = w; out[n * 3 + 2] = d.radius;
    n++;
  }
  return n;
}
/** The drop that lands j-th: when, where on the glass (x across, h up it), how long it stands, and its radius. */
export interface Drop { born: number; x: number; h: number; stand: number; radius: number }
const DROP: Drop = { born: 0, x: 0, h: 0, stand: 0, radius: 0 };
export function dropOf(j: number, d: Drop = { ...DROP }): Drop {
  d.born = (j + hash2(j, 0, SEED)) / DROPS.rate;
  d.h = GLASS.foot + (GLASS.top - GLASS.foot) * hash2(j, 1, SEED); d.x = GLASS.half(d.h) * (2 * hash2(j, 2, SEED) - 1);
  d.stand = DROPS.stand[0] + (DROPS.stand[1] - DROPS.stand[0]) * hash2(j, 3, SEED);
  d.radius = DROPS.radius[0] + (DROPS.radius[1] - DROPS.radius[0]) * hash2(j, 4, SEED);
  return d;
}

/** The drops at `t` as squares on the screen, each as wide as its drop and `lift` out of the shell: the four corners of
 *  each, twelve numbers to a drop, into `out`, `sink` m lower than the cabin's own heights (the car's centre of mass
 *  is the picture's origin); how many. `drops` holds the drops between (dropsAt). */
export function dropQuads(t: number, drops: Float32Array, lift: number, sink: number, out: Float32Array): number {
  const n = Math.min(dropsAt(t, drops), Math.floor(out.length / 12));
  for (let i = 0; i < n; i++) {
    const x = drops[i * 3]!, w = drops[i * 3 + 1]!, r = drops[i * 3 + 2]!;
    for (let c = 0; c < 4; c++) {
      const p = onScreen(x + (c === 1 || c === 2 ? r : -r), w + (c >= 2 ? r : -r), lift), o = i * 12 + c * 3;
      out[o] = p[0]; out[o + 1] = p[1] - sink; out[o + 2] = p[2];
    }
  }
  return n;
}

/** Whether the blade has passed over a drop by `t`: one that landed at x, `h` up the glass at `born`, stood for `stand`
 *  seconds and then ran down. It is asked along the drop's path, not at the place it has reached. Where it stood: the
 *  last time the blade passed there. As it ran: only while it is on the arc, which on its line down the glass is one
 *  stretch (within the blade's reach, past its inner end, and left of where the sweep ends, which is right of
 *  upright); there, each time the blade's angle and the drop's cross, looked for a sixty-fourth of a period at a time
 *  (the blade and the drop cross once in so short a time, but for a drop that leaves the arc's end within 0.002 rad of
 *  the blade as it turns). The moment of a crossing is found in the same stretch of time whatever `t` is, so that a
 *  drop that is wiped stays wiped. */
export function wiped(t: number, x: number, h: number, born: number, stand: number): boolean {
  const still = Math.min(t, born + stand);
  if (lastWipe(still, x, h) >= born) return true;
  const dx = x - WIPER.at[0], top = h - WIPER.at[1];
  if (t <= still || Math.abs(dx) >= WIPER.reach) return false;
  // the heights over the pivot between which its line is on the arc, and the times it is there
  const most = Math.sqrt(WIPER.reach * WIPER.reach - dx * dx);
  const least = Math.max(Math.abs(dx) < WIPER.blade ? Math.sqrt(WIPER.blade * WIPER.blade - dx * dx) : 0, dx > 0 ? dx * Math.tan(WIPER.park - WIPER.sweep) : 0);
  const from = still + Math.max(0, top - most) / DROPS.run, to = still + (top - least) / DROPS.run, part = WIPER.period / 64;
  const off = (tau: number): number => wiperAngle(tau) - Math.atan2(top - DROPS.run * (tau - still), dx);
  for (let a = from; a < to && a < t;) {
    const b = Math.min(to, (Math.floor(a / part + 1e-9) + 1) * part), fa = off(a);
    if (fa * off(b) <= 0) {
      let lo = a, hi = b;
      for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (fa * off(m) <= 0) hi = m; else lo = m; }
      return hi <= t;
    }
    a = b;
  }
  return false;
}

// ---- the rain kept out of the cabin ----

/** The cabin's shell as half-spaces, each a way out of it and how far out the shell stands that way: the floor, the
 *  doors, the front under the dashboard, the back behind the load space (models.ts: buildCockpit), the roof, the
 *  screen, the hatch and the greenhouse's two sides. It is convex, so a point is in it when it is in every one. */
export const SHELL: readonly [Vec3, number][] = ((): [Vec3, number][] => {
  const { A, D, E, B } = GREENHOUSE, middle: Vec3 = [0, 0.8, 0.45];
  const by = (c: Vec3[]): [Vec3, number] => {
    let n = vnorm(vcross(vsub(c[1]!, c[0]!), vsub(c[2]!, c[0]!)));
    if (vdot(n, vsub(c[0]!, middle)) < 0) n = vscale(n, -1);
    return [n, Math.max(...c.map(p => vdot(n, p)))];      // every corner on it or in
  };
  return [
    [[0, -1, 0], -0.3], [[1, 0, 0], A[0]], [[-1, 0, 0], A[0]], [[0, 0, -1], -A[2]], [[0, 0, 1], B[2]],
    by([D, E, mx(E), mx(D)]), by([...PANELS.screen]), by([...PANELS.hatch]), by([...PANELS.side]), by(PANELS.side.map(mx)),
  ];
})();
/** Whether the segment from `a` to `b`, from the ground as the models are, has any of it in the cabin (Cyrus-Beck). */
export function crossesCabin(a: Vec3, b: Vec3): boolean {
  let lo = 0, hi = 1;
  for (const [n, d] of SHELL) {
    const from = d - vdot(n, a), along = vdot(n, vsub(b, a));
    if (along === 0) { if (from < 0) return false; continue; }
    const u = from / along;
    if (along > 0) hi = Math.min(hi, u); else lo = Math.max(lo, u);
    if (lo > hi) return false;
  }
  return true;
}
