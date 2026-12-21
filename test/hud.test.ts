// The HUD as data (src/ui/hud.ts): the arrow of a call against its bend written out again, what the HUD shows of a
// race at its moments, the car's state only where it matters, and the help by the device that drives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STAGES, roadAt, type Note } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES } from '../src/sim/vehicle.ts';
import { makeCar } from '../src/sim/physics.ts';
import { autopilot } from './support.ts';
import { BEND, arrowOf, distanceText, doneHelp, drivingHelp, guideCaption, hintText, hudOf, lampsOf, pausedHelp, replayHelp, replayHud, revsOf, statusOf, warningOf, wreckOf, wreckTint } from '../src/ui/hud.ts';
import { stripAt } from '../src/game/route.ts';
import { createRecording, createReplay, record } from '../src/game/replay.ts';

const turn = (sev: number, dir: number): Note => ({ s: 0, s1: 10, kind: 'turn', dir, sev, text: `${sev} ${dir > 0 ? 'RIGHT' : 'LEFT'}`, sub: '', dist: 0, icon: 'turn', spoken: '' });
const numbers = (text: string): number[] => text.match(/-?\d+(\.\d+)?/g)!.map(Number);

test('the arrow of a turn: its head points along the bend its severity has, to its side, and it fits its box', () => {
  for (let sev = 0; sev <= 6; sev++) for (const dir of [1, -1]) {
    const a = arrowOf(turn(sev, dir))!, d = numbers(a.d), head = numbers(a.head);
    // the path's last point is the lead's end; the head's first point is its tip, and its base is across the heading
    const end = d.slice(-2), tip = head.slice(0, 2), b1 = head.slice(2, 4), b2 = head.slice(4, 6);
    const hx = tip[0]! - end[0]!, hy = tip[1]! - end[1]!, len = Math.hypot(hx, hy), bend = BEND[sev]! * Math.PI / 180;
    // the heading after the bend, with y down: a right turn of a degrees from straight up
    assert.ok(Math.abs(hx / len - dir * Math.sin(bend)) < 0.01 && Math.abs(hy / len + Math.cos(bend)) < 0.01, `severity ${sev}, dir ${dir}: the head points ${hx / len}, ${hy / len}`);
    assert.ok(Math.abs((b1[0]! + b2[0]!) / 2 - end[0]!) < 0.1 && Math.abs((b1[1]! + b2[1]!) / 2 - end[1]!) < 0.1, 'the head sits on the lead\'s end');
    // the stem goes straight up from its foot
    assert.equal(d[0], d[2]); assert.ok(d[3]! < d[1]!);
    for (const x of [...d, ...head]) assert.ok(x > -1 && x < 101, `severity ${sev}: ${x} is out of the box`);
  }
  // a left turn is a right turn mirrored about the box's middle
  // (the base's two corners change places in the mirror)
  const r = numbers(arrowOf(turn(3, 1))!.head).map((x, i) => i % 2 ? x : 100 - x), l = numbers(arrowOf(turn(3, -1))!.head);
  [0, 1, 4, 5, 2, 3].forEach((j, i) => assert.ok(Math.abs(r[j]! - l[i]!) < 0.11, `the head's ${i}th number: ${r[j]} mirrored, and ${l[i]}`));
  assert.equal(arrowOf({ ...turn(3, 1), kind: 'crest', sev: undefined }), null);
});

test('the HUD of a race: the count before GO, then the call the car comes to, the speed, the splits and the result', () => {
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true });
  const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  assert.equal(hudOf(race, '', false, null).count, 'ready');
  while (race.count > 2.5) raceStep(race, idle, STEP);
  assert.equal(hudOf(race, '', false, null).count, '3');
  while (race.phase === 'countdown') raceStep(race, idle, STEP);
  assert.equal(hudOf(race, '', false, null).count, 'go');
  const drive = autopilot(0.9), strip = hudOf(race, '', false, null).strip, len = race.st.finishS - race.st.startS;
  let seenCall = false, seenSplit = false;
  while (race.phase !== 'done') {
    raceStep(race, race.phase === 'run' ? drive(race) : idle, STEP); race.events.length = 0;
    const h = hudOf(race, 'a message', false, { time: 1, splits: [0.5, 0.75] });
    assert.deepEqual([h.aids, h.aidHint], [[], '']);
    assert.equal(h.speed, String(Math.round(Math.abs(race.car.speedF) * 3.6)));
    assert.ok(h.progress >= 0 && h.progress <= 1);
    // the stage's strip, made once, with the car on it as high up it as it has come, and the way driven in tenths of
    // a kilometre, cut down
    assert.equal(h.strip, strip);
    assert.ok(Math.abs(h.at[1] - 100 * (1 - h.progress)) < 1e-9);
    if (!race.result) assert.equal(h.distance, `${(Math.floor(h.progress * len / 100) / 10).toFixed(1)} / ${(len / 1000).toFixed(1)} km`);
    const first = race.called[0];
    if (!race.result && first) { seenCall = true; assert.equal(h.call, first.sub ? `${first.text} · ${first.sub}` : first.text); }
    if (!race.result && race.splits.length) {
      seenSplit = true;
      // the split against the best run's at the same point: far slower than a best of 0.5 s
      assert.equal(h.split?.label, `Split ${race.splits.length}`); assert.match(h.split!.delta, /^\+\d+\.\d$/); assert.equal(h.split!.ahead, false);
    }
  }
  assert.ok(seenCall && seenSplit);
  const done = hudOf(race, '', false, null), place = race.result!.standings.findIndex(s => s.you) + 1;
  assert.equal(done.call, `${place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : place + 'th'} of ${race.result!.standings.length}`);
  assert.equal(done.split?.label, 'Finish'); assert.equal(done.split?.delta, '');
  assert.equal(done.arrow, null); assert.equal(done.next, '');
  // over the line, the car at the top of the strip, and the whole stage driven
  assert.equal(done.progress, 1); assert.deepEqual(done.at, stripAt(strip, 1)); assert.equal(done.distance, '6.4 / 6.4 km');
});

test('the way driven: in tenths of a kilometre, cut down, so that the whole shows only over the line', () => {
  assert.equal(distanceText(0, 6400), '0.0 / 6.4 km');
  assert.equal(distanceText(0.5, 6400), '3.2 / 6.4 km');
  assert.equal(distanceText(0.999, 6400), '6.3 / 6.4 km');
  assert.equal(distanceText(1, 6400), '6.4 / 6.4 km');
  // a stage that is not a whole tenth long: its length rounded, and the way driven never more than it
  assert.equal(distanceText(0.999, 2260), '2.2 / 2.3 km');
  assert.equal(distanceText(1, 2260), '2.3 / 2.3 km');
  assert.equal(distanceText(0.999, 2340), '2.3 / 2.3 km');
});

test('a replay\'s HUD has the run\'s strip, with the car on it as far along as the record has it', () => {
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true }), rec = createRecording(race.car), drive = autopilot(0.9);
  const idle = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  while (race.phase !== 'done' && race.time < 20) { raceStep(race, race.phase === 'run' ? drive(race) : idle, STEP); record(rec, race); race.events.length = 0; }
  const replay = createReplay(rec), m = replay.seek(replay.last), h = replayHud(m, replay.car, race.st, '');
  // a replay has no stopping guide, and no caption for it
  assert.equal(h.guide, '');
  assert.equal(h.strip, hudOf(race, '', false, null).strip, 'the same strip as the run\'s');
  assert.ok(m.progress > 0.05 && Math.abs(h.at[1] - 100 * (1 - m.progress)) < 1e-9, `${m.progress} of the way`);
});

test('the car\'s state shows only what matters: cold tyres, a battery, damage; nothing on the reference\'s car at rest', () => {
  const st = generateStage(STAGES[0]!);
  const gas = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }).car, ev = createRace(st, ELECTRIC, EARTH, { aids: true, auto: true }).car;
  assert.deepEqual(statusOf(gas), [], 'the reference\'s car has no tyre heat, no battery and no damage');
  const lines = statusOf(ev);
  assert.deepEqual(lines.map(l => [l.label, l.tone]), [['Tyres', 'cold'], ['Battery', '']], 'the electric car starts on cold tyres, with its battery');
  for (const w of ev.wheel) w.tyreTemp = ev.tyreBase + ev.tyreWindow!.warm;
  assert.deepEqual(statusOf(ev).map(l => l.label), ['Battery'], 'warm tyres are not shown');
  ev.damage = 0.23; ev.parts.flat[1] = 1;
  const hurt = statusOf(ev).find(l => l.label === 'Damage');
  assert.equal(hurt?.value, 'body 23% · flat FR');
});

test('the help names the keys, or the gamepad\'s buttons once a gamepad drives', () => {
  // the result's line with the keys, as the page said it before the HUD
  assert.equal(hintText(doneHelp('keys', false, 'drive it again')), 'Enter: drive it again · V: see it again · Esc: the menu');
  assert.equal(hintText(doneHelp('keys', true, 'the next stage')), 'Enter: the next stage · V: see it again');
  // a portal track has no replay and no ghost
  assert.equal(hintText(doneHelp('keys', false, 'drive it again', false)), 'Enter: drive it again · Esc: the menu');
  assert.ok(!drivingHelp('keys', { manual: false, rally: false, auto: false, portals: true }).some(h => h.key === 'G' || h.key === 'F'));
  assert.equal(hintText(doneHelp('pad', false, 'drive it again')), 'Start: drive it again · X: see it again · B: the menu');
  assert.equal(hintText(pausedHelp('pad', true)), 'Start: go on · B: the menu', 'a rally\'s stage is not started again');
  assert.equal(hintText(pausedHelp('keys', false, true)), 'P: go on · .: one tick · Enter: start again · Esc: the menu', 'for testing, a tick at a time');
  // no key of the keyboard among the gamepad's, and none of the gamepad's among the keys
  const pad = new Set(['LS', 'RS', 'RT', 'LT', 'A', 'B', 'X', 'Y', 'Back', 'Start', 'RB LB', '◂ ▸', '▴ ▾']);
  for (const o of [{ manual: true, rally: true, auto: false }, { manual: false, rally: false, auto: false }, { manual: false, rally: false, auto: true }, { manual: true, rally: false, auto: false, lab: true }]) {
    for (const h of [...drivingHelp('pad', o), ...replayHelp('pad', o.rally, 10)]) assert.ok(pad.has(h.key), `${h.key} is not a button of the gamepad`);
    for (const h of [...drivingHelp('keys', o), ...replayHelp('keys', o.rally, 10)]) assert.ok(!pad.has(h.key), `${h.key} is a button of the gamepad`);
  }
  // the autopilot drives: no key or button that drives is offered
  assert.ok(!drivingHelp('keys', { manual: true, rally: false, auto: true }).some(h => /drive|handbrake|shift/.test(h.does)));
  assert.ok(!drivingHelp('pad', { manual: true, rally: false, auto: true }).some(h => /steer|throttle|brake|shift/.test(h.does)));
  // in the lab its panel's keys; on the gamepad in place of the aids, which the d-pad sets elsewhere
  for (const d of ['keys', 'pad'] as const) for (const lab of [true, false]) {
    const does = drivingHelp(d, { manual: false, rally: false, auto: false, lab }), all = does.map(h => h.key);
    assert.equal(does.some(h => h.does === 'the panel'), lab); assert.equal(new Set(all).size, all.length, 'no key does two things');
  }
  // with the gears by hand, a way to shift
  assert.ok(drivingHelp('keys', { manual: true, rally: false, auto: false }).some(h => h.key === 'E Q'));
  assert.ok(drivingHelp('pad', { manual: true, rally: false, auto: false }).some(h => h.key === 'RB LB'));
});

test('the rev counter: the dial ends at the first thousand past the redline and 500 more, a tick each thousand; the electric car has its motor\'s top speed and no redline; only a turbo has boost', () => {
  for (const v of VEHICLES) {
    const r = revsOf({ spec: v, rpm: 0, boost: 0.5 });
    if (v.powertrain === 'combustion') {
      // the rally car: redline 7400, so a dial of 8000 with 7 ticks and the redline at 0.925 of it
      const top = Math.ceil((v.redline + 500) / 1000) * 1000;
      assert.ok(top - v.redline >= 500 && top - v.redline < 1500, v.name);
      assert.equal(r.red, v.redline / top); assert.equal(r.ticks.length, top / 1000 - 1);
      assert.equal(revsOf({ spec: v, rpm: v.redline, boost: 0 }).share, v.redline / top);
      assert.equal(r.boost, v.turbo > 0 ? 0.5 : null, v.name);
    } else {
      const m = (v.rear ?? v.front)!;
      assert.equal(r.red, null); assert.equal(r.boost, null);
      assert.equal(revsOf({ spec: v, rpm: m.maxRpm, boost: 0 }).share, 1);
      assert.ok(r.ticks.length >= 4 && r.ticks.length <= 9, `${r.ticks.length} ticks`);
    }
    // the ticks are even, inside the dial, and the revs stay on it
    r.ticks.forEach((t, i) => assert.ok(Math.abs(t - (i + 1) * r.ticks[0]!) < 1e-12 && t < 1));
    assert.equal(revsOf({ spec: v, rpm: 1e6, boost: 2 }).share, 1); assert.equal(revsOf({ spec: v, rpm: -5, boost: 0 }).share, 0);
  }
  assert.equal(revsOf({ spec: RALLY_CAR, rpm: 0, boost: 0 }).red, 0.925);
});

test('the lamps: an aid that is off, or all aids off, has none; one that is on is idle until it acts', () => {
  const on = { aids: true, abs: 2, tc: 2 }, acting = { absOn: true, tcOn: false };
  assert.deepEqual(lampsOf(acting, on), { abs: 'on', tc: 'idle' });
  assert.deepEqual(lampsOf(acting, { ...on, abs: 0 }), { abs: '', tc: 'idle' });
  assert.deepEqual(lampsOf({ absOn: true, tcOn: true }, { ...on, aids: false }), { abs: '', tc: '' });
  // Standard, which the step is given as no level at all
  assert.deepEqual(lampsOf({ absOn: false, tcOn: true }, { aids: true }), { abs: 'idle', tc: 'on' });
});

test('the car from above: none while whole; a flat tyre broken, a bent arm by its angle, the body\'s faces by what they took', () => {
  const car = makeCar(generateStage(STAGES[0]!), RALLY_CAR, EARTH);
  assert.equal(wreckOf(car), null);
  car.damage = 0.22; car.parts.faces = [0.2, 0, 0, 0, 0.02]; car.parts.flat[3] = 1; car.parts.damper[0] = 0.4; car.pull = -1.5 * Math.PI / 180; car.parts.rearToe[0] = 6 * Math.PI / 180;
  const w = wreckOf(car)!;
  // each face by what it lost of its parts (a crush of 26 cm: 61%), and below that by its share (2%)
  assert.ok(Math.abs(w.faces[0]! - (0.2 / (0.035 * 21.6) - 0.05) / 0.35) < 1e-12, 'the nose: ' + w.faces[0]);
  assert.deepEqual(w.faces.slice(1), [0, 0, 0, 0.02]);
  assert.deepEqual(w.tyres, [0, 0, 0, 1]); assert.equal(w.dampers[0], 0.4);
  assert.ok(Math.abs(w.steering - 0.5) < 1e-12); assert.deepEqual(w.toe, [1, 0]); assert.equal(w.gearbox, 0);
  car.parts.lost = 0b100; assert.equal(wreckOf(car)!.gearbox, 1);
  // a service that mends the body and leaves the radiator: the car from above stays, with the body whole
  car.damage = 0; car.pull = 0; car.parts = { ...car.parts, radiator: 0.4, faces: [0, 0, 0, 0, 0] };
  assert.deepEqual(wreckOf(car)!.faces, [0, 0, 0, 0, 0]); assert.equal(wreckOf(car)!.radiator, 0.4);
});

test('the car from above is tinted by how broken a part is: barely at 2%, amber at a third, red when it is gone', () => {
  // amber over the whole colour by x / 0.3, and red over that by (x - 0.3) / 0.5, each at most all of it
  const law = (x: number): { amber: number; hot: number } => ({ amber: Math.min(1, Math.max(0, x / 0.3)), hot: Math.min(1, Math.max(0, (x - 0.3) / 0.5)) });
  for (const x of [0, 0.02, 0.1, 0.29, 0.3, 0.55, 0.8, 1]) {
    const t = wreckTint(x), l = law(x);
    assert.ok(Math.abs(t.amber - l.amber) < 1e-12 && Math.abs(t.hot - l.hot) < 1e-12, `${x}: ${JSON.stringify(t)}`);
  }
  assert.ok(wreckTint(0.02).amber < 0.07 && wreckTint(0.02).hot === 0);      // 2% of the body: a fifteenth of the amber
  assert.deepEqual(wreckTint(1), { amber: 1, hot: 1 });      // a flat tyre
});

test('at the finish the place among the rivals, and none where there are none (practice)', () => {
  const r = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true });
  r.result = { time: 300, penalty: 0, splits: [100, 200], standings: [{ name: 'A. B', time: 290, you: false }, { name: 'YOU', time: 300, you: true }] };
  assert.equal(hudOf(r, '', false, null).call, '2nd of 2');
  r.result = { ...r.result, standings: [{ name: 'YOU', time: 300, you: true }] };
  assert.equal(hudOf(r, '', false, null).call, '');
});

test('a split behind a car placed along the stage shows nothing, and the next shows its own number', () => {
  const r = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true });
  r.splits.push(NaN);
  const best = { time: 300, splits: [100, 200] };
  assert.equal(hudOf(r, '', false, best).split, null);
  r.splits.push(150);
  assert.deepEqual(hudOf(r, '', false, best).split, { label: 'Split 2', time: '02:30.0', delta: '−50.0', ahead: true });
});

test('a car stuck on the road with its motors held back by their heat is told to wait for them to cool, not to reset', () => {
  const r = createRace(generateStage(STAGES[0]!), ELECTRIC, EARTH, { aids: true, auto: false }), c = r.car, hot = ELECTRIC.rear!.heat.hot;
  assert.equal(warningOf(r, 'keys'), '');
  c.motorTemp[1] = hot + 10;
  assert.match(warningOf(r, 'keys'), /motors are held back/, 'moving, the heat as before');
  r.stuck = true;
  assert.equal(warningOf(r, 'keys'), 'The motors are too hot: wait for them to cool');
  // just inside the edge where a standing car is off the road (race.ts: 0.8 m past it), and just past it
  const hw = roadAt(r.st, c.s).hw;
  c.d = hw + 0.79; assert.match(warningOf(r, 'pad'), /wait for them to cool/);
  c.d = -(hw + 0.81); assert.equal(warningOf(r, 'pad'), 'Back: back on the road', 'off the road a reset is what helps');
  c.d = 0; c.motorTemp[1] = hot - 1; assert.equal(warningOf(r, 'keys'), 'R: back on the road', 'motors that give all their current do not hold it');
  r.wrongWay = true; assert.equal(warningOf(r, 'keys'), 'Wrong way');
  // a car with an engine is put back as before
  const g = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: false });
  g.stuck = true; assert.equal(warningOf(g, 'keys'), 'R: back on the road');
});

test('the stopping guide\'s caption: what its white bars are, before the brake is held and while it is; none where it is not on the road', () => {
  assert.equal(guideCaption(false), 'White bars: where you\'d stop if you braked fully now');
  assert.equal(guideCaption(true), 'White bars: where you\'ll stop if you keep braking fully');
  const race = createRace(generateStage(STAGES[0]!), RALLY_CAR, EARTH, { aids: true, auto: true });
  assert.equal(hudOf(race, '', false, null).guide, '', 'none unless the page gives one');
  assert.equal(hudOf(race, '', false, null, [], '', null, guideCaption(true)).guide, guideCaption(true));
});
