// A portal track: stages on different worlds driven as one run, with one countdown and one clock. At the finish line of
// each but the last stands a portal, and the car comes out of it at the start line of the next, on another world, at the
// speed, the slide and the spin it went in with, with its damage, its worn tyres, its charge and its heat (physics.ts:
// throughPortal); the car is set up for each world, as in a rally. The gravity, the air and the grip change at once. Each
// stage is a race of its own (race.ts), which says when the car is at its portal (`out`); whoever steps the race then
// goes on with the next (goThrough). The times at the portals are the run's splits.
//
// What a car can take into a stage is set by the stage: on the Moon the brakes have a sixth of their grip, so a car that
// comes from Earth at Earth's speed never makes the first corner. So the pace of each stage knows the next: it crosses its
// line no faster than a car can brake from for what is there, and the co-driver calls that speed (race.ts). From some way
// before the portal the HUD shows it as a sign, with the world past it, and says when to brake for it (portalAhead).
//
// Nothing here needs a browser.

import { brakeTo, buildPace, paceTime } from '../sim/pace.ts';
import { placeCar, throughPortal, type Car, type Options } from '../sim/physics.ts';
import { FAN_LEVELS, fanPress } from '../sim/vehicle.ts';
import { DS, buildStage, type Road, type Stage } from '../sim/stage.ts';
import { generateStage, landStage } from '../sim/world.ts';
import { domeFloor } from '../sim/land.ts';
import type { Run } from './choice.ts';
import { EVENTS, type RallyDef } from './rally.ts';
import { createRace, portalSpeed, type Leg, type Race } from './race.ts';

/** The portal track that a choice's `rally` names, or undefined: a rally, or none. */
export const portalTrack = (rally: string): RallyDef | undefined => EVENTS.find(x => x.id === rally && x.portals);

/** The stages of a portal track with the speeds at their ends, and the time of the whole at the pace, s. */
export interface Plan { legs: Leg[]; refTime: number }

/** How fast each stage is entered and left: from the last to the first, what the road past each portal lets a car come
 *  in with; then from the first to the last, what the pace comes to the portal with. Then what each portal leads to,
 *  and where the road past it lets a car come in with less than the road before it would bring it, the speed called
 *  there and how fast a car can come to it (Leg.slow). From the roads alone, which are built far quicker than whole
 *  stages. */
export function planLegs(runs: readonly Run[], roads: readonly Road[] = runs.map(r => buildStage(landStage(r.def, r.def.dome ? domeFloor(r.world.land) : r.world.land)))): Plan {
  const of = runs.length, legs = runs.map((_, at): Leg => ({ at, of }));
  const pace = (k: number) => buildPace(roads[k]!, runs[k]!.vehicle, runs[k]!.env, legs[k]);
  const at = (k: number, s: number): number => pace(k).vref[Math.round(s / DS)]!;
  for (let k = of - 1; k > 0; k--) {
    // with nothing to say how fast it comes in, the speed at the line is the most the road there allows
    legs[k]!.entry = Infinity;
    legs[k - 1]!.exit = at(k, roads[k]!.startS);
  }
  for (let k = 1; k < of; k++) legs[k]!.entry = at(k - 1, roads[k - 1]!.finishS);
  for (let k = 0; k + 1 < of; k++) {
    const leg = legs[k]!, after = runs[k + 1]!, road = roads[k]!;
    leg.next = { name: after.home.name, gravity: after.env.gravity };
    // held: the pace comes to the portal as fast as the road past it allows, and no faster than the road here would
    if (legs[k + 1]!.entry! > leg.exit! - 0.01) {
      const kmh = portalSpeed(leg.exit!), { vehicle, env } = runs[k]!, most = (fans = 1) => brakeTo(road, vehicle, env, road.finishS, kmh / 3.6, fans);
      leg.slow = { kmh, most: most(), ...(vehicle.fan ? { fans: FAN_LEVELS.filter(f => f < 1).sort((a, b) => a - b).map(share => ({ share, most: most(share) })) } : {}),
        free: buildPace(road, vehicle, env, { entry: leg.entry }).vref };
    }
  }
  return { legs, refTime: runs.reduce((t, _, k) => t + paceTime(pace(k), roads[k]!, roads[k]!.finishS), 0) };
}

/** A portal track ready to drive: what each stage runs, the stages, and their plan. All are built before the start, so
 *  that nothing is left to build at a portal. */
export interface Track { runs: readonly Run[]; stages: readonly Stage[]; plan: Plan }
export function buildTrack(runs: readonly Run[]): Track {
  const stages = runs.map(r => generateStage(r.def, r.world.land));
  return { runs, stages, plan: planLegs(runs, stages) };
}
/** A race on stage `k` of a track. */
export const legRace = (t: Track, k: number, opt: Options): Race => createRace(t.stages[k]!, t.runs[k]!.vehicle, t.runs[k]!.env, opt, t.runs[k]!.rivalCar, t.plan.legs[k]!);

/** The run goes on through the portal that `from` is at (`out`), in `to`, the next stage's race, just made: the car, the
 *  clock, the penalties and the times at the portals. A car that went past the portal comes out standing in the middle
 *  of the road. Nothing of the old road's calls is left, and its anti-lag's bangs go on. */
export function goThrough(from: Race, to: Race): void {
  throughPortal(from.car, to.car, from.st.finishS, to.st.startS);
  if (from.out === 'missed') placeCar(to.car, to.st.startS, 0);
  to.car.hold = false; to.car.clock = from.car.clock;
  to.phase = 'run'; to.count = 0; to.time = from.time; to.penalty = from.penalty; to.splits = [...from.splits];
  to.callAt = from.callAt; to.bangs = from.bangs; to.flipT = from.flipT;
}

/** The time on each stage, from the times at the portals and at the finish. */
export const legTimes = (splits: readonly number[], time: number): number[] => [...splits, time].map((t, i, all) => i ? t - all[i - 1]! : t);

/** How far before a portal the HUD shows its sign, m: chosen, 10 s at 144 km/h, more than a car comes to the first portal
 *  with on Earth's gravel (131 km/h at the most at the pace in the last 400 m, in the electric car). */
export const SIGN_FROM = 400;
/** How long a driver takes to begin to brake once the sign says so, s: chosen, a driver's reaction to a warning that is
 *  looked for (about 0.7 s, from memory) and the time to come off the throttle and onto the brakes. Meanwhile the car
 *  goes on, and speeds up as much as the road's own pace rises over the way (Leg.slow.free): out of a corner just before
 *  a portal a driver is on the throttle. */
export const REACT = 1.5;
/** A portal that the car is coming to: the world past it, its name and gravity, m/s²; the speed called for it, km/h, or
 *  null where the road here already keeps the car below it; how far it is, m; and the car's speed against the called
 *  one: 'ok' at or under it, 'brake' where, after REACT s going on (REACT), braking as the pace does no longer brings
 *  it down to it at the line, else '' (faster, but with the time to brake). */
export interface Ahead { world: string; gravity: number; kmh: number | null; metres: number; state: '' | 'ok' | 'brake' }
/** The portal ahead of a race's car, from SIGN_FROM m before it until the car is through; null on the last stage of a
 *  portal track, on a stage of none, and elsewhere. */
export function portalAhead(r: Race): Ahead | null {
  const leg = r.leg, next = leg?.next, car = r.car, metres = r.st.finishS - car.s;
  if (!leg || !next || r.out || r.phase !== 'run' || metres > SIGN_FROM) return null;
  const at = { world: next.name, gravity: next.gravity, metres: Math.max(0, metres) };
  const slow = leg.slow;
  if (!slow) return { ...at, kmh: null, state: '' };
  const v = car.speedF, kmh = slow.kmh;
  if (Math.round(Math.abs(v) * 3.6) <= kmh) return { ...at, kmh, state: 'ok' };
  // where the car will be after REACT s, and how fast: faster by as much as the road's pace rises on the way, and no
  // slower where it falls, as a driver who is braking already may let go
  const go = Math.max(0, v), most = brakingWith(slow, car), free = slow.free;
  const i = (s: number): number => Math.min(most.length - 1, Math.max(0, Math.round(s / DS))), now = i(car.s), then = i(car.s + go * REACT);
  return { ...at, kmh, state: go + Math.max(0, free[then]! - free[now]!) > most[then]! ? 'brake' : '' };
}
/** The envelope of a stage's portal for the car as it is: a fan car's by how hard its fans press now, of all they can
 *  (they take some time to come up to a new setting), at the setting at or below that. */
function brakingWith(slow: NonNullable<Leg['slow']>, car: Car): Float32Array {
  const fan = car.spec.fan, full = fan ? fanPress(fan, car.env.airDensity) : 0;
  if (!slow.fans || !(full > 0) || car.fanPress >= 0.99 * full) return slow.most;
  const share = car.fanPress / full;
  return slow.fans.filter(f => f.share <= share + 0.01).at(-1)?.most ?? slow.fans[0]!.most;
}
