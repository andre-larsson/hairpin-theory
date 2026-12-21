// What a step of the driving school shows of the physics (src/ui/look.ts), held to laws written out here: a fall's
// speed and time from its height, a throw's length from its speed, a point's speed on a spinning body, and the signs
// of a spin and a lock as a car that spins its wheels or locks them makes them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MOON, type Environment } from '../src/sim/environment.ts';
import { CLASSIC, ELECTRIC, FAN_CAR, FRONT_DRIVE, RALLY_CAR, limitSpeed, withWing } from '../src/sim/vehicle.ts';
import type { Car } from '../src/sim/physics.ts';
import { createLook, dotOf, drivenWheels, gearTop, gripText, pushOf, type LookView } from '../src/ui/look.ts';
import { LESSONS, LOOKS, lookOf } from '../src/game/school.ts';
import { STEP } from '../src/game/stepper.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, TARMAC = makePad('tarmac'), RAW = { aids: false, auto: true };
const IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
const still = (env: Environment): Environment => ({ ...env, id: env.id + ' with no air', airDensity: 0 });

/** Throws a car from `up` m above where it stands at `v` m/s ahead and spinning at `w`, and steps it until it lands
 *  with the landing look following; the look's view, the centre's fall, the time up and the state where it touched. */
function landed(env: Environment, up: number, v: number, w: [number, number, number] = [0, 0, 0], h = H) {
  const c = padCar(TARMAC, RALLY_CAR, env), look = createLook('landing');
  c.pos[1] += up; launch(c, v); c.w = [...w];
  const y0 = c.pos[1], x0 = [c.pos[0], c.pos[2]];
  look.step(c, 0);      // where it starts, as a game's look sees the car on the ground before it leaves
  let t = 0, upFor = 0;
  for (; t < 5; t += h) {
    step(c, IDLE, RAW, h); look.step(c, h);
    if (c.onGround === 0) upFor += h;
    else break;
  }
  const view = look.view() as Extract<LookView, { kind: 'landing' }>;
  return { c, view, fall: y0 - c.pos[1], upFor, run: Math.hypot(c.pos[0] - x0[0]!, c.pos[2] - x0[1]!) };
}
const number = (line: string, re: RegExp): number => { const m = re.exec(line); assert.ok(m, `${re} in "${line}"`); return Number(m[1]); };

test('every step shows a look that fits its chapter, named on its screen', () => {
  for (const l of LESSONS) {
    const k = lookOf(l);
    assert.equal(k, l.stops ? 'guide' : k);
    if (l.stops) continue;
    assert.ok(LOOKS[k].name && LOOKS[k].note.endsWith('.'), l.id);
  }
  assert.equal(lookOf(LESSONS.find(l => l.id === 'wing')!), 'push');
  assert.equal(lookOf(LESSONS.find(l => l.id === 'gearing')!), 'gear');
  assert.equal(lookOf(LESSONS.find(l => l.id === 'launch')!), 'spin');
  assert.equal(lookOf(LESSONS.find(l => l.id === 'jumps')!), 'landing');
  for (const id of ['corners', 'hairpins', 'snow', 'snow-fan']) assert.equal(lookOf(LESSONS.find(l => l.id === id)!), 'grip', id);
});

test('a fall: down at √(2gh), after √(2h/g) in the air, and said as the fall on Earth of the same speed', () => {
  // at the test's step of one substep, and at the game's of four (stepper.ts: STEP): the hardest over its substeps
  for (const [env, h] of [[still(EARTH), H], [still(MOON), H], [still(EARTH), STEP], [still(MOON), STEP]] as const) {
    // dropped, its wheels still: a throw's wheels, slowed in the air by the engine, would pitch it (reaction torque)
    const { view, fall, upFor: falling } = landed(env, 2, 0, [0, 0, 0], h);
    assert.equal(view.title, 'Last jump');
    const into = number(view.lines[1]!, /Down at ([\d.]+) m\/s/), earth = number(view.lines[1]!, /fall of ([\d.]+) m on Earth/);
    // the touching point comes in as the centre falls, the car not spinning: at g t, t between the last step in the
    // air and the next
    assert.ok(into >= env.gravity * falling - 0.05 && into <= env.gravity * (falling + h) + 0.05, `${env.id}: ${into} against g t, t ${falling} s and a step`);
    assert.ok(Math.abs(earth - into * into / (2 * 9.81)) < 0.05 + 0.02 * earth, `${env.id}: ${earth} m on Earth for ${into} m/s`);
    // and at one substep, from the fall of the centre: √(2 g h), said as the fall of h g / 9.81 on Earth
    if (h === H) {
      assert.ok(Math.abs(into - Math.sqrt(2 * env.gravity * fall)) < 0.05 + 0.01 * into, `${env.id}: ${into} against ${Math.sqrt(2 * env.gravity * fall)}`);
      assert.ok(Math.abs(earth - fall * env.gravity / 9.81) < 0.05 + 0.02 * earth, `${env.id}: ${earth} m on Earth against ${fall * env.gravity / 9.81}`);
    }
    // thrown at 8 m/s: in the air for the time of its fall, and as far as it went at 8 m/s in it
    const { view: thrown, fall: down, upFor, run } = landed(env, 2, 8, [0, 0, 0], h);
    const air = number(thrown.lines[0]!, /in ([\d.]+) s in the air/), length = number(thrown.lines[0]!, /^([\d.]+) m/);
    assert.ok(Math.abs(air - Math.sqrt(2 * down / env.gravity)) <= 0.06 + h, `${env.id}: ${air} s against ${Math.sqrt(2 * down / env.gravity)}`);
    assert.ok(Math.abs(air - upFor) <= 0.06 + h);
    // (the time said to a tenth of a second)
    assert.ok(Math.abs(length - 8 * air) <= 8 * 0.05 + 0.1 && Math.abs(length - run) < 0.15, `${env.id}: ${length} m, ${8 * air} at 8 m/s, ${run} run`);
  }
});

test('a landing nose first: the speed into the ground is the touching point\'s, the car\'s spin with it', () => {
  // the nose coming down at 0.5 rad/s (the car's nose to −Z, its right +X: a spin about −X)
  const { c, view } = landed(still(EARTH), 1, 8, [-0.5, 0, 0]), into = number(view.lines[1]!, /Down at ([\d.]+) m\/s/);
  // of the wheels that touch, the fastest point into the level ground: −(V + W × r)·up, r from the centre to it
  const points = c.wheel.filter(w => w.contact).map(w => {
    const r = [w.cpx - c.pos[0], w.cpy - c.pos[1], w.cpz - c.pos[2]] as const;
    return -(c.vel[1] + c.w[2] * r[0] - c.w[0] * r[2]);
  });
  assert.ok(c.wheel.filter(w => w.contact).every(w => w.front), 'the front wheels touch first');
  const expected = Math.max(...points);
  assert.ok(Math.abs(into - expected) < 0.05 * expected, `${into} against ${expected}`);
  assert.ok(into > -c.vel[1] + 0.5 * 0.5 * RALLY_CAR.a, `${into}: more than the centre's ${-c.vel[1]} by the nose's spin`);
});

test('a landing tail first: the speed said is the hardest touch in the half second after, the nose\'s as it comes down', () => {
  // the nose up at 0.8 rad/s: the rear wheels touch first, softly, and the front ones come down after them
  const c = padCar(TARMAC, RALLY_CAR, still(EARTH)), look = createLook('landing');
  c.pos[1] += 1; launch(c, 8); c.w = [0.8, 0, 0];
  let first = -1, hardest = 0, t = 0, down = -1;
  for (; t < 3; t += STEP) {
    step(c, IDLE, RAW, STEP); look.step(c, STEP);
    if (c.onGround > 0 && down < 0) { down = t; first = Math.max(...c.wheel.map(w => w.into)); assert.ok(c.wheel.filter(w => w.contact).every(w => !w.front), 'the rear first'); }
    if (down >= 0 && t - down <= 0.5 - 1e-9) hardest = Math.max(hardest, ...c.wheel.map(w => w.into));
    if (down >= 0 && t - down > 1) break;
  }
  const said = number((look.view() as Extract<LookView, { kind: 'landing' }>).lines[1]!, /Down at ([\d.]+) m\/s/);
  assert.ok(hardest > first + 0.3, `the front came down harder: ${hardest} against the rear's ${first}`);
  assert.ok(Math.abs(said - hardest) <= 0.05, `${said} against ${hardest}`);
});

test('the grip circle says what an end does now, its dot smoothed: a lock just after a spin is a lock', () => {
  const c = padCar(TARMAC, CLASSIC, EARTH), look = createLook('grip');
  const set = (fLong: number, slipX: number): void => { for (const i of [2, 3]) Object.assign(c.wheel[i]!, { fLong, fSide: 0, fMax: 4000, slip: Math.abs(slipX), slipX, slipY: 0, contact: true, load: 4000 }); };
  set(3500, 1.5); for (let i = 0; i < 30; i++) look.step(c, STEP);
  assert.match((look.view() as Extract<LookView, { kind: 'grip' }>).text, /Rear wheels spinning/);
  set(-3500, -1.5); look.step(c, STEP);
  const v = look.view() as Extract<LookView, { kind: 'grip' }>;
  assert.ok(v.rear!.y > 0, 'the dot, smoothed, is still on the side of the pull');
  assert.match(v.text, /Rear wheels locking/);
});

test('a landing stays until the car is put back, and a hop under a quarter of a second is none', () => {
  const look = createLook('landing'), c = padCar(TARMAC, RALLY_CAR, still(EARTH));
  // a hop: dropped from 20 cm, some 0.18 s in the air (its wheels hang lower as it leaves the ground)
  let hop = 0;
  c.pos[1] += 0.2; for (let t = 0; t < 1; t += H) { step(c, IDLE, RAW, H); look.step(c, H); if (c.onGround === 0) hop += H; }
  assert.ok(hop > 0.1 && hop < 0.25, `${hop} s in the air`);
  assert.deepEqual((look.view() as Extract<LookView, { kind: 'landing' }>).lines, []);
  const { view } = landed(still(EARTH), 1, 5);
  assert.equal(view.lines.length, 3);
  const l2 = createLook('landing'), c2 = padCar(TARMAC, RALLY_CAR, still(EARTH));
  c2.pos[1] += 1; for (let t = 0; t < 1.5; t += H) { step(c2, IDLE, RAW, H); l2.step(c2, H); }
  assert.equal((l2.view() as Extract<LookView, { kind: 'landing' }>).lines.length, 3);
  l2.reset();
  assert.deepEqual((l2.view() as Extract<LookView, { kind: 'landing' }>).lines, []);
});

test('the grip circle: each end\'s forces over the most its tyres could give, its wheels off the ground left out', () => {
  const c = padCar(TARMAC, RALLY_CAR, EARTH);
  const set = (i: number, fLong: number, fSide: number, fMax: number, slip = 0.5, slipX = 0, slipY = 0.5): void => {
    Object.assign(c.wheel[i]!, { fLong, fSide, fMax, slip, slipX, slipY, contact: true, load: fMax });
  };
  set(0, 1000, 3000, 5000); set(1, 500, 2000, 4000); set(2, -800, 1000, 4000); set(3, 0, 0, 3000);
  assert.deepEqual(dotOf(c, true), { x: 5000 / 9000, y: 1500 / 9000, sliding: false, across: false, pulling: true });
  assert.deepEqual(dotOf(c, false), { x: 1000 / 7000, y: -800 / 7000, sliding: false, across: false, pulling: false });
  c.wheel[3]!.contact = false; c.wheel[2]!.load = 0;
  assert.equal(dotOf(c, false), null);
  assert.equal(gripText(dotOf(c, true), null), '');
  // past its grip, across: the nose runs wide; along, pulling or braking: the wheels spin or lock
  set(1, 500, 2000, 4000, 1.4, 0.3, 1.3);
  assert.equal(gripText(dotOf(c, true), null), 'Front past its grip: the nose runs wide');
  set(2, 0, 3000, 4000, 1.2, 0.1, 1.2); set(3, 0, 3000, 4000, 0.5, 0, 0.5);
  assert.equal(gripText(dotOf(c, true), dotOf(c, false)), 'Both ends past their grip: the car slides');
  set(1, 500, 2000, 4000, 1.4, 1.4, 0.2);
  assert.equal(gripText(dotOf(c, true), dotOf(c, false)), 'Rear past its grip: the tail slides');
  set(2, 0, 3000, 4000, 0.5, 0, 0.5);
  assert.equal(gripText(dotOf(c, true), dotOf(c, false)), 'Front wheels spinning: ease the throttle');
});

test('a car that locks its wheels braking, or spins them pulling away, is said so, and its dots go down or up', () => {
  // braking hard from 20 m/s with no anti-lock: the front wheels lock, and their dot goes to the brake's side
  const braking = padCar(TARMAC, RALLY_CAR, EARTH), grip = createLook('grip');
  launch(braking, 20);
  for (let t = 0; t < 0.4; t += H) { step(braking, { ...IDLE, brake: 1 }, RAW, H); grip.step(braking, H); }
  const g = grip.view() as Extract<LookView, { kind: 'grip' }>;
  assert.match(g.text, /wheels locking: ease the brake/);
  assert.ok(g.front!.y < -0.6 && g.front!.sliding && !g.front!.across, JSON.stringify(g.front));
  // the rear-wheel-drive car flat out from rest on gravel, its rear wheels spinning: on the grip circle and as spin
  const gravel = makePad('gravel'), classic = padVehicle(CLASSIC, 'gravel'), spinning = padCar(gravel, classic, EARTH);
  const g2 = createLook('grip'), spin = createLook('spin');
  for (let t = 0; t < 0.6; t += H) { step(spinning, { ...IDLE, throttle: 1 }, RAW, H); g2.step(spinning, H); spin.step(spinning, H); }
  const g2v = g2.view() as Extract<LookView, { kind: 'grip' }>, sv = spin.view() as Extract<LookView, { kind: 'meter' }>;
  assert.match(g2v.text, /Rear wheels spinning/);
  assert.ok(g2v.rear!.y > 0.5, JSON.stringify(g2v.rear));
  assert.ok(sv.share > 0.5 && sv.hot && sv.value === 'Spinning', JSON.stringify(sv));
  // at rest: no spin, and the line where the tyre grips most at half the bar (a slip of 1 of 2)
  const rest = createLook('spin'), parked = padCar(TARMAC, RALLY_CAR, EARTH);
  for (let t = 0; t < 0.5; t += H) { step(parked, IDLE, RAW, H); rest.step(parked, H); }
  const rv = rest.view() as Extract<LookView, { kind: 'meter' }>;
  assert.ok(rv.share < 0.05 && !rv.hot && rv.line === 0.5, JSON.stringify(rv));
});

test('the driven wheels, the gear\'s top speed and the air\'s push', () => {
  const car = (v: typeof RALLY_CAR | typeof ELECTRIC) => padCar(TARMAC, v, EARTH);
  assert.deepEqual(drivenWheels(car(RALLY_CAR)), [0, 1, 2, 3]);
  assert.deepEqual(drivenWheels(car(CLASSIC)), [2, 3]);
  assert.deepEqual(drivenWheels(car(FRONT_DRIVE)), [0, 1]);
  assert.deepEqual(drivenWheels(car(ELECTRIC)), [0, 1, 2, 3]);
  assert.deepEqual(drivenWheels(car(FAN_CAR)), [...(FAN_CAR.front ? [0, 1] : []), ...(FAN_CAR.rear ? [2, 3] : [])]);
  // the top gear runs out where the car's top speed is (vehicle.ts: limitSpeed), and each gear lower as its ratio
  for (const v of [RALLY_CAR, CLASSIC, FRONT_DRIVE]) {
    const c = car(v), top = v.gears.length;
    assert.ok(Math.abs(gearTop(c, top)! - limitSpeed(v)) < 1e-9, v.id);
    assert.ok(Math.abs(gearTop(c, 1)! / gearTop(c, top)! - v.gears[top - 1]! / v.gears[0]!) < 1e-12, v.id);
    assert.equal(gearTop(c, top + 1), null);
  }
  assert.equal(gearTop(car(ELECTRIC), 1), null);
  // the push: the body's, the wing's and the floor's force down over the weight, as the car drives
  const c = padCar(TARMAC, withWing(RALLY_CAR, 1), EARTH); launch(c, 40);
  step(c, IDLE, RAW, H);
  const down = c.airDown + c.wingDown + c.floorDown;
  assert.ok(down > 0 && Math.abs(pushOf(c) - down / (c.spec.mass * 9.81)) < 1e-12);
  const push = createLook('push');
  for (let t = 0; t < 1; t += H) { step(c, IDLE, RAW, H); push.step(c, H); }
  const pv = push.view() as Extract<LookView, { kind: 'meter' }>, said = number(pv.value, /^(\d+)% of the weight$/);
  assert.ok(Math.abs(said - 100 * pushOf(c)) <= 0.6 && Math.abs(pv.share - pushOf(c)) < 0.005, `${pv.value} against ${100 * pushOf(c)}`);
});

test('the gear\'s look: the gear in, where it runs out, and the speed against it', () => {
  const c = padCar(TARMAC, RALLY_CAR, EARTH), look = createLook('gear') as ReturnType<typeof createLook>;
  launch(c, 20); c.gear = 2;
  look.step(c as Car, H);
  const v = look.view() as Extract<LookView, { kind: 'meter' }>;
  const top = gearTop(c, 2)!;
  assert.equal(v.title, `Gear 2 runs out at ${Math.round(top * 3.6)} km/h`);
  assert.equal(v.value, '72 km/h');
  assert.ok(Math.abs(v.share - 20 / top) < 1e-12);
});
