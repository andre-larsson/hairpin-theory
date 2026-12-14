// The frame meter (src/ui/frames.ts): its figures against frames whose times are written out here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_GAP, FRAME_WINDOW, createFrameMeter, frameText } from '../src/ui/frames.ts';

const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a}, ${b} wanted`);

test('at 60 frames a second, every one drawn: 60 FPS, 16.7 ms each, after half a second', () => {
  const m = createFrameMeter();
  // frame k at k/60 s; the window is whole at the 30th frame after the first, at 500 ms
  for (let k = 0; k < 30; k++) { m.frame(k * 1000 / 60, 3, true); assert.equal(m.stats(), null, `nothing before the window is whole (frame ${k})`); }
  m.frame(30 * 1000 / 60, 3, true);
  const s = m.stats()!;
  near(s.fps, 60, 'frames a second'); near(s.mean, 1000 / 60, 'a frame'); near(s.worst, 1000 / 60, 'the longest');
  near(s.work, 3, 'work'); near(s.workWorst, 3, 'the most work'); near(s.drawn, 60, 'drawn');
  assert.equal(frameText(s), '60 FPS · 16.7 ms, at most 16.7 · work 3.0 ms, at most 3.0 · drawn 60');
  assert.equal(frameText(null), '… FPS');
  assert.equal(FRAME_WINDOW, 500);
});

test('a frame of 50 ms among frames of 16 ms is the longest, and the rate is the frames over the time they took', () => {
  const m = createFrameMeter();
  // after the first frame: ten of 16 ms (160), one of 50 (210), then 16 ms each until 500 ms have gone: 19 more, to
  // 514 ms, in 30 frames; every other frame drawn, from the first counted, and the work 2 ms, 9 ms in the long one
  const gaps = [...Array(10).fill(16), 50, ...Array(19).fill(16)] as number[];
  let t = 1000; m.frame(t, 0, true);
  gaps.forEach((g, i) => { t += g; m.frame(t, g === 50 ? 9 : 2, i % 2 === 0); if (i < gaps.length - 1) assert.equal(m.stats(), null); });
  const s = m.stats()!;
  near(s.fps, 30 * 1000 / 514, 'frames a second'); near(s.mean, 514 / 30, 'a frame'); near(s.worst, 50, 'the longest');
  near(s.work, (29 * 2 + 9) / 30, 'work'); near(s.workWorst, 9, 'the most work'); near(s.drawn, 15 * 1000 / 514, 'drawn');
  // the next window starts where this one ended: its figures are of its own frames only
  for (let k = 1; k <= 25; k++) m.frame(t + k * 20, 1, false);
  const n = m.stats()!;
  near(n.fps, 50, 'the next window'); near(n.worst, 20, 'its longest'); near(n.drawn, 0, 'none drawn'); near(n.workWorst, 1, 'its most work');
});

test('after a pause (a tab in the background) the window starts again, and the pause is no frame', () => {
  const m = createFrameMeter();
  for (let k = 0; k <= 30; k++) m.frame(k * 1000 / 60, 1, true);
  const before = m.stats()!;
  // a gap of FRAME_GAP: shown figures stay as they were until a window after it is whole
  let t = 500 + FRAME_GAP; m.frame(t, 1, true);
  assert.equal(m.stats(), before);
  for (let k = 1; k <= 25; k++) { t += 20; m.frame(t, 1, true); }
  const after = m.stats()!;
  near(after.worst, 20, 'the longest frame after the pause'); near(after.fps, 50, 'frames a second');
  // a gap just under it is a frame
  const g = createFrameMeter();
  g.frame(0, 1, true); g.frame(FRAME_GAP - 1, 1, true);
  near(g.stats()!.worst, FRAME_GAP - 1, 'a long frame');
});
