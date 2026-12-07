// For tools/smoke.mjs: with ?check in the address, the page drives no picture. It runs one whole race by the
// autopilot as fast as it can and writes down how it went, so that the tool can compare this browser's race with
// the reference that Node recorded.
import { EARTH } from './sim/environment.ts';
import { autoDrive, type Input } from './sim/physics.ts';
import { STAGES } from './sim/stage.ts';
import { RALLY_CAR } from './sim/vehicle.ts';
import { generateStage } from './sim/world.ts';
import { createRace, raceStep } from './game/race.ts';
import { STEP } from './game/stepper.ts';

export function check(): void {
  const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true });
  const car = race.car, every = 600, rows: number[][] = [[0, car.s, car.d, car.speed]];      // as the reference's checkpoints
  const MOST = 60000;      // a race that has no result by then has failed
  let tick = 0, go = 0, finish = 0;
  while (race.phase !== 'done' && tick < MOST) {
    raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 0.9) : IDLE, STEP); tick++;
    for (const e of race.events) { if (e.type === 'go') go = tick; else if (e.type === 'finish') finish = tick; }
    race.events.length = 0;
    if (tick % every === 0) rows.push([tick, car.s, car.d, car.speed]);
  }
  document.documentElement.dataset.check = JSON.stringify({ stage: STAGES[0]!.id, done: race.phase === 'done', goTick: go, finishTick: finish, doneTick: race.phase === 'done' ? tick : 0, time: race.time, splits: race.splits, every, rows });
}
