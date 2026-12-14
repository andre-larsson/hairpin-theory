// Farms (docs/PLAN.md, X; src/sim/world.ts: farms; src/render/models.ts: buildBuilding): where each building
// stands, measured against every sample of the road, every tree and rock and the ground, and not by what placed it;
// on which lands; its paint as the shader reads it; and its model against its size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OFF_ROAD } from '../src/game/race.ts';
import { BUILDING_CLEAR, BUILDING, FOUNDATION, generateStage } from '../src/sim/world.ts';
import { BARE_EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND } from '../src/sim/land.ts';
import { COURSES, groundAt, type BuildingKind, type Ground, type Stage } from '../src/sim/stage.ts';
import { FLOOR, buildBuilding } from '../src/render/models.ts';

const courses = COURSES.filter(d => !d.test);
const stages = new Map<string, Stage>(courses.map(d => [d.id, generateStage(d)]));
const KINDS: BuildingKind[] = ['house', 'barn', 'shed'];

/** Each building of a stage: its kind, where it stands, its floor's ground, its size, its turn's cosine and sine,
 *  its tint, and whether it is a farm's (within 25 m of a farm's yard) or a village's (test/zones.test.ts). */
function buildings(st: Stage): { kind: BuildingKind; x: number; y: number; z: number; sc: number; c: number; s: number; tint: number; farm: boolean }[] {
  return KINDS.flatMap(kind => {
    const it = st.buildings[kind];
    return Array.from({ length: it.count }, (_, k) => {
      const d = it.data.subarray(k * 8, k * 8 + 8), x = d[0]!, z = d[2]!;
      return { kind, x, y: d[1]!, z, sc: d[3]!, c: d[4]!, s: d[5]!, tint: d[6]!, farm: st.farms.some(f => Math.hypot(f.x - x, f.z - z) < 25) };
    });
  });
}
const farmBuildings = (st: Stage): ReturnType<typeof buildings> => buildings(st).filter(b => b.farm);
/** A point `u` of the half width and `v` of the half depth from a building's middle (a model's x turned lies along
 *  (c, −s), its z along (s, c): the turn of gl.ts's vertex shader, written out again). */
const corner = (b: ReturnType<typeof buildings>[number], u: number, v: number): [number, number] => {
  const w = BUILDING[b.kind].w * b.sc, d = BUILDING[b.kind].d * b.sc;
  return [b.x + u * w / 2 * b.c + v * d / 2 * b.s, b.z + v * d / 2 * b.c - u * w / 2 * b.s];
};
/** How far (px, pz) is from a building's footprint: 0 inside it. */
function fromFootprint(b: ReturnType<typeof buildings>[number], px: number, pz: number): number {
  const w = BUILDING[b.kind].w * b.sc, d = BUILDING[b.kind].d * b.sc, dx = px - b.x, dz = pz - b.z;
  const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
  return Math.hypot(Math.max(0, Math.abs(lx) - w / 2), Math.max(0, Math.abs(lz) - d / 2));
}

test('farms stand on most courses of Earth\'s land, and nowhere else', () => {
  const withFarms = [...stages.values()].filter(st => st.farms.length > 0).map(st => st.def.id);
  assert.ok(withFarms.length >= 5, `farms on ${withFarms.join(', ')}`);
  for (const st of stages.values()) {
    if (st.dome) assert.equal(buildings(st).length, 0, `${st.def.id}: a building under a dome`);
    // each farm has its house and its barn
    for (const f of st.farms) for (const kind of ['house', 'barn'] as const)
      assert.ok(buildings(st).some(b => b.kind === kind && Math.hypot(b.x - f.x, b.z - f.z) < 25), `${st.def.id}: a farm with no ${kind}`);
    // a farm's buildings are as built, and every building is a farm's or a village's house
    for (const b of buildings(st)) assert.ok(b.farm ? b.sc === 1 : b.kind === 'house' && st.zone, `${st.def.id}: a ${b.kind} of neither a farm nor a village`);
  }
  for (const def of courses.filter(d => !d.dome)) for (const land of [MOON_LAND, MARS_LAND, TITAN_LAND, LHS_1140_B_LAND, BARE_EARTH_LAND])
    assert.equal(buildings(generateStage(def, land)).length, 0, `${def.id}: a building on ${land.id}`);
});

test('no car reaches a building: each stands 45 m from every sample of the road, past where a car is put back', () => {
  // a car is put back when its middle is OFF_ROAD from the road's middle; its bumpers reach 2 m from its middle, and
  // the samples are 2 m apart
  assert.ok(BUILDING_CLEAR > OFF_ROAD + 2 + 1 + 1, 'the margin');
  let count = 0;
  for (const st of stages.values()) for (const b of farmBuildings(st)) {
    count++;
    for (let i = 0; i < st.n; i++) {
      const d = fromFootprint(b, st.px[i]!, st.pz[i]!);
      assert.ok(d >= BUILDING_CLEAR - 1e-9, `${st.def.id}: a ${b.kind} ${d.toFixed(1)} m from the road at ${i * 2} m`);
    }
  }
  assert.ok(count >= 30, `${count} buildings`);
});

test('no tree or rock stands in a building, and the ground under it is within its foundation', () => {
  const g = {} as Ground;
  for (const st of stages.values()) {
    const all = buildings(st), farmed = all.filter(b => b.farm);
    for (const kind of ['spruce', 'birch', 'rock'] as const) {
      const it = st.inst[kind];
      for (let k = 0; k < it.count; k++) {
        const x = it.data[k * 8]!, z = it.data[k * 8 + 2]!;
        for (const b of farmed) assert.ok(fromFootprint(b, x, z) > 2.5, `${st.def.id}: a ${kind} ${fromFootprint(b, x, z).toFixed(1)} m from a ${b.kind}`);
      }
    }
    for (const b of all) {
      // the ground at the corners and the middle: none higher than the floor's ground, none lower than the foundation
      // (the instance keeps its height to a 32-bit float's grain)
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
        const [x, z] = corner(b, u, v), h = groundAt(st, x, z, -1, g).h;
        assert.ok(h <= b.y + 1e-4 && h >= b.y - FOUNDATION - 1e-4, `${st.def.id}: a ${b.kind} ${(b.y - h).toFixed(2)} m over the ground`);
      }
      // nor do two buildings stand in each other
      for (const o of all) if (o !== b) assert.ok(fromFootprint(o, ...corner(b, 0, 0)) > 1, `${st.def.id}: two buildings in one place`);
    }
  }
});

test('each building\'s paint, as the shader reads its tint, is one its kind is given', () => {
  // gl.ts: BUILT, written out again: the first digit in eights the walls, the next in fours the roof, then the door
  const read = (t: number): [number, number, number] => {
    const k = t * 8, k2 = (k - Math.floor(k)) * 4;
    return [Math.min(Math.floor(k), 7), Math.min(Math.floor(k2), 3), Math.min(Math.floor((k2 - Math.floor(k2)) * 4), 3)];
  };
  const seen = new Set<string>();
  for (const st of stages.values()) for (const b of buildings(st)) {
    const [wall, roof, door] = read(Math.fround(b.tint));
    seen.add(`${b.kind} ${wall}`);
    // red, grey or brown for a barn and a shed; under snow, a white roof
    if (b.kind !== 'house') assert.ok([0, 3, 6].includes(wall), `${st.def.id}: a ${b.kind} in paint ${wall}`);
    if (st.def.surface === 'snow') assert.equal(roof, 3, `${st.def.id}: a roof with no snow`);
    else assert.ok(roof < 3, `${st.def.id}: snow on a roof`);
    assert.ok(door >= 0 && door <= 3);
  }
  assert.ok([...seen].filter(s => s.startsWith('house')).length >= 3, `the houses' paints: ${[...seen].join(', ')}`);
});

test('each model stands on its footprint, with its roof past it, and is small', () => {
  for (const kind of KINDS) {
    const m = buildBuilding(kind), f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8), { w, d } = BUILDING[kind];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity;
    for (let i = 0; i < m.nv; i++) {
      x0 = Math.min(x0, f[i * 8]!); x1 = Math.max(x1, f[i * 8]!); z0 = Math.min(z0, f[i * 8 + 2]!); z1 = Math.max(z1, f[i * 8 + 2]!); y0 = Math.min(y0, f[i * 8 + 1]!);
    }
    // the roof reaches 0.3 to 0.5 m past the walls; the foundation goes below where the ground may fall
    assert.ok(x1 - x0 > w + 0.5 && x1 - x0 < w + 1.2 && z1 - z0 > d + 0.5 && z1 - z0 < d + 1.2 + (kind === 'house' ? 0.8 : 0), `${kind}: ${(x1 - x0).toFixed(2)} by ${(z1 - z0).toFixed(2)} m`);
    assert.ok(y0 <= -FOUNDATION && FLOOR > 0, `${kind}: its foundation to ${y0}`);
    assert.ok(m.ni / 3 < 500, `${kind}: ${m.ni / 3} triangles`);
  }
});
