// The simulation against answers that physics gives without it, on a flat pad (pad.ts): how long a thrown car
// flies, how far a braking car slides, how hard a car corners, how fast it goes. Each answer is worked out here
// from the numbers of the vehicle and of the world, and each run is made twice: with the substep of the game
// (1/240 s) and with half of it. The two must agree, so that the answer does not hang on the step.
//
// The laws of the tyre and of the driveline are written out again below, not imported: these tests say what the
// model is, and a change to the model must change them on purpose.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, MARS, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import type { Car, Input, Options } from '../src/sim/physics.ts';
import type { Stage, Surface } from '../src/sim/stage.ts';
import { DEG, TAU, clamp, type Vec3 } from '../src/sim/util.ts';
import { CLASSIC, ELECTRIC, FRONT_DRIVE, RALLY_CAR, setUpFor, type CombustionVehicle, type Tyre, type TyreGrip, type Vehicle } from '../src/sim/vehicle.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const STEPS = [STEP / 4, STEP / 8] as const;      // the substep of the game, and half of it
const AIRLESS = (gravity: number): Environment => ({ name: 'a test', id: 'no air, ' + gravity, gravity, airDensity: 0, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land });
/** Earth's air under another gravity: for a test that needs an engine that burns its fuel in the air, with a car that
 *  the air does not touch (`dragless`), so that it drives as in no air. */
const BREATHABLE = (gravity: number): Environment => ({ name: 'a test', id: 'breathable air, ' + gravity, gravity, airDensity: EARTH.airDensity, oxygen: EARTH.oxygen, temperature: EARTH.temperature, land: EARTH.land });
const dragless = <V extends Vehicle>(v: V): V => ({ ...v, cdA: 0, clA: 0 });
/** An engine that lies across the car. One that lies along it is a gyroscope that turns the car a little as it
 *  pitches, and a car whose wheels slide, as when they lock or spin, does not come back from a turn: for a run that
 *  must go straight with no one steering. */
const ACROSS: Vec3 = [-1, 0, 0];
const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const RAW: Options = { aids: false, auto: false }, AIDED: Options = { aids: true, auto: false };
const PADS: Record<Surface, Stage> = { gravel: makePad('gravel'), snow: makePad('snow'), tarmac: makePad('tarmac') };
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}% (it is ${((actual / expected - 1) * 100).toFixed(3)}% off)`);

// ---- the model's laws ----
const FRONT = 0.96;                                // the front tyres grip this much of what the rear tyres do
const DRIVELINE = 0.9 * 0.9;                       // of the engine's torque, what reaches the wheels
const LATERAL = 0.86;                              // of the grip it counts on, what the pace asks for in a corner
/** How the grip changes with the load on the wheel. */
const loadFactor = (tyre: Tyre, load: number): number => clamp(1.08 - 0.08 * load / tyre.load, 0.85, 1.1);
/** The force of a tyre at slip rho, as a part of its peak, which is at rho = 1. */
const curve = (g: TyreGrip, rho: number): number => { const b = 2 * rho / (1 + rho * rho); return rho < 1 ? b : g.fall + (1 - g.fall) * b; };
const torqueAt = (v: CombustionVehicle, rpm: number): number => {
  const T = v.torque;
  if (rpm <= T[0]![0]) return T[0]![1];
  for (let i = 1; i < T.length; i++) if (rpm <= T[i]![0]) { const a = T[i - 1]!, b = T[i]!; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]); }
  return 100;
};

/** A car that has come to rest on the pad. */
function rested(surface: Surface, vehicle: Vehicle, env: Environment, h: number): Car {
  const c = padCar(PADS[surface], vehicle, env);
  c.hold = true;
  for (let i = 0; i < 2 / h; i++) step(c, NOTHING, RAW, h);
  c.hold = false;
  return c;
}

// ---- flight ----

for (const env of [MOON, AIRLESS(9.81), AIRLESS(24.79)]) test(`a thrown car flies as long, as far and as high as its speed and a gravity of ${env.gravity} say`, () => {
  const up = 8, along = 20, time = 2 * up / env.gravity;
  const flight = (h: number): { time: number; range: number; apex: number } => {
    const c = padCar(PADS.gravel, RALLY_CAR, env);
    c.pos[1] += 40;
    const y0 = c.pos[1], z0 = c.pos[2];
    launch(c, along); c.vel[1] = up;
    for (let n = 1, apex = 0; ; n++) {
      assert.ok(n < 60 / h, 'it comes down');
      const y = c.pos[1], z = c.pos[2];
      step(c, NOTHING, RAW, h);
      assert.equal(c.onGround, 0, 'it stays in the air');
      apex = Math.max(apex, c.pos[1] - y0);
      if (c.pos[1] <= y0) { const f = (y - y0) / (y - c.pos[1]); return { time: (n - 1 + f) * h, range: z0 - (z + (c.pos[2] - z) * f), apex }; }      // back at the height it was thrown from
    }
  };
  const [a, b] = STEPS.map(h => ({ h, ...flight(h) })) as [ReturnType<typeof flight> & { h: number }, ReturnType<typeof flight> & { h: number }];
  // The speed is stepped before the position, so a flight is one step short: an error of the first order, and
  // nothing else. Each number is off by what one step is worth, and by half of that with half the step.
  for (const r of [a, b]) {
    within(time - r.time, r.h, 0.01, 'the time is one step short');
    within(along * time - r.range, along * r.h, 0.01, 'the range is one step short');
    within(up * up / (2 * env.gravity) - r.apex, up * r.h / 2, 0.01, 'the top is half a step of climbing short');
  }
  within((time - b.time) / (time - a.time), 0.5, 0.01, 'half the step, half the error');
});

test('a car that spins in the air turns through the angle that its spin and the time say', () => {
  // About its up axis and about its right axis: around each of them the car is balanced, so the spin stays as it is.
  // Nothing spins inside it: an idling crankshaft is a gyroscope, and would turn the axis (see the next test).
  const still: Vehicle = { ...RALLY_CAR, engineI: 0 };
  for (const axis of ['up', 'right'] as const) {
    const spin = 2.5, time = 2, turned = (h: number): number => {
      const c = padCar(PADS.gravel, still, AIRLESS(0));
      c.pos[1] += 40;
      const about = c[axis].slice(), from = c.fwd.slice();
      c.w = [about[0]! * spin, about[1]! * spin, about[2]! * spin];
      step(c, NOTHING, RAW, h);      // the car's axes are those of the start of its last substep: one step, and they turn with it
      let angle = 0;
      for (let n = 0; n < time / h; n++) {
        const f = c.fwd.slice();
        step(c, NOTHING, RAW, h);
        // the angle from the last nose to this one, around the axis
        const cross = [f[1]! * c.fwd[2] - f[2]! * c.fwd[1], f[2]! * c.fwd[0] - f[0]! * c.fwd[2], f[0]! * c.fwd[1] - f[1]! * c.fwd[0]];
        angle += Math.atan2(cross[0]! * about[0]! + cross[1]! * about[1]! + cross[2]! * about[2]!, f[0]! * c.fwd[0] + f[1]! * c.fwd[1] + f[2]! * c.fwd[2]);
      }
      assert.ok(Math.abs(c[axis][0] - about[0]!) + Math.abs(c[axis][1] - about[1]!) + Math.abs(c[axis][2] - about[2]!) < 1e-9, axis + ': the axis stays where it was');
      assert.ok(from[0] !== c.fwd[0] || from[1] !== c.fwd[1], axis + ': the nose has moved');
      return angle;
    };
    for (const h of STEPS) within(turned(h), spin * time, 1e-4, axis + ', a step of ' + h);
  }
});

// ---- braking ----

/** The distance that the car needs from v0 to v1 m/s with the brake pedal down, and whether every wheel stood still all that way. */
function brakingDistance(c: Car, opt: Options, h: number, v0: number, v1: number): { d: number; locked: boolean } {
  launch(c, v0 * 1.4); c.gear = 0;      // out of gear: the engine does not brake
  let from = NaN, locked = true;
  for (let n = 0; n < 60 / h; n++) {
    const v = c.speed, z = c.pos[2];
    step(c, { steer: 0, throttle: 0, brake: 1, analog: true }, opt, h);
    const at = (speed: number): number => z + (c.pos[2] - z) * (v - speed) / (v - c.speed);
    if (v > v0 && c.speed <= v0) from = at(v0);
    else if (from === from && c.wheel.some(w => w.omega !== 0)) locked = false;
    if (v > v1 && c.speed <= v1) return { d: from - at(v1), locked };
  }
  throw new Error('the car did not slow to ' + v1 + ' m/s');
}
/** The force that slows a car with four locked wheels, by the balance of forces and with no simulation. The tyres
 *  push back at the ground and the mass pushes on at its height H, so the front axle carries more and the rear
 *  less; and a tyre grips a little less for each newton more. `weight` is the weight and the downforce. */
function lockedForce(v: Vehicle, surface: Surface, weight: number, H: number): number {
  const tyre = v.tyres[surface], g = tyre.grip[0], L = v.a + v.b, slide = g.mu * curve(g, 1 / g.kp);
  let F = weight * g.mu;
  for (let i = 0; i < 50; i++) {
    const front = (weight * v.b + F * H) / L, rear = (weight * v.a - F * H) / L;
    F = (FRONT * slide * loadFactor(tyre, front / 2) + g.rr) * front + (slide * loadFactor(tyre, rear / 2) + g.rr) * rear;
  }
  return F;
}

test('with locked wheels a car stops in the distance that its grip and the gravity give', () => {
  const v0 = 30, v1 = 5;
  for (const car of [padVehicle(RALLY_CAR, 'gravel'), padVehicle(CLASSIC, 'gravel')]) for (const env of [AIRLESS(9.81), AIRLESS(3.71), MOON]) {
    const runs = STEPS.map(h => { const c = rested('gravel', car, env, h); return { ...brakingDistance(c, RAW, h, v0, v1), H: c.rideH }; });
    const F = lockedForce(car, 'gravel', car.mass * env.gravity, runs[0]!.H), expected = car.mass * (v0 * v0 - v1 * v1) / (2 * F);      // v² = v0² - 2 (F / m) d
    for (const r of runs) { assert.ok(r.locked, `${car.id}, ${env.id}: the wheels stay locked`); within(r.d, expected, 0.001, `${car.id}, ${env.id}`); }
    within(runs[1]!.d, runs[0]!.d, 0.001, `${car.id}, ${env.id}: with half the step`);
  }
});

/** The angular momentum of the car about its centre of mass, with what spins in it: the body's, the wheels' about
 *  their axles (toward the car's left as they roll forward), and the crankshaft's about its axis. */
function angularMomentum(c: Car): [number, number, number] {
  // the car's axes as they are now: c.right, c.up and c.fwd are those of the start of the last substep
  const sp = c.spec, I = sp.I, w = c.w, [x, y, z, q] = c.q;
  const r: Vec3 = [1 - 2 * (y * y + z * z), 2 * (x * y + q * z), 2 * (x * z - q * y)], u: Vec3 = [2 * (x * y - q * z), 1 - 2 * (x * x + z * z), 2 * (y * z + q * x)], f: Vec3 = [-2 * (x * z + q * y), -2 * (y * z - q * x), -(1 - 2 * (x * x + y * y))];
  const w1 = w[0] * r[0] + w[1] * r[1] + w[2] * r[2], w2 = w[0] * u[0] + w[1] * u[1] + w[2] * u[2], w3 = -(w[0] * f[0] + w[1] * f[1] + w[2] * f[2]);
  const L = [0, 1, 2].map(k => I[0] * w1 * r[k]! + I[1] * w2 * u[k]! - I[2] * w3 * f[k]!);
  const sa = Math.sin(c.steerAngle), ca = Math.cos(c.steerAngle);
  c.wheel.forEach(wh => { for (let k = 0; k < 3; k++) L[k] = L[k]! + sp.wheelI * wh.omega * (wh.front ? f[k]! * sa - r[k]! * ca : -r[k]!); });
  const s = sp.spinAxis, axle = (a: number): number => (c.wheel[a]!.omega + c.wheel[a + 1]!.omega) / 2;
  const e = sp.powertrain === 'combustion' ? sp.engineI * c.rpm * TAU / 60 : (sp.front ? sp.front.inertia * sp.front.ratio * axle(0) : 0) + (sp.rear ? sp.rear.inertia * sp.rear.ratio * axle(2) : 0);
  for (let k = 0; k < 3; k++) L[k] = L[k]! + e * (r[k]! * s[0] + u[k]! * s[1] - f[k]! * s[2]);
  return L as [number, number, number];
}

test('in the air the car and what spins in it keep their angular momentum: throttle lifts the nose and the brake drops it', () => {
  // Nothing outside acts on a car in the air with no air around it, so the motors and the brakes, which are on the
  // body, can only move angular momentum between the body and the parts that they spin. Spun up, the wheels and the
  // rotors take it from the body, which pitches back; stopped, they give it back, and the nose drops. With no air no
  // engine runs, so this is the electric car, whose rotors turn as its wheels do.
  for (const env of [AIRLESS(9.81), MOON]) {
    const spinning = (c: Car): number => c.wheel.reduce((sum, w) => sum + ELECTRIC.wheelI * w.omega, 0) + ELECTRIC.front!.inertia * ELECTRIC.front!.ratio * (c.wheel[0].omega + c.wheel[1].omega) / 2 + ELECTRIC.rear!.inertia * ELECTRIC.rear!.ratio * (c.wheel[2].omega + c.wheel[3].omega) / 2;
    const thrown = (h: number, input: Input, w: Vec3): { pitch: number; drift: number; gained: number } => {
      const c = padCar(PADS.gravel, ELECTRIC, env);
      c.pos[1] += 40; launch(c, 20); c.w = w.slice() as Vec3;      // thrown, its wheels rolling at 20 m/s
      step(c, NOTHING, RAW, h);
      const L0 = angularMomentum(c), spun = spinning(c), pitch = c.w[0] * c.right[0] + c.w[1] * c.right[1] + c.w[2] * c.right[2];
      let drift = 0;
      for (let n = 0; n < 0.5 / h; n++) {
        step(c, input, RAW, h);
        const L = angularMomentum(c); drift = Math.max(drift, Math.hypot(L[0] - L0[0], L[1] - L0[1], L[2] - L0[2]) / Math.hypot(...L0));
      }
      assert.equal(c.onGround, 0, 'it is still in the air');
      return { pitch: c.w[0] * c.right[0] + c.w[1] * c.right[1] + c.w[2] * c.right[2] - pitch, drift, gained: spinning(c) - spun };
    };
    for (const h of STEPS) {
      const GAS: Input = { steer: 0, throttle: 1, brake: 0, analog: true }, BRAKE: Input = { steer: 0, throttle: 0, brake: 1, analog: true };
      // turning about every axis: the body's own spin, turned by Euler's equations one step at a time, keeps its angular
      // momentum to the first order in the step
      for (const [what, input] of [['coasting', NOTHING], ['on the throttle', GAS], ['on the brake', BRAKE]] as const) {
        const { drift } = thrown(h, input, [0.3, 0.8, -0.2]);
        assert.ok(drift < 2e-3 * h / STEPS[0], `${env.id}, ${what}: the angular momentum moved by ${drift}`);
      }
      // level: what the wheels and the rotors gain about their axles, toward the car's left, the body loses about its right axis
      for (const [what, input] of [['the throttle lifts the nose', GAS], ['the brake drops it', BRAKE]] as const) {
        const r = thrown(h, input, [0, 0, 0]);
        assert.ok(Math.abs(r.gained) > 50 && Math.sign(r.pitch) === Math.sign(r.gained), `${env.id}: ${what} (${r.pitch} rad/s; the wheels gained ${r.gained} N m s)`);
        within(r.pitch, r.gained / ELECTRIC.I[0], 1e-6, `${env.id}: ${what}, step ${h}`);
      }
    }
  }
});

test('below what the tyres hold, a car slows as its brakes say: their torque over the wheel\'s radius, against the mass and the wheels\' inertia', () => {
  // m a = F and F R = T - I a / R at each wheel, so a = sum(T) / (R (m + sum(I) / R²)). No couplings between the
  // wheels, no engine, no rolling resistance, no air; the deceleration from 18 to 8 m/s, where the pedal is down.
  for (const surface of ['gravel', 'tarmac'] as const) for (const [env, pedal] of [[AIRLESS(9.81), 0.3], [AIRLESS(9.81), 0.15], [MOON, 0.05]] as const) {
    const car = padVehicle({ ...RALLY_CAR, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 0, diffRMax: 0, spinAxis: ACROSS }, surface, { road: { rr: 0 } });
    const torque = 2 * pedal * (car.brakeF + car.brakeR), expected = torque / (car.R * (car.mass + 4 * car.wheelI / (car.R * car.R)));
    const decel = STEPS.map(h => {
      const c = rested(surface, car, env, h);
      launch(c, 20); c.gear = 0;
      let t = 0, t0 = NaN;
      for (let n = 0; n < 60 / h && c.speed > 8; n++) {
        const v = c.speed;
        step(c, { steer: 0, throttle: 0, brake: pedal, analog: true }, RAW, h); t += h;
        if (v > 18 && c.speed <= 18) t0 = t - h * (18 - c.speed) / (v - c.speed);
        if (c.speed <= 8) t -= h * (8 - c.speed) / (v - c.speed);
      }
      assert.ok(c.wheel.every(w => w.omega > 0), 'no wheel locked');
      return 10 / (t - t0);
    });
    for (const [k, a] of decel.entries()) within(a, expected, 0.005, `${surface}, ${env.id}, pedal ${pedal}, step ${STEPS[k]}`);
    within(decel[1]!, decel[0]!, 0.005, `${surface}, ${env.id}, pedal ${pedal}: with half the step`);
  }
});

test('in air a car with locked wheels stops sooner, by the drag and by the downforce on its tyres', () => {
  // A tyre whose grip does not change with the load (its `load` is so low that every load is far above it), so that
  // the answer has a closed form: m dv/dt = -(A + B v²), where A is the grip under the weight, and B the drag and
  // the grip under the downforce.
  const car = padVehicle(RALLY_CAR, 'gravel', { load: 1 }), tyre = car.tyres.gravel, g = tyre.grip[0], L = car.a + car.b, v0 = 30, v1 = 5;
  const K = g.mu * curve(g, 1 / g.kp) * 0.85, front = FRONT * K + g.rr, rear = K + g.rr;
  const still = brakingDistance(rested('gravel', car, AIRLESS(9.81), STEPS[0]), RAW, STEPS[0], v0, v1).d;
  let before = still;
  for (const airDensity of [1.2, 5.4]) {
    const env: Environment = { name: 'a test', id: 'air of ' + airDensity, gravity: 9.81, airDensity, oxygen: airDensity * EARTH.oxygen / EARTH.airDensity, temperature: EARTH.temperature, land: EARTH.land };
    const runs = STEPS.map(h => { const c = rested('gravel', car, env, h); return { ...brakingDistance(c, RAW, h, v0, v1), H: c.rideH }; });
    const mu = (front * car.b + rear * car.a) / (L + (rear - front) * runs[0]!.H);      // of the load on the four tyres, what slows the car
    const A = mu * car.mass * env.gravity, B = 0.5 * airDensity * (mu * car.clA + car.cdA), expected = car.mass / (2 * B) * Math.log((A + B * v0 * v0) / (A + B * v1 * v1));
    // 0.3%: the downforce pushes along the car's own axis, which leans forward under braking, and the answer has it straight down
    for (const r of runs) { assert.ok(r.locked, env.id + ': the wheels stay locked'); within(r.d, expected, 0.003, env.id); }
    within(runs[1]!.d, runs[0]!.d, 0.001, env.id + ': with half the step');
    assert.ok(runs[0]!.d < before - 1, env.id + ': thicker air, a shorter stop');
    before = runs[0]!.d;
  }
});

test('the brake aid stops a car sooner than locked wheels do, on any world, and never sooner than its tyres can', () => {
  // From a speed that is as fast for the gravity as 30 m/s is on Earth. Under a sixth of the gravity a tyre holds
  // a sixth of the brake, so the aid must let go of a locking wheel by that much more.
  for (const surface of ['gravel', 'snow', 'tarmac'] as const) for (const env of [AIRLESS(9.81), AIRLESS(3.71), MOON]) {
    const car = padVehicle(RALLY_CAR, surface), g = car.tyres[surface].grip[0], h = STEPS[0], k = Math.sqrt(env.gravity / 9.81), v0 = 30 * k, v1 = 6 * k, what = `${surface}, ${env.id}`;
    const aided = brakingDistance(rested(surface, car, env, h), AIDED, h, v0, v1).d, locked = brakingDistance(rested(surface, car, env, h), RAW, h, v0, v1);
    assert.ok(locked.locked, what + ': without the aid the wheels lock');
    assert.ok(aided < locked.d * 0.96, `${what}: ${aided} m with the aid, ${locked.d} m without`);
    assert.ok(aided > (v0 * v0 - v1 * v1) / (2 * (1.1 * g.mu + g.rr) * env.gravity), what + ': no sooner than the most that the tyres hold');
  }
  // and a car set up for the Moon, whose brakes are a sixth as strong
  const car = padVehicle(setUpFor(RALLY_CAR, MOON.gravity), 'gravel'), h = STEPS[0], k = Math.sqrt(MOON.gravity / 9.81);
  const aided = brakingDistance(rested('gravel', car, MOON, h), AIDED, h, 30 * k, 6 * k).d, locked = brakingDistance(rested('gravel', car, MOON, h), RAW, h, 30 * k, 6 * k);
  assert.ok(locked.locked && aided < locked.d * 0.96, `set up for the Moon: ${aided} m with the aid, ${locked.d} m without`);
});

// ---- cornering ----

/** The most that the car corners: the steering goes from straight to full over 40 s while the throttle holds the
 *  speed, and the answer is the largest sideways acceleration that lasts 1.5 s, taken from the path of the car and
 *  not from where its nose points. Under another gravity the speed and the times are scaled so that the car does
 *  the same thing. Also the steering angle at that moment. */
function corneringLimit(surface: Surface, vehicle: Vehicle, env: Environment, h: number): { a: number; steer: number; H: number } {
  const c = rested(surface, vehicle, env, h), k = Math.sqrt(9.81 / env.gravity), speed = 20 / k, opt: Options = { aids: false, auto: true };
  launch(c, speed); c.gear = 3; c.rpm = 3000;
  const ramp = 40 * k, span = Math.round(1.5 * k / h), as = new Float64Array(span), steers = new Float64Array(span);
  let sumA = 0, sumSteer = 0, best = { a: 0, steer: 0, H: c.rideH };
  for (let n = 0; n < (ramp + 3 * k) / h; n++) {
    const vx = c.vel[0], vz = c.vel[2];
    step(c, { steer: Math.min(1, n * h / ramp), throttle: clamp(0.5 * (speed - c.speed) * k * k, 0, 1), brake: 0, analog: true }, opt, h);
    const a = (vx * (c.vel[2] - vz) - vz * (c.vel[0] - vx)) / h / Math.hypot(vx, vz), i = n % span;      // across the path
    sumA += a - as[i]!; as[i] = a; sumSteer += c.steerAngle - steers[i]!; steers[i] = c.steerAngle;
    // only while the car holds its speed on its wheels: past its limit a car may spin, and that is no cornering
    if (n >= span && sumA / span > best.a && c.up[1] > 0.99 && Math.abs(c.speed - speed) < 0.06 * speed) best = { a: sumA / span, steer: sumSteer / span, H: c.rideH };
  }
  assert.ok(best.a > 0, 'the car corners');
  return best;
}

test('a car corners as hard as its front tyres hold, under any gravity', () => {
  // A car made for a clean answer: open differentials, and a tyre that grips the same at any load and that is stiff
  // (its peak is at 2 degrees of slip). Then the front tyres are the limit, and a steady corner balances like this:
  //   the front tyres push sideways with all they have, FRONT K N, turned by the steering angle;
  //   the rear tyres push with what keeps the car from turning faster;
  //   and the outer front tyre, which carries more, pushes back harder than the inner one: that turns the car
  //   out of the corner, and the rear tyres have to give way to it.
  const car: CombustionVehicle = dragless({ ...padVehicle(RALLY_CAR, 'gravel', { load: 1, road: { mu: 1, tanAp: Math.tan(2 * DEG), kp: 0.1, fall: 0.9, rr: 0 } }), diffC: 0, diffF: 0, diffR: 0 });
  const K = 0.85, su = car.setups.gravel, t = car.track, rollF = su.kf + 2 * su.arbF, rollR = su.kr + 2 * su.arbR;
  for (const env of [BREATHABLE(9.81), BREATHABLE(MOON.gravity), BREATHABLE(19.62)]) {
    const runs = STEPS.map(h => corneringLimit('gravel', car, env, h)), { steer, H } = runs[0]!;
    // of the load that leaves the inner wheels, the part that the front axle carries: by its share of the roll stiffness, and a little more because the leaning mass pushes outward
    const share = rollF / (rollF + rollR) / (1 - car.mass * env.gravity * H / (2 * t * t * (rollF + rollR)));
    const expected = FRONT * K * env.gravity * Math.cos(steer) / (1 + FRONT * K * share * (H / car.b) * Math.sin(steer));
    within(runs[0]!.a, expected, 0.004, env.id);
    within(runs[1]!.a, runs[0]!.a, 0.001, env.id + ': with half the step');
    assert.ok(runs[0]!.a < FRONT * K * env.gravity && runs[0]!.a > 0.98 * FRONT * K * env.gravity, env.id + ': a little under FRONT K g');
  }
});

test('the reference speeds ask for no more in a corner than the car can do, on every surface and on other worlds', () => {
  const cases: [Vehicle, Environment][] = [[RALLY_CAR, EARTH], [CLASSIC, EARTH], [FRONT_DRIVE, EARTH], [ELECTRIC, EARTH], [ELECTRIC, MOON], [ELECTRIC, MARS], [ELECTRIC, TITAN],
    [setUpFor(ELECTRIC, MOON.gravity), MOON], [setUpFor(ELECTRIC, MARS.gravity), MARS], [setUpFor(RALLY_CAR, MOON.gravity), BREATHABLE(MOON.gravity)], [setUpFor(CLASSIC, MARS.gravity), BREATHABLE(MARS.gravity)]];
  for (const surface of ['gravel', 'snow', 'tarmac'] as const) for (const [base, env] of cases) {
    const car = padVehicle(base, surface), tyre = car.tyres[surface], { a } = corneringLimit(surface, car, env, STEPS[0]), what = `${car.id} set up for ${car.setupGravity} m/s², ${surface}, ${env.id}: ${(a / env.gravity).toFixed(3)} g`;
    assert.ok(a >= LATERAL * tyre.pace * env.gravity, what + ', and the pace asks for ' + (LATERAL * tyre.pace).toFixed(3) + ' g');
    assert.ok(a < 1.1 * tyre.grip[0].mu * env.gravity, what + ' is less than the most that the tyres hold');
  }
});

test('in a steady corner the outer wheels carry what the springs and the anti-roll bars send them', () => {
  // The tyres push at the ground and the mass pushes outward at its height H, and it leans outward too: that takes
  // m a H / (1 - m g H / k) newton metres to hold, where a is the acceleration across the car and k is the roll stiffness. The front axle holds its share of
  // k, the rear the rest. The tyres have no say in it, so this is Loose Gravel's car as it is. The wheels spin as
  // they roll, 4 I v / R about their axles, and the car turns them at a / v: as a gyroscope they lean it outward with
  // 4 I a / R more, whatever the speed. (The crankshaft lies along the car, and turning it pitches the car instead.)
  const car = dragless(padVehicle(RALLY_CAR, 'gravel')), su = car.setups.gravel, t = car.track, rollF = su.kf + 2 * su.arbF, rollR = su.kr + 2 * su.arbR, h = STEPS[0];
  for (const env of [BREATHABLE(9.81), BREATHABLE(MOON.gravity)]) {
    const c = rested('gravel', car, env, h), k = Math.sqrt(9.81 / env.gravity), speed = 20 / k, n = Math.round(12 * k / h);
    launch(c, speed); c.gear = 3; c.rpm = 3000;
    let a = 0, front = 0, rear = 0;
    for (let i = 0; i < n; i++) {
      const vx = c.vel[0], vz = c.vel[2];
      step(c, { steer: 0.3, throttle: clamp(0.5 * (speed - c.speed) * k * k, 0, 1), brake: 0, analog: true }, { aids: false, auto: true }, h);      // to the right
      if (i < n / 2) continue;      // the second half is the steady corner
      a += ((c.vel[0] - vx) * c.right[0] + (c.vel[2] - vz) * c.right[2]) / h; front += c.wheel[0].load - c.wheel[1].load; rear += c.wheel[2].load - c.wheel[3].load;      // it turns right: the left wheels are the outer ones
    }
    a /= n / 2; front /= n / 2; rear /= n / 2;
    const moved = (car.mass * a * c.rideH + 4 * car.wheelI * a / car.R) / t / (1 - car.mass * env.gravity * c.rideH / (2 * t * t * (rollF + rollR)));
    assert.ok(a > 0.4 * env.gravity && a < 0.7 * env.gravity && c.wheel.every(w => w.load > 500 / k / k), env.id + ': a hard corner, with every wheel on the ground');
    within(front, moved * rollF / (rollF + rollR), 0.002, env.id + ': from the inner to the outer front wheel');
    within(rear, moved * rollR / (rollF + rollR), 0.002, env.id + ': from the inner to the outer rear wheel');
  }
});

// ---- springs, dampers and inertia: what a steady answer does not show ----

test('a car bounces on its springs at the rate that its mass and its springs give, on any world, and its dampers quiet it', () => {
  // A car made for a clean answer: the axles at the same distance from the centre of mass and the same springs on
  // both, so that it bounces without pitching, and dampers that are the same in bump and in rebound.
  const car = padVehicle(RALLY_CAR, 'gravel'), su = car.setups.gravel;
  car.a = car.b = (car.a + car.b) / 2; su.kr = su.kf;
  const k = 2 * (su.kf + su.kr), { cb, cr } = su, bounce = (env: Environment, damper: number, h: number, times: number): { period: number; decrement: number } => {
    const c = rested('gravel', car, env, h), y0 = c.pos[1];
    c.hold = true; su.cb = su.cr = damper; c.vel[1] = -0.05;      // a push down, once it rests
    const up: number[] = [], tops: number[] = [];
    for (let n = 1, y = 0, v = c.vel[1]; up.length <= times; n++) {
      assert.ok(n < 20 / h, 'it bounces ' + times + ' times');
      step(c, NOTHING, RAW, h);
      const y1 = c.pos[1] - y0;
      if (y < 0 && y1 >= 0) up.push((n - 1 + y / (y - y1)) * h);
      if (v > 0 && c.vel[1] <= 0) tops.push(y1);
      y = y1; v = c.vel[1];
      assert.equal(c.onGround, 4);
    }
    su.cb = cb; su.cr = cr;
    return { period: (up[times]! - up[0]!) / times, decrement: Math.log(tops[0]! / tops[2]!) / 2 };
  };
  for (const env of [AIRLESS(9.81), MOON, AIRLESS(19.62)]) {
    // no dampers: T = 2 pi sqrt(m / k). The step makes it a little short, by the square of the step.
    const free = 2 * Math.PI * Math.sqrt(car.mass / k), [a, b] = STEPS.map(h => bounce(env, 0, h, 6).period) as [number, number];
    within(a, free, 0.0002, env.id + ': the period with no dampers');
    within((free - b) / (free - a), 0.25, 0.1, env.id + ': half the step, a quarter of the error');
    // dampers of 600 N per m/s at each wheel: a damping ratio of about 0.1
    const zeta = 4 * 600 / (2 * Math.sqrt(k * car.mass)), damped = free / Math.sqrt(1 - zeta * zeta), decrement = 2 * Math.PI * zeta / Math.sqrt(1 - zeta * zeta);
    const runs = STEPS.map(h => bounce(env, 600, h, 3));
    for (const r of runs) { within(r.period, damped, 0.003, env.id + ': the period with dampers'); within(r.decrement, decrement, 0.003, env.id + ': each bounce is smaller by this'); }
    assert.ok(Math.abs(runs[1]!.period - damped) < Math.abs(runs[0]!.period - damped), env.id + ': nearer with half the step');
  }
});

test('a car spun on locked wheels stops turning as its yaw inertia and the friction say', () => {
  // A tyre that rubs the same in every direction, with no drop when it slides and the same grip at any load: then
  // each locked wheel pulls with K N against the way it moves, at its distance from the centre of mass.
  const car = padVehicle(RALLY_CAR, 'gravel', { load: 1, road: { mu: 1, tanAp: 0.1, kp: 0.1, fall: 1, rr: 0 } }), K = 0.85, L = car.a + car.b;
  for (const env of [AIRLESS(9.81), MOON]) {
    const k = Math.sqrt(env.gravity / 9.81), from = 3 * k, to = 1 * k, weight = car.mass * env.gravity;
    const torque = K * (FRONT * weight * car.b / L * Math.hypot(car.track, car.a) + weight * car.a / L * Math.hypot(car.track, car.b)), expected = car.I[1] * (from - to) / torque;
    const runs = STEPS.map(h => {
      const c = rested('gravel', car, env, h), x = c.pos[0], z = c.pos[2];
      c.hold = true; c.w = [0, 3.2 * k, 0];
      for (let n = 1, start = NaN; ; n++) {
        assert.ok(n < 20 / h, 'it stops turning');
        const w = c.w[1];
        step(c, NOTHING, RAW, h);
        assert.ok(c.wheel.every(wh => wh.omega === 0), 'the wheels stay locked');
        if (w > from && c.w[1] <= from) start = (n - 1 + (w - from) / (w - c.w[1])) * h;
        if (w > to && c.w[1] <= to) { assert.ok(Math.hypot(c.pos[0] - x, c.pos[2] - z) < 0.05, 'it turns on the spot'); return (n - 1 + (w - to) / (w - c.w[1])) * h - start; }
      }
    });
    // The tyre's sideways slip follows the ground's over its relaxation length, and its slip along the wheel does not
    // lag: as the spin slows, the force turns a little behind the way the patch slides, which takes 0.17% longer.
    within(runs[0]!, expected, 0.0025, env.id);
    within(runs[1]!, runs[0]!, 0.001, env.id + ': with half the step');
  }
});

// ---- top speed ----

/** The speed that the car settles at in a gear with the throttle wide open: the mean of the last ten seconds of a minute. */
function settledSpeed(surface: Surface, vehicle: Vehicle, env: Environment, gear: number, h: number, from: number): { v: number; H: number } {
  const c = rested(surface, vehicle, env, h);
  launch(c, from); c.gear = gear; c.throttle = 1; c.boost = 1;
  const last = Math.round(10 / h); let sum = 0;
  for (let n = Math.round(60 / h); n > 0; n--) { step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, RAW, h); if (n <= last) sum += c.speed; }
  return { v: sum / last, H: c.rideH };
}
/** The same speed by the balance of forces, with no simulation. Three things can set it: the air (the engine has
 *  no more to give), the limiter (the engine may not turn faster), or the grip (the wheels spin at the limiter,
 *  and the sliding tyres push no harder than the air pushes back). */
function topSpeed(v: CombustionVehicle, surface: Surface, env: Environment, gear: number, H: number): { v: number; by: 'air' | 'limiter' | 'grip' } {
  const tyre = v.tyres[surface], g = tyre.grip[0], ratio = v.gears[gear - 1]! * v.final, L = v.a + v.b, limiter = v.redline * TAU / 60 / ratio;      // rad/s of the wheels
  const air = (s: number): number => 0.5 * env.airDensity * s * s;
  const resistance = (s: number): number => air(s) * v.cdA + g.rr * (v.mass * env.gravity + air(s) * v.clA);
  /** What the four tyres push with at speed s, when the wheels turn at w. The drag pulls back at the height of the mass and the tyres push at the ground: the nose lifts. */
  const tyres = (s: number, w: number): number => {
    const weight = v.mass * env.gravity + air(s) * v.clA, lift = air(s) * v.cdA * H, front = (weight * v.b - lift) / L, rear = (weight * v.a + lift) / L;
    return curve(g, (w * v.R - s) / s / g.kp) * g.mu * (FRONT * loadFactor(tyre, front / 2) * front + loadFactor(tyre, rear / 2) * rear);
  };
  const engine = (w: number): number => DRIVELINE * torqueAt(v, w * ratio * 60 / TAU) * ratio / v.R;
  /** How fast the wheels turn at speed s: the engine spins them up until the tyres hold it, or until the limiter. */
  const wheels = (s: number): number => {
    const over = (w: number): number => engine(w) - tyres(s, w), N = 400;
    let lo = s / v.R;
    if (lo >= limiter) return limiter;
    for (let i = 1; i <= N; i++) {
      const w = s / v.R + (limiter - s / v.R) * i / N;
      if (over(w) <= 0) { let hi = w; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (over(m) > 0) lo = m; else hi = m; } return lo; }
      lo = w;
    }
    return limiter;
  };
  const gain = (s: number): number => tyres(s, wheels(s)) - resistance(s);
  let lo = 3;
  while (gain(lo + 0.25) > 0) lo += 0.25;
  let hi = lo + 0.25;
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (gain(m) > 0) lo = m; else hi = m; }
  const w = wheels(lo);
  return { v: lo, by: w < limiter * 0.999 ? 'air' : (w * v.R - lo) / lo / g.kp > 1 ? 'grip' : 'limiter' };
}

test('in a gear the car is as fast as the air, the limiter or the grip lets it be', () => {
  // Air as thick as Titan's with as much oxygen in it as Earth's air has, under Earth's gravity and under Titan's.
  const thick: Environment = { name: 'a test', id: 'thick air', gravity: 9.81, airDensity: 5.4, oxygen: 5.4 * EARTH.oxygen / EARTH.airDensity, temperature: EARTH.temperature, land: EARTH.land }, titan: Environment = { ...thick, id: 'thick air, low gravity', gravity: TITAN.gravity };
  const car = padVehicle({ ...RALLY_CAR, spinAxis: ACROSS }, 'gravel');
  for (const [env, gear, by, rel] of [[EARTH, 5, 'limiter', 0.003], [thick, 5, 'air', 0.003], [thick, 4, 'air', 0.003], [BREATHABLE(MARS.gravity), 5, 'limiter', 0.003], [titan, 5, 'grip', 0.01]] as const) {
    const what = `${env.id}, gear ${gear}`, guess = topSpeed(car, 'gravel', env, gear, car.setups.gravel.cgH);
    const runs = STEPS.map(h => settledSpeed('gravel', car, env, gear, h, guess.v * 0.85)), expected = topSpeed(car, 'gravel', env, gear, runs[0]!.H);
    assert.equal(expected.by, by, what + ': what sets the speed');
    within(runs[0]!.v, expected.v, rel, what);
    within(runs[1]!.v, runs[0]!.v, 0.001, what + ': with half the step');
    within(settledSpeed('gravel', car, env, gear, STEPS[0], expected.v * 1.1).v, runs[0]!.v, by === 'grip' ? 0.01 : 0.001, what + ': the same from above');
  }
});
