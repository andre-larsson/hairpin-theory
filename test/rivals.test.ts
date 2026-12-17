// The rivals (src/game/rivals.ts): times worked out from the pace, never driven. Each has a speed, a factor for each
// surface and for some worlds, and mistakes and a chance of retiring from a stream of numbers of their own; they are
// the same whatever the driver does, and a rival added leaves the others as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, standings } from '../src/game/race.ts';
import { RALLIES, createRally, rallyStandings, rallyVehicle, startLoop } from '../src/game/rally.ts';
import { MISTAKE, PAR, RETIRE, RIVALS, gapAt, rivalRuns, totalStandings, type Rival } from '../src/game/rivals.ts';
import { EARTH, MOON } from '../src/sim/environment.ts';
import { buildPace, paceTime } from '../src/sim/pace.ts';
import { COURSES, ROAD_STAGES, STAGES } from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const clean = (r: Partial<Rival> = {}): Rival => ({ name: 'CLEAN', base: 1, surface: { gravel: 1, snow: 1, tarmac: 1 }, world: {}, risk: 0, ...r });

test('the pace\'s time to a place on the road: at the finish line its refTime, to the last bit', () => {
  for (const def of COURSES) {
    const st = generateStage(def), pace = buildPace(st, RALLY_CAR, EARTH);
    assert.equal(paceTime(pace, st, st.finishS), pace.refTime, def.id);
    assert.equal(paceTime(pace, st, st.startS), 0);
    const a = paceTime(pace, st, st.startS + 1000), b = paceTime(pace, st, st.startS + 2000);
    assert.ok(a > 0 && b > a && b < pace.refTime, def.id);
  }
});

test('a rival with no mistakes: the pace times PAR times their factors, at each split and at the finish', () => {
  const st = generateStage(STAGES[0]!), pace = buildPace(st, RALLY_CAR, EARTH), len = st.finishS - st.startS;
  const [r] = rivalRuns(st, pace, EARTH, 1, [clean({ base: 1.1, surface: { gravel: 0.9, snow: 1, tarmac: 1.2 } })]);
  const f = PAR * 1.1 * 0.9;
  assert.equal(r!.time, pace.refTime * f);
  assert.deepEqual(r!.splits, [paceTime(pace, st, st.startS + len / 3) * f, paceTime(pace, st, st.startS + len * 2 / 3) * f]);
  // a world's factor: on the Moon, by its own
  const moon = generateStage(STAGES[0]!, MOON.land), mp = buildPace(moon, setUpFor(ELECTRIC, MOON.gravity), MOON);
  const [m] = rivalRuns(moon, mp, MOON, Math.sqrt(MOON.gravity / 9.81), [clean({ world: { moon: 0.9 } })]);
  assert.ok(Math.abs(m!.time / (mp.refTime * PAR * 0.9) - 1) < 1e-12);
  // past a change of surface, the two surfaces' factors by length: switchbacks turns to gravel at 0.6 of it
  const sw = generateStage(ROAD_STAGES[1]!), sp = buildPace(sw, RALLY_CAR, EARTH), change = sw.parts!.change!;
  const past = (sw.finishS - change.s) / (sw.finishS - sw.startS);
  const [w] = rivalRuns(sw, sp, EARTH, 1, [clean({ surface: { gravel: 0.8, snow: 1, tarmac: 1.2 } })]);
  assert.ok(Math.abs(w!.time / (sp.refTime * PAR * (1.2 * (1 - past) + 0.8 * past)) - 1) < 1e-12, `${past}`);
});

test('mistakes: as many as the risk gives, each costing its seconds from where it is made, longer under a low gravity; a retirement is out from there', () => {
  const st = generateStage(STAGES[0]!), pace = buildPace(st, RALLY_CAR, EARTH), km = (st.finishS - st.startS) / 1000;
  // over many rivals, the mistakes average the risk times the length (Poisson), and cost what MISTAKE gives
  const many = Array.from({ length: 400 }, (_, i) => clean({ name: 'R' + i, risk: 0.5 }));
  const runs = rivalRuns(st, pace, EARTH, 1, many), done = runs.filter(r => Number.isFinite(r.time));
  const extra = done.map(r => r.time - pace.refTime * PAR), mean = extra.reduce((a, b) => a + b, 0) / done.length;
  const expected = 0.5 * km * (MISTAKE[0] + MISTAKE[1]) / 2;
  assert.ok(Math.abs(mean / expected - 1) < 0.15, `${mean} against ${expected}`);
  assert.ok(extra.every(x => x >= 0), 'a mistake only costs');
  const out = runs.length - done.length, outExpected = many.length * (1 - Math.exp(-0.5 * km * RETIRE));
  assert.ok(Math.abs(out - outExpected) < 4 * Math.sqrt(outExpected), `${out} retired against ${outExpected.toFixed(1)}`);
  // once a rival is out, they are out at every split after; and their times only grow along the stage
  for (const r of runs) {
    const all = [...r.splits, r.time], k = all.findIndex(t => !Number.isFinite(t));
    if (k >= 0) assert.ok(all.slice(k).every(t => !Number.isFinite(t)), r.name);
    assert.ok(all[0]! <= all[1]! && all[1]! <= all[2]!, r.name);
  }
  assert.ok(runs.some(r => Number.isFinite(r.time) && !Number.isFinite(r.splits[0]!)) === false, 'none comes back');
  // under the Moon's gravity a mistake costs more by the speed scale: the same rival, the same draws
  const scale = 0.4, moonRuns = rivalRuns(st, pace, EARTH, scale, many.slice(0, 50));
  moonRuns.forEach((r, i) => { const a = runs[i]!; if (Number.isFinite(a.time)) assert.ok(Math.abs((r.time - pace.refTime * PAR) - (a.time - pace.refTime * PAR) / scale) < 1e-9); });
});

test('the same stage and world give the same times; the world and the stage change them; a rival added leaves the others as they were', () => {
  const st = generateStage(STAGES[0]!), pace = buildPace(st, RALLY_CAR, EARTH);
  assert.deepEqual(rivalRuns(st, pace, EARTH, 1), rivalRuns(st, pace, EARTH, 1));
  const more = rivalRuns(st, pace, EARTH, 1, [...RIVALS, clean({ name: 'NEW', risk: 2 })]);
  assert.deepEqual(more.slice(0, RIVALS.length), rivalRuns(st, pace, EARTH, 1));
  const reversed = rivalRuns(st, pace, EARTH, 1, [...RIVALS].reverse()).reverse();
  assert.deepEqual(reversed, rivalRuns(st, pace, EARTH, 1), 'each rival\'s draws are their own');
  // the draws differ by world
  const risky = clean({ name: 'R. CASTELLAN', risk: 1 });
  const onEarth = rivalRuns(st, pace, EARTH, 1, [risky])[0]!, onMoon = rivalRuns(st, pace, { ...EARTH, id: 'moon' }, 1, [risky])[0]!;
  assert.notEqual(onEarth.time, onMoon.time);
});

test('the rivals\' times are the same whatever the driver does: the car\'s tyres and spares in a rally do not slow them', () => {
  const st = generateStage(STAGES[2]!), plain = createRace(st, CLASSIC, EARTH, { aids: true, auto: true });
  const r = createRally(RALLIES[0]!, 'gravel');
  startLoop(r, 'gravel', 2);
  const v = rallyVehicle(r, CLASSIC), rallied = createRace(st, v, EARTH, { aids: true, auto: true }, CLASSIC);
  assert.ok(rallied.pace.refTime > plain.pace.refTime, 'gravel tyres on tarmac: the driver\'s pace is slower');
  assert.deepEqual(rallied.rivals, plain.rivals, 'and the rivals\' are not');
  assert.notDeepEqual(createRace(st, v, EARTH, { aids: true, auto: true }).rivals, plain.rivals, 'without the car of their own, they would be');
});

test('the standings at a split and at the finish, the gap to the rival ahead and behind, and a rally\'s totals', () => {
  const rivals = [{ name: 'A', splits: [10, 20], time: 30 }, { name: 'B', splits: [11, Infinity], time: Infinity }, { name: 'C', splits: [12, 25], time: 36 }];
  assert.deepEqual(standings(rivals, 33).map(s => s.name), ['A', 'YOU', 'C', 'B']);
  assert.deepEqual(standings(rivals, 9, 1).map(s => s.name), ['YOU', 'A', 'B', 'C']);
  assert.deepEqual(gapAt(rivals, 1, 11.5), { place: 3, of: 4, ahead: { name: 'B', gap: 0.5 }, behind: { name: 'C', gap: 0.5 } });
  assert.deepEqual(gapAt(rivals, 1, 9), { place: 1, of: 4, ahead: null, behind: { name: 'A', gap: 1 } });
  assert.deepEqual(gapAt(rivals, 2, 30), { place: 3, of: 4, ahead: { name: 'C', gap: 5 }, behind: null }, 'one who retired is behind, with no gap');
  assert.deepEqual(gapAt(rivals, 3, 31), { place: 2, of: 4, ahead: { name: 'A', gap: 1 }, behind: { name: 'C', gap: 5 } });
  // a stage with more splits: the fourth is a split there, and the fifth place is the finish
  const four = [{ name: 'A', splits: [10, 20, 30, 40], time: 50 }];
  assert.deepEqual(gapAt(four, 4, 41), { place: 2, of: 2, ahead: { name: 'A', gap: 1 }, behind: null }); assert.deepEqual(gapAt(four, 5, 49), { place: 1, of: 2, ahead: null, behind: { name: 'A', gap: 1 } });
  assert.deepEqual(standings(four, 35, 3).map(s => s.time), [30, 35]); assert.deepEqual(standings(four, 49).map(s => s.time), [49, 50]);
  const total = totalStandings([[['A', 30], ['B', 40]], [['A', 31], ['B', Infinity]]], 65);
  assert.deepEqual(total.map(s => [s.name, s.time]), [['A', 61], ['YOU', 65], ['B', Infinity]]);
  // a rally keeps each stage's rival times, and its standings add them up with the driver's lateness
  const rally = createRally(RALLIES[0]!, 'gravel');
  rally.times = [{ course: 'north-cut', name: 'NORTH CUT', time: 300, penalty: 0, rivals: [['A', 290], ['B', 310]] }, { course: 'mill-race', name: 'MILL RACE', time: 250, penalty: 0, rivals: [['A', 262], ['B', 240]] }];
  rally.late = 10;
  assert.deepEqual(rallyStandings(rally).map(s => [s.name, s.time]), [['B', 550], ['A', 552], ['YOU', 560]]);
});
