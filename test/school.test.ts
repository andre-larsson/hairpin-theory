// The driving school (src/game/school.ts): each lesson's track is there, its verdict follows from the figures by the
// rule written here again, and its bar is one that the car passes when driven by a plain rule, and fails by a worse one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { QUARTER_MILE, createMeter, type Measure } from '../src/game/measure.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { BOX, LESSONS, PACE_SHARE, barOf, figureText, judgeBox, judgeFinish, judgeMeasure, lessonKey, lessonOf, type Lesson } from '../src/game/school.ts';
import { BOX_LINE, buildBoxMesh } from '../src/render/stage-mesh.ts';
import { projectStage, roadAt, type Projection } from '../src/sim/stage.ts';
import { STEP } from '../src/game/stepper.ts';
import { paceTime } from '../src/sim/pace.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

const L = (id: string): Lesson => lessonOf(id)!;
const raceOf = (l: Lesson): Race => { const r = resolveLesson(FIRST_CHOICE, l); return createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids: true, auto: true }, r.rivalCar); };

test('the lessons: each on a track that is there, on Earth in the first car as built, whatever the driver has chosen', () => {
  assert.equal(LESSONS.length, 7); assert.equal(new Set(LESSONS.map(l => l.id)).size, 7); assert.equal(new Set(LESSONS.map(lessonKey)).size, 7);
  const other = { ...FIRST_CHOICE, world: 'moon', car: 'electric', weather: 'rain' as const, lab: 'damage', wing: 0.8, rally: 'five-worlds' };
  for (const l of LESSONS) {
    const r = resolveLesson(other, l);
    assert.equal(r.choice, other, l.id); assert.equal(r.home.id, 'earth'); assert.equal(r.env.id, 'earth'); assert.equal(r.base.id, 'rally-car');
    assert.equal(r.vehicle.wing, undefined); assert.ok(r.vehicle.cdA > 0, 'no lab');
    assert.equal(r.def.id, (l.leg.course) + (l.leg.short ? '-sprint' : ''), l.id); assert.ok(r.def.km < 2.7, `${l.id}: ${r.def.km} km`);
    assert.ok(l.task.length > 15 && l.tip.length > 40 && l.name === l.name.toUpperCase());
    assert.equal(!!r.def.test, l.goal.kind !== 'pace', 'a figure is measured on a test track; a stage is judged at its finish');
  }
  assert.equal(lessonOf('nothing'), undefined);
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
  // the box: at rest with all of a car 4 m long between 1160 and 1180 m, within 33 s; past it, not; short of it, or
  // moving, nothing yet; and no figure of the meter judges it
  const box = L('braking');
  assert.deepEqual(box.goal, { kind: 'box', from: 1160, to: 1180, within: 33 });
  assert.deepEqual(judgeBox(box, 1170, 2, 0.1, 31.2), { passed: true, figure: 31.2, text: 'Passed · 31.2 s (the bar is 33.0 s)' });
  assert.equal(judgeBox(box, 1162, 2, 0.1, 31)!.passed, true); assert.equal(judgeBox(box, 1178, 2, 0.1, 31)!.passed, true);
  assert.equal(judgeBox(box, 1161.9, 2, 0.1, 31), null, 'its tail out of the box'); assert.equal(judgeBox(box, 1170, 2, 0.5, 31), null, 'still moving');
  assert.deepEqual(judgeBox(box, 1178.1, 2, 5, 30), { passed: false, figure: 30, text: 'Not yet · past the box: brake sooner' });
  assert.equal(judgeBox(box, 1170, 2, 0.1, 33.5)!.text, 'Not yet · 33.5 s, and the bar is 33.0 s');
  assert.equal(judgeBox(L('loose'), 1170, 2, 0, 1), null);
  for (const m of [sprint(4), stop(30), quarter(13)]) assert.equal(judgeMeasure(box, m), null);
  assert.equal(judgeMeasure(L('loose'), stop(46))!.text, 'Passed · 46.0 m (the bar is 47.0 m)');
  assert.equal(judgeMeasure(L('corners'), sprint(4)), null); assert.equal(judgeMeasure(L('jumps'), { type: 'jump', distance: 20, air: 1 }), null);
  // at the finish
  assert.equal(barOf(L('corners'), 70), 70 / PACE_SHARE); assert.equal(barOf(L('jumps'), 70), 75);
  assert.equal(judgeFinish(L('corners'), 100, 0.5, 70).passed, true); assert.equal(judgeFinish(L('corners'), 100.1, 0, 70).passed, false);
  assert.equal(judgeFinish(L('corners'), 95.04, 0, 70).text, 'Passed · 1:35.0 (the bar is 1:40.0)');
  assert.equal(judgeFinish(L('jumps'), 60, 0.03, 0).passed, true); assert.equal(judgeFinish(L('jumps'), 76, 0, 0).passed, false);
  assert.deepEqual(judgeFinish(L('jumps'), 60, 0.031, 0), { passed: false, figure: 60, text: 'Not yet · the car is too bent: land more gently' });
  // a lesson of a figure that reached the finish without it
  assert.equal(judgeFinish(L('launch'), 20, 0, 0).passed, false); assert.match(judgeFinish(L('braking'), 20, 0, 0).text, /stop in the box/); assert.match(judgeFinish(L('loose'), 20, 0, 0).text, /stop from 100/);
  assert.equal(figureText(L('corners'), 125.96), '2:06.0'); assert.equal(figureText(L('corners'), 59.94), '0:59.9');
});

test('the bars of the straight: flat out and then the brake held passes each; three quarters of the throttle, or a late and gentle brake, does not', () => {
  const figures = (l: Lesson, throttle: number, brake: number, aids = true): Measure[] => {
    const r = resolveLesson(FIRST_CHOICE, l), race = createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids, auto: true }), m = createMeter(), out: Measure[] = [];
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
  for (const id of ['launch', 'loose']) {
    // the poor way: three quarters of the throttle; on gravel six tenths of the brake
    const good = verdict(L(id), figures(L(id), 1, 1)), poor = verdict(L(id), id === 'launch' ? figures(L(id), 0.75, 1) : figures(L(id), 0.5, 0.6));
    assert.ok(good?.passed, `${id}: ${good?.text}`); assert.ok(poor && !poor.passed, `${id}: ${poor?.text}`);
    // not by a hair: a tenth of the bar to spare
    assert.ok(good.figure < barOf(L(id), 0) * 0.95, `${id}: ${good.text}`);
  }
});

test('the bar of the box: flat out, then the brake held where the car stops in the box\'s middle, passes; braking 30 m late is past it, and three quarters of the throttle too slow', () => {
  // the car stops from speed at about 10.5 m/s² with the anti-lock (measured: from 214 km/h in some 170 m), so the rule
  // brakes where v² / 21 m is what is left to the box's middle, `late` m later
  const l = L('braking'), g = l.goal as Extract<typeof l.goal, { kind: 'box' }>, middle = (g.from + g.to) / 2;
  const run = (throttle: number, late: number) => {
    const race = raceOf(l), car = resolveLesson(FIRST_CHOICE, l).vehicle, half = car.bumperStep + car.bumperR;
    let braking = false;
    for (let i = 0; i < 60 * 120 && race.phase === 'run' || race.phase === 'countdown'; i++) {
      const s = race.car.s - race.st.startS, v = race.car.speed;
      if (race.phase === 'run' && !braking && middle + late - s <= v * v / 21) braking = true;
      raceStep(race, { steer: 0, throttle: race.phase === 'run' && !braking ? throttle : 0, brake: braking ? 1 : 0, handbrake: false, analog: true }, STEP);
      race.events.length = 0;
      const verdict = race.phase === 'run' ? judgeBox(l, race.car.s - race.st.startS, half, race.car.speed, race.time + race.penalty) : null;
      if (verdict) return verdict;
    }
    return judgeFinish(l, race.time, 0, 0);
  };
  const good = run(1, 0), late = run(1, 30), slow = run(0.75, 0);
  assert.ok(good.passed && good.figure < g.within * 0.95, good.text);
  assert.match(late.text, /past the box/); assert.ok(!slow.passed && /the bar is/.test(slow.text), slow.text);
});

test('the bar of the jumps: held to 97 km/h the car passes; flat out it is too bent, and at a crawl too slow', () => {
  const run = (kmh: number) => {
    const race = raceOf(L('jumps'));
    for (let i = 0; i < 60 * 300 && race.phase !== 'finish'; i++) { raceStep(race, { steer: 0, throttle: race.phase === 'run' && race.car.speed < kmh / 3.6 ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP); race.events.length = 0; }
    return judgeFinish(L('jumps'), race.result!.time, race.car.damage, 0);
  };
  assert.ok(run(97).passed, run(97).text); assert.match(run(216).text, /too bent/); assert.match(run(50).text, /the bar is 1:15.0/);
});

test('the bars of the stages: the autopilot at 0.8 of the pace passes each with no reset, and at 0.6 does not', () => {
  for (const id of ['corners', 'hairpins', 'snow']) {
    const at = (share: number) => { const race = raceOf(L(id)); const { resets } = runRace(race, autopilot(share)); return { resets, v: judgeFinish(L(id), race.result!.time, race.car.damage, paceTime(race.pace, race.st, race.st.finishS ?? 0)) }; };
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
  assert.deepEqual(BOX, [g.from, g.to]); assert.equal(st.finishS - st.startS - g.to, 20, 'its end 20 m short of the finish line');
});
