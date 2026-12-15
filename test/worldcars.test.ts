// The cars made for one world each (AL of docs/PLAN.md: src/sim/vehicle.ts, WORLD_CARS): offered there alone, built for
// its gravity, with the numbers that were looked up or chosen for them, and driven there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolve } from '../src/game/choice.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { MOON, WORLDS } from '../src/sim/environment.ts';
import { COURSES } from '../src/sim/stage.ts';
import { CARS, ELECTRIC, MOON_ROVER, VEHICLES, WORLD_CARS, limitSpeed, setUpFor, withKit, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';
import { makePad, padCar, step } from './pad.ts';

const power = (v: Vehicle): number => v.powertrain === 'electric' ? (v.front?.power ?? 0) + (v.rear?.power ?? 0) : 0;
const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

test('a world\'s car is offered on its world alone, in its open air and under its domes; not on one changed, nor in a rally that leaves it', () => {
  assert.deepEqual(CARS, [...VEHICLES, ...WORLD_CARS]);
  for (const v of WORLD_CARS) {
    assert.ok(v.home && WORLDS.some(w => w.id === v.home), v.id + ': made for a world');
    for (const w of WORLDS) {
      const r = resolve({ ...FIRST_CHOICE, world: w.id, car: v.id });
      assert.equal(r.cars.includes(v), w.id === v.home, `${v.id} on ${w.id}`);
      assert.equal(r.base === v, w.id === v.home, `${v.id} on ${w.id}: driven where asked only at home`);
    }
    const dome = COURSES.findIndex(d => d.dome);
    assert.equal(resolve({ ...FIRST_CHOICE, world: v.home!, car: v.id, stage: dome }).base, v, v.id + ': under a dome at home');
    // a world of the driver's own on the same world: not the world it was made for
    assert.ok(!resolve({ ...FIRST_CHOICE, world: v.home!, car: v.id, gravity: 5 }).cars.includes(v), v.id + ': on a world changed');
  }
  // a rally on five worlds offers none of them, and the Moon's rover is not even on the Moon's stage of it
  const rally = resolve({ ...FIRST_CHOICE, rally: 'five-worlds', car: MOON_ROVER.id });
  assert.ok(WORLD_CARS.every(v => !rally.cars.includes(v)) && rally.base !== MOON_ROVER);
});

test('the Moon rover: the Lunar Roving Vehicle\'s size and wheels, as heavy as it full, built for the Moon, with 0.7 of the power per tonne', () => {
  const v = MOON_ROVER, e = setUpFor(ELECTRIC, MOON.gravity);
  assert.equal(v.home, MOON.id); assert.equal(v.setupGravity, MOON.gravity);
  assert.equal(v.mass, 650); assert.ok(Math.abs(v.a + v.b - 2.3) < 1e-12); assert.ok(Math.abs(2 * v.track - 1.83) < 1e-12); assert.equal(2 * v.R, 0.81);
  assert.ok(Math.abs(power(v) / v.mass - 0.7 * power(e) / e.mass) < 1e-9, 'power per tonne');
  // geared to the speeds the electric car reaches there, on its bigger wheels
  assert.ok(Math.abs(limitSpeed(v) - limitSpeed(e)) < 1e-9);
  // no aero kit: the Moon has no air for it, and the choice fits none
  assert.equal(withKit(v, 1), v); assert.equal(withKit(v, -1), v);
  const r = resolve({ ...FIRST_CHOICE, world: MOON.id, car: v.id });
  assert.ok(!r.vehicle.wing && !r.vehicle.floor);
  assert.ok(!r.key.includes('+kit') && resolve({ ...FIRST_CHOICE, world: MOON.id, car: v.id, wing: 1 }).key === r.key, r.key);
  // built for the Moon as it is, whether the choice asks for a car built for here or for Earth
  assert.equal(resolve({ ...FIRST_CHOICE, world: MOON.id, car: v.id, setUp: false }).vehicle.setupGravity, MOON.gravity);
  assert.equal(resolve({ ...FIRST_CHOICE, world: MOON.id, car: v.id, setUp: false }).key, r.key);
});

test('the Moon rover rests on the Moon at its ride height, on each surface, carrying its weight', () => {
  for (const surface of ['gravel', 'snow', 'tarmac'] as const) {
    const c = padCar(makePad(surface), MOON_ROVER, MOON);
    c.hold = true;
    for (let i = 0; i < 6 * 240; i++) step(c, IDLE, { aids: true, auto: true }, 1 / 240);
    const load = c.wheel.reduce((n, w) => n + w.load, 0);
    assert.ok(Math.abs(load - MOON_ROVER.mass * MOON.gravity) < 1e-3 * MOON_ROVER.mass * MOON.gravity, `${surface}: ${load} N`);
    assert.ok(Math.abs(c.pos[1] - MOON_ROVER.setups[surface].cgH) < 0.005, `${surface}: at ${c.pos[1]} m`);
  }
});

test('the autopilot drives the Moon rover over a course on the Moon with no reset and no damage', () => {
  const st = generateStage(COURSES[0]!, MOON.land), race = createRace(st, MOON_ROVER, MOON, { aids: true, auto: true }), drive = autopilot(0.9);
  let resets = 0;
  for (let t = 0; race.phase !== 'done' && t < 400000; t++) {
    raceStep(race, race.phase === 'run' ? drive(race) : IDLE, STEP);
    for (const e of race.events) if (e.type === 'reset') resets++;
    race.events.length = 0;
  }
  assert.ok(race.result, 'finished'); assert.equal(resets, 0); assert.equal(race.car.damage, 0);
  const k = race.result.time / race.pace.refTime;
  assert.ok(k > 1.08 && k < 1.2, `${k.toFixed(3)} times its pace`);
});
