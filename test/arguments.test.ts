// The environment and the vehicle are arguments of the simulation: change one and the simulation answers as
// physics says it must. These are not the closed-form accuracy tests on a flat pad (those come before other
// worlds do); they show that no number of the car or of the world is still fixed inside the simulation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EARTH, type Environment } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { qFromHeading } from '../src/sim/util.ts';
import { DS, STAGES, groundAt, liftSpeed, roadAt, type Ground, type Stage } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { buildPace } from '../src/sim/pace.ts';
import { autoDrive, carShift, carStep, makeCar, placeCar, steerLock, type Car, type Input, type Options } from '../src/sim/physics.ts';
import { ELECTRIC, RALLY_CAR, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { fullState } from './support.ts';

const st: Stage = generateStage(STAGES[0]!);      // north-cut: gravel
const MOON: Environment = { name: 'a test', id: 'moon', gravity: 1.62, airDensity: 0, oxygen: 0, temperature: 330, land: EARTH.land };
const HEAVY: Environment = { name: 'a test', id: 'heavy', gravity: 24.79, airDensity: 0, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land };
const AIDS: Options = { aids: true, auto: true };
const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const SUBSTEP = STEP / 4;
const near = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}%`);

/** A car on the road at the start, lifted `lift` metres. */
function carAt(vehicle: Vehicle, env: Environment, lift = 0, back = 6): Car {
  const c = makeCar(st, vehicle, env); placeCar(c, st.startS - back, 0); c.pos[1] += lift;
  return c;
}
function settle(c: Car, ticks = 240): Car {
  for (let i = 0; i < ticks; i++) { c.hold = true; carStep(c, NOTHING, STEP, AIDS); }
  c.events.length = 0;
  return c;
}

// ---- the environment ----

for (const env of [{ ...EARTH, airDensity: 0 }, MOON, HEAVY]) test(`with no air and a gravity of ${env.gravity}, a car falls as that gravity says`, () => {
  const c = carAt(RALLY_CAR, env, 60), y0 = c.pos[1], ticks = 60, t = ticks * STEP;
  for (let i = 0; i < ticks; i++) carStep(c, NOTHING, STEP, AIDS);
  assert.equal(c.onGround, 0, 'it is still in the air');
  near(-c.vel[1], env.gravity * t, 1e-12, 'speed');
  near(y0 - c.pos[1], env.gravity * t * (t + SUBSTEP) / 2, 1e-12, 'distance');      // the speed is stepped before the position
});

test('the drag of the air grows with its density and with the drag area of the car, and is nothing in no air', () => {
  const v0 = 40, wide: Vehicle = { ...RALLY_CAR, cdA: RALLY_CAR.cdA * 2 };
  const lost = (vehicle: Vehicle, airDensity: number): number => {
    const c = carAt(vehicle, { name: 'a test', id: 'test', gravity: 0, airDensity, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land }, 60);
    c.vel = [c.fwd[0] * v0, c.fwd[1] * v0, c.fwd[2] * v0];
    carStep(c, NOTHING, STEP, AIDS);
    return v0 - (c.vel[0] * c.fwd[0] + c.vel[1] * c.fwd[1] + c.vel[2] * c.fwd[2]);
  };
  const expected = (cdA: number, rho: number): number => 0.5 * rho * cdA * v0 * v0 / RALLY_CAR.mass * STEP;
  assert.ok(Math.abs(lost(RALLY_CAR, 0)) < 1e-12, 'no air, no drag');
  near(lost(RALLY_CAR, 1.2), expected(RALLY_CAR.cdA, 1.2), 1e-3, 'on Earth');
  near(lost(RALLY_CAR, 0.02), expected(RALLY_CAR.cdA, 0.02), 1e-3, 'in thin air');
  near(lost(RALLY_CAR, 5.4), expected(RALLY_CAR.cdA, 5.4), 1e-2, 'in thick air');
  near(lost(wide, 1.2), expected(wide.cdA, 1.2), 1e-3, 'a car with twice the drag area');
});

test('at rest the wheels carry the weight, whatever the gravity and the mass', () => {
  const heavier: Vehicle = { ...RALLY_CAR, mass: RALLY_CAR.mass * 1.4 };
  for (const [vehicle, env] of [[RALLY_CAR, EARTH], [RALLY_CAR, MOON], [heavier, EARTH], [RALLY_CAR, { ...EARTH, gravity: 15 }]] as const) {
    const c = settle(carAt(vehicle, env)), load = c.wheel.reduce((sum, w) => sum + w.load, 0);
    assert.equal(c.onGround, 4, env.id);
    assert.ok(c.speed < 0.01, `${env.id}: it stands still (${c.speed} m/s)`);
    near(load, vehicle.mass * env.gravity, 0.01, `${env.id}, ${vehicle.mass} kg: the load on the four wheels`);
  }
});

test('the springs keep their length: under less gravity the same car rests higher, by what its springs give back', () => {
  const height = (env: Environment): number => { const c = settle(carAt(RALLY_CAR, env)); return c.pos[1] - groundAt(st, c.pos[0], c.pos[2], c.hint, {} as Ground).h; };
  const su = RALLY_CAR.setups.gravel, L = RALLY_CAR.a + RALLY_CAR.b, dg = EARTH.gravity - MOON.gravity;
  const riseF = RALLY_CAR.mass * dg * (RALLY_CAR.b / L) / 2 / su.kf, riseR = RALLY_CAR.mass * dg * (RALLY_CAR.a / L) / 2 / su.kr;
  const earth = height(EARTH), moon = height(MOON);
  near(earth, su.cgH, 0.02, 'on Earth, the height of the setup');
  near(moon - earth, (RALLY_CAR.b * riseF + RALLY_CAR.a * riseR) / L, 0.05, 'the rise on the Moon');
});

test('a car is put down where it will rest: under any gravity it settles by the same two or three centimetres', () => {
  const sink = (env: Environment): number => { const c = carAt(RALLY_CAR, env), y0 = c.pos[1]; let top = 0; for (let i = 0; i < 180; i++) { c.hold = true; carStep(c, NOTHING, STEP, AIDS); top = Math.max(top, c.pos[1] - y0); } assert.ok(top < 0.001, env.id + ': it does not spring up'); return y0 - c.pos[1]; };
  const earth = sink(EARTH);
  assert.ok(earth > 0.02 && earth < 0.035, 'on Earth: ' + earth);
  for (const env of [MOON, { ...EARTH, id: 'twice', gravity: 19.62 }]) assert.ok(Math.abs(sink(env) - earth) < 0.003, env.id);
});

test('full steering lock is sized for the grip that the gravity gives', () => {
  const lock = (env: Environment, v: number): number => steerLock(makeCar(st, RALLY_CAR, env), v);
  const slip = lock(EARTH, 1e6), L = RALLY_CAR.a + RALLY_CAR.b;      // at a very high speed only the slip angle is left
  near(Math.tan(lock(EARTH, 30) - slip), L * 10 / 900, 1e-6, 'on Earth: 10 m/s² at 30 m/s');
  near(Math.tan(lock(MOON, 30) - slip), L * 10 * (MOON.gravity / EARTH.gravity) / 900, 1e-6, 'on the Moon');
  assert.equal(lock(EARTH, 3), RALLY_CAR.maxLock, 'at walking speed the lock is the most the car has');
});

test('what helps the driver acts at the speeds that the gravity gives', () => {
  // The same slide on the Moon as on Earth: every speed and every turning rate smaller by the square root of the
  // gravity ratio, which is how the same car does the same thing there. The steering aid must answer with the same angle.
  const slide = (env: Environment, aids: boolean): number => {
    const c = carAt(RALLY_CAR, env, 60), k = Math.sqrt(env.gravity / EARTH.gravity), along = 9 * k, across = 1.2 * k, yaw = 0.3 * k;
    c.vel = [c.fwd[0] * along + c.right[0] * across, c.fwd[1] * along + c.right[1] * across, c.fwd[2] * along + c.right[2] * across];
    c.w = [c.up[0] * yaw, c.up[1] * yaw, c.up[2] * yaw]; c.speedF = along; c.speed = Math.hypot(along, across);
    carStep(c, { steer: 0, throttle: 0, brake: 0, analog: false }, STEP, { aids, auto: true });
    return c.steerAngle;
  };
  const earth = slide(EARTH, true);
  assert.ok(Math.abs(earth) > 0.03, 'on Earth the aid steers into the slide: ' + earth);
  assert.ok(Math.abs(slide(MOON, true) - earth) < 1e-12, 'on the Moon, the same angle');
  assert.equal(slide(EARTH, false), 0, 'without the aid, none');
  const car = (env: Environment): Car => makeCar(st, RALLY_CAR, env);
  assert.equal(car(EARTH).speedScale, 1); assert.equal(car(EARTH).brakeRelease, 0.2);
  near(car(MOON).brakeRelease, 0.2 * MOON.gravity / EARTH.gravity, 1e-12, 'the share of the brake that the aid leaves on a locking wheel');
  assert.equal(car({ ...EARTH, gravity: 60 }).brakeRelease, 1, 'it never adds to the brake');
  // and with no gravity at all there is no such speed, but every answer is still a number
  const none: Environment = { name: 'a test', id: 'none', gravity: 0, airDensity: 0, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land }, floating = carAt(RALLY_CAR, none, 60);
  carStep(floating, { steer: 0.5, throttle: 1, brake: 0, analog: false }, STEP, { aids: true, auto: true });
  const drive = autoDrive(floating, buildPace(st, RALLY_CAR, none), 0.9);
  for (const x of [floating.steerAngle, drive.steer, drive.throttle, drive.brake, ...floating.pos, ...floating.vel, ...floating.w]) assert.ok(Number.isFinite(x), 'with no gravity: ' + x);
  assert.throws(() => setUpFor(RALLY_CAR, 0), RangeError);
});

// ---- the reference speeds ----

test('the reference speeds follow the gravity, the oxygen, the mass, the power and the top speed', () => {
  // the Moon under a dome of Earth's air, where the engine runs
  const dome: Environment = { ...MOON, id: 'moon under a dome', airDensity: EARTH.airDensity, oxygen: EARTH.oxygen };
  const earth = buildPace(st, RALLY_CAR, EARTH), moon = buildPace(st, RALLY_CAR, dome);
  const k = Math.sqrt(MOON.gravity / EARTH.gravity), dead = buildPace(st, RALLY_CAR, MOON).vref, still = buildPace(st, RALLY_CAR, { ...EARTH, oxygen: 0 }).vref;
  assert.ok(Math.max(...dead) <= 3 * k * 1.000001 && Math.max(...still) <= 3 * 1.000001, 'with no oxygen the engine gives nothing, and the pace stays at its start');
  const ratio = Math.sqrt(MOON.gravity / EARTH.gravity), a = Math.round(st.startS / DS), b = Math.round(st.finishS / DS);
  // on the Moon no sample is faster than on Earth, and none is slower than the square root of the gravity ratio allows
  for (let i = a; i <= b; i++) {
    assert.ok(moon.vref[i]! <= earth.vref[i]! * 1.000001, 'sample ' + i);
    assert.ok(moon.vref[i]! >= earth.vref[i]! * ratio * 0.999999, 'sample ' + i);
  }
  assert.ok(moon.refTime > earth.refTime && moon.refTime < earth.refTime / ratio);
  // what the pace is made of, under any gravity: no more grip than there is in a corner, on the brakes or on the throttle
  for (const [pace, env] of [[earth, EARTH], [moon, dome]] as const) {
    const v = pace.vref, grip = RALLY_CAR.tyres.gravel.pace * env.gravity, slack = 1.001;
    for (let i = a; i < b; i++) {
      const v0 = v[i]!, v1 = v[i + 1]!;
      assert.ok(v0 * v0 * Math.abs(st.kap[i]!) <= grip * 0.86 * slack, `${env.id}, sample ${i}: the corner`);
      assert.ok(v0 * v0 - v1 * v1 <= (2 * grip * 0.72 * DS + 0.01) * slack, `${env.id}, sample ${i}: the brakes`);
      assert.ok(v1 * v1 - v0 * v0 <= (2 * grip * 0.62 * DS + 0.01) * slack, `${env.id}, sample ${i}: the throttle`);
    }
  }
  // over a crest, the speed that flies the same path: 30 m/s on Earth over a jump, and over a crest no more than 36 nor
  // than the speed at which it would throw the car
  const capOf = (k: number, g: number): number => earth.jumps[k] ? 30 : Math.min(36, liftSpeed(st.crests[k]!, g) / Math.sqrt(g / 9.81));
  assert.deepEqual(moon.jumps, earth.jumps, 'the same jumps on the Moon');
  st.crests.forEach((c, k) => {
    const i = Math.round(c.s / DS), cap = capOf(k, 9.81);
    assert.ok(earth.vref[i]! <= cap * 1.000001 && moon.vref[i]! <= cap * ratio * 1.000001, 'the crest at ' + c.s);
  });
  assert.ok(st.crests.some((c, k) => Math.abs(moon.vref[Math.round(c.s / DS)]! / (capOf(k, 9.81) * ratio) - 1) < 1e-6), 'on the Moon a crest sets the speed');
  const slowTop = buildPace(st, { ...RALLY_CAR, paceTop: 30 }, EARTH);
  assert.ok(Math.max(...slowTop.vref) <= 30 && Math.max(...earth.vref) > 40);
  assert.ok(buildPace(st, { ...RALLY_CAR, mass: RALLY_CAR.mass * 1.4 }, EARTH).refTime > earth.refTime, 'a heavier car is slower out of the corners');
  assert.ok(buildPace(st, { ...RALLY_CAR, pacePower: RALLY_CAR.pacePower * 1.4 }, EARTH).refTime < earth.refTime, 'more power is faster');
  const grippy: Vehicle = { ...RALLY_CAR, tyres: { ...RALLY_CAR.tyres, gravel: { ...RALLY_CAR.tyres.gravel, pace: 1 } } };
  assert.ok(buildPace(st, grippy, EARTH).refTime < earth.refTime, 'more grip is faster');
});

// ---- the vehicle ----

/** Six short runs that between them use every part of the car. Each gives a digest of the car after every tick. */
const RUNS: ((vehicle: Vehicle, env: Environment) => string)[] = (() => {
  const run = (c: Car, ticks: number, opt: Options, input: (t: number) => Input, shift?: (t: number) => number): string => {
    const h = createHash('sha256');
    c.hold = false;
    for (let t = 1; t <= ticks; t++) { const dir = shift ? shift(t) : 0; if (dir) carShift(c, dir); carStep(c, input(t), STEP, opt); c.events.length = 0; h.update(fullState(c)); }
    return h.update(new Float64Array([c.damage, c.pull])).digest('hex');
  };
  const key = (steer: number, throttle: number, brake: number, handbrake = false): Input => ({ steer, throttle, brake, handbrake, analog: false });
  return [
    // dropped on its wheels, hard enough for the bump stops
    (vehicle, env) => run(carAt(vehicle, env, 1.6), 150, AIDS, () => NOTHING),
    // dropped on its roof
    (vehicle, env) => {
      const c = carAt(vehicle, env, 4, 20), q = roadAt(st, st.startS - 20);
      c.q = qFromHeading(Math.atan2(q.tx, -q.tz), [0, -1, 0]);
      return run(c, 240, AIDS, () => NOTHING);
    },
    // along the left edge of the road, straight at the post of the start gate, which it hits as it brakes
    (vehicle, env) => {
      const c = makeCar(st, vehicle, env); placeCar(c, st.startS - 30, -st.gates[0]!.w + 1.2);
      return run(settle(c, 30), 300, AIDS, t => t <= 200 ? key(0, 1, 0) : key(0.3, 0, 1));
    },
    // the autopilot from the start line, to the speeds of its pace
    (vehicle, env) => {
      const c = settle(carAt(vehicle, env), 30), pace = buildPace(st, vehicle, env);
      return run(c, 600, AIDS, () => autoDrive(c, pace, 0.9)) + createHash('sha256').update(new Uint8Array(pace.vref.buffer)).digest('hex');
    },
    // keys, the handbrake and full lock, with no aids; then backing up
    (vehicle, env) => run(settle(carAt(vehicle, env), 30), 620, { aids: false, auto: true },
      t => t <= 200 ? key(0, 1, 0) : t <= 230 ? key(-1, 1, 0) : t <= 270 ? key(-1, 0, 0, true) : t <= 310 ? key(1, 1, 0) : t <= 460 ? key(0, 0, 1) : key(0.5, 0, 1)),
    // the gearbox by hand: first gear to the limiter, up through every gear, and down into reverse
    (vehicle, env) => run(settle(carAt(vehicle, env), 30), 560, { aids: true, auto: false },
      t => t <= 380 ? key(0, 1, 0) : t <= 460 ? key(0, 0, 1) : key(0, 1, 0),
      t => t === 200 || t === 240 || t === 280 || t === 320 ? 1 : t >= 390 && t <= 490 && t % 20 === 0 ? -1 : 0),
  ];
})();
/** Whether the vehicle drives any of the runs differently from `base`. It stops at the first that differs. */
const differs = (vehicle: Vehicle, env: Environment, base: string[]): boolean => RUNS.some((run, i) => run(vehicle, env) !== base[i]);

/** Every number of the vehicle that this stage uses, with a way to change it. The hull changes by coordinate and the
 *  torque curve as a whole; the setups and the tyres are those for gravel. */
function numbers(v: Vehicle): [name: string, change: (factor: number) => void][] {
  const out: [string, (f: number) => void][] = [];
  const field = (o: object, key: string, name: string): void => { const r = o as Record<string, number>; out.push([name, f => { r[key] = r[key]! * f; }]); };
  const all = (o: object, name: string): void => { for (const [key, x] of Object.entries(o)) if (typeof x === 'number') field(o, key, name + key); };
  all(v, '');
  for (const k of [0, 1, 2]) out.push(['I[' + k + ']', f => { v.I[k] = v.I[k]! * f; }]);
  for (const k of [0, 1, 2]) out.push(['hull[][' + k + ']', f => { for (const p of v.hull) p[k] = p[k]! * f; }]);
  all(v.brakeHeatF, 'brakeHeatF.'); all(v.brakeHeatR, 'brakeHeatR.');
  if (v.powertrain === 'combustion') {
    out.push(['torque', f => { for (const p of v.torque) p[1] *= f; }], ['torque rpm', f => { for (const p of v.torque) p[0] *= f; }]);
    v.gears.forEach((_, k) => out.push(['gears[' + k + ']', f => { v.gears[k] = v.gears[k]! * f; }]));
  } else {
    if (v.front) { all(v.front, 'front.'); all(v.front.heat, 'front.heat.'); }
    if (v.rear) { all(v.rear, 'rear.'); all(v.rear.heat, 'rear.heat.'); }
  }
  all(v.setups.gravel, 'setups.gravel.');
  all(v.tyres.gravel, 'tyres.gravel.');
  v.tyres.gravel.grip.forEach((g, k) => { if (g) all(g, 'tyres.gravel.grip[' + k + '].'); });
  return out;
}

/** The numbers of the parts that heat goes into, and the motors' efficiency: they change the temperatures (test/heat.test.ts
 *  holds them to that), and as long as no part is hot enough to do less, nothing else; once one is, every one of them changes
 *  the driving, which test/heat.test.ts holds as well. */
const heatNumbers = (v: Vehicle): string[] => numbers(structuredClone(v)).map(n => n[0]).filter(n => /^brakeHeat|\.heat\.|\.efficiency$/.test(n));

/** The numbers of the vehicle that change none of the runs when each is changed alone. */
function deadNumbers(vehicle: Vehicle, base: string[], factor: Record<string, number>): string[] {
  const names = numbers(structuredClone(vehicle)).map(n => n[0]), dead: string[] = [];
  assert.ok(names.length > 40, 'the list has the numbers of the vehicle (' + names.length + ')');
  for (let i = 0; i < names.length; i++) {
    const v = structuredClone(vehicle);
    numbers(v)[i]![1](factor[names[i]!] ?? 1.07);
    if (!differs(v, EARTH, base)) dead.push(names[i]!);
  }
  return dead;
}

test('every number of the vehicle changes how the car drives, and so does every number of the environment', () => {
  const base = RUNS.map(run => run(RALLY_CAR, EARTH));
  assert.ok(!differs(structuredClone(RALLY_CAR), EARTH, base), 'the same vehicle drives the same');
  // 7% more of each. Four need more to show at all: a redline below the shift point, so that the limiter comes
  // first, a limit on the revs after a shift down that this gearbox can reach, and limits of the couplings
  // across the axles that the wheels of these runs reach.
  assert.deepEqual(deadNumbers(RALLY_CAR, base, { redline: 0.8, shiftDownTo: 0.6, diffFMax: 0.1, diffRMax: 0.1 }), heatNumbers(RALLY_CAR), 'numbers of the vehicle that changed nothing, but those of heat: no part is hot enough in these runs to do less (test/heat.test.ts holds what they do)');
  assert.ok(differs(RALLY_CAR, { ...EARTH, gravity: 9.8 }, base), 'gravity');
  assert.ok(differs(RALLY_CAR, { ...EARTH, airDensity: 1.19 }, base), 'air density');
  assert.ok(differs(RALLY_CAR, { ...EARTH, oxygen: EARTH.oxygen * 0.9 }, base), 'the oxygen in the air');
  assert.ok(!differs(RALLY_CAR, { ...EARTH, temperature: 330, land: EARTH.land }, base), 'the temperature of the world, as long as no part is hot enough to do less');
});

test('every number of the electric car changes how it drives, and the oxygen of the air does not', () => {
  const base = RUNS.map(run => run(ELECTRIC, EARTH));
  // the motors' top speed is above what these runs reach, and so are the limits of the couplings
  assert.deepEqual(deadNumbers(ELECTRIC, base, { 'front.maxRpm': 0.3, 'rear.maxRpm': 0.3, diffFMax: 0.1, diffRMax: 0.1 }), heatNumbers(ELECTRIC), 'numbers of the vehicle that changed nothing, but those of heat: no part is hot enough in these runs to do less (test/heat.test.ts holds what they do)');
  assert.ok(!differs(ELECTRIC, { ...EARTH, oxygen: 0 }, base), 'it needs no oxygen');
  assert.ok(differs(ELECTRIC, { ...EARTH, airDensity: 1.19 }, base), 'air density');
});
