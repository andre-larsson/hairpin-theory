// The road's width along a stage (src/sim/stage.ts: widthOf): it varies, by long stretches and gently, within its ends;
// it is wider in a bend than the narrowest road is on a straight; and nothing of it moves the road's middle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_HW, COURSES, DS, LAND_STAGES, NARROW_HW, WIDTH_ENDS, buildStage, sprintOf, type Corner, type Road } from '../src/sim/stage.ts';
import { testStage } from '../src/game/proving.ts';
import { dayStage } from '../src/game/daily.ts';

const ALL = [...COURSES, ...LAND_STAGES, dayStage('2026-12-15')];
/** Where a narrow place or a bridge sets the width, with its taper. */
const atNarrows = (st: Road, s: number): boolean => !!st.parts?.narrows.some(w => s > w.s0 - 14 && s < w.s1 + 14);

for (const def of ALL) test(`${def.id}: the road is narrow here and wide there`, () => {
  const st = buildStage(def), most = def.laying?.widest ?? WIDTH_ENDS[1], from = Math.round(st.startS / DS), to = Math.round(st.finishS / DS), free: number[] = [];
  for (let i = from; i <= to; i++) {
    const s = i * DS, hw = st.hw[i]!;
    if (atNarrows(st, s)) continue;
    assert.ok(hw >= Math.fround(WIDTH_ENDS[0]) && hw <= Math.fround(most), `${hw} m to each side at ${s}`);
    // no edge runs out or in by more than 1 m in 10
    if (!atNarrows(st, s + DS)) assert.ok(Math.abs(st.hw[i + 1]! - hw) < 0.1 * DS, `a step at ${s}`);
    free.push(hw);
  }
  free.sort((a, b) => a - b);
  const at = (p: number): number => 2 * free[Math.floor(p * (free.length - 1))]!;
  assert.ok(at(0.95) - at(0.05) > 1.5, `between its 5th and 95th percentile the width differs by ${(at(0.95) - at(0.05)).toFixed(2)} m`);
  // in the middle of a bend wider than the road's own width, but for the waves' 0.3 m, or as wide as a road may be
  for (const g of st.segs.filter((x): x is Corner => x.type === 'c')) {
    const s = (g.s0 + g.s1) / 2;
    if (s < st.startS || s > st.finishS || atNarrows(st, s)) continue;
    assert.ok(st.hw[Math.round(s / DS)]! > Math.min(def.hw + 0.35, most) - 0.3 - 1e-6, `the bend at ${s.toFixed(0)} is ${(2 * st.hw[Math.round(s / DS)]!).toFixed(2)} m wide`);
  }
});

test('a called narrow place or a bridge is narrower than any stretch that is not called', () => assert.ok(NARROW_HW < WIDTH_ENDS[0] && BRIDGE_HW < WIDTH_ENDS[0]));

test('the width is the stage\'s own: the same each time, the sprint\'s its stage\'s, and a test track has one width', () => {
  const def = COURSES[0]!, a = buildStage(def);
  assert.deepEqual(buildStage(def).hw, a.hw); assert.deepEqual(buildStage(sprintOf(def)).hw, a.hw);
  assert.notDeepEqual(buildStage({ ...def, hw: def.hw + 0.2 }).hw, a.hw);
  assert.deepEqual(buildStage({ ...def, hw: def.hw + 0.2 }).px, a.px, 'the middle stays where it was');
  const track = testStage('strip', 'tarmac');
  assert.ok(buildStage(track).hw.every(w => w === Math.fround(track.hw)));
});
