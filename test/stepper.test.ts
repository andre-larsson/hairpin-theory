import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStepper, STEP } from '../src/game/stepper.ts';

const run = (frames: number[]): number[] => {
  const s = createStepper();
  return frames.map(f => s.advance(f, dt => assert.equal(dt, STEP)));
};

test('a frame of one step runs one tick', () => {
  assert.deepEqual(run([STEP, STEP, STEP]), [1, 1, 1]);
});

test('half frames run a tick every second frame', () => {
  assert.deepEqual(run([STEP / 2, STEP / 2, STEP / 2, STEP / 2]), [0, 1, 0, 1]);
});

test('a long frame runs five ticks and drops the rest', () => {
  assert.deepEqual(run([10, STEP / 2, STEP / 2]), [5, 0, 1]);
});

test('the first frame of a page, with no time to measure from, does no harm', () => {
  assert.deepEqual(run([NaN, STEP]), [0, 1]);
});
