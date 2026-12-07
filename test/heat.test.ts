// Heat: the brakes and the electric motors warm with the work they do, and the air and radiation cool them. Each
// answer here is worked out from the numbers of the part and of the world, on the flat pad (pad.ts), and each run is
// made with the substep of the game and with half of it.
//
// The laws are written out again here, not imported: a change to the model must change them on purpose.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/game/stepper.ts';
import { DOME_TEMPERATURE, EARTH, MOON, TITAN, WORLDS, underDome, type Environment } from '../src/sim/environment.ts';
import { makeCar, type Car, type Input, type Options } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES, setUpFor, type Thermal, type Vehicle } from '../src/sim/vehicle.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const STEPS = [STEP / 4, STEP / 8] as const;      // the substep of the game, and half of it
const PAD = makePad('tarmac');
const RAW: Options = { aids: false, auto: false }, AIDED: Options = { aids: true, auto: false };
const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}% (it is ${((actual / expected - 1) * 100).toFixed(3)}% off)`);

// ---- the model's laws ----
const SIGMA = 5.670374419e-8;
/** Forced convection, as a share of what it is in air of 1.2 kg/m³ at 30 m/s. */
const flow = (rho: number, v: number): number => (rho * v / 36) ** 0.8;
/** Natural convection, as a share of what it is in air of 1.2 kg/m³ under 9.81 m/s². */
const rise = (rho: number, g: number): number => Math.sqrt(rho / 1.2) * (g / 9.81) ** 0.25;
const REDUCTION = 0.97;

/** The vehicle with parts that heat goes into as `brake` and `motor` say, and a tyre that grips as it is told. */
function heated<V extends Vehicle>(vehicle: V, brake: Partial<Thermal>, motor: Partial<Thermal> = {}, road: { kp?: number; rr?: number } = {}): V {
  const v = padVehicle(vehicle, 'tarmac', { road });
  Object.assign(v.brakeHeatF, brake); Object.assign(v.brakeHeatR, brake);
  if (v.powertrain === 'electric') for (const m of [v.front, v.rear]) if (m) Object.assign(m.heat, motor);
  return v;
}
/** In neutral, so that no engine brakes or drives the wheels. */
function neutral(c: Car): Car { c.gear = 0; return c; }

test('every part starts at the temperature of the world, and a dome keeps its air at 20 °C', () => {
  const st = generateStage(STAGES[0]!);
  for (const env of [...WORLDS, ...WORLDS.map(underDome)]) for (const v of VEHICLES) {
    const c = makeCar(st, v, env);
    assert.ok(c.wheel.every(w => w.brakeTemp === env.temperature) && c.motorTemp.every(t => t === env.temperature), `${v.id} on ${env.id}`);
  }
  assert.equal(underDome(EARTH), EARTH);
  for (const w of WORLDS.slice(1)) assert.equal(underDome(w).temperature, DOME_TEMPERATURE);
  assert.ok(WORLDS.every(w => w.temperature > 0) && TITAN.temperature < 100 && MOON.temperature > EARTH.temperature);
});

// ---- cooling ----

for (const env of [EARTH, { ...EARTH, id: 'Titan\'s air and gravity', airDensity: TITAN.airDensity, gravity: TITAN.gravity }]) test(`a hot brake on a car that stands cools in still air (${env.id}) as Newton's law says, by natural convection`, () => {
  const T0 = 700, seconds = 60;
  for (const h of STEPS) {
    const v = heated(RALLY_CAR, { eA: 0 }), c = padCar(PAD, v, env);
    c.hold = true;
    for (let i = 0; i < 1 / h; i++) step(c, NOTHING, RAW, h);      // at rest first
    for (const w of c.wheel) w.brakeTemp = T0;
    for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
    for (const w of c.wheel) {
      const th = w.front ? v.brakeHeatF : v.brakeHeatR, k = th.still * rise(env.airDensity, env.gravity) / th.cap;
      within(w.brakeTemp - env.temperature, (T0 - env.temperature) * Math.exp(-k * seconds), 1e-4, `${w.front ? 'front' : 'rear'}, step ${h}`);
    }
  }
});

test('the air that a moving car blows over a brake cools it in proportion to (density × speed) to the power 0.8', () => {
  const T0 = 700, seconds = 20;
  for (const h of STEPS) for (const speed of [10, 30]) for (const rho of [0.6, 1.2]) {
    const env: Environment = { ...EARTH, id: 'air of ' + rho, airDensity: rho };
    const v = heated({ ...RALLY_CAR, cdA: 0, clA: 0 }, { eA: 0 }, {}, { rr: 0 }), c = neutral(padCar(PAD, v, env));
    launch(c, speed);
    for (const w of c.wheel) w.brakeTemp = T0;
    for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
    within(c.speed, speed, 1e-3, 'the car rolls on at its speed');
    for (const w of c.wheel) {
      const th = w.front ? v.brakeHeatF : v.brakeHeatR, k = (th.hA * flow(rho, speed) + th.still * rise(rho, env.gravity)) / th.cap;
      within(w.brakeTemp - env.temperature, (T0 - env.temperature) * Math.exp(-k * seconds), 2e-4, `${speed} m/s in air of ${rho} kg/m³, step ${h}`);
    }
  }
});

test('in no air a hot brake cools by radiation alone: 1/T³ grows in proportion to the time', () => {
  // with surroundings at 3 K, as in the shade under a black sky
  const env: Environment = { id: 'vacuum, 3 K', gravity: MOON.gravity, airDensity: 0, oxygen: 0, temperature: 3 }, T0 = 900, seconds = 300;
  for (const h of STEPS) {
    const v = heated(RALLY_CAR, {}), c = padCar(PAD, v, env);
    c.hold = true;
    for (const w of c.wheel) w.brakeTemp = T0;
    for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
    for (const w of c.wheel) {
      const th = w.front ? v.brakeHeatF : v.brakeHeatR;
      within(w.brakeTemp, (T0 ** -3 + 3 * th.eA * SIGMA * seconds / th.cap) ** (-1 / 3), 1e-4, `${w.front ? 'front' : 'rear'}, step ${h}`);
    }
  }
  // and in the Moon's own surroundings it comes to their temperature, and no lower
  const c = padCar(PAD, RALLY_CAR, MOON);
  c.hold = true;
  for (const w of c.wheel) w.brakeTemp = 200;
  for (let i = 0; i < 600 / STEP; i++) step(c, NOTHING, RAW, STEP);
  for (const w of c.wheel) assert.ok(w.brakeTemp > 200 && w.brakeTemp < MOON.temperature, 'a cold brake warms toward the Moon\'s surroundings: ' + w.brakeTemp);
});

// ---- the energy that goes into the parts ----

/** A car high in the air, where nothing touches its wheels, with no couplings between them, so that each wheel turns
 *  by itself: what turns a wheel and what brakes it is all there is. */
function flying<V extends Vehicle>(vehicle: V): { v: V; c: Car } {
  const env: Environment = { ...EARTH, id: 'no air', airDensity: 0, oxygen: 0 };
  const v = heated({ ...vehicle, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 0, diffRMax: 0 }, { hA: 0, still: 0, eA: 0 }, { hA: 0, still: 0, eA: 0 });
  const c = padCar(PAD, v, env);
  c.pos[1] += 200;
  return { v, c };
}

test('a wheel that spins in the air and is braked to a stop puts all its energy of turning into its brake', () => {
  for (const h of STEPS) {
    const { v, c } = flying(RALLY_CAR);
    neutral(c);
    c.wheel.forEach((w, i) => { w.omega = 40 + 10 * i; });
    const T = c.wheel.map(w => w.brakeTemp), turning = c.wheel.map(w => 0.5 * v.wheelI * w.omega * w.omega);
    for (let i = 0; i < 1 / h; i++) step(c, { steer: 0, throttle: 0, brake: 0.5, analog: true }, RAW, h);
    assert.ok(c.onGround === 0 && c.wheel.every(w => w.omega === 0), 'the wheels stopped in the air');
    c.wheel.forEach((w, i) => within((w.front ? v.brakeHeatF : v.brakeHeatR).cap * (w.brakeTemp - T[i]!), turning[i]!, 1e-9, `wheel ${i}, step ${h}`));
  }
});

/** The energy of motion of the car: the body's, and that of the wheels. */
function energy(c: Car): number {
  const v = c.vel, w = c.w, sp = c.spec, I = sp.I;
  const wr = w[0] * c.right[0] + w[1] * c.right[1] + w[2] * c.right[2], wu = w[0] * c.up[0] + w[1] * c.up[1] + w[2] * c.up[2], wb = -(w[0] * c.fwd[0] + w[1] * c.fwd[1] + w[2] * c.fwd[2]);
  return 0.5 * sp.mass * (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) + 0.5 * (I[0] * wr * wr + I[1] * wu * wu + I[2] * wb * wb)
    + c.wheel.reduce((sum, wh) => sum + 0.5 * sp.wheelI * wh.omega * wh.omega, 0);
}

test('what the brakes take from a car that stops on its wheels is heat in the brakes: its energy of motion, less what the air and the rolling took', () => {
  // A stiff tyre, whose slip takes less than 1% of the energy, and no couplings between the wheels, which would take some too.
  const brakeHeat = (c: Car, T: number[]): number => c.wheel.reduce((sum, w, i) => sum + (w.front ? c.spec.brakeHeatF : c.spec.brakeHeatR).cap * (w.brakeTemp - T[i]!), 0);
  for (const [rho, rr] of [[0, 0], [1.2, 0.013]] as const) for (const h of STEPS) {
    const env: Environment = { ...EARTH, id: 'air of ' + rho, airDensity: rho, oxygen: 0 }, pedal: Input = { steer: 0, throttle: 0, brake: 0.3, analog: true };
    const v = heated({ ...RALLY_CAR, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 0, diffRMax: 0 }, { hA: 0, still: 0, eA: 0 }, {}, { kp: 0.05, rr });
    const c = neutral(padCar(PAD, v, env));
    launch(c, 25);
    for (let i = 0; i < 0.5 / h; i++) step(c, NOTHING, RAW, h);
    const T = c.wheel.map(w => w.brakeTemp), e0 = energy(c);
    let lost = 0;      // to the air's drag and to the tyres' rolling resistance
    for (let i = 0; i < 12 / h && c.speed > 0.05; i++) {
      const a = c.speed, roll = c.wheel.reduce((sum, w) => sum + w.load, 0) * rr * Math.min(a, 1);
      step(c, pedal, RAW, h);
      const b = c.speed;
      lost += h * (0.5 * rho * v.cdA * (a * a * a + b * b * b) / 2 + roll * (a + b) / 2);
    }
    for (let i = 0; i < 2 / h; i++) step(c, pedal, RAW, h);      // stopped, and settled
    within(brakeHeat(c, T), e0 - energy(c) - lost, 0.01, `in air of ${rho} kg/m³ with rolling resistance ${rr}, step ${h}`);
  }
});

test('a motor turns the share of its power that its efficiency does not pass on into heat, driving and braking', () => {
  // in the air, the motors' work goes into the wheels and the rotors, which turn with them
  for (const h of STEPS) {
    const { v, c } = flying(ELECTRIC), m = v.front!, n = v.rear!;
    const motors = (): number => m.heat.cap * c.motorTemp[0] + n.heat.cap * c.motorTemp[1];
    const turning = (): number => c.wheel.reduce((sum, w) => { const r = w.front ? m : n; return sum + 0.5 * (v.wheelI + r.inertia * r.ratio * r.ratio / 2) * w.omega * w.omega; }, 0);
    // driving: the wheels get REDUCTION of what the shafts give, and the motors lose (1/efficiency - 1) of what they give
    let q0 = motors(), e0 = turning();
    for (let i = 0; i < 0.6 / h; i++) step(c, { steer: 0, throttle: 0.5, brake: 0, analog: true }, RAW, h);
    const gained = turning() - e0;
    assert.ok(c.onGround === 0 && gained > 1000, 'the wheels spun up in the air: ' + gained);
    within(motors() - q0, gained / REDUCTION * (1 / m.efficiency - 1), 2e-3, `driving, step ${h}`);
    // braking with the motors alone, once the pedal is up: they take REDUCTION of what the wheels give, and lose (1 - efficiency) of it
    for (let i = 0; i < 0.05 / h; i++) step(c, NOTHING, RAW, h);
    q0 = motors(); e0 = turning();
    for (let i = 0; i < 0.6 / h; i++) step(c, NOTHING, RAW, h);
    const given = e0 - turning();
    assert.ok(c.onGround === 0 && given > 0.1 * gained, 'the motors took back some of it: ' + given);
    within(motors() - q0, given / REDUCTION * (1 - m.efficiency), 2e-3, `braking, step ${h}`);
  }
});

// ---- what is not a part of the driving ----

test('the parts that heat goes into are what they are on any world: setUpFor leaves them as they are', () => {
  for (const v of VEHICLES) for (const env of WORLDS) {
    const s = setUpFor(v, env.gravity);
    assert.deepEqual([s.brakeHeatF, s.brakeHeatR], [v.brakeHeatF, v.brakeHeatR], `${v.id} on ${env.id}`);
    if (s.powertrain === 'electric' && v.powertrain === 'electric') for (const k of ['front', 'rear'] as const) assert.deepEqual([s[k]!.heat, s[k]!.efficiency], [v[k]!.heat, v[k]!.efficiency], `${v.id} on ${env.id}: ${k} motor`);
  }
});

test('every number of a part that heat goes into, and every motor\'s efficiency, changes the temperatures', () => {
  // on the pad in Earth's air: full throttle, then hard on the brakes, then rolling on and cooling
  const run = (vehicle: Vehicle): number[] => {
    const c = padCar(PAD, vehicle, EARTH);
    for (let i = 0; i < 360; i++) step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, AIDED, STEP);
    for (let i = 0; i < 90; i++) step(c, { steer: 0, throttle: 0, brake: 1, analog: true }, AIDED, STEP);
    for (let i = 0; i < 240; i++) step(c, { steer: 0, throttle: 0.4, brake: 0, analog: true }, AIDED, STEP);
    return [...c.wheel.map(w => w.brakeTemp), ...c.motorTemp];
  };
  const parts = (v: Vehicle): [string, Record<string, number>][] => {
    const list: [string, object][] = [['brakeHeatF', v.brakeHeatF], ['brakeHeatR', v.brakeHeatR]];
    if (v.powertrain === 'electric') list.push(['front', v.front!], ['front.heat', v.front!.heat], ['rear', v.rear!], ['rear.heat', v.rear!.heat]);
    return list.map(([name, o]) => [name, o as Record<string, number>]);
  };
  for (const vehicle of [RALLY_CAR, ELECTRIC]) {
    const base = run(vehicle), dead: string[] = [];
    let count = 0;
    parts(vehicle).forEach(([name, part], p) => {
      for (const key of Object.keys(part)) {
        if ((name === 'front' || name === 'rear') && key !== 'efficiency') continue;
        const v = structuredClone(vehicle), o = parts(v)[p]![1];
        o[key] = o[key]! * (key === 'efficiency' ? 0.99 : 1.07); count++;
        if (run(v).every((t, i) => t === base[i])) dead.push(name + '.' + key);
      }
    });
    assert.ok(count >= 8, vehicle.id + ': ' + count + ' numbers');
    assert.deepEqual(dead, [], vehicle.id + ': numbers that changed no temperature');
    assert.ok(base.slice(0, 4).every(t => t > EARTH.temperature + 1), vehicle.id + ': the brakes warmed: ' + base.join(', '));
  }
});
