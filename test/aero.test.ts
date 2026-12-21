// Where the air pushes on the car: the drag along a line above the centre of mass, the body's downforce shared
// between the axles, and a rear wing that the driver can fit and set. Closed forms on the flat pad (test/pad.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import { faceLoss, type Car } from '../src/sim/physics.ts';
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

test('the wing meets the air at an angle: coming up at it from below it presses less, past its setting\'s angle it lifts the tail, and it turns the car towards its path', () => {
  // Thrown level at 40 m/s with no gravity, falling at 40 tan θ: the air comes up at the wing at θ. Thin-aerofoil
  // theory with the lifting line (with the span efficiency of the wing's induced drag): c = cl − 2π / (1 + 2 / (e A)) θ,
  // held to ±clMax, on ½ ρ (40 / cos θ)² of the wing's area, along the car's up axis. Its moment in pitch, nose up,
  // with its drag along the way the car goes: z (lift + kw v_y) − y kw v_z with the wing y up and z behind. The same
  // throw with no wing takes away what the body's air does.
  const world: Environment = { ...EARTH, id: 'no gravity', gravity: 0 };
  const thrown = (vehicle: Vehicle, theta: number): Car => {
    const c = padCar(PAD, vehicle, world);
    c.pos[1] += 30; launch(c, 40); c.vel[1] = -40 * Math.tan(theta);
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
    return c;
  };
  const v = withWing(ELECTRIC, 0.5), w = v.wing!, slope = 2 * Math.PI / (1 + 2 / (WING_E * w.aspect)), DEG = Math.PI / 180;
  const zero = w.cl / slope;
  within(zero / DEG, 9.0, 0.01, 'at its setting as built, the wing presses nothing with the air 9° below its path');
  for (const theta of [-8 * DEG, -2 * DEG, 0, 4 * DEG, zero, 15 * DEG, 30 * DEG]) {
    const c = thrown(v, theta), c0 = thrown(ELECTRIC, theta), what = `θ ${(theta / DEG).toFixed(1)}°`;
    const cl = Math.max(-w.clMax, Math.min(w.clMax, w.cl - slope * theta)), q = 0.5 * world.airDensity * (40 / Math.cos(theta)) ** 2;
    const lift = q * w.area * cl, vy = c.vel[1], vz = c.vel[2], speed = Math.hypot(...c.vel);
    if (Math.abs(lift) < 1e-6) assert.ok(Math.abs(c.wingDown) < 1e-6 * q, what + ': no lift at its angle: ' + c.wingDown);
    else within(c.wingDown, lift, 1e-3, what + ': the wing\'s force');
    const kw = 0.5 * world.airDensity * w.area * (w.cd0 + cl * cl / (Math.PI * WING_E * w.aspect)) * speed;
    const moment = w.z * (c.wingDown + kw * vy) - w.y * kw * vz;
    within(pitch(c) - pitch(c0), moment / v.I[0] * H, 0.02, what + ': the pitch rate after a step');
  }
  // past 30°, held to clMax: the tail lifted as hard as the wing can, and the nose turned down towards the path
  const steep = thrown(v, 30 * DEG), flat = thrown(ELECTRIC, 30 * DEG);
  assert.ok(steep.wingDown < 0 && pitch(steep) < pitch(flat), 'the tail lifted, the nose turned down');
  within(-steep.wingDown, 0.5 * world.airDensity * (40 / Math.cos(30 * DEG)) ** 2 * w.area * w.clMax, 1e-3, 'held to clMax');
  // a wing bent with the tail lifts by what is left of it at every angle, and torn away by nothing (Damage by face)
  for (const [tail, what] of [[0.5, 'torn away'], [(0.05 + 0.35 / 2) / 1.32, 'half of it left']] as const) {
    const left = 1 - faceLoss(tail);
    for (const theta of [0, 15 * DEG]) {
      const c = padCar(PAD, v, world);
      c.parts.faces = [0, tail, 0, 0, 0];
      c.pos[1] += 30; launch(c, 40); c.vel[1] = -40 * Math.tan(theta);
      step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
      const whole = 0.5 * world.airDensity * (40 / Math.cos(theta)) ** 2 * w.area * (w.cl - slope * theta);
      if (left === 0) assert.ok(c.wingDown === 0, `${what} at ${theta / DEG}°: ${c.wingDown}`);
      else within(c.wingDown, whole * left, 1e-3, `${what} at ${(theta / DEG).toFixed(0)}°: ${left}`);
    }
  }
  // the air as the wing meets it at its own place: a car turning nose up at ω moves its tail down at ω z and forward
  // at ω y (W × r), so the air comes up at the wing at atan(ω z / (40 − ω y)), and the wing damps the turn
  for (const omega of [0.6, -0.6]) {
    const c = padCar(PAD, v, world);
    c.pos[1] += 30; launch(c, 40); c.w = [c.right[0] * omega, c.right[1] * omega, c.right[2] * omega];
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
    const f = 40 - omega * w.y, u = -omega * w.z, cl = w.cl - slope * Math.atan2(-u, f);
    within(c.wingDown, 0.5 * world.airDensity * w.area * cl * (f * f + u * u), 1e-3, `turning at ${omega} rad/s: the wing's force`);
  }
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
