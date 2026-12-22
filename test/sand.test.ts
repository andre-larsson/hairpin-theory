// The sand that the wheels throw (src/render/sand.ts) and the way their treads move over the ground (dust.ts:
// treadSlide), against what the wheels do, written out here: a wheel's rim speed less the car's, a thrown stone's
// parabola and its time in the air, and a count of what was dug at different rates of frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MARS, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { GROUND, STAGES } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { ELECTRIC, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { dustAir, treadSlide } from '../src/render/dust.ts';
import { MAX_SAND, PACKED, SAND_DEPTH, SAND_EVERY, SAND_ROLL, SAND_SIZE, SAND_WIDE, clearSand, createSand, sandOf, sandSize, stepSand, throwSand, type Sand } from '../src/render/sand.ts';
import { launch, makePad, padCar, step } from './pad.ts';

const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}%`);
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const pad = makePad('gravel'), gravel = GROUND.gravel[0], NONE = { steer: 0, throttle: 0, brake: 0, analog: true }, OFF = { aids: false, auto: true };
/** A car on the pad, on its wheels at `speed`, the ground under it gravel to the picture. */
function rolling(speed: number, env: Environment = EARTH): Car {
  const c = padCar(pad, env === EARTH ? RALLY_CAR : setUpFor(ELECTRIC, env.gravity), env);
  c.hold = false; step(c, NONE, OFF, 1 / 240); launch(c, speed);
  for (let i = 0; i < 24; i++) step(c, NONE, OFF, 1 / 240);
  c.ground = [gravel, gravel, gravel];
  return c;
}
const dug = (s: Sand): number => { let m = 0; for (let k = 0; k < s.parcels; k++) m += s.mass[k]!; for (const w of s.dug) m += w; return m; };

test('the tread moves over the ground as the wheel turns and the car goes: back under a wheel that spins, on under one that locks, aside under one that slides', () => {
  const t: Vec3 = [0, 0, 0];
  // wheels that spin: the rim's speed over the car's, backward
  const spin = rolling(3);
  for (let i = 0; i < 60; i++) step(spin, { ...NONE, throttle: 1 }, OFF, 1 / 240);
  let most = 0;
  for (const w of spin.wheel) {
    const rim = w.omega * spin.spec.R - dot(spin.vel, spin.fwd), v = treadSlide(spin, w, t);
    assert.ok(Math.abs(dot(t, spin.fwd) + rim) < 0.05 * Math.abs(rim) + 0.05, `back at ${rim.toFixed(2)} m/s: ${dot(t, spin.fwd).toFixed(2)}`);
    within(Math.hypot(...t), v, 1e-9, 'how fast'); most = Math.max(most, rim);
  }
  assert.ok(most > 2, `the wheels spin: ${most.toFixed(2)} m/s`);
  // wheels that lock: the car's own speed, on ahead
  const lock = rolling(15);
  for (let i = 0; i < 60; i++) step(lock, { ...NONE, brake: 1, handbrake: true }, OFF, 1 / 240);
  const w = lock.wheel.reduce((a, b) => a.omega < b.omega ? a : b), v = dot(lock.vel, lock.fwd);
  assert.ok(w.omega * lock.spec.R < 0.05 * v, 'a wheel has locked');
  treadSlide(lock, w, t); within(dot(t, lock.fwd), v - w.omega * lock.spec.R, 0.03, 'on ahead');
  // a car thrown to its right: its treads go to the right with it
  const side = rolling(15);
  for (let c = 0; c < 3; c++) side.vel[c] = side.vel[c]! + side.right[c]! * 4;
  for (let i = 0; i < 12; i++) step(side, NONE, OFF, 1 / 240);
  for (const x of side.wheel) { treadSlide(side, x, t); assert.ok(dot(t, side.right) > 1.5, `to the right: ${dot(t, side.right).toFixed(2)}`); }
});

test('what is dug is a layer of loose sand under the tread, a tenth of it where the tread rolls, the same at any rate of frames', () => {
  const car = rolling(20), kind = sandOf(generateStage(STAGES[0]!), EARTH), T = 1, metres = car.speed * T, t: Vec3 = [0, 0, 0];
  let slid = 0;
  for (const w of car.wheel) slid += treadSlide(car, w, t) * T;
  const layer = SAND_DEPTH * SAND_WIDE * PACKED * kind.rho * (slid + SAND_ROLL * 4 * metres);
  for (const rate of [24, 60, 144]) {
    const s = createSand();
    for (let i = 0; i < T * rate; i++) throwSand(s, car, kind, false, 1 / rate);
    within(dug(s), layer, 1e-4, `at ${rate} frames a second`);
    const each = Math.floor((metres + slid / 4) / SAND_EVERY);
    assert.ok(Math.abs(s.parcels - 4 * each) <= 4, `${s.parcels} parcels, about ${4 * each}`);
    for (let k = 0; k < s.parcels; k++) assert.ok(s.d[k]! >= kind.from * 0.999 && s.d[k]! <= kind.to * 1.001, 'a grain of the ground\'s sizes');
  }
  // with none free, what is dug waits for the next
  const full = createSand(); full.parcels = MAX_SAND;
  for (let i = 0; i < 60; i++) throwSand(full, car, kind, false, 1 / 60);
  assert.equal(full.parcels, MAX_SAND); within(full.dug.reduce((a, b) => a + b, 0), layer, 1e-4, 'kept while none is free');
  clearSand(full); assert.equal(dug(full), 0);
});

test('no sand in the rain, from a hard road or from wheels in the air', () => {
  const kind = sandOf(generateStage(STAGES[0]!), EARTH), car = rolling(20), s = createSand();
  throwSand(s, car, kind, true, 1); assert.equal(dug(s), 0, 'in the rain');
  const hard = GROUND.tarmac[0]; car.ground = [hard, hard, hard]; throwSand(s, car, kind, false, 1); assert.equal(dug(s), 0, 'from tarmac');
  car.ground = [gravel, gravel, gravel]; for (const w of car.wheel) w.contact = false;
  throwSand(s, car, kind, false, 1); assert.equal(dug(s), 0, 'in the air');
});

test('where there is no air every grain flies the same parabola and lands when a stone would; in air the fine ones stop first', () => {
  const st = generateStage(STAGES[0]!, MOON.land), kind = sandOf(st, MOON), a = dustAir(MOON), dt = 1 / 60, i = 200, x = st.px[i]!, z = st.pz[i]!, y = st.py[i]!;
  /** Parcels thrown from the road's middle at `v`, of the finest and the coarsest grains. */
  const throwTwo = (v: Vec3, d: [number, number]): Sand => {
    const s = createSand(); s.parcels = 2;
    for (let k = 0; k < 2; k++) { s.p.set([x, y, z, ...v], k * 6); s.d[k] = d[k]!; s.mass[k] = 0.01; s.thrown[k] = Math.hypot(...v); s.floor[k] = y; }
    return s;
  };
  const up = 4, s = throwTwo([0, up, 0], [kind.from, kind.to]);
  let highest = 0, t = 0;
  while (s.parcels && t < 30) { t += dt; stepSand(s, st, kind, a, dt); if (s.parcels) highest = Math.max(highest, s.p[1]! - y); if (s.parcels === 2) within(s.p[1]! + 100, s.p[7]! + 100, 1e-6, 'both alike'); }
  within(highest, up * up / (2 * MOON.gravity), 0.01, 'v²/2g high');
  // back on the ground after 2v/g, and gone when it has sunk by its σ: at the speed it came down, that much later
  const down = 2 * up / MOON.gravity, sigma = SAND_SIZE + 0.12 * up * down;
  assert.ok(t > down && t < down + 1.5 * sigma / up + 0.05, `gone after ${t.toFixed(2)} s, on the ground after ${down.toFixed(2)}`);
  // on Earth, thrown level: the fine grains stop within a metre, the coarse ones fly on past them
  const earth = generateStage(STAGES[0]!), e = createSand(), k = sandOf(earth, EARTH);
  e.parcels = 2;
  for (let n = 0; n < 2; n++) { e.p.set([earth.px[i]!, earth.py[i]! + 50, earth.pz[i]!, 8, 0, 0], n * 6); e.d[n] = [k.from, k.to][n]!; e.mass[n] = 0.01; e.thrown[n] = 8; e.floor[n] = earth.py[i]!; }
  for (let n = 0; n < 60; n++) stepSand(e, earth, k, dustAir(EARTH), dt);
  const fine = e.p[0]! - earth.px[i]!, coarse = e.p[6]! - earth.px[i]!;
  assert.ok(fine < 1 && coarse > 2 * fine, `fine ${fine.toFixed(2)} m, coarse ${coarse.toFixed(2)} m`);
  assert.ok(e.p[7]! < e.p[1]!, 'and falls faster');
});

test('a parcel spreads while its grains fly on, and no more once the air has stopped them', () => {
  within(sandSize(3, 5, Infinity), SAND_SIZE + 0.12 * 15, 1e-9, 'in no air, by the way flown');
  within(sandSize(100, 5, 0.1), SAND_SIZE + 0.12 * 0.5, 1e-9, 'in air, by the way to its stop');
  assert.equal(sandSize(0, 5, 0.1), SAND_SIZE);
});

test('each world throws its own ground', () => {
  const colour = (env: Environment): number[] => [...sandOf(generateStage(STAGES[0]!, env.land), env).albedo];
  const all = [EARTH, MOON, MARS, TITAN].map(e => colour(e).join());
  assert.equal(new Set(all).size, 4);
  const [r, , b] = colour(MARS); assert.ok(r! > 2 * b!, 'Mars\'s is red');
  assert.equal(sandOf(generateStage(STAGES[1]!), EARTH).rho, 917, 'snow throws ice');
});
