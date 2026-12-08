// The stage of the day (src/game/daily.ts): a course drawn from a date, the same for the same day, from the ranges of
// the open courses; every day's road is built, and the autopilot drives a few days' as it drives the courses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, resolve, rowsOf } from '../src/game/choice.ts';
import { DAY, dayOf, dayStage } from '../src/game/daily.ts';
import { createRace } from '../src/game/race.ts';
import { EARTH, MOON, WORLDS } from '../src/sim/environment.ts';
import { buildStage, otherWay } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

const days = (from: string, n: number): string[] => Array.from({ length: n }, (_, k) => { const d = new Date(from + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return dayOf(d); });

test('a day gives the same stage every time, another day another; a day is YYYY-MM-DD', () => {
  assert.deepEqual(dayStage('2026-12-08'), dayStage('2026-12-08'));
  assert.notDeepEqual(dayStage('2026-12-08'), dayStage('2026-12-09'));
  assert.equal(dayStage('2026-12-08').id, 'day-2026-12-08');
  assert.equal(dayOf(new Date(Date.UTC(2026, 11, 8, 23, 59))), '2026-12-08');
  assert.ok(DAY.test('2027-01-31') && !DAY.test('2027-1-31') && !DAY.test('today'));
  assert.throws(() => dayStage('today'), RangeError);
  assert.equal(new Set(days('2026-12-08', 60).map(d => dayStage(d).name)).size > 30, true, 'the names vary');
});

test('every day\'s numbers are within the open courses\' ranges, and no day asks for a surface map with a change of surface', () => {
  for (const day of days('2026-12-08', 365)) {
    const d = dayStage(day);
    assert.ok(d.km >= 5.1 && d.km <= 7.2 && d.hw >= 2.9 && d.hw <= 3.3 && d.relief >= 9 && d.relief <= 22 && d.climb >= 0 && d.climb <= 0.012, day);
    assert.ok(d.crests >= 1 && d.crests <= 6 && d.straight >= 110 && d.straight <= 210 && d.sev.length === 7, day);
    assert.ok(!(d.patches && d.road?.change), day);
    assert.ok(!d.dome && !d.valley && !d.reverse, day);
    if (d.road?.change) assert.equal(d.label, 'TARMAC AND GRAVEL');
  }
});

test('sixty days\' roads are built, and the other way; a few on every world\'s land', () => {
  for (const day of days('2026-12-08', 60)) {
    const st = buildStage(dayStage(day)), r = buildStage(otherWay(dayStage(day)));
    assert.ok(Math.abs(st.finishS - st.startS - dayStage(day).km * 1000) < 1, day); assert.equal(r.finishS - r.startS, st.finishS - st.startS, day);
  }
  for (const day of days('2026-12-08', 60).filter((_, k) => k % 15 === 0)) for (const w of WORLDS) assert.ok(generateStage(dayStage(day), w.land).grid, `${day} on ${w.id}`);
});

test('the autopilot drives a few days\' stages, on Earth and on the Moon, as it drives the courses', () => {
  for (const [day, env, v] of [['2026-12-08', EARTH, RALLY_CAR], ['2027-02-14', EARTH, RALLY_CAR], ['2027-06-01', MOON, setUpFor(ELECTRIC, MOON.gravity)]] as const) {
    const race = createRace(generateStage(dayStage(day), env.land), v, env, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, day); assert.equal(resets, 0, day);
    const k = race.result!.time / race.pace.refTime;
    assert.ok(k > 1.08 && k < 1.2, `${day} on ${env.id}: ${k.toFixed(3)} times the pace`);
  }
});

test('the choice: a day in the address runs its stage, kept under its own best time; the menu offers today\'s', () => {
  const c = choiceOf(new URLSearchParams('day=2026-12-08'));
  assert.equal(c.day, '2026-12-08'); assert.deepEqual(paramsOf(c), [['day', '2026-12-08']]);
  const r = resolve(c);
  assert.equal(r.def.id, 'day-2026-12-08'); assert.equal(r.key, 'day-2026-12-08/earth/rally-car/own');
  assert.equal(choiceOf(new URLSearchParams('day=soon')).day, '');
  assert.equal(resolve({ ...c, reverse: true }).def.id, 'day-2026-12-08-reverse');
  const rows = rowsOf(FIRST_CHOICE, '2026-12-09'), stages = rows.find(x => x.label === 'stage')!, today = stages.items[stages.items.length - 1]!;
  assert.equal(today.name, dayStage('2026-12-09').name); assert.equal(today.current, false); assert.equal(today.choice.day, '2026-12-09');
  const chosen = rowsOf(today.choice, '2026-12-09').find(x => x.label === 'stage')!;
  assert.deepEqual(chosen.items.map(i => i.current).lastIndexOf(true), chosen.items.length - 1);
  assert.equal(chosen.items[0]!.choice.day, '', 'a course in the row leaves the day');
  assert.equal(rowsOf(FIRST_CHOICE).find(x => x.label === 'stage')!.items.length, 6, 'with no day, the courses alone');
});
