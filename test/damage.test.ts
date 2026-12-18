// Damage by part: what a hit breaks, and what each broken part does, in closed forms on the flat pad (test/pad.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, type Environment } from '../src/sim/environment.ts';
import { carStep, coolantShare, faceLoss, hitFaces, nextGear, wholeParts, type Car } from '../src/sim/physics.ts';
import type { Stage } from '../src/sim/stage.ts';
import { ELECTRIC, FAN_CAR, KIT_BUILT, RALLY_CAR, withKit, type Vehicle } from '../src/sim/vehicle.ts';
import { damageText } from '../src/ui/damage.ts';
import { makePad, padCar, padVehicle, step } from './pad.ts';

/** Earth's gravity with no air: nothing cools by the air or drags. */
const AIRLESS = (gravity: number): Environment => ({ name: 'a test', id: 'no air, ' + gravity, gravity, airDensity: 0, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land });
const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
// the chosen numbers of physics.ts, written out again: a change there must change the test on purpose
const FLAT_RR = 0.1, COOLANT_TIME = 40;
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} (${((actual / expected - 1) * 100).toFixed(3)}% off)`);

function settled(vehicle: Vehicle, env: Environment, pad: Stage = makePad('tarmac')): Car {
  const c = padCar(pad, vehicle, env);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, NOTHING, RAW, H);
  c.hold = false;
  return c;
}
const moving = (c: Car, v: number): void => {
  c.vel = [c.fwd[0] * v, c.fwd[1] * v, c.fwd[2] * v]; c.speed = Math.abs(v); c.speedF = v;
  for (const w of c.wheel) w.omega = v / c.spec.R;
};
/** A copy of a car, to step from the same state with one thing changed. */
const twin = (c: Car): Car => ({ ...structuredClone({ ...c, st: null, env: null, spec: null, su: null, tyre: null, ground: null }), st: c.st, env: c.env, spec: c.spec, su: c.su, tyre: c.tyre, ground: c.ground } as unknown as Car);

test('a car that hits nothing has nothing broken', () => {
  const c = settled(RALLY_CAR, EARTH);
  moving(c, 20);
  for (let i = 0; i < 480; i++) step(c, { steer: 0.3, throttle: 1, brake: 0, analog: true }, { aids: true, auto: true }, H);
  assert.deepEqual(c.parts, wholeParts());
  assert.equal(c.damage, 0); assert.equal(c.pull, 0);
});

test('a flat tyre drags with a tenth of its load', () => {
  // Coasting in neutral with no air and tyres with no rolling resistance of their own: only the flat one slows the car.
  const car = padVehicle(RALLY_CAR, 'tarmac', { road: { rr: 0 } }), c = settled(car, AIRLESS(9.81));
  c.parts.flat[0] = 1; c.gear = 0;
  for (let i = 0; i < 240; i++) step(c, NOTHING, RAW, H);      // it settles onto its rim
  moving(c, 10);
  let load = 0, n = 0; const v0 = c.speedF;
  for (let i = 0; i < 240; i++) { step(c, NOTHING, RAW, H); load += c.wheel[0].load; n++; }
  // the wheels' inertia slows with the car: the effective mass is the car's and the wheels' over the radius squared
  const m = car.mass + 4 * car.wheelI / (car.R * car.R);
  within((v0 - c.speedF) / (n * H), FLAT_RR * (load / n) / m, 0.01, 'the deceleration');
});

test('a blown damper pushes back with what it has left of its damping', () => {
  // Two cars, the same in every way, the body moving down at 0.5 m/s: the one whose front-left damper has lost 60%
  // gets less push up, by 60% of that damper's push in bump.
  const c = settled(RALLY_CAR, EARTH), d = twin(c);
  d.parts.damper[0] = 0.6;
  for (const x of [c, d]) x.vel = [0, -0.5, 0];
  step(c, NOTHING, RAW, H); step(d, NOTHING, RAW, H);
  const cb = RALLY_CAR.setups.tarmac.cb, ny = 1;
  within((c.vel[1] - d.vel[1]) / H, 0.6 * cb * 0.5 * ny / RALLY_CAR.mass, 0.01, 'the difference in the push');
});

test('a bent rear arm turns its wheel, and a bent steering arm the front ones', () => {
  // The body held to a straight path at 20 m/s: the rear-left wheel, toed 2° to the right, slips at the angle of its
  // toe, tan(toe) over the slip at which the tyre grips best.
  const c = settled(RALLY_CAR, EARTH), pos = [...c.pos] as Car['pos'], q = [...c.q] as Car['q'], toe = 2 * Math.PI / 180;
  c.parts.rearToe[0] = toe; c.gear = 0;
  moving(c, 20);
  const vel = [...c.vel] as Car['vel'];
  for (let i = 0; i < 240; i++) { c.vel = [...vel]; c.w = [0, 0, 0]; c.pos = [...pos]; c.q = [...q]; step(c, NOTHING, RAW, H); }
  const tanAp = c.tyre.grip[c.wheel[2].zone]!.tanAp;      // the pad is off the road: its ground is the zone off it
  within(-c.wheel[2].slipY, Math.tan(toe) / tanAp, 0.002, 'the rear-left wheel');
  assert.ok(Math.abs(c.wheel[3].slipY) < 1e-9 && Math.abs(c.wheel[0].slipY) < 1e-9, 'the others run straight');
  // the steering: at speed the front wheels turn by the pull with the wheel held straight
  const s = settled(RALLY_CAR, EARTH); s.pull = 1.5 * Math.PI / 180; moving(s, 20);
  step(s, NOTHING, RAW, H);
  assert.equal(s.steerAngle, s.pull);
});

test('a holed radiator lets the engine\'s coolant out, and an engine short of coolant gives less power', () => {
  const c = settled(RALLY_CAR, EARTH);
  c.parts.radiator = 0.5;
  for (let i = 0; i < 10 / H; i++) step(c, NOTHING, RAW, H);
  within(c.parts.coolant, 1 - 0.5 * 10 / COOLANT_TIME, 1e-9, 'the coolant after 10 s');
  assert.equal(coolantShare(1), 1); assert.equal(coolantShare(0.5), 1); assert.equal(coolantShare(0.2), 0.7); assert.equal(coolantShare(0), 0.5);
  // In third gear at 20 m/s, full throttle: of the push that the engine gives in a step, an engine with a quarter of
  // its coolant gives three quarters. The push is what the car gains over the same step with no oxygen to burn.
  const r = settled(padVehicle(RALLY_CAR, 'tarmac', { road: { rr: 0 } }), EARTH);
  moving(r, 20); r.gear = 3; r.throttle = 1; r.boost = 1; r.rpm = 20 / RALLY_CAR.R * RALLY_CAR.gears[2]! * RALLY_CAR.final * 60 / (2 * Math.PI);
  const low = twin(r), none = twin(r);
  low.parts.coolant = 0.25; none.breath = 0;
  const full = { steer: 0, throttle: 1, brake: 0, analog: true };
  for (const x of [r, low, none]) step(x, full, RAW, H);
  within((low.speedF - none.speedF) / (r.speedF - none.speedF), coolantShare(0.25), 0.005, 'the push');
});

test('a holed radiator makes the electric motors hot sooner, in air; in no air it changes nothing', () => {
  const hot = (env: Environment, radiator: number): number => {
    const c = settled(ELECTRIC, env);
    c.parts.radiator = radiator;
    for (let i = 0; i < 60 / H; i++) step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, { aids: true, auto: true }, H);
    return c.motorTemp[1];
  };
  const holed = hot(EARTH, 1), whole = hot(EARTH, 0);
  assert.ok(holed > whole + 1, `in air: ${holed.toFixed(2)} K against ${whole.toFixed(2)} K`);
  assert.equal(hot(AIRLESS(9.81), 1), hot(AIRLESS(9.81), 0), 'in no air the motors only radiate');
});

test('a gear that is lost is passed over, and the gearbox keeps one', () => {
  const c = settled(RALLY_CAR, EARTH);
  c.parts.lost = 1 << 2;      // third
  assert.equal(nextGear(c, 2, 1), 4); assert.equal(nextGear(c, 4, -1), 2); assert.equal(nextGear(c, 1, -1), 0);
  // hard landings: the gear in use goes as the wear passes a third, and the car is put in the next gear down
  const drop = (car: Car): void => {
    moving(car, 0); car.pos[1] += 0.3; car.vel[1] = -16;
    for (let i = 0; i < 240; i++) step(car, NOTHING, RAW, H);
  };
  const d = settled(RALLY_CAR, EARTH);
  d.gear = 4; d.parts.gearbox = 0.32;
  drop(d);
  assert.ok(d.damage > 0 && d.parts.gearbox > 1 / 3, 'it bottomed out hard: ' + d.parts.gearbox);
  // each third that the wear passed took the gear then in use, from fourth down
  const k = Math.floor(d.parts.gearbox * 3);
  assert.ok(k >= 1);
  assert.equal(d.parts.lost, [0, 0b1000, 0b1100, 0b1110][k], `${k} gears gone`); assert.equal(d.gear, 4 - k);
  assert.ok(d.parts.damper[0] > 0 || d.parts.damper[2] > 0, 'and the dampers took it');
  // with one gear left, that one stays
  const e = settled(RALLY_CAR, EARTH);
  e.gear = 2; e.parts.lost = 0b11101; e.parts.gearbox = 0.65;
  drop(e);
  assert.equal(e.parts.lost, 0b11101); assert.equal(e.gear, 2);
});

/** The pad with one post on it, `ahead` m in front of the car and `aside` m to its right, of radius 0.15 m. */
function withPost(ahead: number, aside: number): { pad: Stage; c: Car } {
  const pad = makePad('tarmac'), c = settled(RALLY_CAR, EARTH, pad), ob = pad.obst;
  const x = c.pos[0] + c.fwd[0] * ahead + c.right[0] * aside, z = c.pos[2] + c.fwd[2] * ahead + c.right[2] * aside;
  ob.list.push(x, z, 0.15); ob.w = 1 << 20;
  ob.map.set(Math.floor(x / ob.cell) + Math.floor(z / ob.cell) * ob.w, [0]);
  return { pad, c };
}
const drive = (c: Car, v: number): void => { moving(c, v); for (let i = 0; i < 2 / H; i++) step(c, NOTHING, RAW, H); };

test('a hit breaks what is near where it lands, by how fast it lands', () => {
  // softly on the nose: nothing
  let { c } = withPost(4, 0); drive(c, 2);
  assert.equal(c.damage, 0); assert.deepEqual(c.parts, wholeParts());
  // hard on the nose: the radiator, and no wheel
  ({ c } = withPost(4, 0)); drive(c, 9);
  assert.ok(c.damage > 0 && c.parts.radiator > 0, 'the radiator: ' + c.parts.radiator);
  assert.equal(c.pull, 0); assert.deepEqual([c.parts.flat, c.parts.damper, c.parts.rearToe], [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0]]);
  // hard on the front-right wheel, at 60° to the car: its steering arm, its damper and its tyre
  ({ c } = withPost(4, 0.82)); drive(c, 16);
  assert.ok(c.pull !== 0 && c.parts.flat[1] === 1 && c.parts.damper[1] > 0, JSON.stringify(c.parts) + ' pull ' + c.pull);
  assert.equal(c.parts.flat[0] + c.parts.flat[2] + c.parts.flat[3], 0, 'and no other tyre');
  // backing into a post with the rear-left wheel: its arm bends
  ({ c } = withPost(-4, -0.82)); drive(c, -16);
  assert.ok(c.parts.rearToe[0] !== 0 && c.parts.flat[2] === 1 && c.parts.rearToe[1] === 0, JSON.stringify(c.parts));
});

test('the bodywork is hurt by face: a blow split between the faces it pushed in by the squares of its way, which add up to the damage', () => {
  const near = (a: number[], b: number[], what: string): void => assert.ok(a.every((x, i) => Math.abs(x - b[i]!) < 1e-12), `${what}: ${a} against ${b}`);
  // the law, written out again: (nose, tail, left, right, under); x to the right, y up, z behind; the rear axle 1.3 m behind
  const f = [0, 0, 0, 0, 0];
  hitFaces(f, 0.6, 0, 0.8, -2, 1.3, 0.1); near(f, [0.064, 0, 0.036, 0, 0], 'pushed back and to the right: the nose and the left side');
  hitFaces(f, -0.8, 0, -0.6, 2, 1.3, 0.1); near(f, [0.064, 0.036, 0.036, 0.064, 0], 'forward and to the left: the tail and the right side');
  hitFaces(f, 0, 1, 0, 0, 1.3, 0.02); near(f, [0.064, 0.036, 0.036, 0.064, 0.02], 'up: the underside');
  hitFaces(f, 0, -1, 0, 1.2, 1.3, 0.3); near(f, [0.064, 0.036, 0.036, 0.064, 0.02], 'from above ahead of the rear axle: no face');
  hitFaces(f, 0, -1, 0, 1.4, 1.3, 0.05); near(f, [0.064, 0.086, 0.036, 0.064, 0.02], 'from above behind it: the tail, where the wing is');
  hitFaces(f, 1, 0, 0, 0, 1.3, 0.5); hitFaces(f, 1, 0, 0, 0, 1.3, 0.5); assert.equal(f[2], 1, 'a face is held to 1');
  // into a post on the nose, backing into one, and sliding sideways into one on the right: the faces as they met it, and
  // all of the damage on them but for the little that pushed down as the car pitched or rolled (a post pushes level)
  const sum = (c: Car): number => c.parts.faces.reduce((a, b) => a + b, 0);
  let { c } = withPost(4, 0); drive(c, 9);
  within(c.parts.faces[0], c.damage, 1e-3, 'on the nose'); within(sum(c), c.damage, 1e-3, 'all of it on the faces');
  ({ c } = withPost(-4, 0)); drive(c, -9);
  within(c.parts.faces[1], c.damage, 1e-3, 'on the tail'); within(sum(c), c.damage, 1e-3, 'all of it on the faces');
  ({ c } = withPost(0, 3));
  c.vel = [c.right[0] * 12, c.right[1] * 12, c.right[2] * 12]; c.speed = 12;
  for (let i = 0; i < 2 / H; i++) step(c, NOTHING, RAW, H);
  assert.ok(c.damage > 0, 'the side took it');
  within(c.parts.faces[3], c.damage, 0.02, 'on the right side'); within(sum(c), c.damage, 1e-3, 'all of it on the faces');
});

test('a face loses what is on it by its crush (Campbell\'s b1 of 21.6 s⁻¹): nothing under 5 cm, all of it at 40 cm', () => {
  const law = (share: number): number => Math.min(1, Math.max(0, (share / (0.035 * 21.6) - 0.05) / 0.35));
  for (const s of [0, 0.02, 0.0378, 0.05, 0.1, 0.2, 0.3, 0.5, 1]) assert.ok(Math.abs(faceLoss(s) - law(s)) < 1e-12, `${s}: ${faceLoss(s)}`);
  assert.equal(faceLoss((3 - 2.5) * 0.035), 0, 'a knock at 3 m/s breaks nothing');
  assert.equal(faceLoss((11.4 - 2.5) * 0.035), 1, 'a hit at 41 km/h on one face breaks all of it');
});

test('the readout names what is broken', () => {
  const c = settled(RALLY_CAR, EARTH);
  assert.equal(damageText(c), '');
  c.damage = 0.234; c.pull = 0.01; c.parts.flat[1] = 1; c.parts.lost = 0b11000; c.parts.radiator = 0.5; c.parts.coolant = 0.3; c.parts.damper[2] = 0.5; c.parts.rearToe[1] = 0.02;
  assert.equal(damageText(c), 'body 23% · flat FR · 4th, 5th gone · steering · arm RR · radiator · hot · damper RL');
  // a service that mends the bodywork and the steering and leaves the rest: the rest is still named
  c.damage = 0; c.pull = 0;
  assert.equal(damageText(c), 'flat FR · 4th, 5th gone · arm RR · radiator · hot · damper RL');
  // the aero kit's parts and a fan car's skirts that a face has lost a third of or more: only on a car that has them
  const at = (loss: number): number => (loss * 0.35 + 0.05) * 0.035 * 21.6, kit = settled(withKit(RALLY_CAR, KIT_BUILT), EARTH), fan = settled(FAN_CAR, EARTH);
  for (const k of [c, kit, fan]) { k.damage = 0.5; k.parts = { ...wholeParts(), faces: [at(0.31), at(0.29), at(0.5), 0, at(0.2)] }; }
  assert.equal(damageText(c), 'body 50%');
  assert.equal(damageText(kit), 'body 50% · splitter');
  kit.parts.faces = [0, at(0.4), 0, 0, at(0.31)]; assert.equal(damageText(kit), 'body 50% · wing · floor');
  kit.spec = withKit(RALLY_CAR, -1); assert.equal(damageText(kit), 'body 50%', 'no kit');
  // the fan car as built, with no kit: the left skirt torn by 1 - 0.5 x 0.8 = 0.6, the right by the underside's 0.2;
  // a skirt is named from a tenth torn
  assert.equal(damageText(fan), 'body 50% · skirt L · skirt R');
  fan.parts.faces = [0, 0, 0, at(0.11), 0]; assert.equal(damageText(fan), 'body 50% · skirt R');
  fan.parts.faces = [0, 0, 0, at(0.09), 0]; assert.equal(damageText(fan), 'body 50%');
});

test('damage at Gentle (AY of docs/PLAN.md): a hit hurts the car as one at half its speed, by the same closed form; Realistic is all of it', () => {
  const GENTLE = 0.5, opts = (harm?: number) => ({ ...RAW, ...(harm === undefined ? {} : { harm }) });
  /** The first hit's speed and what it did to the bodywork, driving at `v` into a post `aside` m to the right. */
  const hit = (v: number, aside: number, harm?: number): { v: number; body: number; c: Car } => {
    const { c } = withPost(4, aside);
    moving(c, v);
    let first: { v: number; body: number } | null = null;
    for (let i = 0; i < 2 / H; i++) {
      // (pad.ts's step empties the events; this reads them)
      carStep(c, NOTHING, H, opts(harm));
      for (const e of c.events) if (!first && e.type === 'hit' && e.hurt) first = { v: e.v, body: e.hurt.body };
      c.events.length = 0;
    }
    return { ...first!, c };
  };
  // on the nose at 9 m/s: the same hit, and the body takes (v − 2.5) × 3.5% of it, or (v / 2 − 2.5) × 3.5% at Gentle
  const real = hit(9, 0), gentle = hit(9, 0, GENTLE), one = hit(9, 0, 1);
  assert.equal(gentle.v, real.v, 'the push is the same');
  within(real.body, (real.v - 2.5) * 0.035, 1e-9, 'Realistic');
  within(gentle.body, (gentle.v * GENTLE - 2.5) * 0.035, 1e-9, 'Gentle');
  // a share of 1 is the same to the last bit as none
  assert.equal(one.c.damage, real.c.damage); assert.deepEqual(one.c.parts, real.c.parts); assert.deepEqual(one.c.pos, real.c.pos);
  // on the front-right wheel: its tyre goes flat where the hit is over 6 m/s, and at Gentle only over 12
  for (const v of [12, 16, 24]) {
    const r = hit(v, 0.82), g = hit(v, 0.82, GENTLE);
    assert.equal(r.c.parts.flat[1], r.v > 6 ? 1 : 0, `${v} m/s, a hit at ${r.v}`); assert.equal(g.c.parts.flat[1], g.v * GENTLE > 6 ? 1 : 0, `${v} m/s at Gentle, a hit at ${g.v}`);
  }
  assert.ok([12, 16, 24].some(v => hit(v, 0.82).c.parts.flat[1] === 1 && hit(v, 0.82, GENTLE).c.parts.flat[1] === 0), 'a hit that flattens a tyre and does not at Gentle');
});
