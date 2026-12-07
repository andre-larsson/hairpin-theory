// Ported from Loose Gravel's 04-world.js. The code is the same; the types are new. The three mesh builders are
// not here: they come with the renderer, and the reference holds the digests they must reproduce.
//
// The land around the road: a height grid and the scenery on it.

import { TAU, fbm2, lerp, noise2, rng, smooth } from './util.ts';
import { buildStage, groundAt, roadAt, type Gate, type Ground, type InstanceKind, type Stage, type StageDef, type Surface } from './stage.ts';

export const GRID = 5;     // metres per terrain cell
const REACH = 170;         // terrain is built this far from the road, and under the whole of a dome
// Under a dome, land far from the road takes the road's mean height: this weight is nothing beside the road's near it.
const FAR_WEIGHT = 1e-10;
export const CHUNK = 16;   // cells per chunk side (80 m)

// How thick the ferns and the brush grow. It decides how many random numbers the scenery draws, so it is part of
// the stage, not of its look. (In Loose Gravel it sits in THEMES, with the colours.)
const FERNS: Record<Surface, number> = { gravel: 1, snow: 0.35, tarmac: 0.8 };

function buildTerrain(st: Stage): void {
  const def = st.def, seed = st.seed, nx = Math.ceil(st.sizeX / GRID) + 1, nz = Math.ceil(st.sizeZ / GRID) + 1;
  const h = new Float32Array(nx * nz).fill(NaN), dm = new Float32Array(nx * nz).fill(1e6);
  const C = 60, cw = Math.ceil(st.sizeX / C) + 1, ch = Math.ceil(st.sizeZ / C) + 1, cells: (number[] | undefined)[] = new Array(cw * ch);
  for (let i = 0; i < st.n; i += 3) { const k = Math.floor(st.px[i]! / C) + Math.floor(st.pz[i]! / C) * cw; (cells[k] || (cells[k] = [])).push(i); }
  const R2 = 180 * 180, px = st.px, py = st.py, pz = st.pz, dome = st.dome;
  let mean = 0;
  if (dome) { for (let i = 0; i < st.n; i++) mean += py[i]!; mean /= st.n; }
  for (let iz = 0; iz < nz; iz++) {
    const z = iz * GRID, cz = Math.floor(z / C);
    for (let ix = 0; ix < nx; ix++) {
      const x = ix * GRID, cx = Math.floor(x / C);
      let best = Infinity, sw = 0, sy = 0;
      for (let b = cz - 3; b <= cz + 3; b++) {
        if (b < 0 || b >= ch) continue;
        for (let a = cx - 3; a <= cx + 3; a++) {
          if (a < 0 || a >= cw) continue;
          const l = cells[a + b * cw]; if (!l) continue;
          for (let q = 0; q < l.length; q++) {
            const i = l[q]!, dx = x - px[i]!, dz = z - pz[i]!, d2 = dx * dx + dz * dz;
            if (d2 < best) best = d2;
            if (d2 < R2) { const f = 1 - d2 / R2, w = f * f / ((d2 + 4) * (d2 + 4)); sw += w; sy += w * py[i]!; }
          }
        }
      }
      const under = !!dome && (x - dome.x) * (x - dome.x) + (z - dome.z) * (z - dome.z) < (dome.r + GRID * 2) * (dome.r + GRID * 2);
      if (best > REACH * REACH && !under) continue;
      const d = Math.sqrt(best), o = ix + iz * nx;
      dm[o] = d;
      const N = def.relief * fbm2(x / 260, z / 260, seed + 21, 3) + def.relief * 0.22 * noise2(x / 60, z / 60, seed + 22) + 0.45 * noise2(x / 14, z / 14, seed + 23);
      h[o] = (under ? (sy + FAR_WEIGHT * mean) / (sw + FAR_WEIGHT) : sy / sw) + N * smooth(6, 70, d) + 11 * smooth(95, 170, d);
    }
  }
  st.grid = { nx, nz, cell: GRID, h, dm };
}

function buildScenery(st: Stage): void {
  const R = rng(st.seed + 77), def = st.def, g = st.grid, nx = g.nx, dm = g.dm, ferns = FERNS[def.surface];
  const inst: Record<InstanceKind, number[]> = { spruce: [], birch: [], rock: [], fern: [], tuft: [] };      // x, y, z, scale, rot, tint, sy
  const obstacles: number[] = [];                                                    // x, z, r
  const tmp = {} as Ground;
  const put = (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => list.push(x, y, z, scale, R() * TAU, tint, sy == null ? 1 : sy);
  for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
    const o = ix + iz * nx, d0 = dm[o]!, d1 = dm[o + 1]!, d2 = dm[o + nx]!, d3 = dm[o + nx + 1]!;
    if (d0 > 1e5 || d1 > 1e5 || d2 > 1e5 || d3 > 1e5) continue;
    const dc = (d0 + d1 + d2 + d3) / 4, x0 = ix * GRID, z0 = iz * GRID;
    // trees
    const clear = 0.12 + 0.88 * smooth(-0.55, -0.25, noise2(x0 / 110, z0 / 110, st.seed + 31));
    const p = (dc < 26 ? 0.5 : dc < 70 ? 0.36 : 0.2) * clear * def.trees;
    if (dc > 4 && R() < p) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID;
      groundAt(st, x, z, -1, tmp);
      const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
      if (near > 3 && tmp.h === tmp.h) {
        if (R() < (dc < 18 ? def.birch * 1.3 : def.birch * 0.4)) {
          const sc = 0.75 + R() * 0.6; put(inst.birch, x, tmp.h - 0.15, z, sc, 0.82 + R() * 0.18);
          if (dc < 45) obstacles.push(x, z, 0.11 * sc + 0.04);
        } else {
          const sc = (dc > 60 ? 0.85 : 0.68) + R() * 0.85; put(inst.spruce, x, tmp.h - 0.2, z, sc, 0.74 + R() * 0.26, 0.9 + R() * 0.25);
          if (dc < 45) obstacles.push(x, z, 0.2 * sc + 0.05);
        }
      }
    }
    // young spruces: undergrowth, too thin to stop a car
    if (dc > 5 && dc < 60 && R() < 0.1 * def.trees) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID;
      groundAt(st, x, z, -1, tmp);
      const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
      if (near > 2.6 && tmp.h === tmp.h) put(inst.spruce, x, tmp.h - 0.1, z, 0.14 + R() * 0.2, 0.8 + R() * 0.2, 1.1 + R() * 0.3);
    }
    // loose boulders
    if (dc > 5 && dc < 45 && R() < 0.012 * def.rocks) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID, r = 0.35 + R() * R() * 1.1;
      groundAt(st, x, z, -1, tmp);
      const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
      if (near > 1.9 + r && tmp.h === tmp.h) { put(inst.rock, x, tmp.h - r * 0.35, z, r, 0.8 + R() * 0.2, 0.7 + R() * 0.4); if (r >= 0.5) obstacles.push(x, z, r * 0.85); }
    }
    // ferns and brush
    if (dc < 30) {
      const cnt = Math.floor(R() * 3.4 * ferns);
      for (let k = 0; k < cnt; k++) {
        const x = x0 + R() * GRID, z = z0 + R() * GRID;
        groundAt(st, x, z, -1, tmp);
        const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
        if (near > 1 && tmp.h === tmp.h) put(inst.fern, x, tmp.h - 0.05, z, 0.55 + R() * 0.6, 0.8 + R() * 0.2);
      }
    }
  }
  // rock banks on the inside of some corners
  for (const c of st.segs) {
    if (c.type !== 'c' || c.sev > 4 || R() > 0.5 * Math.min(1.6, def.rocks)) continue;
    for (let s = c.s0 + 3; s < c.s1 - 3; s += 3 + R() * 2.2) {
      const q = roadAt(st, s), r = 1.1 + R() * 1.3, d = c.dir * (q.hw + 2.7 + r * 0.9 + R() * 0.8);
      const x = q.x - q.tz * d, z = q.z + q.tx * d;
      groundAt(st, x, z, -1, tmp); if (tmp.h !== tmp.h) continue;
      put(inst.rock, x, tmp.h - r * 0.4, z, r, 0.82 + R() * 0.18, 0.75 + R() * 0.35); obstacles.push(x, z, r * 0.85);
      if (R() < 0.55) {
        const r2 = r * (1 + R() * 0.5), d2 = d + c.dir * (r + r2 * 0.6), x2 = q.x - q.tz * d2, z2 = q.z + q.tx * d2;
        groundAt(st, x2, z2, -1, tmp); if (tmp.h === tmp.h) { put(inst.rock, x2, tmp.h - r2 * 0.2, z2, r2, 0.8 + R() * 0.2, 0.8 + R() * 0.4); obstacles.push(x2, z2, r2 * 0.85); }
      }
    }
  }
  // grass along the verges
  if (def.surface !== 'snow') for (let i = 0; i < st.n - 1; i++) for (const sg of [-1, 1]) {
    if (R() > 0.55) continue;
    const d = sg * (st.hw[i]! + 0.25 + R() * 2.6), t = R(), x = lerp(st.px[i]!, st.px[i + 1]!, t) - st.tz[i]! * d, z = lerp(st.pz[i]!, st.pz[i + 1]!, t) + st.tx[i]! * d;
    groundAt(st, x, z, i, tmp);
    put(inst.tuft, x, tmp.h - 0.03, z, 0.35 + R() * 0.45, 0.78 + R() * 0.22);
  }
  // gate posts at the start and the finish
  st.gates = [{ s: st.startS, kind: 'start' }, { s: st.finishS, kind: 'finish' }] as Gate[];
  for (const gt of st.gates) {
    const q = roadAt(st, gt.s); gt.q = q; gt.w = q.hw + 1.0;
    for (const sg of [-1, 1]) { const x = q.x - q.tz * sg * gt.w, z = q.z + q.tx * sg * gt.w; groundAt(st, x, z, q.i, tmp); gt[sg < 0 ? 'yl' : 'yr'] = tmp.h; obstacles.push(x, z, 0.14); }
  }

  // obstacle lookup: cells of 8 m
  const oc = 8, ow = Math.ceil(st.sizeX / oc) + 1, omap = new Map<number, number[]>();
  for (let i = 0; i < obstacles.length; i += 3) {
    const k = Math.floor(obstacles[i]! / oc) + Math.floor(obstacles[i + 1]! / oc) * ow;
    let l = omap.get(k); if (!l) omap.set(k, l = []); l.push(i);
  }
  st.obst = { list: obstacles, cell: oc, w: ow, map: omap };

  // sort the instances into chunks
  const cs = GRID * CHUNK, cwid = Math.ceil(st.sizeX / cs) + 1;
  st.chunkSize = cs; st.chunkW = cwid; st.inst = {} as Stage['inst'];
  for (const type in inst) {
    const a = inst[type as InstanceKind], n = a.length / 7, order = new Uint32Array(n), keys = new Int32Array(n);
    for (let i = 0; i < n; i++) { order[i] = i; keys[i] = Math.floor(a[i * 7]! / cs) + Math.floor(a[i * 7 + 2]! / cs) * cwid; }
    order.sort((p, q) => keys[p]! - keys[q]!);
    const data = new Float32Array(n * 8), ranges = new Map<number, [number, number]>();
    for (let k = 0; k < n; k++) {
      const i = order[k]! * 7, o = k * 8;
      data[o] = a[i]!; data[o + 1] = a[i + 1]!; data[o + 2] = a[i + 2]!; data[o + 3] = a[i + 3]!;
      data[o + 4] = Math.cos(a[i + 4]!); data[o + 5] = Math.sin(a[i + 4]!); data[o + 6] = a[i + 5]!; data[o + 7] = a[i + 6]!;
      const key = keys[order[k]!]!, r = ranges.get(key);
      if (r) r[1]++; else ranges.set(key, [k, 1]);
    }
    st.inst[type as InstanceKind] = { data, ranges, count: n };
  }
}

// Everything a stage needs that is not a mesh.
export function generateStage(def: StageDef): Stage {
  const st = buildStage(def) as Stage;      // the road; the two calls below add what makes it a Stage
  buildTerrain(st);
  buildScenery(st);
  return st;
}
