// The testing mode (src/ui/telemetry.ts) and the fields that the step writes for it: each held to the law that the
// step drives by, written out again here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { AID_PAD, autoDrive, steerLock, type Hurt, type Input } from '../src/sim/physics.ts';
import { createRecording, record } from '../src/game/replay.ts';
import { paceTime } from '../src/sim/pace.ts';
import { DOME_STAGES } from '../src/sim/stage.ts';
import { STAGES } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { RALLY_CAR, WING_E, withWing } from '../src/sim/vehicle.ts';
import { vlen } from '../src/sim/util.ts';
import { angleText, broke, carLines, forceLines, paceChart, paceLine, hitText, hitsOf, shareText, steeringOf, telemetryOf, wheelProbe, yawOf } from '../src/ui/telemetry.ts';
import { launch, makePad, padCar, step } from './pad.ts';
import { fullState, keysDriver } from './support.ts';

const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true };

test('the aid\'s field: the front wheels\' angle is the steering times the lock plus the aid, and no aid without the aids', () => {
  const st = generateStage(STAGES[0]!);
  for (const aids of [true, false]) {
    const race = createRace(st, RALLY_CAR, EARTH, { aids, auto: true }), car = race.car;
    let ticks = 0, most = 0;
    while (ticks < 3600 && race.phase !== 'done') {
      const input = race.phase === 'run' ? autoDrive(car, race.pace, 0.9) : IDLE, lock = steerLock(car, car.speedF), was = car.steer;
      raceStep(race, input, STEP); race.events.length = 0; ticks++;
      if (race.phase !== 'run' || car.pull) continue;
      // the steering's smoothing, written out again: the stick is reached at 14 a second
      const steer = was + Math.max(-14 * STEP, Math.min(14 * STEP, input.steer - was));
      assert.equal(car.steer, steer);
      const ang = car.steer * lock + car.aid;
      assert.equal(car.steerAngle, Math.max(-RALLY_CAR.maxLock, Math.min(RALLY_CAR.maxLock, ang)), `tick ${ticks}`);
      if (!aids) assert.equal(car.aid, 0);
      most = Math.max(most, Math.abs(car.aid));
    }
    if (aids) assert.ok(most > 0.5 * Math.PI / 180, `the aid turned the wheels by ${most * 180 / Math.PI}° at most`);
  }
});

test('the steering chain\'s bars: with no aid the steering and the wheels are the same bar; the words are signed', () => {
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true }), car = race.car;
  car.steer = 0.25; car.aid = 0; car.steerAngle = 0.25 * steerLock(car, car.speedF);
  const s = steeringOf(car, 0.4, 0.3, { turn: 2.6 }), bar = (l: string) => s.bars.find(b => b.label === l)!;
  assert.equal(bar('Stick').share, 0.4); assert.equal(bar('Asked').share, 0.3);
  assert.ok(Math.abs(bar('Wheels').share - bar('Steer').share) < 1e-12);
  assert.equal(bar('Aid').share, 0);
  assert.ok(Math.abs(bar('Drawn').share - 0.25 * 2.6 / Math.PI) < 1e-12, 'the drawn wheel: the steering, on the scale of a half turn');
  // the drawn wheel follows the steering, not the front wheels: the aid's correction does not turn it
  car.aid = 0.05; car.steerAngle += 0.05;
  assert.ok(Math.abs(steeringOf(car, 0.4, 0.3, { turn: 2.6 }).bars.find(b => b.label === 'Drawn')!.share - 0.25 * 2.6 / Math.PI) < 1e-12, 'the aid does not turn it');
  car.steer = -1;
  assert.equal(steeringOf(car, 0, 0, { turn: 2.6 }).bars.find(b => b.label === 'Drawn')!.text, '−149.0°', 'full over, it turns as far as it is drawn');
  assert.equal(angleText(-0.1), '−5.7°'); assert.equal(angleText(0), '0.0°'); assert.equal(shareText(0.256), '+0.26');
});

test('the steering aid\'s share as an option: at the share as built the run is the same to the last bit; at another the aid is in proportion', () => {
  const st = generateStage(STAGES[0]!);
  const same = (x: Race, y: Race): boolean => Buffer.from(fullState(x.car)).equals(Buffer.from(fullState(y.car)));
  const built = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), named = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true, aid: AID_PAD });
  for (let t = 0; t < 2400; t++) {
    raceStep(built, built.phase === 'run' ? autoDrive(built.car, built.pace, 0.9) : IDLE, STEP); raceStep(named, named.phase === 'run' ? autoDrive(named.car, named.pace, 0.9) : IDLE, STEP);
    assert.ok(same(built, named), `tick ${t}`);
  }
  // with the same inputs, the first step in which the aid works: there the aid is in proportion to its share
  for (const share of [0.08, 0]) {
    const a = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), b = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true, aid: share });
    let t = 0;
    while (same(a, b) && t++ < 2400) { const input = a.phase === 'run' ? autoDrive(a.car, a.pace, 0.9) : IDLE; raceStep(a, input, STEP); raceStep(b, input, STEP); }
    assert.ok(Math.abs(a.car.aid) > 0, `the runs parted at tick ${t}, where the aid works`);
    assert.ok(Math.abs(b.car.aid - a.car.aid * share / AID_PAD) < 1e-15, `at ${share}: ${b.car.aid} against ${a.car.aid * share / AID_PAD}`);
  }
});

test('the hits: what each broke adds up to what the car has broken, and each is told in words', () => {
  // into the trees at full throttle on a quarter of the lock until a hit flattens a tyre, then a drop of 4 m (on half
  // lock, as before the softer springs on gravel of 2026-12-10, the car goes another way and no hit flattens a tyre;
  // since grass has no drag, 2026-12-12, on 0.3 the car goes so far from the road that it is put back on it first)
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true }), car = race.car, rec = createRecording(car);
  const hits: { hurt: Hurt; v: number; ground: boolean }[] = [];
  const step = (input: Input): void => {
    raceStep(race, input, STEP); record(rec, race);
    for (const e of race.events) if (e.type === 'hit') { assert.ok(e.hurt, 'every hit says what it did'); hits.push({ hurt: e.hurt, v: e.v, ground: !!e.ground }); }
    race.events.length = 0;
  };
  for (let t = 0; t < 1200 && !car.parts.flat.some(f => f); t++) step({ steer: race.phase === 'run' && race.time > 2 ? 0.25 : 0, throttle: 1, brake: 0, analog: true });
  car.pos[1] += 4; car.vel = [0, 0, 0]; car.w = [0, 0, 0];
  for (let t = 0; t < 240; t++) step({ steer: 0, throttle: 0, brake: 1, analog: true });
  assert.ok(hits.some(h => !h.ground && broke(h.hurt)) && hits.some(h => h.ground && broke(h.hurt)), 'a tree and a landing each broke something');
  const sum = (f: (h: Hurt) => number): number => hits.reduce((x, h) => x + f(h.hurt), 0), p = car.parts, near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-12, `${what}: ${a} against ${b}`);
  near(sum(h => h.body), car.damage, 'the body'); near(sum(h => h.pull), car.pull, 'the steering');
  near(sum(h => h.radiator), p.radiator, 'the radiator'); near(sum(h => h.gearbox), p.gearbox, 'the gearbox');
  for (let i = 0; i < 4; i++) { near(sum(h => h.flat[i]!), p.flat[i]!, 'flat ' + i); near(sum(h => h.damper[i]!), p.damper[i]!, 'damper ' + i); }
  for (let i = 0; i < 2; i++) near(sum(h => h.toe[i]!), p.rearToe[i]!, 'toe ' + i);
  assert.equal(hits.reduce((x, h) => x | h.hurt.lost, 0), p.lost);
  assert.ok(car.damage > 0.1 && p.flat.some(f => f) && p.damper.some(d => d > 0));
  // the speed: into a tree, as loud as it is heard; down into the ground, louder than it is heard (by 1 / 0.6)
  for (const h of hits) near(h.hurt.speed * (h.ground ? 0.6 : 1), h.v, 'the speed');
  // the list of a record: each hit that broke something, the latest last, and a count of those that broke nothing
  const list = hitsOf(rec, rec.ticks, 3), all = hitsOf(rec, rec.ticks, Infinity);
  assert.equal(all.lines.length, hits.filter(h => broke(h.hurt)).length); assert.equal(all.light, hits.length - all.lines.length);
  assert.deepEqual(list.lines, all.lines.slice(-3)); assert.equal(list.more, all.lines.length - 3);
  const hurt: Hurt = { s: 184.4, speed: 12, body: 0.31, flat: [1, 0, 0, 0], damper: [0.36, 0, 0, 0], pull: 0.02, toe: [0, 0], radiator: 0, gearbox: 0, lost: 0b100 };
  assert.equal(hitText(hurt, false, 100, 7.3), 'Hit 12.0 m/s at 84 m, 00:07.3: body +31% · flat FL · damper FL +36% · steering +1.1° · 3rd gone');
  assert.equal(hitText({ ...hurt, body: 0.004, flat: [0, 0, 0, 0], damper: [0, 0, 0, 0.06], pull: 0, lost: 0 }, true, 100, 0), 'Landing 12.0 m/s at 84 m, 00:00.0: body +0.4% · damper RR +6.0%');
});

test('the wheels and the car: the slip on the friction circle is the tyre\'s along and across, and a turn to the left yaws to the left', () => {
  // on the flat pad at 15 m/s, full lock to the left, no aids
  const c = padCar(makePad('gravel'), RALLY_CAR, EARTH);
  launch(c, 15);
  for (let t = 0; t < 90; t++) step(c, { steer: -1, throttle: 0.2, brake: 0, analog: true }, { aids: false, auto: true }, STEP);
  const yaw = yawOf(c), heading = (f: readonly number[]): number => Math.atan2(f[0]!, -f[2]!), was = heading(c.fwd);
  step(c, { steer: -1, throttle: 0.2, brake: 0, analog: true }, { aids: false, auto: true }, STEP);
  // the nose turns to the left, toward -X from -Z: the heading from north falls
  const turned = -(heading(c.fwd) - was) / STEP;
  assert.ok(yaw > 0.2 && Math.abs(turned - yaw) < 0.05 * yaw, `the yaw rate ${yaw}, the heading turned at ${turned} rad/s`);
  assert.match(carLines(c, yaw).find(l => l.label === 'Yaw')!.value, /^\d+°\/s left$/);
  assert.match(carLines(c, -yaw).find(l => l.label === 'Yaw')!.value, /right$/);
  for (const [i, w] of c.wheel.entries()) {
    const p = wheelProbe(w, i, null);
    assert.equal(p.contact, true);
    assert.equal(Math.hypot(p.across, p.along), w.slip, 'the slip is the length of its along and its across');
    assert.equal(p.lines[0], w.load >= 999.95 ? (w.load / 1000).toFixed(1) + ' kN' : Math.round(w.load) + ' N'); assert.equal(p.lines[2], `${Math.round(w.comp * 1000)} mm`);
  }
  // turning left, every tyre slides to the right of where it rolls: the ground pushes the car to the left
  assert.ok(c.wheel.every(w => w.slipY > 0), 'across: ' + c.wheel.map(w => w.slipY.toFixed(3)).join(' '));
  // a car whose tyres' heat is not followed shows none
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true });
  assert.ok(telemetryOf(race, createRecording(race.car), 0, 0, { turn: 2.6 }).wheels.every(w => !w.lines.some(l => l.endsWith('°C'))));
});

test('the forces in the step: no tyre gives more than the most it can, and the air is ½ ρ v² times its areas', () => {
  // the driver with keys, a little faster than the pace, slides; on the second stage
  const race = createRace(generateStage(STAGES[1]!), RALLY_CAR, EARTH, { aids: true, auto: true }), car = race.car, driver = keysDriver(1);
  let checked = 0, most = 0;
  for (let t = 0; t < 6000 && race.phase !== 'done'; t++) {
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP); race.events.length = 0;
    for (const w of car.wheel) {
      if (!w.contact) { assert.ok(w.fLong === 0 && w.fSide === 0 && w.fMax === 0, 'off the ground, none'); continue; }
      if (!w.fMax) { assert.ok(w.fLong === 0 && w.fSide === 0 && w.load === 0, 'a tyre that bears no load grips with nothing'); continue; }
      const used = Math.hypot(w.fLong, w.fSide) / w.fMax;
      assert.ok(used <= 1 + 1e-12, `tick ${t}: the tyre gives ${used} of the most`);
      most = Math.max(most, used); checked++;
    }
  }
  assert.ok(checked > 10000 && most > 0.95, `${checked} wheels; the most used ${most}`);
  // on the flat pad, one substep at 30 m/s: the body's downforce and drag, and a wing's
  for (const wing of [-1, 0.6]) {
    const v = withWing(RALLY_CAR, wing), c = padCar(makePad('gravel'), v, EARTH);
    launch(c, 30);
    const u = vlen(c.vel), q = 0.5 * EARTH.airDensity * u * u, near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.abs(b), `${what}: ${a} against ${b}`);
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: true }, 1 / 240);
    near(c.airDown, q * v.clA, 'the body\'s downforce');
    const w = v.wing, wingDrag = w ? w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) : 0;
    near(c.wingDown, w ? q * w.area * w.cl : 0, 'the wing\'s downforce');
    near(c.airDrag, q * (v.cdA + wingDrag), 'the drag');
    const lines = forceLines(c), value = (l: string): string | undefined => lines.find(x => x.label === l)?.value;
    assert.equal(value('Weight'), (v.mass * EARTH.gravity / 1000).toFixed(1) + ' kN');
    assert.equal(value('Down'), `${Math.round(c.airDown)} N (${(100 * c.airDown / (v.mass * EARTH.gravity)).toFixed(1)}%)`);
    assert.equal(value('Wing') === undefined, !w, 'the wing is shown where there is one');
    assert.match(value('Grip')!, /^×\d\.\d\d$/);
  }
});

test('against the pace: the time lost by each place is the clock less the pace\'s time to there, and at the line the result less the pace\'s', () => {
  const st = generateStage(DOME_STAGES.find(d => d.id === 'crater-ring')!), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), rec = createRecording(race.car);
  for (let t = 0; t < 40000 && race.phase !== 'done'; t++) {
    raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 0.9) : IDLE, STEP); record(rec, race); race.events.length = 0;
    if (t === 3000) assert.match(paceLine(race.pace, race.car).value, /^\d+ km\/h · [+−±]\d+$/);
  }
  const c = paceChart(rec, race.pace, rec.ticks - 1, null), len = st.finishS - st.startS, end = c.points[c.points.length - 1]!;
  assert.ok(c.points.length > 200 && c.points.every((p, i) => i === 0 || p.at > c.points[i - 1]!.at), 'a point every 10 m, along the stage');
  assert.equal(end.at, len, 'the last point is at the finish line');
  assert.ok(Math.abs(end.lost - (race.result!.time - race.pace.refTime)) < 1e-9, `at the line ${end.lost}, the result less the pace's time ${race.result!.time - race.pace.refTime}`);
  // the clock at each point, from the pace's own time to there (pace.ts): it goes on, from the start line, which the
  // car comes to a second after GO from where it waits behind it, to the result
  const clocks = c.points.map(p => p.lost + paceTime(race.pace, st, st.startS + p.at));
  assert.ok(clocks.every((t, i) => i === 0 || t >= clocks[i - 1]! - 0.02) && clocks[0]! < 2 && Math.abs(clocks.at(-1)! - race.result!.time) < 1e-6, 'the clock along the stage: ' + clocks.slice(0, 3).join(' '));
  // the autopilot drives at 0.9 of the pace's speeds, and a little below them where it falls behind them
  const shares = c.points.filter(p => p.at > 100 && p.ref > 30).map(p => p.v / p.ref).sort((a, b) => a - b), median = shares[shares.length >> 1]!;
  assert.ok(median > 0.8 && median < 0.95, 'the car\'s speed over the pace\'s, the median: ' + median);
  assert.match(c.sum, /^pace \d\d:\d\d\.\d · \d\d:\d\d\.\d · \+\d+\.\d s$/);
});
