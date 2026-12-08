// A car that tumbles through a long flight (docs/notes/driving.md, "A spin that fed itself"): the electric car on
// mill-race, with the driver with keys and the ride at −2, was thrown 54 m/s up off the stream's bank, tumbling at
// 13 rad/s; in 5.9 s in the air the step of the body's spin fed itself until the spin overflowed. The reset that
// mends numbers that are not finite is held in test/reset.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, type Environment } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { ELECTRIC, RALLY_CAR } from '../src/sim/vehicle.ts';
import { makePad, padCar, step } from './pad.ts';

/** No air and no gravity: nothing acts on a car in the air. */
const SPACE: Environment = { name: 'a test', id: 'no air, no gravity', gravity: 0, airDensity: 0, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land };
const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
const SPIN_GAIN = 1e-4;      // physics.ts's, written out again: a change there must change the test on purpose
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} (${((actual / expected - 1) * 100).toFixed(4)}% off)`);

/** The body's angular momentum about its centre of mass, its size, and its energy of turning, from the spin in the
 *  car's axes (right, up, back). A spin keeps its parts in the car's axes as the car turns about it, so the axes of
 *  the start of the last substep, which c.right, c.up and c.fwd are, give the same parts as those of now. */
function turning(c: Car): { L: number; E: number } {
  const I = c.spec.I, w = c.w;
  const w1 = w[0] * c.right[0] + w[1] * c.right[1] + w[2] * c.right[2], w2 = w[0] * c.up[0] + w[1] * c.up[1] + w[2] * c.up[2], w3 = -(w[0] * c.fwd[0] + w[1] * c.fwd[1] + w[2] * c.fwd[2]);
  return { L: Math.hypot(I[0] * w1, I[1] * w2, I[2] * w3), E: (I[0] * w1 * w1 + I[1] * w2 * w2 + I[2] * w3 * w3) / 2 };
}

test('a car that tumbles in the air keeps its angular momentum and its energy, and its spin never feeds itself', () => {
  // With nothing spinning in it (its wheels and its rotors stand, or it has no crankshaft), nothing acts on it: by
  // Euler's equations its angular momentum turns in the car's axes and keeps its size, and its energy of turning stays
  // as it is. A substep along a straight line makes both grow, the faster the more: before 2026-12-08 the first of
  // these tumbles went to NaN after 15 s, and [2, 3, 4] gained 58% of its momentum in 30 s.
  const T = 30;
  for (const vehicle of [ELECTRIC, { ...RALLY_CAR, engineI: 0 }]) for (const spin of [[6, 4, 11], [8, 8, 8], [1, 1, 13], [10, 2, 3], [3, 9, 2], [2, 3, 4]] as const) {
    const c = padCar(makePad('gravel'), vehicle, SPACE);
    c.pos[1] += 40; c.w = [spin[0], spin[1], spin[2]];      // the car's axes are x, y and z as it stands on the pad
    step(c, NOTHING, RAW, H);
    const start = turning(c);
    let fast = true;
    for (let n = 0; n < T / H; n++) {
      // the share of the momentum's square that a substep along a straight line would add: (dt |L × w| / |L|)²
      const I = vehicle.I, w1 = c.w[0] * c.right[0] + c.w[1] * c.right[1] + c.w[2] * c.right[2], w2 = c.w[0] * c.up[0] + c.w[1] * c.up[1] + c.w[2] * c.up[2], w3 = -(c.w[0] * c.fwd[0] + c.w[1] * c.fwd[1] + c.w[2] * c.fwd[2]);
      const l = [I[0] * w1, I[1] * w2, I[2] * w3] as const, x = [l[1] * w3 - l[2] * w2, l[2] * w1 - l[0] * w3, l[0] * w2 - l[1] * w1] as const;
      fast &&= H * H * (x[0] * x[0] + x[1] * x[1] + x[2] * x[2]) > SPIN_GAIN * (l[0] * l[0] + l[1] * l[1] + l[2] * l[2]);
      step(c, NOTHING, RAW, H);
    }
    const end = turning(c), what = `${vehicle.id} spun at [${spin.join(', ')}] rad/s, after ${T} s`;
    assert.equal(c.onGround + c.bodyOnGround, 0, what + ': it is still in the air');
    assert.ok(Number.isFinite(end.L) && Number.isFinite(end.E), what + ': finite');
    if (fast) {
      // turning fast enough all the way for every substep to be the midpoint's, which keeps both
      within(end.L, start.L, 1e-9, what + ', the size of the momentum');
      within(end.E, start.E, 1e-9, what + ', the energy');
    }
    // a substep adds at most SPIN_GAIN to the momentum's square: what it adds while it turns slowly is the step's
    // error of the first order, which the body's spin has always had, and it does not feed itself past that
    assert.ok(end.L * end.L <= start.L * start.L * (1 + SPIN_GAIN) ** (T / H), `${what}: the momentum grew from ${start.L} to ${end.L}`);
  }
});

/** The angular momentum of the electric car about its centre of mass, in the world's axes, with what spins in it: the
 *  body's, the wheels' about their axles (toward the car's left as they roll forward) and the rotors', which turn with
 *  their axles about the motors' axis. As test/accuracy.test.ts has it, for a car that does not steer. */
function momentum(c: Car): [number, number, number] {
  const sp = c.spec, I = sp.I, w = c.w, [x, y, z, q] = c.q;
  const r = [1 - 2 * (y * y + z * z), 2 * (x * y + q * z), 2 * (x * z - q * y)], u = [2 * (x * y - q * z), 1 - 2 * (x * x + z * z), 2 * (y * z + q * x)], f = [-2 * (x * z + q * y), -2 * (y * z - q * x), -(1 - 2 * (x * x + y * y))];
  const w1 = w[0] * r[0]! + w[1] * r[1]! + w[2] * r[2]!, w2 = w[0] * u[0]! + w[1] * u[1]! + w[2] * u[2]!, w3 = -(w[0] * f[0]! + w[1] * f[1]! + w[2] * f[2]!);
  const axle = (a: number): number => (c.wheel[a]!.omega + c.wheel[a + 1]!.omega) / 2;
  const rotors = ELECTRIC.front!.inertia * ELECTRIC.front!.ratio * axle(0) + ELECTRIC.rear!.inertia * ELECTRIC.rear!.ratio * axle(2), wheels = c.wheel.reduce((sum, wh) => sum + sp.wheelI * wh.omega, 0), s = sp.spinAxis;
  return [0, 1, 2].map(k => I[0] * w1 * r[k]! + I[1] * w2 * u[k]! - I[2] * w3 * f[k]! - wheels * r[k]! + rotors * (r[k]! * s[0] + u[k]! * s[1] - f[k]! * s[2])) as [number, number, number];
}

test('a car that tumbles fast in the air keeps its angular momentum with what spins in it, on the throttle and on the brake', () => {
  // The motors and the brakes are on the body: what the wheels and the rotors gain or lose about their axles, the body
  // loses or gains, and the whole keeps its angular momentum, to the step's error of the first order: half the step,
  // half the error (as test/accuracy.test.ts holds it for a slow spin). Here the body turns fast enough for every
  // substep of both to be the midpoint's, with the torques of the wheels and the rotors in it.
  const GAS = { steer: 0, throttle: 1, brake: 0, analog: true }, BRAKE = { steer: 0, throttle: 0, brake: 1, analog: true };
  for (const [what, input] of [['on the throttle', GAS], ['on the brake', BRAKE]] as const) {
    const drift = (h: number): number => {
      const c = padCar(makePad('gravel'), ELECTRIC, SPACE);
      c.pos[1] += 40; c.w = [6, 4, 11];
      for (const w of c.wheel) w.omega = 20 / ELECTRIC.R;      // rolling as at 20 m/s
      step(c, NOTHING, RAW, h);
      const L0 = momentum(c), spun = c.wheel[0].omega;
      let most = 0;
      for (let n = 0; n < 0.5 / h; n++) {
        step(c, input, RAW, h);
        const L = momentum(c); most = Math.max(most, Math.hypot(L[0] - L0[0], L[1] - L0[1], L[2] - L0[2]) / Math.hypot(...L0));
      }
      assert.ok(Math.abs(c.wheel[0].omega - spun) > 20, `${what}: the wheels' spin has changed (${spun} to ${c.wheel[0].omega} rad/s)`);
      return most;
    };
    const a = drift(H), b = drift(H / 2);
    assert.ok(a < 0.05, `${what}: the angular momentum moved by ${a}`);
    within(b, a / 2, 0.05, `${what}: half the step, half the error`);
  }
});
