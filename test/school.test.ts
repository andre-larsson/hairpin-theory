// The driving school (src/game/school.ts): each lesson's track is there, its verdict follows from the figures by the
// rule written here again, and its bar is one that the car passes when driven by a plain rule, and fails by a worse one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { QUARTER_MILE, createMeter, type Measure } from '../src/game/measure.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { BOX, CHAPTERS, LESSONS, PACE_SHARE, barOf, chapterOf, comparedWith, gameFigure, lessonAfter, variationsOf, figureText, judgeBox, judgeFinish, judgeMeasure, lessonAssists, lessonKey, lessonOf, type Lesson } from '../src/game/school.ts';
import { STANDARD, assistOptions } from '../src/game/assists.ts';
import { SCHOOL_JUMPS, SCHOOL_STRIP_KM, SCHOOL_TRACKS } from '../src/game/proving.ts';
import { COURSES } from '../src/sim/stage.ts';
import { BOX_LINE, buildBoxMesh } from '../src/render/stage-mesh.ts';
import { projectStage, roadAt, type Projection } from '../src/sim/stage.ts';
import { STEP } from '../src/game/stepper.ts';
import { paceTime } from '../src/sim/pace.ts';
import { generateStage } from '../src/sim/world.ts';
import { AS_BUILT, KIT_BUILT, VEHICLES, WING_KIT, setUpFor, withDrive, withKit, withSkyPanel, withTune } from '../src/sim/vehicle.ts';
import { WORLDS } from '../src/sim/environment.ts';
import { autopilot, runRace } from './support.ts';
import { autoDrive } from '../src/sim/physics.ts';

const L = (id: string): Lesson => lessonOf(id)!;
// with the assists that the lesson fixes, as the page gives them (main.ts: assistsNow)
const raceOf = (l: Lesson): Race => { const r = resolveLesson(FIRST_CHOICE, l); return createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids: true, auto: true, ...assistOptions(lessonAssists(l)) }, r.rivalCar); };

test('the lessons: each on a track that is there, on its world in its car as built, whatever the driver has chosen; by chapter', () => {
  // six chapters (since 2026-12-21, as the user asked: until then four courses, the basics, the cars, the worlds and the
  // setup), each a lesson of the basics and then steps that change one thing, where a car or a world differs most; the
  // electric car's box on tarmac and the corners on Mars and Titan were dropped, as the user chose
  const steps = (id: string): string[] => variationsOf(CHAPTERS.find(c => c.id === id)!).map(l => l.id);
  assert.deepEqual(CHAPTERS.map(c => c.id), ['ch-launch', 'ch-braking', 'ch-jumps', 'ch-corners', 'ch-snow', 'ch-setup']);
  assert.deepEqual(steps('ch-launch'), ['launch', 'rear-launch']);
  assert.deepEqual(steps('ch-braking'), ['braking', 'loose', ...WORLDS.map(w => `box-${w.id}`)]);
  assert.deepEqual(steps('ch-jumps'), ['jumps', 'jumps-earth', 'jumps-mars', 'jumps-lhs1140b']);
  assert.deepEqual(steps('ch-corners'), ['corners', 'hairpins', 'front-hairpins', 'corners-earth', 'corners-moon', 'corners-lhs1140b']);
  assert.deepEqual(steps('ch-snow'), ['snow', ...VEHICLES.slice(1).map(v => `snow-${v.id}`)]);
  assert.deepEqual(steps('ch-setup'), ['gearing', 'wing']);
  assert.equal(LESSONS.length, 26); assert.equal(new Set(LESSONS.map(l => l.id)).size, 26); assert.equal(new Set(LESSONS.map(lessonKey)).size, 26);
  for (const gone of ['electric-box', 'corners-mars', 'corners-titan']) assert.equal(lessonOf(gone), undefined, gone);
  // the list by chapter, each in one piece; a chapter's id is no lesson's (the menu looks a row's id up as either)
  assert.deepEqual(LESSONS, CHAPTERS.flatMap(c => variationsOf(c)));
  for (const c of CHAPTERS) { assert.equal(lessonOf(c.id), undefined, c.id); assert.ok(c.note.length > 40 && c.name === c.name.toUpperCase(), c.id); }
  for (const l of LESSONS) { assert.ok(CHAPTERS.includes(chapterOf(l)), l.id); assert.ok(l.variation.length > 2, l.id); }
  for (const c of CHAPTERS) assert.equal(new Set(variationsOf(c).map(l => l.variation)).size, variationsOf(c).length, `${c.id}: each step's name its own`);
  const other = { ...FIRST_CHOICE, world: 'moon', car: 'electric', weather: 'rain' as const, lab: 'damage', wing: 0.8, rally: 'five-worlds', drive: 4 };
  for (const l of LESSONS) {
    const r = resolveLesson(other, l), world = l.world ?? 'earth';
    assert.equal(r.choice, other, l.id); assert.equal(r.home.id, world, l.id); assert.equal(r.env.id, world, l.id); assert.equal(r.base.id, l.car ?? 'rally-car', l.id);
    assert.equal(r.conditions.weather, 'clear', l.id); assert.equal(r.conditions.hour, 'day', l.id);
    // as built, and built for its world's gravity as the first choice is, with the motors and the pack sized for it
    // (THE WING's car comes with no kit: no wing and no floor)
    if (l.setup?.key === 'wing') assert.ok(!r.vehicle.wing && !r.vehicle.floor, 'no aero kit');
    else { assert.equal(r.vehicle.wing?.cl, KIT_BUILT * WING_KIT.clMax, 'the aero kit as built'); assert.ok(r.vehicle.floor, 'its floor'); }
    assert.ok(r.vehicle.cdA > 0, 'no lab');
    // (a lesson of the setup with its one setting as it comes)
    const kit = l.setup?.key === 'wing' ? l.setup.start : KIT_BUILT, tune = l.setup && l.setup.key !== 'wing' ? { [l.setup.key]: l.setup.start } : {};
    assert.deepEqual(r.vehicle, withTune(withSkyPanel(withKit(setUpFor(withDrive(r.base, 1, r.env.gravity), r.env.gravity), kit), r.env), { ...AS_BUILT, ...tune }), l.id);
    assert.equal(!!l.setup, l.chapter === 'ch-setup', l.id);
    assert.equal(r.def.id, (l.leg.course) + (l.leg.short ? '-sprint' : ''), l.id); assert.ok(r.def.km < 2.7, `${l.id}: ${r.def.km} km`);
    assert.ok(l.task.length > 15 && l.tip.length > 40 && l.name === l.name.toUpperCase(), l.id);
    assert.equal(!!r.def.test, l.goal.kind !== 'pace', 'a figure is measured on a test track; a stage is judged at its finish');
    // the next lesson: its chapter's next step, or the next chapter's first, and none after the last
    assert.equal(lessonAfter(l), LESSONS[LESSONS.indexOf(l) + 1], l.id);
  }
  assert.equal(lessonOf('nothing'), undefined); assert.equal(lessonAfter(L('rear-launch')), L('braking')); assert.equal(lessonAfter(L('wing')), undefined);
  // what a result compares (step 2 of AR): a lesson of the cars or the worlds repeats one before it, a task of the same
  // kind; the snow in four cars goes side by side with the four-wheel-drive car's; each judged by a figure has the
  // game's own (held to its rule below and in test/school-courses.test.ts)
  // (the same kind of track: a straight, the jumps, or the same part of a stage)
  const track = (l: Lesson): string => l.leg.course.replace(/^(test|school)-/, '').replace(/-(tarmac|gravel)$/, '');
  for (const l of LESSONS) {
    const v = l.versus ? lessonOf(l.versus) : undefined;
    // (every step but a chapter's first, and the hairpins, which are a road of their own, and the setup's)
    assert.equal(!!v, variationsOf(chapterOf(l))[0] !== l && l.id !== 'hairpins' && l.chapter !== 'ch-setup', l.id);
    if (v) { assert.ok(LESSONS.indexOf(v) < LESSONS.indexOf(l), l.id); assert.equal(v.goal.kind, l.goal.kind, l.id); assert.equal(track(v), track(l), l.id); }
    assert.equal(l.par !== undefined, l.goal.kind !== 'pace', l.id);
    assert.equal(gameFigure(l, 50), l.goal.kind === 'pace' ? 50 : l.par, l.id);
  }
  assert.deepEqual(comparedWith(L('snow-classic')).map(l => l.id), ['snow', 'snow-front', 'snow-electric', 'snow-fan']);
  assert.deepEqual(comparedWith(L('box-moon')).map(l => l.id), ['box-earth']); assert.deepEqual(comparedWith(L('box-earth')).map(l => l.id), ['loose']);
  assert.deepEqual(comparedWith(L('rear-launch')).map(l => l.id), ['launch']); assert.deepEqual(comparedWith(L('corners')), []);
  // the assists, fixed (the user, 2026-12-14: AQ of docs/PLAN.md): the three at Standard and no anti-lag, which give
  // the step nothing
  // the three at Standard and no anti-lag, which give the step nothing; but the rear-wheel-drive car's start has no
  // traction control, whose throttle is the lesson
  for (const l of LESSONS) {
    const tc = l.id === 'rear-launch' ? 0 : STANDARD;
    assert.deepEqual(lessonAssists(l), { abs: STANDARD, tc, steer: STANDARD, antilag: 0, damage: 0 }, l.id);
    if (tc === STANDARD) assert.deepEqual(assistOptions(lessonAssists(l)), {}); else assert.notDeepEqual(assistOptions(lessonAssists(l)), {});
  }
  // lessons 2 to 7 became other tasks that day: their passes are kept apart from those before; the first's as it was
  // (the boxes on the worlds kept their keys when they came into the chapter: a pass is kept)
  // (and the lessons kept their keys when they became steps of the chapters: a pass is kept)
  assert.deepEqual(['launch', 'braking', 'loose', ...WORLDS.map(w => `box-${w.id}`), 'jumps', 'corners', 'hairpins', 'snow'].map(id => lessonKey(L(id))), ['school:launch', 'school:braking@2', 'school:loose@2', ...WORLDS.map(w => `school:box-${w.id}`), ...['jumps', 'corners', 'hairpins', 'snow'].map(id => `school:${id}@2`)]);
  assert.deepEqual(['rear-launch', 'jumps-mars', 'corners-moon', 'snow-fan', 'gearing', 'wing'].map(id => lessonKey(L(id))), ['school:rear-launch', 'school:jumps-mars', 'school:corners-moon', 'school:snow-fan', 'school:gearing', 'school:wing']);
  // the shorter tracks: the school's own, none of them a course of the stages' list, each with an id of its own
  assert.equal(new Set(SCHOOL_TRACKS.map(d => d.id)).size, SCHOOL_TRACKS.length);
  for (const d of SCHOOL_TRACKS) assert.ok(!COURSES.some(c => c.id === d.id || c === d), d.id);
  for (const l of LESSONS) assert.ok(SCHOOL_TRACKS.some(d => d.id === l.leg.course) || ['launch', 'rear-launch', 'gearing'].includes(l.id) && l.leg.course === 'test-strip-tarmac', l.id);
});

test('the school\'s tracks: the straight 0.30 km, three jumps on 0.7 km, NORTH CUT\'s first 0.96 km, four hairpins on 1.0 km of tarmac and FROST LINE\'s first 0.75 km, as the user asked them shorter', () => {
  const length = (id: string): number => { const l = LESSONS.find(x => x.leg.course === id)!, r = resolveLesson(FIRST_CHOICE, l), st = generateStage(r.def, r.world.land); return Math.round(st.finishS - st.startS); };
  assert.equal(length('school-strip-tarmac'), SCHOOL_STRIP_KM * 1000); assert.equal(length('school-strip-gravel'), 300); assert.equal(length('school-jumps-gravel'), 700);
  assert.equal(length('school-corners'), 960); assert.equal(length('school-hairpins'), 1000); assert.equal(length('school-snow'), 753);
  assert.deepEqual(SCHOOL_JUMPS.map(j => j.h), [0.8, 1.4, 2.2]); assert.deepEqual(SCHOOL_JUMPS.map((j, i) => i ? j.at - SCHOOL_JUMPS[i - 1]!.at : 180), [180, 180, 180]);
  // the corners the co-driver calls before the finish: six on NORTH CUT's and FROST LINE's parts; four hairpins on the
  // hairpins' course, on tarmac all along; each part on its stage's ground
  const turns = (id: string): string[] => { const st = generateStage(SCHOOL_TRACKS.find(d => d.id === id)!, resolveLesson(FIRST_CHOICE, L('corners')).world.land); return st.notes.filter(n => n.kind === 'turn' && n.s < st.finishS).map(n => n.text); };
  assert.equal(turns('school-corners').length, 6); assert.equal(turns('school-snow').length, 6);
  assert.equal(turns('school-hairpins').filter(t => /^HAIRPIN/.test(t)).length, 4);
  assert.equal(SCHOOL_TRACKS.find(d => d.id === 'school-hairpins')!.surface, 'tarmac'); assert.equal(SCHOOL_TRACKS.find(d => d.id === 'school-hairpins')!.road?.change, undefined);
  assert.equal(SCHOOL_TRACKS.find(d => d.id === 'school-snow')!.surface, 'snow'); assert.equal(SCHOOL_TRACKS.find(d => d.id === 'school-corners')!.surface, 'gravel');
});

test('the verdict: within the bar is a pass, and the bar itself is; the figure and the bar are said', () => {
  const sprint = (time: number): Measure => ({ type: 'sprint', to: 100, time }), stop = (distance: number): Measure => ({ type: 'stop', from: 100, distance, time: 3 });
  // the quarter mile, a quarter of 1609.344 m, in 14.5 s
  const quarter = (time: number, metres = 1609.344 / 4): Measure => ({ type: 'distance', metres, time, speed: 160 });
  assert.equal(QUARTER_MILE, 1609.344 / 4);
  assert.deepEqual(judgeMeasure(L('launch'), quarter(13.3)), { passed: true, figure: 13.3, text: 'Passed · 13.3 s (the bar is 14.5 s)' });
  assert.equal(judgeMeasure(L('launch'), quarter(14.5))!.passed, true); assert.equal(judgeMeasure(L('launch'), quarter(14.51))!.passed, false);
  assert.equal(judgeMeasure(L('launch'), quarter(15))!.text, 'Not yet · 15.0 s, and the bar is 14.5 s');
  assert.equal(judgeMeasure(L('launch'), quarter(12, 400)), null); assert.equal(judgeMeasure(L('launch'), sprint(5)), null); assert.equal(judgeMeasure(L('launch'), stop(10)), null);
  assert.match(L('launch').task, /quarter mile \(0\.40 km\)/);
  // the box: at rest with all of a car 4 m long between 250 and 270 m, within 13.7 s (on gravel 14.1 s); past it,
  // not; short of it, or moving, nothing yet; and no figure of the meter judges it
  const box = L('braking');
  assert.deepEqual(box.goal, { kind: 'box', from: 250, to: 270, within: 13.7 }); assert.deepEqual(L('loose').goal, { kind: 'box', from: 250, to: 270, within: 14.1 });
  assert.deepEqual(judgeBox(box, 260, 2, 0.1, 12.6), { passed: true, figure: 12.6, text: 'Passed · 12.6 s (the bar is 13.7 s)' });
  assert.equal(judgeBox(box, 252, 2, 0.1, 13)!.passed, true); assert.equal(judgeBox(box, 268, 2, 0.1, 13)!.passed, true);
  assert.equal(judgeBox(box, 251.9, 2, 0.1, 13), null, 'its tail out of the box'); assert.equal(judgeBox(box, 260, 2, 0.5, 13), null, 'still moving');
  assert.deepEqual(judgeBox(box, 268.1, 2, 5, 12), { passed: false, figure: 12, text: 'Not yet · past the box: brake sooner' });
  assert.equal(judgeBox(box, 260, 2, 0.1, 13.8)!.text, 'Not yet · 13.8 s, and the bar is 13.7 s');
  assert.equal(judgeBox(L('loose'), 260, 2, 0.1, 14.1)!.passed, true); assert.equal(judgeBox(L('jumps'), 260, 2, 0, 1), null);
  for (const m of [sprint(4), stop(30), quarter(13)]) { assert.equal(judgeMeasure(box, m), null); assert.equal(judgeMeasure(L('loose'), m), null); }
  assert.equal(judgeMeasure(L('corners'), sprint(4)), null); assert.equal(judgeMeasure(L('jumps'), { type: 'jump', distance: 20, air: 1 }), null);
  // at the finish
  assert.equal(barOf(L('corners'), 70), 70 / PACE_SHARE); assert.equal(barOf(L('jumps'), 70), 35);
  // (by the bar it is given, the one the lesson's card shows: the bar of a pace of 70 s is 100 s; the page gave it the
  // bar where it made the bar of a pace, until 2026-12-21)
  const corners = barOf(L('corners'), 70), jumps = barOf(L('jumps'), 0);
  assert.equal(judgeFinish(L('corners'), 100, 0.5, corners).passed, true); assert.equal(judgeFinish(L('corners'), 100.1, 0, corners).passed, false);
  assert.equal(judgeFinish(L('corners'), 95.04, 0, corners).text, 'Passed · 1:35.0 (the bar is 1:40.0)');
  assert.equal(judgeFinish(L('jumps'), 30, 0.03, jumps).passed, true); assert.equal(judgeFinish(L('jumps'), 35.1, 0, jumps).passed, false);
  assert.deepEqual(judgeFinish(L('jumps'), 30, 0.031, jumps), { passed: false, figure: 30, text: 'Not yet · the car is too bent: land more gently' });
  // every lesson judged at its finish: within its bar passed, past it not, and its text names the bar its card shows
  for (const l of LESSONS.filter(x => x.goal.kind === 'pace' || x.goal.kind === 'whole' || x.goal.kind === 'road')) {
    const bar = barOf(l, 100);
    assert.equal(judgeFinish(l, bar - 0.05, 0, bar).passed, true, l.id); assert.equal(judgeFinish(l, bar + 0.05, 0, bar).passed, false, l.id);
    assert.ok(judgeFinish(l, bar + 0.05, 0, bar).text.endsWith(`the bar is ${figureText(l, bar)}`), l.id);
  }
  // a lesson of a figure that reached the finish without it
  assert.equal(judgeFinish(L('launch'), 20, 0, 0).passed, false); assert.match(judgeFinish(L('braking'), 20, 0, 0).text, /stop in the box/); assert.match(judgeFinish(L('loose'), 20, 0, 0).text, /stop in the box/);
  assert.equal(figureText(L('corners'), 125.96), '2:06.0'); assert.equal(figureText(L('corners'), 59.94), '0:59.9');
});

test('the bar of the quarter mile: flat out passes; three quarters of the throttle does not', () => {
  const figures = (l: Lesson, throttle: number, brake: number, aids = true): Measure[] => {
    const r = resolveLesson(FIRST_CHOICE, l), race = createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids, auto: true, ...assistOptions(lessonAssists(l)) }), m = createMeter(), out: Measure[] = [];
    if (l.goal.kind === 'distance') m.runs([l.goal.metres]);
    let braking = false;
    for (let i = 0; i < 60 * 80 && race.phase !== 'finish'; i++) {
      if (l.goal.kind !== 'distance' && race.car.speed > 30) braking = true;
      raceStep(race, { steer: 0, throttle: race.phase === 'run' && !braking ? throttle : 0, brake: braking ? brake : 0, handbrake: false, analog: true }, STEP);
      if (race.phase === 'run') out.push(...m.step(race.car, STEP));
      race.events.length = 0;
      if (braking && race.car.speed < 0.2) break;
    }
    return out;
  };
  const verdict = (l: Lesson, ms: Measure[]) => ms.map(m => judgeMeasure(l, m)).find(Boolean) ?? null;
  for (const id of ['launch']) {
    // the poor way: three quarters of the throttle
    const good = verdict(L(id), figures(L(id), 1, 1)), poor = verdict(L(id), figures(L(id), 0.75, 1));
    // the game's own figure, which a result shows where the driver has none (comparedWith)
    assert.ok(Math.abs(good!.figure - L(id).par!) < 0.01, `${id}: ${good?.figure}`);
    assert.ok(good?.passed, `${id}: ${good?.text}`); assert.ok(poor && !poor.passed, `${id}: ${poor?.text}`);
    // not by a hair: a tenth of the bar to spare
    assert.ok(good.figure < barOf(L(id), 0) * 0.95, `${id}: ${good.text}`);
  }
});

test('the bars of the box, on tarmac and on gravel: flat out, then the brake held where the car stops in the box\'s middle, passes; braking 30 m late is past it, and three quarters of the throttle too slow', () => {
  // the car stops from speed at about 10.5 m/s² on tarmac with the anti-lock (measured: from 214 km/h in some 170 m)
  // and at about 8.6 on gravel, so the rule brakes where v² / 2a is what is left to the box's middle, `late` m later
  for (const [id, a] of [['braking', 10.5], ['loose', 8.6]] as const) {
  const l = L(id), g = l.goal as Extract<typeof l.goal, { kind: 'box' }>, middle = (g.from + g.to) / 2;
  const run = (throttle: number, late: number) => {
    const race = raceOf(l), car = resolveLesson(FIRST_CHOICE, l).vehicle, half = car.bumperStep + car.bumperR;
    let braking = false;
    for (let i = 0; i < 60 * 120 && race.phase === 'run' || race.phase === 'countdown'; i++) {
      const s = race.car.s - race.st.startS, v = race.car.speed;
      if (race.phase === 'run' && !braking && middle + late - s <= v * v / (2 * a)) braking = true;
      raceStep(race, { steer: 0, throttle: race.phase === 'run' && !braking ? throttle : 0, brake: braking ? 1 : 0, handbrake: false, analog: true }, STEP);
      race.events.length = 0;
      const verdict = race.phase === 'run' ? judgeBox(l, race.car.s - race.st.startS, half, race.car.speed, race.time + race.penalty) : null;
      if (verdict) return verdict;
    }
    return judgeFinish(l, race.time, 0, barOf(l, 0));
  };
  const good = run(1, 0), late = run(1, 30), slow = run(0.75, 0);
  assert.ok(Math.abs(good.figure - l.par!) < 0.01, `${id}: the game's figure, ${good.figure}`);
  assert.ok(good.passed && good.figure < g.within * 0.95, `${id}: ${good.text}`);
  assert.match(late.text, /past the box/, id); assert.ok(!slow.passed && /the bar is/.test(slow.text), `${id}: ${slow.text}`);
  }
});

// (held to 97 km/h the car passed until it was built with the aero kit on 2026-12-15, whose wing, with the floor off the
// ground, lifts its nose in the air: at 97 it came down with 0.057 of damage, at 93 with 0.53, and at 90 with 0.013;
// the crawl went from 50 to 40 km/h then, as at 50, steered straight ahead, it went off the road and struck a tree.
// Since 2026-12-21 the wing meets the air at an angle, and the car flies near level, and the third jump is 16 m to each
// side where it was 12 (proving.ts: SCHOOL_JUMPS): held to 110 km/h it passes, where at 100 it came down too bent.
// Steered as the autopilot steers, its throttle held to the speed: held straight at 80 it drifted 6 m by the finish
// and struck the arch's post, and steered back to the middle by its distance from it alone, it weaved after the jumps
// until it did.)
test('the bar of the jumps: held to 90 km/h the car passes, and held to 80 and 110; flat out it is too bent, and at a crawl too slow', () => {
  const run = (kmh: number) => {
    const race = raceOf(L('jumps'));
    for (let i = 0; i < 60 * 300 && race.phase !== 'finish'; i++) { raceStep(race, { steer: race.phase === 'run' ? autoDrive(race.car, race.pace, 1).steer : 0, throttle: race.phase === 'run' && race.car.speed < kmh / 3.6 ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP); race.events.length = 0; }
    return judgeFinish(L('jumps'), race.result!.time, race.car.damage, barOf(L('jumps'), 0));
  };
  const at90 = run(90);
  assert.ok(at90.passed, at90.text); assert.ok(Math.abs(at90.figure - L('jumps').par!) < 0.01, `the game's figure, ${at90.figure}`);
  assert.ok(run(80).passed, run(80).text); assert.ok(run(110).passed, run(110).text); assert.match(run(216).text, /too bent/);
  const crawl = run(40);
  assert.ok(!crawl.passed && /the bar is 0:35.0/.test(crawl.text), crawl.text);
});

test('the bars of the stages: the autopilot at 0.8 of the pace passes each with no reset, and at 0.6 does not', () => {
  for (const id of ['corners', 'hairpins', 'snow']) {
    const at = (share: number) => { const race = raceOf(L(id)); const { resets } = runRace(race, autopilot(share)); return { resets, v: judgeFinish(L(id), race.result!.time, race.car.damage, barOf(L(id), paceTime(race.pace, race.st, race.st.finishS ?? 0))) }; };
    const good = at(0.8), slow = at(0.6);
    assert.ok(good.v.passed && good.resets === 0, `${id}: ${good.v.text}`); assert.ok(!slow.v.passed, `${id}: ${slow.v.text}`);
  }
});

test('the box is painted on the straight where the lesson judges it: a line across at each end and one along each side, over the road', () => {
  const l = L('braking'), g = l.goal as Extract<typeof l.goal, { kind: 'box' }>, r = resolveLesson(FIRST_CHOICE, l), st = generateStage(r.def, r.world.land);
  const m = buildBoxMesh(st, g.from, g.to), f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8), p = { i: -1, t: 0, d: 0, s: 0 } as Projection;
  let ends = [0, 0], sides = [0, 0];
  for (let i = 0; i < m.nv; i++) {
    const x = f[i * 8]!, y = f[i * 8 + 1]!, z = f[i * 8 + 2]!;
    projectStage(st, x, z, -1, p);
    const s = p.s - st.startS, q = roadAt(st, p.s);
    assert.ok(s >= g.from - BOX_LINE / 2 - 1e-3 && s <= g.to + BOX_LINE / 2 + 1e-3, `a corner at ${s} m`);
    assert.ok(Math.abs(p.d) <= q.hw - 0.5 + 1e-3, `a corner ${p.d} m across, the road ${q.hw} m to each side`);
    assert.ok(y >= q.y + 0.05 - 1e-3, `over the road: ${y - q.y} m`);
    if (Math.abs(s - g.from) <= BOX_LINE / 2 + 1e-3) ends[0]!++; else if (Math.abs(s - g.to) <= BOX_LINE / 2 + 1e-3) ends[1]!++;
    else sides[p.d < 0 ? 0 : 1]!++;
  }
  assert.ok(ends.every(n => n >= 6) && sides.every(n => n >= 6), `${ends} at the ends, ${sides} along the sides`);
  assert.deepEqual(BOX, [g.from, g.to]); assert.equal(st.finishS - st.startS - g.to, 30, 'its end 30 m short of the finish line');
});
