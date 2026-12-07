// The reference the port of the simulation must reproduce: Loose Gravel's three stages, driven on Earth by its
// own autopilot. tools/bake-reference.mjs wrote the file. Its numbers hold on the Node version that baked it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';

interface Reference {
  source: { node: string };
  environment: { gravity: number; airDensity: number };
  run: { ticksPerSecond: number; checkpointEvery: number };
  columns: { checkpoints: string[] };
  stages: { id: string; notes: [s: number, spoken: string][]; drive: { finishTick: number; end: number[]; checkpoints: number[][] } }[];
}
const ref: Reference = JSON.parse(readFileSync(new URL('./fixtures/loose-gravel-earth.json', import.meta.url), 'utf8'));

test('the reference holds the three stages and the ticks on which the autopilot finished them', () => {
  assert.deepEqual(ref.stages.map(s => [s.id, s.drive.finishTick]), [['north-cut', 17830], ['frost-line', 16852], ['ridge-road', 21280]]);
});

test('Earth here is Earth in the reference, and a tick is as long', () => {
  assert.equal(EARTH.gravity, ref.environment.gravity);
  assert.equal(EARTH.airDensity, ref.environment.airDensity);
  assert.equal(STEP, 1 / ref.run.ticksPerSecond);
});

test('every stage has a state for each second of the drive, and its pacenotes in road order', () => {
  for (const s of ref.stages) {
    const cp = s.drive.checkpoints;
    assert.equal(cp.length, Math.floor(s.drive.finishTick / ref.run.checkpointEvery) + 1, s.id);
    cp.forEach((row, i) => {
      assert.equal(row[0], i * ref.run.checkpointEvery, s.id);
      assert.equal(row.length, ref.columns.checkpoints.length, s.id);
      assert.ok(row.every(Number.isFinite), s.id);
    });
    assert.equal(s.drive.end[0], s.drive.finishTick, s.id);
    assert.ok(s.notes.every((n, i) => i === 0 || n[0] >= s.notes[i - 1]![0]), s.id);
    assert.equal(s.notes.at(-1)![1], 'finish', s.id);
  }
});

test('this Node is the major version that baked the reference', () => {
  assert.equal(process.version.split('.')[0], ref.source.node.split('.')[0]);
});

test.todo('the simulation here drives each stage through every state in the reference: port the stage generator, the car and the autopilot first');
