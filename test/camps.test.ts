// Camps and colonies (docs/PLAN.md, Y; src/sim/world.ts: camps; src/render/models.ts: buildBase): a camp by the start
// of each course on the Moon, Mars, Titan and LHS 1140 b, with the things each world has, and a colony's habitats
// under each dome; each thing measured against every sample of the road, the ground under it, the boulders and the
// others; and each model against its size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBase } from '../src/render/models.ts';
import { BARE_EARTH_LAND, EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND, type Land } from '../src/sim/land.ts';
import { BASE_KINDS, COURSES, DOME_STAGES, LAND_STAGES, groundAt, type BaseKind, type Ground, type Stage } from '../src/sim/stage.ts';
import { BASE, BASE_SPREAD, BUILDING_CLEAR, COLONY_WALL, ON_WHEELS, ON_WHEELS_SPREAD, generateStage } from '../src/sim/world.ts';

const open = [...COURSES.filter(d => !d.test && !d.dome), ...LAND_STAGES];
const WORLD_LANDS: Land[] = [MOON_LAND, MARS_LAND, TITAN_LAND, LHS_1140_B_LAND];
/** What each world's camp may have (the habitat always), and under a dome. */
const HAS: Record<string, BaseKind[]> = {
  moon: ['habitat', 'lander', 'buggy', 'array', 'mast'], mars: ['habitat', 'rover', 'array', 'mast'], titan: ['habitat', 'rotorcraft', 'mast'],
  lhs1140b: ['habitat', 'array', 'mast'], dome: ['habitat'],
};

/** Each thing of a stage's camps: its kind, where it stands and its floor's height. */
function things(st: Stage): { kind: BaseKind; x: number; y: number; z: number }[] {
  return BASE_KINDS.flatMap(kind => Array.from({ length: st.base[kind].count }, (_, k) => {
    const d = st.base[kind].data.subarray(k * 8, k * 8 + 8);
    return { kind, x: d[0]!, y: d[1]!, z: d[2]! };
  }));
}
const stages: Stage[] = [];
for (const land of WORLD_LANDS) for (const def of open) stages.push(generateStage(def, land));
for (const def of DOME_STAGES) stages.push(generateStage(def));

test('a camp by the start of every course on the Moon, Mars, Titan and LHS 1140 b, a colony under every dome, nothing on Earth', () => {
  for (const st of stages) {
    const all = things(st), kinds = new Set(all.map(t => t.kind)), has = HAS[st.dome ? 'dome' : st.land.id]!;
    for (const k of kinds) assert.ok(has.includes(k), `${st.def.id} on ${st.land.id}: a ${k}`);
    if (st.dome) {
      assert.equal(st.camps.length, 2, `${st.def.id}: the colony's groups`);
      assert.ok(all.length >= 4, `${st.def.id}: ${all.length} habitats`);
      for (const t of all) assert.ok(Math.hypot(t.x - st.dome.x, t.z - st.dome.z) <= st.dome.r - COLONY_WALL - BASE[t.kind] + 1e-6, `${st.def.id}: a habitat by the dome's wall`);
      continue;
    }
    if (st.def.form?.kind === 'island' && !st.camps.length) { assert.equal(all.length, 0); continue; }      // (the island's flank is too steep for one)
    assert.equal(st.camps.length, 1, `${st.def.id} on ${st.land.id}: no camp`);
    assert.equal(all.filter(t => t.kind === 'habitat').length, 1);
    // (and one thing more at least: in COL DESCENT's steep valley there is room for little)
    assert.ok(all.length >= 2, `${st.def.id} on ${st.land.id}: ${all.length} things`);
    // by the start: its middle's nearest sample of the road 250 m before it to 350 m after it
    const c = st.camps[0]!;
    let best = Infinity, at = 0;
    for (let i = 0; i < st.n; i++) { const d = Math.hypot(st.px[i]! - c.x, st.pz[i]! - c.z); if (d < best) { best = d; at = i * 2; } }
    assert.ok(at > st.startS - 250 && at < st.startS + 350, `${st.def.id} on ${st.land.id}: the camp by ${(at - st.startS).toFixed(0)} m`);
  }
  // the Moon has its lander on half the courses or more, Titan its flying lander on most
  const count = (land: string, kind: BaseKind): number => stages.filter(st => !st.dome && st.land.id === land && st.base[kind].count > 0).length;
  assert.ok(count('moon', 'lander') >= open.length / 2, `${count('moon', 'lander')} landers`);
  assert.ok(count('titan', 'rotorcraft') >= open.length - 3, `${count('titan', 'rotorcraft')} on Titan`);
  for (const land of [EARTH_LAND, BARE_EARTH_LAND]) for (const def of open) {
    const st = generateStage(def, land);
    assert.equal(things(st).length + st.camps.length, 0, `${def.id} on ${land.id}`);
  }
  for (const def of COURSES.filter(d => d.test)) assert.equal(things(generateStage(def, MOON_LAND)).length, 0, def.id);
});

test('no car reaches a camp\'s thing: each stands 45 m and its size from every sample of the road, on no boulder or other thing', () => {
  let count = 0;
  for (const st of stages) {
    const all = things(st);
    for (const t of all) {
      count++;
      const r = BASE[t.kind];
      for (let i = 0; i < st.n; i++) {
        const d = Math.hypot(st.px[i]! - t.x, st.pz[i]! - t.z) - r;
        assert.ok(d >= BUILDING_CLEAR - 1e-6, `${st.def.id} on ${st.land.id}: a ${t.kind} ${d.toFixed(1)} m from the road at ${i * 2} m`);
      }
      const rock = st.inst.rock;
      for (let k = 0; k < rock.count; k++) {
        const d = Math.hypot(rock.data[k * 8]! - t.x, rock.data[k * 8 + 2]! - t.z);
        assert.ok(d > r, `${st.def.id} on ${st.land.id}: a boulder ${d.toFixed(1)} m from a ${t.kind}'s middle`);
      }
      for (const o of all) if (o !== t) assert.ok(Math.hypot(o.x - t.x, o.z - t.z) >= BASE[o.kind] + r, `${st.def.id}: a ${t.kind} in a ${o.kind}`);
    }
  }
  assert.ok(count >= 150, `${count} things`);
});

test('the ground under each thing is within its reach below its floor, round it and halfway in', () => {
  const g = {} as Ground;
  for (const st of stages) for (const t of things(st)) {
    const r = ON_WHEELS[t.kind] ?? BASE[t.kind];
    for (const [f, n] of [[1, 24], [0.5, 12]] as const) for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n * 2 * Math.PI, h = groundAt(st, t.x + f * r * Math.sin(a), t.z + f * r * Math.cos(a), -1, g).h;
      // (between the eight places the placing reads, the ground may rise or fall a little more); a thing on wheels
      // within a few centimetres of the ground's middle, the rest over ground that falls no further than they reach
      if (ON_WHEELS[t.kind]) assert.ok(Math.abs(h - t.y) <= ON_WHEELS_SPREAD / 2 + 0.15, `${st.def.id} on ${st.land.id}: a ${t.kind} ${(t.y - h).toFixed(2)} m over the ground`);
      else assert.ok(h <= t.y + 0.3 && h >= t.y - BASE_SPREAD - 0.2, `${st.def.id} on ${st.land.id}: a ${t.kind} ${(t.y - h).toFixed(2)} m over the ground`);
    }
  }
});

test('each model is the size of its thing, reaches below its floor as far as the ground may fall, and is small', () => {
  // across x and z, and up: the habitat 6.5 m across (its straps a little more) and 7.8 m high; the lander 9.45 m
  // across its footpads' diagonal (their middles 4.25 m out, each 0.94 m across) and 3.23 m high; the open rover 1.8 m wide (its wheels) and 3.1 m long; the
  // rover 2.7 m wide and 2.2 m high; the flying lander 3.85 m square and 1.75 m high
  const SIZE: Partial<Record<BaseKind, [x: number, z: number, y: number]>> = {
    habitat: [6.6, 6.6, 7.8], lander: [2 * (4.25 / Math.SQRT2 + 0.47), 2 * (4.25 / Math.SQRT2 + 0.47), 3.23], buggy: [1.79, 3.1, 1.75], rover: [2.7, 3.0, 2.2], rotorcraft: [3.85, 3.85, 1.75],
  };
  for (const kind of BASE_KINDS) {
    const m = buildBase(kind), f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity, out = 0;
    for (let i = 0; i < m.nv; i++) {
      out = Math.max(out, Math.hypot(f[i * 8]!, f[i * 8 + 2]!));
      x0 = Math.min(x0, f[i * 8]!); x1 = Math.max(x1, f[i * 8]!); z0 = Math.min(z0, f[i * 8 + 2]!); z1 = Math.max(z1, f[i * 8 + 2]!);
      y0 = Math.min(y0, f[i * 8 + 1]!); y1 = Math.max(y1, f[i * 8 + 1]!);
    }
    const s = SIZE[kind];
    if (s) {
      assert.ok(Math.abs(x1 - x0 - s[0]) < 0.12 && Math.abs(z1 - z0 - s[1]) < 0.12 && Math.abs(y1 - s[2]) < 0.12, `${kind}: ${(x1 - x0).toFixed(2)} by ${(z1 - z0).toFixed(2)}, ${y1.toFixed(2)} m high`);
    }
    // within its footprint, and down to where the ground may fall (the open rovers stand on their wheels)
    assert.ok(out <= BASE[kind] + 1e-3, `${kind}: ${out.toFixed(2)} m from its middle, past its footprint`);
    if (ON_WHEELS[kind]) {
      assert.ok(Math.abs(y0) < 0.05, `${kind}: its wheels or skids at ${y0.toFixed(2)} m`);
      // its wheels or skids, where they meet the ground, within the circle the placing reads the ground on
      for (let i = 0; i < m.nv; i++) if (f[i * 8 + 1]! < 0.05) assert.ok(Math.hypot(f[i * 8]!, f[i * 8 + 2]!) <= ON_WHEELS[kind]! + 0.1, `${kind}: a wheel past its circle`);
    }
    else assert.ok(y0 <= -BASE_SPREAD, `${kind}: to ${y0.toFixed(2)} m`);
    assert.ok(m.ni / 3 < 1500, `${kind}: ${m.ni / 3} triangles`);
  }
});
