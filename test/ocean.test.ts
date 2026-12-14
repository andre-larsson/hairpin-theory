// LHS 1140 b as an ocean world (2026-12-14): its courses on islands, the sea round them in the picture (render/far-land.ts:
// buildFarLand with ocean, render/stage-mesh.ts: the shore), and its life beside the road (sim/world.ts: life, render/
// models.ts: buildLife), none of which a car meets.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, LHS_1140_B, MOON } from '../src/sim/environment.ts';
import { COURSES, DOME_STAGES, LIFE_KINDS, STAGES, gridH, otherWay, projectStage, roadAt, type Projection, type Stage } from '../src/sim/stage.ts';
import { LIFE_OUT, generateStage } from '../src/sim/world.ts';
import { testStage } from '../src/game/proving.ts';
import { FAR_CELL, ISLAND, SEA_BELOW, buildFarLand, seaLevel } from '../src/render/far-land.ts';
import { SHORE, SHORE_FALL, buildTerrainMesh, shoreDrop } from '../src/render/stage-mesh.ts';
import { buildLife } from '../src/render/models.ts';
import { L } from '../src/render/theme.ts';

const lhs = (def = STAGES[0]!): Stage => generateStage(def, LHS_1140_B.land);
const ys = (m: { verts: Uint8Array; nv: number }): Float32Array => new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8);

test('life by the road on LHS 1140 b only: in clusters past the road\'s edge, clear of every obstacle, low', () => {
  for (const base of COURSES.filter(d => !d.dome)) for (const def of [base, otherWay(base)]) {
    const st = lhs(def), g = { i: -1, t: 0, d: 0, s: 0 } as Projection, o = st.obst.list;
    let n = 0;
    for (const kind of LIFE_KINDS) {
      const d = st.life[kind].data;
      for (let i = 0; i < d.length; i += 8) {
        const x = d[i]!, z = d[i + 2]!, scale = d[i + 3]!;
        projectStage(st, x, z, -1, g);
        assert.ok(Math.abs(g.d) >= roadAt(st, g.s).hw + LIFE_OUT[0] - 1 - 1e-6, `${def.id}: a ${kind} ${Math.abs(g.d).toFixed(1)} m from the road's middle`);
        if (kind !== 'mat') for (let k = 0; k < o.length; k += 3) assert.ok(Math.hypot(o[k]! - x, o[k + 1]! - z) >= o[k + 2]! + 0.6 * scale + 0.3 - 1e-6, `${def.id}: a ${kind} in an obstacle`);
        n++;
      }
    }
    assert.ok(n > 20, `${def.id}: ${n} things that live`);
  }
  // none on Earth, the Moon, under a dome on LHS 1140 b, or on a test track there
  for (const st of [generateStage(STAGES[0]!, EARTH.land), generateStage(STAGES[0]!, MOON.land), lhs(DOME_STAGES[0]!), lhs(testStage('strip', 'gravel'))])
    for (const kind of LIFE_KINDS) assert.equal(st.life[kind].count, 0, `${st.def.id}: ${kind}`);
  // nothing higher than 0.6 m, at the largest that each is placed at (a frond 1.05, a cushion 1.6, a mat 1.8), and a mat flat
  for (const [kind, most] of [['mat', 1.8], ['cushion', 1.6], ['frond', 1.05]] as const) {
    const m = buildLife(kind), f = ys(m);
    let top = -Infinity; for (let i = 0; i < m.nv; i++) top = Math.max(top, f[i * 8 + 1]!);
    assert.ok(top * most <= 0.6, `${kind}: ${top * most} m high`);
    if (kind === 'mat') assert.equal(top, 0);
  }
});

test('the sea round LHS 1140 b\'s islands: SEA_BELOW under the lowest road, none near it, islands out in it; none elsewhere', () => {
  for (const def of [STAGES[0]!, STAGES[2]!]) {
    const st = lhs(def), far = buildFarLand(st, LHS_1140_B.land, true)!, sea = seaLevel(st);
    let lowest = Infinity; for (let i = 0; i < st.n; i++) lowest = Math.min(lowest, st.py[i]!);
    assert.equal(sea, lowest - SEA_BELOW);
    const s = far.sea!, f = ys(s.mesh);
    assert.ok(s.mesh.nv > 1000, def.id);
    // every corner of it at the sea's level, in the sea's layer, and none of it within ISLAND[0] of the road
    let nearest = Infinity;
    for (let i = 0; i < s.mesh.nv; i += 4) {
      assert.equal(f[i * 8 + 1], Math.fround(sea)); assert.equal(s.mesh.verts[i * 32 + 28], L.SEA);
      let best = Infinity; for (let k = 0; k < st.n; k += 10) best = Math.min(best, Math.hypot(st.px[k]! - f[i * 8]!, st.pz[k]! - f[i * 8 + 2]!));
      nearest = Math.min(nearest, best);
    }
    assert.ok(nearest > ISLAND[0] - FAR_CELL * 2, `${def.id}: the sea ${nearest.toFixed(0)} m from the road`);
    // out at sea, land above it: other islands
    const land = ys(far.mesh);
    let isles = 0; for (let i = 0; i < far.mesh.nv; i++) {
      const x = land[i * 8]!, z = land[i * 8 + 2]!;
      if (land[i * 8 + 1]! > sea + 5 && (x < -2000 || z < -2000 || x > st.sizeX + 2000 || z > st.sizeZ + 2000)) isles++;
    }
    assert.ok(isles > 50, `${def.id}: ${isles} points of islands far out`);
  }
  // no sea without the ocean, on Earth, or in a world with no ocean
  assert.equal(buildFarLand(lhs())!.sea, null);
  assert.equal(buildFarLand(generateStage(STAGES[0]!, EARTH.land), undefined, false)!.sea, null);
});

test('the shore: in the picture LHS 1140 b\'s land falls toward the sea past SHORE[0] m from the road, as the land does nowhere else', () => {
  const st = lhs(), g = st.grid, m = buildTerrainMesh(st), f = ys(m.mesh);
  let near = 0, far = 0;
  for (let i = 0; i < m.mesh.nv; i++) {
    const x = f[i * 8]!, z = f[i * 8 + 2]!, y = f[i * 8 + 1]!, ix = Math.round(x / g.cell), iz = Math.round(z / g.cell), o = ix + iz * g.nx, dm = g.dm[o]!, h = g.h[o]!;
    // what the land mesh puts under the road is sunk under it, as elsewhere; the rest is the land, lowered by the law
    if (dm < 12) continue;
    const want = h - SHORE_FALL * Math.max(0, Math.min(1, (dm - SHORE[0]) / (SHORE[1] - SHORE[0]))) ** 2 * (3 - 2 * Math.max(0, Math.min(1, (dm - SHORE[0]) / (SHORE[1] - SHORE[0]))));
    assert.ok(Math.abs(y - want) < 1e-3, `at ${dm.toFixed(0)} m: ${y} against ${want}`);
    if (dm < SHORE[0]) near++; else if (dm > (SHORE[0] + SHORE[1]) / 2) far++;
  }
  assert.ok(near > 1000 && far > 100, `${near} points near the road, ${far} lowered by half or more`);
  // and on Earth's the land is the grid's
  const earth = generateStage(STAGES[0]!, EARTH.land), em = buildTerrainMesh(earth), ef = ys(em.mesh);
  for (let i = 0; i < em.mesh.nv; i += 97) { const x = ef[i * 8]!, z = ef[i * 8 + 2]!, o = Math.round(x / earth.grid.cell) + Math.round(z / earth.grid.cell) * earth.grid.nx; if (earth.grid.dm[o]! > 12) assert.equal(ef[i * 8 + 1], earth.grid.h[o]); }
  assert.equal(shoreDrop(earth, 500, 500), 0); assert.equal(shoreDrop(lhs(DOME_STAGES[0]!), 500, 500), 0);
  void gridH;
});
