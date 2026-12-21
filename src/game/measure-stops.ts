// The stops of a lesson's car, measured by driving it: for the tests, which hold the figures that the driving school
// keeps (school.ts: Lesson.stops), and for writing them again (tools/stops.ts). The page does not measure; it reads the
// figures. Nothing here needs a browser.

import { STEP } from './stepper.ts';
import { createRace, raceStep } from './race.ts';
import { assistOptions, type Assists } from './assists.ts';
import { REST } from './measure.ts';
import type { Run } from './choice.ts';
import { generateStage } from '../sim/world.ts';

const KMH = 1 / 3.6;

/** Drives the run's car from rest on its stage flat out to each speed of `speeds`, km/h, then holds the brake until
 *  it is at rest, straight ahead, with the assists given: the distance from where the brake went on to where it
 *  rested. A speed that the car does not reach within `within` m of the start line ends the table. For the tests and
 *  for writing the figures again (tools/stops.ts); the page reads the figures. */
export function measureStops(run: Run, assists: Assists, speeds: readonly number[], within: number): [number, number][] {
  const st = generateStage(run.def, run.world.land), out: [number, number][] = [];
  for (const kmh of speeds) {
    const race = createRace(st, run.vehicle, run.env, { aids: true, auto: true, ...assistOptions(assists) }, run.rivalCar);
    let from = -1;
    for (let i = 0; i < 60 * 120; i++) {
      if (race.phase === 'run' && from < 0) {
        if (race.car.speed >= kmh * KMH) from = race.car.s;
        else if (race.car.s - race.st.startS > within) return out;
      }
      raceStep(race, { steer: 0, throttle: race.phase === 'run' && from < 0 ? 1 : 0, brake: from >= 0 ? 1 : 0, handbrake: false, analog: true }, STEP);
      race.events.length = 0;
      if (from >= 0 && race.car.speed < REST) { out.push([kmh, Math.round((race.car.s - from) * 10) / 10]); break; }
    }
  }
  return out;
}
