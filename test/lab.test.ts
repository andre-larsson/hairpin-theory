// The lab (src/game/lab.ts): parts of the physics switched off, and what each does to a car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, resolve } from '../src/game/choice.ts';
import { LAB_KEYS, labOf, labParts, labText, labToggle, labWords } from '../src/game/lab.ts';
import { testStage } from '../src/game/proving.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { EARTH } from '../src/sim/environment.ts';
import { hotShare, type Options } from '../src/sim/physics.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES, withLab, withWing, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const STEP = 1 / 60;

test('the lab\'s keys are written in one order, whatever order they are named in; what is not a key is dropped', () => {
  assert.deepEqual(LAB_KEYS, ['damage', 'heat', 'air', 'lag']);
  assert.equal(labText(labOf('lag.damage')), 'damage.lag'); assert.equal(labText(labOf('')), ''); assert.equal(labText(labOf('heat.fuel.heat')), 'heat');
  assert.equal(labToggle('', 'air'), 'air'); assert.equal(labToggle('damage.air', 'damage'), 'air'); assert.equal(labToggle('lag', 'damage'), 'damage.lag');
  assert.equal(labWords('damage.heat'), 'no damage, no heat'); assert.equal(labWords(''), '');
  assert.deepEqual(labParts('damage.air'), { off: { heat: false, air: true, lag: false }, options: { whole: true } });
  assert.deepEqual(labParts('').options, {});
  // in the choice and its address
  const q = (text: string) => choiceOf(new URLSearchParams(text));
  assert.equal(FIRST_CHOICE.lab, ''); assert.equal(q('lab=air.damage').lab, 'damage.air'); assert.equal(q('lab=nothing').lab, '');
  assert.deepEqual(paramsOf({ ...FIRST_CHOICE, lab: 'heat' }).filter(([k]) => k === 'lab'), [['lab', 'heat']]);
  assert.equal(paramsOf(FIRST_CHOICE).some(([k]) => k === 'lab'), false);
});

test('with nothing off the vehicle is itself; each part off takes that part and no other', () => {
  for (const v of VEHICLES) {
    assert.equal(withLab(v, {}), v);
    const cold = withLab(v, { heat: true });
    assert.equal(cold.tyreHeat, undefined); assert.equal(hotShare(5000, cold.brakeHeatF), 1); assert.equal(hotShare(5000, cold.brakeHeatR), 1);
    assert.ok(hotShare(5000, v.brakeHeatF) < 1, 'as built, a brake that hot fades');
    if (cold.powertrain === 'electric') { for (const m of [cold.front, cold.rear]) if (m) assert.equal(hotShare(5000, m.heat), 1); assert.equal(cold.battery?.heat, undefined); assert.ok(cold.battery); }
    assert.equal(cold.cdA, v.cdA); assert.equal(cold.mass, v.mass);
    const still = withLab(withWing(v, 0.8), { air: true });
    assert.equal(still.cdA, 0); assert.equal(still.clA, 0); assert.equal(still.wing, undefined); assert.equal(still.aero, undefined); assert.deepEqual(still.tyreHeat, v.tyreHeat);
    const quick = withLab(v, { lag: true });
    if (quick.powertrain === 'combustion') assert.equal(quick.turbo, 0); else assert.equal(quick, v);
  }
  // a choice's car: the wing set in the setup is off too, and the rivals' car is built the same
  const r = resolve({ ...FIRST_CHOICE, wing: 0.6, lab: 'air' });
  assert.equal(r.vehicle.wing, undefined); assert.equal(r.vehicle.cdA, 0); assert.equal(r.rivalCar.cdA, 0);
  assert.ok(resolve({ ...FIRST_CHOICE, wing: 0.6 }).vehicle.wing);
});

/** A car driven flat out down a test track to its line: its top speed, the damage at the end and the time. */
function flatOut(kind: 'strip' | 'jumps', v: Vehicle, opt: Partial<Options> = {}): { top: number; damage: number; time: number; hits: number } {
  const race = createRace(generateStage(testStage(kind, 'tarmac')), v, EARTH, { aids: true, auto: true, ...opt });
  let top = 0, hits = 0;
  for (let i = 0; i < 60 * 90 && race.phase !== 'finish'; i++) {
    raceStep(race, { steer: 0, throttle: race.phase === 'run' ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP);
    top = Math.max(top, race.car.speedF); hits += race.events.filter(e => e.type === 'hit').length; race.events.length = 0;
  }
  assert.equal(race.phase, 'finish');
  return { top, damage: race.car.damage, time: race.time, hits };
}

test('with no air on the body a car is sooner down the straight; with no turbo lag it pulls at once after a lift', () => {
  const built = flatOut('strip', RALLY_CAR), still = flatOut('strip', withLab(RALLY_CAR, { air: true })), quick = flatOut('strip', withLab(RALLY_CAR, { lag: true }));
  // (the top speed is the gearing's, 217 km/h, with air or without: the time to the line says what the drag cost)
  assert.ok(still.top >= built.top && still.time < built.time - 0.3, `${built.time} s to the line at up to ${built.top} m/s, with no air ${still.time} s at ${still.top}`);
  // flat out the boost is there but for the first moments, so the straight takes as long; after a lift it is not:
  // four seconds flat out, one off the throttle, and half a second on it again
  const afterLift = (v: Vehicle): number => {
    const race = createRace(generateStage(testStage('strip', 'tarmac')), v, EARTH, { aids: true, auto: true });
    const go = (throttle: number, ticks: number): void => { for (let i = 0; i < ticks; i++) raceStep(race, { steer: 0, throttle, brake: 0, handbrake: false, analog: true }, STEP); };
    while (race.phase !== 'run') go(0, 1);
    go(1, 240); go(0, 60); const lifted = race.car.speedF; go(1, 30);
    return race.car.speedF - lifted;
  };
  assert.ok(Math.abs(quick.time - built.time) < 0.3 && Math.abs(quick.top - built.top) < 1.5, `${built.time} s, with no lag ${quick.time} s`);
  assert.ok(afterLift(withLab(RALLY_CAR, { lag: true })) > afterLift(RALLY_CAR) + 0.15, `half a second after a lift gave ${afterLift(RALLY_CAR)} m/s, with no lag ${afterLift(withLab(RALLY_CAR, { lag: true }))}`);
  const e = flatOut('strip', ELECTRIC), eStill = flatOut('strip', withLab(ELECTRIC, { air: true }));
  assert.ok(eStill.time < e.time - 0.3, `the electric car too: ${e.time} s, ${eStill.time} s`);
});

test('with damage off the car is whole after jumps that bend it; the jumps throw it and it lands as hard', () => {
  const hurt = flatOut('jumps', RALLY_CAR), whole = flatOut('jumps', RALLY_CAR, { whole: true });
  assert.ok(hurt.damage > 0.02, `as built the jumps cost ${hurt.damage}`);
  assert.equal(whole.damage, 0); assert.ok(whole.hits > 0, 'it still lands on its body');
});
