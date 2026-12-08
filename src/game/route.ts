// A stage's route as a small map: the road's middle from the start line to the finish seen from above, the splits on
// it, where its ground changes, and its height along it, with the metres it climbs and descends. Numbers only;
// src/ui/route.ts draws it.

import { DS, type Road, type Surface } from '../sim/stage.ts';

export interface Route {
  /** The road's middle from the start line to the finish, seen from above with north (−z) up, fitted into a square
   *  of side 1 with its shape kept: x, y pairs, y down. The samples are evenly spaced along the road. */
  line: Float32Array;
  start: [number, number]; finish: [number, number];
  /** The splits' places on it. */
  splits: [number, number][];
  /** Metres climbed and descended from the start line to the finish. */
  up: number; down: number;
  /** The road's height along it, from the start line to the finish, fitted into 0 (lowest) to 1 (highest): one for
   *  each sample of `line`. */
  profile: Float32Array;
  /** The metres that the square's side stands for. */
  scale: number;
  /** How far the line reaches across and down in the square: the larger is 1, and the line is centred in the other. */
  size: [number, number];
  /** The road's direction at each split, as an x, y pair of length 1: a tick across the line is drawn square to it. */
  splitDirs: [number, number][];
  /** Where the road's ground changes (stage.ts: RoadDef.change), as a share of the way from the start line to the
   *  finish, and the ground past it; null where it does not change. */
  change: { at: number; surface: Surface } | null;
  /** Metres between the lowest and the highest point of the road from the start line to the finish. */
  rise: number;
}

/** Metres of road between two samples of the map, at most. The tightest hairpin, 15.5 m round (stage.ts: CORNER,
 *  LACET_R), has about ten samples round its half turn, and the chord between two of them passes 0.2 m inside the
 *  road: less than a tenth of a pixel when a stage a kilometre across is drawn 20rem wide. Chosen. */
export const ROUTE_STEP = 5;
/** Where the race takes its splits, as shares of the way from the start line to the finish (race.ts: run). */
export const SPLIT_SHARES: readonly number[] = [1 / 3, 2 / 3];
/** The metres of height that the profile's full height stands for at the least: a road that rises less fills less
 *  of it, so a flat stage looks flat beside a hilly one. Above it the profile fills its height. Chosen: a little more
 *  than the open stages rise (16 to 23 m), less than the stages that climb (96 m and more). */
export const PROFILE_LEAST = 40;

/** The length of a scale bar on a map `across` m wide: the longest of 1, 2 or 5 times a power of ten that is no more
 *  than a fifth of the width. */
export function scaleBar(across: number): number {
  const most = across / 5, ten = 10 ** Math.floor(Math.log10(most));
  return [5, 2, 1].map(k => k * ten).find(m => m <= most) ?? ten;
}

/** The route of a stage's road (stage.ts: buildStage gives it, without the land a whole stage has), in `samples`
 *  samples, by default one every ROUTE_STEP m or less. */
export function routeOf(road: Road, samples = Math.ceil((road.finishS - road.startS) / ROUTE_STEP) + 1): Route {
  const { startS, finishS, px, py, pz, tx, tz } = road, len = finishS - startS, count = Math.max(2, Math.round(samples));
  // a number of the road at s m along it, between the two samples round it
  const at = (a: Float32Array, s: number): number => {
    const f = s / DS, i = Math.min(Math.max(Math.floor(f), 0), road.n - 2), t = f - i;
    return a[i]! + (a[i + 1]! - a[i]!) * t;
  };
  const sOf = (k: number): number => startS + len * k / (count - 1);
  const xs = new Float64Array(count), zs = new Float64Array(count), ys = new Float64Array(count);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < count; k++) {
    const s = sOf(k), x = at(px, s), z = at(pz, s), y = at(py, s);
    xs[k] = x; zs[k] = z; ys[k] = y;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const size = Math.max(x1 - x0, z1 - z0) || 1, ox = (size - (x1 - x0)) / 2, oz = (size - (z1 - z0)) / 2;
  const place = (x: number, z: number): [number, number] => [(x - x0 + ox) / size, (z - z0 + oz) / size];
  const line = new Float32Array(count * 2), profile = new Float32Array(count);
  for (let k = 0; k < count; k++) { line.set(place(xs[k]!, zs[k]!), k * 2); profile[k] = (ys[k]! - y0) / (y1 - y0 || 1); }

  // climbed and descended: every sample of the road between the lines, and the lines themselves
  let up = 0, down = 0, last = at(py, startS);
  const climb = (y: number): void => { const d = y - last; if (d > 0) up += d; else down -= d; last = y; };
  for (let i = Math.floor(startS / DS) + 1; i * DS < finishS; i++) climb(py[i]!);
  climb(at(py, finishS));

  const splits = SPLIT_SHARES.map(share => startS + len * share);
  const change = road.parts?.change;
  return {
    line, start: place(xs[0]!, zs[0]!), finish: place(xs[count - 1]!, zs[count - 1]!),
    splits: splits.map(s => place(at(px, s), at(pz, s))),
    splitDirs: splits.map(s => { const x = at(tx, s), y = at(tz, s), l = Math.hypot(x, y) || 1; return [x / l, y / l]; }),
    up, down, profile, scale: size, size: [(x1 - x0) / size, (z1 - z0) / size],
    change: change ? { at: Math.min(Math.max((change.s - startS) / len, 0), 1), surface: change.surface } : null,
    rise: y1 - y0,
  };
}
