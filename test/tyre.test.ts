// The tyre's lag and the heap that a sliding tyre pushes up on loose ground: closed forms on the flat pad (test/pad.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MOON, type Environment } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { GROUND, type GroundZone } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { makePad, padCar, padVehicle, step } from './pad.ts';

// the gearbox is left alone: the automatic one would put the car in reverse once it stops with the brake held
// the gearbox is left as it is: the automatic one puts a car that stops with the brake held into reverse
const H = 1 / 240, RAW = { aids: false, auto: false }, AIDS = { aids: true, auto: false };
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** A car at rest on the pad, settled on its springs. */
function settled(vehicle: Vehicle, env: Environment, ground?: GroundZone): Car {
  const c = padCar(makePad('gravel'), vehicle, env);
  if (ground) c.ground = [ground, ground, ground];
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
  c.hold = false;
  return c;
}

test('the side force builds over the relaxation length: 63% of it once the tyre has rolled its own radius', () => {
  // A rig: the body is held to one path, sliding at a small angle, while its tyres build their force. After each step
  // the car is put back where it was and as it was moving, and the step's change in its sideways speed is the force.
  for (const [vehicle, env, v] of [[ELECTRIC, EARTH, 15], [ELECTRIC, EARTH, 30], [RALLY_CAR, EARTH, 20], [setUpFor(ELECTRIC, MOON.gravity), MOON, 8]] as const) {
    const c = settled(padVehicle(vehicle, 'gravel'), env), pos = [...c.pos] as typeof c.pos, q = [...c.q] as typeof c.q, right = [...c.right];
    const beta = 0.5 * Math.PI / 180, vel = c.fwd.map((f, i) => v * (Math.cos(beta) * f + Math.sin(beta) * right[i]!)) as typeof c.vel;
    for (const w of c.wheel) w.omega = v * Math.cos(beta) / vehicle.R;
    c.gear = 0;      // in neutral: no engine or motor holds the wheels back, so that they only roll
    const force: number[] = [];
    for (let i = 0; i < 40 * vehicle.R / (v * H); i++) {
      c.vel = [...vel]; c.w = [0, 0, 0]; c.pos = [...pos]; c.q = [...q];
      step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: false, auto: false }, H);
      force.push(-dot(c.vel.map((x, j) => x - vel[j]!), right) / H);
    }
    const end = force.at(-1)!, at = (d: number): number => { const x = d / (v * H) - 1, i = Math.floor(x); return force[i]! + (force[i + 1]! - force[i]!) * (x - i); };
    assert.ok(end > 0, 'it pushes against the slide');
    for (const n of [1, 2]) {
      const share = at(n * vehicle.R) / end, expected = 1 - Math.exp(-n);
      assert.ok(Math.abs(share - expected) < 0.02, `${vehicle.id} in ${env.id} at ${v} m/s: after rolling ${n} radius, ${share.toFixed(4)} of the force, expected ${expected.toFixed(4)}`);
    }
  }
});

/** Braking straight from v to a stop on the pad: the distance, m. `held` keeps the brake aid on all four wheels (the
 *  driver steers, on a car whose steering barely turns its wheels), as anti-lock brakes do. */
function stop(vehicle: Vehicle, env: Environment, ground: GroundZone, v: number, how: 'locked' | 'held'): number {
  const car = how === 'held' ? { ...vehicle, maxLock: 1e-6 } : vehicle, c = settled(car, env, ground);
  c.vel = [c.fwd[0] * v, c.fwd[1] * v, c.fwd[2] * v]; c.speed = v;
  for (const w of c.wheel) w.omega = v / vehicle.R;
  const x0 = [...c.pos];
  for (let i = 0; i < 60 / H && c.speed > 0.01; i++) step(c, { steer: how === 'held' ? 0.3 : 0, throttle: 0, brake: 1, analog: true }, how === 'held' ? AIDS : RAW, H);
  assert.ok(c.speed <= 0.01, 'it stops');
  return Math.hypot(c.pos[0] - x0[0]!, c.pos[2] - x0[2]!);
}

// The four-wheel-drive car with its engine across it, so that nothing spinning in it turns it as it brakes (see
// test/accuracy.test.ts), on its gravel tyres, which grip on the loose gravel of a verge as on a stage's.
const ACROSS: Vehicle = { ...RALLY_CAR, spinAxis: [-1, 0, 0] };
const LOOSE: GroundZone = { ...GROUND.gravel[1], rough: 0, drag: 0 }, FIRM: GroundZone = { ...LOOSE, heap: 0 };
const onLoose = padVehicle(ACROSS, 'gravel', { road: RALLY_CAR.tyres.gravel.grip[1] });

test('on loose gravel a car stops shorter on locked wheels than with anti-lock brakes, by what the heap gives', () => {
  // Nine cars with anti-lock brakes on 5 cm of loose crushed limestone stopped 27% longer on average than with their
  // wheels locked (SAE 1999-01-1287); the heap of the verge's gravel is chosen to give that, from 25 m/s.
  const locked = stop(onLoose, EARTH, LOOSE, 25, 'locked'), held = stop(onLoose, EARTH, LOOSE, 25, 'held');
  assert.ok(Math.abs(held / locked - 1.27) < 0.03, `held ${held.toFixed(2)} m, locked ${locked.toFixed(2)} m: ${(held / locked).toFixed(3)}`);
  // with no heap, locked wheels stop longer: past its best slip a tyre grips less
  const lockedFirm = stop(onLoose, EARTH, FIRM, 25, 'locked'), heldFirm = stop(onLoose, EARTH, FIRM, 25, 'held');
  assert.ok(lockedFirm > heldFirm * 1.02, `firm: locked ${lockedFirm.toFixed(2)} m, held ${heldFirm.toFixed(2)} m`);
  // the heap is a share of the load, so on the Moon, at the speed that goes by the square root of its gravity, the same
  const moon = setUpFor(onLoose, MOON.gravity), k = Math.sqrt(MOON.gravity / EARTH.gravity);
  const ratio = stop(moon, MOON, LOOSE, 25 * k, 'held') / stop(moon, MOON, LOOSE, 25 * k, 'locked');
  assert.ok(Math.abs(ratio - held / locked) < 0.05, `the Moon: ${ratio.toFixed(3)}, Earth: ${(held / locked).toFixed(3)}`);
});

test('the brake aid lets the front wheels lock on loose ground while the driver does not steer, and the car stops shorter', () => {
  // The electric car, whose axles are not coupled: in the four-wheel-drive car the centre coupling drags the rear
  // wheels down with the locked front ones, as it would in a real one.
  const car = padVehicle(ELECTRIC, 'gravel', { road: ELECTRIC.tyres.gravel.grip[1] });
  const aided = (ground: GroundZone): number => {
    const c = settled(car, EARTH, ground), x0 = [...c.pos];
    c.vel = [c.fwd[0] * 25, c.fwd[1] * 25, c.fwd[2] * 25]; c.speed = 25;
    for (const w of c.wheel) w.omega = 25 / car.R;
    let frontLocked = 0, rearLocked = 0;
    for (let i = 0; i < 60 / H && c.speed > 0.01; i++) {
      step(c, { steer: 0, throttle: 0, brake: 1, analog: true }, AIDS, H);
      if (c.speed > 5) { if (c.wheel[0].omega < 0.2) frontLocked++; if (c.wheel[2].omega * car.R < 0.2 * c.speed) rearLocked++; }
    }
    assert.ok(ground.heap ? frontLocked > 0 && rearLocked === 0 : frontLocked === 0, `heap ${ground.heap}: the front wheels locked on ${frontLocked} steps, the rear ones on ${rearLocked}`);
    return Math.hypot(c.pos[0] - x0[0]!, c.pos[2] - x0[2]!);
  };
  const loose = aided(LOOSE), held = stop(car, EARTH, LOOSE, 25, 'held');
  assert.ok(loose < held * 0.95, `straight on loose gravel: ${loose.toFixed(2)} m, with all four wheels held ${held.toFixed(2)} m`);
  aided(FIRM);
});

test('a wheel that spins under power pushes up no heap: it pulls away on loose gravel as it does on firm', () => {
  const pull = (ground: GroundZone): number => {
    const c = settled(onLoose, EARTH, ground), x0 = [...c.pos];
    for (let i = 0; i < 4 / H; i++) step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, RAW, H);
    assert.ok(c.wheel.every(w => w.heap < 0.05), 'no heap: ' + c.wheel.map(w => w.heap.toFixed(3)).join(', '));
    return Math.hypot(c.pos[0] - x0[0]!, c.pos[2] - x0[2]!);
  };
  const loose = pull(LOOSE), firm = pull(FIRM);
  assert.ok(Math.abs(loose / firm - 1) < 0.01, `loose ${loose.toFixed(2)} m, firm ${firm.toFixed(2)} m`);
});
