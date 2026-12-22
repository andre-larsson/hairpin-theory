// The wind over a stage: how the air moves at a place and a time, as a mean wind with gusts that travel along with it.
// It is a function of the place and the time alone, with nothing drawn as it runs, so that a replay has the wind that
// the run had without recording it. Since 2026-12-22 the picture reads it (the dust, the rain, the trees, the snow and
// sand that stream over the ground, the dust devils of Mars, the clouds), and the sound (audio/mix.ts), and it pushes
// the car (physics.ts: Options.wind). On a test track and in the driving school the air is still, as it is
// chosen to be for a measurement.
//
// How strong: a mean at 10 m over the ground for each world and weather (`meanWind`). How it rises from the ground:
// by the logarithm of the height over the ground's roughness length, as a neutral wind does (`share`). The gusts are
// carried by the mean wind and do not change on the way (Taylor's frozen turbulence): three waves of GUST_WAVES, whose
// fronts lie a little across the wind. Trees do not shelter what stands behind them: left out.

import type { Environment } from './environment.ts';
import type { Stage, StageDef } from './stage.ts';
import { rng, smooth, type Vec3 } from './util.ts';

export interface Wind {
  /** Where it blows to, along x and z, and its mean speed 10 m over the ground, m/s. */
  readonly to: readonly [number, number]; readonly speed: number;
  /** The ground's roughness length, m. */
  readonly rough: number;
  /** The wind at 10 m, m/s, over which what lies loose on the ground blows along it; Infinity where nothing does. */
  readonly lift: number;
  /** How hard it presses, as a share of what the same wind does in Earth's air: the density over Earth's. */
  readonly density: number;
  /** The gusts' phases at the time set (windTime), rad, and that time, s. */
  readonly phase: Float64Array; time: number;
}

/** The mean wind 10 m over the ground, m/s. None in no air. Under a dome the fans that keep its air moving: 1 (chosen).
 *  - Earth: 4 on a clear day, 8 in the rain and 1 in fog, which forms in calm air; 7 on the snow stages, so that its
 *    gusts lift dry snow (`SNOW_LIFTS`) and its lulls do not. All chosen.
 *  - Mars: 5 (chosen: InSight measured from 0 to 7.5 m/s and Perseverance from 0 to 12.1, as a search's summary has them,
 *    2026-12-22), and 15 in a storm, whose strongest gusts here are then the 22 m/s that Perseverance measured in one,
 *    the strongest measured on Mars (the same summary).
 *  - Titan: 0.6. ESA has 0.3 to 1 m/s at the ground from Huygens (a search's summary of its science highlights).
 *  - LHS 1140 b: 9. Nothing is known of it: chosen, so that its gusts lift snow under its gravity. */
export function meanWind(env: Environment, surface: string, dome: boolean): number {
  if (!(env.airDensity > 0)) return 0;
  if (dome) return 1;
  const weather = env.conditions?.weather;
  switch (env.id.split('-')[0]) {
    case 'mars': return weather === 'dust' ? 15 : 5;
    case 'titan': return 0.6;
    case 'lhs1140b': return 9;
    default: return weather === 'rain' ? 8 : weather === 'fog' ? 1 : surface === 'snow' ? 7 : 4;
  }
}

/** The mean wind of a stage, m/s, 10 m over its ground: none on a test track or a course of the driving school. */
export const stageWind = (def: StageDef, env: Environment, dome = !!def.dome): number => def.test || def.calm ? 0 : meanWind(env, def.surface, dome);

/** The wind that lifts dry snow on Earth, m/s: 7.7, from Li and Pomeroy (1997) on the Canadian prairies, as a preprint
 *  in HESS (2021) quotes it by a search's summary; that it is the wind at 10 m is from memory. And dry sand: 6 (from
 *  memory, about what loose sand on a beach takes). */
export const SNOW_LIFTS = 7.7, SAND_LIFTS = 6;
/** On Mars sand that moves is kept moving, by the grains that land, by a wind of a tenth of what starts it (Kok 2010,
 *  from memory), and is seen to move in winds that by the law below should not lift it: this share of the law, chosen, so
 *  that it streams in a storm and lies still on a clear day. */
export const MARS_KEEPS = 0.4;
/** The wind at 10 m that sets the loose stuff of a stage moving. The air's push on a grain goes as ρ U², and the grain's
 *  weight as g: so the wind that lifts it goes as √(g / ρ) (Bagnold's law, for the same grains). */
export function liftWind(env: Environment, snow: boolean): number {
  if (!(env.airDensity > 0)) return Infinity;
  const law = (snow ? SNOW_LIFTS : SAND_LIFTS) * Math.sqrt(env.gravity / 9.81 / (env.airDensity / 1.2));
  return env.id.split('-')[0] === 'mars' ? MARS_KEEPS * law : law;
}

/** The roughness length of the ground, m: snow 0.003, open land 0.03 (tables of it, by a search's summary: snow 0.001 to
 *  0.005, grass 0.01 to 0.05). */
const ROUGH = { snow: 0.003, land: 0.03 } as const;
/** How far a gust goes over the mean wind and a lull under it, as a share of it, at the most (chosen), and how far to
 *  the side. */
export const GUST = 0.45, SIDE = 0.2;
/** The gusts' waves: how long each is along the wind, m, how much its front lies across it (the wave's number across, as
 *  a share of that along), and its part of the whole. The parts are 1 together. Chosen. */
export const GUST_WAVES: readonly (readonly [length: number, across: number, part: number])[] = [[170, 0.35, 0.5], [67, -0.6, 0.3], [23, 0.8, 0.2]];

/** The wind of a stage in its world and weather: the way it blows is drawn from the stage's seed, so that a stage has its
 *  own on every world. */
export function windOf(st: Stage, env: Environment): Wind {
  const dome = !!st.dome, snow = st.def.surface === 'snow' || !!st.land.looseSnow, turn = rng(st.def.seed * 71 + 9)() * 2 * Math.PI, speed = stageWind(st.def, env, dome);
  const w: Wind = {
    to: [Math.sin(turn), Math.cos(turn)], speed, rough: snow ? ROUGH.snow : ROUGH.land, density: env.airDensity / 1.2, phase: new Float64Array(3), time: 0,
    // (under a dome nothing blows; on Earth the gravel roads are of stones and damp earth, and the fields grow)
    lift: dome || (env.land.plants && !snow) ? Infinity : liftWind(env, snow),
  };
  return windTime(w, 0);
}
/** Sets the time, s. */
export function windTime(w: Wind, t: number): Wind {
  w.time = t;
  GUST_WAVES.forEach(([length], i) => { w.phase[i] = -(2 * Math.PI) * (w.speed * t / length % 1); });
  return w;
}

/** The share of the wind at 10 m that blows `h` m over the ground: ln((h + z₀) / z₀) over its value at 10 m, 0 at the
 *  ground itself. */
export const share = (w: Wind, h: number): number => Math.log((Math.max(h, 0) + w.rough) / w.rough) / Math.log((10 + w.rough) / w.rough);

/** Over what share of the wind that lifts it the loose stuff begins to stream, and where it streams at its fullest (chosen:
 *  the wind that lifts it is not one number for every grain). */
export const STREAMS: readonly [from: number, all: number] = [0.9, 1.4];

/** The height over the ground at which the wind meets a car, m: the middle of its side (1.3 m high). */
export const BODY_HIGH = 0.65;

const _s = [0, 0, 0];
function waves(w: Wind, x: number, z: number): void {
  const along = x * w.to[0] + z * w.to[1], over = x * w.to[1] - z * w.to[0];
  for (let i = 0; i < 3; i++) { const [length, across] = GUST_WAVES[i]!; _s[i] = Math.sin(2 * Math.PI / length * (along + across * over) + w.phase[i]!); }
}
/** The gust at a place, −1 to 1: the wind there is its mean times 1 + GUST of it. */
export function gustAt(w: Wind, x: number, z: number): number {
  waves(w, x, z);
  return GUST_WAVES[0]![2] * _s[0]! + GUST_WAVES[1]![2] * _s[1]! + GUST_WAVES[2]![2] * _s[2]!;
}
/** How much streams along the ground at a place, 0 to 1: what the picture draws (render/gl.ts: streaks) and the sound hisses
 *  by. */
export const streaming = (w: Wind, x: number, z: number): number =>
  smooth(STREAMS[0], STREAMS[1], w.speed * (1 + GUST * gustAt(w, x, z)) / w.lift);
/** The air's velocity at a place `h` m over the ground, m/s, into `out`. */
export function windAt(w: Wind, x: number, z: number, h: number, out: Vec3): Vec3 {
  if (!(w.speed > 0)) { out[0] = out[1] = out[2] = 0; return out; }
  const u = w.speed * share(w, h), on = u * (1 + GUST * gustAt(w, x, z)), side = u * SIDE * 0.5 * (_s[1]! - _s[2]!);
  out[0] = w.to[0] * on + w.to[1] * side; out[1] = 0; out[2] = w.to[1] * on - w.to[0] * side;
  return out;
}
