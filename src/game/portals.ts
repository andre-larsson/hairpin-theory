// A portal track: stages on different worlds driven as one run, with one countdown and one clock. At the finish line of
// each but the last stands a portal, and the car comes out of it at the start line of the next, on another world, at the
// speed, the slide and the spin it went in with, with its damage, its worn tyres, its charge and its heat (physics.ts:
// throughPortal); the car is set up for each world, as in a rally. The gravity, the air and the grip change at once. Each
// stage is a race of its own (race.ts), which says when the car is at its portal (`out`); whoever steps the race then
// goes on with the next (goThrough). The times at the portals are the run's splits.
//
// What a car can take into a stage is set by the stage: on the Moon the brakes have a sixth of their grip, so a car that
// comes from Earth at Earth's speed never makes the first corner. So the pace of each stage knows the next: it crosses its
// line no faster than a car can brake from for what is there, and the co-driver calls that speed (race.ts).
//
// Nothing here needs a browser.

import { buildPace, paceTime } from '../sim/pace.ts';
import { placeCar, throughPortal, type Options } from '../sim/physics.ts';
import { DS, buildStage, type Road, type Stage } from '../sim/stage.ts';
import { generateStage, landStage } from '../sim/world.ts';
import { domeFloor } from '../sim/land.ts';
import type { Run } from './choice.ts';
import { EVENTS, type RallyDef } from './rally.ts';
import { createRace, type Leg, type Race } from './race.ts';

/** The portal track that a choice's `rally` names, or undefined: a rally, or none. */
export const portalTrack = (rally: string): RallyDef | undefined => EVENTS.find(x => x.id === rally && x.portals);

/** The stages of a portal track with the speeds at their ends, and the time of the whole at the pace, s. */
export interface Plan { legs: Leg[]; refTime: number }

/** How fast each stage is entered and left: from the last to the first, what the road past each portal lets a car come
 *  in with; then from the first to the last, what the pace comes to the portal with. From the roads alone, which are
 *  built far quicker than whole stages. */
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
  to.car.hold = false;
  to.phase = 'run'; to.count = 0; to.time = from.time; to.penalty = from.penalty; to.splits = [...from.splits];
  to.callAt = from.callAt; to.bangs = from.bangs; to.flipT = from.flipT;
}

/** The time on each stage, from the times at the portals and at the finish. */
export const legTimes = (splits: readonly number[], time: number): number[] => [...splits, time].map((t, i, all) => i ? t - all[i - 1]! : t);
