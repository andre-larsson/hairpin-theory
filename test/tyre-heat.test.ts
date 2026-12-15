// The tyres' temperature and the battery's charge (sim/physics.ts: "the tyre's heat", tyreShare, batteryGive,
// batteryTake, drawn): the heat that goes into a tyre is the energy the car loses at its patch, a compound grips by
// its temperature above the air it is made for, and the battery gives and takes the motors' work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, MARS, MOON, TITAN, underDome, type Environment } from '../src/sim/environment.ts';
import { batteryGive, batteryTake, makeCar, placeCar, tyreShare, type Car } from '../src/sim/physics.ts';
import { MOUNTAIN_STAGES, STAGES } from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, RALLY_CAR, setUpFor, type ElectricVehicle, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, keysDriver, runRace } from './support.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
const AIRLESS: Environment = { ...EARTH, name: 'a test', id: 'no air', airDensity: 0 };
const near = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);
/** The tyres' heat with no cooling: what goes in stays. */
const SEALED = { ...CLASSIC.tyreHeat!, hA: 0, still: 0, eA: 0 };
const kinetic = (c: Car): number => 0.5 * c.spec.mass * (c.vel[0] ** 2 + c.vel[1] ** 2 + c.vel[2] ** 2) + c.wheel.reduce((e, w) => e + 0.5 * c.spec.wheelI * w.omega * w.omega, 0);
const tyreHeat = (c: Car, t0: number): number => c.wheel.reduce((e, w) => e + c.spec.tyreHeat!.cap * (w.tyreTemp - t0), 0);

/** A car settled at rest on the pad. */
function settled(vehicle: Vehicle, env: Environment): Car {
  const c = padCar(makePad('gravel'), vehicle, env);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  c.hold = false;
  return c;
}

test('the heat that goes into the tyres is the energy the car loses at their patches', () => {
  // On locked wheels, with no rolling resistance, all of what the car loses is the tyres' sliding, and the tyres take
  // their share of it, `slide`; rolling in neutral, all of it is their rolling resistance, and they take all of it.
  const locked: Vehicle = padVehicle({ ...RALLY_CAR, spinAxis: [-1, 0, 0], tyreHeat: SEALED }, 'gravel', { road: { rr: 0 } });
  const c = settled(locked, AIRLESS), t0 = c.wheel[0].tyreTemp;
  launch(c, 20); c.gear = 0;
  for (const w of c.wheel) w.omega = 0;
  const e0 = kinetic(c);
  for (let i = 0; i < 1.5 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  assert.ok(c.speed > 1, 'still sliding');
  near(tyreHeat(c, t0), SEALED.slide * (e0 - kinetic(c)), 0.005, 'sliding');
  const rolling: Vehicle = padVehicle({ ...RALLY_CAR, spinAxis: [-1, 0, 0], tyreHeat: SEALED }, 'gravel');
  const r = settled(rolling, AIRLESS), r0 = r.wheel[0].tyreTemp;
  launch(r, 20); r.gear = 0;
  const f0 = kinetic(r);
  for (let i = 0; i < 4 / H; i++) step(r, IDLE, RAW, H);
  // the little that the free wheels slide as they slow goes half into the ground: within 1%
  near(tyreHeat(r, r0), f0 - kinetic(r), 0.01, 'rolling');
});

test('in no air a tyre cools by radiation alone, and in Titan\'s thick cold air it stays at the air\'s temperature', () => {
  const th = CLASSIC.tyreHeat!, SIGMA = 5.670374419e-8;
  const c = settled(padVehicle(CLASSIC, 'gravel'), { ...MOON }), ta = MOON.temperature, t0 = ta + 60;
  for (const w of c.wheel) w.tyreTemp = t0;
  step(c, IDLE, RAW, H);
  near(t0 - c.wheel[0].tyreTemp, H * th.eA * SIGMA * (t0 ** 4 - ta ** 4) / th.cap, 1e-6, 'radiation');
  // the electric car on Titan's north-cut: its tyres stay within 3 K of the air
  const st = generateStage(STAGES[0]!, TITAN.land), race = createRace(st, ELECTRIC, TITAN, { aids: true, auto: true }), drive = autopilot(0.9);
  let most = 0;
  for (let t = 0; t < 120 / STEP; t++) {
    raceStep(race, race.phase === 'run' ? drive(race) : IDLE, STEP); race.events.length = 0;
    for (const w of race.car.wheel) most = Math.max(most, w.tyreTemp - TITAN.temperature);
  }
  assert.ok(most > 0 && most < 3, `the tyres rose at most ${most.toFixed(2)} K above Titan's air`);
});

test('a compound grips by its temperature above the air it is made for, and is made for the world\'s air', () => {
  const w = { warm: 20, cold: 0.9, hot: 100, limit: 150, least: 0.8 }, base = 250;
  assert.equal(tyreShare(base, base, w), 0.9); assert.equal(tyreShare(base - 30, base, w), 0.9);
  assert.equal(tyreShare(base + 10, base, w), 0.95);
  assert.equal(tyreShare(base + 20, base, w), 1); assert.equal(tyreShare(base + 100, base, w), 1);
  assert.ok(Math.abs(tyreShare(base + 125, base, w) - 0.9) < 1e-12); assert.equal(tyreShare(base + 200, base, w), 0.8);
  const st = generateStage(STAGES[2]!);
  for (const env of [EARTH, MARS, underDome(MOON), underDome(TITAN)]) {
    const c = makeCar(st, CLASSIC, env);
    assert.equal(c.tyreBase, env.temperature); assert.equal(c.tyreWindow, CLASSIC.tyreHeat!.window.tarmac);
  }
  // on the Moon and Titan, too cold at their coldest hour for any rubber, the tyres are springs, whose grip does not go
  // by their temperature (sim/vehicle.ts: tyreMaterialOf)
  for (const env of [MOON, TITAN]) assert.equal(makeCar(st, CLASSIC, env).tyreWindow, undefined, env.id);
  assert.equal(makeCar(st, RALLY_CAR, EARTH).tyreWindow, undefined, 'the reference\'s car has none');
  // cold tyres: a car that starts a tarmac stage with them grips less until they warm
  const c = makeCar(st, CLASSIC, EARTH);
  assert.equal(tyreShare(c.wheel[0].tyreTemp, c.tyreBase, c.tyreWindow!), CLASSIC.tyreHeat!.window.tarmac.cold);
});

test('a compound for another world is made for the heat its gravity puts into the tyres, and from cold a driver gets round', () => {
  const r = MOON.gravity / ELECTRIC.setupGravity, moon = setUpFor(ELECTRIC, MOON.gravity).tyreHeat!.window, earth = ELECTRIC.tyreHeat!.window;
  for (const k of Object.keys(earth) as (keyof typeof earth)[]) {
    assert.deepEqual(moon[k], { ...earth[k], warm: earth[k].warm * r, hot: earth[k].hot * r, limit: earth[k].limit * r }, k);
  }
  assert.equal(setUpFor(ELECTRIC, EARTH.gravity), ELECTRIC, 'on Earth the car is itself');
  // on Mars, from cold, on the world's land, the driver with keys has at most one reset (until 2026-12-15 this was
  // Titan, with at most one where Earth's compound had 2; Titan's tyres are springs now, which have no window)
  const st = generateStage(STAGES[0]!, MARS.land), race = createRace(st, setUpFor(ELECTRIC, MARS.gravity), MARS, { aids: true, auto: true });
  const { resets } = runRace(race, keysDriver(0.85));
  assert.ok(race.result && resets <= 1, `it finishes with ${resets} resets`);
});

test('the battery gives what the motors draw and takes back what they give, through their efficiency', () => {
  // With the motors' cooling sealed, their heat is their loss: (1/η - 1) of their work when they drive, and (1 - η)
  // of it when they brake; the battery gives 1/η of it, and takes back η of it.
  const sealed = (m: ElectricVehicle['front']) => m && { ...m, heat: { ...m.heat, hA: 0, still: 0, eA: 0 } };
  const car: ElectricVehicle = { ...ELECTRIC, front: sealed(ELECTRIC.front), rear: sealed(ELECTRIC.rear) }, eta = car.front!.efficiency;
  assert.equal(car.rear!.efficiency, eta);
  const c = settled(padVehicle(car, 'gravel'), AIRLESS), heat = (): number => car.front!.heat.cap * c.motorTemp[0] + car.rear!.heat.cap * c.motorTemp[1];
  let q0 = heat(), e0 = c.charge;
  for (let i = 0; i < 3 / H; i++) step(c, { ...IDLE, throttle: 0.6 }, RAW, H);
  near(e0 - c.charge, (heat() - q0) / (1 - eta), 1e-9, 'drawn while it drives');
  for (let i = 0; i < 0.1 / H; i++) step(c, IDLE, RAW, H);      // the pedal comes up: for a moment the motors still drive
  q0 = heat(); e0 = c.charge;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  near(c.charge - e0, (heat() - q0) * eta / (1 - eta), 1e-9, 'taken back while it brakes');
});

test('a battery low on charge gives the motors less, a full one takes back nothing, and an empty one moves nothing', () => {
  const b = ELECTRIC.battery!, c = makeCar(generateStage(STAGES[0]!), ELECTRIC, EARTH);
  assert.equal(c.charge, b.start * b.capacity);
  const at = (share: number): [number, number] => { c.charge = share * b.capacity; return [batteryGive(c), batteryTake(c)]; };
  assert.deepEqual(at(b.start), [1, 1]); assert.deepEqual(at(b.low), [1, 1]); assert.deepEqual(at(b.high), [1, 1]);
  assert.deepEqual(at(0), [0, 1]); assert.deepEqual(at(1), [1, 0]);
  const [give] = at(b.low / 2), [, take] = at((1 + b.high) / 2);
  assert.ok(Math.abs(give - 0.5) < 1e-12 && Math.abs(take - 0.5) < 1e-12);
  // no more than the same car rolls in neutral, as its body still settles on its springs, by some micrometres a second
  const empty = settled(padVehicle(ELECTRIC, 'gravel'), AIRLESS), free = settled(padVehicle(ELECTRIC, 'gravel'), AIRLESS);
  empty.charge = 0; free.gear = 0;
  for (let i = 0; i < 2 / H; i++) { step(empty, { ...IDLE, throttle: 1 }, RAW, H); step(free, { ...IDLE, throttle: 1 }, RAW, H); }
  assert.ok(empty.speed < 1e-5 && Math.abs(empty.speed - free.speed) < 1e-7, `an empty battery moves nothing: ${empty.speed} m/s, in neutral ${free.speed}`);
  // full: coasting with the throttle closed, the motors take back nothing, as motors that take back nothing
  const coast = (v: ElectricVehicle, charge: number): number => {
    const k = settled(padVehicle(v, 'gravel'), AIRLESS);
    k.charge = charge; launch(k, 15);
    for (let i = 0; i < 2 / H; i++) step(k, IDLE, RAW, H);
    return k.speed;
  };
  const none: ElectricVehicle = { ...ELECTRIC, front: { ...ELECTRIC.front!, regenTorque: 0 }, rear: { ...ELECTRIC.rear!, regenTorque: 0 } };
  assert.equal(coast(ELECTRIC, b.capacity), coast(none, b.capacity));
  assert.ok(coast(ELECTRIC, b.start * b.capacity) < coast(none, b.start * b.capacity) - 0.5, 'and from its start it takes back');
});

test('from a low charge, what the motors take back on the mountain stage gets the car down faster', () => {
  // From 15% of its charge, the electric car with the autopilot: with the motors taking back as they do, against
  // motors that take back nothing, which run the battery below the share where it gives them less.
  const st = generateStage(MOUNTAIN_STAGES[0]!);
  const run = (v: ElectricVehicle): { time: number; left: number } => {
    const race = createRace(st, { ...v, battery: { ...v.battery!, start: 0.15 } }, EARTH, { aids: true, auto: true }), drive = autopilot(0.9);
    for (let t = 0; t < 100000 && race.phase !== 'done'; t++) { raceStep(race, race.phase === 'run' ? drive(race) : IDLE, STEP); race.events.length = 0; }
    assert.ok(race.result);
    return { time: race.result.time, left: race.car.charge };
  };
  const regen = run(ELECTRIC), none = run({ ...ELECTRIC, front: { ...ELECTRIC.front!, regenTorque: 0 }, rear: { ...ELECTRIC.rear!, regenTorque: 0 } });
  assert.ok(regen.time < none.time * 0.985, `with the motors taking back ${regen.time.toFixed(1)} s, without ${none.time.toFixed(1)} s`);
  assert.ok(regen.left > none.left, 'and more is left');
});

test('a reset keeps the tyres\' temperature and the battery\'s charge', () => {
  const st = generateStage(STAGES[0]!), c = makeCar(st, ELECTRIC, EARTH);
  c.charge = 0.42 * ELECTRIC.battery!.capacity;
  c.wheel.forEach((w, i) => { w.tyreTemp = 300 + 10 * i; });
  placeCar(c, st.startS + 500, 0);
  assert.equal(c.charge, 0.42 * ELECTRIC.battery!.capacity);
  assert.deepEqual(c.wheel.map(w => w.tyreTemp), [300, 310, 320, 330]);
});
