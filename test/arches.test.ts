// The splits' arches (render/stage-mesh.ts: buildArchMesh): each where the race takes its split, as the race's own
// events say, the other way, in a sprint and under a dome; drawn there, its banner the split's, facing out; none on
// open ground; and nothing that stands beside the road stands where its feet are.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MOON, WORLDS } from '../src/sim/environment.ts';
import { autoDrive, type Input } from '../src/sim/physics.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, STAGES, groundAt, otherWay, projectStage, roadAt, sprintOf, type Ground, type Projection, type Stage } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage, wallGap } from '../src/sim/world.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { testStage } from '../src/game/proving.ts';
import { ARCH_HIGH, ARCH_OUT, ARCH_TUBE, buildArchMesh, splitsOf } from '../src/render/stage-mesh.ts';
import { L } from '../src/render/theme.ts';

const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
/** Where the race takes its splits, written out again: a third and two thirds of the way from the start to the finish. */
const thirds = (st: Stage): number[] => [1, 2].map(k => st.startS + (st.finishS - st.startS) * k / 3);

test('each arch stands where the race takes its split: the car crosses its line in the tick of the split', () => {
  for (const def of [STAGES[0]!, otherWay(STAGES[0]!), sprintOf(STAGES[2]!), DOME_STAGES[0]!]) {
    const st = generateStage(def), arches = splitsOf(st), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), crossed: [number, number][] = [];
    assert.equal(arches.length, 2, def.id);
    for (let t = 0; race.splits.length < 2 && t < 60 * 600; t++) {
      const was = race.car.s;
      raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 0.9) : IDLE, STEP);
      for (const e of race.events) if (e.type === 'split') crossed.push([was, race.car.s]);
      race.events.length = 0;
    }
    assert.equal(crossed.length, 2, `${def.id}: two splits`);
    crossed.forEach(([was, now], k) => assert.ok(was < arches[k]! + 1e-9 && now >= arches[k]! - 1e-9, `${def.id}: split ${k + 1} from ${was} to ${now} m, its arch at ${arches[k]} m`));
  }
});

test('an arch is drawn at its split, its banner the split\'s and its tube facing out; none on open ground', () => {
  for (const def of [STAGES[1]!, DOME_STAGES[1]!]) {
    const st = generateStage(def), m = buildArchMesh(st), f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8), s8 = new Int8Array(m.verts.buffer, m.verts.byteOffset, m.nv * 32);
    const layer = (v: number): number => m.verts[v * 32 + 28]!, pos = (v: number): number[] => [f[v * 8]!, f[v * 8 + 1]!, f[v * 8 + 2]!];
    const want = thirds(st), g = { i: -1, t: 0, d: 0, s: 0 } as Projection;
    // the banners: two quads an arch, each two triangles of three corners of their own, the arch's row of the texture
    const banner = [...Array(m.nv).keys()].filter(v => layer(v) === L.SPLITS);
    assert.equal(banner.length, 2 * 12, def.id);
    for (let k = 0; k < 2; k++) {
      const vs = banner.slice(k * 12, k * 12 + 12), mid = [0, 1, 2].map(j => vs.reduce((p, v) => p + pos(v)[j]!, 0) / 12);
      projectStage(st, mid[0]!, mid[2]!, -1, g);
      const q = roadAt(st, want[k]!);
      assert.ok(Math.abs(g.s - want[k]!) < 0.5 && Math.abs(g.d) < 0.5, `${def.id}: banner ${k + 1} at ${g.s} m, ${g.d} m across; the split at ${want[k]} m`);
      assert.ok(mid[1]! > q.y + ARCH_HIGH - 0.01, `${def.id}: banner ${k + 1} over the road`);
      for (const v of vs) { const tv = f[v * 8 + 4]!; assert.ok(tv >= k * 0.25 - 1e-6 && tv <= k * 0.25 + 0.25 + 1e-6, `${def.id}: banner ${k + 1}, its row ${tv}`); }
    }
    // the tube: every triangle wound so that it faces the way its corners' normals do, out of the tube
    let tris = 0;
    for (let i = 0; i < m.ni; i += 3) {
      const [a, b, c] = [m.idx[i]!, m.idx[i + 1]!, m.idx[i + 2]!];
      if (layer(a) !== L.WHITE) continue;
      const pa = pos(a), pb = pos(b), pc = pos(c), u = [0, 1, 2].map(j => pb[j]! - pa[j]!), w = [0, 1, 2].map(j => pc[j]! - pa[j]!);
      const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
      const sum = [0, 1, 2].map(j => s8[a * 32 + 20 + j]! + s8[b * 32 + 20 + j]! + s8[c * 32 + 20 + j]!);
      assert.ok(n[0]! * sum[0]! + n[1]! * sum[1]! + n[2]! * sum[2]! > 0, `${def.id}: triangle ${i / 3} faces in`);
      tris++;
    }
    assert.ok(tris > 400, `${tris} triangles of tube`);
  }
  const open = generateStage(testStage('open', 'gravel'));
  assert.deepEqual(splitsOf(open), []); assert.equal(buildArchMesh(open).nv, 0);
  const strip = generateStage(testStage('strip', 'tarmac'));
  assert.deepEqual(splitsOf(strip), thirds(strip), 'a test track of a road has its splits');
});

test('nothing beside the road stands where an arch\'s feet are, on every course both ways, on Earth and the Moon, and on the landforms', () => {
  const tmp = {} as Ground;
  let feet = 0;
  const runs = [EARTH.land, MOON.land].flatMap(land => COURSES.map(base => ({ land, base })))
    .concat(LAND_STAGES.map(base => ({ land: WORLDS.find(w => w.id === base.world)!.land, base })));
  for (const { land, base } of runs) for (const def of [base, otherWay(base)]) {
    const st = generateStage(def, land), o = st.obst.list;
    for (const s of thirds(st)) for (const side of [-1, 1]) {
      const q = roadAt(st, s), d = side * (q.hw + ARCH_OUT), x = q.x - q.tz * d, z = q.z + q.tx * d, at = `${land.id} ${def.id} at ${s.toFixed(0)} m, ${side < 0 ? 'left' : 'right'}`;
      for (let i = 0; i < o.length; i += 3) assert.ok(Math.hypot(o[i]! - x, o[i + 1]! - z) - o[i + 2]! > ARCH_TUBE + 0.2, `${at}: an obstacle`);
      if (st.walls.list.length) assert.ok(wallGap(st.walls.list, x, z) > ARCH_TUBE + 0.2, `${at}: a wall`);
      for (const t of st.roadside) assert.ok(Math.hypot(t.x - x, t.z - z) > ARCH_TUBE + 0.4, `${at}: a ${t.kind}`);
      for (const c of st.crowds) assert.ok(Math.hypot(c.x - x, c.z - z) > c.ring + 1, `${at}: a crowd`);
      const h = groundAt(st, x, z, q.i, tmp).h;
      assert.ok(h === h && Math.abs(h - q.y) < 1.5, `${at}: the ground ${h - q.y} m from the road's`);
      feet++;
    }
  }
  assert.equal(feet, (2 * COURSES.length + LAND_STAGES.length) * 2 * 2 * 2);
});
