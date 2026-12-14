// The land far from the road, for the picture only. The simulation builds land 170 m from the road (REACH in
// sim/world.ts), which a thick fog hid in Loose Gravel; in clear air the eye sees kilometres farther, so the picture
// needs land out there. A coarse grid out to FAR_REACH past the stage: the height of the road carried out (nearer
// samples count more), the same relief as the land near the road, and hills that grow with the distance from it.
// Where it meets the land of the stage it takes that land's height, and lies a little under it. Typed arrays only.

import { fbm2, noise2, smooth } from '../sim/util.ts';
import { formHeight, formHills, gridH, valleyWall, type Stage } from '../sim/stage.ts';
import { MeshB } from './mesh.ts';
import type { ChunkedMesh, Chunk } from './stage-mesh.ts';
import { LAND_THEMES, themeOf } from './theme.ts';
import type { Land } from '../sim/land.ts';

export const FAR_CELL = 50;          // metres between its points
export const FAR_REACH = 6000;       // how far past the stage it goes
const UNDER = 1.5;                   // how far under the stage's land it lies where the two meet
const CHUNK_CELLS = 20;              // a kilometre a side, for culling

/** The far land around a stage. Under a dome it is the land outside, seen through the glass: `outside`, the world's
 *  land, gives its look (the dome's floor is planted); with none it is not built, as until 2026-12-14, when the
 *  shell was frosted and hid it. */
export function buildFarLand(st: Stage, outside?: Land): ChunkedMesh | null {
  if (st.dome && !outside) return null;
  const def = st.def, seed = st.seed, C = FAR_CELL, x0 = -FAR_REACH, z0 = -FAR_REACH;
  const nx = Math.ceil((st.sizeX + 2 * FAR_REACH) / C) + 1, nz = Math.ceil((st.sizeZ + 2 * FAR_REACH) / C) + 1;
  // the road every 50 m: its height carried out by inverse distance
  const rx: number[] = [], rz: number[] = [], ry: number[] = [];
  for (let i = 0; i < st.n; i += 25) { rx.push(st.px[i]!); rz.push(st.pz[i]!); ry.push(st.py[i]!); }
  // a valley goes on past both ends of its road: its floor carried on along the way from the start to the finish,
  // falling as the land does along it
  if (def.valley) {
    const a = 0, b = st.n - 1, dx = st.px[b]! - st.px[a]!, dz = st.pz[b]! - st.pz[a]!, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, fall = (st.py[b]! - st.py[a]!) / l;
    for (let k = 50; k <= FAR_REACH + 1000; k += 50) {
      rx.push(st.px[b]! + ux * k, st.px[a]! - ux * k); rz.push(st.pz[b]! + uz * k, st.pz[a]! - uz * k); ry.push(st.py[b]! + fall * k, st.py[a]! - fall * k);
    }
  }
  // a landform: its height at those places on the road, carried out alike, and its own height here
  const form = st.form ? rx.map((x, k) => formHeight(st, x, rz[k]!)) : null;
  const h = new Float32Array(nx * nz), near = new Float32Array(nx * nz), corr = new Float32Array(nx * nz), known = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * C, z = z0 + j * C, o = i + j * nx;
    let sw = 0, sy = 0, sf = 0, best = Infinity;
    for (let k = 0; k < rx.length; k++) {
      const dx = x - rx[k]!, dz = z - rz[k]!, d2 = dx * dx + dz * dz, w = 1 / ((d2 + 1e4) * (d2 + 1e4));
      sw += w; sy += w * ry[k]!; if (d2 < best) best = d2;
      if (form) sf += w * form[k]!;
    }
    const d = Math.sqrt(best);
    const N = def.relief * fbm2(x / 260, z / 260, seed + 21, 3) + def.relief * 0.22 * noise2(x / 60, z / 60, seed + 22) + 0.45 * noise2(x / 14, z / 14, seed + 23);
    const hills = def.relief * 4 * (0.6 + fbm2(x / 1400, z / 1400, seed + 91, 3)) * smooth(200, 1600, d);
    h[o] = form ? sy / sw + N + 11 * smooth(95, 170, d) + hills * formHills(st, x, z) + formHeight(st, x, z) - sf / sw
      : sy / sw + N + 11 * smooth(95, 170, d) + hills + (def.valley ? valleyWall(def.valley, d) : 0);
    near[o] = gridH(st, x, z);
    if (near[o] === near[o]) { corr[o] = near[o]! - h[o]!; known[o] = 1; }
  }
  // where the stage's land ends, carry its difference from this land out, fading over half a kilometre
  for (let pass = 0; pass < 10; pass++) {
    const next = known.slice(), add = corr.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = i + j * nx; if (known[o]) continue;
      let s = 0, n = 0;
      for (const q of [o - 1, o + 1, o - nx, o + nx]) if (known[q]) { s += corr[q]!; n++; }
      if (n) { add[o] = 0.8 * s / n; next[o] = 1; }
    }
    known.set(next); corr.set(add);
  }
  const th = st.dome && outside ? LAND_THEMES[outside.id][def.surface] : themeOf(def, st.land), mb = new MeshB(1 << 16), map = new Int32Array(nx * nz);
  const H = (i: number, j: number): number => { const o = i + j * nx; return near[o] === near[o] ? near[o]! - UNDER : h[o]! + corr[o]!; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * C, z = z0 + j * C, y = H(i, j);
    const ax = (H(Math.max(0, i - 1), j) - H(Math.min(nx - 1, i + 1), j)) / (2 * C), az = (H(i, Math.max(0, j - 1)) - H(i, Math.min(nz - 1, j + 1))) / (2 * C);
    const l = Math.hypot(ax, 1, az), ny = 1 / l, t = 0.72 + 0.28 * (0.5 + 0.5 * noise2(x / 23, z / 23, seed + 41));
    map[i + j * nx] = mb.vert(x, y, z, ax / l, ny, az / l, x / 4, z / 4, t, t, t, 1, th.ground, th.rock, smooth(0.86, 0.7, ny), 0);
  }
  const chunks: Chunk[] = [];
  for (let cj = 0; cj * CHUNK_CELLS < nz - 1; cj++) for (let ci = 0; ci * CHUNK_CELLS < nx - 1; ci++) {
    const start = mb.ni; let lo = Infinity, hi = -Infinity;
    for (let j = cj * CHUNK_CELLS; j < (cj + 1) * CHUNK_CELLS && j < nz - 1; j++) for (let i = ci * CHUNK_CELLS; i < (ci + 1) * CHUNK_CELLS && i < nx - 1; i++) {
      const o = i + j * nx;
      // where the stage's land covers all of a cell, it is not drawn
      const cx = x0 + (i + 0.5) * C, cz = z0 + (j + 0.5) * C, middle = gridH(st, cx, cz);
      if (near[o] === near[o] && near[o + 1] === near[o + 1] && near[o + nx] === near[o + nx] && near[o + nx + 1] === near[o + nx + 1] && middle === middle) continue;
      mb.idx3(map[o]!, map[o + nx]!, map[o + nx + 1]!); mb.idx3(map[o]!, map[o + nx + 1]!, map[o + 1]!);
      for (const q of [o, o + 1, o + nx, o + nx + 1]) { const y = H(q % nx, Math.floor(q / nx)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    const half = CHUNK_CELLS * C / 2;
    if (mb.ni > start) chunks.push({ x: x0 + ci * CHUNK_CELLS * C + half, y: (lo + hi) / 2, z: z0 + cj * CHUNK_CELLS * C + half, r: half * Math.SQRT2 + (hi - lo) / 2 + 30, off: start, count: mb.ni - start });
  }
  return { mesh: mb.data(), chunks };
}
