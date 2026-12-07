// The land of each world (src/sim/land.ts): Earth's nature grows only on Earth and under a dome; elsewhere the land
// is the world's own, with its boulders, stones and craters, and snow lies only where it can.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import { EARTH, MARS, MOON, TITAN, underDome } from '../src/sim/environment.ts';
import { EARTH_LAND } from '../src/sim/land.ts';
import { DOME_STAGES, STAGES, groundOf, type Stage } from '../src/sim/stage.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { L, themeOf } from '../src/render/theme.ts';
import { autopilot, runRace } from './support.ts';

const BARE = [MOON, MARS, TITAN];
const stages = new Map<string, Stage>();
const stage = (i: number, land = EARTH_LAND): Stage => {
  const key = land.id + i;
  let st = stages.get(key); if (!st) stages.set(key, st = generateStage(STAGES[i]!, land));
  return st;
};

test('Earth\'s land is the stage as it was, and Earth\'s land is the default', () => {
  assert.equal(EARTH.land, EARTH_LAND);
  for (let i = 0; i < STAGES.length; i++) {
    const a = stage(i), b = generateStage(STAGES[i]!);
    assert.equal(a.def, STAGES[i], 'the course itself');
    assert.deepEqual([a.grid.h, a.obst.list, a.inst.spruce.data, a.inst.fern.data], [b.grid.h, b.obst.list, b.inst.spruce.data, b.inst.fern.data]);
    assert.ok(a.inst.spruce.count > 1000 && groundOf(a)[2].kind !== 'gravel');
  }
});

test('outside a dome on the Moon, Mars and Titan nothing of Earth\'s grows: boulders, stones and the world\'s ground', () => {
  for (const world of BARE) for (let i = 0; i < STAGES.length; i++) {
    const st = stage(i, world.land), at = `${world.id}, ${STAGES[i]!.id}`;
    assert.equal(st.inst.spruce.count + st.inst.birch.count, 0, at + ': no trees');
    // what lies on the ground near the road is stones, none as big as a fern
    for (const kind of ['fern', 'tuft'] as const) {
      const d = st.inst[kind].data;
      assert.ok(st.inst[kind].count > 100, `${at}: ${kind}`);
      for (let k = 3; k < d.length; k += 8) assert.ok(d[k]! <= world.land.stoneMax + 1e-6, `${at}: a stone of ${d[k]} m`);
    }
    assert.ok(st.inst.rock.count > 50, at + ': boulders');
    // what stops a car is a boulder of half a metre or more, or a gate post
    for (let k = 2; k < st.obst.list.length; k += 3) { const r = st.obst.list[k]!; assert.ok(r === 0.14 || r >= 0.5 * 0.85 - 1e-9, `${at}: an obstacle of ${r} m`); }
    assert.notEqual(groundOf(st)[2].kind, 'grass', at + ': no grass off the road');
    // drawn with the world's ground and rock, and no moss
    const th = themeOf(st.def, st.land);
    assert.ok(![L.FOREST, L.GRAVEL, L.SHOULDER].includes(th.ground) && !th.moss, at + ': its own look');
    if (st.def.surface !== 'snow') assert.ok(![L.GRAVEL, L.SHOULDER].includes(th.road) && th.shoulder !== L.SHOULDER, at + ': its own road and verge');
  }
});

test('snow lies only where it can: Mars keeps its frost, the Moon and Titan have the same road on their loose ground', () => {
  const frost = STAGES.findIndex(s => s.surface === 'snow'), earth = stage(frost);
  for (const [world, surface, label] of [[MOON, 'gravel', 'REGOLITH'], [MARS, 'snow', 'FROST'], [TITAN, 'gravel', 'SAND']] as const) {
    const st = stage(frost, world.land);
    assert.deepEqual([st.def.surface, st.def.label], [surface, label], world.id);
    assert.deepEqual([st.px, st.pz, st.py, st.hw], [earth.px, earth.pz, earth.py, earth.hw], world.id + ': the same road');
  }
  // a course on gravel is on the world's loose ground; one on tarmac stays on tarmac
  assert.deepEqual(BARE.map(w => stage(0, w.land).def.label), ['REGOLITH', 'DUST', 'SAND']);
  assert.deepEqual(BARE.map(w => stage(2, w.land).def.surface), ['tarmac', 'tarmac', 'tarmac']);
});

test('the Moon\'s land has craters at equilibrium, Mars\'s fewer, Titan\'s none, none within 10 m of the road nor at the land\'s edge', () => {
  const pits = (world: typeof MOON): number[] => {
    const st = stage(0, world.land), earth = stage(0), g = st.grid;
    let deep = 0, moved = 0;
    for (let o = 0; o < g.h.length; o++) {
      if (!Number.isFinite(earth.grid.h[o]!)) { assert.ok(!Number.isFinite(g.h[o]!), world.id + ': land where Earth\'s has it'); continue; }
      const dh = g.h[o]! - earth.grid.h[o]!;
      if (g.dm[o]! < 10 || g.dm[o]! > 165) assert.equal(dh, 0, world.id + ': the land by the road and at its edge is as it was');
      if (dh !== 0) moved++;
      if (dh < -1) deep++;
    }
    return [deep, moved];
  };
  const [moon, mars, titan] = BARE.map(pits);
  assert.ok(moon![0]! > 500, 'the Moon: ' + moon);
  assert.ok(mars![0]! > 0 && mars![0]! < moon![0]! / 5, 'Mars: ' + mars);
  assert.deepEqual(titan, [0, 0], 'Titan');
});

test('under a dome the floor is planted, whatever the world outside', () => {
  for (const def of DOME_STAGES) for (const world of BARE) {
    const a = generateStage(def, world.land), b = generateStage(def);
    assert.deepEqual([a.def, a.grid.h, a.obst.list, a.inst.fern.count, a.inst.tuft.count], [b.def, b.grid.h, b.obst.list, b.inst.fern.count, b.inst.tuft.count], `${def.id} on ${world.id}`);
    assert.equal(a.land.plants, true);
    assert.equal(underDome(world).land, world.land, 'the dome keeps the land outside');
  }
});

test('on the bare land of the Moon, Mars and Titan, the autopilot drives every stage to the finish in the electric car', () => {
  for (const world of BARE) for (let i = 0; i < STAGES.length; i++) {
    const at = `${world.id}, ${STAGES[i]!.id}`;
    const r = createRace(stage(i, world.land), setUpFor(ELECTRIC, world.gravity), world, { aids: true, auto: true }), { resets } = runRace(r, autopilot(0.9));
    assert.ok(r.result, at + ': finished');
    assert.equal(resets, 0, at); assert.equal(r.car.damage, 0, at);
    const k = r.result.time / r.pace.refTime;
    assert.ok(k > 1.08 && k < 1.2, `${at}: ${k.toFixed(3)} times the pace`);
  }
});
