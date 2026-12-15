// A car carried at speed into another car, setup or world on the same road (physics.ts: carryCar; race.ts: carryRace),
// for the lab as a game mode (AM of docs/PLAN.md). Held to two answers that do not come from the carry: the same car
// carried into itself is the same car, to the last bit, and drives on as the car that was not carried does; and the
// gear that an engine is put in is the one the automatic gearbox's rule gives, worked out here from the gears.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolve, type Choice } from '../src/game/choice.ts';
import { carryRace, createRace, raceStep, type Race } from '../src/game/race.ts';
import { TEST_GROUNDS, TEST_KINDS } from '../src/game/proving.ts';
import { STEP } from '../src/game/stepper.ts';
import { WORLDS } from '../src/sim/environment.ts';
import { engineRuns, type Car, type Input } from '../src/sim/physics.ts';
import { CARS, TUNE_KEYS, TUNE_MOST, type Vehicle } from '../src/sim/vehicle.ts';
import { KIT_STEPS } from '../src/game/choice.ts';
import { generateStage } from '../src/sim/world.ts';
import { keysDriver } from './support.ts';

const OPT = { aids: true, auto: true } as const, ALL = { parts: true, heat: true } as const, NONE = { parts: false, heat: false } as const;
const raceFor = (c: Choice): { race: Race; r: ReturnType<typeof resolve> } => { const r = resolve(c); return { race: createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, OPT, r.rivalCar), r }; };

test('a race carried into one of its own car and world, keeping all, is the same race, and drives on to the last bit: mid-shift and mid-corner, on a stage, with the keys driver', () => {
  for (const car of ['classic', 'electric']) {
    const c: Choice = { ...FIRST_CHOICE, car }, a = raceFor(c).race, drive = keysDriver(0.9);
    // mid-shift (the electric car has no gears: at speed), and mid-corner: the wheels turned far, at speed
    const moments: ((x: Car) => boolean)[] = [x => x.spec.powertrain === 'combustion' ? x.shiftT > 0 && x.speed > 10 : x.speed > 20, x => Math.abs(x.steerAngle) > 0.08 && x.speed > 12];
    for (const when of moments) {
      let i = 0;
      for (; i < 60 * 120 && !(a.phase === 'run' && i > 600 && when(a.car)); i++) { raceStep(a, drive(a), STEP); a.events.length = 0; }
      assert.ok(i < 60 * 120, `${car}: no such moment`);
      const b = raceFor(c).race;
      a.car.events.length = 0; carryRace(a, b, ALL);
      // the whole car, every field, as it is now
      assert.deepEqual(b.car, a.car, `${car} at ${i}`);
      for (let k = 0; k < 600; k++) { const u: Input = drive(a); raceStep(a, u, STEP); raceStep(b, u, STEP); a.events.length = 0; b.events.length = 0; }
      assert.deepEqual(b.car, a.car, `${car}, 10 s after the carry at ${i}`);
      assert.equal(b.time, a.time); assert.equal(b.noteI, a.noteI); assert.deepEqual(b.splits, a.splits);
    }
  }
});

test('each test track\'s road and what stands on it are the same on every world, so a car carried to another world is on the same ground', () => {
  for (const kind of TEST_KINDS) for (const ground of TEST_GROUNDS) {
    const roads = WORLDS.map(w => { const r = resolve({ ...FIRST_CHOICE, car: 'electric', world: w.id, test: kind, ground }); return generateStage(r.def, r.world.land); });
    const first = roads[0]!;
    for (const st of roads.slice(1)) {
      for (const k of ['px', 'py', 'pz', 'tx', 'tz', 'hw'] as const) assert.deepEqual(st[k], first[k], `${kind} ${ground}: ${k}`);
      assert.deepEqual(st.obst.list, first.obst.list, `${kind} ${ground}: what stands`);
      assert.equal(st.startS, first.startS); assert.equal(st.finishS, first.finishS);
    }
  }
});

/** The gear the automatic gearbox's rule puts an engine in at a speed over the ground, m/s: the lowest whose revs are
 *  not over its shift up, or the top gear. */
function gearFor(v: Vehicle, speed: number): number {
  if (v.powertrain !== 'combustion') return 1;
  const rpm = (g: number): number => speed / v.R * v.gears[g - 1]! * v.final * 60 / (2 * Math.PI);
  for (let g = 1; g < v.gears.length; g++) if (rpm(g) <= v.shiftUp) return g;
  return v.gears.length;
}

test('a car carried at speed into each other car on its world, and to each other world, drives on: no hit, no jump in speed or height, and an engine in the gear its rule gives, under its redline', () => {
  const ids = CARS.map(v => v.id);
  // where a car is offered: the choice does not put another in its place
  const runs = (car: string, world: string): ReturnType<typeof raceFor> | null => {
    const c: Choice = { ...FIRST_CHOICE, car, world, test: 'strip', ground: 'gravel' }, r = resolve(c);
    return r.base.id === car && engineRuns(r.vehicle, r.env) ? raceFor(c) : null;
  };
  let carried = 0;
  for (const w of WORLDS) for (const from of ids) {
    const at = runs(from, w.id);
    if (!at) continue;
    const a = at.race;
    // flat out from the start for 6 s of the run, steered to the middle
    const step = (x: Race): void => { raceStep(x, { steer: Math.max(-0.3, Math.min(0.3, -x.car.d * 0.1)), throttle: x.phase === 'run' ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP); x.events.length = 0; };
    for (let i = 0; i < 60 * 9; i++) step(a);
    const targets = [...ids.filter(id => id !== from).map(id => ({ car: id, world: w.id, keep: NONE })), ...WORLDS.filter(x => x.id !== w.id).map(x => ({ car: from, world: x.id, keep: { parts: true, heat: false } }))];
    for (const t of targets) {
      const into = runs(t.car, t.world);
      if (!into) continue;
      const b = into.race, v0 = a.car.speed, y0 = a.car.pos[1];
      carryRace(a, b, t.keep); carried++;
      const what = `${from} on ${w.id} into ${t.car} on ${t.world} at ${(v0 * 3.6).toFixed(0)} km/h`;
      if (b.car.spec.powertrain === 'combustion') {
        assert.equal(b.car.gear, gearFor(b.car.spec, b.car.speedF), what);
        assert.ok(b.car.rpm <= b.car.spec.redline && b.car.rpm >= b.car.spec.idle, `${what}: ${b.car.rpm} rpm`);
      }
      step(b);
      assert.ok(Math.abs(b.car.speed - v0) < 0.5, `${what}: ${v0} m/s, then ${b.car.speed}`);
      let rise = 0;
      for (let i = 0; i < 120; i++) { step(b); rise = Math.max(rise, Math.abs(b.car.vel[1])); }
      for (const x of [...b.car.pos, ...b.car.vel, ...b.car.w, b.car.rpm, b.car.speed]) assert.ok(Number.isFinite(x), what);
      assert.equal(b.car.damage, 0, `${what}: hurt`); assert.ok(rise < 1, `${what}: up and down at ${rise} m/s`);
      assert.ok(Math.abs(b.car.pos[1] - y0) < 0.5, `${what}: ${y0} m, then ${b.car.pos[1]}`);
    }
  }
  assert.ok(carried > 60, `${carried} carried`);
});

test('a car carried at speed into rain, fog and night on the same world, and back, drives on: no hit, no jump in speed or height (the lab\'s panel)', () => {
  const step = (x: Race): void => { raceStep(x, { steer: Math.max(-0.3, Math.min(0.3, -x.car.d * 0.1)), throttle: x.phase === 'run' ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP); x.events.length = 0; };
  for (const car of ['rally-car', 'electric']) {
    const c: Choice = { ...FIRST_CHOICE, car, test: 'strip', ground: 'gravel' };
    let { race } = raceFor(c);
    for (let i = 0; i < 60 * 8; i++) step(race);
    for (const to of [{ weather: 'rain' }, { weather: 'fog' }, { weather: 'clear', hour: 'night' }, { hour: 'day' }] as const) {
      const next = raceFor({ ...c, ...to }), v0 = race.car.speed, y0 = race.car.pos[1], what = `${car} into ${JSON.stringify(to)}`;
      if ('weather' in to) assert.equal(next.r.conditions.weather, to.weather, what);
      carryRace(race, next.race, { parts: true, heat: false }); race = next.race; step(race);
      assert.ok(v0 > 10 && Math.abs(race.car.speed - v0) < 0.5, `${what}: ${v0} m/s, then ${race.car.speed}`);
      for (let i = 0; i < 30; i++) step(race);
      assert.equal(race.car.damage, 0, what); assert.ok(Math.abs(race.car.pos[1] - y0) < 0.5, what);
    }
  }
});

test('a car carried mid-corner on a stage into each step of each setting of its setup and of the aero kit drives on as the car not carried does: no hit, no jump in speed, height or rise, and an engine in the gear its rule gives (practice and the lab)', () => {
  let carried = 0;
  for (const car of ['rally-car', 'classic', 'electric']) {
    const base: Choice = { ...FIRST_CHOICE, car }, r0 = resolve(base), st = generateStage(r0.def, r0.world.land);
    const make = (c: Choice): Race => { const r = resolve(c); return createRace(st, r.vehicle, r.env, OPT, r.rivalCar); };
    const a = make(base), drive = keysDriver(0.9);
    let i = 0;
    for (; i < 60 * 120 && !(a.phase === 'run' && i > 600 && Math.abs(a.car.steerAngle) > 0.08 && a.car.speed > 12); i++) { raceStep(a, drive(a), STEP); a.events.length = 0; }
    assert.ok(i < 60 * 120, `${car}: no corner`);
    const changes: Partial<Choice>[] = [...TUNE_KEYS.flatMap(k => [-TUNE_MOST, -1, 1, TUNE_MOST].map(v => ({ [k]: v }))), ...KIT_STEPS.map(([, w]) => ({ wing: w }))];
    for (const ch of changes) {
      const c = { ...base, ...ch }, b = make(c), what = `${car} into ${JSON.stringify(ch)} at ${(a.car.speed * 3.6).toFixed(0)} km/h`;
      carryRace(a, b, ALL); carried++;
      const sa = a.car.spec, sb = b.car.spec;
      if (sb.powertrain === 'combustion') {
        // a gearbox geared otherwise: the gear its rule gives
        if (sa.powertrain === 'combustion' && (sb.final !== sa.final || sb.gears.some((g, n) => g !== sa.gears[n]))) assert.equal(b.car.gear, gearFor(sb, b.car.speedF), what);
        assert.ok(b.car.rpm <= sb.redline && b.car.rpm >= sb.idle, `${what}: ${b.car.rpm} rpm`);
      }
      // the same road and the same driver: beside a copy of the car not carried, for 2 s. Up and down, the two stay
      // within 0.2 m/s (chosen: measured at most 0.08, the electric's springs at ±2; with the change in ride height
      // put in three times over, 0.33 and more)
      const was = make(base); carryRace(a, was, ALL);
      const d0 = b.car.damage;
      for (let k = 0; k < 120; k++) {
        for (const x of [b, was]) { raceStep(x, drive(x), STEP); x.events.length = 0; }
        if (k === 0) assert.ok(Math.abs(b.car.speed - was.car.speed) < 0.5, `${what}: ${was.car.speed} m/s, carried ${b.car.speed}`);
        assert.ok(Math.abs(b.car.vel[1] - was.car.vel[1]) < 0.2, `${what}: rising ${b.car.vel[1]} against ${was.car.vel[1]} m/s at ${k}`);
        assert.ok(Math.abs(b.car.pos[1] - was.car.pos[1]) < 0.5, `${what}: ${b.car.pos[1]} against ${was.car.pos[1]} m at ${k}`);
      }
      for (const x of [...b.car.pos, ...b.car.vel, ...b.car.w, b.car.rpm, b.car.speed]) assert.ok(Number.isFinite(x), what);
      assert.equal(b.car.damage, d0, `${what}: hurt`);
    }
  }
  assert.ok(carried >= 3 * 20, `${carried} carried`);
});
