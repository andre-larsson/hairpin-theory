// The stage of the day: a course drawn from the day's date, the same for everyone on that day (the page takes the day
// in UTC and writes it into the address, so a link names the same stage on any day). The road's numbers are drawn
// from the ranges of the open courses (stage.ts: STAGES, ROAD_STAGES; the mountain stage's 10 km and its 7% descent
// left out), and so are the parts and the surface map; the stack of hairpins' ranges about switchbacks' own, how often
// each thing comes and the names are chosen. A surface map and a change of surface are never drawn together
// (buildStage refuses them). Nothing here needs a browser.

import { SURFACE_NAMES, type PatchDef, type RoadDef, type StageDef, type Surface } from '../sim/stage.ts';
import { rng } from '../sim/util.ts';

/** A day as the address writes it: YYYY-MM-DD. */
export const DAY = /^\d{4}-\d{2}-\d{2}$/;

const FIRST = ['BIRCH', 'STONE', 'RAVEN', 'MOSS', 'IRON', 'PINE', 'RIVER', 'HIGH', 'COLD', 'GREY', 'LONG', 'BLACK', 'WOLF', 'ASH', 'LARCH', 'HAWK'];
const SECOND = ['GATE', 'RIDGE', 'HOLLOW', 'CUT', 'BEND', 'PASS', 'MOOR', 'FELL', 'WOOD', 'RUN', 'MILL', 'FORD', 'CROSS', 'EDGE', 'SPUR', 'HEATH'];
// the corner grades' weights, hairpin to fastest: the least and the most of the open courses'
const SEV_LOW = [0.15, 0.5, 1.4, 2.4, 1.8, 1.1, 0.5], SEV_HIGH = [1.6, 1.6, 2.6, 3, 3.2, 3, 2.4];

/** The seed of a day: its digits, as a number of 8 digits taken into the range that buildStage's seeds take
 *  (def.seed * 1000 + attempt, within 32 bits). */
const seedOf = (day: string): number => 1000 + Number(day.replace(/-/g, '')) % 997_000;

export function dayStage(day: string): StageDef {
  if (!DAY.test(day)) throw new RangeError('not a day: ' + day);
  const seed = seedOf(day), R = rng(seed * 7 + 3), pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)]!;
  const range = (a: number, b: number): number => a + (b - a) * R(), whole = (a: number, b: number): number => Math.floor(range(a, b + 1));
  const surface: Surface = R() < 0.45 ? 'gravel' : R() < 0.64 ? 'tarmac' : 'snow';
  const name = pick(FIRST) + ' ' + pick(SECOND);
  const relief = range(9, 22), hilly = relief > 15;
  // more in the road on two days in five; a stack of hairpins on a hilly one, now and then
  const road: RoadDef | undefined = R() < 0.4 ? {
    dips: whole(0, 4), bumps: whole(0, 3), narrows: whole(0, 2), bridges: whole(0, 3), junctions: whole(0, 3), drops: hilly ? whole(0, 5) : 0, cuts: range(0, 0.35),
    ...(hilly && R() < 0.35 ? { lacets: { at: range(0.2, 0.6), hairpins: whole(4, 8), leg: range(45, 60), grade: range(0.06, 0.09) } } : {}),
  } : undefined;
  // a surface map on a day in four: ice and damp on tarmac, loose stones and ruts beside a gravel road's line
  const patches: PatchDef | undefined = R() < 0.25 && surface !== 'snow'
    ? surface === 'tarmac' ? { ice: R() < 0.5 ? range(0.02, 0.05) : 0, damp: range(0, 0.15) } : { loose: range(0.3, 0.7), ruts: R() < 0.5 ? range(0, 0.04) : 0 }
    : undefined;
  // and where there is none, now and then a road whose tarmac gives way to gravel
  const change = !patches && surface === 'tarmac' && R() < 0.2 ? { at: range(0.4, 0.7), surface: 'gravel' as const } : undefined;
  const roadWith = change ? { ...road, change } : road;
  return {
    id: 'day-' + day, name, surface, label: change ? `${SURFACE_NAMES[surface]} AND ${SURFACE_NAMES[change.surface]}` : SURFACE_NAMES[surface],
    km: Math.round(range(5.1, 7.2) * 10) / 10, seed, hw: range(2.9, 3.3),
    relief, A1: range(10, 24), L1: range(500, 640), A2: range(1.6, 2.2), L2: range(95, 120), climb: R() < 0.3 ? range(0, 0.012) : 0,
    sev: SEV_LOW.map((a, k) => range(a, SEV_HIGH[k]!)), straight: range(110, 210), crests: whole(1, 6),
    trees: range(0.5, 1), birch: range(0.05, 0.35), rocks: range(0.5, 2.6),
    ...(patches ? { patches } : {}), ...(roadWith ? { road: roadWith } : {}),
  };
}

/** The day of a date, in UTC, as the address writes it. */
export const dayOf = (d: Date): string => d.toISOString().slice(0, 10);
