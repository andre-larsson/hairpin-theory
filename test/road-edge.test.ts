// The land beside the road as it is drawn (src/render/stage-mesh.ts), against the ground the car drives on: past the
// road ribbon's edge the land is drawn at about the ground's height, with no step down from the ribbon to it (the
// playtest of 2026-12-12 found a step about a metre high there, its face's texture stretched down it), and inside the
// ribbon the land stays under it, so that it does not show through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTerrainMesh } from '../src/render/stage-mesh.ts';
import { COURSES, RIB, groundAt, gridH, type Ground } from '../src/sim/stage.ts';
import { GRID, generateStage } from '../src/sim/world.ts';

const share = (a: number[], f: (x: number) => boolean): number => a.filter(f).length / a.length;
const at = (a: number[], p: number): number => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))]!;

for (const id of ['north-cut', 'ridge-road']) {
  test(`${id}: past the ribbon's edge the land is drawn at the ground's height, and inside it under the ribbon`, () => {
    const st = generateStage(COURSES.find(c => c.id === id)!), g = st.grid, nx = g.nx, mesh = buildTerrainMesh(st).mesh;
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
    assert.ok(at(step, 0.5) < 0.1 && at(step, 0.95) < 0.25, `the step past the edge: median ${at(step, 0.5).toFixed(3)} m, 95th percentile ${at(step, 0.95).toFixed(3)} m`);
    const through = share(over, p => p > 0.01);
    assert.ok(through < 0.01, `the land over the ribbon by more than 1 cm at ${(through * 100).toFixed(2)}% of its points`);
  });
}
