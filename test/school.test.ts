// The driving school (src/game/school.ts): each lesson's track is there, its verdict follows from the figures by the
// rule written here again, and its bar is one that the car passes when driven by a plain rule, and fails by a worse one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { createMeter, type Measure } from '../src/game/measure.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { LESSONS, PACE_SHARE, barOf, figureText, judgeFinish, judgeMeasure, lessonKey, lessonOf, type Lesson } from '../src/game/school.ts';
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
  assert.deepEqual(judgeMeasure(L('launch'), sprint(5.2)), { passed: true, figure: 5.2, text: 'Passed · 5.2 s (the bar is 6.0 s)' });
  assert.equal(judgeMeasure(L('launch'), sprint(6))!.passed, true); assert.equal(judgeMeasure(L('launch'), sprint(6.01))!.passed, false);
  assert.equal(judgeMeasure(L('launch'), sprint(6.4))!.text, 'Not yet · 6.4 s, and the bar is 6.0 s');
  assert.equal(judgeMeasure(L('launch'), { type: 'sprint', to: 200, time: 3 }), null); assert.equal(judgeMeasure(L('launch'), stop(10)), null);
  assert.equal(judgeMeasure(L('braking'), stop(42))!.passed, true); assert.equal(judgeMeasure(L('braking'), stop(42.1))!.passed, false);
  assert.equal(judgeMeasure(L('loose'), stop(46))!.text, 'Passed · 46.0 m (the bar is 47.0 m)'); assert.equal(judgeMeasure(L('braking'), sprint(4)), null);
  assert.equal(judgeMeasure(L('corners'), sprint(4)), null); assert.equal(judgeMeasure(L('jumps'), { type: 'jump', distance: 20, air: 1 }), null);
  // at the finish
  assert.equal(barOf(L('corners'), 70), 70 / PACE_SHARE); assert.equal(barOf(L('jumps'), 70), 75);
  assert.equal(judgeFinish(L('corners'), 100, 0.5, 70).passed, true); assert.equal(judgeFinish(L('corners'), 100.1, 0, 70).passed, false);
  assert.equal(judgeFinish(L('corners'), 95.04, 0, 70).text, 'Passed · 1:35.0 (the bar is 1:40.0)');
  assert.equal(judgeFinish(L('jumps'), 60, 0.03, 0).passed, true); assert.equal(judgeFinish(L('jumps'), 76, 0, 0).passed, false);
  assert.deepEqual(judgeFinish(L('jumps'), 60, 0.031, 0), { passed: false, figure: 60, text: 'Not yet · the car is too bent: land more gently' });
  // a lesson of a figure that reached the finish without it
  assert.equal(judgeFinish(L('launch'), 20, 0, 0).passed, false); assert.match(judgeFinish(L('braking'), 20, 0, 0).text, /stop from 100/);
  assert.equal(figureText(L('corners'), 125.96), '2:06.0'); assert.equal(figureText(L('corners'), 59.94), '0:59.9');
});

test('the bars of the straight: flat out and then the brake held passes each; half throttle, or a late and gentle brake, does not', () => {
  const figures = (l: Lesson, throttle: number, brake: number, aids = true): Measure[] => {
    const r = resolveLesson(FIRST_CHOICE, l), race = createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids, auto: true }), m = createMeter(), out: Measure[] = [];
    let braking = false;
    for (let i = 0; i < 60 * 80 && race.phase !== 'finish'; i++) {
      if (race.car.speed > 30) braking = true;
      raceStep(race, { steer: 0, throttle: race.phase === 'run' && !braking ? throttle : 0, brake: braking ? brake : 0, handbrake: false, analog: true }, STEP);
      if (race.phase === 'run') out.push(...m.step(race.car, STEP));
      race.events.length = 0;
      if (braking && race.car.speed < 0.2) break;
    }
    return out;
  };
  const verdict = (l: Lesson, ms: Measure[]) => ms.map(m => judgeMeasure(l, m)).find(Boolean) ?? null;
  for (const id of ['launch', 'braking', 'loose']) {
    // the poor way: half throttle; on tarmac the wheels locked, with no anti-lock; on gravel six tenths of the brake
    const good = verdict(L(id), figures(L(id), 1, 1)), poor = verdict(L(id), id === 'braking' ? figures(L(id), 1, 1, false) : figures(L(id), 0.5, 0.6));
    assert.ok(good?.passed, `${id}: ${good?.text}`); assert.ok(poor && !poor.passed, `${id}: ${poor?.text}`);
    // not by a hair: a tenth of the bar to spare
    assert.ok(good.figure < barOf(L(id), 0) * 0.95, `${id}: ${good.text}`);
  }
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
