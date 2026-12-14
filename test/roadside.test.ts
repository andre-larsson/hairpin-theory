// Things beside the road (docs/PLAN.md, V; src/sim/world.ts: roadside; src/render/roadside.ts): where each stands,
// measured against every sample of the road and not by the projection that placed it; which of them stop a car; on
// which lands they stand; and how many triangles draw them, counted from the list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BARE_EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND } from '../src/sim/land.ts';
import { COURSES, DOME_STAGES, STAGES, type Corner, type RoadsideThing, type Stage } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { buildRoadsideMesh } from '../src/render/roadside.ts';

const open = COURSES.filter(d => !d.dome && !d.test);
const stages = new Map<string, Stage>(COURSES.filter(d => !d.test).map(d => [d.id, generateStage(d)]));

/** The nearest point of the road's middle line to (x, z), over every one of its segments: the station there, the
 *  distance from the road's edge (the half-width read at the nearer sample) and the side (1: right, −1: left). */
function nearest(st: Stage, x: number, z: number): { s: number; edge: number; side: number } {
  let best = Infinity, s = 0, edge = 0, side = 0;
  for (let i = 0; i + 1 < st.n; i++) {
    const ax = st.px[i]!, az = st.pz[i]!, dx = st.px[i + 1]! - ax, dz = st.pz[i + 1]! - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz);
    if (d < best) {
      best = d; s = (i + t) * 2;
      edge = d - st.hw[t < 0.5 ? i : i + 1]!;
      // right of the way (dx, dz) is (−dz, dx)
      side = Math.sign((x - qx) * -dz + (z - qz) * dx);
    }
  }
  return { s, edge, side };
}
const of = (st: Stage, kind: RoadsideThing['kind']): RoadsideThing[] => st.roadside.filter(t => t.kind === kind);

test('each thing stands as far beside the road as its kind does, from every leg of the road, and none by a gate', () => {
  // the least distance from the road's edge for each kind (world.ts places them 0.3 to 1 m further, give or take
  // a pole's step)
  const least: Record<RoadsideThing['kind'], number> = { km: 2.2, chevron: 2.2, pole: 3.5, fence: 5.4, snowpole: 0.3, stone: 3 };
  for (const st of stages.values()) for (const t of st.roadside) {
    const n = nearest(st, t.x, t.z);
    assert.ok(n.edge >= least[t.kind] - 0.05, `${st.def.id}: a ${t.kind} at ${n.s.toFixed(0)} m stands ${n.edge.toFixed(2)} m from the road's edge`);
    if (t.kind !== 'pole' && t.kind !== 'fence') {
      assert.ok(Math.abs(n.s - st.startS) > 20 && Math.abs(n.s - st.finishS) > 20, `${st.def.id}: a ${t.kind} by a gate`);
    }
  }
});

test('a post for each kilometre, on the right, with its number', () => {
  for (const st of stages.values()) {
    const km = of(st, 'km');
    assert.ok(km.length >= Math.floor((st.finishS - st.startS - 30) / 1000) - 1, `${st.def.id}: ${km.length} posts`);
    for (const t of km) {
      const n = nearest(st, t.x, t.z);
      assert.ok(Math.abs(n.s - (st.startS + t.n * 1000)) < 2, `${st.def.id}: km ${t.n} stands at ${(n.s - st.startS).toFixed(1)} m`);
      assert.equal(n.side, 1, `${st.def.id}: km ${t.n} on the left`);
    }
  }
});

test('chevrons stand on the outside of the tight corners only, and turn as the corner does', () => {
  let count = 0;
  for (const st of stages.values()) {
    const corners = st.segs.filter((g): g is Corner => g.type === 'c');
    for (const t of of(st, 'chevron')) {
      const n = nearest(st, t.x, t.z), c = corners.find(c => n.s >= c.s0 - 1 && n.s <= c.s1 + 1);
      assert.ok(c, `${st.def.id}: a chevron at ${n.s.toFixed(0)} m is on no corner`);
      assert.ok(c.sev <= 2, `${st.def.id}: a chevron on a ${c.sev}`);
      assert.equal(t.n, c.dir, `${st.def.id}: a chevron turns the other way`);
      assert.equal(n.side, -c.dir, `${st.def.id}: a chevron on the inside of a corner at ${n.s.toFixed(0)} m`);
      // its face looks back along the road, at the driver who comes
      const back = nearest(st, t.x + t.ax * 4, t.z + t.az * 4);
      assert.ok(back.s < n.s, `${st.def.id}: a chevron faces away`);
      count++;
    }
  }
  assert.ok(count > 100, `${count} chevrons`);
});

test('every post and pole stops a car, as an obstacle of its own size; the poles in snow and the rails do not', () => {
  for (const st of stages.values()) {
    const l = st.obst.list, at = new Set<string>();
    for (let i = 0; i < l.length; i += 3) at.add(`${l[i]!.toFixed(3)} ${l[i + 1]!.toFixed(3)} ${l[i + 2]!.toFixed(3)}`);
    const radius: Record<RoadsideThing['kind'], number> = { fence: 0.07, pole: 0.14, chevron: 0.06, km: 0.06, snowpole: 0, stone: 0 };
    // (a stone wall is a wall: test/zones.test.ts)
    for (const t of st.roadside.filter(t => t.kind !== 'stone')) {
      const k = `${t.x.toFixed(3)} ${t.z.toFixed(3)} ${radius[t.kind].toFixed(3)}`;
      assert.equal(at.has(k), t.kind !== 'snowpole', `${st.def.id}: a ${t.kind}`);
    }
  }
});

test('what stands where: poles and fences on Earth and not under the domes, marker poles on snow, nothing on the other worlds', () => {
  for (const def of open) {
    const st = stages.get(def.id)!;
    assert.ok(of(st, 'pole').length > 10 && of(st, 'fence').length > 50, `${def.id}: ${of(st, 'pole').length} poles, ${of(st, 'fence').length} posts`);
    assert.equal(of(st, 'snowpole').length > 0, def.surface === 'snow', def.id);
    for (const land of [MOON_LAND, MARS_LAND, TITAN_LAND, LHS_1140_B_LAND, BARE_EARTH_LAND]) assert.equal(generateStage(def, land).roadside.length, 0, `${def.id} on ${land.id}`);
  }
  for (const def of DOME_STAGES) {
    const st = stages.get(def.id)!;
    assert.ok(of(st, 'chevron').length > 0 && of(st, 'km').length > 0, def.id);
    assert.equal(of(st, 'pole').length + of(st, 'fence').length, 0, def.id);
    assert.ok(generateStage(def, MOON_LAND).roadside.length > 0, `${def.id} under a dome on the Moon`);
  }
  // snow's poles stand in pairs, one each side, every 25 m
  const snow = stages.get(STAGES.find(d => d.surface === 'snow')!.id)!, poles = of(snow, 'snowpole');
  const sides = poles.map(t => nearest(snow, t.x, t.z).side);
  assert.ok(Math.abs(sides.filter(s => s > 0).length - sides.filter(s => s < 0).length) < poles.length * 0.05);
  assert.ok(poles.length > (snow.finishS - snow.startS) / 25 * 2 * 0.8, `${poles.length} poles in snow`);
});

test('a fence is a run of a dozen posts or more, each joined to the next by its rails', () => {
  for (const st of stages.values()) {
    const posts = of(st, 'fence');
    let run = 1;
    for (let i = 0; i < posts.length; i++) {
      const t = posts[i]!, next = posts[i + 1];
      if (t.len > 0) {
        assert.ok(next, `${st.def.id}: the last post joins none`);
        assert.ok(Math.abs(Math.hypot(next.x - t.x, next.z - t.z) - t.len) < 1e-9 && Math.abs(next.y - t.y1) < 1e-9, `${st.def.id}: rails that do not reach the next post`);
        assert.ok(t.len < 5.1, `${st.def.id}: a gap of ${t.len.toFixed(1)} m`);
        run++;
      } else {
        assert.ok(run >= 12, `${st.def.id}: a fence of ${run} posts`);
        run = 1;
      }
    }
  }
});

test('the roadside mesh: as many triangles as the list counts, every one in its chunk', () => {
  const BAR = 12;      // a bar is six quads (mesh.ts)
  for (const st of stages.values()) {
    const poles = of(st, 'pole');
    let tris = 0;
    for (const t of st.roadside) {
      switch (t.kind) {
        case 'fence': tris += BAR + (t.len > 0 ? 2 * BAR : 0); break;
        case 'pole': tris += 2 * BAR + (t.len > 0 && t !== poles[poles.length - 1] ? 3 * 8 * BAR : 0); break;
        case 'chevron': tris += BAR + 4; break;
        case 'km': tris += BAR + 4 * String(t.n).length; break;
        case 'snowpole': tris += 2 * BAR; break;
        // a stretch to the next: two sides, the top and two ends
        case 'stone': tris += t.len > 0 ? 10 : 0; break;
      }
    }
    const m = buildRoadsideMesh(st)!;
    assert.equal(m.mesh.ni / 3, tris, st.def.id);
    assert.equal(m.chunks.reduce((a, c) => a + c.count, 0), m.mesh.ni, st.def.id);
    const f = new Float32Array(m.mesh.verts.buffer, m.mesh.verts.byteOffset, m.mesh.nv * 8);
    for (const c of m.chunks) for (let k = c.off; k < c.off + c.count; k++) {
      const v = m.mesh.idx[k]!, d = Math.hypot(f[v * 8]! - c.x, f[v * 8 + 1]! - c.y, f[v * 8 + 2]! - c.z);
      assert.ok(d <= c.r, `${st.def.id}: a vertex ${d.toFixed(1)} m from its chunk's middle, of ${c.r.toFixed(1)}`);
    }
  }
});

test('no two things stand within a metre of each other', () => {
  // (a fence's posts stand 2.5 m apart along the road, nearer on the inside of a bend)
  for (const st of stages.values()) {
    const l = st.roadside;
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i]!, b = l[j]!, d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < 1) assert.fail(`${st.def.id}: a ${a.kind} and a ${b.kind} ${d.toFixed(2)} m apart`);
    }
  }
});
