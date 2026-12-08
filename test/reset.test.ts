// A car put back on the road with numbers that have gone wrong. What found it (docs/notes/driving.md, "A car whose
// numbers went wrong was put back for ever"): the electric car on mill-race, with the driver with keys and the ride at
// −2, was thrown off the stream's bank; in 5.9 s in the air its spin overflowed and its numbers went to NaN, and every
// reset after that kept its heat and its charge NaN, so that it was put back 167,580 times and never finished.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/game/stepper.ts';
import { RESET_PENALTY, createRace, raceReset, raceStep } from '../src/game/race.ts';
import { EARTH } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { ELECTRIC } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };

/** Where in the car's own state a number is not finite: not in the stage, the vehicle or the world, which it shares. */
function notFinite(o: object, at = 'car', out: string[] = []): string[] {
  for (const [k, v] of Object.entries(o)) {
    if (at === 'car' && ['st', 'spec', 'env', 'su', 'tyre', 'ground', 'tyreWindow'].includes(k)) continue;
    if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(`${at}.${k}`); }
    else if (v && typeof v === 'object') notFinite(v, `${at}.${k}`, out);
  }
  return out;
}

test('a reset leaves no number of the car that is not finite, and keeps what the car has used and suffered', () => {
  const race = createRace(generateStage(STAGES[0]!, EARTH.land), ELECTRIC, EARTH, { aids: true, auto: true }), c: Car = race.car, GAS = { steer: 0, throttle: 1, brake: 0 };
  while (race.phase !== 'run') raceStep(race, NOTHING, STEP);
  for (let i = 0; i < 240; i++) raceStep(race, GAS, STEP);
  assert.deepEqual(notFinite(c), [], 'a car that drives has every number finite');
  // gone wrong, every way that a number can, in what a reset puts back and in what it keeps
  c.wheel[0].brakeTemp = NaN; c.wheel[1].tyreTemp = Infinity; c.wheel[2].angle = NaN; c.motorTemp[1] = -Infinity;
  c.charge = NaN; c.packTemp = NaN; c.damage = NaN; c.parts.coolant = NaN; c.parts.damper[3] = Infinity; c.speedF = NaN; c.rpm = NaN;
  // and what is kept as it is
  c.wheel[3].brakeTemp = 600; c.motorTemp[0] = 350; c.parts.flat[1] = 1;
  assert.ok(raceReset(race));
  assert.deepEqual(notFinite(c), [], 'after the reset');
  // what was not finite is as the car was made: the heat at the world's temperature, the charge as a stage starts it
  assert.equal(c.wheel[0].brakeTemp, EARTH.temperature); assert.equal(c.motorTemp[1], EARTH.temperature);
  assert.equal(c.charge, ELECTRIC.battery!.start * ELECTRIC.battery!.capacity);
  assert.equal(c.damage, 0); assert.equal(c.parts.coolant, 1);
  assert.deepEqual([c.wheel[3].brakeTemp, c.motorTemp[0], c.parts.flat[1]], [600, 350, 1], 'what was finite is kept');
  for (let i = 0; i < 600; i++) raceStep(race, GAS, STEP);
  assert.deepEqual(notFinite(c), [], 'ten seconds on');
  assert.equal(race.penalty, RESET_PENALTY, 'and it was not put back again');
  assert.ok(c.s > race.st.startS + 50, 'it drives on');
});
