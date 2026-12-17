// The cars made for one world each (AL of docs/PLAN.md: src/sim/vehicle.ts, WORLD_CARS): offered there alone, built for
// its gravity, with the numbers that were looked up or chosen for them, and driven there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolve } from '../src/game/choice.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { LHS_1140_B, MARS, MOON, TITAN, WORLDS, type Environment } from '../src/sim/environment.ts';
import { COURSES, MOUNTAIN_STAGES, sprintOf } from '../src/sim/stage.ts';
import { CARS, ELECTRIC, HIGH_G, MARS_ROVER, MOON_ROVER, TITAN_ROVER, VEHICLES, WORLD_CARS, limitSpeed, packPace, setUpFor, withKit, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';
import { makePad, padCar, step } from './pad.ts';

const homeOf = (v: Vehicle): Environment => WORLDS.find(w => w.id === v.home)!;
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

test('the Moon rover: the Lunar Roving Vehicle\'s size and wheels, as heavy as it full, built for the Moon, with 1.3 times the electric car\'s power per tonne', () => {
  const v = MOON_ROVER, e = setUpFor(ELECTRIC, MOON.gravity);
  assert.equal(v.home, MOON.id); assert.equal(v.setupGravity, MOON.gravity);
  assert.equal(v.mass, 650); assert.ok(Math.abs(v.a + v.b - 2.3) < 1e-12); assert.ok(Math.abs(2 * v.track - 1.83) < 1e-12); assert.equal(2 * v.R, 0.81);
  assert.ok(Math.abs(power(v) / v.mass - 1.3 * power(e) / e.mass) < 1e-9, 'power per tonne');
  assert.equal(v.paceTop, e.paceTop, 'with no air, less power does not lower its top speed');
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

test('each world\'s car rests on its world at its ride height, on each surface, carrying its weight', () => {
  for (const v of WORLD_CARS) for (const surface of ['gravel', 'snow', 'tarmac'] as const) {
    const env = homeOf(v), c = padCar(makePad(surface), v, env);
    c.hold = true;
    for (let i = 0; i < 6 * 240; i++) step(c, IDLE, { aids: true, auto: true }, 1 / 240);
    const load = c.wheel.reduce((n, w) => n + w.load, 0);
    assert.ok(Math.abs(load - v.mass * env.gravity) < 1e-3 * v.mass * env.gravity, `${v.id} on ${surface}: ${load} N`);
    assert.ok(Math.abs(c.pos[1] - v.setups[surface].cgH) < 0.005, `${v.id} on ${surface}: at ${c.pos[1]} m`);
  }
});

/** The hottest brake, K, and the resets of the autopilot at 0.9 over a stage. */
function drive(def: typeof COURSES[number], v: Vehicle, env: Environment): { k: number; resets: number; damage: number; hot: number } {
  const st = generateStage(def, env.land), race = createRace(st, v, env, { aids: true, auto: true }), pilot = autopilot(0.9);
  let resets = 0, hot = 0;
  for (let t = 0; race.phase !== 'done' && t < 400000; t++) {
    raceStep(race, race.phase === 'run' ? pilot(race) : IDLE, STEP);
    for (const e of race.events) if (e.type === 'reset') resets++;
    race.events.length = 0;
    for (const w of race.car.wheel) hot = Math.max(hot, w.brakeTemp);
  }
  assert.ok(race.result, `${v.id} on ${env.id}: finished`);
  return { k: race.result.time / race.pace.refTime, resets, damage: race.car.damage, hot };
}

test('the autopilot drives each world\'s car over the first course\'s sprint on its world, with the kit where it has one, with no reset and no more than a scrape', () => {
  // at 1.87 g a landing at 1 km scrapes the floor: the electric car made for LHS 1140 b takes 0.0037 there
  for (const v of WORLD_CARS) {
    const r = drive(sprintOf(COURSES[0]!), withKit(v, 0.5), homeOf(v));
    assert.equal(r.resets, 0, v.id); assert.ok(r.damage < 0.01, `${v.id}: ${r.damage}`);
    assert.ok(r.k > 1.05 && r.k < 1.25, `${v.id}: ${r.k.toFixed(3)} times its pace`);
  }
});

test('the Mars rover: the rovers\' size, 900 kg, the electric car\'s power per tonne made for Mars, no kit', () => {
  const v = MARS_ROVER, e = setUpFor(ELECTRIC, MARS.gravity);
  assert.deepEqual([v.home, v.setupGravity, v.mass, v.a + v.b, 2 * v.R, !!v.bare], [MARS.id, MARS.gravity, 900, 2.3, 0.81, true]);
  assert.ok(Math.abs(power(v) / v.mass - power(e) / e.mass) < 1e-9);
  assert.equal(packPace(v, MARS.temperature), packPace(e, MARS.temperature), 'the electric car\'s pack');
});

test('the Titan rover: less drag, a pack that starts warm, wheels 1 m across, and the kit', () => {
  const v = TITAN_ROVER, e = setUpFor(ELECTRIC, TITAN.gravity);
  assert.deepEqual([v.home, v.setupGravity, v.mass, v.cdA, 2 * v.R, !!v.bare], [TITAN.id, TITAN.gravity, ELECTRIC.mass, 0.4, 1, false]);
  // its pack starts a stage on Titan giving all its current, where the electric car's gives less
  assert.equal(packPace(v, TITAN.temperature), 1); assert.ok(packPace(e, TITAN.temperature) < 0.7);
  assert.ok(withKit(v, 0.5).floor && withKit(v, 0.5).wing);
});

test('the high-gravity car: on LHS 1140 b\'s mountain descent its brakes stay under their fade, where the electric car\'s pass it', () => {
  const v = HIGH_G, e = setUpFor(ELECTRIC, LHS_1140_B.gravity), FADE = HIGH_G.brakeHeatF.hot;
  assert.deepEqual([v.home, v.setupGravity, v.battery!.capacity / 3.6e6], [LHS_1140_B.id, LHS_1140_B.gravity, 60]);
  assert.ok(v.brakeHeatF.cap > 1.7 * ELECTRIC.brakeHeatF.cap && v.brakeHeatR.cap > 1.7 * ELECTRIC.brakeHeatR.cap);
  const mine = drive(MOUNTAIN_STAGES[0]!, withKit(v, 0.5), LHS_1140_B), theirs = drive(MOUNTAIN_STAGES[0]!, withKit(e, 0.5), LHS_1140_B);
  assert.ok(mine.hot < FADE && theirs.hot > FADE, `${(mine.hot - 273.15).toFixed(0)} °C against ${(theirs.hot - 273.15).toFixed(0)} °C`);
  assert.equal(mine.resets, 0);
});
