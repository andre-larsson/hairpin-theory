// Zones along a stage (docs/PLAN.md, X; src/sim/stage.ts: zonesOf; src/sim/world.ts: treesKept, villages): where
// each zone is on the road, the same in a sprint and the other way; the trees a zone keeps, which are those the
// forest had there; the villages' houses and stone walls, measured against every sample of the road and the walls
// that stop a car; and the autopilot through the villages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { dayStage } from '../src/game/daily.ts';
import { FIRST_TRACK, TRACK_KM, ownStage } from '../src/game/own.ts';
import { EARTH } from '../src/sim/environment.ts';
import { COURSES, DS, STAGES, ZONE_FIELD, ZONE_KINDS, ZONE_MOOR, ZONE_OFF, buildStage, groundAt, groundOf, onSideRoad, otherWay, sprintOf, zonesOf, type Ground, type Stage } from '../src/sim/stage.ts';
import { PEAT, TILLED_SOIL } from '../src/sim/land.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { BUILDING, HOUSE_BESIDE, HOUSE_WALL_R, STONE_BESIDE, STONE_R, generateStage, wallGap } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
const zoned = COURSES.filter(d => zonesOf(d).some(z => z.kind !== 'forest'));
const days = Array.from({ length: 12 }, (_, k) => dayStage(`2026-12-${String(k + 1).padStart(2, '0')}`));
// own stages with villages, with hairpins, junctions, bridges and cuts, at the shortest and the longest
const owns = [
  { corners: 2, extras: 2, km: TRACK_KM[0] }, { corners: 2, extras: 2, km: TRACK_KM[1] }, { corners: 1, extras: 2, hills: 1, km: 6, layout: 7 },
  { corners: 2, extras: 1, width: -1, km: 4, layout: 3, surface: 'tarmac' as const },
  // (a village in hairpins: placed by one leg of the road, a house would stand by another)
  { corners: 2, extras: 1, km: 6, layout: 26 },
].map(t => ownStage({ ...FIRST_TRACK, ...t, villages: 1 }));
// the courses' villages, the days' and the own stages': where they are measured
const stages = new Map<string, Stage>([...zoned, ...days, ...owns].map(d => [d.id, generateStage(d)]));

test('each stage\'s zones begin at its start, go along it, and never two of a kind in a row', () => {
  for (const def of [...COURSES, ...days]) {
    const z = zonesOf(def);
    assert.equal(z[0]!.at, 0, def.id);
    for (let k = 1; k < z.length; k++) {
      assert.ok(z[k]!.at > z[k - 1]!.at && z[k]!.at < 1, `${def.id}: a zone at ${z[k]!.at}`);
      assert.notEqual(z[k]!.kind, z[k - 1]!.kind, `${def.id}: two ${z[k]!.kind}s`);
    }
  }
  // the reference's three have zones since 2026-12-15 (AX of docs/PLAN.md), each forest in its first fifth, where the
  // driving school's lessons drive, and a field, a village and moor further on
  for (const def of STAGES) {
    const z = zonesOf(def), st = buildStage(def);
    assert.ok(st.zone !== undefined && z[0]!.kind === 'forest' && z[1]!.at >= 0.2, def.id);
    for (const kind of ['farmland', 'village', 'moor'] as const) assert.ok(z.some(x => x.kind === kind), `${def.id}: no ${kind}`);
  }
  // the stages of the day have zones of their own, of every kind between them
  const kinds = new Set(days.flatMap(d => zonesOf(d).map(z => z.kind)));
  assert.deepEqual([...kinds].sort(), [...ZONE_KINDS].sort());
  assert.ok(zoned.length >= 3, zoned.map(d => d.id).join(', '));
  // a stage of the driver's own: forest all along unless it has villages, and then one at least, at every length
  for (let layout = 1; layout <= 40; layout++) for (const km of [TRACK_KM[0], 5, TRACK_KM[1]]) {
    const own = { ...FIRST_TRACK, layout, km }, none = zonesOf(ownStage(own)), some = zonesOf(ownStage({ ...own, villages: 1 }));
    assert.deepEqual(none, [{ at: 0, kind: 'forest' }]);
    assert.ok(some.some(q => q.kind === 'village'), `layout ${layout}, ${km} km: no village`);
    for (let k = 1; k < some.length; k++) assert.ok(some[k]!.at > some[k - 1]!.at && some[k]!.at < 1 && some[k]!.kind !== some[k - 1]!.kind, `layout ${layout}, ${km} km`);
  }
});

test('each sample\'s zone is the one its share of the stage is in, and a sprint and the stage the other way have them where they were', () => {
  for (const def of zoned) {
    const road = buildStage(def), z = zonesOf(def);
    for (let i = 0; i < road.n; i += 7) {
      const share = (i * DS - road.startS) / (def.km * 1000), want = [...z].reverse().find(q => q.at <= share) ?? z[0]!;
      assert.equal(ZONE_KINDS[road.zone![i]!], want.kind, `${def.id} at ${(i * DS).toFixed(0)} m`);
    }
    // the other way: the same place has the same zone
    const back = buildStage(otherWay(def));
    for (let i = 0; i < road.n; i++) assert.equal(back.zone![road.n - 1 - i], road.zone![i], `${def.id} the other way, at ${i * DS} m`);
    // the sprint: its road is the stage's, with the same zones
    if (def.km >= 4) {
      const sprint = buildStage(sprintOf(def));
      for (let i = 0; i < sprint.n; i++) assert.equal(sprint.zone![i], road.zone![i], `${def.id}'s sprint at ${i * DS} m`);
    }
  }
});

test('a zone keeps fewer trees, and those it keeps are the forest\'s own, where they were', () => {
  for (const def of zoned.filter(d => !d.dome)) {
    const st = stages.get(def.id)!, forest = generateStage({ ...def, zones: [{ at: 0, kind: 'forest' }] });
    const at = new Set<string>();
    for (const kind of ['spruce', 'birch'] as const) for (let k = 0; k < forest.inst[kind].count; k++) at.add(`${forest.inst[kind].data[k * 8]!.toFixed(3)} ${forest.inst[kind].data[k * 8 + 2]!.toFixed(3)}`);
    // trees within 40 m of the road, by the zone of the sample nearest them
    const count = (s: Stage): Map<string, number> => {
      const m = new Map<string, number>();
      for (const kind of ['spruce', 'birch'] as const) for (let k = 0; k < s.inst[kind].count; k++) {
        const x = s.inst[kind].data[k * 8]!, z = s.inst[kind].data[k * 8 + 2]!;
        let best = Infinity, bi = 0;
        for (let i = 0; i < s.n; i += 3) { const d = Math.hypot(s.px[i]! - x, s.pz[i]! - z); if (d < best) { best = d; bi = i; } }
        if (best < 40) { const zone = ZONE_KINDS[st.zone![bi]!]!; m.set(zone, (m.get(zone) ?? 0) + 1); }
      }
      return m;
    };
    for (const kind of ['spruce', 'birch'] as const) for (let k = 0; k < st.inst[kind].count; k++) {
      const key = `${st.inst[kind].data[k * 8]!.toFixed(3)} ${st.inst[kind].data[k * 8 + 2]!.toFixed(3)}`;
      assert.ok(at.has(key), `${def.id}: a ${kind} at ${key} that the forest did not have`);
    }
    const kept = count(st), had = count(forest);
    for (const zone of ['farmland', 'village', 'moor']) {
      const h = had.get(zone) ?? 0, k = kept.get(zone) ?? 0;
      if (h > 200) assert.ok(k < 0.25 * h, `${def.id}: ${zone} kept ${k} of ${h} trees`);
    }
    if ((had.get('forest') ?? 0) > 200) assert.ok(kept.get('forest')! > 0.9 * had.get('forest')!, `${def.id}: the forest kept ${kept.get('forest')} of ${had.get('forest')}`);
  }
});

/** Each house of a stage (the village's: within 40 m of the road), as its footprint: middle, turn, half sides. */
function houses(st: Stage): { x: number; z: number; c: number; s: number; hx: number; hz: number }[] {
  const it = st.buildings.house, out = [];
  for (let k = 0; k < it.count; k++) {
    const d = it.data.subarray(k * 8, k * 8 + 8), x = d[0]!, z = d[2]!;
    let near = Infinity; for (let i = 0; i < st.n; i++) near = Math.min(near, Math.hypot(st.px[i]! - x, st.pz[i]! - z));
    if (near < 40) out.push({ x, z, c: d[4]!, s: d[5]!, hx: BUILDING.house.w * d[3]! / 2, hz: BUILDING.house.d * d[3]! / 2 });
  }
  return out;
}
const fromPrint = (h: ReturnType<typeof houses>[number], x: number, z: number): number => {
  const dx = x - h.x, dz = z - h.z, lx = dx * h.c - dz * h.s, lz = dx * h.s + dz * h.c;
  return Math.hypot(Math.max(0, Math.abs(lx) - h.hx), Math.max(0, Math.abs(lz) - h.hz));
};

test('a village\'s houses stand back from every leg of the road, in a village, each walled where its model is', () => {
  let count = 0;
  for (const st of stages.values()) for (const h of houses(st)) {
    count++;
    // its front is HOUSE_BESIDE to HOUSE_BESIDE + 5 m from a village's road (at a village's end, in a bend, the road past
    // it may be the nearer)
    let least = Infinity, village = Infinity;
    for (let i = 0; i < st.n; i++) { const d = fromPrint(h, st.px[i]!, st.pz[i]!) - st.hw[i]!; least = Math.min(least, d); if (ZONE_KINDS[st.zone![i]!] === 'village') village = Math.min(village, d); }
    assert.ok(least >= HOUSE_BESIDE - 1 - 1e-6, `${st.def.id}: a house ${least.toFixed(2)} m from the road's edge`);
    assert.ok(village <= HOUSE_BESIDE + 5 + 0.1, `${st.def.id}: a house ${village.toFixed(2)} m from a village's road`);
    // its four sides are walls, each with its face on the model's (within a 32-bit float's grain)
    for (const [u, v] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const x = h.x + u * h.hx * h.c + v * h.hz * h.s, z = h.z + v * h.hz * h.c - u * h.hx * h.s;
      assert.ok(Math.abs(wallGap(st.walls.list, x, z)) < 1e-3, `${st.def.id}: a side of a house ${wallGap(st.walls.list, x, z).toFixed(3)} m from a wall's face`);
    }
    // nothing else stands in it: no tree, rock, post or pole, and no crowd's ring
    for (const kind of ['spruce', 'birch', 'rock'] as const) for (let k = 0; k < st.inst[kind].count; k++)
      assert.ok(fromPrint(h, st.inst[kind].data[k * 8]!, st.inst[kind].data[k * 8 + 2]!) >= 2 - 1e-3, `${st.def.id}: a ${kind} within 2 m of a house`);
    for (let i = 0; i < st.obst.list.length; i += 3) assert.ok(fromPrint(h, st.obst.list[i]!, st.obst.list[i + 1]!) > st.obst.list[i + 2]!, `${st.def.id}: an obstacle in a house`);
    for (const c of st.crowds) assert.ok(fromPrint(h, c.x, c.z) > c.r, `${st.def.id}: a crowd in a house`);
  }
  assert.ok(count >= 300, `${count} houses`);
  assert.ok(HOUSE_WALL_R > 0);
});

test('a stone wall stands 3 m and more from the road\'s edge, and each stretch of it is a wall', () => {
  let count = 0;
  for (const st of stages.values()) for (const t of st.roadside.filter(t => t.kind === 'stone')) {
    let least = Infinity;
    for (let i = 0; i < st.n; i++) least = Math.min(least, Math.hypot(st.px[i]! - t.x, st.pz[i]! - t.z) - st.hw[i]!);
    assert.ok(least >= STONE_BESIDE - 0.5 - 1e-6, `${st.def.id}: a stone wall ${least.toFixed(2)} m from the road's edge`);
    if (!t.len) continue;
    count++;
    // the wall from it to the next: its middle is on a wall's line
    const mx = t.x + t.ax * t.len / 2, mz = t.z + t.az * t.len / 2;
    assert.ok(Math.abs(wallGap(st.walls.list, mx, mz) + STONE_R) < 1e-6, `${st.def.id}: a stretch of stone wall that is not a wall`);
  }
  assert.ok(count >= 1500, `${count} stretches`);
});

test('the autopilot drives through every village without touching a wall', () => {
  for (const id of ['col-descent', 'mill-race', 'switchbacks', owns[0]!.id, owns[3]!.id]) {
    const st = stages.get(id)!, race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), drive = autopilot(0.9);
    let hits = 0, walled = 0;
    for (let i = 0; i < 60000 && race.phase !== 'done'; i++) {
      raceStep(race, race.phase === 'run' ? drive(race) : NOTHING, STEP);
      for (const e of race.events) if (e.type === 'hit') { hits++; if (wallGap(st.walls.list, race.car.pos[0], race.car.pos[2]) < 3) walled++; }
      race.events.length = 0;
    }
    assert.ok(race.result, `${id}: it finishes`);
    assert.equal(walled, 0, `${id}: ${walled} of ${hits} hits by a wall`);
  }
});

test('off the road the ground is a ploughed field past the fence where the zone is farmland, and moor where it is moor', () => {
  // at samples well inside a zone (the zone 40 m either way the same), at e m beyond the road's edge on either side
  let seen = 0;
  // (on snow none: FROST LINE has zones since 2026-12-15, AX, and the deep snow lies over its fields)
  for (const def of zoned.filter(d => d.surface !== 'snow')) {
    const st = stages.get(def.id)!, z = st.zone!, g = groundOf(st), out = {} as Ground;
    assert.equal(g[ZONE_FIELD]!.soil, TILLED_SOIL, def.id); assert.equal(g[ZONE_MOOR]!.soil, PEAT, def.id);
    for (let i = 20; i < st.n - 20; i += 7) {
      const kind = ZONE_KINDS[z[i]!]!;
      if (z[i - 20] !== z[i] || z[i + 20] !== z[i]) continue;
      for (const side of [-1, 1]) for (const e of [3, 5.5, 6.5, 12]) {
        const d = side * (st.hw[i]! + e), x = st.px[i]! - st.tz[i]! * d, zz = st.pz[i]! + st.tx[i]! * d;
        groundAt(st, x, zz, i, out);
        if (Math.abs(out.i - i) > 2 || Math.abs(Math.abs(out.d) - st.hw[i]! - e) > 0.3) continue;      // another leg of the road is nearer
        if (st.parts?.side.length && onSideRoad(st.parts, x, zz) >= 0) continue;      // on a side road
        const want = kind === 'moor' ? ZONE_MOOR : kind === 'farmland' && e >= 6 ? ZONE_FIELD : ZONE_OFF;
        assert.equal(out.zone, want, `${def.id} at ${i * DS} m, ${kind}, ${e} m off`);
        seen++;
      }
    }
  }
  assert.ok(seen > 1000, `${seen} points`);
  // none on snow, where the deep snow lies over them, nor where the stage is forest all along
  for (const st of [generateStage(STAGES[1]!), generateStage({ ...STAGES[0]!, zones: [{ at: 0, kind: 'forest' }] })]) assert.equal(groundOf(st).length, 3, st.def.id);
});
