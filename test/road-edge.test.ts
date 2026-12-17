// The land beside the road as it is drawn (src/render/stage-mesh.ts), against the ground the car drives on: past the
// road ribbon's edge the land is drawn at about the ground's height, with no step down from the ribbon to it (the
// playtest of 2026-12-12 found a step about a metre high there, its face's texture stretched down it), and inside the
// ribbon the land stays under it, so that it does not show through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROAD_TILE, buildRoadMesh, buildTerrainMesh } from '../src/render/stage-mesh.ts';
import { L } from '../src/render/theme.ts';
import { COURSES, LAND_STAGES, RIB, groundAt, gridH, type Ground } from '../src/sim/stage.ts';
import { EARTH, MOON } from '../src/sim/environment.ts';
import { GRID, generateStage } from '../src/sim/world.ts';

const share = (a: number[], f: (x: number) => boolean): number => a.filter(f).length / a.length;
const at = (a: number[], p: number): number => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))]!;

for (const [id, ground, high] of [['north-cut', EARTH.land, 0.25], ['ridge-road', EARTH.land, 0.25], ['crater-rim', MOON.land, 0.28]] as const) {      // (the crater rim's road is the widest, to 10 m)
  test(`${id}: past the ribbon's edge the land is drawn at the ground's height, and inside it under the ribbon`, () => {
    const st = generateStage([...COURSES, ...LAND_STAGES].find(c => c.id === id)!, ground), g = st.grid, nx = g.nx, mesh = buildTerrainMesh(st).mesh;
    // the drawn height of each of the grid's points, from the mesh's vertices
    const f = new Float32Array(mesh.verts.buffer, mesh.verts.byteOffset, mesh.nv * 8), drawn = new Float64Array(nx * g.nz).fill(NaN);
    for (let i = 0; i < mesh.nv; i++) drawn[Math.round(f[i * 8]! / GRID) + Math.round(f[i * 8 + 2]! / GRID) * nx] = f[i * 8 + 1]!;
    // the land between them, as its two triangles in each cell draw it: (a, d, c) where v ≥ u, else (a, c, b)
    const land = (x: number, z: number): number => {
      const fx = x / GRID, fz = z / GRID, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, o = ix + iz * nx;
      const a = drawn[o]!, b = drawn[o + 1]!, c = drawn[o + nx + 1]!, d = drawn[o + nx]!;
      return v >= u ? a + (d - a) * v + (c - d) * u : a + (b - a) * u + (c - b) * v;
    };
    const out = {} as Ground, step: number[] = [], over: number[] = [];
    for (let i = 5; i < st.n - 5; i += 2) {
      const cx = st.px[i]!, cz = st.pz[i]!, rx = -st.tz[i]!, rz = st.tx[i]!, hw = st.hw[i]!;
      for (const side of [-1, 1]) {
        // how far the land lies under the ground at its lowest in the 6 m past the edge, where no other part of the road is
        let most = 0, clear = true;
        for (let d = RIB + 0.35; d <= RIB + 6 && clear; d += 0.25) {
          const x = cx + rx * d * side, z = cz + rz * d * side, h = gridH(st, x, z), l = land(x, z);
          groundAt(st, x, z, i, out); clear = out.i < 0 || Math.abs(out.d) >= RIB;
          if (h === h && l === l) most = Math.max(most, h - l);
        }
        if (clear) step.push(most);
        for (let d = hw; d < RIB - 0.05; d += 0.25) {
          const x = cx + rx * d * side, z = cz + rz * d * side, l = land(x, z);
          groundAt(st, x, z, i, out);
          if (Math.abs(Math.abs(out.d) - d) < 0.5 && l === l) over.push(l - out.h);
        }
      }
    }
    // until 2026-12-12: a median of 0.6 m and 0.99 m at the 95th percentile, on both
    assert.ok(at(step, 0.5) < 0.1 && at(step, 0.95) < high, `the step past the edge: median ${at(step, 0.5).toFixed(3)} m, 95th percentile ${at(step, 0.95).toFixed(3)} m`);
    const through = share(over, p => p > 0.01);
    assert.ok(through < 0.01, `the land over the ribbon by more than 1 cm at ${(through * 100).toFixed(2)}% of its points`);
  });
}

// Each strip of the ribbon has vertices of its own and two textures of its own, so where two strips meet there are two
// vertices in one place: the picture has no seam there only if both show the same textures, each by the same share.
// Mill-race has side roads, switchbacks a change of surface and col-descent moor, where the pairs of textures change.
for (const id of ['north-cut', 'frost-line', 'mill-race', 'switchbacks', 'col-descent']) {
  test(`${id}: the road, its edge, its verge and its bank meet with no seam between their textures`, () => {
    const st = generateStage(COURSES.find(c => c.id === id)!), m = buildRoadMesh(st).mesh;
    const f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8), u = m.verts;
    // how much of the picture each layer is at a vertex, in 255ths
    const shows = (v: number): Map<number, number> => {
      const [a, b, k] = [u[v * 32 + 28]!, u[v * 32 + 29]!, u[v * 32 + 30]!], out = new Map([[a, 255 - k]]);
      return out.set(b, (out.get(b) ?? 0) + k);
    };
    let meets = 0, worst = 0, where = '';
    for (let v = 1; v < m.nv; v++) {
      if ([0, 1, 2].some(c => f[v * 8 + c] !== f[(v - 1) * 8 + c])) continue;
      meets++;
      const p = shows(v - 1), q = shows(v);
      for (const l of new Set([...p.keys(), ...q.keys()])) { const d = Math.abs((p.get(l) ?? 0) - (q.get(l) ?? 0)); if (d > worst) { worst = d; where = `layer ${l} at sample ${Math.floor(v / (m.nv / st.n))}`; } }
    }
    assert.equal(meets, 6 * st.n, 'seven strips meet at six places on every row');
    assert.ok(worst <= 2, `${worst} of 255 apart: ${where}`);
  });
}

test('the lanes of a road keep their place, by the metre, where the road is wider or narrower', () => {
  const st = generateStage(COURSES.find(c => c.id === 'mill-race')!), m = buildRoadMesh(st).mesh, f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8), per = m.nv / st.n;
  for (let i = 0; i < st.n; i++) for (let v = i * per; v < (i + 1) * per; v++) {
    if (m.verts[v * 32 + 28] !== L.GRAVEL) continue;
    const d = (f[v * 8]! - st.px[i]!) * -st.tz[i]! + (f[v * 8 + 2]! - st.pz[i]!) * st.tx[i]!;
    assert.ok(Math.abs((f[v * 8 + 3]! - 0.5) * ROAD_TILE - d) < 0.01, `sample ${i}: ${d} m from the middle`);
  }
});
