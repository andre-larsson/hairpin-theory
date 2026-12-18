// The record of a run and its replay: what the replay shows of the car at a tick is what the car was at that tick,
// the race's clock and events come back with it, and nothing joins the two sides of a reset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESET_PENALTY, createRace, passSplits, raceReset, raceStep, raceTime, type Race, type RaceEvent } from '../src/game/race.ts';
import { clockAt, createRecording, createReplay, cutAt, record, type Recording } from '../src/game/replay.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH } from '../src/sim/environment.ts';
import { placeCar, type Car, type Dent, type Input, type Seen } from '../src/sim/physics.ts';
import type { Quat } from '../src/sim/util.ts';
import { DOME_STAGES, STAGES, type Stage } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
let ring: Stage | undefined;
const stage = (): Stage => ring ??= generateStage(DOME_STAGES.find(d => d.id === 'crater-ring')!);

/** What the picture and the sound read of a car, copied as it is now. */
const seen = (c: Car): Seen => structuredClone({
  pos: c.pos, q: c.q, vel: c.vel, right: c.right, up: c.up, fwd: c.fwd, steer: c.steer, steerAngle: c.steerAngle, throttle: c.throttle, brake: c.brake, handbrake: c.handbrake, gear: c.gear, shiftT: c.shiftT,
  rpm: c.rpm, boost: c.boost, hold: c.hold, damage: c.damage, hint: c.hint, s: c.s, speed: c.speed, speedF: c.speedF, air: c.air, onGround: c.onGround, motorTemp: c.motorTemp, charge: c.charge,
  packTemp: c.packTemp, rideH: c.rideH, parts: { flat: c.parts.flat, rearToe: c.parts.rearToe, coolant: c.parts.coolant, radiator: c.parts.radiator, dents: c.parts.dents },
  wheel: c.wheel.map(w => ({ lx: w.lx, lz: w.lz, front: w.front, free: w.free, rest: w.rest, comp: w.comp, angle: w.angle, omega: w.omega, load: w.load, contact: w.contact, zone: w.zone, slip: w.slip,
    slipX: w.slipX, slipY: w.slipY, cpx: w.cpx, cpy: w.cpy, cpz: w.cpz, sink: w.sink })),
}) as unknown as Seen;

/** A whole race by the autopilot with its record; `resetAt` are the ticks before which the driver asks to be put back. */
function drive(resetAt: number[] = []): { race: Race; rec: Recording; cars: Map<number, Seen>; clocks: number[]; events: RaceEvent[]; turns: Quat[] } {
  const race = createRace(stage(), ELECTRIC, EARTH, { aids: true, auto: true }), rec = createRecording(race.car), driver = autopilot(0.9);
  const cars = new Map<number, Seen>(), clocks: number[] = [], events: RaceEvent[] = [], turns: Quat[] = [];
  for (let tick = 0; race.phase !== 'done' && tick < 40000; tick++) {
    if (resetAt.includes(tick)) raceReset(race);
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP);
    record(rec, race);
    if (tick % 97 === 0 || resetAt.some(r => Math.abs(tick - r) < 3)) cars.set(tick, seen(race.car));
    clocks.push(race.phase === 'countdown' ? -race.count : raceTime(race));
    turns.push([...race.car.q]);      // the way the car stands, for its yaw rate
    events.push(...race.events); race.events.length = 0;
  }
  return { race, rec, cars, clocks, events, turns };
}
let whole: ReturnType<typeof drive> | undefined;
const run = (): ReturnType<typeof drive> => whole ??= drive();
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b} (within ${by})`);

test('a replay shows the car as it was at each tick', () => {
  const { race, rec, cars } = run(), replay = createReplay(rec);
  assert.equal(race.phase, 'done');
  assert.equal(rec.full, false);
  assert.ok(cars.size > 50);
  for (const [tick, was] of cars) {
    replay.seek(tick);
    const c = replay.car, at = `tick ${tick}`;
    for (let k = 0; k < 3; k++) {
      near(c.pos[k]!, was.pos[k]!, 2e-3, at + ' pos');      // a float holds a place 10 km out to a millimetre
      near(c.vel[k]!, was.vel[k]!, 1e-4, at + ' vel');
      // the car's own axes are those of the start of its last substep (AGENTS.md, Accuracy); the replay's are the tick's
      near(c.fwd[k]!, was.fwd[k]!, 0.02, at + ' fwd'); near(c.up[k]!, was.up[k]!, 0.02, at + ' up'); near(c.right[k]!, was.right[k]!, 0.02, at + ' right');
    }
    for (let k = 0; k < 4; k++) near(c.q[k]!, was.q[k]!, 1e-6, at + ' q');
    for (const k of ['steer', 'steerAngle', 'throttle', 'brake', 'boost', 'shiftT', 'damage', 'air', 'packTemp'] as const) near(c[k], was[k], 1e-4, `${at} ${k}`);
    near(c.rpm, was.rpm, 0.01, at + ' rpm'); near(c.s, was.s, 2e-3, at + ' s'); near(c.charge / was.charge, 1, 1e-6, at + ' charge');
    near(c.speed, was.speed, 1e-4, at + ' speed'); near(c.speedF, Math.hypot(...was.vel) < 1 ? c.speedF : was.speedF, 0.3 + 0.02 * was.speed, at + ' speedF');
    assert.deepEqual([c.gear, c.onGround, c.hint, c.hold, c.handbrake], [was.gear, was.onGround, was.hint, was.hold, was.handbrake], at);
    near(c.motorTemp[0], was.motorTemp[0], 1e-3, at + ' motor'); near(c.motorTemp[1], was.motorTemp[1], 1e-3, at + ' motor');
    assert.deepEqual(c.parts, was.parts, at);
    c.wheel.forEach((w, i) => {
      const x = was.wheel[i]!, name = `${at} wheel ${i}`;
      assert.deepEqual([w.lx, w.lz, w.front, w.free, w.rest, w.contact, w.zone], [x.lx, x.lz, x.front, x.free, x.rest, x.contact, x.zone], name);
      near(w.comp, x.comp, 1e-6, name + ' comp'); near(w.angle, x.angle, 5e-3, name + ' angle'); near(w.load / (x.load || 1), x.load ? 1 : 0, 1e-5, name + ' load');
      near(w.slip, x.slip, 1e-4 * (1 + Math.abs(x.slip)), name + ' slip'); near(w.slipX, x.slipX, 1e-4 * (1 + Math.abs(x.slipX)), name + ' slipX'); near(w.slipY, x.slipY, 1e-4 * (1 + Math.abs(x.slipY)), name + ' slipY'); near(w.sink, x.sink, 1e-6, name + ' sink');
      // it turns as fast as its angle changes over the tick that follows: the wheel's speed, but for what it gains in a tick
      near(w.omega, x.omega, 3 + 0.05 * Math.abs(x.omega), name + ' omega');
      // where it meets the ground: the record keeps no such point, and the replay puts it under the hub
      if (x.contact) near(Math.hypot(w.cpx - x.cpx, w.cpy - x.cpy, w.cpz - x.cpz), 0, 0.3, name + ' contact point');
    });
  }
  // what a run does not change is the car's own
  assert.equal(replay.car.st, race.car.st); assert.equal(replay.car.spec, race.car.spec); assert.equal(replay.car.tyre, race.car.tyre); assert.equal(replay.car.ground, race.car.ground);
});

test('between two ticks the car is part of the way from one to the next', () => {
  const { rec } = run(), replay = createReplay(rec), tick = rec.goTick + 1500;
  replay.seek(tick); const a = [...replay.car.pos], sa = replay.car.steerAngle;
  replay.seek(tick + 1); const b = [...replay.car.pos], sb = replay.car.steerAngle;
  replay.seek(tick + 0.25);
  for (let k = 0; k < 3; k++) near(replay.car.pos[k]!, a[k]! + (b[k]! - a[k]!) * 0.25, 1e-3, 'pos');
  near(replay.car.steerAngle, sa + (sb - sa) * 0.25, 1e-6, 'steerAngle');
  assert.ok(Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) > 0.1, 'the car was moving');
  near(Math.hypot(...replay.car.q), 1, 1e-9, 'a quaternion of length 1');
});

test('the race\'s clock, its phases and its events come back with the replay', () => {
  const { race, rec, clocks, events } = run(), replay = createReplay(rec);
  assert.equal(rec.ticks, clocks.length);
  assert.equal(rec.events.length, events.length);
  assert.equal(rec.events[rec.goTick >= 0 ? rec.events.findIndex(e => e.event.type === 'go') : 0]!.tick, rec.goTick);
  assert.equal(replay.tick, rec.goTick - 60, 'it starts a second before GO');
  assert.equal(replay.last, rec.ticks - 1);
  for (const tick of [0, 100, rec.goTick - 1, rec.goTick, rec.goTick + 1000, rec.finishTick - 1, rec.finishTick, rec.ticks - 1]) {
    assert.equal(clockAt(rec, tick), tick >= rec.finishTick ? race.result!.time : clocks[tick]!, `the clock at tick ${tick}`);
    const m = replay.seek(tick);
    assert.equal(m.phase, tick < rec.goTick ? 'countdown' : tick < rec.finishTick ? 'run' : tick < rec.ticks - 1 ? 'finish' : 'done', `tick ${tick}`);
    assert.equal(m.snap, true); assert.deepEqual(m.events, []);
    if (tick < rec.goTick) assert.equal(m.count, -clocks[tick]!, 'the seconds to GO'); else assert.equal(m.count, 0);
    assert.equal(m.result, tick >= rec.finishTick ? race.result!.time : null);
  }
  assert.deepEqual(replay.seek(rec.ticks - 1).splits, race.result!.splits);
  // the clock is the race's own number at every tick, so the readout shows the tenth that the race showed: a float of
  // half the size has 64.1 s as 64.09999, a tenth less on the screen
  for (let tick = 0; tick < rec.ticks; tick++) assert.equal(clockAt(rec, tick), tick >= rec.finishTick ? race.result!.time : clocks[tick]!);
  assert.equal(replay.seek(rec.finishTick).clock, race.result!.time); assert.equal(replay.seek(rec.finishTick).result, race.result!.time);
  assert.notEqual(Math.fround(64.1), 64.1);
  near(replay.seek(rec.finishTick).progress, 1, 0.01, 'at the line');
  // played from its start to its end in uneven steps, it hands on every event once, in order
  let m = replay.seek(0);
  const heard: RaceEvent[] = [];
  for (let i = 0; replay.tick < replay.last && i < 1e6; i++) { m = replay.play(i % 3 ? 0.021 : 0.0049); heard.push(...m.events); assert.equal(m.snap, false); }
  assert.deepEqual(heard, events.slice(rec.events.findIndex(e => e.tick > 0)));
  assert.equal(replay.tick, replay.last, 'it stops at its end');
  assert.equal(replay.play(1).events.length, 0);
});

test('a reset is a cut: nothing joins the place before it and the place after', () => {
  const at = 283 + 1200, { rec, cars, clocks } = drive([at]), replay = createReplay(rec);
  assert.ok(cutAt(rec, at) && !cutAt(rec, at - 1) && !cutAt(rec, at + 1));
  near(clocks[at]! - clocks[at - 1]!, RESET_PENALTY + STEP, 1e-9, 'the clock takes the penalty');
  const before = cars.get(at - 1)!, after = cars.get(at)!;
  assert.ok(Math.hypot(after.pos[0] - before.pos[0], after.pos[2] - before.pos[2]) > 0.5, 'the car was put somewhere else');
  replay.seek(at - 0.5);
  for (let k = 0; k < 3; k++) near(replay.car.pos[k]!, before.pos[k]!, 2e-3, 'half a tick before the reset, the car is where it was');
  // playing across it says so, and hands on the reset
  replay.seek(at - 2);
  const m = replay.play(4 * STEP);
  assert.equal(m.snap, true);
  assert.deepEqual(m.events.filter(e => e.type === 'reset'), [{ type: 'reset', why: 'driver' }]);
  for (const w of replay.car.wheel) assert.ok(Number.isFinite(w.omega));
});

test('a record of a run with no GO starts at its first tick, and an empty one holds nothing', () => {
  const race = createRace(stage(), ELECTRIC, EARTH, { aids: true, auto: true }), rec = createRecording(race.car);
  assert.equal(createReplay(rec).last, 0);
  for (let i = 0; i < 30; i++) { raceStep(race, IDLE, STEP); record(rec, race); race.events.length = 0; }
  const replay = createReplay(rec);
  assert.deepEqual([replay.tick, replay.last, rec.goTick, rec.finishTick], [0, 29, -1, -1]);
  assert.equal(replay.seek(1e9).phase, 'countdown');
});

test('the record keeps the yaw rate, for the testing mode: the car turns about its up at it', () => {
  const { rec, turns } = run(), replay = createReplay(rec);
  let checked = 0, off = 0, size = 0;
  for (let tick = 200; tick < turns.length - 1; tick += 37) {
    if (cutAt(rec, tick) || cutAt(rec, tick + 1)) continue;
    replay.seek(tick);
    // The turn from the tick before to the tick after, from the way the car stood: a quaternion q turning at the spin
    // w goes to (1 + w dt / 2) q, so the turn between them, b times a's inverse, is about (w dt / 2, 1). Its part about
    // the car's up at the tick is the yaw rate, to the left
    const a = turns[tick - 1]!, b = turns[tick + 1]!, [ax, ay, az, aw] = [-a[0], -a[1], -a[2], a[3]], [bx, by, bz, bw] = b;
    const tx = bw * ax + bx * aw + by * az - bz * ay, ty = bw * ay - bx * az + by * aw + bz * ax, tz = bw * az + bx * ay - by * ax + bz * aw, tw = bw * aw - bx * ax - by * ay - bz * az;
    const q = turns[tick]!, [x, y, z, w] = q, up = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    const turned = Math.sign(tw) * 2 * (tx * up[0]! + ty * up[1]! + tz * up[2]!) / (2 * STEP);
    near(replay.yaw, turned, 0.012 + 0.02 * Math.abs(turned), `tick ${tick} yaw`);
    off += Math.abs(replay.yaw - turned); size += Math.abs(turned); checked++;
  }
  assert.ok(checked > 100 && off < 0.01 * size, `${checked} ticks, off by ${off / size} of the yaw rate`);
});

test('a run placed past split 1 replays its split 2 as split 2', () => {
  const st = stage(), race = createRace(st, ELECTRIC, EARTH, { aids: true, auto: true }), driver = autopilot(0.9);
  placeCar(race.car, st.startS + 0.4 * (st.finishS - st.startS), 0); passSplits(race);
  const rec = createRecording(race.car);
  for (let tick = 0; race.phase !== 'done' && tick < 40000; tick++) { raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP); record(rec, race); race.events.length = 0; }
  const splits = createReplay(rec).seek(rec.ticks - 1).splits;
  assert.equal(splits.length, 2); assert.ok(Number.isNaN(splits[0])); assert.equal(splits[1], race.result!.splits[1]);
});

test('a replay shows the blows on the bodywork that the car had by each tick, those it began with among them', () => {
  // the car starts with a blow from an earlier stage, and is driven off the road into the forest of north-cut
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: false, auto: false });
  const before: Dent = { x: 0, y: -0.1, z: 2, nx: 0, ny: 0, nz: -1, ax: 0, ay: 1, az: 0, wide: 0.2, share: 0.1 };
  race.car.parts.dents = [before];
  const rec = createRecording(race.car), had = new Map<number, readonly Dent[]>();
  for (let tick = 0; tick < 6000 && race.car.parts.dents.length < 4; tick++) {
    raceStep(race, race.phase === 'run' ? { steer: tick % 240 < 120 ? 0.6 : -0.2, throttle: 1, brake: 0, analog: false } : IDLE, STEP);
    record(rec, race); race.events.length = 0;
    had.set(tick, race.car.parts.dents);
  }
  const last = race.car.parts.dents;
  assert.ok(last.length >= 3, `blows: ${last.length}`);
  const replay = createReplay(rec);
  let changes = 0, was: readonly Dent[] | null = null;
  for (const [tick, dents] of had) {
    replay.seek(tick);
    assert.deepEqual(replay.car.parts.dents, dents, `tick ${tick}`);
    if (replay.car.parts.dents !== was) { changes++; was = replay.car.parts.dents; }
  }
  assert.equal(replay.car.parts.dents[0], before);
  // the same list for the same blows: the picture is pressed again only when they change
  assert.equal(changes, last.length);
});

test('a replay of a car mended after every step (a lab with damage off) shows it whole, though it was hit', () => {
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: false, auto: false, whole: true });
  const rec = createRecording(race.car);
  let hits = 0;
  for (let tick = 0; tick < 6000 && hits < 3; tick++) {
    raceStep(race, race.phase === 'run' ? { steer: tick % 240 < 120 ? 0.6 : -0.2, throttle: 1, brake: 0, analog: false } : IDLE, STEP);
    record(rec, race);
    for (const e of race.events) if (e.type === 'hit' && e.dent) hits++;
    race.events.length = 0;
    assert.equal(race.car.parts.dents.length, 0);
  }
  assert.ok(hits >= 3, `hits that would have hurt it: ${hits}`);
  const replay = createReplay(rec);
  for (let t = 0; t < rec.ticks; t += 7) { replay.seek(t); assert.equal(replay.car.parts.dents.length, 0, `tick ${t}`); }
});

