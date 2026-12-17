// The rivals: drivers with a character, whose times are worked out and not driven, as the determinism findings ask.
// A rival drives the pace (pace.ts) of the car that the driver chose, at their own share of it: a base, a factor for
// the surface of the stage on its world's land and one for the world, and mistakes, each costing some seconds, and a
// chance of retiring, drawn from a stream of numbers of their own, seeded by the stage, the world (in its weather and
// at its hour) and the rival's name. So a
// rival's times on a stage are the same whatever the driver does, and a rival added leaves the others as they were.
// Every number here is chosen.

import type { Environment } from '../sim/environment.ts';
import { paceTime, type Pace } from '../sim/pace.ts';
import type { Stage, Surface } from '../sim/stage.ts';
import type { Standing } from './race.ts';
import { rng } from '../sim/util.ts';

/** A rival's time is the pace's time times PAR times their factors: the pace is a fast line driven cleanly. */
export const PAR = 1.12;

export interface Rival {
  name: string;
  /** Their speed: a factor of the pace's time at PAR (below 1, faster). */
  base: number;
  /** On each surface, a factor of that. */
  surface: Record<Surface, number>;
  /** On a world, a factor of that: by the world's id, 1 where there is none. */
  world: Readonly<Record<string, number>>;
  /** How many mistakes they make in a kilometre, on the average. */
  risk: number;
}

export const RIVALS: readonly Rival[] = [
  // the fastest, on gravel most, a little less at home on tarmac: clean, he beats the autopilot at 0.9 of the pace
  { name: 'E. HALLGREN', base: 0.95, surface: { gravel: 0.98, snow: 1.0, tarmac: 1.02 }, world: {}, risk: 0.08 },
  // at home on snow
  { name: 'M. VIRTASALO', base: 1.02, surface: { gravel: 1.0, snow: 0.95, tarmac: 1.04 }, world: {}, risk: 0.06 },
  // a tarmac driver
  { name: 'P. DUNMORE', base: 1.07, surface: { gravel: 1.03, snow: 1.05, tarmac: 0.95 }, world: {}, risk: 0.07 },
  // as fast as anyone when it goes right, and it often does not
  { name: 'R. CASTELLAN', base: 1.06, surface: { gravel: 1.0, snow: 1.0, tarmac: 1.0 }, world: {}, risk: 0.3 },
  // happiest where the car is light: the low gravity of the Moon, Mars and Titan
  { name: 'L. AKERVIK', base: 1.18, surface: { gravel: 1.0, snow: 1.0, tarmac: 1.0 }, world: { moon: 0.92, mars: 0.95, titan: 0.92 }, risk: 0.05 },
  // slow and sure
  { name: 'D. FORSMARK', base: 1.26, surface: { gravel: 1.0, snow: 0.98, tarmac: 1.02 }, world: { lhs1140b: 0.96 }, risk: 0.02 },
  { name: 'T. KALLIOMAA', base: 1.36, surface: { gravel: 0.99, snow: 1.02, tarmac: 1.0 }, world: {}, risk: 0.15 },
  // From here on, slower than the autopilot at 0.9 of the pace (about 1.14 of its time) and than a driver with keys on
  // a clean run (1.16 to 1.31): for an average driver to beat, as the user asked after the playtest of 2026-12-09
  // (docs/PLAN.md, 7). A driver with keys who is put back on the road five times took 1.81 of the pace on north-cut.
  // a club driver: steady
  { name: 'S. BRANDT', base: 1.43, surface: { gravel: 1.0, snow: 1.02, tarmac: 0.98 }, world: {}, risk: 0.05 },
  // at home on tarmac, less so on the loose
  { name: 'A. MORLEY', base: 1.52, surface: { gravel: 1.04, snow: 1.06, tarmac: 0.95 }, world: {}, risk: 0.1 },
  // careful on snow and on every other world
  { name: 'N. ILVES', base: 1.61, surface: { gravel: 1.0, snow: 1.08, tarmac: 1.0 }, world: { moon: 1.05, mars: 1.05, titan: 1.05, lhs1140b: 1.05 }, risk: 0.06 },
  // a first season: quick in places, and often off the road
  { name: 'C. OKAFOR', base: 1.74, surface: { gravel: 1.0, snow: 1.0, tarmac: 1.0 }, world: {}, risk: 0.3 },
  // out for the drive
  { name: 'H. LUNDIN', base: 1.88, surface: { gravel: 1.0, snow: 1.0, tarmac: 1.0 }, world: {}, risk: 0.03 },
];

/** What a mistake costs on Earth, s: a moment off line to a spin (chosen), and longer where everything is slower:
 *  divided by the share of Earth's speeds that the world's gravity gives (Car.speedScale). */
export const MISTAKE = [2, 12] as const;
/** Of the mistakes, the share that ends a rival's run (chosen). */
export const RETIRE = 0.08;

/** A rival's run of a stage: their time at each split and at the finish, each with their mistakes before it;
 *  Infinity from where they retired. */
export interface RivalRun { name: string; splits: number[]; time: number }

/** A stream of numbers for a rival on a stage: seeded by the stage's layout, the world's id and the rival's name
 *  (FNV-1a over the two names), and the way the stage is driven. */
function streamOf(st: Stage, env: Environment, name: string): () => number {
  let h = 2166136261;
  // a stage driven the other way is another event: its own draws (and a stage driven forward, the ones it had)
  for (const c of env.id + '/' + name + (st.def.reverse ? '/reverse' : '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return rng((Math.imul(st.seed, 2654435761) ^ h) >>> 0);
}

/** The rivals' runs of a stage, by the pace of the car they drive (the driver's own, without the tyres and the spare
 *  wheels a rally fits). `scale` is the share of Earth's speeds that the world's gravity gives. */
export function rivalRuns(st: Stage, pace: Pace, env: Environment, scale: number, rivals: readonly Rival[] = RIVALS): RivalRun[] {
  const len = st.finishS - st.startS, count = st.def.splits ?? 2, at = [...Array.from({ length: count }, (_, k) => st.startS + len * (k + 1) / (count + 1)), st.finishS];
  const base = at.map(s => paceTime(pace, st, s)), km = len / 1000;
  // the surface: the stage's on its land, and past a change of surface the other's, by length
  const change = st.parts?.change, past = change ? Math.max(0, Math.min(1, (st.finishS - change.s) / len)) : 0;
  return rivals.map(r => {
    const R = streamOf(st, env, r.name);
    const factor = PAR * r.base * (change ? r.surface[st.def.surface] * (1 - past) + r.surface[change.surface] * past : r.surface[st.def.surface]) * (r.world[env.id.replace(/-.*$/, '')] ?? 1);
    // mistakes: as many as the risk gives over the stage's length (Poisson), each at a place along it
    const lam = r.risk * km, u = R();
    let n = 0, p = Math.exp(-lam), sum = p;
    while (u > sum && n < 50) { n++; p *= lam / n; sum += p; }
    const mistakes = Array.from({ length: n }, () => ({ s: st.startS + R() * len, cost: (MISTAKE[0] + R() * (MISTAKE[1] - MISTAKE[0])) / scale, out: R() < RETIRE }));
    const outAt = Math.min(...mistakes.filter(m => m.out).map(m => m.s));
    const times = at.map((s, k) => s >= outAt ? Infinity : base[k]! * factor + mistakes.filter(m => m.s < s).reduce((t, m) => t + m.cost, 0));
    return { name: r.name, splits: times.slice(0, count), time: times[count]! };
  });
}

/** Where a time stands among the rivals' at split `at` (from 1) or, past the last of them, at the finish: its place, out of how many, and
 *  the rival just ahead of it and just behind it with the gap to each, s (none ahead in first place, none behind in
 *  last; a rival who retired before that point is behind everyone, with no gap). */
export interface Gap { place: number; of: number; ahead: { name: string; gap: number } | null; behind: { name: string; gap: number } | null }
export function gapAt(rivals: readonly RivalRun[], at: number, time: number): Gap {
  const times = rivals.map(r => ({ name: r.name, time: r.splits[at - 1] ?? r.time })).sort((a, b) => a.time - b.time);
  const before = times.filter(r => r.time <= time), after = times.filter(r => r.time > time && Number.isFinite(r.time));
  const a = before[before.length - 1], b = after[0];
  return { place: before.length + 1, of: rivals.length + 1, ahead: a ? { name: a.name, gap: time - a.time } : null, behind: b ? { name: b.name, gap: b.time - time } : null };
}

/** The standings of several stages: each rival's times added up, out (an infinite time) if they retired from any;
 *  `you` the driver's total. Fastest first. */
export function totalStandings(stages: readonly (readonly (readonly [name: string, time: number])[])[], you: number): Standing[] {
  const sum = new Map<string, number>();
  for (const st of stages) for (const [name, t] of st) sum.set(name, (sum.get(name) ?? 0) + t);
  return [...sum].map(([name, time]): Standing => ({ name, time, you: false })).concat([{ name: 'YOU', time: you, you: true }]).sort((a, b) => a.time - b.time);
}
