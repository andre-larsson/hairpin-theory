// The driver's aids at their levels (src/game/assists.ts): what the step is given for each, and what each does to a car.
import { test } from 'node:test';
import { fullState } from './support.ts';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { AID_KEYS, AID_PAD, ANTILAG, carStep, makeCar, placeCar, type Car, type Options } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { BANGS, bangStep, createBangs } from '../src/game/bangs.ts';
import { ABS_SLIP, ANTILAG_DEFAULT, ASSIST_LEVELS, STANDARD, STEER_SHARE, TC_SLIP, assistOptions, assistText, type Assists, DAMAGE_HARM } from '../src/game/assists.ts';

const STEP = 1 / 60, tarmac = generateStage(STAGES.find(d => d.surface === 'tarmac')!);
/** The aids at Standard but for `a`, and the anti-lag off, as the car drove before there were levels. */
const at = (a: Partial<Assists>): Assists => ({ abs: STANDARD, tc: STANDARD, steer: STANDARD, antilag: 0, ...a });
const opt = (a: Partial<Assists>): Options => ({ aids: true, auto: true, ...assistOptions(at(a)) });

test('Standard gives the step nothing, so it does what it did; each other level gives its share, and its own key and words', () => {
  assert.deepEqual(assistOptions(at({})), {});
  assert.equal(assistText({ ...at({}), antilag: 1 }), 'Standard'); assert.equal(assistText(at({}), false), 'Standard');
  assert.deepEqual(ASSIST_LEVELS, ['Off', 'Low', 'Standard', 'High']);
  assert.deepEqual(assistOptions(at({ abs: 0 })), { abs: 0 });
  assert.deepEqual(assistOptions(at({ tc: 1 })), { tc: TC_SLIP[1] });
  assert.deepEqual(assistOptions(at({ steer: 3 })), { aid: STEER_SHARE[3]! * AID_PAD, aidKeys: STEER_SHARE[3]! * AID_KEYS });
  // Standard's share is 1, Off's is 0, and the levels are in order: Low lets a wheel slip further than Standard, High less
  for (const t of [ABS_SLIP, TC_SLIP]) { assert.equal(t[0], 0); assert.equal(t[STANDARD], 1); assert.ok(t[1]! > 1 && t[3]! < 1 && t[3]! > 0); }
  assert.deepEqual([...STEER_SHARE], [0, 0.5, 1, 1.5]);
  // a level that is none of them is Standard
  assert.deepEqual(assistOptions({ abs: 7, tc: -1, steer: 1.5, antilag: 0 }), {});
  // every setting says what is not Standard, each in words of its own (a best time is noted with them)
  const said = new Set<string>();
  for (const abs of [0, 1, 2, 3]) for (const tc of [0, 1, 2, 3]) for (const steer of [0, 1, 2, 3]) said.add(assistText({ abs, tc, steer, antilag: ANTILAG_DEFAULT }));
  assert.equal(said.size, 64);
  assert.equal(assistText({ abs: 1, tc: 0, steer: 2, antilag: 1 }), 'ABS Low · TC Off');
  // the anti-lag: only on, and only in a car with a turbo, is it given; it starts on (the user, 2026-12-14), so it is
  // said, and in a best time's key, only where it is off in a car with a turbo
  assert.equal(ANTILAG_DEFAULT, 1);
  assert.deepEqual(assistOptions({ ...at({}), antilag: 1 }), { antilag: true });
  assert.deepEqual(assistOptions({ ...at({}), antilag: 1 }, false), {}); assert.deepEqual(assistOptions({ ...at({}), antilag: 0 }), {});
  assert.equal(assistText({ ...at({ tc: 0 }), antilag: 1 }), 'TC Off'); assert.equal(assistText(at({ tc: 0 })), 'TC Off · Anti-lag off');
  assert.equal(assistText(at({})), 'Anti-lag off'); assert.equal(assistText({ ...at({}), antilag: 1 }, false), 'Standard');
  // the damage (AY of docs/PLAN.md): Realistic gives the step nothing; Gentle gives it the share that hurts, and is said
  assert.deepEqual(assistOptions({ ...at({}), damage: 0 }), {}); assert.deepEqual(assistOptions({ ...at({}), damage: 1 }), { harm: DAMAGE_HARM });
  assert.equal(DAMAGE_HARM, 0.5); assert.equal(assistText({ abs: STANDARD, tc: 0, steer: STANDARD, damage: 1 }), 'TC Off · Damage gentle');
  assert.equal(assistText({ abs: STANDARD, tc: STANDARD, steer: STANDARD, damage: 0 }), 'Standard');
  // the page's aids alone, with no anti-lag (it is the setup's since 2026-12-14), say nothing of it
  assert.equal(assistText({ abs: STANDARD, tc: 0, steer: STANDARD }), 'TC Off'); assert.deepEqual(assistOptions({ abs: STANDARD, tc: STANDARD, steer: STANDARD }), {});
});

/** A car at rest at the start of the tarmac stage. */
function rested(v: Vehicle, o: Options): Car {
  const c = makeCar(tarmac, v, EARTH); placeCar(c, tarmac.startS - 6, 0);
  for (let i = 0; i < 120; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0, analog: true }, STEP, o); }
  c.hold = false;
  return c;
}
/** Three seconds flat out from rest, then the brake to a stop: the mean of the most any wheel spun, as slip; and under
 *  the brake above 6 m/s, the least any wheel rolled, of the car's speed. And for the HUD's lamps, the steps in which
 *  the anti-lock and the traction control said they acted, in the launch and under the brake (once the throttle is shut). */
function launchAndStop(v: Vehicle, o: Options): { spin: number; roll: number; abs: [number, number]; tc: [number, number] } {
  const c = rested(v, o);
  let spin = 0, roll = 1;
  const abs: [number, number] = [0, 0], tc: [number, number] = [0, 0];
  for (let i = 0; i < 180; i++) {
    carStep(c, { steer: 0, throttle: 1, brake: 0, analog: true }, STEP, o);
    spin += Math.max(...c.wheel.map(w => (w.omega * c.spec.R - c.speedF) / Math.max(c.speedF, 3))) / 180;
    abs[0] += +c.absOn; tc[0] += +c.tcOn;
  }
  for (let n = 0; c.speedF > 1 && n < 600; n++) {
    carStep(c, { steer: 0, throttle: 0, brake: 1, analog: true }, STEP, o);
    if (c.speedF > 6) roll = Math.min(roll, ...c.wheel.map(w => w.omega * c.spec.R / c.speedF));
    // the throttle closes over some steps, and the traction control may act until it has
    abs[1] += +c.absOn; tc[1] += +(c.tcOn && c.throttle === 0);
  }
  return { spin, roll, abs, tc };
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

for (const v of [RALLY_CAR, ELECTRIC]) test(`${v.name}: the lamps' flags: each aid says it acted only while it can (the anti-lock under the brake, the traction control in the launch), and never when it is off`, () => {
  for (let l = 1; l <= 3; l++) {
    const r = launchAndStop(v, opt({ abs: l, tc: l }));
    assert.equal(r.abs[0], 0, 'no anti-lock with the brake off'); assert.equal(r.tc[1], 0, 'no traction control with the throttle shut');
    // flat out from rest, the wheels spin; braked hard on tarmac, they lock: each aid acts for some steps and lets go for others
    assert.ok(r.tc[0] > 3 && r.tc[0] < 180, `traction control at ${ASSIST_LEVELS[l]}: ${r.tc[0]} of 180 steps`);
    assert.ok(r.abs[1] > 3, `anti-lock at ${ASSIST_LEVELS[l]}: ${r.abs[1]} steps`);
  }
  const off = launchAndStop(v, opt({ abs: 0, tc: 0 }));
  assert.deepEqual([off.abs, off.tc], [[0, 0], [0, 0]]);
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

test('anti-lag holds the boost through a lift, so the car pulls sooner after it, and the engine brakes it less; a car with no turbo is as it was', () => {
  /** Four seconds flat out, a second off the throttle, a second on it again. */
  const drive = (v: Vehicle, antilag: boolean) => {
    const o: Options = { aids: true, auto: true, ...(antilag ? { antilag } : {}) }, c = rested(v, o);
    const go = (throttle: number, ticks: number): void => { for (let i = 0; i < ticks; i++) carStep(c, { steer: 0, throttle, brake: 0, analog: true }, STEP, o); };
    go(1, 240); const before = c.speedF;
    go(0, 60); const lifted = c.speedF, boost = c.boost, rpm = c.rpm;
    go(1, 60);
    return { before, lifted, boost, rpm, after: c.speedF, state: fullState(c).slice() };
  };
  const off = drive(RALLY_CAR, false), on = drive(RALLY_CAR, true);
  assert.equal(on.before, off.before, 'flat out from rest it changes nothing');
  assert.ok(off.boost < 0.01, `with none, the boost is gone after a second: ${off.boost}`);
  // the revs are over 3800 there, where the turbo gives all it can: the boost held is ANTILAG.hold
  assert.ok(on.rpm > 3800 && Math.abs(on.boost - ANTILAG.hold) < 0.01, `${on.boost} at ${on.rpm} rpm`);
  assert.ok(off.before - off.lifted > 1.5 * (on.before - on.lifted) && on.before > on.lifted, `the lift cost ${off.before - off.lifted} m/s, with anti-lag ${on.before - on.lifted}`);
  assert.ok(on.after - on.lifted > off.after - off.lifted + 0.2, `back on the throttle a second gave ${off.after - off.lifted} m/s, with anti-lag ${on.after - on.lifted}`);
  for (const v of VEHICLES.filter(x => x.powertrain !== 'combustion' || !x.turbo)) assert.deepEqual(drive(v, true).state, drive(v, false).state, v.name);
});

test('anti-lag holds the boost for ANTILAG.time after a lift and then lets it go, and the bangs stop; a throttle never over ANTILAG.arm does not arm it', () => {
  const o: Options = { aids: true, auto: true, antilag: true };
  /** The rally car flat out for four seconds, then off the throttle for three and a half (with the wheels straight it
   *  leaves the road some seconds later): the boost and the bangs by the tick of the lift. */
  const c = rested(RALLY_CAR, o), b = createBangs(), boost: number[] = [], rpm: number[] = [], bangs: number[] = [];
  for (let i = 0; i < 240 + 210; i++) {
    const on = i < 240;
    carStep(c, { steer: 0, throttle: on ? 1 : 0, brake: 0, analog: true }, STEP, o);
    if (bangStep(b, c, STEP) && !on) bangs.push((i - 239) * STEP);
    if (!on) { boost.push(c.boost); rpm.push(c.rpm); }
  }
  const at = (t: number): number => Math.round(t / STEP) - 1;      // the tick of the lift at t s
  // held up to the end of ANTILAG.time, where the revs are over 3800 and the turbo gives all it can
  for (const t of [1, 2, 2.95]) assert.ok(rpm[at(t)]! > 3800 && Math.abs(boost[at(t)]! - ANTILAG.hold) < 0.01, `${boost[at(t)]} at ${t} s and ${rpm[at(t)]} rpm`);
  // then it falls as with no anti-lag, at 8 a second towards nothing: by (1 − 8 h) in each substep of h, so by e^(−8 t)
  // or more in t, whatever the substeps (written out again here)
  const end = at(ANTILAG.time);
  for (let k = 1; k <= 30; k++) assert.ok(boost[end + k]! <= boost[end]! * Math.exp(-8 * k * STEP) + 1e-12, `${boost[end + k]} ${k} ticks after`);
  assert.ok(boost[at(ANTILAG.time + 0.5)]! < 0.02, `${boost[at(ANTILAG.time + 0.5)]}`);
  // the bangs: through the lift until the boost has fallen under BANGS.boost, a few ticks after ANTILAG.time (the time
  // may run out within a tick, and a bang is said at a tick's end), and none after
  const fall = Math.log(ANTILAG.hold / BANGS.boost) / 8 + 2 * STEP;
  assert.ok(bangs.some(t => t > ANTILAG.time - BANGS.every[1]), `the last bang at ${bangs.at(-1)} s`);
  assert.ok(bangs.every(t => t <= ANTILAG.time + fall + 1e-9), `a bang at ${bangs.at(-1)} s, after ${ANTILAG.time + fall} s`);
  // back on the throttle over ANTILAG.arm for half a second, it is armed again and holds the boost through the next lift
  for (let i = 0; i < 30; i++) carStep(c, { steer: 0, throttle: 1, brake: 0, analog: true }, STEP, o);
  for (let i = 0; i < 30; i++) carStep(c, { steer: 0, throttle: 0, brake: 0, analog: true }, STEP, o);
  assert.ok(c.rpm > 3800 && c.damage === 0 && Math.abs(c.boost - ANTILAG.hold) < 0.02, `${c.boost} at ${c.rpm} rpm, damage ${c.damage}`);
  // never over ANTILAG.arm, from rest: it never arms, and the car is the car with none to the last bit
  const part = (antilag: boolean): Uint8Array => {
    const p: Options = { aids: true, auto: true, ...(antilag ? { antilag } : {}) }, d = rested(RALLY_CAR, p);
    for (let i = 0; i < 600; i++) carStep(d, { steer: 0, throttle: i % 120 < 90 ? ANTILAG.arm : 0, brake: 0, analog: true }, STEP, p);
    return fullState(d).slice();
  };
  assert.deepEqual(part(true), part(false));
});

test('an aid set while driving goes a level at a time and stops at Off and High; one key that steps it goes round', async () => {
  const { assistLine, stepAssist, aidPanel } = await import('../src/game/assists.ts');
  // the panel: the three aids by name with their levels, and one row lit; the anti-lag is the setup's since
  // 2026-12-14 (AP of docs/PLAN.md) and not on it, whatever it is
  const shown = aidPanel({ abs: 0, tc: 1, steer: 3, antilag: 1 }, 1);
  assert.deepEqual(shown, [{ label: 'Anti-lock', value: 'Off', on: false }, { label: 'Traction', value: 'Low', on: true }, { label: 'Steering', value: 'High', on: false }]);
  assert.deepEqual(aidPanel({ abs: 2, tc: 2, steer: 2, antilag: 0 }, 0).map(r => r.label + ' ' + r.value + (r.on ? '*' : '')), ['Anti-lock Standard*', 'Traction Standard', 'Steering Standard']);
  const a: Assists = { abs: STANDARD, tc: STANDARD, steer: STANDARD, antilag: 0 };
  // up from Standard is High, and High again stays; down goes Low, Off, Off; the other aids are as they were
  assert.deepEqual(stepAssist(a, 'tc', 1), { ...a, tc: 3 }); assert.deepEqual(stepAssist({ ...a, tc: 3 }, 'tc', 1), { ...a, tc: 3 });
  assert.deepEqual([1, 2, 3].reduce(x => stepAssist(x, 'abs', -1), a), { ...a, abs: 0 });
  // round: Standard, High, Off, Low, Standard
  const round: number[] = []; let r = a;
  for (let i = 0; i < 4; i++) { r = stepAssist(r, 'steer', 1, true); round.push(r.steer); }
  assert.deepEqual(round, [3, 0, 1, 2]); assert.deepEqual(r, a);
  assert.equal(stepAssist({ ...a, tc: 0 }, 'tc', -1, true).tc, 3);
  // a level that is no step counts as Standard
  assert.equal(stepAssist({ ...a, abs: 7 }, 'abs', -1).abs, 1);
  assert.equal(assistLine({ ...a, tc: 1 }, 'tc'), 'Traction · Low'); assert.equal(assistLine(a, 'abs'), 'Anti-lock · Standard');
  assert.equal(ASSIST_LEVELS.length, 4);
});
