// The simulation against the reference: the three stages on Earth with the four-wheel-drive car, as
// tools/record.ts recorded them with the functions in record.ts. Every number must be the same, to the last bit.
// The numbers hold on the Node version that recorded the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { STATE_SIZE } from './support.ts';
import { FILE, STATE_NAMES, driveOf, filed, meshesOf, notesOf, paceOf, retryOf, roadOf, runOf, stageOf, worldOf, type Reference, type Row } from './record.ts';

const ref: Reference = JSON.parse(readFileSync(FILE, 'utf8'));

/** Compares row by row, so that a failure names the first row that differs. */
function sameRows(actual: Row[], expected: Row[], what: string): void {
  const got = filed(actual);
  for (let i = 0; i < expected.length; i++) assert.deepEqual(got[i], expected[i], `${what}, row ${i} (it starts with ${expected[i]![0]})`);
  assert.equal(got.length, expected.length, what + ': the number of rows');
}

// ---- the file itself ----

test('the reference holds the three stages and the ticks on which the autopilot finished them', () => {
  assert.deepEqual(ref.stages.map(s => [s.id, s.drive.finishTick]), [['north-cut', 17745], ['frost-line', 16689], ['ridge-road', 21135]]);
});

test('Earth here is Earth in the reference, and a tick is as long', () => {
  assert.equal(EARTH.gravity, ref.environment.gravity);
  assert.equal(EARTH.airDensity, ref.environment.airDensity);
  assert.equal(STEP, 1 / ref.run.ticksPerSecond);
  assert.equal(STATE_SIZE, ref.columns.digestState!.length, 'the state that is hashed has the numbers the reference names');
  assert.deepEqual(ref.columns.digestState, STATE_NAMES);
});

test('every stage has a state for each second of the drive, and a run that hits a post', () => {
  for (const s of ref.stages) {
    const cp = s.drive.checkpoints;
    assert.equal(cp.length, Math.floor(s.drive.finishTick! / ref.run.checkpointEvery) + 1, s.id);
    cp.forEach((row, i) => {
      assert.equal(row[0], i * ref.run.checkpointEvery, s.id);
      assert.equal(row.length, ref.columns.checkpoints!.length, s.id);
      assert.ok(row.every(Number.isFinite), s.id);
    });
    assert.equal(s.drive.end[0], s.drive.finishTick, s.id);
    assert.equal(s.notes.at(-1)![1], 'finish', s.id);
    assert.ok(s.runs.find(r => r.name === 'post')!.events.some(e => e[1] === 'hit' && !e[3]), s.id);
  }
});

test('this Node is the major version that recorded the reference', () => {
  assert.equal(process.version.split('.')[0], ref.source.node.split('.')[0]);
});

// ---- the simulation ----

for (const r of ref.stages) {
  test(`${r.id}: the road is the same`, () => {
    const got = roadOf(stageOf(r.id), paceOf(r.id));
    sameRows(got.road, r.stage.road, 'road samples');
    assert.deepEqual(filed(got), r.stage, 'position, width and reference speed');
  });

  test(`${r.id}: the pacenotes are the same`, () => {
    sameRows(notesOf(stageOf(r.id)), r.notes, 'pacenotes');
    assert.equal(worldOf(stageOf(r.id)).notes, r.world.notes, 'every field of every note');
  });

  test(`${r.id}: the land and the scenery are the same`, () => {
    const got = filed(worldOf(stageOf(r.id)));
    sameRows(got.crests, r.world.crests, 'crests');
    sameRows(got.grid.ground, r.world.grid.ground, 'the ground 30 m right of the road');
    sameRows(got.gates, r.world.gates, 'gates');
    for (const key of Object.keys(r.world) as (keyof typeof got)[]) assert.deepEqual(got[key], r.world[key], key);
  });

  test(`${r.id}: the autopilot's drive is the same, tick for tick`, () => {
    const got = driveOf(stageOf(r.id), paceOf(r.id));
    sameRows(got.checkpoints, r.drive.checkpoints, 'the car each second');      // first, because it says where a difference starts
    sameRows(got.events, r.drive.events, 'shifts and hits');
    assert.equal(got.finishTick, r.drive.finishTick, 'the finish tick');
    assert.deepEqual(filed(got.end), r.drive.end, 'the car at the finish');
    assert.equal(got.digest, r.drive.digest, 'the whole state of the car and its wheels after every tick');
  });

  test(`${r.id}: the meshes of the land, the road and the gates are the same`, () => {
    const got = meshesOf(stageOf(r.id));
    for (const key of ['terrain', 'road', 'gates'] as const) assert.deepEqual(got[key], r.meshes[key], key);
  });

  for (const run of r.runs) test(`${r.id}: the run "${run.name}" is the same, tick for tick`, () => {
    const got = runOf(stageOf(r.id), run);
    sameRows(got.checkpoints, run.checkpoints, 'the car every ' + run.checkpointEvery + ' ticks');
    sameRows(got.events, run.events, 'shifts and hits');
    assert.equal(got.digest, run.digest, 'the whole state of the car and its wheels after every tick');
  });
}

test('a seed whose first layout crosses itself gives the road of the second try', () => {
  const got = retryOf();
  assert.notEqual(ref.retry.layoutSeed, ref.retry.seed * 1000, 'the reference did need a second try');
  assert.deepEqual(got, ref.retry);
});
