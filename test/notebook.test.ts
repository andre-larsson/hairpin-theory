// The driving school's notebook (src/game/notebook.ts): what is kept of each variation of a chapter, under the best
// times' version; a run's speed along the strip as it is driven; and its chart, against the arithmetic written out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPEEDS_HIGH, TRACE_STEP, createNotebook, createTrace, speedDrawing } from '../src/game/notebook.ts';
import { BEST_VERSION, type Store } from '../src/game/best.ts';

const memory = (): Store & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return { kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
};

test('the notebook keeps the shortest stop, the speeds of the best run, and the last answer, under the best times\' version, and reads them back', () => {
  const st = memory(), n = createNotebook(st);
  assert.deepEqual(n.page('box-moon'), {});
  n.stop('box-moon', 48.2); n.stop('box-moon', 51); n.stop('box-moon', 46.9); n.stop('box-moon', NaN); n.stop('box-moon', -1);
  n.trace('box-moon', [0, 10, 20]); n.trace('box-moon', [0, 12, 24, 30]); n.trace('box-moon', []);
  n.guess('box-moon', 0, false); n.guess('box-moon', 2, true);
  // a question skipped keeps nothing: it is asked again
  n.guess('box-moon', -1, false); n.guess('loose', -1, false);
  assert.deepEqual(n.page('box-moon'), { stop: 46.9, trace: [0, 12, 24, 30], answer: { pick: 2, right: true } }); assert.deepEqual(n.page('loose'), {});
  assert.deepEqual([...st.kept.keys()], [`hairpin-theory/notebook/${BEST_VERSION}`]);
  // a later visit reads it back; another lesson's page is its own
  const again = createNotebook(st);
  assert.deepEqual(again.page('box-moon'), { stop: 46.9, trace: [0, 12, 24, 30], answer: { pick: 2, right: true } }); assert.deepEqual(again.page('loose'), {});
  // what is not as a page has it is left out; a store that cannot be read, or refuses, is let be
  // (and a guess kept before the answers were distances, the place of an answer in words, is not read)
  const odd = memory(); odd.setItem(`hairpin-theory/notebook/${BEST_VERSION}`, JSON.stringify({ a: { stop: 'far', trace: [1, 'x'], answer: { pick: 1.5, right: true } }, b: { stop: 9, answer: { pick: 1, right: false } }, c: { stop: 4, guess: { pick: 2, right: true } }, d: { answer: { pick: -1, right: false } } }));
  assert.deepEqual(createNotebook(odd).page('a'), {}); assert.deepEqual(createNotebook(odd).page('b'), { stop: 9, answer: { pick: 1, right: false } });
  assert.deepEqual(createNotebook(odd).page('c'), { stop: 4 }); assert.deepEqual(createNotebook(odd).page('d'), {});
  const broken = memory(); broken.setItem(`hairpin-theory/notebook/${BEST_VERSION}`, '{');
  assert.deepEqual(createNotebook(broken).page('a'), {});
  const refuses: Store = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } }, held = createNotebook(refuses);
  held.stop('x', 5); assert.deepEqual(held.page('x'), { stop: 5 });
  const none = createNotebook(null); none.guess('x', 1, true); assert.deepEqual(none.page('x'), { answer: { pick: 1, right: true } });
});

test('a pass with the guide or a look on is kept by the lesson\'s key, and read back; one by another key is not this one\'s', () => {
  const st = memory(), n = createNotebook(st);
  n.pass('launch', 'school:launch'); n.pass('launch', ''); n.stop('launch', 30);
  assert.deepEqual(n.page('launch'), { passed: 'school:launch', stop: 30 });
  // a lesson made another task (its edition) is passed under another key: the page says which it was
  n.pass('box-moon', 'school:box-moon@2');
  assert.deepEqual(createNotebook(st).page('box-moon'), { passed: 'school:box-moon@2' });
  const odd = memory(); odd.setItem(`hairpin-theory/notebook/${BEST_VERSION}`, JSON.stringify({ a: { passed: 3 }, b: { passed: '' }, c: { passed: 'school:c' } }));
  assert.deepEqual(createNotebook(odd).page('a'), {}); assert.deepEqual(createNotebook(odd).page('b'), {}); assert.deepEqual(createNotebook(odd).page('c'), { passed: 'school:c' });
});

test('a run\'s speeds along the strip: one every 5 m from the start line, the first tick at or past each', () => {
  const t = createTrace();
  // a car from 4.5 m behind the start line at 2 m a tick: at -4.5, -2.5 … nothing before the line
  for (let s = -4.5, v = 0; s < 21; s += 2, v += 1) t.step(s, v);
  // the ticks at -0.5, 1.5, 3.5, 5.5 … 19.5: 0 m is first passed at 1.5 m (v 3), 5 m at 5.5 (v 5), 10 m at 11.5 (v 8),
  // 15 m at 15.5 (v 10), and 20 m not at all
  assert.equal(TRACE_STEP, 5); assert.deepEqual(t.speeds(), [3, 5, 8, 10]);
  t.reset(); assert.deepEqual(t.speeds(), []);
});

test('the chart of the speeds: each point at its share of the strip across and of the top speed down, the box across, the top a round 20 over the fastest', () => {
  const d = speedDrawing({ length: 300, step: 5, box: [250, 270], lines: [{ name: 'This run', speeds: [0, 50, 121], mark: true }, { name: 'Earth', speeds: [0, 30], mark: false }] });
  assert.equal(d.top, 140); assert.ok(Math.abs(d.box[0] - 250 / 3) < 1e-9 && Math.abs(d.box[1] - 90) < 1e-9, `${d.box}`);
  const y = (v: number) => (SPEEDS_HIGH - v / 140 * SPEEDS_HIGH).toFixed(2), x = (m: number) => (m / 3).toFixed(2);
  assert.deepEqual(d.lines, [{ name: 'This run', mark: true, points: `${x(0)},${y(0)} ${x(5)},${y(50)} ${x(10)},${y(121)}` }, { name: 'Earth', mark: false, points: `${x(0)},${y(0)} ${x(5)},${y(30)}` }]);
  assert.equal(speedDrawing({ length: 300, step: 5, box: [250, 270], lines: [{ name: 'x', speeds: [0, 3], mark: true }] }).top, 20, 'at least 20');
});
