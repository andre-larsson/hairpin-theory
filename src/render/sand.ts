// The sand that the wheels dig out of loose ground and throw, for the picture only, as the dust is (dust.ts): nothing
// of it goes back into the simulation. The dust is the fine part, which hangs; the sand is what lies between it and the
// stones: a sheet behind a wheel that spins, ahead of one that locks and to the side of one that slides. It is what
// the driver sees of a slide, as the dust of a car on dry gravel hangs behind the camera that follows it.
//
// How much: a tread that slides a metre over the ground takes a layer SAND_DEPTH deep and SAND_WIDE wide of it along,
// at the bulk density of loose sand (PACKED of the grain's); one that rolls, SAND_ROLL of that for each metre. Which
// way: with the tread, at a share of its speed over the ground, and up; and a little after the car. All chosen: no
// measurement of what a rally tyre throws was looked for.
//
// How it moves: as every grain (dust.ts: moveGrain), under the world's gravity and against its air, in the car's
// wake and the wind.
// Each parcel is of grains of one size, between the least and the most of its ground (sandOf), so that the sheet comes
// apart as real sand does: in Earth's air a grain of 0.1 mm stops within half a metre and one of 0.5 mm flies on, and
// where there is no air both fly the same parabola.

import type { Environment } from '../sim/environment.ts';
import type { Seen } from '../sim/physics.ts';
import { groundAt, type Ground, type Stage } from '../sim/stage.ts';
import { rng, type Vec3 } from '../sim/util.ts';
import { windAt, type Wind } from '../sim/wind.ts';
import { RISE, RISE_TIME, WAKE, WAKE_TIME, dragTime, moveGrain, puffDepth, treadSlide, isLoose, type Cloud, type DustAir, type Grain } from './dust.ts';

/** The sand of a ground: its grains from `from` to `to` m across, their density, kg/m³, and the colour they reflect. */
export interface SandKind { from: number; to: number; rho: number; albedo: Vec3 }
/** All chosen within what is known: a gravel road's sand of quartz, 0.1 to 0.5 mm; snow in clumps of 0.2 to 1 mm; the
 *  Moon's regolith, whose mean grain is 45 to 100 µm across (the Lunar Sourcebook, quoted from memory), 40 to 200 µm;
 *  Mars's basalt sand, 0.1 to 0.5 mm; Titan's, 0.1 to 0.3 mm (about what its dunes are taken to be, from memory); a
 *  dome's crushed basalt. Darker than the same ground's dust, as coarser grains are. */
export function sandOf(st: Stage, env: Environment): SandKind {
  if (st.dome) return { from: 1e-4, to: 5e-4, rho: 2900, albedo: [0.17, 0.16, 0.15] };
  const world = env.id.split('-')[0];
  if (st.def.surface === 'snow' || !!st.land.looseSnow) return world === 'mars' ? { from: 2e-4, to: 1e-3, rho: 1560, albedo: [0.78, 0.75, 0.72] } : { from: 2e-4, to: 1e-3, rho: 917, albedo: [0.82, 0.85, 0.89] };
  switch (world) {
    case 'moon': return { from: 4e-5, to: 2e-4, rho: 3100, albedo: [0.14, 0.13, 0.12] };
    case 'mars': return { from: 1e-4, to: 5e-4, rho: 2900, albedo: [0.33, 0.19, 0.1] };
    case 'titan': return { from: 1e-4, to: 3e-4, rho: 1200, albedo: [0.17, 0.14, 0.1] };
    default: return { from: 1e-4, to: 5e-4, rho: 2650, albedo: [0.34, 0.29, 0.22] };
  }
}

/** The layer that a sliding tread takes along, m deep and m wide; the share of the grain's density that loose sand has;
 *  and what a metre rolled takes, as a share of a metre slid. */
export const SAND_DEPTH = 0.0006, SAND_WIDE = 0.2, PACKED = 0.6, SAND_ROLL = 0.1;
/** What a wheel throws while its tread rolls `rolled` m and slides `slid` m over the ground, kg. */
export const sandThrown = (k: SandKind, rolled: number, slid: number): number => SAND_DEPTH * SAND_WIDE * PACKED * k.rho * (slid + SAND_ROLL * rolled);

/** A wheel throws a parcel every SAND_EVERY m that its tread moves over the ground, SAND_SIZE across at first (σ, m),
 *  which spreads at SAND_SPREAD of the speed it was thrown at for as long as its grains fly on (chosen). */
export const SAND_EVERY = 0.4, SAND_SIZE = 0.12, SAND_SPREAD = 0.12;
/** The most parcels at once, apart from the dust's puffs, so that neither takes the other's; and the longest one is
 *  followed, s (the Moon's highest take some 6). */
export const MAX_SAND = 1200, SAND_LIFE = 12;

export interface Sand extends Cloud {
  /** Each parcel: position and velocity (six numbers), the car's velocity as it was thrown (three: its wake), its
   *  mass, kg, its grains' diameter, m, its age, s, the speed it was thrown at, m/s, the ground's height under it, m,
   *  and its turn (dust.ts: Cloud). */
  p: Float32Array; wake: Float32Array; mass: Float32Array; d: Float32Array; age: Float32Array; thrown: Float32Array; floor: Float32Array; turn: Float32Array;
  parcels: number;
  /** What each wheel has taken along since its last parcel, kg, and how far its tread has moved, m. */
  dug: Float64Array; moved: Float64Array;
  steps: number; next: () => number;
}
export function createSand(seed = 7): Sand {
  return {
    p: new Float32Array(MAX_SAND * 6), wake: new Float32Array(MAX_SAND * 3), mass: new Float32Array(MAX_SAND), d: new Float32Array(MAX_SAND), age: new Float32Array(MAX_SAND),
    thrown: new Float32Array(MAX_SAND), floor: new Float32Array(MAX_SAND), turn: new Float32Array(MAX_SAND), parcels: 0,
    dug: new Float64Array(4), moved: new Float64Array(4), steps: 0, next: rng(seed),
    draw: new Float32Array(MAX_SAND * 4), tau: new Float32Array(MAX_SAND), more: new Float32Array(MAX_SAND * 4), drawn: 0,
  };
}
export function clearSand(s: Sand): void { s.parcels = 0; s.drawn = 0; s.dug.fill(0); s.moved.fill(0); }

const _t: Vec3 = [0, 0, 0];
/** What the wheels throw in dt: none in the rain (wet sand clings, and the wheels throw water: dust.ts: SPRAY), on a
 *  hard road or in the air. */
export function throwSand(s: Sand, car: Seen, kind: SandKind, wet: boolean, dt: number): void {
  if (dt <= 0) return;
  const V = car.vel, U = car.up, v = car.speed, r = s.next;
  car.wheel.forEach((w, i) => {
    if (wet || !w.contact || !isLoose(car.ground[w.zone] ?? car.ground[0])) { s.dug[i] = 0; s.moved[i] = 0; return; }
    const slide = treadSlide(car, w, _t), way = (v + slide) * dt;
    s.dug[i]! += sandThrown(kind, v * dt, slide * dt); s.moved[i]! += way;
    // a frame may hold more than one parcel: each is laid where the wheel was when its metres were full, so that the
    // sheet is the same at any rate of frames. With none free, what was dug goes with the next
    const n = Math.min(Math.floor(s.moved[i]! / SAND_EVERY), MAX_SAND - s.parcels);
    if (n < 1) { s.moved[i] = Math.min(s.moved[i]!, SAND_EVERY); return; }
    const each = s.dug[i]! / (s.moved[i]! / SAND_EVERY);
    for (let m = 0; m < n; m++) {
      const k = s.parcels++, o = k * 6, back = way > 0 ? Math.min(dt, (s.moved[i]! - SAND_EVERY) / way * dt) : 0;
      const along = 0.3 + 0.4 * r(), after = 0.05 + 0.15 * r(), lift = 0.3 + slide * (0.2 + 0.4 * r()) + v * (0.03 + 0.07 * r()), wide = 0.3 * slide + 0.05 * v;
      let speed2 = 0;
      for (let c = 0; c < 3; c++) {
        const u = _t[c]! * along + V[c]! * after + U[c]! * lift + (r() - 0.5) * wide;
        s.p[o + 3 + c] = u; speed2 += u * u;
        s.p[o + c] = (c === 0 ? w.cpx : c === 1 ? w.cpy : w.cpz) + U[c]! * 0.05 - V[c]! * back;
        s.wake[k * 3 + c] = V[c]!;
      }
      s.mass[k] = each; s.d[k] = kind.from * (kind.to / kind.from) ** r(); s.age[k] = 0; s.thrown[k] = Math.sqrt(speed2); s.floor[k] = w.cpy; s.turn[k] = r() * 16;
      s.moved[i]! -= SAND_EVERY; s.dug[i]! -= each;
    }
  });
}

/** How wide a parcel is, σ (m), at an age: it spreads for as long as its grains keep the speed they were thrown at
 *  against the air (`drag`, s: dust.ts: dragTime), and in no air for as long as it flies. */
export const sandSize = (age: number, thrown: number, drag: number): number => SAND_SIZE + SAND_SPREAD * thrown * (drag < Infinity ? drag * (1 - Math.exp(-age / drag)) : age);

/** How many steps go between two looks at the ground under a parcel (they take turns). */
const LOOK_EVERY = 8;
const _g = {} as Ground, _u: Vec3 = [0, 0, 0], _air: Vec3 = [0, 0, 0], _grain: Grain = { d: 0, rho: 0, albedo: [0, 0, 0] };
/** Moves the sand on by dt, lets go of what has gone into the ground, and fills what is drawn. */
export function stepSand(s: Sand, st: Stage, kind: SandKind, a: DustAir, dt: number, wind?: Wind): void {
  let n = 0;
  const blows = !!wind && wind.speed > 0 && a.density > 0;
  s.steps++;
  _grain.rho = kind.rho;
  for (let k = 0; k < s.parcels; k++) {
    const o = k * 6, age = s.age[k]! + dt;
    _grain.d = s.d[k]!;
    if (a.density > 0) {
      const w = WAKE * Math.exp(-age / WAKE_TIME);
      _u[0] = s.wake[k * 3]! * w; _u[1] = s.wake[k * 3 + 1]! * w + RISE * Math.exp(-age / RISE_TIME); _u[2] = s.wake[k * 3 + 2]! * w;
      if (blows) { windAt(wind, s.p[o]!, s.p[o + 2]!, s.p[o + 1]! - s.floor[k]!, _air); _u[0] += _air[0]; _u[2] += _air[2]; }
    }
    if (dt > 0) moveGrain(s.p, o, _grain, a, _u, dt);
    if ((k + s.steps) % LOOK_EVERY === 0) s.floor[k] = groundAt(st, s.p[o]!, s.p[o + 2]!, -1, _g).h;
    const sigma = sandSize(age, s.thrown[k]!, dragTime(_grain, a, s.thrown[k]!));
    // (it sinks out of sight before it goes: the shader fades a puff out toward the ground)
    if (age > SAND_LIFE || (s.p[o + 4]! < 0 && s.p[o + 1]! < s.floor[k]! - sigma)) {
      const l = --s.parcels;
      s.p.copyWithin(o, l * 6, l * 6 + 6); s.wake.copyWithin(k * 3, l * 3, l * 3 + 3);
      s.mass[k] = s.mass[l]!; s.d[k] = s.d[l]!; s.age[k] = s.age[l]!; s.thrown[k] = s.thrown[l]!; s.floor[k] = s.floor[l]!; s.turn[k] = s.turn[l]!;
      k--;
      continue;
    }
    s.age[k] = age;
    const q = n * 4;
    s.draw[q] = s.p[o]!; s.draw[q + 1] = s.p[o + 1]!; s.draw[q + 2] = s.p[o + 2]!; s.draw[q + 3] = 3 * sigma;
    s.tau[n] = puffDepth(_grain, s.mass[k]!, sigma);
    s.more[q] = s.floor[k]!; s.more[q + 1] = 0; s.more[q + 2] = 0; s.more[q + 3] = s.turn[k]!;
    n++;
  }
  s.drawn = n;
}
