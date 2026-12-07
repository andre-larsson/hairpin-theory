// Where the air pushes on the car: the drag along a line above the centre of mass, the body's downforce shared
// between the axles, and a rear wing that the driver can fit and set. Closed forms on the flat pad (test/pad.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { ELECTRIC, RALLY_CAR, WING_E, WING_KIT, withWing, type Vehicle } from '../src/sim/vehicle.ts';
import { launch, makePad, padCar, padVehicle, step, straight } from './pad.ts';

const H = 1 / 240, PAD = makePad('tarmac');
const RAW = { aids: false, auto: true };
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}% (it is ${((actual / expected - 1) * 100).toFixed(3)}% off)`);
/** The car's pitch rate, nose up. */
const pitch = (c: Car): number => c.w[0] * c.right[0] + c.w[1] * c.right[1] + c.w[2] * c.right[2];

/** The pitching moment, nose up, and the drag, of the air on a car going straight at v with its body level. */
function air(v: Vehicle, env: Environment, speed: number): { moment: number; drag: number; down: number } {
  const q = 0.5 * env.airDensity * speed * speed, ae = v.aero, w = v.wing;
  const dragB = q * v.cdA, downB = q * v.clA, dy = ae ? ae.dragY : 0, dz = ae ? v.b - ae.downFront * (v.a + v.b) : 0;
  const lift = w ? q * w.area * w.cl : 0, dragW = w ? q * w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) : 0;
  return { moment: dragB * dy + downB * dz + (w ? lift * w.z + dragW * w.y : 0), drag: dragB + dragW, down: downB + lift };
}

test('in the air, the drag and the downforce pitch the car by where they act, and the wing drags as its setting says', () => {
  // Thrown level at 40 m/s in Earth's air with no gravity: nothing but the air acts on it, besides what the engine
  // and the brakes do to the spinning wheels, which the same throw with no air measures, and which is taken off.
  const world: Environment = { ...EARTH, id: 'no gravity', gravity: 0 }, still: Environment = { ...world, airDensity: 0 };
  const thrown = (vehicle: Vehicle, env: Environment): Car => {
    const c = padCar(PAD, vehicle, env);
    c.pos[1] += 30; launch(c, 40);
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
    return c;
  };
  for (const vehicle of [RALLY_CAR, ELECTRIC, withWing(ELECTRIC, 0), withWing(ELECTRIC, 0.5), withWing(RALLY_CAR, 1)]) {
    const c = thrown(vehicle, world), c0 = thrown(vehicle, still), a = air(vehicle, world, 40);
    const what = `${vehicle.id}${vehicle.wing ? ', wing at ' + vehicle.wing.cl.toFixed(2) : ''}`;
    within((c0.speed - c.speed) / H, a.drag / vehicle.mass, 1e-3, what + ': the deceleration');
    if (a.moment === 0) assert.ok(Math.abs(pitch(c) - pitch(c0)) < 1e-12, what + ': no pitch where the air acts at the centre of mass');
    else within(pitch(c) - pitch(c0), a.moment / vehicle.I[0] * H, 0.02, what + ': the pitch rate after a step');
  }
  // the wing's drag grows with the square of its lift: steeper, it drags more for each newton of downforce
  const drag = (s: number): number => air(withWing(ELECTRIC, s), EARTH, 30).drag - air(ELECTRIC, EARTH, 30).drag;
  assert.ok(drag(1) - drag(0.5) > 2 * (drag(0.5) - drag(0)), 'induced drag');
  assert.equal(withWing(withWing(ELECTRIC, 1), -1).wing, undefined, 'and it comes off');
  assert.equal(withWing(ELECTRIC, 1).wing!.cl, WING_KIT.clMax);
});

/** A car held at `speed` on the pad, its loads averaged over two seconds once it is steady. */
function cruise(vehicle: Vehicle, env: Environment, speed: number): { front: number; rear: number; H: number; c: Car } {
  const c = padCar(PAD, padVehicle(vehicle, 'tarmac', { road: { rr: 0 } }), env);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
  c.hold = false; launch(c, speed);
  let front = 0, rear = 0, height = 0, n = 0;
  const k = Math.sqrt(env.gravity / 9.81);
  for (let i = 0; i < 8 / H; i++) {
    step(c, { steer: straight(c), throttle: Math.max(0, Math.min(1, 0.4 + (speed - c.speedF) * 2 / k)), brake: 0, analog: true }, { aids: true, auto: true }, H);
    if (i < 6 / H) continue;
    front += c.wheel[0].load + c.wheel[1].load; rear += c.wheel[2].load + c.wheel[3].load; height += c.pos[1]; n++;
  }
  return { front: front / n, rear: rear / n, H: height / n, c };
}

test('at a steady speed the axles carry the weight, the downforce where it acts, and what the drag pitches', () => {
  // The tyres push the car along at the ground, H below the centre of mass, against the drag: N_f a - N_r b +
  // D H + (the air's own moment) = 0, and N_f + N_r is the weight and the downforce.
  for (const [vehicle, env, speed] of [[ELECTRIC, EARTH, 35], [withWing(ELECTRIC, 1), EARTH, 35], [withWing(ELECTRIC, 1), TITAN, 35 * Math.sqrt(TITAN.gravity / 9.81)], [withWing(RALLY_CAR, 0.6), EARTH, 30]] as const) {
    const r = cruise(vehicle, env, speed), what = `${vehicle.id}${vehicle.wing ? ' with a wing' : ''} in ${env.id}`;
    assert.ok(Math.abs(r.c.speedF - speed) < 0.3, what + ': it holds its speed (' + r.c.speedF + ')');
    const a = air(vehicle, env, r.c.speedF), L = vehicle.a + vehicle.b, W = vehicle.mass * env.gravity + a.down;
    const front = (W * vehicle.b - (a.drag * r.H + a.moment)) / L;
    within(r.front + r.rear, W, 0.003, what + ': the weight and the downforce');
    within(r.front, front, 0.01, what + ': on the front axle');
  }
});

test('a wing pushes down in proportion to the air: on Titan four and a half times the share of the weight that it does on Earth, on the Moon nothing', () => {
  // At speeds that go by the square root of the gravity, as the pace's do, the downforce over the weight goes as the air's density.
  const share = (env: Environment): number => {
    const r = cruise(withWing(ELECTRIC, 1), env, 30 * Math.sqrt(env.gravity / 9.81)), weight = ELECTRIC.mass * env.gravity;
    return (r.front + r.rear - weight) / weight;
  };
  const earth = share(EARTH), titan = share(TITAN);
  within(titan / earth, TITAN.airDensity / EARTH.airDensity, 0.02, 'Titan against Earth');
  assert.ok(Math.abs(share(MOON)) < 2e-3, 'on the Moon: ' + share(MOON));
});
