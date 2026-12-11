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

// ---- the route as it is drawn (src/ui/route.ts makes the elements) ----

export type Point = [number, number];
/** The map is at most as tall as it is wide: a route that runs north and south is drawn narrow in a square. A route
 *  that runs east and west keeps a strip of this share of the width, so that its marks fit. */
export const TALLEST = 1, FLATTEST = 0.2;
/** The map's own units: its width is 100 of them, with `pad` round the road for the marks. The marks, in them: the
 *  start's radius, the side of one square of the finish's chequer and half a split's tick. Chosen by eye. */
export const MAP = { pad: 4, start: 1.5, chequer: 1.6, tick: 2.4 };

export interface RouteDrawing {
  /** The map's box in its units, the pad round it: x, y, width, height. */
  box: [number, number, number, number];
  /** The road, and its part on the other ground from where the ground changes (empty with one ground). */
  road: Point[]; other: Point[];
  /** Each split's tick across the road, end to end; the finish and the start. */
  splits: [Point, Point][]; finish: Point; start: Point;
  /** The scale: a bar of a round length, m, and its share of the map's whole width. */
  bar: { metres: number; share: number };
  /** The road's height along it in a box 100 wide and 10 tall, 10 the foot: the whole, and its two parts. */
  top: Point[]; topFirst: Point[]; topOther: Point[];
}

/** The points before a place `cut` samples along them and the points from there on, the place itself in both; for no
 *  place (below 0), all of them and none. */
export function splitAt(p: Point[], cut: number): [Point[], Point[]] {
  if (cut < 0 || p.length < 2) return [p, []];
  const i = Math.min(Math.floor(cut), p.length - 2), t = cut - i, a = p[i]!, b = p[i + 1]!;
  const there: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [[...p.slice(0, i + 1), there], [there, ...p.slice(i + 1)]];
}

/** Where everything of a route is drawn. */
export function routeDrawing(route: Route): RouteDrawing {
  const { pad, tick } = MAP, [w, h] = route.size, across = Math.max(w, h / TALLEST) || 1, down = Math.max(h, across * FLATTEST);
  // from the square's units to the map's: the route in the middle of a box `across` wide and `down` tall
  const k = 100 / across, x0 = 0.5 - across / 2, y0 = 0.5 - down / 2;
  const onMap = ([u, v]: Point): Point => [(u - x0) * k, (v - y0) * k];
  const count = route.line.length / 2, cut = route.change ? route.change.at * (count - 1) : -1;
  const all: Point[] = [];
  for (let i = 0; i < count; i++) all.push(onMap([route.line[i * 2]!, route.line[i * 2 + 1]!]));
  const [road, other] = splitAt(all, cut);
  const splits = route.splits.map((p, i): [Point, Point] => {
    const [dx, dy] = route.splitDirs[i] ?? [1, 0], [x, y] = onMap(p);
    return [[x - dy * tick, y + dx * tick], [x + dy * tick, y - dx * tick]];
  });
  const wide = route.scale * across * (100 + 2 * pad) / 100, metres = scaleBar(wide);
  // the height: a flat road fills little of it (PROFILE_LEAST)
  const fill = Math.min(1, route.rise / PROFILE_LEAST), top: Point[] = [];
  for (let i = 0; i < count; i++) top.push([i / (count - 1) * 100, 10 - route.profile[i]! * fill * 9.5]);
  const [topFirst, topOther] = splitAt(top, cut);
  return { box: [-pad, -pad, 100 + 2 * pad, down * k + 2 * pad], road, other, splits, finish: onMap(route.finish), start: onMap(route.start), bar: { metres, share: metres / wide }, top, topFirst, topOther };
}

// ---- the road unrolled into a strip that runs up, for the HUD (src/ui/hud.ts, drawn by src/ui/readout.ts) ----

/** Samples of the strip, evenly along the road: one every 50 m of a 10 km stage, every 11 m of a 2.2 km one. Chosen,
 *  and measured against 4001 on every course both ways: the line is at most 0.13 of the strip's units off (ridge-road),
 *  under a pixel on the HUD, where the strip is 20rem tall, 480 px at the most. */
export const STRIP_SAMPLES = 201;
/** How far the strip may reach to either side of its middle, in its own units, 100 of which are its height. A road
 *  that wanders further from the straight line between its ends is drawn narrower across than along. Chosen by eye:
 *  drawn at one scale, the courses on Earth's land would reach 3.6 (ridge-road) to 16 (mill-race) to a side, and
 *  crater-rim on the Moon's 29, so most are drawn narrower. */
export const STRIP_WANDER = 5;
/** Its box, in its units: the strip with room round it for the marks (the finish's chequer, the car). */
export const STRIP_BOX: readonly [number, number, number, number] = [-STRIP_WANDER - 3, -3, 2 * STRIP_WANDER + 6, 106];

export interface Strip {
  /** The road from the start line (y 100, the foot) to the finish (y 0, the top), evenly along it, and across it how
   *  far it lies to the right (+x) or the left of the straight line from the start line to the finish: at the scale
   *  it has along, or less, so that it keeps within STRIP_WANDER. */
  line: Point[];
  /** The splits' places on it. */
  splits: Point[];
  /** Metres from the start line to the finish. */
  length: number;
}

/** A stage's road unrolled into a strip. North up stands in for the line between the ends where they meet. */
export function stripOf(road: Road, samples = STRIP_SAMPLES): Strip {
  const r = routeOf(road, samples), n = r.line.length / 2, length = road.finishS - road.startS;
  const [sx, sy] = r.start, chord = Math.hypot(r.finish[0] - sx, r.finish[1] - sy) * r.scale;
  // the way from the start line to the finish, with y down: its right is (−uy, ux), east when it runs north
  const [ux, uy] = chord >= 1 ? [(r.finish[0] - sx) / chord * r.scale, (r.finish[1] - sy) / chord * r.scale] : [0, -1];
  const off: number[] = [];
  for (let k = 0; k < n; k++) off.push(((r.line[k * 2]! - sx) * -uy + (r.line[k * 2 + 1]! - sy) * ux) * r.scale);
  const most = Math.max(...off.map(Math.abs)), across = Math.min(100 / length, most > 0 ? STRIP_WANDER / most : Infinity);
  const line = off.map((o, k): Point => [o * across, 100 - 100 * k / (n - 1)]);
  const strip: Strip = { line, splits: [], length };
  strip.splits = SPLIT_SHARES.map(share => stripAt(strip, share));
  return strip;
}

/** The place on a strip `share` of the way from the start line to the finish, between the two samples round it. */
export function stripAt(strip: Strip, share: number): Point {
  const { line } = strip, f = Math.min(Math.max(share, 0), 1) * (line.length - 1), i = Math.min(Math.floor(f), line.length - 2), t = f - i;
  const a = line[i]!, b = line[i + 1]!;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
