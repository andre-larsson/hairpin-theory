// The driving school's courses of the cars and the worlds (src/game/school.ts, AR of docs/PLAN.md): each lesson's bar is
// one that its car passes on its world when driven by a plain rule, with some 5% to spare, and fails by a worse one, as
// the basics' are (test/school.test.ts). The rules' numbers were measured on 2026-12-15 (docs/notes/game.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { QUARTER_MILE, createMeter } from '../src/game/measure.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { LESSONS, barOf, judgeBox, judgeFinish, judgeMeasure, judgeRoad, lessonAssists, lessonOf, variationsOf, chapterOf, type Lesson, type Verdict } from '../src/game/school.ts';
import { assistOptions } from '../src/game/assists.ts';
import { STEP } from '../src/game/stepper.ts';
import { paceTime } from '../src/sim/pace.ts';
import { generateStage } from '../src/sim/world.ts';
import { steerLock } from '../src/sim/physics.ts';
import { roadAt } from '../src/sim/stage.ts';
import { autopilot, runRace } from './support.ts';

const L = (id: string): Lesson => lessonOf(id)!;
// with the assists that the lesson fixes, as the page gives them (main.ts: assistsNow)
const raceOf = (l: Lesson): Race => { const r = resolveLesson(FIRST_CHOICE, l); return createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids: true, auto: true, ...assistOptions(lessonAssists(l)) }, r.rivalCar); };
/** Drives a lesson straight ahead by `rule` (its throttle and brake each tick, or null to stop) for at most 300 s. */
function drive(l: Lesson, rule: (race: Race) => { throttle: number; brake: number } | null, judge: (race: Race) => Verdict | null): Verdict {
  const race = raceOf(l);
  for (let i = 0; i < 300 / STEP && race.phase !== 'finish' && race.phase !== 'done'; i++) {
    const u = race.phase === 'run' ? rule(race) : { throttle: 0, brake: 0 };
    if (!u) break;
    raceStep(race, { steer: 0, throttle: u.throttle, brake: u.brake, handbrake: false, analog: true }, STEP); race.events.length = 0;
    const v = race.phase === 'run' ? judge(race) : null;
    if (v) return v;
  }
  return judgeFinish(l, race.result?.time ?? Infinity, race.car.damage, barOf(l, 0));
}

test('the rear-wheel-drive car\'s quarter mile with no traction control: flat out it spins and fails; feeling for the grip passes, and three quarters of the throttle does not', () => {
  const l = L('rear-launch');
  assert.deepEqual(l.goal, { kind: 'distance', metres: QUARTER_MILE, within: 15.5 }); assert.equal(lessonAssists(l).tc, 0);
  const run = (throttle: (race: Race) => number): Verdict => {
    const m = createMeter(); m.runs([QUARTER_MILE]);
    return drive(l, race => ({ throttle: throttle(race), brake: 0 }), race => m.step(race.car, STEP).map(x => judgeMeasure(l, x)).find(Boolean) ?? null);
  };
  // the rule: the throttle eased as the driven wheels' tread runs more than 2 m/s faster than the car (measured: 14.67 s;
  // 1 m/s gave 15.08 s and 4 m/s 15.33 s; with the traction control flat out did it in 14.58 s)
  const feel = run(race => { const slip = Math.max(...race.car.wheel.map(w => w.omega * race.car.spec.R)) - race.car.speed; return Math.max(0, Math.min(1, 2 - slip / 2)); });
  const flat = run(() => 1), three = run(() => 0.75);
  // the game's own figure, which a result shows where the driver has none (comparedWith)
  assert.ok(Math.abs(feel.figure - l.par!) < 0.01, `the game's figure, ${feel.figure}`);
  assert.ok(feel.passed && feel.figure < 15.5 * 0.95, feel.text);
  // flat out it never passed 54 km/h (measured), and the run ends with no figure
  assert.ok(!flat.passed, flat.text); assert.ok(!three.passed && /the bar is/.test(three.text), three.text);
});

test('the boxes in the electric car, on tarmac and on each world\'s gravel: braking where the car stops in the box\'s middle passes; 30 m later is past it, and two thirds of the throttle too slow', () => {
  // each car's stop from speed, measured with the brake held from flat out at 150 m (2026-12-15): on Earth's tarmac
  // 9.56 m/s², on gravel 8.82; and on 2026-12-17, with the motors and the pack sized for each world (vehicle.ts:
  // withDrive), on the Moon 1.36, Mars 3.05, Titan 1.47 and LHS 1140 b 12.92 (before, 1.37, 3.06, 1.39 and 13.20); the
  // rule brakes where v² / 2a is what is left to the box's middle, `late` m later. (Three quarters of the throttle was
  // the slow rule until then: the Moon's car, 300 kg lighter, is held by its grip, and with three quarters it came
  // within 5.4% of flat out, where the bar is.)
  // (the electric car's box on tarmac, 9.56, was dropped on 2026-12-21, as the user chose)
  const decel: Record<string, number> = { 'box-earth': 8.82, 'box-moon': 1.36, 'box-mars': 3.05, 'box-titan': 1.47, 'box-lhs1140b': 12.92 };
  assert.deepEqual(Object.keys(decel).sort(), LESSONS.filter(l => l.world && l.goal.kind === 'box').map(l => l.id).sort());
  for (const [id, a] of Object.entries(decel)) {
    const l = L(id), g = l.goal as Extract<Lesson['goal'], { kind: 'box' }>, middle = (g.from + g.to) / 2, car = resolveLesson(FIRST_CHOICE, l).vehicle, half = car.bumperStep + car.bumperR;
    const run = (throttle: number, late: number): Verdict => {
      let braking = false;
      return drive(l, race => {
        const s = race.car.s - race.st.startS, v = race.car.speed;
        if (!braking && middle + late - s <= v * v / (2 * a)) braking = true;
        return { throttle: braking ? 0 : throttle, brake: braking ? 1 : 0 };
      }, race => judgeBox(l, race.car.s - race.st.startS, half, race.car.speed, race.time + race.penalty));
    };
    const good = run(1, 0), late = run(1, 30), slow = run(2 / 3, 0);
    assert.ok(Math.abs(good.figure - l.par!) < 0.01, `${id}: the game's figure, ${good.figure}`);
    assert.ok(good.passed && good.figure < g.within * 0.95, `${id}: ${good.text}`);
    assert.match(late.text, /past the box/, id); assert.ok(!slow.passed && /the bar is/.test(slow.text), `${id}: ${slow.text}`);
  }
});

test('the jumps in the electric car on Earth, Mars and LHS 1140 b: held to a speed it passes; flat out it is too bent on Earth and LHS 1140 b and at the edge on Mars, and slower still too slow', () => {
  const held = (l: Lesson, kmh: number): Verdict => drive(l, race => ({ throttle: race.car.speed < kmh / 3.6 ? 1 : 0, brake: 0 }), () => null);
  // [lesson, a speed that passes, what flat out gives, a speed too slow], measured: on Earth 33.5 s with 0.015 of
  // damage held to 80, 0.29 flat out, 43.4 s at 60; on Mars 37.6 s held to 80 (75 to 90 km/h pass), flat out 48.2 s
  // with 0.021 and the car put back on the road once (longer flights, and no drive in the air), 47.3 s at 60; on LHS
  // 1140 b 33.1 s held to 80, 0.63 flat out, 43.3 s at 60 (on Mars and LHS 1140 b since 2026-12-17, with the motors and
  // the pack sized for each: vehicle.ts, withDrive; on Mars before, 48.8 s held to 60 and 53.7 s flat out, bar 51.5 s).
  // On Mars flat out lands at the edge of the damage's bar, 0.03: since 2026-12-20, with the panel that faces the sky
  // and its 13 kg (vehicle.ts: withSkyPanel), 49.7 s with 0.054, too bent; held to 80 37.63 s, at 60 61.3 s. Since
  // 2026-12-21, with the third jump 16 m to each side (proving.ts: SCHOOL_JUMPS), flat out there passes at the edge,
  // 36.5 s with 0.022 of damage: the second jump throws the car 3.7 s and it comes down 38° nose down, and the third
  // 2.9 s where it threw it 4.0 s; steered as the autopilot steers, it comes down from the third rolled 40° and strikes
  // the finish's arch, 0.47 (docs/notes/game.md: The jumps made more lenient). Until then a pass's text, which says
  // what the bar is, matched what flat out and the crawl were held to.
  for (const [id, pass, flat, crawl] of [['jumps-earth', 80, 'too bent', 60], ['jumps-mars', 80, 36.5, 60], ['jumps-lhs1140b', 80, 'too bent', 60]] as const) {
    const l = L(id), good = held(l, pass);
    assert.ok(Math.abs(good.figure - l.par!) < 0.01, `${id}: the game's figure, ${good.figure}`);
    assert.ok(good.passed && good.figure < (l.goal as { within: number }).within * 0.95, `${id}: ${good.text}`);
    const fast = held(l, 216), slow = held(l, crawl);
    if (flat === 'too bent') assert.ok(!fast.passed && /too bent/.test(fast.text), `${id} flat out: ${fast.text}`);
    else assert.ok(fast.passed && Math.abs(fast.figure - flat) < 0.1, `${id} flat out: ${fast.text}`);
    assert.ok(!slow.passed && /the bar is/.test(slow.text), `${id} at ${crawl}: ${slow.text}`);
  }
});

test('the gearing (the setup): flat out the car comes too short to reach 200 km/h; one step longer or more it does, within the bar, and short of flat out it does not', () => {
  const l = L('gearing');
  assert.deepEqual(l.setup, { key: 'gearing', start: 2 }); assert.deepEqual(l.goal, { kind: 'sprint', to: 200, within: 24 });
  // flat out, steered gently back to the middle of the straight (the car drifts a few metres over 1.2 km)
  const run = (setting: number | undefined, throttle = 1): Verdict => {
    const r = resolveLesson(FIRST_CHOICE, l, setting), race = createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids: true, auto: true, ...assistOptions(lessonAssists(l)) }, r.rivalCar), m = createMeter();
    for (let i = 0; i < 60 / STEP && race.phase !== 'finish'; i++) {
      raceStep(race, { steer: Math.max(-0.3, Math.min(0.3, -race.car.d * 0.1)), throttle: race.phase === 'run' ? throttle : 0, brake: 0, handbrake: false, analog: true }, STEP); race.events.length = 0;
      const v = race.phase === 'run' ? m.step(race.car, STEP).map(x => judgeMeasure(l, x)).find(Boolean) : null;
      if (v) return v;
    }
    return judgeFinish(l, race.result?.time ?? Infinity, race.car.damage, barOf(l, 0));
  };
  // as it comes (the shortest): top gear ends at 193 km/h (measured), and the run ends with no figure
  assert.equal(run(undefined).text, 'Not yet · the car never reached 200 km/h'); assert.equal(run(2).text, run(undefined).text);
  // one step longer, stock and longer: 22.06, 21.92, 22.07 and 22.36 s (measured), within the bar by 5%
  for (const n of [1, 0, -1, -2]) { const v = run(n); assert.ok(v.passed && v.figure < 24 * 0.95, `${n}: ${v.text}`); }
  assert.ok(Math.abs(run(0).figure - l.par!) < 0.01, `the game's figure, ${run(0).figure}`);
  // nine tenths of the throttle tops out short of 200 whatever the gearing
  assert.equal(run(0, 0.9).text, 'Not yet · the car never reached 200 km/h');
});

test('the wing (the setup) on Titan: with no aero kit no speed both keeps the car on the bend\'s road and comes within the bar; with the kit at each step a driver who holds it does, with 2% to spare', () => {
  const l = L('wing');
  assert.deepEqual(l.setup, { key: 'wing', start: -1 }); assert.deepEqual(l.goal, { kind: 'road', within: 49 }); assert.equal(l.world, 'titan');
  // steered at the road 6 m and half a second ahead, as a driver looks, with the throttle holding `kmh` (flat out where
  // the car does not reach it); judged as the page judges it: off the road at once, else at the finish
  const run = (setting: number | undefined, kmh: number): Verdict => {
    const r = resolveLesson(FIRST_CHOICE, l, setting), race = createRace(generateStage(r.def, r.world.land), r.vehicle, r.env, { aids: true, auto: true, ...assistOptions(lessonAssists(l)) }, r.rivalCar);
    for (let i = 0; i < 120 / STEP; i++) {
      const c = race.car, v = Math.max(1, c.speedF), q = roadAt(race.st, c.s + 6 + v * 0.5), dx = q.x - c.pos[0], dz = q.z - c.pos[2];
      const steer = Math.max(-1, Math.min(1, Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz) / steerLock(c, v) * 1.3));
      raceStep(race, { steer, throttle: race.phase === 'run' ? Math.max(0, Math.min(1, (kmh / 3.6 - c.speed) * 2 + 0.5)) : 0, brake: 0, handbrake: false, analog: true }, STEP);
      for (const e of race.events) if (e.type === 'finish') return judgeFinish(l, e.time, c.damage, barOf(l, 0));
      race.events.length = 0;
      const off = race.phase === 'run' ? judgeRoad(l, c.d, r.def.hw, race.time) : null;
      if (off) return off;
    }
    return judgeFinish(l, Infinity, 0, barOf(l, 0));
  };
  // with no kit (as it comes): at 35 km/h and under it keeps to the road, and comes past the bar by more than the
  // 2.5% that the inside line would save (a bend of 180° at the limit takes a time as the square root of its radius,
  // and its inside is 95 m from the centre, its middle 100); over it the car leaves the road (measured: 35.0 km/h at
  // most, in 51.0 s, on 2026-12-17 with the car's motors and pack sized for Titan, 300 kg lighter: before, 35.06 km/h)
  for (const kmh of [30, 33, 35]) { const v = run(undefined, kmh); assert.ok(!v.passed && v.figure > 49 / Math.sqrt(0.95), `${kmh} km/h: ${v.text}`); }
  for (const kmh of [37, 40, 50]) assert.match(run(-1, kmh).text, /off the road/, `${kmh} km/h`);
  // with the kit, on the road all the way and within the bar: at Low and Medium flat out, 46.4 and 45.8 s; at High,
  // whose wing presses the rear more (vehicle.ts: withKit), flat out runs wide, and held to 40 km/h 47.0 s, and at 41
  // off the road (measured on 2026-12-17, with the kit's 18 kg and the motors and pack sized for Titan: with the kit's
  // mass alone, 48.62, 48.57 and 48.83 s, with the bar at 50 s; before it, 48.47, 48.40 and 48.53 s)
  for (const [n, kmh] of [[0, 200], [0.5, 200], [1, 40]] as const) { const v = run(n, kmh); assert.ok(v.passed && v.figure < 49 * 0.98, `${n}: ${v.text}`); }
  assert.match(run(1, 200).text, /off the road/, 'High, flat out');
  assert.ok(Math.abs(run(0.5, 200).figure - l.par!) < 0.05, `the game's figure, ${run(0.5, 200).figure}`);
});

test('the stages of the cars and the worlds: the autopilot at 0.8 of the pace passes each with no reset, and at 0.6 does not', () => {
  // (each step on a stage but a chapter's first and the hairpins: the cars' and the worlds')
  for (const l of LESSONS.filter(x => x.goal.kind === 'pace' && variationsOf(chapterOf(x))[0] !== x && x.id !== 'hairpins')) {
    const at = (share: number) => { const race = raceOf(l); const { resets } = runRace(race, autopilot(share)); return { resets, v: judgeFinish(l, race.result!.time, race.car.damage, barOf(l, paceTime(race.pace, race.st, race.st.finishS ?? 0))) }; };
    const good = at(0.8), slow = at(0.6);
    assert.ok(good.v.passed && good.resets === 0, `${l.id}: ${good.v.text}`); assert.ok(!slow.v.passed, `${l.id}: ${slow.v.text}`);
  }
});
