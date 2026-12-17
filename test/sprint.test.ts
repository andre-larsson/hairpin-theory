// A sprint (src/sim/stage.ts: sprintOf): the first part of a stage, on the same road, with the finish sooner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, resolve, type Choice } from '../src/game/choice.ts';
import { createRace } from '../src/game/race.ts';
import { EARTH, WORLDS } from '../src/sim/environment.ts';
import { COURSES, DS, LAND_STAGES, SPRINT, STAGES, buildStage, otherWay, sprintOf, sprintable, type StageDef } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage, landStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

const ALL = [...COURSES, ...LAND_STAGES], LONG = ALL.filter(sprintable);

test('every stage of 4 km or more that is not under a dome has a sprint, a third as long, with an id and a name of its own', () => {
  assert.deepEqual(ALL.filter(d => !sprintable(d)).map(d => d.id), ['crater-ring', 'basalt-yard']);
  assert.equal(LONG.length, 10);
  for (const d of LONG) {
    const s = sprintOf(d), share = d.id === 'switchbacks' ? 0.5 : SPRINT.share;
    assert.equal(s.id, d.id + '-sprint'); assert.equal(s.name, d.name + ' SPRINT'); assert.equal(s.short, d);
    assert.ok(Math.abs(s.km - d.km * share) <= 0.05 + 1e-9 && Math.abs(s.km * 10 - Math.round(s.km * 10)) < 1e-9, `${s.id}: ${s.km} km of ${d.km}`);
    assert.ok(!sprintable(s), 'a sprint has no sprint'); assert.throws(() => sprintOf(s)); assert.throws(() => sprintOf(otherWay(d)));
  }
  for (const d of ALL.filter(x => !sprintable(x))) assert.throws(() => sprintOf(d));
  // the stage is as it was: the list that the reference drives holds the same stages
  assert.deepEqual(STAGES.map(d => d.id), ['north-cut', 'frost-line', 'ridge-road']);
});

for (const d of LONG) test(`${d.id}: its sprint is the stage's own road from its start, to a finish on a straight near its length; the notes end there`, () => {
  const s = sprintOf(d), full = buildStage(d), road = buildStage(s);
  assert.equal(road.def, s); assert.equal(road.n, full.n); assert.equal(road.startS, full.startS);
  for (const k of ['px', 'py', 'pz', 'tx', 'tz', 'kap', 'bank', 'hw'] as const) assert.deepEqual(road[k], full[k], k);
  const len = road.finishS - road.startS, at = road.segs.find(g => g.s0 <= road.finishS && g.s1 >= road.finishS)!;
  assert.ok(Math.abs(len - s.km * 1000) <= 250, `${len} m for ${s.km} km`);
  assert.ok(at.type === 's' && road.finishS - at.s0 >= 12 && at.s1 - road.finishS >= 12, 'the line is on a straight');
  assert.ok(full.length - road.finishS > 200, 'the road goes on past the line');
  // the notes: the stage's, to the line, and then the finish; the corners the same ones
  assert.equal(road.notes.at(-1)!.kind, 'finish'); assert.ok(Math.abs(road.notes.at(-1)!.s1 - road.finishS) < 1e-9);
  assert.ok(road.notes.every(n => n.s < road.finishS));
  const turns = (ns: typeof road.notes): string[] => ns.filter(n => n.kind === 'turn' && n.s < road.finishS).map(n => `${n.s} ${n.text}`);
  assert.deepEqual(turns(road.notes), turns(full.notes));
  assert.ok(turns(road.notes).length >= 5, 'it has corners');
  // a change of surface past the line is not the sprint's
  const change = full.parts?.change;
  if (change && change.s >= road.finishS) { assert.equal(road.parts?.change, undefined); assert.equal(s.label, d.label.split(' AND ')[0]); assert.equal(s.road?.change, undefined); }
  if (d.id === 'switchbacks') { assert.ok(change && change.s > road.finishS); assert.equal(s.label, 'TARMAC'); assert.ok(road.segs.filter(g => g.type === 'c' && g.sev === 0 && g.s1 < road.finishS).length >= 6, 'its hairpins are in it'); }
  // the other way: from where the sprint ended to where it began, the same points
  const back = buildStage(otherWay(s)), L = full.length;
  assert.equal(back.def.id, d.id + '-sprint-reverse');
  assert.ok(Math.abs(back.startS - (L - road.finishS)) < 1e-9 && Math.abs(back.finishS - (L - road.startS)) < 1e-9);
  const i = Math.round(road.startS / DS), j = Math.round(back.finishS / DS);
  assert.ok(Math.abs(back.px[j]! - road.px[i]!) < 1e-3 && Math.abs(back.pz[j]! - road.pz[i]!) < 1e-3, 'its finish is the sprint\'s start');
  assert.ok(back.notes.every(n => n.s1 > back.startS && n.s < back.finishS) && back.notes.at(-1)!.kind === 'finish');
  assert.equal(back.notes.filter(n => n.kind === 'turn').length, turns(road.notes).length - road.notes.filter(n => n.kind === 'turn' && n.s < road.startS).length);
});

test('the autopilot drives a sprint to its line, in about its share of the stage\'s time, with two splits and the rivals\' times', () => {
  const d = STAGES[0]!, s = sprintOf(d);
  const race = createRace(generateStage(s), RALLY_CAR, EARTH, { aids: true, auto: true });
  const full = createRace(generateStage(d), RALLY_CAR, EARTH, { aids: true, auto: true });
  const { resets } = runRace(race, autopilot(0.9));
  assert.equal(race.phase, 'done'); assert.equal(resets, 0);
  const r = race.result!;
  assert.equal(r.splits.length, 2); assert.ok(r.splits[0]! < r.splits[1]! && r.splits[1]! < r.time);
  const share = (race.st.finishS - race.st.startS) / (full.st.finishS - full.st.startS);
  assert.ok(r.time > 40 && r.time < 150, `${r.time} s`);
  assert.ok(Math.abs(race.pace.refTime / full.pace.refTime - share) < 0.08, `the pace ${race.pace.refTime} s of ${full.pace.refTime} s, the road ${share}`);
  assert.ok(race.rivals.length >= 5);
});

test('a choice asks for a sprint with ?short=1; it is driven in a time trial on a course that has one, and keeps a best time of its own', () => {
  const q = (text: string): Choice => choiceOf(new URLSearchParams(text));
  assert.equal(FIRST_CHOICE.short, false); assert.equal(q('').short, false); assert.equal(q('short=1').short, true); assert.equal(q('short=0').short, false);
  assert.deepEqual(paramsOf({ ...FIRST_CHOICE, short: true }).filter(([k]) => k === 'short'), [['short', '1']]);
  assert.equal(paramsOf(FIRST_CHOICE).some(([k]) => k === 'short'), false);
  const full = resolve(FIRST_CHOICE), sprint = resolve({ ...FIRST_CHOICE, short: true });
  assert.equal(sprint.def.id, 'north-cut-sprint'); assert.notEqual(sprint.key, full.key); assert.ok(sprint.key.includes('north-cut-sprint'));
  assert.equal(resolve({ ...FIRST_CHOICE, short: true, reverse: true }).def.id, 'north-cut-sprint-reverse');
  // under a dome, in a rally, on the day's stage and on a stage of the driver's own it changes nothing
  const dome = COURSES.findIndex(x => x.dome);
  for (const c of [{ stage: dome }, { rally: 'round-the-clock' }, { day: '2026-12-11' }, { track: 'gravel' as const }]) {
    const a = resolve({ ...FIRST_CHOICE, ...c }), b = resolve({ ...FIRST_CHOICE, ...c, short: true });
    assert.equal(b.def.id, a.def.id, JSON.stringify(c)); assert.equal(b.def.km, a.def.km);
  }
  // a course on a world's land
  const land = LAND_STAGES[0]!;
  assert.equal(resolve({ ...FIRST_CHOICE, world: land.world!, land: land.id, short: true, car: 'electric' }).def.short?.id, land.id);
});

test('on another world\'s land a sprint is on the ground that its stage is on there, on that stage\'s road', () => {
  for (const w of WORLDS) for (const d of [STAGES[0]!, STAGES[1]!, COURSES.find(x => x.id === 'switchbacks')!]) {
    const full = landStage(d, w.land), s = landStage(sprintOf(d), w.land), what = `${d.id} on ${w.name}`;
    assert.equal(s.surface, full.surface, what); assert.equal(s.short?.surface, full.surface, what); assert.equal(s.short?.label, full.label, what);
    assert.equal(s.id, d.id + '-sprint');
    if (!full.road?.change) assert.equal(s.label, full.label, what);
    const a = buildStage(full), b = buildStage(s);
    for (const k of ['px', 'py', 'pz', 'dl', 'dr', 'hw', 'bank'] as const) assert.deepEqual(b[k], a[k], `${what}: ${k}`);
    assert.equal(!!b.patch, !!a.patch, what);
    // and driven the other way, the same surface
    assert.equal(landStage(otherWay(sprintOf(d)), w.land).surface, s.surface, what);
  }
});
export type { StageDef };
