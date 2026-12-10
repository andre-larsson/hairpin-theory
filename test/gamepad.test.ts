// The gamepad, read as the page reads it: from what navigator.getGamepads() gives, here a pad made up for the test.
// Not tried on a real gamepad yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUTTONS, CURVE, DEAD_ZONE, createPad, padInput, type Button, type PadLike } from '../src/input/pad.ts';

/** A pad with the standard mapping: the stick at x, and these buttons down (a trigger at the value given). */
function pad(x: number, down: Partial<Record<Button, number>> = {}, connected = true): PadLike {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  for (const [b, v] of Object.entries(down) as [Button, number][]) buttons[BUTTONS[b]] = { pressed: v > 0.5, value: v };
  return { axes: [x, 0, 0, 0], buttons, connected };
}

test('a pad that is not touched gives nothing, so that the keys drive', () => {
  assert.equal(padInput(pad(0)), null);
  assert.equal(padInput(pad(DEAD_ZONE * 0.9)), null, 'inside the dead zone the stick does nothing');
  assert.equal(padInput(pad(0, { rt: 0.03, lt: 0.04 })), null, 'a trigger that rests a little above zero is not pressed');
});

test('the stick steers, with fine steering near the middle; the triggers are the pedals; A is the handbrake', () => {
  assert.deepEqual(padInput(pad(1)), { steer: 1, throttle: 0, brake: 0, handbrake: false, analog: true });
  assert.equal(padInput(pad(-1))!.steer, -1);
  const half = padInput(pad(0.55))!.steer;
  assert.ok(Math.abs(half - 0.5 ** 1.6) < 1e-12, 'half way past the dead zone: ' + half);
  assert.ok(padInput(pad(0.12))!.steer < 0.01, 'just past the dead zone, a very little');
  assert.deepEqual(padInput(pad(0, { rt: 0.7, lt: 0.2 })), { steer: 0, throttle: 0.7, brake: 0.2, handbrake: false, analog: true });
  assert.equal(padInput(pad(0, { a: 1 }))!.handbrake, true);
});

test('a button counts once when it goes down, and again only after it comes up', () => {
  const p = createPad();
  assert.deepEqual(p.poll([null, pad(0, { start: 1 })]).pressed, ['start'], 'the first pad that is connected');
  assert.deepEqual(p.poll([pad(0, { start: 1 })]).pressed, [], 'held');
  assert.deepEqual(p.poll([pad(0, { start: 1, rb: 1 })]).pressed, ['rb']);
  assert.deepEqual(p.poll([pad(0)]).pressed, []);
  assert.deepEqual(p.poll([pad(0, { start: 1 })]).pressed, ['start'], 'down again');
  assert.deepEqual(p.poll([pad(0, { start: 1 }, false)]), { input: null, pressed: [], look: null, stick: null }, 'a pad that is not connected is not read');
  assert.deepEqual(p.poll([]), { input: null, pressed: [], look: null, stick: null }, 'no pad');
  assert.equal(p.poll([pad(0, { rt: 1 })]).input!.throttle, 1);
});

test('the stick\'s curve as an option: 1 is a straight line past the dead zone, from 0 at its edge to 1 at the end', () => {
  for (const x of [0.12, 0.3, 0.55, 0.8, 1]) {
    const line = (x - DEAD_ZONE) / (1 - DEAD_ZONE);
    assert.ok(Math.abs(padInput(pad(x), 1)!.steer - line) < 1e-12, `at ${x}`);
    assert.ok(Math.abs(padInput(pad(-x), 2)!.steer + line ** 2) < 1e-12, `at −${x}, the curve 2`);
    assert.equal(padInput(pad(x), CURVE)!.steer, padInput(pad(x))!.steer, 'the curve as built');
  }
  assert.ok(Math.abs(createPad(1).poll([pad(0.55)]).input!.steer - 0.5) < 1e-12, 'the page\'s pad steers with its curve');
});
