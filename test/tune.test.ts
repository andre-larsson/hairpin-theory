// The driver's setup (vehicle.ts: withTune): the ride height, the springs, the brake balance, the differentials and
// the gearing, each in steps from the car as built. As built, the car is itself; each setting does what it says and
// changes how the car drives, and the autopilot drives a course at each extreme of each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, resolve, rowsOf, tuneRows, type Choice } from '../src/game/choice.ts';
import { createRace } from '../src/game/race.ts';
import { EARTH, MOON } from '../src/sim/environment.ts';
import type { Car, Input, Options } from '../src/sim/physics.ts';
import { DOME_STAGES } from '../src/sim/stage.ts';
import { AS_BUILT, ELECTRIC, RALLY_CAR, TUNE_KEYS, TUNE_STEP, VEHICLES, setUpFor, withTune, type Tune, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { makePad, padCar, padVehicle, step } from './pad.ts';
import { autopilot, runRace } from './support.ts';

const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const RAW: Options = { aids: false, auto: false }, H = 1 / 240, PAD = makePad('gravel');
const tune = (t: Partial<Tune>): Tune => ({ ...AS_BUILT, ...t });

/** The car standing on the pad after 2 s, held as at the start line. */
function rested(v: Vehicle): Car {
  const c = padCar(PAD, padVehicle(v, 'gravel'), EARTH);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, NOTHING, RAW, H);
  return c;
}

test('as built, the car is itself; the setup is in the address and in the best time\'s key, and as built neither changes', () => {
  for (const v of VEHICLES) assert.equal(withTune(v, AS_BUILT), v);
  assert.equal(resolve(FIRST_CHOICE).key, 'north-cut/earth/rally-car/own', 'as built, the key it had');
  assert.deepEqual(paramsOf(FIRST_CHOICE), []);
  const c: Choice = { ...FIRST_CHOICE, ride: 1, springs: -2, brakes: 2, diff: -1, gearing: 1 };
  assert.deepEqual(choiceOf(new URLSearchParams(paramsOf(c))), c);
  assert.equal(resolve(c).key, 'north-cut/earth/rally-car+ride1+springs-2+brakes2+diff-1+gearing1/own');
  assert.equal(choiceOf(new URLSearchParams('ride=9&springs=x&diff=-3')).ride, 2);
  assert.equal(choiceOf(new URLSearchParams('ride=9&springs=x&diff=-3')).diff, -2);
  // the rivals drive the car without it, and the menu's row offers it
  const r = resolve(c);
  assert.notDeepEqual(r.vehicle, r.rivalCar); assert.deepEqual(r.rivalCar, resolve(FIRST_CHOICE).vehicle);
  assert.deepEqual(rowsOf(c).find(x => x.label === 'setup')!.items.map(i => [i.name, i.current]), [['As built', false], ['Own', true]]);
  assert.deepEqual(rowsOf(FIRST_CHOICE).find(x => x.label === 'setup')!.items.map(i => [i.name, i.current]), [['As built', true], ['Change', false]]);
  const rows = tuneRows(c);
  assert.deepEqual(rows.map(x => x.items.findIndex(i => i.current) - 2), [1, -2, 2, -1, 1]);
  assert.deepEqual(rows[0]!.items.map(i => i.name), ['−4 cm', '−2 cm', 'As built', '+2 cm', '+4 cm']);
  const share = Math.round(RALLY_CAR.brakeF / (RALLY_CAR.brakeF + RALLY_CAR.brakeR) * 100);
  assert.deepEqual(rows[2]!.items.map(i => i.name), [-6, -3, 0, 3, 6].map(d => `${share + d}%`), 'the brakes by the front\'s share, as built among them');
});

test('the ride height raises the car at rest by its steps; the springs keep it, and set the bounce\'s rate', () => {
  for (const v of [RALLY_CAR, ELECTRIC]) {
    const y0 = rested(v).pos[1];
    for (const n of [-2, 2]) {
      const y = rested(withTune(v, tune({ ride: n }))).pos[1];
      assert.ok(Math.abs(y - y0 - n * TUNE_STEP.ride) < 1e-4, `${v.id} ride ${n}: ${y - y0}`);
      assert.ok(Math.abs(rested(withTune(v, tune({ springs: n }))).pos[1] - y0) < 1e-4, `${v.id} springs ${n}`);
    }
  }
  // on another world, set up for it: the same
  const moon = setUpFor(ELECTRIC, MOON.gravity), m = withTune(moon, tune({ springs: 2, ride: -1 }));
  assert.equal(m.setups.gravel.kf, moon.setups.gravel.kf * TUNE_STEP.springs ** 2);
  assert.ok(Math.abs(m.setups.gravel.cgH - moon.setups.gravel.cgH + TUNE_STEP.ride) < 1e-12);
  // stiffer springs: the dampers by the square root, so that they damp the bounce as much as a share of critical
  const s = withTune(RALLY_CAR, tune({ springs: 1 })).setups.tarmac, b = RALLY_CAR.setups.tarmac;
  assert.ok(Math.abs(s.cb / Math.sqrt(s.kf) - b.cb / Math.sqrt(b.kf)) < 1e-9);
  assert.equal(s.arbF, b.arbF * TUNE_STEP.springs); assert.equal(s.bump, b.bump);
});

test('the brake balance moves the front\'s share and keeps the total; the differentials and the gearing scale', () => {
  for (const v of VEHICLES) for (const n of [-2, -1, 1, 2]) {
    const t = withTune(v, tune({ brakes: n }));
    assert.ok(Math.abs(t.brakeF + t.brakeR - v.brakeF - v.brakeR) < 1e-9, v.id);
    assert.ok(Math.abs(t.brakeF / (t.brakeF + t.brakeR) - v.brakeF / (v.brakeF + v.brakeR) - n * TUNE_STEP.brakes) < 1e-12, v.id);
    const d = withTune(v, tune({ diff: n })), g = withTune(v, tune({ gearing: n })), f = TUNE_STEP.diff ** n, r = TUNE_STEP.gearing ** n;
    assert.equal(d.diffF, v.diffF * f); assert.equal(d.diffRMax, v.diffRMax * f);
    if (v.powertrain === 'combustion' && g.powertrain === 'combustion' && d.powertrain === 'combustion') { assert.equal(g.final, v.final * r); assert.equal(d.diffC, v.diffC * f); }
    if (v.powertrain === 'electric' && g.powertrain === 'electric') { assert.equal(g.rear!.ratio, v.rear!.ratio * r); assert.equal(g.front!.ratio, v.front!.ratio * r); }
  }
});

test('each setting changes how the car drives: a short run on the pad', () => {
  // full throttle for 2 s, then the brakes and the steering for 1.5 s
  const run = (v: Vehicle): number[] => {
    const c = padCar(PAD, padVehicle(v, 'gravel'), EARTH);
    for (let i = 0; i < 3.5 / H; i++) step(c, i < 2 / H ? { steer: 0.1, throttle: 1, brake: 0, analog: true } : { steer: 0.5, throttle: 0, brake: 0.7, analog: true }, RAW, H);
    return [...c.pos, ...c.vel, ...c.w];
  };
  for (const v of [RALLY_CAR, ELECTRIC]) {
    const base = run(v);
    for (const k of TUNE_KEYS) for (const n of [-1, 1]) {
      const got = run(withTune(v, tune({ [k]: n })));
      assert.ok(got.some((x, i) => Math.abs(x - base[i]!) > 1e-3), `${v.id}: ${k} ${n}`);
    }
  }
});

test('the autopilot drives a course at each extreme of each setting, with no reset', () => {
  const st = generateStage(DOME_STAGES[0]!);
  for (const k of TUNE_KEYS) for (const n of [-2, 2]) {
    const race = createRace(st, withTune(RALLY_CAR, tune({ [k]: n })), EARTH, { aids: true, auto: true });
    const { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, `${k} ${n}: it finishes`);
    assert.equal(resets, 0, `${k} ${n}`);
    const ratio = race.result!.time / race.pace.refTime;
    assert.ok(ratio > 1.05 && ratio < 1.25, `${k} ${n}: ${ratio.toFixed(3)} times the pace`);
  }
});
