// The controller's rumble (src/input/rumble.ts): what a gamepad's motors are asked for, from the car and what happened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { makeCar, type Car } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { RUMBLE, createRumbler, tyreBuzz } from '../src/input/rumble.ts';
import { createHaptics } from '../src/input/haptics.ts';

const stage = generateStage(STAGES[0]!);
/** A car on its wheels at `speed` m/s, each wheel on the zone `zone` with the slip `slip`. */
const car = (speed: number, zone = 0, slip = 0): Car => {
  const c = makeCar(stage, RALLY_CAR, EARTH);
  c.speed = speed; c.onGround = 4;
  for (const w of c.wheel) { w.contact = true; w.zone = zone; w.slip = slip; }
  return c;
};

test('the tyres buzz by the roughness of the ground off the road and the speed, and by the slip past the peak; not on the road, in the air or standing', () => {
  const road = car(40), verge = car(40, 1), off = car(40, 2), rough = (z: number): number => road.ground[z]!.rough;
  // the road, whatever its surface, gives no texture: not this course's gravel, nor a road past a change of surface
  assert.ok(rough(0) > 0);
  assert.equal(tyreBuzz(road), 0); assert.equal(tyreBuzz(car(40, 3)), 0);
  // off it, written out again: the roughness over the verge's, at full speed, times its most
  assert.ok(Math.abs(tyreBuzz(verge) - RUMBLE.texture * Math.min(1.5, rough(1) / RUMBLE.rough)) < 1e-12);
  assert.ok(Math.abs(tyreBuzz(off) - RUMBLE.texture * Math.min(1.5, rough(2) / RUMBLE.rough)) < 1e-12);
  assert.ok(Math.abs(tyreBuzz(car(RUMBLE.speed / 2, 1)) - tyreBuzz(verge) / 2) < 1e-12, 'half the speed, half the texture');
  // one wheel on the verge: a quarter of four
  const one = car(40); one.wheel[0].zone = 1;
  assert.ok(Math.abs(tyreBuzz(one) - tyreBuzz(verge) / 4) < 1e-12);
  assert.equal(tyreBuzz(car(0, 1, 3)), 0, 'standing');
  // a slide: nothing more at the peak\'s slip or under it, all of it from slipFull on, and more in between
  assert.equal(tyreBuzz(car(40, 0, RUMBLE.slipFrom)), tyreBuzz(road));
  assert.ok(Math.abs(tyreBuzz(car(40, 0, RUMBLE.slipFull)) - tyreBuzz(road) - RUMBLE.slide) < 1e-12);
  const mid = tyreBuzz(car(40, 0, (RUMBLE.slipFrom + RUMBLE.slipFull) / 2));
  assert.ok(mid > tyreBuzz(road) + 0.2 * RUMBLE.slide && mid < tyreBuzz(road) + 0.8 * RUMBLE.slide);
  // two wheels sliding, half of four; a wheel off the ground says nothing
  const two = car(40, 0, 0); two.wheel[2].slip = two.wheel[3].slip = 5;
  assert.ok(Math.abs(tyreBuzz(two) - tyreBuzz(road) - RUMBLE.slide / 2) < 1e-12);
  const up = car(40, 0, 5); for (const w of up.wheel) w.contact = false;
  assert.equal(tyreBuzz(up), 0);
  // the texture goes by the speed itself on any world (with the Moon's scale, 0.4, the same at the same speed: it was full
  // at 0.4 of it until 2026-12-20); a slide is felt from 3 m/s times the scale
  assert.ok(Math.abs(tyreBuzz(car(RUMBLE.speed * 0.4, 1), 0.4) - 0.4 * tyreBuzz(verge)) < 1e-12);
  assert.ok(Math.abs(tyreBuzz(car(RUMBLE.speed / 2, 1), 0.4) - tyreBuzz(car(RUMBLE.speed / 2, 1))) < 1e-12);
  assert.ok(Math.abs(tyreBuzz(car(0.6, 0, RUMBLE.slipFull), 0.4) - RUMBLE.slide / 2) < 1e-12, 'a slide at 0.6 m/s on the Moon: 0.6 / (3 × 0.4)');
  assert.ok(Math.abs(tyreBuzz(car(0.6, 0, RUMBLE.slipFull)) - RUMBLE.slide / 5) < 1e-12, 'and on Earth: 0.6 / 3');
});

test('a hit kicks the strong motor by its speed and dies down at its rate; a landing by its fall; a shift ticks the weak one', () => {
  const r = createRumbler(), still = car(0), dt = 1 / 60;
  assert.deepEqual(r.step(still, [], dt), { strong: 0, weak: 0 });
  const hit = r.step(still, [{ type: 'hit', v: RUMBLE.hit / 2 }], dt);
  assert.equal(hit.strong, 0.5); assert.equal(hit.weak, 0.25);
  for (let k = 1; k <= 10; k++) assert.ok(Math.abs(r.step(still, [], dt).strong - Math.max(0, 0.5 - RUMBLE.decay * k * dt)) < 1e-12);
  assert.equal(r.step(still, [{ type: 'hit', v: 100 }], dt).strong, 1, 'no more than all of it');
  assert.equal(r.step(still, [{ type: 'hit', v: 100 }], dt, 0.25).strong, 0.25, 'the driver\'s setting');
  assert.deepEqual(r.step(still, [{ type: 'hit', v: 100 }], dt, 0), { strong: 0, weak: 0 });
  assert.deepEqual(r.step(still, [{ type: 'reset', why: 'key' as never }], dt), { strong: 0, weak: 0 }, 'put back on the road, nothing rings');
  assert.ok(Math.abs(r.step(still, [{ type: 'shift' }], dt).weak - RUMBLE.shift) < 1e-12);
  // a landing: half a second in the air, falling at 3 m/s
  r.reset();
  const c = car(0);
  c.onGround = 0; c.vel[1] = -3;
  for (let k = 1; k <= 30; k++) { c.air = k * dt; assert.equal(r.step(c, [], dt).strong, 0); }
  c.onGround = 4; c.vel[1] = 0;
  assert.ok(Math.abs(r.step(c, [], dt).strong - 3 / RUMBLE.fall) < 1e-12);
  // a hop shorter than `air` is not a landing
  r.reset(); c.onGround = 0; c.vel[1] = -3; c.air = RUMBLE.air / 2; r.step(c, [], dt); c.onGround = 4;
  assert.equal(r.step(c, [], dt).strong, 0);
});

test('the browser\'s part asks a gamepad that can, no more often than it need, and stops it once', () => {
  const asked: { strong: number; weak: number; ms: number }[] = [];
  let resets = 0;
  const pad = { vibrationActuator: { playEffect: (type: string, p: { duration: number; strongMagnitude: number; weakMagnitude: number }) => { assert.equal(type, 'dual-rumble'); asked.push({ strong: p.strongMagnitude, weak: p.weakMagnitude, ms: p.duration }); return Promise.resolve('complete'); }, reset: () => { resets++; return Promise.resolve('complete'); } } };
  const h = createHaptics();
  h.play(pad, { strong: 0, weak: 0 }, 0);
  assert.equal(asked.length + resets, 0, 'nothing to stop');
  for (let t = 0; t < 1000; t += 10) h.play(pad, { strong: 2, weak: 0.3 }, 1000 + t);
  assert.equal(asked.length, 20, 'every 50 ms');
  assert.deepEqual(asked[0], { strong: 1, weak: 0.3, ms: 120 });
  h.play(pad, { strong: 0, weak: 0 }, 2001); h.play(pad, { strong: 0, weak: 0 }, 2011);
  assert.equal(resets, 1);
  // the older kind has one motor, which gets the stronger; a gamepad with neither, or none, is left alone
  const pulses: number[][] = [], old = { hapticActuators: [{ pulse: (v: number, ms: number) => { pulses.push([v, ms]); return Promise.resolve(true); } }] };
  const g = createHaptics();
  g.play(old, { strong: 0.2, weak: 0.6 }, 0);
  assert.deepEqual(pulses, [[0.6, 120]]);
  assert.doesNotThrow(() => { createHaptics().play({}, { strong: 1, weak: 1 }, 0); createHaptics().play(null, { strong: 1, weak: 1 }, 0); });
  // one that refuses (a hidden page) is let be
  assert.doesNotThrow(() => createHaptics().play({ vibrationActuator: { playEffect: () => Promise.reject(new Error('hidden')) } }, { strong: 1, weak: 1 }, 0));
});
