// The wind on the car (src/sim/physics.ts: Options.wind, feelWind; src/sim/vehicle.ts: SIDE_AIR): the air's forces against
// closed forms on a car thrown with no gravity, and against the same throw in still air as the wind sees it; Heald's
// measurements as they were read off his figures; the tyres of a parked car against the push; and the gusts the same in
// every race.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { LESSONS } from '../src/game/school.ts';
import { carryRace, createRace, raceStep, type Race } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, LHS_1140_B, MOON, TITAN, inConditions, type Environment } from '../src/sim/environment.ts';
import { carStep, makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { CARS, ELECTRIC, RALLY_CAR, SIDE_AIR, withKit, withLab, type Vehicle } from '../src/sim/vehicle.ts';
import { BODY_HIGH, windAt, windOf, windTime, type Wind } from '../src/sim/wind.ts';
import { generateStage } from '../src/sim/world.ts';
import { launch, makePad, padCar } from './pad.ts';
import { autopilot } from './support.ts';

const H = 1 / 240, PAD = makePad('tarmac'), BLOWN = { aids: false, auto: true, wind: true }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const within = (a: number, b: number, rel: number, what: string): void => near(a, b, rel * Math.abs(b), what);
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const RAIN = inConditions(EARTH, { weather: 'rain', hour: 'day' }), cut = generateStage(STAGES[0]!);
/** The world with nothing to fall by. */
const NO_G = (env: Environment): Environment => ({ ...env, id: env.id + '-weightless', gravity: 0 });

/** One step of a car thrown level with no gravity, 30 m up: how its velocity and its turning changed, by the air alone (what
 *  the same throw with no air does is taken off). `calm`: with a wind that does not blow, else the stage's. */
function thrown(vehicle: Vehicle, env: Environment, vel: Vec3, calm: boolean, clock = 7): { a: Vec3; turn: Vec3; car: Car } {
  const go = (world: Environment): Car => {
    const c = padCar(PAD, vehicle, world);
    c.pos[1] += 30; c.onGround = 0; launch(c, 1); c.vel = [...vel]; c.clock = clock;
    if (calm && world.airDensity > 0) c.wind = { ...windOf(PAD, world), speed: 0 };
    carStep(c, IDLE, H, BLOWN); return c;
  };
  const world = NO_G(env), c = go(world), c0 = go({ ...world, airDensity: 0 });
  return { a: c.vel.map((x, i) => (x - c0.vel[i]!) / H) as Vec3, turn: c.w.map((x, i) => (x - c0.w[i]!) / H) as Vec3, car: c };
}

test('the wind at the car is the stage\'s, at the car\'s clock and the height of its side, and none where it does not blow', () => {
  const c = makeCar(cut, ELECTRIC, RAIN), w = windOf(cut, RAIN), v: Vec3 = [0, 0, 0]; placeCar(c, cut.startS + 900, 0);
  for (let k = 0; k < 200; k++) {
    const at: Vec3 = [...c.pos]; carStep(c, { steer: 0, throttle: 1, brake: 0 }, STEP, BLOWN);
    near(c.clock, (k + 1) * STEP, 1e-9, 'the clock');
    if (k % 20 === 0 && c.onGround) { windAt(windTime(w, c.clock), at[0], at[2], BODY_HIGH, v); near(c.gust[0], v[0], 1e-9, 'along x'); near(c.gust[2], v[2], 1e-9, 'along z'); }
  }
  assert.ok(Math.hypot(c.gust[0], c.gust[2]) > 1, 'rain blows');
  // 30 m up it blows harder
  const high = thrown(ELECTRIC, RAIN, [0, 0, -20], false).car, low = padCar(PAD, ELECTRIC, RAIN); low.clock = 7; carStep(low, IDLE, H, BLOWN);
  within(Math.hypot(...high.gust) / Math.hypot(...low.gust), Math.log((30 + BODY_HIGH) / 0.03 + 1) / Math.log(BODY_HIGH / 0.03 + 1), 0.01, 'by the logarithm of the height');
  const none = (st: typeof cut, env: Environment, opt: object): void => { const x = makeCar(st, ELECTRIC, env); placeCar(x, st.startS + 50, 0); carStep(x, IDLE, STEP, { ...BLOWN, ...opt }); assert.deepEqual(x.gust.map(Math.abs), [0, 0, 0]); near(x.airSide, 0, 1e-3, 'nothing from the side, N'); };
  none(cut, RAIN, { wind: false }); none(generateStage(STAGES[0]!, MOON.land), MOON, {});
  none({ ...cut, def: { ...cut.def, test: { kind: 'brakes' } } } as unknown as typeof cut, RAIN, {});
});

test('the air pushes by its speed past the car: a car in a wind is pushed as one that moves through still air as the wind sees it', () => {
  for (const [vehicle, env] of [[withKit(RALLY_CAR, 0.5), RAIN], [withKit(ELECTRIC, 1), RAIN], [CARS.find(v => v.id === 'fan')!, LHS_1140_B], [ELECTRIC, TITAN]] as const) for (const vel of [[0, 0, -30], [12, 1, 20], [-15, -2, -3]] as Vec3[]) {
    const a = thrown(vehicle, env, vel, false), g = a.car.gust; assert.ok(Math.hypot(...g) > 0.3);
    const b = thrown(vehicle, env, [vel[0] - g[0], vel[1], vel[2] - g[2]], true), most = Math.hypot(...b.a), turns = Math.hypot(...b.turn);
    assert.deepEqual(b.car.gust.map(Math.abs), [0, 0, 0]);
    for (let i = 0; i < 3; i++) { near(a.a[i]!, b.a[i]!, 1e-3 * most, `${vehicle.id} on ${env.id}: the push, m/s²`); near(a.turn[i]!, b.turn[i]!, 2e-3 * turns, `${vehicle.id} on ${env.id}: the turn, rad/s²`); }
  }
});

test('from the side the air pushes as Heald measured it, and turns the nose with the wind, the tail with one from behind', () => {
  // the force square to the car, on 0.73 of its length times its height over the ground, by the sine of the angle; it acts
  // 0.15 cos α - 0.03 of the length ahead of the middle between the axles
  const v = ELECTRIC, U = 30, z = v.hull.map(p => p[2]), L = Math.max(...z) - Math.min(...z), q = 0.5 * EARTH.airDensity * U * U;
  for (const deg of [5, 10, 30, 60, 90, 120, 140, 170]) for (const hand of [1, -1]) {
    const al = deg * Math.PI / 180, c0 = padCar(PAD, v, NO_G(EARTH)), f = c0.fwd, r = c0.right;
    // moving at α to its nose, so that the air comes from the side it moves to
    const vel = [0, 1, 2].map(i => U * (Math.cos(al) * f[i]! + hand * Math.sin(al) * r[i]!)) as Vec3, t = thrown(v, EARTH, vel, true);
    const height = Math.max(...v.hull.map(p => p[1])) + c0.rideH, area = 0.73 * L * height, push = q * area * Math.sin(al);
    within(-hand * dot(t.a, r) * v.mass, push, 2e-3, `${deg}°: the side force, N`);
    near(-hand * t.car.airSide, push, 2e-3 * push, `${deg}°: as the testing mode shows it`);
    within(dot(t.a, f) * v.mass, -q * v.cdA * Math.cos(al), Math.abs(Math.cos(al)) < 0.01 ? 1e9 : 5e-3, `${deg}°: along the car, the drag`);
    // about the car's up: a push to the left ahead of the centre of mass turns the nose to the left
    const at = (v.a - v.b) / 2 + L * (0.15 * Math.cos(al) - 0.03);
    near(hand * dot(t.turn, t.car.up) * v.I[1], push * at, 0.02 * push * L * 0.15, `${deg}°: the turn, N m`);
  }
  // his model A, the conventional car: the coefficient on its frontal area, and where it acts, as they were read
  const box = 4.57 * 1.86, frontal = 2.32;
  for (const [deg, cy, x] of [[10, 0.59, 0.147], [20, 1.17, 0.128], [30, 1.88, 0.10], [90, 2.68, -0.041], [120, 2.42, -0.108], [140, 1.72, -0.14]] as const) {
    const al = deg * Math.PI / 180, mine = SIDE_AIR.area * box / frontal * Math.sin(al);
    assert.ok(mine / cy > 0.68 && mine / cy < 1.05, `${deg}°: ${mine.toFixed(2)} for his ${cy}`);
    near(SIDE_AIR.ahead * Math.cos(al) - SIDE_AIR.back, x, 0.032, `${deg}°: where it acts`);
  }
});

test('a parked car\'s tyres hold the wind\'s push, and it leans on the wheels away from the wind', () => {
  for (const env of [RAIN, { ...TITAN, id: 'titan' }]) {
    const c = padCar(PAD, ELECTRIC, env); c.hold = true;
    // a wind square to the car, from its left, ten times the stage's, so that the push is seen
    const w: Wind = { ...windOf(PAD, env), speed: 10 * windOf(PAD, env).speed, to: [c.right[0], c.right[2]] }; c.wind = w;
    let held = 0, push = 0, lean = 0, n = 0;
    for (let k = 0; k < 900; k++) { carStep(c, { steer: 0, throttle: 0, brake: 1 }, STEP, BLOWN); if (k > 300) { n++; push += c.airSide; held += c.wheel.reduce((t, x) => t + x.fSide, 0); lean += c.wheel.filter(x => x.contact).reduce((t, x) => t + Math.sign((x.cpx - c.pos[0]) * c.right[0] + (x.cpz - c.pos[2]) * c.right[2]) * x.load, 0); } }
    assert.ok(push / n > 0.01 * c.spec.mass * env.gravity, `${env.id}: a push to speak of, ${(push / n).toFixed(0)} N`);
    within(Math.abs(held / n), push / n, 0.05, env.id + ': the tyres against the push');
    assert.ok(lean / n > 0, env.id + ': on the wheels to its right');
  }
});

test('every race has the same gusts at the same moment, and the clock goes with a car that is carried over', () => {
  const opt = { aids: true, auto: true, wind: true }, run = (o: object, ticks: number): Race => { const r = createRace(cut, ELECTRIC, RAIN, { ...opt, ...o }), d = autopilot(0.9); for (let k = 0; k < ticks; k++) raceStep(r, r.phase === 'run' ? d(r) : IDLE, STEP); return r; };
  const a = run({}, 1500), b = run({}, 1500), still = run({ wind: false }, 1500);
  assert.deepEqual([a.car.pos, a.car.vel, a.car.gust], [b.car.pos, b.car.vel, b.car.gust]);
  assert.notDeepEqual(a.car.pos, still.car.pos, 'the wind is felt');
  assert.ok(Math.abs(a.car.s - still.car.s) < 15, `and is a push, not a shove: ${(a.car.s - still.car.s).toFixed(1)} m in 25 s`);
  const to = createRace(cut, ELECTRIC, RAIN, opt); carryRace(a, to, { parts: true, heat: true }); assert.equal(to.car.clock, a.car.clock);
  raceStep(a, IDLE, STEP); raceStep(to, IDLE, STEP); assert.deepEqual([to.car.pos, to.car.gust], [a.car.pos, a.car.gust]);
});

test('every lesson of the driving school is driven in still air, as its target was measured', () => {
  for (const l of LESSONS) { const r = resolveLesson(FIRST_CHOICE, l); assert.equal(windOf({ ...cut, def: r.def }, r.env).speed, 0, l.id); }
});

test('with its aerodynamics switched off in the lab, no air pushes the car', () => {
  const t = thrown(withLab(withKit(ELECTRIC, 0.5), { air: true }), RAIN, [9, 0, -20], false);
  assert.ok(Math.hypot(...t.a) < 1e-9 && Math.hypot(...t.turn) < 1e-9, t.a.join());
});
