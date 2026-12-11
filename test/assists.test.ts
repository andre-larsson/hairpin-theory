// The driver's aids at their levels (src/game/assists.ts): what the step is given for each, and what each does to a car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { AID_KEYS, AID_PAD, carStep, makeCar, placeCar, type Car, type Options } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { ABS_SLIP, ASSIST_LEVELS, STANDARD, STEER_SHARE, TC_SLIP, assistKey, assistOptions, assistText, type Assists } from '../src/game/assists.ts';

const STEP = 1 / 60, tarmac = generateStage(STAGES.find(d => d.surface === 'tarmac')!);
const at = (a: Partial<Assists>): Assists => ({ abs: STANDARD, tc: STANDARD, steer: STANDARD, ...a });
const opt = (a: Partial<Assists>): Options => ({ aids: true, auto: true, ...assistOptions(at(a)) });

test('Standard gives the step nothing, so it does what it did; each other level gives its share, and its own key and words', () => {
  assert.deepEqual(assistOptions(at({})), {});
  assert.equal(assistKey(at({})), ''); assert.equal(assistText(at({})), 'Standard');
  assert.deepEqual(ASSIST_LEVELS, ['Off', 'Low', 'Standard', 'High']);
  assert.deepEqual(assistOptions(at({ abs: 0 })), { abs: 0 });
  assert.deepEqual(assistOptions(at({ tc: 1 })), { tc: TC_SLIP[1] });
  assert.deepEqual(assistOptions(at({ steer: 3 })), { aid: STEER_SHARE[3]! * AID_PAD, aidKeys: STEER_SHARE[3]! * AID_KEYS });
  // Standard's share is 1, Off's is 0, and the levels are in order: Low lets a wheel slip further than Standard, High less
  for (const t of [ABS_SLIP, TC_SLIP]) { assert.equal(t[0], 0); assert.equal(t[STANDARD], 1); assert.ok(t[1]! > 1 && t[3]! < 1 && t[3]! > 0); }
  assert.deepEqual([...STEER_SHARE], [0, 0.5, 1, 1.5]);
  // a level that is none of them is Standard
  assert.deepEqual(assistOptions({ abs: 7, tc: -1, steer: 1.5 }), {});
  // every setting but Standard has a key of its own, and says what is not Standard
  const keys = new Set<string>();
  for (const abs of [0, 1, 2, 3]) for (const tc of [0, 1, 2, 3]) for (const steer of [0, 1, 2, 3]) keys.add(assistKey({ abs, tc, steer }));
  assert.equal(keys.size, 64);
  assert.equal(assistKey(at({ tc: 0 })), '|aids:202');
  assert.equal(assistText({ abs: 1, tc: 0, steer: 2 }), 'ABS Low · TC Off');
});

/** A car at rest at the start of the tarmac stage. */
function rested(v: Vehicle, o: Options): Car {
  const c = makeCar(tarmac, v, EARTH); placeCar(c, tarmac.startS - 6, 0);
  for (let i = 0; i < 120; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0, analog: true }, STEP, o); }
  c.hold = false;
  return c;
}
/** Three seconds flat out from rest, then the brake to a stop: the mean of the most any wheel spun, as slip; and under
 *  the brake above 6 m/s, the least any wheel rolled, of the car's speed. */
function launchAndStop(v: Vehicle, o: Options): { spin: number; roll: number } {
  const c = rested(v, o);
  let spin = 0, roll = 1;
  for (let i = 0; i < 180; i++) {
    carStep(c, { steer: 0, throttle: 1, brake: 0, analog: true }, STEP, o);
    spin += Math.max(...c.wheel.map(w => (w.omega * c.spec.R - c.speedF) / Math.max(c.speedF, 3))) / 180;
  }
  for (let n = 0; c.speedF > 1 && n < 600; n++) {
    carStep(c, { steer: 0, throttle: 0, brake: 1, analog: true }, STEP, o);
    if (c.speedF > 6) roll = Math.min(roll, ...c.wheel.map(w => w.omega * c.spec.R / c.speedF));
  }
  return { spin, roll };
}

for (const v of [RALLY_CAR, ELECTRIC]) test(`${v.name}: less traction control, more wheelspin; less anti-lock, a wheel nearer to locked; off, it locks`, () => {
  const r = [0, 1, 2, 3].map(l => launchAndStop(v, opt({ abs: l, tc: l })));
  for (let l = 0; l < 3; l++) assert.ok(r[l]!.spin > r[l + 1]!.spin * 1.04, `wheelspin at ${ASSIST_LEVELS[l]} ${r[l]!.spin}, at ${ASSIST_LEVELS[l + 1]} ${r[l + 1]!.spin}`);
  assert.ok(r[0]!.roll < 0.02, `with no anti-lock a wheel locks: ${r[0]!.roll}`);
  for (let l = 1; l < 3; l++) assert.ok(r[l]!.roll + 0.02 < r[l + 1]!.roll, `rolling at ${ASSIST_LEVELS[l]} ${r[l]!.roll}, at ${ASSIST_LEVELS[l + 1]} ${r[l + 1]!.roll}`);
  // on tarmac the tyre's peak is near 0.1 of slip: Standard lets a wheel go to 1.7 times it, so it rolls at 0.7 to 0.9 of the speed
  assert.ok(r[STANDARD]!.roll > 0.65 && r[STANDARD]!.roll < 0.92, `${r[STANDARD]!.roll}`);
  // each aid is its own: the anti-lock off leaves the wheelspin as it was, and the traction control off the braking
  const noAbs = launchAndStop(v, opt({ abs: 0 })), noTc = launchAndStop(v, opt({ tc: 0 }));
  assert.equal(noAbs.spin, r[STANDARD]!.spin); assert.ok(noAbs.roll < 0.02);
  assert.equal(noTc.spin, r[0]!.spin); assert.ok(noTc.roll > 0.6);
});

test('the steering help turns the wheels into a slide by its share, with a gamepad and with the keys', () => {
  const angle = (o: Options, analog: boolean): number => {
    const c = rested(RALLY_CAR, opt({}));
    c.vel = [c.fwd[0] * 9 + c.right[0] * 1.2, c.fwd[1] * 9 + c.right[1] * 1.2, c.fwd[2] * 9 + c.right[2] * 1.2];
    c.w = [c.up[0] * 0.3, c.up[1] * 0.3, c.up[2] * 0.3]; c.speedF = 9; c.speed = Math.hypot(9, 1.2);
    carStep(c, { steer: 0, throttle: 0, brake: 0, analog }, STEP, o);
    return c.aid;
  };
  for (const analog of [true, false]) {
    const std = angle(opt({}), analog);
    assert.ok(Math.abs(std) > 0.01, `${std}`);
    assert.equal(angle(opt({ steer: 0 }), analog), 0);
    assert.ok(Math.abs(angle(opt({ steer: 1 }), analog) - 0.5 * std) < 1e-12);
    assert.ok(Math.abs(angle(opt({ steer: 3 }), analog) - 1.5 * std) < 1e-12);
  }
  assert.ok(Math.abs(angle(opt({}), false) / angle(opt({}), true) - AID_KEYS / AID_PAD) < 1e-9, 'the keys have more of it, as before');
});
