// The test tracks (src/game/proving.ts): a straight, a straight with jumps, and open ground, each on three surfaces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, resolve } from '../src/game/choice.ts';
import { JUMPS, OPEN_HALF, TEST_GROUNDS, TEST_KINDS, testStage } from '../src/game/proving.ts';
import { ROAM_EDGE, createRace, raceStep } from '../src/game/race.ts';
import { EARTH, MOON, WORLDS } from '../src/sim/environment.ts';
import type { Input } from '../src/sim/physics.ts';
import { DS, ZONE_OFF, ZONE_ROAD, groundAt, liftSpeed, roadAt, type Ground } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const STEP = 1 / 60, g = {} as Ground;
const at = (st: ReturnType<typeof generateStage>, s: number, d: number, hint = -1): Ground => { const q = roadAt(st, s); return groundAt(st, q.x - q.tz * d, q.z + q.tx * d, hint, g); };

test('each test track is a level straight with nothing to hit but its gates, on each surface, with an id of its own', () => {
  const ids = new Set<string>();
  for (const k of TEST_KINDS) for (const s of TEST_GROUNDS) {
    const def = testStage(k, s), st = generateStage(def);
    ids.add(def.id); assert.equal(def.surface, s); assert.equal(st.segs.length, 1); assert.equal(st.segs[0]!.type, 's');
    assert.ok(Math.abs(st.finishS - st.startS - def.km * 1000) < 1e-9);
    // straight: every sample's direction is the first's; level: the road is at one height but over a jump
    for (let i = 1; i < st.n; i++) assert.ok(Math.abs(st.tx[i]! - st.tx[0]!) < 1e-6 && Math.abs(st.tz[i]! - st.tz[0]!) < 1e-6);
    const off = (i: number): boolean => st.crests.some(c => Math.abs(i * DS - c.s) < c.w);
    for (let i = 0; i < st.n; i++) if (!off(i)) assert.ok(Math.abs(st.py[i]! - st.py[0]!) < 1e-6, `${def.id}: ${st.py[i]} at ${i * DS} m`);
    assert.ok(st.dl.every(x => x === 0) && st.dr.every(x => x === 0) && st.bank.every(x => x === 0));
    assert.equal(st.obst.list.length, 4 * 3, 'two posts at each gate');
    for (const kind of ['spruce', 'birch', 'rock'] as const) assert.equal(st.inst[kind].count, 0, kind);
    assert.deepEqual(st.notes.map(n => n.kind).filter(x => x !== 'crest'), ['finish']);
  }
  assert.equal(ids.size, 9);
});

test('the jumps are where they are said to be, each higher than the last, and throw a car at a lower speed each', () => {
  const st = generateStage(testStage('jumps', 'gravel'));
  assert.equal(st.crests.length, JUMPS.length);
  JUMPS.forEach((j, i) => {
    const c = st.crests[i]!, top = Math.round(c.s / DS);
    assert.ok(Math.abs(c.s - st.startS - j.at) < 1e-9 && c.h === j.h);
    assert.ok(Math.abs(st.py[top]! - st.py[0]! - j.h) < 0.01, `the top of jump ${i + 1} is ${st.py[top]! - st.py[0]!} m up`);
    if (i) { assert.ok(j.h > JUMPS[i - 1]!.h); assert.ok(liftSpeed(c, EARTH.gravity) < liftSpeed(st.crests[i - 1]!, EARTH.gravity)); }
  });
  // as proving.ts says them: 24 and 11 m/s on Earth
  assert.ok(Math.abs(liftSpeed(st.crests[0]!, EARTH.gravity) - 23.9) < 0.1 && Math.abs(liftSpeed(st.crests[5]!, EARTH.gravity) - 11.4) < 0.1);
  // a car driven flat out flies over them
  const race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true });
  let air = 0;
  for (let i = 0; i < 60 * 60 && race.phase !== 'finish'; i++) { raceStep(race, { steer: 0, throttle: race.phase === 'run' ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP); air = Math.max(air, race.car.air); race.events.length = 0; }
  assert.equal(race.phase, 'finish'); assert.ok(air > 0.8, `${air} s in the air`);
});

test('the open ground is the road\'s own surface and level to 80 m each side, on every world; beyond it the land rises', () => {
  for (const w of [EARTH, MOON, ...WORLDS.filter(x => x.land.craters)]) for (const s of TEST_GROUNDS) {
    const st = generateStage(testStage('open', s), w.land), y = st.py[0]!;
    assert.equal(st.open, OPEN_HALF);
    for (const along of [st.startS - 30, st.startS + 100, st.startS + 400, st.finishS]) for (const d of [-75, -40, -12, -5, 0, 5, 12, 40, 75]) {
      const q = at(st, along, d, Math.round(along / DS));
      assert.equal(q.zone, ZONE_ROAD, `${w.name} ${s}: ${d} m off at ${along}`);
      assert.ok(Math.abs(q.h - y) < 0.12, `${w.name} ${s}: ${q.h - y} m high ${d} m off`);
    }
    assert.equal(at(st, st.startS + 400, 100, Math.round((st.startS + 400) / DS)).zone, ZONE_OFF);
    assert.ok(at(st, st.startS + 400, 150, Math.round((st.startS + 400) / DS)).h - y > 4, 'a rim');
  }
  // a strip is a road as any other: its verge and the land beyond are not the road
  const strip = generateStage(testStage('strip', 'gravel'));
  assert.equal(at(strip, strip.startS + 100, 20, Math.round((strip.startS + 100) / DS)).zone, ZONE_OFF);
});

test('on the open ground there is no finish, no split and no wrong way; a car that leaves it is put back on its road', () => {
  const st = generateStage(testStage('open', 'tarmac')), race = createRace(st, ELECTRIC, EARTH, { aids: true, auto: true });
  const drive = (input: Partial<Input>, ticks: number): void => { for (let i = 0; i < ticks; i++) raceStep(race, { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true, ...input }, STEP); };
  drive({}, 60 * 6);
  assert.equal(race.phase, 'run');
  // a turn to the right, and on, across the ground: no reset before its edge, one at it
  race.events.length = 0;
  let resets = 0, most = 0;
  for (let i = 0; i < 60 * 30 && !resets; i++) {
    drive({ throttle: race.car.speedF < 18 ? 0.8 : 0, steer: Math.abs(race.car.d) < 20 && i < 600 ? 0.5 : 0 }, 1);
    if (!race.events.some(e => e.type === 'reset')) most = Math.max(most, Math.abs(race.car.d));
    resets += race.events.filter(e => e.type === 'reset').length; race.events.length = 0;
    assert.equal(race.wrongWay, false);
  }
  assert.equal(resets, 1); assert.ok(most > 40 && most <= OPEN_HALF - ROAM_EDGE + 1, `it got ${most} m from the road`);
  assert.ok(Math.abs(race.car.d) < 1, 'back on the road');
  // flat out down the road, past its finish line and off its end: still running, with no result and no split
  for (let i = 0; i < 60 * 60; i++) drive({ throttle: 1 }, 1);
  assert.equal(race.phase, 'run'); assert.equal(race.result, null); assert.equal(race.splits.length, 0);
});

test('a choice names a test track with ?test= and its surface with ?ground=; it runs in place of a stage, but in a rally', () => {
  const q = (text: string) => choiceOf(new URLSearchParams(text));
  assert.equal(FIRST_CHOICE.test, ''); assert.equal(q('test=jumps&ground=snow').test, 'jumps'); assert.equal(q('test=jumps&ground=snow').ground, 'snow');
  assert.equal(q('test=loop').test, ''); assert.equal(q('test=open&ground=ice').ground, 'tarmac');
  assert.deepEqual(paramsOf({ ...FIRST_CHOICE, test: 'open', ground: 'gravel' }).filter(([k]) => k === 'test' || k === 'ground'), [['test', 'open'], ['ground', 'gravel']]);
  assert.deepEqual(paramsOf({ ...FIRST_CHOICE, test: 'strip' }).filter(([k]) => k === 'test' || k === 'ground'), [['test', 'strip']]);
  assert.equal(paramsOf({ ...FIRST_CHOICE, ground: 'snow' }).some(([k]) => k === 'ground'), false);
  const r = resolve({ ...FIRST_CHOICE, test: 'strip', ground: 'gravel' });
  assert.equal(r.def.id, 'test-strip-gravel'); assert.ok(r.key.includes('test-strip-gravel'));
  assert.equal(resolve({ ...FIRST_CHOICE, test: 'strip', short: true, track: 'snow', day: '2026-12-11' }).def.id, 'test-strip-tarmac');
  assert.equal(resolve({ ...FIRST_CHOICE, test: 'strip', rally: 'forest-hills' }).def.test, undefined);
  // on a world with no snow, the snow strip is on what that world has
  assert.notEqual(resolve({ ...FIRST_CHOICE, test: 'strip', ground: 'snow', world: 'moon', car: 'electric' }).onLand.surface, 'snow');
});
