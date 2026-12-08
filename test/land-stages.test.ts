// Courses laid on a landform of one world's land (stage.ts: LAND_STAGES, layoutBand, formHeight): round a crater on
// the Moon, on the outer flank of its rim, and along the corridor between two of Titan's dunes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import { MOON, TITAN } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { DS, LAND_STAGES, buildStage, formHeight, otherWay } from '../src/sim/stage.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { buildFarLand } from '../src/render/far-land.ts';
import { autopilot, runRace } from './support.ts';

const [RIM, DUNES] = LAND_STAGES as [typeof LAND_STAGES[0], typeof LAND_STAGES[0]];
const envOf = (id: string) => id === 'moon' ? MOON : TITAN;

test('the road keeps to its band: round the crater outside its rim, along the middle of the corridor', () => {
  const r = buildStage(RIM), f = RIM.form!, c = r.form!;
  assert.ok(f.kind === 'crater');
  for (let i = 0; i < r.n; i++) {
    const out = Math.hypot(r.px[i]! - c.x, r.pz[i]! - c.z) - f.diameter / 2;
    assert.ok(out > f.band[0] - 15 && out < f.band[1] + 15, `${i}: ${out.toFixed(0)} m outside the crest`);
  }
  // clockwise round it, and not back to the start
  const turn = Math.atan2(r.pz[r.n - 1]! - c.z, r.px[r.n - 1]! - c.x) - Math.atan2(r.pz[0]! - c.z, r.px[0]! - c.x);
  assert.ok(Math.abs(turn) > 1, 'it goes round');
  for (let i = Math.round(r.finishS / DS); i < r.n; i++) assert.ok(Math.hypot(r.px[i]! - r.px[0]!, r.pz[i]! - r.pz[0]!) > 200, `${i}`);
  const d = buildStage(DUNES), g = DUNES.form!;
  assert.ok(g.kind === 'dunes');
  for (let i = 0; i < d.n; i++) assert.ok(Math.abs(d.px[i]! - d.form!.x) < g.band + 15, `${i}`);
  assert.ok(d.pz[0]! - d.pz[d.n - 1]! > 0.6 * DUNES.km * 1000, 'north along it');
});

test('the landforms\' shapes: the bowl, the rim and its flank; the dunes beside the corridor', () => {
  const r = buildStage(RIM), f = RIM.form!, c = r.form!;
  assert.ok(f.kind === 'crater');
  const at = (u: number) => formHeight(r, c.x + u * f.diameter / 2, c.z);
  assert.equal(at(0), f.rim - f.depth); assert.ok(Math.abs(at(1 - 1e-9) - f.rim) < 1e-3 && Math.abs(at(1) - f.rim) < 1e-9);
  assert.ok(Math.abs(at(2) - f.rim / 8) < 1e-9, 'the flank as the cube');
  assert.ok(Math.abs((at(1 - 1e-4) - at(1 - 2e-4)) / (1e-4 * f.diameter / 2) - 2 * f.depth / (f.diameter / 2)) < 1e-3, 'the wall at the rim');
  const d = buildStage(DUNES), g = DUNES.form!, m = d.form!;
  assert.ok(g.kind === 'dunes');
  for (let z = 0; z < d.sizeZ; z += 300) {
    assert.equal(formHeight(d, m.x, z), 0, 'the corridor is flat');
    let top = 0; for (let x = m.x + 900; x < m.x + 1800; x += 5) top = Math.max(top, formHeight(d, x, z));
    assert.ok(top > 0.8 * g.height - 1 && top <= g.height, `a dune of ${top.toFixed(0)} m east of the corridor`);
    assert.equal(formHeight(d, m.x + g.spacing, z), 0, 'and another corridor beyond it');
  }
});

test('the land beyond the verges takes the crater\'s shape: less it, the land is the road\'s, as on any stage', () => {
  const st = generateStage(RIM, MOON.land), g = st.grid;
  let lo = Infinity, hi = -Infinity, flo = Infinity, fhi = -Infinity, rlo = Infinity, rhi = -Infinity;
  for (let iz = 0; iz < g.nz; iz++) for (let ix = 0; ix < g.nx; ix++) {
    const o = ix + iz * g.nx, h = g.h[o]!; if (h !== h || g.dm[o]! < 40) continue;
    const f = formHeight(st, ix * g.cell, iz * g.cell);
    lo = Math.min(lo, h - f); hi = Math.max(hi, h - f); flo = Math.min(flo, f); fhi = Math.max(fhi, f);
  }
  for (let i = 0; i < st.n; i++) { rlo = Math.min(rlo, st.py[i]!); rhi = Math.max(rhi, st.py[i]!); }
  // the land within 170 m of the road reaches into the bowl, and over the rim's crest; less the landform, it is the
  // road's heights less the landform's at the road (50 to 70 m: the flank), with the land's own relief
  assert.ok(flo < -30 && fhi > 72, `the landform ${flo.toFixed(1)} to ${fhi.toFixed(1)}`);
  assert.ok(lo > rlo - 80 && hi < rhi - 20, `the land less the landform ${lo.toFixed(1)} to ${hi.toFixed(1)}, the road ${rlo.toFixed(1)} to ${rhi.toFixed(1)}`);
});

test('the far land has the crater\'s bowl and the dunes beside the corridor', () => {
  const verts = (st: ReturnType<typeof generateStage>) => { const far = buildFarLand(st)!; return new Float32Array(far.mesh.verts.buffer, far.mesh.verts.byteOffset, far.mesh.nv * 8); };
  const mean = (st: ReturnType<typeof generateStage>) => { let y = 0; for (let i = 0; i < st.n; i++) y += st.py[i]! / st.n; return y; };
  const rim = generateStage(RIM, MOON.land), f = verts(rim), c = rim.form!;
  let floor = Infinity;
  for (let i = 0; i < f.length; i += 8) if (Math.hypot(f[i]! - c.x, f[i + 2]! - c.z) < 200) floor = Math.min(floor, f[i + 1]!);
  assert.ok(mean(rim) - floor > 300, `the floor ${(mean(rim) - floor).toFixed(0)} m below the road`);
  const dunes = generateStage(DUNES, TITAN.land), g = verts(dunes), m = dunes.form!;
  for (const side of [-1, 1]) for (let z0 = 500; z0 < dunes.sizeZ - 500; z0 += 1000) {
    let top = -Infinity;
    for (let i = 0; i < g.length; i += 8) if (Math.abs(g[i + 2]! - z0) < 100 && Math.abs((g[i]! - m.x) * side - 1350) < 300) top = Math.max(top, g[i + 1]!);
    assert.ok(top - mean(dunes) > 80, `a dune ${(top - mean(dunes)).toFixed(0)} m above the road, ${side < 0 ? 'west' : 'east'}, at ${z0}`);
  }
});

test('the autopilot drives both, each way, on its own world; the pace knows the road\'s rise and fall', () => {
  for (const base of LAND_STAGES) for (const def of [base, otherWay(base)]) {
    const env = envOf(base.world!), v = setUpFor(ELECTRIC, env.gravity), st = generateStage(def, env.land), pace = buildPace(st, v, env);
    // nowhere but at a crest does the road bend down so that the car at the pace would leave the ground
    for (let i = 2; i < st.n - 2; i++) {
      const s = i * DS; if (st.crests.some(c => s > c.s - 26 && s < c.s + 10)) continue;
      const k = -(st.py[i + 2]! - 2 * st.py[i]! + st.py[i - 2]!) / (4 * DS * DS);
      assert.ok(pace.vref[i]! ** 2 * k < 0.9 * env.gravity, `${def.id} at ${s} m`);
    }
    const race = createRace(st, v, env, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, def.id); assert.equal(resets, 0, def.id); assert.equal(race.car.damage, 0, def.id);
    const k = race.result!.time / race.pace.refTime;
    assert.ok(k > 1.08 && k < 1.2, `${def.id}: ${k.toFixed(3)} times the pace`);
  }
});
