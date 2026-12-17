// The test tracks (src/game/proving.ts): a straight, a straight with jumps, and open ground, each on three surfaces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, resolve } from '../src/game/choice.ts';
import { JUMPS, OPEN_HALF, SCHOOL_BEND, SCHOOL_TRACKS, TEST_GROUNDS, TEST_KINDS, testStage } from '../src/game/proving.ts';
import { ROAM_EDGE, createRace, raceStep } from '../src/game/race.ts';
import { EARTH, MOON, WORLDS } from '../src/sim/environment.ts';
import type { Input } from '../src/sim/physics.ts';
import { DS, ZONE_OFF, ZONE_ROAD, groundAt, liftSpeed, projectStage, roadAt, type Ground, type Projection } from '../src/sim/stage.ts';
import { EARTH_LAND, TITAN_LAND } from '../src/sim/land.ts';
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
  assert.equal(resolve({ ...FIRST_CHOICE, test: 'strip', rally: 'round-the-clock' }).def.test, undefined);
  // on a world with no snow, the snow strip is on what that world has
  assert.notEqual(resolve({ ...FIRST_CHOICE, test: 'strip', ground: 'snow', world: 'moon', car: 'electric' }).onLand.surface, 'snow');
});

test('the school\'s bend: straight, then 180° to the left at a radius of 100 m, level, and the finish past its end', () => {
  const def = SCHOOL_TRACKS.find(d => d.id === 'school-bend-gravel')!, st = generateStage(def), b = SCHOOL_BEND;
  assert.equal(def.surface, 'gravel'); assert.equal(st.segs.length, 3);
  const s0 = st.startS + b.at, s1 = s0 + Math.PI * b.rad;
  assert.ok(Math.abs(st.finishS - (s1 + b.after)) < 1e-9, `${st.finishS}`);
  // the bend's centre: 100 m to the left of the road where the bend begins (left of the way, by the tangent turned).
  // The road's trace eases a corner's curvature in and out (stage.ts), so the bend is a little wider at its middle:
  // 100 to 102.2 m from that centre, measured; held here to within 3% of its radius
  const q0 = roadAt(st, s0), cx = q0.x + q0.tz * b.rad, cz = q0.z - q0.tx * b.rad;
  for (let s = s0; s <= s1; s += 5) { const r = Math.hypot(roadAt(st, s).x - cx, roadAt(st, s).z - cz); assert.ok(r > b.rad - 0.5 && r < b.rad * 1.03, `${s - s0} m into the bend: ${r} m from its centre`); }
  // past it the road goes back the way it came, two radii to the left of where it was
  const q1 = roadAt(st, s1 + 20), q00 = roadAt(st, s0 - 20);
  assert.ok(Math.abs(q1.tx + q00.tx) < 5e-3 && Math.abs(q1.tz + q00.tz) < 5e-3, `the way back: ${q1.tx}, ${q1.tz}`);      // (to 0.002, the trace's own error)
  const across = Math.abs((q1.x - q00.x) * q00.tz - (q1.z - q00.z) * q00.tx);
  assert.ok(across > 2 * b.rad - 1 && across < 2 * b.rad * 1.03, `two radii across: ${across}`);
  for (let i = 0; i < st.n; i++) assert.ok(Math.abs(st.py[i]! - st.py[0]!) < 1e-6, `level: ${st.py[i]} at ${i * DS} m`);
  // poles at each edge of the road along the bend, from 20 m before it to 20 m after, every 10 m, on Earth and on Titan
  // (where the road is hard to tell from the ground), 0.6 m beside the edge; nothing to hit
  for (const land of [EARTH_LAND, TITAN_LAND]) {
    const on = generateStage(def, land), poles = on.roadside.filter(t => t.kind === 'snowpole'), p = { i: -1, t: 0, d: 0, s: 0 } as Projection;
    assert.equal(poles.length, 2 * (Math.floor((Math.PI * b.rad + 40) / 10) + 1), land.id); assert.equal(on.roadside.length, poles.length, 'nothing else');
    for (const t of poles) { projectStage(on, t.x, t.z, -1, p); assert.ok(Math.abs(Math.abs(p.d) - (def.hw + 0.6)) < 0.05, `${land.id}: a pole ${p.d} m from the middle`); }
    assert.equal(poles.filter(t => projectStage(on, t.x, t.z, -1, p).d > 0).length, poles.length / 2, 'as many on each side');
    assert.equal(on.obst.list.length, 4 * 3, 'two posts at each gate, and nothing more');
  }
});
