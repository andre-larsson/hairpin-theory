// The land around the road: a height grid and the scenery on it, as the world's land has them (land.ts). On Earth's
// land, the default, the stage is the reference's to the last bit. The mesh builders are not here: they come with the
// renderer (render/stage-mesh.ts), and the reference holds the digests they must reproduce.

import { CRATER_MIN, EARTH_LAND, EQUILIBRIUM, domeFloor, type Land } from './land.ts';
import { TAU, fbm2, lerp, noise2, rng, smooth } from './util.ts';
import { DS, buildStage, formHeight, groundAt, onSideRoad, projectStage, roadAt, valleyWall, type Gate, type Grid, type Ground, type InstanceKind, type Stage, type StageDef, type Surface } from './stage.ts';

export const GRID = 5;     // metres per terrain cell
const REACH = 170;         // terrain is built this far from the road, and under the whole of a dome
// Under a dome, land far from the road takes the road's mean height: this weight is nothing beside the road's near it.
const FAR_WEIGHT = 1e-10;
export const CHUNK = 16;   // cells per chunk side (80 m)

// How thick the ferns and the brush grow. It decides how many random numbers the scenery draws, so it is part of
// the stage, not of its look. (It is not in THEMES, with the colours.)
const FERNS: Record<Surface, number> = { gravel: 1, snow: 0.35, tarmac: 0.8 };

/** Small craters over the stage's land, as many as the land has (land.ts): a bowl that is deep when it is fresh and
 *  shallow when it is worn (most are worn), and a rim that falls away to nothing at twice its radius. Returns the
 *  height that they add at a point, or null where the land has none. */
function craterField(st: Stage, land: Land): ((x: number, z: number) => number) | null {
  if (!(land.craters > 0)) return null;
  const R = rng(st.seed + 61), lo = CRATER_MIN ** -2, hi = land.craterMax ** -2;
  const count = Math.round(land.craters * EQUILIBRIUM * (lo - hi) * st.sizeX * st.sizeZ);
  const C = 64, cw = Math.ceil(st.sizeX / C) + 1, cells = new Map<number, number[]>();      // x, z, radius, depth, rim
  for (let k = 0; k < count; k++) {
    const x = R() * st.sizeX, z = R() * st.sizeZ, D = (lo - R() * (lo - hi)) ** -0.5, fresh = R() * R();
    const key = Math.floor(x / C) + Math.floor(z / C) * cw;
    let l = cells.get(key); if (!l) cells.set(key, l = []);
    l.push(x, z, D / 2, D * (0.03 + 0.17 * fresh), D * 0.04 * fresh);
  }
  return (x, z) => {
    const cx = Math.floor(x / C), cz = Math.floor(z / C);
    let y = 0;
    for (let b = cz - 1; b <= cz + 1; b++) for (let a = cx - 1; a <= cx + 1; a++) {
      const l = cells.get(a + b * cw); if (!l) continue;
      for (let i = 0; i < l.length; i += 5) {
        const r = Math.hypot(x - l[i]!, z - l[i + 1]!), Rc = l[i + 2]!;
        if (r < Rc) { const u = r / Rc; y += l[i + 3]! * (u * u - 1) + l[i + 4]!; }
        else if (r < 2 * Rc) { const u = 2 - r / Rc; y += l[i + 4]! * u * u; }
      }
    }
    return y;
  };
}
// Craters stay this far from the road: the road was built across land that was levelled. And they fade out before the
// land ends, where the far land (render/far-land.ts, too coarse for them) carries it on.
const CRATER_CLEAR: [from: number, to: number] = [10, 28], CRATER_EDGE: [from: number, to: number] = [165, 125];
// On a landform the land beside the road is the road's, and takes the landform's shape from 8 to 30 m off it (chosen).
const FORM_VERGE: [from: number, to: number] = [8, 30];

function buildTerrain(st: Stage, land: Land): void {
  const def = st.def, seed = st.seed, nx = Math.ceil(st.sizeX / GRID) + 1, nz = Math.ceil(st.sizeZ / GRID) + 1;
  const h = new Float32Array(nx * nz).fill(NaN), dm = new Float32Array(nx * nz).fill(1e6);
  const C = 60, cw = Math.ceil(st.sizeX / C) + 1, ch = Math.ceil(st.sizeZ / C) + 1, cells: (number[] | undefined)[] = new Array(cw * ch);
  for (let i = 0; i < st.n; i += 3) { const k = Math.floor(st.px[i]! / C) + Math.floor(st.pz[i]! / C) * cw; (cells[k] || (cells[k] = [])).push(i); }
  const R2 = 180 * 180, px = st.px, py = st.py, pz = st.pz, dome = st.dome;
  let mean = 0;
  if (dome) { for (let i = 0; i < st.n; i++) mean += py[i]!; mean /= st.n; }
  const craters = craterField(st, land);
  // on a landform, the land beyond the verges takes its shape, measured from the road's place on it (FORM_VERGE)
  const form = st.form ? Float32Array.from({ length: st.n }, (_, i) => formHeight(st, px[i]!, pz[i]!)) : null;
  for (let iz = 0; iz < nz; iz++) {
    const z = iz * GRID, cz = Math.floor(z / C);
    for (let ix = 0; ix < nx; ix++) {
      const x = ix * GRID, cx = Math.floor(x / C);
      let best = Infinity, sw = 0, sy = 0, sf = 0;
      for (let b = cz - 3; b <= cz + 3; b++) {
        if (b < 0 || b >= ch) continue;
        for (let a = cx - 3; a <= cx + 3; a++) {
          if (a < 0 || a >= cw) continue;
          const l = cells[a + b * cw]; if (!l) continue;
          for (let q = 0; q < l.length; q++) {
            const i = l[q]!, dx = x - px[i]!, dz = z - pz[i]!, d2 = dx * dx + dz * dz;
            if (d2 < best) best = d2;
            if (d2 < R2) { const f = 1 - d2 / R2, w = f * f / ((d2 + 4) * (d2 + 4)); sw += w; sy += w * py[i]!; if (form) sf += w * form[i]!; }
          }
        }
      }
      const under = !!dome && (x - dome.x) * (x - dome.x) + (z - dome.z) * (z - dome.z) < (dome.r + GRID * 2) * (dome.r + GRID * 2);
      if (best > REACH * REACH && !under) continue;
      const d = Math.sqrt(best), o = ix + iz * nx;
      dm[o] = d;
      // (the open ground of a test track is level as far as it is the road's, and 15 m more)
      const level = st.open !== undefined ? smooth(st.open + 15, st.open + 60, d) : 1;
      const N = level === 0 ? 0 : level * (def.relief * fbm2(x / 260, z / 260, seed + 21, 3) + def.relief * 0.22 * noise2(x / 60, z / 60, seed + 22) + 0.45 * noise2(x / 14, z / 14, seed + 23));
      h[o] = (under ? (sy + FAR_WEIGHT * mean) / (sw + FAR_WEIGHT) : sy / sw) + N * smooth(6, 70, d) + 11 * smooth(95, 170, d);
      if (craters && level !== 0) h[o] += craters(x, z) * smooth(CRATER_CLEAR[0], CRATER_CLEAR[1], d) * (under ? 1 : smooth(CRATER_EDGE[0], CRATER_EDGE[1], d));
      if (def.valley) h[o] += valleyWall(def.valley, d);
      if (form) h[o] += (formHeight(st, x, z) - sf / sw) * smooth(FORM_VERGE[0], FORM_VERGE[1], d);
    }
  }
  st.grid = { nx, nz, cell: GRID, h, dm, steep: 0 };
  if (st.parts) partsTerrain(st);
  st.grid.steep = steepest(st.grid);
}

/** The steepest slope of the land between the points of its grid: on a cell, the land is the blend of its four
 *  corners, and its slope along x is never more than the larger of the rises along its two x edges, nor along z.
 *  A cell with a corner that is not built (NaN) is not land. */
export function steepest(g: Grid): number {
  const h = g.h, nx = g.nx;
  let most = 0;
  for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
    const o = ix + iz * nx, a = h[o]!, b = h[o + 1]!, c = h[o + nx]!, d = h[o + nx + 1]!;
    const s = Math.hypot(Math.max(Math.abs(b - a), Math.abs(d - c)), Math.max(Math.abs(c - a), Math.abs(d - b))) / g.cell;
    if (s > most) most = s;      // NaN is never more
  }
  return most;
}

/** What the parts of a road (stage.ts: RoadParts) make of the land: a gully under each bridge, running across the road
 *  and fading out 80 to 120 m from it; the land falling away beside a corner with a drop, from 2 to 14 m off the road's
 *  edge, and coming back up 90 to 150 m from it, so that the far land meets it; and each side road levelled, from the
 *  road's height at a grade of 8% at most toward the land at its end. A point takes a part's shape only where that
 *  part of the road is the nearest road to it. */
function partsTerrain(st: Stage): void {
  const p = st.parts!, g = st.grid, h = g.h, dm = g.dm;
  const region = (s0: number, s1: number, reach: number, at: (o: number, s: number, d: number) => void): void => {
    const i0 = Math.max(0, Math.floor(s0 / DS)), i1 = Math.min(st.n - 1, Math.ceil(s1 / DS));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = i0; i <= i1; i++) { x0 = Math.min(x0, st.px[i]!); x1 = Math.max(x1, st.px[i]!); z0 = Math.min(z0, st.pz[i]!); z1 = Math.max(z1, st.pz[i]!); }
    for (let iz = Math.max(0, Math.floor((z0 - reach) / GRID)); iz <= Math.min(g.nz - 1, Math.ceil((z1 + reach) / GRID)); iz++)
      for (let ix = Math.max(0, Math.floor((x0 - reach) / GRID)); ix <= Math.min(g.nx - 1, Math.ceil((x1 + reach) / GRID)); ix++) {
        const o = ix + iz * g.nx; if (h[o] !== h[o]) continue;
        const x = ix * GRID, z = iz * GRID; let bi = -1, bd = Infinity;
        for (let i = i0; i <= i1; i++) { const dx = x - st.px[i]!, dz = z - st.pz[i]!, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; bi = i; } }
        if (bi < 0 || Math.sqrt(bd) > dm[o]! + 2 * DS || Math.sqrt(bd) > reach) continue;      // another part of the road is nearer
        at(o, bi * DS, (x - st.px[bi]!) * -st.tz[bi]! + (z - st.pz[bi]!) * st.tx[bi]!);
      }
  };
  for (const b of p.bridges) {
    const mid = (b.s0 + b.s1) / 2, half = (b.s1 - b.s0) / 2;
    region(b.s0 - 20, b.s1 + 20, 120, (o, s, d) => { h[o] = h[o]! - b.depth * (1 - smooth(half - 2, half + 8, Math.abs(s - mid))) * (1 - smooth(80, 120, Math.abs(d))); });
  }
  for (const dr of p.drops) region(dr.s0 - 15, dr.s1 + 15, 150, (o, s, d) => {
    if (d * dr.side <= 0) return;
    const hw = st.hw[Math.round(s / DS)]!, ad = Math.abs(d);
    h[o] = h[o]! - dr.depth * smooth(dr.s0 - 15, dr.s0, s) * (1 - smooth(dr.s1, dr.s1 + 15, s)) * smooth(hw + 2, hw + 14, ad) * (1 - smooth(90, 150, ad));
  });
  for (const r of p.side) {
    const end = gridH(st, r.x + r.tx * r.len, r.z + r.tz * r.len), slope = end === end ? Math.max(-0.08, Math.min(0.08, (end - r.y) / r.len)) : 0;
    for (let iz = 0; iz < g.nz; iz++) {
      const z = iz * GRID; if (Math.abs(z - r.z - r.tz * r.len / 2) > r.len / 2 + 20) continue;
      for (let ix = 0; ix < g.nx; ix++) {
        const o = ix + iz * g.nx, x = ix * GRID; if (h[o] !== h[o]) continue;
        const dx = x - r.x, dz = z - r.z, a = dx * r.tx + dz * r.tz, c = Math.abs(dx * r.tz - dz * r.tx);
        if (a < -5 || a > r.len + 10 || c > r.hw + 6) continue;
        const w = (1 - smooth(r.hw + 1, r.hw + 6, c)) * (1 - smooth(r.len, r.len + 10, a)) * smooth(-5, 5, a);
        h[o] = lerp(h[o]!, r.y + slope * Math.max(0, a) - 0.05, w);
      }
    }
  }
}
function gridH(st: Stage, x: number, z: number): number {
  const g = st.grid, ix = Math.round(x / GRID), iz = Math.round(z / GRID);
  return ix < 0 || iz < 0 || ix >= g.nx || iz >= g.nz ? NaN : g.h[ix + iz * g.nx]!;
}

/** The scenery of land where nothing grows: boulders strewn over it (a boulder of half a metre or more within 45 m of
 *  the road stops a car), and stones too small to, near the road (`fern`: what lies on the ground there). */
function bareLand(st: Stage, land: Land, R: () => number, inst: Record<InstanceKind, number[]>, obstacles: number[],
  put: (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => void): void {
  const def = st.def, g = st.grid, nx = g.nx, dm = g.dm, tmp = {} as Ground;
  const near = (): number => tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
  for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
    const o = ix + iz * nx, d0 = dm[o]!, d1 = dm[o + 1]!, d2 = dm[o + nx]!, d3 = dm[o + nx + 1]!;
    if (d0 > 1e5 || d1 > 1e5 || d2 > 1e5 || d3 > 1e5) continue;
    const dc = (d0 + d1 + d2 + d3) / 4, x0 = ix * GRID, z0 = iz * GRID;
    // boulders, as many far from the road as near it
    if (dc > 5 && R() < 0.012 * def.rocks * land.boulders) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID, r = 0.35 + R() * R() * 1.1;
      groundAt(st, x, z, -1, tmp);
      if (near() > 1.9 + r && tmp.h === tmp.h) {
        put(inst.rock, x, tmp.h - r * 0.35, z, r, 0.8 + R() * 0.2, (0.7 + R() * 0.4) * (0.5 + 0.5 * land.flat));
        if (r >= 0.5 && dc < 45) obstacles.push(x, z, r * 0.85);
      }
    }
    // stones and cobbles near the road
    if (dc < 40) {
      const cnt = Math.floor(R() * land.stones);
      for (let k = 0; k < cnt; k++) {
        const x = x0 + R() * GRID, z = z0 + R() * GRID, r = land.stoneMax * (0.15 + R() * R() * 0.85);
        groundAt(st, x, z, -1, tmp);
        if (near() > 0.6 && tmp.h === tmp.h) put(inst.fern, x, tmp.h - r * 0.3, z, r, 0.75 + R() * 0.25, land.flat * (0.8 + R() * 0.4));
      }
    }
  }
}

function buildScenery(st: Stage, land: Land): void {
  const R = rng(st.seed + 77), def = st.def, g = st.grid, nx = g.nx, dm = g.dm, ferns = FERNS[def.surface];
  const inst: Record<InstanceKind, number[]> = { spruce: [], birch: [], rock: [], fern: [], tuft: [] };      // x, y, z, scale, rot, tint, sy
  const obstacles: number[] = [];                                                    // x, z, r
  const tmp = {} as Ground;
  const put = (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => list.push(x, y, z, scale, R() * TAU, tint, sy == null ? 1 : sy);
  // (a test track has nothing to hit but its gates: no tree, rock or boulder, on any world)
  if (def.test) { /* bare */ }
  else if (!land.plants) bareLand(st, land, R, inst, obstacles, put);
  else for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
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
  // grass along the verges; where nothing grows, stones (`tuft` is what lies by the road, whatever it is)
  if (st.open !== undefined) { /* nothing lies on an open ground */ }
  else if (!land.plants) for (let i = 0; i < st.n - 1; i++) for (const sg of [-1, 1]) {
    if (R() > land.verge) continue;
    const d = sg * (st.hw[i]! + 0.4 + R() * 2.4), t = R(), x = lerp(st.px[i]!, st.px[i + 1]!, t) - st.tz[i]! * d, z = lerp(st.pz[i]!, st.pz[i + 1]!, t) + st.tx[i]! * d;
    groundAt(st, x, z, i, tmp);
    const r = land.stoneMax * (0.15 + R() * R() * 0.6);
    put(inst.tuft, x, tmp.h - r * 0.3, z, r, 0.75 + R() * 0.25, land.flat * (0.8 + R() * 0.4));
  }
  else if (def.surface !== 'snow') for (let i = 0; i < st.n - 1; i++) for (const sg of [-1, 1]) {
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

  if (st.parts) partsScenery(st, inst, obstacles, put);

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

/** The scenery of the parts of a road: nothing stands on a side road; a bridge has parapets of stones 0.34 m across,
 *  one every metre along each edge, that stop a car; a corner called "don't cut" has its rock at the apex. */
function partsScenery(st: Stage, inst: Record<InstanceKind, number[]>, obstacles: number[],
  put: (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => void): void {
  const p = st.parts!, tmp = {} as Ground, R = rng(st.seed * 23 + 103);
  if (p.side.length) {
    for (const kind in inst) {
      const a = inst[kind as InstanceKind], kept: number[] = [];
      for (let i = 0; i < a.length; i += 7) if (onSideRoad(p, a[i]!, a[i + 2]!, 1.5) < 0) for (let k = 0; k < 7; k++) kept.push(a[i + k]!);
      inst[kind as InstanceKind] = kept;
    }
    const kept: number[] = [];
    for (let i = 0; i < obstacles.length; i += 3) if (onSideRoad(p, obstacles[i]!, obstacles[i + 1]!, 1.5) < 0) kept.push(obstacles[i]!, obstacles[i + 1]!, obstacles[i + 2]!);
    obstacles.length = 0; obstacles.push(...kept);
  }
  for (const b of p.bridges) for (let s = b.s0 - 2; s <= b.s1 + 2; s += 1) for (const sg of [-1, 1]) {
    const q = roadAt(st, s), d = sg * (q.hw + 0.45), x = q.x - q.tz * d, z = q.z + q.tx * d;
    groundAt(st, x, z, q.i, tmp);
    put(inst.rock, x, tmp.h - 0.08, z, 0.34, 0.85 + 0.15 * R(), 1.1); obstacles.push(x, z, 0.3);
  }
  for (let k = 0; k < p.apex.length; k += 3) {
    const x = p.apex[k]!, z = p.apex[k + 1]!, r = p.apex[k + 2]!;
    groundAt(st, x, z, -1, tmp);
    put(inst.rock, x, tmp.h - r * 0.3, z, r, 0.8 + 0.2 * R(), 0.9); obstacles.push(x, z, r * 0.85);
  }
}

/** The course as it is on a land: where snow cannot lie, a course on snow is laid on the loose ground, with the same
 *  road; where the loose ground is snow, a course on gravel is on snow; and it is called by what it is on. */
export function landStage(def: StageDef, land: Land): StageDef {
  // a sprint's road is its stage's: the stage is on the land as the sprint is
  if (def.short) { const { short, ...rest } = def; return { ...landStage(rest, land), short: landStage(short, land) }; }
  const change = def.road?.change;
  if (change && !def.dome) {
    // the road past a change of surface is on the land as well; a change to what the road is already is none
    const was = landStage({ ...def, road: undefined }, land).surface, to = landStage({ ...def, road: undefined, surface: change.surface }, land).surface;
    const rest = landStage({ ...def, road: { ...def.road, change: undefined } }, land);
    return to === was ? rest : { ...rest, road: { ...rest.road, change: { at: change.at, surface: to } } };
  }
  if (!def.dome && def.surface === 'gravel' && land.looseSnow) return { ...def, surface: 'snow', label: land.snowName };
  if (def.dome || def.surface !== 'snow') return def.surface === 'gravel' && !land.plants ? { ...def, label: land.looseName } : def;
  return land.snow ? (land.snowName === def.label ? def : { ...def, label: land.snowName }) : { ...def, surface: 'gravel', label: land.looseName };
}

/** Everything a stage needs that is not a mesh, on a world's land. Under a dome the floor is planted, on the world's
 *  soil where it has one (domeFloor). With Earth's land, the default, the stage is the reference's. */
export function generateStage(def: StageDef, world: Land = EARTH_LAND): Stage {
  const land = def.dome ? domeFloor(world) : world;
  const st = buildStage(landStage(def, land)) as Stage;      // the road; the calls below add what makes it a Stage
  st.land = land;
  buildTerrain(st, land);
  buildScenery(st, land);
  // ice lies only where snow can, and mud needs the water that plants need; the shade is the trees'
  if (st.patch && !land.snow) st.patch.ice.fill(0);
  if (st.patch && !land.plants) st.patch.mud.fill(0);
  if (st.patch?.damp) shadeOf(st);
  return st;
}

/** The shade of the trees on the road, sample by sample, for a road that stays damp under them: a tree within 12 m
 *  of the road shades the 10 m of it nearest to it, and five such trees make full shade. */
function shadeOf(st: Stage): void {
  const p = st.patch!, sum = new Float32Array(st.n), g = { i: -1, t: 0, d: 0, s: 0 };
  for (const kind of ['spruce', 'birch'] as const) {
    const a = st.inst[kind], data = a.data;
    for (let k = 0; k < a.count; k++) {
      if (data[k * 8 + 3]! < 0.5) continue;      // a sapling shades nothing
      projectStage(st, data[k * 8]!, data[k * 8 + 2]!, -1, g);
      if (g.i < 0 || Math.abs(g.d) > 12) continue;
      for (let j = Math.max(0, g.i - 2); j <= Math.min(st.n - 1, g.i + 3); j++) sum[j]! += 1;
    }
  }
  // smoothed along the road over 10 m each way
  const W = Math.round(10 / DS);
  for (let i = 0; i < st.n; i++) {
    let m = 0, c = 0;
    for (let j = Math.max(0, i - W); j <= Math.min(st.n - 1, i + W); j++) { m += sum[j]!; c++; }
    p.shade[i] = Math.min(1, m / c / 5);
  }
}
