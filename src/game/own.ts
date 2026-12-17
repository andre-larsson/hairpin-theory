// A stage of the driver's own: a course made from a few numbers that the driver sets, as the stage of the day is made
// from a date (daily.ts). The surface, the length and the layout (a seed) are the driver's; the corners, the width,
// the hills, the crests, what more is in the road, the forest and the villages are each a few steps, whose numbers are
// those of the open courses (stage.ts: STAGES, ROAD_STAGES) at the middle step and chosen beyond them. Every
// combination is a course of its own, with a best time of its own. Nothing here needs a browser.

import { SURFACE_NAMES, zonesOf, type RoadDef, type StageDef, type Surface, type ZoneDef } from '../sim/stage.ts';
import { clamp } from '../sim/util.ts';

/** What the driver sets. corners: −2 (the fastest) to 2 (the tightest).  width: −1 narrow, 1 wide.  hills: −1 flat,
 *  1 hilly.  crests: −1 none, 1 many.  extras: 0 nothing more in the road, 1 some, 2 much (dips, bumps, narrow places,
 *  bridges, junctions, corners to cut and not to, and on a hilly stage drops).  trees: 0 a forest, 1 sparse, 2 open
 *  land.  villages: 0 the forest all along, 1 the land in zones (stage.ts: zonesOf) of forest, fields, moor and
 *  villages, one village at least. Each 0 is an ordinary stage's. */
export interface Track { surface: Surface; km: number; layout: number; corners: number; width: number; hills: number; crests: number; extras: number; trees: number; villages: number }
/** The steps of a track, in the address's keys: the least and the most of each. */
export const TRACK_STEPS = { corners: [-2, 2], width: [-1, 1], hills: [-1, 1], crests: [-1, 1], extras: [0, 2], trees: [0, 2], villages: [0, 1] } as const;
export const TRACK_STEP_KEYS = Object.keys(TRACK_STEPS) as (keyof typeof TRACK_STEPS)[];
/** The length, km (the shortest holds a few corners; the longest is the mountain stage's and a fifth), and the
 *  layouts, which are seeds. */
export const TRACK_KM: readonly [least: number, most: number] = [1.5, 12], TRACK_LAYOUTS = 9999;
export const FIRST_TRACK: Track = Object.freeze({ surface: 'gravel', km: 5, layout: 1, corners: 0, width: 0, hills: 0, crests: 0, extras: 0, trees: 0, villages: 0 });

/** A track with every number in its range: the length to a tenth of a kilometre, the rest whole. */
export function trackOf(t: Track): Track {
  const steps = Object.fromEntries(TRACK_STEP_KEYS.map(k => [k, clamp(Math.round(t[k]) || 0, TRACK_STEPS[k][0], TRACK_STEPS[k][1])])) as Pick<Track, keyof typeof TRACK_STEPS>;
  return { surface: t.surface, km: clamp(Math.round(t.km * 10) / 10 || FIRST_TRACK.km, TRACK_KM[0], TRACK_KM[1]), layout: clamp(Math.round(t.layout) || 1, 1, TRACK_LAYOUTS), ...steps };
}

// The corner grades' weights, hairpin to fastest, and the longest straight, m. The three in the middle are frost-line's,
// north-cut's and ridge-road's; the ends are chosen.
const CORNERS: readonly { sev: number[]; straight: number }[] = [
  { sev: [0.05, 0.2, 0.8, 1.8, 3, 3.4, 3], straight: 260 },
  { sev: [0.15, 0.5, 1.4, 2.6, 3.2, 3, 2.4], straight: 210 },
  { sev: [0.5, 1, 2.2, 3, 3, 2.4, 1.6], straight: 150 },
  { sev: [1.3, 1.6, 2.6, 3, 2.4, 1.6, 1], straight: 120 },
  { sev: [2.2, 2.4, 3, 2.6, 1.6, 0.8, 0.4], straight: 80 },
];
// The road's half-width, m: north-cut's in the middle; the others chosen.
const WIDTH = [2.6, 3.1, 3.8];
// The land: flat (as the dune corridor's was until 2026-12-17), north-cut's, ridge-road's with its climb.
const HILLS = [
  { relief: 4, A1: 3, L1: 600, A2: 1.2, L2: 110, climb: 0 },
  { relief: 13, A1: 16, L1: 520, A2: 2.2, L2: 95, climb: 0 },
  { relief: 22, A1: 24, L1: 640, A2: 2, L2: 120, climb: 0.012 },
];
// Crests in 6 km (north-cut has 6 in 6.4 km), and the forest: north-cut's, half of it with more rocks, and open land.
const CRESTS = [0, 3, 6];
const TREES = [{ trees: 1, birch: 0.3, rocks: 1 }, { trees: 0.5, birch: 0.15, rocks: 1.5 }, { trees: 0, birch: 0, rocks: 2 }];
// More in the road, in 5.6 km: mill-race's at 2, about half of it at 1; drops only where there are hills.
const EXTRAS: readonly (RoadDef | null)[] = [null, { dips: 2, bumps: 2, narrows: 1, bridges: 1, junctions: 2, drops: 2, cuts: 0.2 }, { dips: 4, bumps: 3, narrows: 2, bridges: 3, junctions: 3, drops: 5, cuts: 0.35 }];

/** The zones of a stage with villages: as its seed draws them, and where they have no village, one of 350 m from its
 *  middle, the land after it as it was. */
function settled(def: StageDef): ZoneDef[] {
  const z = zonesOf(def);
  if (z.some(q => q.kind === 'village')) return z;
  const at = 0.5, end = Math.min(0.95, at + 0.35 / def.km), after = [...z].reverse().find(q => q.at <= end)!;
  return [...z.filter(q => q.at < at), { at, kind: 'village' }, { at: end, kind: after.kind }, ...z.filter(q => q.at > end)];
}

/** The course of a track. Its id holds every number, so that a best time is kept for each. */
export function ownStage(track: Track): StageDef {
  const t = trackOf(track), c = CORNERS[t.corners + 2]!, x = EXTRAS[t.extras], per = (n: number | undefined, km: number): number => Math.round((n ?? 0) * t.km / km);
  const road: RoadDef | undefined = x ? {
    dips: per(x.dips, 5.6), bumps: per(x.bumps, 5.6), narrows: per(x.narrows, 5.6), bridges: per(x.bridges, 5.6), junctions: per(x.junctions, 5.6), drops: t.hills > 0 ? per(x.drops, 5.6) : 0, cuts: x.cuts!,
  } : undefined;
  const def: StageDef = {
    id: `own-${t.surface}-${t.km}-${t.layout}-${TRACK_STEP_KEYS.map(k => t[k]).join('.')}`, name: 'OWN STAGE', surface: t.surface, label: SURFACE_NAMES[t.surface],
    // a seed past the days' (daily.ts: seedOf), within what buildStage's seeds take (def.seed * 1000 + attempt, in 32 bits)
    km: t.km, seed: 1_000_000 + t.layout, hw: WIDTH[t.width + 1]!,
    ...HILLS[t.hills + 1]!, sev: c.sev.slice(), straight: c.straight, crests: per(CRESTS[t.crests + 1]!, 6), ...TREES[t.trees]!,
    ...(road ? { road } : {}),
  };
  def.zones = t.villages ? settled(def) : [{ at: 0, kind: 'forest' }];
  return def;
}
