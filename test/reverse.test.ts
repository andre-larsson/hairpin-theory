// Each stage driven the other way (stage.ts: otherWay, reverseRoad): the same road, its start where its finish was and
// its finish where its start was, each corner turning the other hand, its crests and parts where they were, and past
// where it began the road going on straight, so that the car has a run-off after the new finish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceReset } from '../src/game/race.ts';
import { rivalRuns } from '../src/game/rivals.ts';
import { EARTH, LHS_1140_B, MOON } from '../src/sim/environment.ts';
import { LHS_1140_B_LAND, MOON_LAND } from '../src/sim/land.ts';
import { buildPace } from '../src/sim/pace.ts';
import { COURSES, DS, REVERSE_ON, ROAD_STAGES, STAGES, ZONE_OTHER, ZONE_ROAD, buildStage, groundAt, otherWay, type Ground } from '../src/sim/stage.ts';
import { placeCar } from '../src/sim/physics.ts';
import { ELECTRIC, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage, landStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

test('the other way of the other way is the stage itself; the other way has its own id, the other surface first and the climb turned', () => {
  for (const def of COURSES) {
    const r = otherWay(def);
    assert.deepEqual(otherWay(r), def, def.id);
    assert.equal(r.id, def.id + '-reverse'); assert.equal(r.name, def.name + ' REVERSE'); assert.equal(r.km, def.km); assert.equal(r.climb, -def.climb);
  }
  const sw = otherWay(ROAD_STAGES[1]!);
  assert.equal(sw.surface, 'gravel'); assert.deepEqual(sw.road!.change, { at: 1 - 0.6, surface: 'tarmac' }); assert.equal(sw.label, 'GRAVEL AND TARMAC');
  // on a world's land the other way is the land's stage turned: the road it is built from is the same
  for (const land of [MOON_LAND, LHS_1140_B_LAND]) for (const def of [STAGES[0]!, ROAD_STAGES[1]!]) {
    const a = otherWay(landStage(otherWay(def), land)), b = landStage(def, land);
    assert.equal(a.surface, b.surface, def.id); assert.deepEqual(a.road?.change, b.road?.change, def.id);
  }
});

test('the road the other way: every sample where it was, turned; past where it began, straight on', () => {
  for (const def of [STAGES[0]!, COURSES.find(c => c.dome)!, ROAD_STAGES[0]!, ROAD_STAGES[1]!]) {
    const f = buildStage(def), r = buildStage(otherWay(def)), n = f.n, more = (def.dome ? REVERSE_ON.dome : REVERSE_ON.open) / DS;
    assert.equal(r.n, n + more, def.id);
    for (let i = 0; i < n; i++) {
      const j = n - 1 - i;
      assert.ok(r.px[i] === f.px[j] && r.pz[i] === f.pz[j] && r.py[i] === f.py[j] && r.hw[i] === f.hw[j], `${def.id} ${i}`);
      assert.ok(r.tx[i] === -f.tx[j]! && r.tz[i] === -f.tz[j]! && r.kap[i] === -f.kap[j]! && r.bank[i] === -f.bank[j]!, `${def.id} ${i}`);
      assert.ok(r.dl[i] === f.dr[j] && r.dr[i] === f.dl[j], `${def.id} ${i}`);
    }
    // the start where the finish was, the finish where the start was
    assert.equal(r.startS, f.length - f.finishS); assert.equal(r.finishS, f.length - f.startS); assert.equal(r.finishS - r.startS, f.finishS - f.startS);
    assert.ok(r.length - r.finishS >= (def.dome ? 90 : 170) - 1, `${def.id}: a run-off of ${r.length - r.finishS} m`);
    // straight on past it, in the direction it ran there
    for (let i = n; i < r.n; i++) { assert.equal(r.kap[i], 0); assert.ok(Math.abs(Math.hypot(r.px[i]! - r.px[i - 1]!, r.pz[i]! - r.pz[i - 1]!) - DS) < 1e-3); }
    // each corner the other hand and in the other order; a corner that tightened opens
    const turns = (st: typeof f) => st.notes.filter(x => x.kind === 'turn');
    const a = turns(f), b = turns(r).reverse();
    assert.equal(a.length, b.length);
    a.forEach((x, k) => {
      const y = b[k]!;
      assert.equal(y.dir, -x.dir); assert.equal(y.sev, x.sev);
      assert.equal(y.sub.includes('TIGHTENS'), x.sub.includes('OPENS')); assert.equal(y.sub.includes('OPENS'), x.sub.includes('TIGHTENS'));
    });
    const up = (a: number[]): number[] => a.sort((x, y) => x - y);
    assert.deepEqual(r.crests.map(c => c.s), up(f.crests.map(c => f.length - c.s)));
    if (f.parts) {
      assert.deepEqual(r.parts!.dips.map(d => d.s), up(f.parts.dips.map(d => f.length - d.s)));
      const spans = (a: { s0: number; s1: number; side?: number }[]): number[][] => a.map(x => [x.s0, x.s1, x.side ?? 0]).sort((x, y) => x[0]! - y[0]!);
      assert.deepEqual(spans(r.parts!.bridges), spans(f.parts.bridges.map(x => ({ s0: f.length - x.s1, s1: f.length - x.s0 }))));
      assert.deepEqual(spans(r.parts!.drops), spans(f.parts.drops.map(x => ({ s0: f.length - x.s1, s1: f.length - x.s0, side: -x.side }))), 'a drop on the other side');
      assert.deepEqual(r.parts!.side, f.parts.side, 'the side roads where they were');
    }
    assert.equal(r.notes.filter(x => x.kind === 'crest').length, f.notes.filter(x => x.kind === 'crest').length);
  }
});

test('the same place has the same ground either way; past switchbacks\' change, the road it began on', () => {
  for (const def of [STAGES[0]!, ROAD_STAGES[1]!]) {
    const f = generateStage(def), r = generateStage(otherWay(def)), a = {} as Ground, b = {} as Ground;
    for (let i = 100; i < f.n - 100; i += 97) for (const d of [-8, -5, -2, 0, 3, 5, 8, 15]) {
      const x = f.px[i]! - f.tz[i]! * d, z = f.pz[i]! + f.tx[i]! * d;
      groundAt(f, x, z, i, a); groundAt(r, x, z, f.n - 1 - i, b);
      // the road and its verges are the same; the land beyond them is built along the road from its other end, and
      // comes out up to 4.4 cm otherwise (mill-race and col-descent, measured over every course)
      assert.ok(Math.abs(a.h - b.h) < (Math.abs(d) <= 5 ? 1e-4 : 0.05), `${def.id} ${i} ${d}: ${a.h} ${b.h}`);
      assert.ok(Math.abs(a.d + b.d) < 1e-4, `${def.id} ${i} ${d}: right is left`);
      // where the road changes its surface, the road before the change is the other road the other way
      const turned = f.parts?.change && b.zone === ZONE_ROAD ? ZONE_OTHER : f.parts?.change && b.zone === ZONE_OTHER ? ZONE_ROAD : b.zone;
      // (within two samples of where one zone of the land gives way to the next, a point off the road may be taken to
      // the sample on either side of it, one way and the other: the zones changed there since 2026-12-15, AX)
      const edgeOfZone = f.zone && [-2, -1, 1, 2].some(k => f.zone![i + k] !== f.zone![i]);
      if (!edgeOfZone) assert.equal(a.zone, turned, `${def.id} ${i} ${d}`);
    }
  }
  const r = generateStage(otherWay(ROAD_STAGES[1]!));
  assert.equal(r.def.surface, 'gravel'); assert.equal(r.parts!.change!.surface, 'tarmac');
});

test('the autopilot drives stages the other way, and the car stops on the road after the finish', () => {
  for (const [env, v, def] of [[EARTH, RALLY_CAR, STAGES[0]!], [EARTH, RALLY_CAR, ROAD_STAGES[1]!], [EARTH, RALLY_CAR, COURSES.find(c => c.id === 'crater-ring')!], [LHS_1140_B, setUpFor(ELECTRIC, LHS_1140_B.gravity), COURSES.find(c => c.id === 'crater-ring')!], [MOON, setUpFor(ELECTRIC, MOON.gravity), STAGES[1]!]] as const) {
    const st = generateStage(otherWay(def), env.land), race = createRace(st, v, env, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, `${env.id} ${def.id}`); assert.equal(resets, 0, `${env.id} ${def.id}`); assert.equal(race.car.damage, 0, `${env.id} ${def.id}`);
    const k = race.result!.time / race.pace.refTime;
    assert.ok(k > 1.05 && k < 1.2, `${env.id} ${def.id}: ${k.toFixed(3)} times the pace`);
    assert.ok(race.car.s < st.length - 3 && Math.abs(race.car.d) < st.hw[Math.round(race.car.s / DS)]! + 1, `${env.id} ${def.id}: it stops at ${race.car.s.toFixed(0)} of ${st.length} m, ${race.car.d.toFixed(1)} m across`);
  }
});

test('a car put back on the road on a patch of ice is put back where the ice begins; elsewhere 2 m back, as before', () => {
  const st = generateStage(otherWay(COURSES.find(c => c.id === 'col-descent')!)), ice = st.patch!.ice;
  const race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true });
  race.phase = 'run';
  const i = ice.findIndex((x, k) => x > 0 && ice[k - 3]! > 0 && k * DS > st.startS + 100);
  placeCar(race.car, i * DS, 0);
  raceReset(race);
  const j = Math.round(race.car.s / DS);
  assert.ok(ice[j] === 0 && ice[j + 1]! > 0, `put back at ${race.car.s} m, before the ice`);
  const dry = ice.findIndex((x, k) => k * DS > st.startS + 100 && x === 0 && ice.slice(k - 5, k + 1).every(y => y === 0));
  placeCar(race.car, dry * DS, 0);
  raceReset(race);
  assert.ok(Math.abs(race.car.s - (dry * DS - 2)) < 0.5, `${race.car.s}`);
});

test('the rivals on a stage the other way draw their own mistakes; on the stage itself, those they had', () => {
  const f = generateStage(STAGES[0]!), r = generateStage(otherWay(STAGES[0]!));
  const risky = Array.from({ length: 20 }, (_, i) => ({ name: 'R' + i, base: 1, surface: { gravel: 1, snow: 1, tarmac: 1 }, world: {}, risk: 0.5 }));
  const lost = (st: typeof f): number[] => { const pace = buildPace(st, RALLY_CAR, EARTH); return rivalRuns(st, pace, EARTH, 1, risky).map(x => x.time - pace.refTime * 1.12); };
  assert.notDeepEqual(lost(f), lost(r));
});
