// The race rules against the reference: whole races, as tools/record.ts recorded them with raceOf in record.ts.
// The car and the race must be the same after every tick, to the last bit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EARTH, MOON, TITAN } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { CALL_TIMING, COUNTDOWN, OFF_ROAD, RESET_PENALTY, createRace, passSplits, raceProgress, raceReset, raceShift, raceStep, raceTime, type RaceEvent } from '../src/game/race.ts';
import { ELECTRIC, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { autoDrive, placeCar } from '../src/sim/physics.ts';
import { DS, STAGES, sprintOf } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { FILE, raceOf, stageOf, standingRows, type Reference, type Row } from './record.ts';

const ref: Reference = JSON.parse(readFileSync(FILE, 'utf8'));
const stage = stageOf;

function sameRows(actual: Row[], expected: Row[], what: string): void {
  for (let i = 0; i < expected.length; i++) assert.deepEqual(actual[i], expected[i], `${what}, row ${i} (it starts with ${expected[i]![0]})`);
  assert.equal(actual.length, expected.length, what + ': the number of rows');
}

for (const r of ref.stages) for (const run of r.races) test(`${r.id}: the race "${run.name}" is the same, tick for tick`, () => {
  const { race, ref: got } = raceOf(stage(r.id), run);
  sameRows(got.checkpoints, run.checkpoints, 'the race every ' + run.checkpointEvery + ' ticks');      // first, because it says where a difference starts
  sameRows(got.events, run.events, 'what happened');
  assert.deepEqual([got.goTick, got.finishTick, got.doneTick], [run.goTick, run.finishTick, run.doneTick], 'the ticks of GO, the finish and the result');
  assert.deepEqual({ time: race.time, penalty: race.penalty, splits: race.splits }, { time: run.time, penalty: run.penalty, splits: run.splits });
  assert.deepEqual(standingRows(race.result!.standings), run.standings, 'the standings');
  assert.equal(got.digest, run.digest, 'the car and the race after every tick');
  // a penalty is in a split, in the result and in the driver's place in the standings, once
  assert.equal(race.result!.time, run.time + run.penalty);
  assert.equal(raceTime(race), race.result!.time);
  assert.equal(race.result!.standings.find(s => s.you)!.time, race.result!.time);
  assert.equal(race.phase, 'done');
});

test('the reference has a race with every kind of reset, both warnings and shifts by hand', () => {
  const run = ref.stages.find(s => s.id === 'north-cut')!.races.find(x => x.name === 'trouble')!;
  assert.deepEqual(run.events.filter(e => e[1] === 'reset').map(e => e[2]), ['driver', 'off-road', 'rolled']);
  assert.equal(run.penalty, 3 * RESET_PENALTY);
  for (const type of ['wrong-way', 'stuck', 'shift', 'split', 'note', 'hit']) assert.ok(run.events.some(e => e[1] === type), type);
  for (const s of run.splits) assert.ok(s > run.penalty, 'a split has the penalties in it');
});

// ---- the rules by themselves ----

test('before GO the car is held, a reset is refused, and the countdown calls 3, 2, 1', () => {
  const race = createRace(stage('north-cut'), RALLY_CAR, EARTH, { aids: true, auto: true }), s0 = race.car.s, events: RaceEvent[] = [];
  let ticks = 0;
  while (race.phase === 'countdown') {
    assert.equal(raceReset(race), false);
    assert.equal(raceShift(race, 1), false, 'with the automatic gearbox there is no shift by hand');
    raceStep(race, { steer: 1, throttle: 1, brake: 1 }, STEP); ticks++;
    assert.ok(race.car.steer === 0 && race.car.brake === 0 && race.car.throttle > 0, 'only the throttle is taken');
    events.push(...race.events); race.events.length = 0;
  }
  assert.ok(Math.abs(ticks * STEP - COUNTDOWN) < STEP, 'GO comes after the countdown');
  assert.deepEqual(events.filter(e => e.type === 'count' || e.type === 'go').map(e => e.type === 'count' ? e.n : 'go'), [3, 2, 1, 'go']);
  assert.ok(Math.abs(race.car.s - s0) < 0.05 && race.car.speed < 0.05, 'the car did not move');
  assert.equal(race.time, 0);
  assert.ok(raceProgress(race) < 0);
});

test('a reset by the driver puts the car back on the road, standing, and costs the penalty', () => {
  const race = createRace(stage('north-cut'), RALLY_CAR, EARTH, { aids: true, auto: true });
  while (race.phase === 'countdown') raceStep(race, { steer: 0, throttle: 0, brake: 0 }, STEP);
  for (let i = 0; i < 300 && Math.abs(race.car.d) < 6; i++) raceStep(race, { steer: 0.4, throttle: 1, brake: 0, analog: true }, STEP);      // off to the right, 6 m
  const s = race.car.s, t = raceTime(race);
  assert.ok(Math.abs(race.car.d) > 3, 'the car left the road (' + race.car.d + ')');
  race.events.length = 0;
  assert.equal(raceReset(race), true);
  assert.deepEqual(race.events, [{ type: 'reset', why: 'driver' }]);
  assert.equal(race.car.d, 0);
  assert.deepEqual(race.car.vel, [0, 0, 0], 'it stands');
  assert.ok(Math.abs(race.car.s - (s - 2)) < 1e-9, 'two metres back along the road');
  assert.equal(raceTime(race), t + RESET_PENALTY);
});

test('a car that backs straight off the start of the road is put back once it is OFF_ROAD from the road, as beside it', () => {
  const st = stage('north-cut'), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true });
  // the nearest of the road's samples, found by looking at every one
  const fromRoad = (): number => { let m = Infinity; for (let i = 0; i < st.n; i++) m = Math.min(m, Math.hypot(race.car.pos[0] - st.px[i]!, race.car.pos[2] - st.pz[i]!)); return m; };
  while (race.phase === 'countdown') raceStep(race, { steer: 0, throttle: 0, brake: 0 }, STEP);
  let last = 0, most = 0, at = -1;
  for (let i = 0; i < 60 * 30 && at < 0; i++) {
    last = fromRoad(); most = Math.max(most, Math.abs(race.car.d));
    raceStep(race, { steer: 0, throttle: 0, brake: 1, analog: true }, STEP);      // the brake held: it backs
    if (race.events.some(e => e.type === 'reset')) at = i;
    race.events.length = 0;
  }
  assert.ok(at >= 0, 'it was put back');
  assert.ok(most < OFF_ROAD / 2, 'across the road it stayed near it (' + most.toFixed(1) + ' m), which alone puts no car back');
  assert.ok(last > OFF_ROAD - 1 && last < OFF_ROAD + 1, 'the tick before, it was ' + last.toFixed(2) + ' m from the road');
  assert.ok(race.car.s > 0 && Math.abs(race.car.d) < 1e-9, 'back on the road');
});

test('a car placed past a split before GO says no split for it, and the next one in its time', () => {
  const st = stage('north-cut'), r = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), len = st.finishS - st.startS;
  placeCar(r.car, st.startS + 0.4 * len, 0); passSplits(r);
  assert.equal(r.splits.length, 1); assert.ok(Number.isNaN(r.splits[0]));
  const said: RaceEvent[] = [];
  for (let i = 0; i < 60 * 600 && r.phase !== 'done' && r.splits.length < 2; i++) { raceStep(r, r.phase === 'run' ? autoDrive(r.car, r.pace, 0.9) : { steer: 0, throttle: 0, brake: 0 }, STEP); said.push(...r.events); r.events.length = 0; }
  const splits = said.filter(e => e.type === 'split');
  assert.deepEqual(splits.map(e => e.type === 'split' && e.index), [2]);
  assert.ok(splits[0]!.type === 'split' && splits[0]!.time > 1, 'the second split in the time the car took to it');
});

/** Where the pace begins to brake for what is at `s`, m: written again from race.ts's words, the last place before it from
 *  which the pace's speeds only fall. */
const brakingFor = (vref: Float32Array, s: number): number => {
  let i = Math.min(vref.length - 1, Math.max(0, Math.round(s / DS)));
  for (; i > 0; i--) if (!(vref[i - 1]! > vref[i]!)) break;
  return i * DS;
};
test('the calls come as early as the driver asks: each note within the lead times its factor, or the braking for it within 1.5 s, called in the tick it came within it', () => {
  // on Earth, and on the Moon on a course made for Earth, where the braking is long and the lead grows against the
  // speeds its gravity allows (since 2026-12-17, as on the roads laid for a world)
  for (const [k, world, v] of [[CALL_TIMING[-1]!, EARTH, RALLY_CAR], [CALL_TIMING[1]!, EARTH, RALLY_CAR], [1, MOON, setUpFor(ELECTRIC, MOON.gravity)]] as const) {
    const race = createRace(world === EARTH ? stage('north-cut') : generateStage(STAGES[0]!, world.land), v, world, { aids: true, auto: true }), vref = race.pace.vref;
    race.callAt = k;
    // the rule at a place and a speed: within the lead, or the pace's braking for it within 1.5 s at that speed
    const lead = (speed: number, scale: number): number => Math.min(175, Math.max(45, speed / Math.min(1, scale) * 3.3 + 28)) * k;
    const due = (n: { s: number }, at: number, speed: number, scale: number, by = 0): boolean => n.s - at < lead(speed, scale) - by || brakingFor(vref, n.s) - at < 1.5 * speed * k - by;
    let calls = 0, early = 0, far = 0, was = -Infinity;      // early: called for the braking; far: beyond Earth's lead
    for (let i = 0; i < (world === MOON ? 240 : 90) / STEP && race.phase !== 'done'; i++) {
      const before = race.car.s, vBefore = race.car.speed, scaleBefore = race.car.speedScale;
      raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 0.9) : { steer: 0, throttle: 0.4, brake: 0 }, STEP);
      for (const e of race.events) if (e.type === 'note') {
        // due now, and not a tick before (at the start of the run, notes already due are called at once)
        const c = race.car, what = `${world.id} ${k}: ${e.note.spoken} called ${(e.note.s - c.s).toFixed(1)} m ahead`;
        assert.ok(due(e.note, c.s, c.speed, c.speedScale), what);
        if (was > 0) assert.ok(!due(e.note, before, vBefore, scaleBefore, 2), what + ', late');
        if (!(e.note.s - c.s < lead(c.speed, c.speedScale))) early++;
        if (!(e.note.s - c.s < lead(c.speed, 1))) far++;
        calls++;
      }
      if (race.phase === 'run') was = race.time;
      race.events.length = 0;
    }
    assert.ok(calls > 10, `${world.id} ${k}: ${calls} calls`);
    // with the calls late, some come for the braking before they are within the lead (4 of 15 on NORTH CUT); and on
    // the Moon, all of them further ahead than Earth's lead at that speed would have them
    if (k < 1) assert.ok(early >= 2, `${early} of ${calls} called for the braking`);
    if (world === MOON) assert.ok(far > calls / 2, `${far} of ${calls} further than Earth's lead`);
  }
  assert.equal(CALL_TIMING[0], 1, 'normal is the lead as it was, which the reference holds');
});

test('on the courses made for Earth, on the Moon and on Titan, each corner is called a second at least before the pace brakes for it', () => {
  // (until 2026-12-17 the calls there came as on Earth: 3 to 12 corners a stage less than a second before the pace began to
  // brake for them, some as it began)
  for (const [id, world] of [['north-cut', MOON], ['frost-line', TITAN]] as const) {
    const def = STAGES.find(d => d.id === id)!, st = generateStage(sprintOf(def), world.land), race = createRace(st, setUpFor(ELECTRIC, world.gravity), world, { aids: true, auto: true });
    const vref = race.pace.vref, at = new Map<number, number>();
    for (let i = 0; i < 400 / STEP && race.phase !== 'done'; i++) {
      raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 0.9) : { steer: 0, throttle: 0, brake: 0 }, STEP);
      for (const e of race.events) if (e.type === 'note' && !at.has(e.note.s)) at.set(e.note.s, race.car.s);
      race.events.length = 0;
    }
    assert.ok(race.result, `${id} on ${world.id}: driven to the finish`);
    let braked = 0;
    for (const n of race.notes) {
      if (n.kind !== 'turn' || n.s < st.startS + 300) continue;      // (near the start the car is not yet at the pace)
      const b = brakingFor(vref, n.s);
      if (vref[Math.round(b / DS)]! - vref[Math.round(n.s / DS)]! < 1) continue;      // the pace does not brake for it
      let t = 0; for (let x = at.get(n.s)!; x < b; x += DS) t += DS / vref[Math.round(x / DS)]!;
      braked++; assert.ok(at.has(n.s), `${id} on ${world.id}: ${n.text} at ${n.s.toFixed(0)} m, never called`); assert.ok(t > 1, `${id} on ${world.id}: ${n.text} at ${n.s.toFixed(0)} m, ${t.toFixed(2)} s before`);
    }
    assert.ok(braked >= 6, `${id} on ${world.id}: ${braked} corners braked for`);      // (11 and 7)
  }
});

test('a car that stops within the run-off is held there, as when parked, and does not back off up the road', () => {
  // it crosses the line at a walk, so the run-off's brake stops it well within RUN_OFF; a brake held at a standstill
  // would put the automatic gearbox into reverse, and the run-off's brake would drive it backwards
  const st = stage('north-cut'), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true });
  const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  while (race.phase === 'countdown') raceStep(race, idle, STEP);
  placeCar(race.car, st.finishS - 4, 0);
  for (let t = 0; race.phase === 'run' && t < 2000; t++) raceStep(race, { ...autoDrive(race.car, race.pace, 0.5), throttle: race.car.speed < 3 ? 0.4 : 0, brake: 0 }, STEP);
  assert.equal(race.phase, 'finish');
  let most = race.car.s; const gears = new Set<number>();
  for (let t = 0; t < 10 / STEP; t++) { raceStep(race, idle, STEP); race.events.length = 0; most = Math.max(most, race.car.s); gears.add(race.car.gear); }
  assert.equal(race.phase, 'done');
  assert.ok(!gears.has(-1), 'never in reverse');
  assert.ok(race.car.hold && race.car.s > st.finishS && most - race.car.s < 0.05, `held ${(race.car.s - st.finishS).toFixed(2)} m past the line, ${(most - race.car.s).toFixed(3)} m back from the furthest`);
});
