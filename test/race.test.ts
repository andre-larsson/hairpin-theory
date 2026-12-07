// The race rules against the reference: whole races under Loose Gravel's own rules, as tools/bake-race.mjs
// recorded them from its 12-main.js. The car and the race must be the same after every tick, to the last bit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { COUNTDOWN, RESET_PENALTY, createRace, raceProgress, raceReset, raceShift, raceStep, raceTime, type Race, type RaceEvent } from '../src/game/race.ts';
import { qFromHeading } from '../src/sim/util.ts';
import { STAGES, roadAt, type Stage } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { autoDrive, placeCar, type Input } from '../src/sim/physics.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { fullState } from './support.ts';

type Row = (number | string | null)[];
interface RefRace {
  name: string; options: { aids: boolean; auto: boolean }; skill: number; ticks: number; checkpointEvery: number;
  actions: Row[]; goTick: number; finishTick: number; doneTick: number;
  time: number; penalty: number; splits: number[]; standings: [name: string, time: number][];
  events: Row[]; checkpoints: Row[]; digest: string;
}
const ref: { stages: { id: string; races: RefRace[] }[] } = JSON.parse(readFileSync(new URL('./fixtures/loose-gravel-earth.json', import.meta.url), 'utf8'));

const PHASE = { countdown: 0, run: 1, finish: 2, done: 3 };
/** The numbers of the race, in the order of columns.raceState in the reference. */
const raceState = (r: Race): number[] => [PHASE[r.phase], r.count, r.time, r.penalty, r.noteI, r.splits.length, r.flipT, r.idleT, r.wrongT, r.finishT, ...r.called.map(n => r.st.notes.indexOf(n))];
const eventRow = (t: number, e: RaceEvent): Row =>
  e.type === 'count' ? [t, 'count', e.n] : e.type === 'note' ? [t, 'note', e.note.spoken] : e.type === 'hit' ? [t, 'hit', e.v] : e.type === 'reset' ? [t, 'reset', e.why]
    : e.type === 'split' ? [t, 'split', e.index, e.time] : e.type === 'finish' ? [t, 'finish', e.time] : [t, e.type];
function sameRows(actual: Row[], expected: Row[], what: string): void {
  for (let i = 0; i < expected.length; i++) assert.deepEqual(actual[i], expected[i], `${what}, row ${i} (it starts with ${expected[i]![0]})`);
  assert.equal(actual.length, expected.length, what + ': the number of rows');
}

const built = new Map<string, Stage>();
function stage(id: string): Stage {
  let st = built.get(id);
  if (!st) { st = generateStage(STAGES.find(d => d.id === id)!); built.set(id, st); }
  return st;
}

/** Runs a race of the reference here: the same actions before the same ticks. */
function replay(st: Stage, run: RefRace): { race: Race; events: Row[]; checkpoints: Row[]; digest: string; goTick: number; finishTick: number; doneTick: number } {
  const race = createRace(st, RALLY_CAR, EARTH, run.options), car = race.car;
  let keys = [0, 0, 0, 0, 0];      // up, down, left, right, space
  const fromKeys = (): Input => ({ steer: keys[3]! - keys[2]!, throttle: keys[0]!, brake: keys[1]!, handbrake: !!keys[4], analog: false });
  const act = (a: Row): void => {
    const heading = (): number => { const q = roadAt(st, car.s); return Math.atan2(q.tx, -q.tz); };
    if (a[1] === 'keys') keys = a.slice(2) as number[];
    else if (a[1] === 'key') { if (a[2] === 'KeyR') raceReset(race); else raceShift(race, a[2] === 'KeyE' ? 1 : -1); }
    else if (a[1] === 'place') placeCar(car, a[2] as number, a[3] as number);
    else if (a[1] === 'roof') { car.q = qFromHeading(heading(), [0, -1, 0]); car.pos[1] += 1.2; }
    else if (a[1] === 'turn') car.q = qFromHeading(heading() + (a[2] as number), [0, 1, 0]);
    else assert.fail('no such action: ' + a[1]);
  };
  const h = createHash('sha256'), update = (): void => { h.update(fullState(car)); h.update(new Uint8Array(Float64Array.from(raceState(race)).buffer)); };
  const row = (t: number): Row => [t, ...raceState(race).slice(0, 10), car.s, car.d, car.speed, car.gear];
  update();
  const events: Row[] = [], checkpoints = [row(0)], todo = run.actions.slice();
  let wrong = false, stuck = false, goTick = 0, finishTick = 0, doneTick = 0;
  for (let t = 1; t <= run.ticks; t++) {
    while (todo.length && todo[0]![0] === t) act(todo.shift()!);
    // the autopilot drives the race itself; before GO, and with no autopilot, the keys do
    raceStep(race, run.skill && race.phase === 'run' ? autoDrive(car, race.pace, run.skill) : fromKeys(), STEP);
    for (const e of race.events) {
      events.push(eventRow(t, e));
      if (e.type === 'go') goTick = t; else if (e.type === 'finish') finishTick = t; else if (e.type === 'done') doneTick = t;
    }
    race.events.length = 0;
    if (race.wrongWay !== wrong) { wrong = race.wrongWay; events.push([t, 'wrong-way', wrong ? 1 : 0]); }
    if (race.stuck !== stuck) { stuck = race.stuck; events.push([t, 'stuck', stuck ? 1 : 0]); }
    update();
    if (t % run.checkpointEvery === 0) checkpoints.push(row(t));
  }
  return { race, events, checkpoints, digest: h.digest('hex'), goTick, finishTick, doneTick };
}

for (const r of ref.stages) for (const run of r.races) test(`${r.id}: the race "${run.name}" is the same, tick for tick`, () => {
  const got = replay(stage(r.id), run), race = got.race;
  sameRows(got.checkpoints, run.checkpoints, 'the race every ' + run.checkpointEvery + ' ticks');      // first, because it says where a difference starts
  sameRows(got.events, run.events, 'what happened');
  assert.deepEqual([got.goTick, got.finishTick, got.doneTick], [run.goTick, run.finishTick, run.doneTick], 'the ticks of GO, the finish and the result');
  assert.deepEqual({ time: race.time, penalty: race.penalty, splits: race.splits }, { time: run.time, penalty: run.penalty, splits: run.splits });
  assert.deepEqual(race.result!.standings.map(s => [s.name, s.time]), run.standings, 'the standings');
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
  for (let i = 0; i < 300; i++) raceStep(race, { steer: 0.4, throttle: 1, brake: 0, analog: true }, STEP);      // off to the right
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
