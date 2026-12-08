// A rally as an event (src/game/rally.ts): the damage that a stage leaves stays for the next, a service repairs what
// the driver chooses and counts the lateness past its budget, a spare wheel costs its mass to carry and its time to
// fit, and a set of tyres made for another surface grips the road less by a tenth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import {
  LATE_PER_MINUTE, RALLIES, SPARE_TIME, courseOf, createRally, endStage, fitSpare, rallyTime, rallyVehicle, repairsOf, serve, stagesOf, startLoop, startStage,
} from '../src/game/rally.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { makeCar } from '../src/sim/physics.ts';
import { COURSES, DS, ROAD_STAGES, STAGES } from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, OTHER_SURFACE, SPARE_BEHIND, SPARE_MASS, withSpares } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

test('every rally is made of courses, and its loops need different tyres', () => {
  for (const def of RALLIES) {
    const surfaces = def.loops.map(l => l.map(id => COURSES.find(c => c.id === id)!.surface));
    assert.ok(surfaces.flat().every(Boolean), def.id);
    assert.notDeepEqual(surfaces[0], surfaces[1], def.id);
    assert.equal(stagesOf(createRally(def, 'gravel')), def.loops.flat().length);
  }
});

test('a loop driven by the autopilot: what the first stage leaves on the car stays for the second, and service repairs what is chosen', () => {
  const r = createRally(RALLIES[0]!, 'gravel');
  startLoop(r, 'gravel', 1);
  assert.equal(r.phase, 'stage');
  let firstCar = null;
  for (let leg = 0; leg < 2; leg++) {
    const def = courseOf(r), v = rallyVehicle(r, CLASSIC), race = createRace(generateStage(def), v, EARTH, { aids: true, auto: true });
    assert.equal(race.car.spec.fitted, 'gravel'); assert.equal(race.car.spec.mass, CLASSIC.mass + SPARE_MASS);
    startStage(r, race);
    if (leg === 0) {
      // the first stage breaks a damper and bends an arm, and empties some of the radiator
      race.car.parts.damper[0] = 0.6; race.car.parts.rearToe[1] = 0.01; race.car.parts.radiator = 0.3; race.car.damage = 0.2;
      firstCar = race.car;
    } else {
      assert.notEqual(race.car, firstCar);
      assert.equal(race.car.parts.damper[0], 0.6); assert.equal(race.car.parts.rearToe[1], 0.01); assert.equal(race.car.damage >= 0.2, true);
      assert.ok(race.car.parts.coolant < 1, 'the coolant it lost is still lost');
    }
    const { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, `${def.id}: it finishes, with ${resets} resets`);
    endStage(r, race);
  }
  assert.equal(r.phase, 'service'); assert.equal(r.loop, 1); assert.equal(r.times.length, 2);
  assert.equal(rallyTime(r), r.times[0]!.time + r.times[1]!.time);
  const repairs = repairsOf(r.carried!, CLASSIC), ids = repairs.map(x => x.id);
  assert.deepEqual(ids.filter(id => id !== 'gearbox'), ['damper0', 'arm1', 'radiator', 'body']);
  // within the budget: no penalty; the parts not chosen stay broken
  const minutes = serve(r, ['damper0', 'radiator'], CLASSIC);
  assert.equal(minutes, 18); assert.equal(r.late, 0);
  assert.equal(r.carried!.parts.damper[0], 0); assert.equal(r.carried!.parts.coolant, 1); assert.equal(r.carried!.parts.rearToe[1], 0.01);
  assert.equal(r.phase, 'tyres');
  // a new set of tyres for the second loop: tarmac, and no spare
  r.carried!.parts.flat[2] = 1;
  startLoop(r, 'tarmac', 0);
  assert.equal(r.carried!.parts.flat[2], 0, 'a new set has no flat');
  assert.equal(courseOf(r).id, 'ridge-road');
  assert.equal(rallyVehicle(r, CLASSIC).mass, CLASSIC.mass);
});

test('service: the minutes past the budget are a penalty, a minute or part of one at a time; the battery charges by the charger\'s power', () => {
  const r = createRally({ ...RALLIES[0]!, service: 20 }, 'gravel');
  r.phase = 'service';
  const car = makeCar(generateStage(STAGES[0]!), ELECTRIC, EARTH);
  car.parts.damper = [1, 1, 1, 0]; car.parts.gearbox = 0.5; car.charge = ELECTRIC.battery!.capacity * 0.2;
  r.carried = { damage: 0, pull: 0, parts: car.parts, charge: car.charge, pack: car.packTemp };
  const all = repairsOf(r.carried, ELECTRIC), charge = all.find(x => x.id === 'charge')!;
  assert.equal(charge.minutes, Math.ceil(ELECTRIC.battery!.capacity * (ELECTRIC.battery!.start - 0.2) / 50e3 / 60));
  const minutes = serve(r, all.map(x => x.id), ELECTRIC);
  assert.equal(minutes, 3 * 8 + 20 + charge.minutes);
  assert.equal(r.late, LATE_PER_MINUTE * Math.ceil(minutes - 20));
  assert.equal(r.carried.charge, ELECTRIC.battery!.capacity * ELECTRIC.battery!.start);
});

test('a spare: fitted only with the car standing and a flat, in the place of the worst flat, and the clock runs on', () => {
  const r = createRally(RALLIES[0]!, 'gravel');
  startLoop(r, 'gravel', 2);
  const race = createRace(generateStage(courseOf(r)), rallyVehicle(r, CLASSIC), EARTH, { aids: true, auto: true });
  startStage(r, race);
  assert.equal(fitSpare(r, race), false, 'before GO, with no flat');
  // before GO, a flat the last stage left: the spare goes on, and the time goes on the clock
  race.car.parts.flat[1] = 1;
  assert.equal(fitSpare(r, race), true); assert.equal(race.time, SPARE_TIME); assert.equal(r.spares, 1);
  while (race.phase === 'countdown') raceStep(race, IDLE, STEP);
  assert.ok(race.time >= SPARE_TIME, 'GO keeps it');
  r.spares = 2;
  assert.equal(fitSpare(r, race), false, 'no flat');
  race.car.parts.flat[3] = 1;
  const t = race.time;
  assert.equal(fitSpare(r, race), true);
  assert.equal(race.car.parts.flat[3], 0); assert.equal(r.spares, 1); assert.equal(race.time, t + SPARE_TIME);
  race.car.parts.flat[0] = 1; race.car.vel = [10, 0, 0]; race.car.speed = 10;
  assert.equal(fitSpare(r, race), false, 'moving');
  // two spares weigh 40 kg and sit behind the centre of mass
  const two = withSpares(CLASSIC, 2);
  assert.equal(two.mass, CLASSIC.mass + 2 * SPARE_MASS); assert.equal(two.I[1], CLASSIC.I[1] + 2 * SPARE_MASS * SPARE_BEHIND ** 2); assert.equal(two.I[2], CLASSIC.I[2]);
  assert.equal(withSpares(CLASSIC, 0), CLASSIC);
});

test('tyres made for another surface grip its road less by a tenth, keep their own compound, and the pace knows', () => {
  const tarmac = generateStage(STAGES[2]!), own = makeCar(tarmac, CLASSIC, EARTH), gravel = makeCar(tarmac, { ...CLASSIC, fitted: 'gravel' }, EARTH);
  assert.equal(gravel.tyre.grip[0].mu, own.tyre.grip[0].mu * OTHER_SURFACE);
  assert.deepEqual(gravel.tyre.grip[1], own.tyre.grip[1], 'off the road the ground sets the grip');
  assert.deepEqual(gravel.tyreWindow, CLASSIC.tyreHeat!.window.gravel);
  assert.deepEqual(makeCar(tarmac, { ...CLASSIC, fitted: 'tarmac' }, EARTH).tyre, own.tyre, 'the stage\'s own tyres are the default');
  const a = buildPace(tarmac, CLASSIC, EARTH), b = buildPace(tarmac, { ...CLASSIC, fitted: 'gravel' }, EARTH);
  assert.ok(b.refTime > a.refTime && b.refTime < a.refTime / Math.sqrt(OTHER_SURFACE) * 1.001, `${b.refTime} against ${a.refTime}`);
  const i = a.vref.indexOf(Math.min(...a.vref.slice(Math.round(tarmac.startS / DS) + 100, Math.round(tarmac.finishS / DS))));
  assert.ok(Math.abs(b.vref[i]! / a.vref[i]! - Math.sqrt(OTHER_SURFACE)) < 1e-5, 'the slowest corner, slower by the square root');
  // on switchbacks, which turns to gravel, gravel tyres grip its tarmac less and its gravel fully
  const sw = generateStage(ROAD_STAGES[1]!), onGravel = makeCar(sw, { ...CLASSIC, fitted: 'gravel' }, EARTH), onTarmac = makeCar(sw, CLASSIC, EARTH);
  assert.equal(onGravel.tyre.grip[3]!.mu, CLASSIC.tyres.gravel.grip[0].mu);
  assert.equal(onTarmac.tyre.grip[3]!.mu, CLASSIC.tyres.gravel.grip[0].mu * OTHER_SURFACE);
  assert.equal(onGravel.tyre.grip[0].mu, CLASSIC.tyres.tarmac.grip[0].mu * OTHER_SURFACE);
});
