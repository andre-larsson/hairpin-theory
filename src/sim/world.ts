// The land around the road: a height grid and the scenery on it, as the world's land has them (land.ts). On Earth's
// land, the default, the stage is the reference's to the last bit. The mesh builders are not here: they come with the
// renderer (render/stage-mesh.ts), and the reference holds the digests they must reproduce.

import { CRATER_MIN, EARTH_LAND, EQUILIBRIUM, domeFloor, type Land } from './land.ts';
import { TAU, fbm2, hash2, lerp, noise2, rng, smooth } from './util.ts';
import { BASE_KINDS, DOME_WALL, TOPS, LIFE_KINDS, DS, buildStage, formHeight, groundAt, onSideRoad, projectStage, roadAt, valleyWall, type Gate, type Grid, type Ground, type BaseKind, type BuildingKind, type LifeKind, type Crowd, type InstanceKind, type Instances, type Projection, type RoadsideThing, type Stage, type StageDef, type Surface, type Walls, type ZoneKind, type LandZoneKind, type Road, FIELD_EDGE, LAND_ZONE_KINDS, WALL_REACH, ZONE_KINDS } from './stage.ts';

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
// The land's zones on each world (docs/PLAN.md, Y): how many boulders, cobbles and small craters a stretch of each kind
// has, as a share of what the land has (land.ts). Strewn: a field of boulders, as lies round a young crater on the
// Moon, densest by its rim (LROC's boulder counts, as a search summary gives them: they thin as the crater ages), or a
// plain strewn with rocks to the horizon, as Viking 2's on Mars (JPL's captions); on Titan a bed of the cobbles that
// Huygens saw; on LHS 1140 b blocks of ice where pressure broke it (an assumption, as its land's are). Smooth: younger
// ground with few rocks and, on the Moon and Mars, fewer small craters than the land's (fewer craters is younger ground,
// the principle of dating a surface by its craters, from memory); on Titan the sand between its dunes. The shares are
// chosen. A share under 1 keeps that much, by a hash. Over 1, the boulders come as the land's do, (share - 1) times
// more often. A cell's stones are floor(u * land.stones), and a field's more are floor(u' * land.stones * (share - 1)).
// The floor is not linear, so a field lays 5.5 times the Moon's stones, 2 times Mars's and 4.7 times Titan's
// (test/land-zones.test.ts holds the closed form). LHS 1140 b's land lays none near the road (0.8 a cell rounds down to
// none), so its stones' shares do nothing.
type Shares = { boulders: number; stones: number; craters: number };
const LAND_ZONES: Partial<Record<Land['id'], Record<LandZoneKind, Shares>>> = {
  moon: { plain: { boulders: 1, stones: 1, craters: 1 }, strewn: { boulders: 20, stones: 3, craters: 1 }, smooth: { boulders: 0.1, stones: 0.4, craters: 0.25 } },
  mars: { plain: { boulders: 1, stones: 1, craters: 1 }, strewn: { boulders: 12, stones: 2, craters: 1 }, smooth: { boulders: 0.1, stones: 0.3, craters: 0.5 } },
  titan: { plain: { boulders: 1, stones: 1, craters: 1 }, strewn: { boulders: 5, stones: 4, craters: 1 }, smooth: { boulders: 0.1, stones: 0.2, craters: 1 } },
  lhs1140b: { plain: { boulders: 1, stones: 1, craters: 1 }, strewn: { boulders: 12, stones: 2, craters: 1 }, smooth: { boulders: 0.1, stones: 0.4, craters: 1 } },
};
/** The shares of each sample of a stage on a land with zones, smoothed over 40 m either way; null where the land has
 *  none or the stage is plain throughout. */
export function landShares(st: Road, land: Land): { boulders: Float32Array; stones: Float32Array; craters: Float32Array } | null {
  const table = LAND_ZONES[land.id], z = st.landZone;
  if (!table || !z) return null;
  const n = st.n, w = 20, out = { boulders: new Float32Array(n), stones: new Float32Array(n), craters: new Float32Array(n) };
  for (const key of ['boulders', 'stones', 'craters'] as const) {
    const raw = Float32Array.from(z, k => table[LAND_ZONE_KINDS[k]!]![key]);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += raw[j]!; c++; } out[key][i] = s / c; }
  }
  return out;
}
// Craters stay this far from the road: the road was built across land that was levelled. And they fade out before the
// land ends, where the far land (render/far-land.ts, too coarse for them) carries it on.
const CRATER_CLEAR: [from: number, to: number] = [10, 28], CRATER_EDGE: [from: number, to: number] = [165, 125];
// On a landform the land beside the road is the road's, and takes the landform's shape from 8 to 30 m off it (chosen).
const FORM_VERGE: [from: number, to: number] = [8, 30];

function buildTerrain(st: Stage, land: Land): void {
  const def = st.def, seed = st.seed, nx = Math.ceil(st.sizeX / GRID) + 1, nz = Math.ceil(st.sizeZ / GRID) + 1;
  const lz = landShares(st, land), h = new Float32Array(nx * nz).fill(NaN), dm = new Float32Array(nx * nz).fill(1e6), near = st.zone || lz ? new Int32Array(nx * nz).fill(-1) : null;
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
      let best = Infinity, bi = -1, sw = 0, sy = 0, sf = 0;
      for (let b = cz - 3; b <= cz + 3; b++) {
        if (b < 0 || b >= ch) continue;
        for (let a = cx - 3; a <= cx + 3; a++) {
          if (a < 0 || a >= cw) continue;
          const l = cells[a + b * cw]; if (!l) continue;
          for (let q = 0; q < l.length; q++) {
            const i = l[q]!, dx = x - px[i]!, dz = z - pz[i]!, d2 = dx * dx + dz * dz;
            if (d2 < best) { best = d2; bi = i; }
            if (d2 < R2) { const f = 1 - d2 / R2, w = f * f / ((d2 + 4) * (d2 + 4)); sw += w; sy += w * py[i]!; if (form) sf += w * form[i]!; }
          }
        }
      }
      const under = !!dome && (x - dome.x) * (x - dome.x) + (z - dome.z) * (z - dome.z) < (dome.r + GRID * 2) * (dome.r + GRID * 2);
      if (best > REACH * REACH && !under) continue;
      const d = Math.sqrt(best), o = ix + iz * nx;
      dm[o] = d;
      if (near) near[o] = bi;
      // (the open ground of a test track is level as far as it is the road's, and 15 m more)
      const level = st.open !== undefined ? smooth(st.open + 15, st.open + 60, d) : 1;
      const N = level === 0 ? 0 : level * (def.relief * fbm2(x / 260, z / 260, seed + 21, 3) + def.relief * 0.22 * noise2(x / 60, z / 60, seed + 22) + 0.45 * noise2(x / 14, z / 14, seed + 23));
      h[o] = (under ? (sy + FAR_WEIGHT * mean) / (sw + FAR_WEIGHT) : sy / sw) + N * smooth(6, 70, d) + 11 * smooth(95, 170, d);
      if (craters && level !== 0) h[o] += craters(x, z) * (lz && bi >= 0 ? lz.craters[bi]! : 1) * smooth(CRATER_CLEAR[0], CRATER_CLEAR[1], d) * (under ? 1 : smooth(CRATER_EDGE[0], CRATER_EDGE[1], d));
      if (def.valley) h[o] += valleyWall(def.valley, d);
      if (form) h[o] += (formHeight(st, x, z) - sf / sw) * smooth(FORM_VERGE[0], FORM_VERGE[1], d);
    }
  }
  st.grid = { nx, nz, cell: GRID, h, dm, steep: 0, ...(near ? { near } : {}) };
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
/** The top of the instance last put in `list` (x, y, z, scale, turn, tint, height's scale: stage.ts, Instances), of a
 *  model `top` m high at a scale of 1. */
const topOf = (list: readonly number[], top: number): number => { const n = list.length; return list[n - 6]! + list[n - 4]! * list[n - 1]! * top; };
const rockTop = (list: readonly number[]): number => topOf(list, TOPS.rock);
const treeTop = topOf;

function bareLand(st: Stage, land: Land, R: () => number, inst: Record<InstanceKind, number[]>, obstacles: number[], tops: number[],
  put: (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => void): void {
  const def = st.def, g = st.grid, nx = g.nx, dm = g.dm, tmp = {} as Ground;
  const near = (): number => tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
  // On a stage with zones of land (landShares), a cell keeps its boulders and stones by its zone's share where that is
  // less than 1, by a number of the cell's own (hash2, not the stream: every number of the stream is drawn as it was, a
  // thing not kept going to `gone`, so the rest is where it was); where the share is more, the rest come from a stream
  // of their own (M), after.
  const lz = landShares(st, land), gone: number[] = [], M = rng(st.seed * 73 + 6007);
  const share = (o: number, key: 'boulders' | 'stones'): number => lz && g.near && g.near[o]! >= 0 ? lz[key][g.near[o]!]! : 1;
  const kept = (o: number, ix: number, iz: number, key: 'boulders' | 'stones', salt: number): boolean => { const s = share(o, key); return s >= 1 || hash2(ix, iz, st.seed * 7 + salt) < s; };
  const boulder = (dc: number, x: number, z: number, r: number, tint: number, sy: number, turn: number): void => {
    groundAt(st, x, z, -1, tmp);
    if (near() > 1.9 + r && tmp.h === tmp.h) {
      inst.rock.push(x, tmp.h - r * 0.35, z, r, turn, tint, sy);
      if (r >= 0.5 && dc < 45) { obstacles.push(x, z, r * 0.85); tops.push(rockTop(inst.rock)); }
    }
  };
  for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
    const o = ix + iz * nx, d0 = dm[o]!, d1 = dm[o + 1]!, d2 = dm[o + nx]!, d3 = dm[o + nx + 1]!;
    if (d0 > 1e5 || d1 > 1e5 || d2 > 1e5 || d3 > 1e5) continue;
    const dc = (d0 + d1 + d2 + d3) / 4, x0 = ix * GRID, z0 = iz * GRID;
    // boulders, as many far from the road as near it
    if (dc > 5 && R() < 0.012 * def.rocks * land.boulders) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID, r = 0.35 + R() * R() * 1.1, k = kept(o, ix, iz, 'boulders', 11);
      groundAt(st, x, z, -1, tmp);
      if (near() > 1.9 + r && tmp.h === tmp.h) {
        put(k ? inst.rock : gone, x, tmp.h - r * 0.35, z, r, 0.8 + R() * 0.2, (0.7 + R() * 0.4) * (0.5 + 0.5 * land.flat));
        if (k && r >= 0.5 && dc < 45) { obstacles.push(x, z, r * 0.85); tops.push(rockTop(inst.rock)); }
      }
    }
    // stones and cobbles near the road
    if (dc < 40) {
      const cnt = Math.floor(R() * land.stones);
      for (let k = 0; k < cnt; k++) {
        const x = x0 + R() * GRID, z = z0 + R() * GRID, r = land.stoneMax * (0.15 + R() * R() * 0.85), keep = kept(o, ix * 8 + k, iz, 'stones', 12);
        groundAt(st, x, z, -1, tmp);
        if (near() > 0.6 && tmp.h === tmp.h) put(keep ? inst.fern : gone, x, tmp.h - r * 0.3, z, r, 0.75 + R() * 0.25, land.flat * (0.8 + R() * 0.4));
      }
    }
  }
  if (!lz) return;
  // the more of a strewn zone, from their own stream
  for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
    const o = ix + iz * nx, d0 = dm[o]!, d1 = dm[o + 1]!, d2 = dm[o + nx]!, d3 = dm[o + nx + 1]!;
    if (d0 > 1e5 || d1 > 1e5 || d2 > 1e5 || d3 > 1e5) continue;
    const dc = (d0 + d1 + d2 + d3) / 4, x0 = ix * GRID, z0 = iz * GRID, sb = share(o, 'boulders') - 1, ss = share(o, 'stones') - 1;
    if (sb > 0 && dc > 5 && M() < 0.012 * def.rocks * land.boulders * sb) {
      // (a field's blocks run larger than the land's: up to 4.3 m across, where the land's reach 2.9 m; `r` is a
      // boulder's radius; chosen)
      const x = x0 + M() * GRID, z = z0 + M() * GRID, r = 0.35 + M() * M() * 1.8;
      boulder(dc, x, z, r, 0.8 + M() * 0.2, (0.7 + M() * 0.4) * (0.5 + 0.5 * land.flat), M() * TAU);
    }
    if (ss > 0 && dc < 40) {
      const cnt = Math.floor(M() * land.stones * ss);
      for (let k = 0; k < cnt; k++) {
        const x = x0 + M() * GRID, z = z0 + M() * GRID, r = land.stoneMax * (0.15 + M() * M() * 0.85);
        groundAt(st, x, z, -1, tmp);
        if (near() > 0.6 && tmp.h === tmp.h) inst.fern.push(x, tmp.h - r * 0.3, z, r, M() * TAU, 0.75 + M() * 0.25, land.flat * (0.8 + M() * 0.4));
      }
    }
  }
}

function buildScenery(st: Stage, land: Land, world: Land = land): void {
  const R = rng(st.seed + 77), def = st.def, g = st.grid, nx = g.nx, dm = g.dm, ferns = FERNS[def.surface];
  const inst: Record<InstanceKind, number[]> = { spruce: [], birch: [], rock: [], fern: [], tuft: [] };      // x, y, z, scale, rot, tint, sy
  const obstacles: number[] = [], tops: number[] = [];                              // x, z, r; and each one's top
  const tmp = {} as Ground;
  const put = (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => list.push(x, y, z, scale, R() * TAU, tint, sy == null ? 1 : sy);
  // On a stage with zones, the trees of a cell are kept by the share its zone keeps (treesKept), by a number of the
  // cell's own (hash2, not the stream): every number of the stream is drawn as it was, a tree that is not kept going
  // to `gone`, so the rest of the land is as it was.
  const kept = st.zone && g.near ? treesKept(st) : null, gone: number[] = [];
  const keep = (o: number, ix: number, iz: number, salt: number): boolean => !kept || g.near![o]! < 0 || hash2(ix, iz, st.seed * 7 + salt) < kept[g.near![o]!]!;
  // (a test track has nothing to hit but its gates: no tree, rock or boulder, on any world)
  if (def.test) { /* bare */ }
  else if (!land.plants) bareLand(st, land, R, inst, obstacles, tops, put);
  else for (let iz = 0; iz < g.nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
    const o = ix + iz * nx, d0 = dm[o]!, d1 = dm[o + 1]!, d2 = dm[o + nx]!, d3 = dm[o + nx + 1]!;
    if (d0 > 1e5 || d1 > 1e5 || d2 > 1e5 || d3 > 1e5) continue;
    const dc = (d0 + d1 + d2 + d3) / 4, x0 = ix * GRID, z0 = iz * GRID;
    // trees
    const clear = 0.12 + 0.88 * smooth(-0.55, -0.25, noise2(x0 / 110, z0 / 110, st.seed + 31));
    const p = (dc < 26 ? 0.5 : dc < 70 ? 0.36 : 0.2) * clear * def.trees;
    if (dc > 4 && R() < p) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID, k = keep(o, ix, iz, 1);
      groundAt(st, x, z, -1, tmp);
      const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
      if (near > 3 && tmp.h === tmp.h) {
        if (R() < (dc < 18 ? def.birch * 1.3 : def.birch * 0.4)) {
          const sc = 0.75 + R() * 0.6; put(k ? inst.birch : gone, x, tmp.h - 0.15, z, sc, 0.82 + R() * 0.18);
          if (dc < 45 && k) { obstacles.push(x, z, 0.11 * sc + 0.04); tops.push(treeTop(inst.birch, TOPS.birch)); }
        } else {
          const sc = (dc > 60 ? 0.85 : 0.68) + R() * 0.85; put(k ? inst.spruce : gone, x, tmp.h - 0.2, z, sc, 0.74 + R() * 0.26, 0.9 + R() * 0.25);
          if (dc < 45 && k) { obstacles.push(x, z, 0.2 * sc + 0.05); tops.push(treeTop(inst.spruce, TOPS.spruce)); }
        }
      }
    }
    // young spruces: undergrowth, too thin to stop a car
    if (dc > 5 && dc < 60 && R() < 0.1 * def.trees) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID;
      groundAt(st, x, z, -1, tmp);
      const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
      if (near > 2.6 && tmp.h === tmp.h) put(keep(o, ix, iz, 2) ? inst.spruce : gone, x, tmp.h - 0.1, z, 0.14 + R() * 0.2, 0.8 + R() * 0.2, 1.1 + R() * 0.3);
    }
    // loose boulders
    if (dc > 5 && dc < 45 && R() < 0.012 * def.rocks) {
      const x = x0 + R() * GRID, z = z0 + R() * GRID, r = 0.35 + R() * R() * 1.1;
      groundAt(st, x, z, -1, tmp);
      const near = tmp.i >= 0 ? Math.abs(tmp.d) - st.hw[tmp.i]! : 99;
      if (near > 1.9 + r && tmp.h === tmp.h) { put(inst.rock, x, tmp.h - r * 0.35, z, r, 0.8 + R() * 0.2, 0.7 + R() * 0.4); if (r >= 0.5) { obstacles.push(x, z, r * 0.85); tops.push(rockTop(inst.rock)); } }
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
      put(inst.rock, x, tmp.h - r * 0.4, z, r, 0.82 + R() * 0.18, 0.75 + R() * 0.35); obstacles.push(x, z, r * 0.85); tops.push(rockTop(inst.rock));
      if (R() < 0.55) {
        const r2 = r * (1 + R() * 0.5), d2 = d + c.dir * (r + r2 * 0.6), x2 = q.x - q.tz * d2, z2 = q.z + q.tx * d2;
        groundAt(st, x2, z2, -1, tmp); if (tmp.h === tmp.h) { put(inst.rock, x2, tmp.h - r2 * 0.2, z2, r2, 0.8 + R() * 0.2, 0.8 + R() * 0.4); obstacles.push(x2, z2, r2 * 0.85); tops.push(rockTop(inst.rock)); }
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
    // (the banner hangs between the posts, so a car that clears one clears the gate: render/stage-mesh.ts)
    const top = Math.max(gt.yl, gt.yr, q.y) + TOPS.gate; tops.push(top, top);
  }

  if (st.parts) partsScenery(st, inst, obstacles, tops, put);
  // the villages, where a stage has them: houses and stone walls, which are walls
  const town = villages(st, land, obstacles, inst);
  const placed = tops.length;
  // last, so that every obstacle before them is where it was, in the order it was
  const posts = new Map<number, RoadsideThing>();
  st.roadside = [...town.stones, ...roadside(st, land, obstacles, tops, town, posts)];
  // and the spectators, who are no obstacle: a car is put back on the road before it reaches them (race.ts)
  const people = spectators(st, world, obstacles, town);
  st.crowds = people.crowds;
  // and farms, far enough from the road that no car reaches them
  const built = farms(st, land, inst);
  st.farms = built.farms;
  built.out.house.push(...town.houses);
  // and on another world a camp by the start, under a dome a colony: as far from the road as the farms
  const based = camps(st, land, inst);
  st.camps = based.camps;
  // and on LHS 1140 b its life, which is no obstacle: last, from numbers of its own
  const living = life(st, land, obstacles);

  // obstacle lookup: cells of 8 m
  const oc = 8, ow = Math.ceil(st.sizeX / oc) + 1, omap = new Map<number, number[]>();
  for (let i = 0; i < obstacles.length; i += 3) {
    const k = Math.floor(obstacles[i]! / oc) + Math.floor(obstacles[i + 1]! / oc) * ow;
    let l = omap.get(k); if (!l) omap.set(k, l = []); l.push(i);
  }
  if (tops.length * 3 !== obstacles.length) throw new Error(`${tops.length} tops for ${obstacles.length / 3} obstacles (${placed} before the roadside)`);
  // the fences' posts, which give way, each to its place among the things beside the road
  const order = new Map(st.roadside.map((t, i) => [t, i])), gives = new Map<number, number>();
  for (const [o, t] of posts) gives.set(o, order.get(t)!);
  st.obst = { list: obstacles, cell: oc, w: ow, map: omap, top: tops, ...(gives.size ? { gives } : {}) };
  st.walls = wallIndex(town.walls, oc, ow, town.wallTops);

  // sort the instances into chunks
  const cs = GRID * CHUNK, cwid = Math.ceil(st.sizeX / cs) + 1;
  st.chunkSize = cs; st.chunkW = cwid; st.inst = {} as Stage['inst'];
  for (const type in inst) st.inst[type as InstanceKind] = chunked(inst[type as InstanceKind], cs, cwid);
  st.people = { stand: chunked(people.stand, cs, cwid), sit: chunked(people.sit, cs, cwid), cameras: chunked(people.cameras, cs, cwid) };
  st.buildings = { house: chunked(built.out.house, cs, cwid), barn: chunked(built.out.barn, cs, cwid), shed: chunked(built.out.shed, cs, cwid) };
  st.base = Object.fromEntries(BASE_KINDS.map(k => [k, chunked(based.out[k], cs, cwid)])) as Stage['base'];
  st.life = Object.fromEntries(LIFE_KINDS.map(k => [k, chunked(living[k], cs, cwid)])) as Stage['life'];
}

// The life of LHS 1140 b, as the user asked on 2026-12-14: no intelligent life, only forms like plants, or like the
// life of Earth's Proterozoic eon, on a world of 1.87 g with air of 1 bar (as the user chose). Looked up (summaries,
// 2026-12-14): under a red dwarf, whose light is mostly near infrared, a photosynthesizer may absorb all it can and look
// dark or black (Kiang et al. 2007, Astrobiology 7, 252: NASA's account of it), and may use the near infrared (Lehmer et
// al. 2021). The forms are chosen, from Earth's: mats of microbes, as in the Proterozoic and as snow algae are on
// Earth's snow, dark on the snow; cushions, low mounds as stromatolites are; and fronds, as the Ediacaran's, short and
// stout. Under 1.87 g a stem that is as strong holds up less: nothing stands higher than 0.6 m. In clusters beside the
// road, 5 to 40 m past its edge, a few to a kilometre (chosen); the life is no obstacle, as ferns and tufts are not. None
// under a dome, on a test track or on open ground; from a stream of numbers of its own, placed last, so that nothing
// else moves.
/** Clusters of life to a kilometre of road, and how far past the road's edge they stand, m. Chosen. */
export const LIFE_PER_KM = 7, LIFE_OUT: readonly [number, number] = [5, 40];
function life(st: Stage, land: Land, obstacles: number[]): Record<LifeKind, number[]> {
  const out = Object.fromEntries(LIFE_KINDS.map(k => [k, [] as number[]])) as Record<LifeKind, number[]>;
  if (land.id !== 'lhs1140b' || st.dome || st.def.test || st.open !== undefined) return out;
  const R = rng(st.seed * 67 + 5003), tmp = {} as Ground, g = { i: -1, t: 0, d: 0, s: 0 } as Projection;
  const n = Math.round((st.finishS - st.startS) / 1000 * LIFE_PER_KM);
  // whether a thing of radius r can stand at (x, z): clear of the road by LIFE_OUT[0], of every obstacle, of a side road;
  // its ground's height there, or NaN
  const fits = (x: number, z: number, r: number): number => {
    projectStage(st, x, z, -1, g);
    if (g.i < 0 || Math.abs(g.d) < roadAt(st, g.s).hw + LIFE_OUT[0] - 1) return NaN;
    for (let i = 0; i < obstacles.length; i += 3) if (Math.hypot(obstacles[i]! - x, obstacles[i + 1]! - z) < obstacles[i + 2]! + r + 0.3) return NaN;
    if (st.parts?.side.length && onSideRoad(st.parts, x, z, r + 2) >= 0) return NaN;
    const h = groundAt(st, x, z, -1, tmp).h;
    return h === h ? h : NaN;
  };
  for (let k = 0; k < n; k++) {
    const s = st.startS + R() * (st.finishS - st.startS), side = R() < 0.5 ? -1 : 1, q = roadAt(st, s);
    const off = q.hw + LIFE_OUT[0] + R() * (LIFE_OUT[1] - LIFE_OUT[0]), cx = q.x - q.tz * side * off, cz = q.z + q.tx * side * off;
    // a cluster: mats round it, cushions in its middle, and a few fronds among them
    const mats = 1 + Math.floor(R() * 3), cushions = 3 + Math.floor(R() * 7), fronds = Math.floor(R() * 5);
    for (const [kind, count, spread] of [['mat', mats, 4], ['cushion', cushions, 2.2], ['frond', fronds, 2.6]] as const) {
      for (let j = 0; j < count; j++) {
        const a = R() * TAU, d = spread * Math.sqrt(R()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const scale = kind === 'mat' ? 0.6 + R() * 1.2 : kind === 'cushion' ? 0.5 + R() * 1.1 : 0.7 + R() * 0.35;
        const y = fits(x, z, kind === 'mat' ? 0 : 0.6 * scale);
        if (y !== y) continue;
        out[kind].push(x, y + (kind === 'mat' ? 0.03 : kind === 'cushion' ? -0.04 * scale : -0.03), z, scale, R() * TAU, 0.75 + R() * 0.25, 1);
      }
    }
  }
  return out;
}

// Camps and colonies (docs/PLAN.md, Y): the other worlds stay mostly bare, as the user chose on 2026-12-14, with a
// camp by the start of each course: what has been or is planned to be set down on such a world, at its size. On the
// Moon a lander of the Apollo lunar module's class, its descent stage left as at the Apollo sites; a habitat of the
// size of NASA's Foundation Surface Habitat; an open rover of the Apollo Lunar Roving Vehicle's size; solar arrays and
// a mast. On Mars the habitat, a rover of Perseverance's size, arrays and a mast. On Titan a lander that flies, of
// Dragonfly's size, the habitat and a mast, and no arrays: Dragonfly runs on a radioisotope generator. On LHS 1140 b,
// where nothing has gone, the habitat, arrays and a mast, all chosen. Under a dome, a colony's habitats in groups by
// its wall. Each thing stands BUILDING_CLEAR m or more from every sample of the road, as the farms do, so no car
// reaches one and they are no obstacle; none stands on a boulder, on a side road, or where the ground under it falls
// more than BASE_SPREAD m. From a stream of numbers of their own, placed last. The sizes are from search summaries of
// NASA's pages and papers (docs/notes/stages.md, Camps); the shapes, the layout, the arrays and the mast are chosen.
/** Each thing's footprint, as a circle round its middle (m): the habitat 6.5 m across, the lander's footpads 9.45 m
 *  apart across its diagonal and 0.94 m across, the open rover 3.1 by 1.8 m, the rover 3 by 2.7 m, the flying lander
 *  3.85 m square, a panel 4 by 1.7 m on the ground, a mast's foot. */
export const BASE: Readonly<Record<BaseKind, number>> = { habitat: 3.35, lander: 5.2, buggy: 1.85, rover: 2.1, rotorcraft: 2.75, array: 2.3, mast: 1.3 };
/** How far the ground may fall under a thing of a camp: each reaches this far below the highest ground under it. */
export const BASE_SPREAD = 1;
/** Things on wheels or skids, which reach nowhere below them: they stand where the ground under their wheels (a
 *  circle of this radius round the middle, through the outer wheels or the skids' ends) is within ON_WHEELS_SPREAD m,
 *  at the middle of that. */
export const ON_WHEELS: Readonly<Partial<Record<BaseKind, number>>> = { buggy: 1.5, rover: 1.75, rotorcraft: 1.4 }, ON_WHEELS_SPREAD = 0.25;
/** Each world's camp: its things, each `u` m along the road from the camp's middle and `v` m further from the road. */
const CAMP_ARRAYS = [14, 19.5, 25, 30.5].map(u => ({ kind: 'array' as const, u, v: 12 }));
const CAMPS: Partial<Record<Land['id'], { kind: BaseKind; u: number; v: number }[]>> = {
  moon: [{ kind: 'habitat', u: 0, v: 0 }, { kind: 'lander', u: -24, v: 6 }, { kind: 'buggy', u: 8, v: -5 }, ...CAMP_ARRAYS, { kind: 'mast', u: -9, v: 12 }],
  mars: [{ kind: 'habitat', u: 0, v: 0 }, { kind: 'rover', u: 9, v: -5 }, ...CAMP_ARRAYS, { kind: 'mast', u: -9, v: 12 }],
  titan: [{ kind: 'habitat', u: 0, v: 0 }, { kind: 'rotorcraft', u: -15, v: 2 }, { kind: 'mast', u: -8, v: 12 }],
  lhs1140b: [{ kind: 'habitat', u: 0, v: 0 }, ...CAMP_ARRAYS, { kind: 'mast', u: -9, v: 12 }],
};
/** Under a dome: a group of three habitats, twice, by the wall and no nearer to it than this. */
const COLONY = [{ kind: 'habitat' as const, u: 0, v: 0 }, { kind: 'habitat' as const, u: 9, v: 3 }, { kind: 'habitat' as const, u: -9, v: 3 }];
export const COLONY_WALL = 15;
/** Where else a thing of a camp is tried, in m along the road and away from it, when its own place will not do. */
const NEAR_SPOT = [[0, 0], [0, 5], [5, 0], [-5, 0], [0, 10], [7, 7], [-7, 7], [10, 0], [-10, 0], [0, 15], [-10, 12], [10, 12], [-16, 6], [16, 6], [0, 22], [-20, 0], [20, 0]] as const;

function camps(st: Stage, land: Land, inst: Record<InstanceKind, number[]>): { camps: { x: number; z: number }[]; out: Record<BaseKind, number[]> } {
  const out = Object.fromEntries(BASE_KINDS.map(k => [k, [] as number[]])) as Record<BaseKind, number[]>, at: { x: number; z: number }[] = [];
  const plan = st.dome ? COLONY : CAMPS[land.id];
  if (!plan || st.def.test || st.open !== undefined) return { camps: at, out };
  const R = rng(st.seed * 61 + 4001), tmp = {} as Ground, rocks = treeCells({ ...inst, spruce: [], birch: [] });
  const placed: { x: number; z: number; r: number }[] = [];
  // whether a thing of radius r can stand at (x, z), and the ground it stands on
  const fits = (x: number, z: number, r: number, wheels?: number): number => {
    for (let i = 0; i < st.n; i++) if (Math.hypot(st.px[i]! - x, st.pz[i]! - z) < BUILDING_CLEAR + r) return NaN;
    if (st.dome && Math.hypot(x - st.dome.x, z - st.dome.z) > st.dome.r - COLONY_WALL - r) return NaN;
    if (st.parts?.side.length && onSideRoad(st.parts, x, z, r + 3) >= 0) return NaN;
    if (placed.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r + 1)) return NaN;
    if (treeIn(rocks, x, z, 1, 0, r + 1.5, r + 1.5)) return NaN;
    let lo = Infinity, hi = -Infinity;
    const gr = wheels ?? r;
    for (let k = 0; k <= 8; k++) {
      const a = k * TAU / 8, gx = k === 8 ? x : x + gr * Math.cos(a), gz = k === 8 ? z : z + gr * Math.sin(a), h = groundAt(st, gx, gz, -1, tmp).h;
      if (h !== h) return NaN;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    return wheels !== undefined ? (hi - lo <= ON_WHEELS_SPREAD ? (hi + lo) / 2 : NaN) : hi - lo <= BASE_SPREAD ? hi : NaN;
  };
  // the camp's middle: by the start, ahead of it first, then behind; under a dome anywhere round it, twice
  const tries: [number, number][] = [];
  if (st.dome) for (let k = 0; k < 60; k++) tries.push([st.startS + R() * (st.finishS - st.startS), R() < 0.5 ? -1 : 1]);
  else for (const s of [60, 90, 120, 150, 180, 210, 240, 270, 300, -40, -80, -120, -160, -200]) { const side = R() < 0.5 ? -1 : 1; tries.push([st.startS + s, side], [st.startS + s, -side]); }
  for (const [s, side] of tries) {
    if (at.length >= (st.dome ? 2 : 1)) break;
    const q = roadAt(st, s), ax = q.tx, az = q.tz, nx = -q.tz * side, nz = q.tx * side;
    for (const out0 of [52, 60, 68, 76, 84]) {
      const off = q.hw + out0, cx = q.x + nx * off, cz = q.z + nz * off;
      if (Number.isNaN(fits(cx, cz, BASE.habitat))) continue;
      // facing the road: a model's +z along (sin t, cos t) = −n
      const t = Math.atan2(-nx, -nz);
      for (const m of plan) {
        // its place in the camp, or near it where that has a boulder or a slope (the habitat, first, only there)
        for (const [du, dv] of m.kind === 'habitat' && m.u === 0 && m.v === 0 ? [[0, 0]] : NEAR_SPOT) {
          const x = cx + ax * (m.u + du!) + nx * (m.v + dv!), z = cz + az * (m.u + du!) + nz * (m.v + dv!), r = BASE[m.kind], y = fits(x, z, r, ON_WHEELS[m.kind]);
          if (Number.isNaN(y)) continue;
          placed.push({ x, z, r });
          // (an open rover parked along the road, the rest facing it)
          out[m.kind].push(x, y, z, 1, m.kind === 'buggy' ? Math.atan2(ax, az) : t, 1, 1);
          break;
        }
      }
      at.push({ x: cx, z: cz });
      break;
    }
  }
  return { camps: at, out };
}

/** Instances of 7 numbers each (x, y, z, scale, turn, tint, y scale), sorted into the land's chunks, 8 numbers each
 *  (the turn as its cosine and sine). */
/** How much of the forest each sample's zone keeps, smoothed along the road over 40 m each way. Chosen: farmland a
 *  tenth, a village a fifteenth, moor a thirtieth. */
const ZONE_TREES: Readonly<Record<ZoneKind, number>> = { forest: 1, farmland: 0.1, village: 0.07, moor: 0.03 };
function treesKept(st: Stage): Float32Array {
  const z = st.zone!, n = st.n, raw = Float32Array.from(z, k => ZONE_TREES[ZONE_KINDS[k]!]), out = new Float32Array(n), w = 20;
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += raw[j]!; c++; } out[i] = s / c; }
  return out;
}

/** Walls (five numbers each: stage.ts, Walls) listed in cells of `cell` m, `w` to a row: each in every cell that holds
 *  a point within its r and WALL_REACH of its line (the box round it, so a little more). */
export function wallIndex(list: number[], cell: number, w: number, top?: number[]): Walls {
  const map = new Map<number, number[]>();
  for (let i = 0; i < list.length; i += 5) {
    const m = list[i + 4]! + WALL_REACH, x0 = Math.min(list[i]!, list[i + 2]!) - m, x1 = Math.max(list[i]!, list[i + 2]!) + m;
    const z0 = Math.min(list[i + 1]!, list[i + 3]!) - m, z1 = Math.max(list[i + 1]!, list[i + 3]!) + m;
    for (let gz = Math.floor(z0 / cell); gz <= Math.floor(z1 / cell); gz++) for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) {
      const k = gx + gz * w; let l = map.get(k); if (!l) map.set(k, l = []); l.push(i);
    }
  }
  return top ? { list, cell, w, map, top } : { list, cell, w, map };
}

function chunked(a: number[], cs: number, cwid: number): Instances {
  const n = a.length / 7, order = new Uint32Array(n), keys = new Int32Array(n);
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
  return { data, ranges, count: n };
}

/** The scenery of the parts of a road: nothing stands on a side road; a bridge has parapets of stones 0.34 m across,
 *  one every metre along each edge, that stop a car; a corner called "don't cut" has its rock at the apex. */
function partsScenery(st: Stage, inst: Record<InstanceKind, number[]>, obstacles: number[], tops: number[],
  put: (list: number[], x: number, y: number, z: number, scale: number, tint: number, sy?: number) => void): void {
  const p = st.parts!, tmp = {} as Ground, R = rng(st.seed * 23 + 103);
  if (p.side.length) {
    for (const kind in inst) {
      const a = inst[kind as InstanceKind], kept: number[] = [];
      for (let i = 0; i < a.length; i += 7) if (onSideRoad(p, a[i]!, a[i + 2]!, 1.5) < 0) for (let k = 0; k < 7; k++) kept.push(a[i + k]!);
      inst[kind as InstanceKind] = kept;
    }
    const kept: number[] = [];
    const keptTops: number[] = [];
    for (let i = 0; i < obstacles.length; i += 3) if (onSideRoad(p, obstacles[i]!, obstacles[i + 1]!, 1.5) < 0) { kept.push(obstacles[i]!, obstacles[i + 1]!, obstacles[i + 2]!); keptTops.push(tops[i / 3]!); }
    obstacles.length = 0; obstacles.push(...kept); tops.length = 0; tops.push(...keptTops);
  }
  for (const b of p.bridges) for (let s = b.s0 - 2; s <= b.s1 + 2; s += 1) for (const sg of [-1, 1]) {
    const q = roadAt(st, s), d = sg * (q.hw + 0.45), x = q.x - q.tz * d, z = q.z + q.tx * d;
    groundAt(st, x, z, q.i, tmp);
    put(inst.rock, x, tmp.h - 0.08, z, 0.34, 0.85 + 0.15 * R(), 1.1); obstacles.push(x, z, 0.3); tops.push(rockTop(inst.rock));
  }
  for (let k = 0; k < p.apex.length; k += 3) {
    const x = p.apex[k]!, z = p.apex[k + 1]!, r = p.apex[k + 2]!;
    groundAt(st, x, z, -1, tmp);
    put(inst.rock, x, tmp.h - r * 0.3, z, r, 0.8 + 0.2 * R(), 0.9); obstacles.push(x, z, r * 0.85); tops.push(rockTop(inst.rock));
  }
}

// Things beside the road (docs/PLAN.md, V, asked for by the user on 2026-12-14), from a stream of numbers of their own,
// placed after everything else so that every tree, rock and obstacle before them stays where it was. Every number
// here is chosen. On Earth's land and under a dome: a post for each kilometre from the start, on the right, and
// chevron boards on the outside of each tight corner (a hairpin, a one or a two). On Earth's land where things grow,
// and not under a dome: poles for wires along runs of the road, one every POLE_EVERY m (a low-voltage line spans about
// 40 to 60 m: from memory), and fences of posts and two rails along the road where the forest opens into a field. On
// snow, poles that mark the road's edges, every SNOWPOLE_EVERY m on both sides: plastic, so they bend and stop
// nothing (makers sell them 0.8 to 1.5 m long and longer, in yellow, orange or yellow and black, with reflective tape:
// a web search's summary of their pages; no road authority's spacing was found). Every post and pole stops a car as
// a tree does; a fence's rails do not, its posts do. Nothing stands near the start and finish gates, on a bridge or on
// a side road, nor nearer the road anywhere (another leg of a hairpin) than where it was placed beside it.
const KM_BESIDE = 2.5, CHEVRON_BESIDE = 2.5, POLE_BESIDE = 4.5, POLE_EVERY = 45, FENCE_BESIDE = FIELD_EDGE, FENCE_EVERY = 2.5, SNOWPOLE_BESIDE = 0.6, SNOWPOLE_EVERY = 25, BEND_POLE_EVERY = 10;
/** The radius of each as an obstacle, m: a post, a pole, a chevron's post, a kilometre post. */
export const ROADSIDE_R = { fence: 0.07, pole: 0.14, chevron: 0.06, km: 0.06 } as const;
/** A fence is a run of at least this many posts, so that none is a stub. */
const FENCE_LEAST = 12;

/** How far (x, z) is from the face of the nearest of `walls` (five numbers each: stage.ts, Walls). */
export function wallGap(walls: readonly number[], x: number, z: number): number {
  let least = Infinity;
  for (let i = 0; i < walls.length; i += 5) {
    const ax = walls[i]!, az = walls[i + 1]!, ex = walls[i + 2]! - ax, ez = walls[i + 3]! - az, e2 = ex * ex + ez * ez;
    const t = e2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / e2)) : 0;
    least = Math.min(least, Math.hypot(x - ax - ex * t, z - az - ez * t) - walls[i + 4]!);
  }
  return least;
}

// Villages (docs/PLAN.md, X): along each stretch of a stage whose zone is a village, houses on both sides facing the
// road, their fronts HOUSE_BESIDE to HOUSE_BESIDE + 5 m from its edge, and walls of stones STONE_BESIDE m from it in
// front of them, with a gap for a gate every 20 to 35 m. Both stop a car: a house's four sides and each stretch of a
// stone wall are walls (stage.ts: Walls), a house's set in by their thickness so that their faces are the model's. On
// one side of the village's middle a square of 30 m, where nothing is built and a crowd stands. From a stream of
// numbers of their own, after the trees and the parts of the road and before the things beside the road, which keep
// clear of them. No house stands within HOUSE_BESIDE − 1 m of any leg of the road, where a tree or a rock or another
// house stands, on a side road, or on ground that falls more than its foundation is deep. Chosen: houses of the
// farms' shape at 0.8 to 1 of its size, one every 14 to 24 m along each side; stone walls 0.9 m high and 0.6 m thick.
export const HOUSE_BESIDE = 7, STONE_BESIDE = 3.5, STONE_EVERY = 2.5, STONE_R = 0.3, HOUSE_WALL_R = 0.25, SQUARE = 15;

/** walls: five numbers each (stage.ts: Walls); wallTops: two for each, its top at either end (absolute y). */
interface Town { houses: number[]; walls: number[]; wallTops: number[]; stones: RoadsideThing[]; squares: { s: number; side: number }[]; prints: number[][] }
/** How far (x, z) is from a footprint (x, z, the turn's cosine and sine, half the width and the depth): 0 inside it. */
function fromPrint(p: readonly number[], x: number, z: number): number {
  const dx = x - p[0]!, dz = z - p[1]!, lx = dx * p[2]! - dz * p[3]!, lz = dx * p[3]! + dz * p[2]!;
  return Math.hypot(Math.max(0, Math.abs(lx) - p[4]!), Math.max(0, Math.abs(lz) - p[5]!));
}
/** Whether (x, z) is within `gap` of a wall or in a house of a town. */
function walledIn(town: Pick<Town, 'walls' | 'prints'>, x: number, z: number, gap: number): boolean {
  return town.walls.length > 0 && (wallGap(town.walls, x, z) < gap || town.prints.some(p => fromPrint(p, x, z) < gap));
}

function villages(st: Stage, land: Land, obstacles: number[], inst: Record<InstanceKind, number[]>): Town {
  const houses: number[] = [], walls: number[] = [], wallTops: number[] = [], stones: RoadsideThing[] = [], squares: { s: number; side: number }[] = [], prints: number[][] = [];
  if (!st.zone || !land.plants || st.dome || st.def.test || st.open !== undefined || st.def.form) return { houses, walls, wallTops, stones, squares, prints };
  const R = rng(st.seed * 59 + 3001), tmp = {} as Ground, g = { i: -1, t: 0, d: 0, s: 0 } as Projection, VILLAGE = ZONE_KINDS.indexOf('village');
  const trees = treeCells(inst), snow = st.def.surface === 'snow';
  // the stretches of village within the stage, in samples
  const runs: [number, number][] = [];
  for (let i = Math.max(0, Math.round((st.startS - 40) / DS)); i < Math.min(st.n, Math.round((st.finishS + 40) / DS)); i++) {
    if (st.zone[i] !== VILLAGE) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === i - 1) last[1] = i; else runs.push([i, i]);
  }
  const edge = (x: number, z: number): number => { projectStage(st, x, z, -1, g); return g.i < 0 ? Infinity : Math.abs(g.d) - st.hw[g.i]!; };
  const blocked = (s: number, x: number, z: number): boolean =>
    Math.abs(s - st.startS) < 25 || Math.abs(s - st.finishS) < 25 || !!st.parts?.bridges.some(b => s > b.s0 - 8 && s < b.s1 + 8) || (!!st.parts?.side.length && onSideRoad(st.parts, x, z, 3) >= 0);
  for (const [i0, i1] of runs) {
    const square = { s: (i0 + i1) * DS / 2, side: R() < 0.5 ? -1 : 1 };
    if (i1 - i0 > 2 * SQUARE / DS) squares.push(square);
    const onSquare = (s: number, side: number): boolean => side === square.side && Math.abs(s - square.s) < SQUARE;
    for (const side of [-1, 1]) for (let s = i0 * DS + 6 + R() * 6; s < i1 * DS - 6; s += 14 + R() * 10) {
      const q = roadAt(st, s), sc = 0.8 + R() * 0.2, w = BUILDING.house.w * sc, d = BUILDING.house.d * sc;
      const off = q.hw + HOUSE_BESIDE + R() * 5 + d / 2, x = q.x - q.tz * side * off, z = q.z + q.tx * side * off;
      // facing the road: the model's +z along (sin t, cos t) = side · (tz, −tx), exactly, for the walls; the turn itself
      // only for the picture
      const t = Math.atan2(side * q.tz, -side * q.tx), c = -side * q.tx, sn = side * q.tz, print = [x, z, c, sn, w / 2, d / 2];
      // the paint is drawn for every house tried, so that one left out does not move the next's
      const walls_ = WALLS_OF.house, paintOf = paint(walls_[Math.floor(R() * walls_.length)]!, snow ? 3 : Math.floor(R() * 3), Math.floor(R() * 4));
      if (onSquare(s, side) || blocked(s, x, z) || prints.some(p => fromPrint(p, x, z) < Math.hypot(w, d) / 2 + 3)) continue;
      let clear = true;
      for (let i = 0; i < st.n && clear; i++) if (fromPrint(print, st.px[i]!, st.pz[i]!) < st.hw[i]! + HOUSE_BESIDE - 1) clear = false;
      for (let i = 0; i < obstacles.length && clear; i += 3) if (fromPrint(print, obstacles[i]!, obstacles[i + 1]!) < obstacles[i + 2]! + 1) clear = false;
      if (!clear || treeIn(trees, x, z, c, sn, w / 2 + 2, d / 2 + 2)) continue;
      let lo = Infinity, hi = -Infinity;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
        const gx = x + u * w / 2 * c + v * d / 2 * sn, gz = z + v * d / 2 * c - u * w / 2 * sn, h = groundAt(st, gx, gz, -1, tmp).h;
        if (h !== h || (st.parts?.side.length && onSideRoad(st.parts, gx, gz, 3) >= 0)) { lo = NaN; break; }
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      if (!(hi - lo <= FOUNDATION)) continue;
      houses.push(x, hi, z, sc, t, paintOf, 1); prints.push(print);
      // its four sides, set in by their thickness
      const hx = w / 2 - HOUSE_WALL_R, hz = d / 2 - HOUSE_WALL_R, P = (u: number, v: number): [number, number] => [x + u * hx * c + v * hz * sn, z + v * hz * c - u * hx * sn];
      for (const [a, b] of [[P(-1, -1), P(1, -1)], [P(1, -1), P(1, 1)], [P(1, 1), P(-1, 1)], [P(-1, 1), P(-1, -1)]] as const) { walls.push(a[0], a[1], b[0], b[1], HOUSE_WALL_R); wallTops.push(Infinity, Infinity); }
    }
    // the stone walls, in runs of four stones or more, broken for a gate
    for (const side of [-1, 1]) {
      let run: RoadsideThing[] = [], gate = 8 + Math.floor(R() * 6);
      const done = (): void => {
        if (run.length >= 4) {
          run[run.length - 1]!.len = 0;
          for (let k = 0; k + 1 < run.length; k++) { walls.push(run[k]!.x, run[k]!.z, run[k + 1]!.x, run[k + 1]!.z, STONE_R); wallTops.push(run[k]!.y + TOPS.stone, run[k + 1]!.y + TOPS.stone); }
          stones.push(...run);
        }
        run = [];
      };
      for (let s = i0 * DS; s < i1 * DS; s += STONE_EVERY) {
        const q = roadAt(st, s), dd = side * (q.hw + STONE_BESIDE), x = q.x - q.tz * dd, z = q.z + q.tx * dd, y = groundAt(st, x, z, -1, tmp).h;
        if (--gate <= 0) { gate = 8 + Math.floor(R() * 6); done(); continue; }
        if (onSquare(s, side) || blocked(s, x, z) || edge(x, z) < STONE_BESIDE - 0.5 || y !== y || prints.some(p => fromPrint(p, x, z) < 1.5)) { done(); continue; }
        const last = run[run.length - 1];
        if (last && Math.hypot(x - last.x, z - last.z) > 2 * STONE_EVERY) done();
        const t: RoadsideThing = { kind: 'stone', x, y, z, ax: q.tx, az: q.tz, len: 0, y1: y, n: 0 };
        const prev = run[run.length - 1];
        if (prev) { const dx = x - prev.x, dz = z - prev.z, l = Math.hypot(dx, dz); prev.ax = dx / l; prev.az = dz / l; prev.len = l; prev.y1 = y; }
        run.push(t);
      }
      done();
    }
  }
  return { houses, walls, wallTops, stones, squares, prints };
}

/** The trees and rocks of the scenery, in cells of 10 m (x, z each). */
function treeCells(inst: Record<InstanceKind, number[]>): Map<number, number[]> {
  const near = new Map<number, number[]>();
  for (const kind of ['spruce', 'birch', 'rock'] as const) {
    const a = inst[kind];
    for (let i = 0; i < a.length; i += 7) {
      const k = Math.floor(a[i]! / 10) * 65536 + Math.floor(a[i + 2]! / 10);
      let l = near.get(k); if (!l) near.set(k, l = []); l.push(a[i]!, a[i + 2]!);
    }
  }
  return near;
}
/** Whether a tree or a rock of `cells` stands within the box of half-sides hx, hz about (x, z), turned by (c, s). */
function treeIn(cells: Map<number, number[]>, x: number, z: number, c: number, s: number, hx: number, hz: number): boolean {
  const m = Math.hypot(hx, hz);
  for (let gx = Math.floor((x - m) / 10); gx <= Math.floor((x + m) / 10); gx++) for (let gz = Math.floor((z - m) / 10); gz <= Math.floor((z + m) / 10); gz++) {
    const l = cells.get(gx * 65536 + gz); if (!l) continue;
    for (let j = 0; j < l.length; j += 2) {
      const dx = l[j]! - x, dz = l[j + 1]! - z;
      if (Math.abs(dx * c - dz * s) < hx && Math.abs(dx * s + dz * c) < hz) return true;
    }
  }
  return false;
}

function roadside(st: Stage, land: Land, obstacles: number[], tops: number[], town: Pick<Town, 'walls' | 'prints'>, posts: Map<number, RoadsideThing>): RoadsideThing[] {
  const out: RoadsideThing[] = [], def = st.def;
  if ((def.test && !def.test.bend) || st.open !== undefined || def.form || (!def.test && !(land.id === 'earth' || land.id === 'dome'))) return out;
  const R = rng(st.seed * 31 + 557), tmp = {} as Ground, g = { i: -1, t: 0, d: 0, s: 0 } as Projection;
  const grown = land.id === 'earth' && !st.dome;
  // how far a point is from the road's edge, the nearest leg of it
  const edge = (x: number, z: number): number => { projectStage(st, x, z, -1, g); return g.i < 0 ? Infinity : Math.abs(g.d) - st.hw[g.i]!; };
  // the obstacles so far, in cells of 4 m, for what stands among them
  const cell = 4, near = new Map<number, number[]>(), key = (x: number, z: number): number => Math.floor(x / cell) + Math.floor(z / cell) * 65536;
  for (let i = 0; i < obstacles.length; i += 3) { const k = key(obstacles[i]!, obstacles[i + 1]!); let l = near.get(k); if (!l) near.set(k, l = []); l.push(i); }
  // an obstacle of its own, which what is placed after it keeps clear of
  const block = (x: number, z: number, r: number, top: number): void => {
    obstacles.push(x, z, r); tops.push(top);
    const k = key(x, z); let l = near.get(k); if (!l) near.set(k, l = []); l.push(obstacles.length - 3);
  };
  const crowded = (x: number, z: number, gap: number): boolean => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const i of near.get(key(x + dx * cell, z + dz * cell)) ?? []) {
      if (Math.hypot(obstacles[i]! - x, obstacles[i + 1]! - z) < gap + obstacles[i + 2]!) return true;
    }
    return walledIn(town, x, z, gap);
  };
  // the zone at s, on a stage with zones
  const zoneAt = (s: number): ZoneKind => st.zone ? ZONE_KINDS[st.zone[Math.max(0, Math.min(st.n - 1, Math.round(s / DS)))]!]! : 'forest';
  const blocked = (s: number, x: number, z: number): boolean =>
    Math.abs(s - st.startS) < 25 || Math.abs(s - st.finishS) < 25 || !!st.parts?.bridges.some(b => s > b.s0 - 8 && s < b.s1 + 8) || (!!st.parts?.side.length && onSideRoad(st.parts, x, z, 2) >= 0);
  const at = (s: number, d: number): { x: number; z: number; tx: number; tz: number; hw: number } => {
    const q = roadAt(st, s), dd = Math.sign(d) * (q.hw + Math.abs(d));
    return { x: q.x - q.tz * dd, z: q.z + q.tx * dd, tx: q.tx, tz: q.tz, hw: q.hw };
  };
  const ground = (x: number, z: number): number => groundAt(st, x, z, -1, tmp).h;
  const thing = (kind: RoadsideThing['kind'], x: number, y: number, z: number, ax: number, az: number, n = 0): RoadsideThing => ({ kind, x, y, z, ax, az, len: 0, y1: y, n });
  const link = (a: RoadsideThing, b: RoadsideThing): void => { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); a.ax = dx / l; a.az = dz / l; a.len = l; a.y1 = b.y; };
  // a test track's bend (StageDef.test), on every world: poles at the road's edges along it, as on snow, and nothing
  // else, as a lesson there is judged by the road (school.ts: THE WING), and on Titan the road is hard to tell from
  // the ground beside it
  const bend = def.test?.bend;
  if (bend) {
    const s0 = st.startS + bend.at, s1 = s0 + bend.ang * Math.PI / 180 * bend.rad;
    for (let s = s0 - 20; s <= s1 + 20; s += BEND_POLE_EVERY) for (const side of [-1, 1]) {
      const p = at(s, side * SNOWPOLE_BESIDE), y = ground(p.x, p.z);
      if (y === y) out.push(thing('snowpole', p.x, y, p.z, p.tx, p.tz));
    }
    return out;
  }
  // a post for each kilometre, on the right, its plate to the driver who comes
  for (let k = 1; st.startS + k * 1000 < st.finishS - 30; k++) {
    const s = st.startS + k * 1000, p = at(s, KM_BESIDE), y = ground(p.x, p.z);
    if (blocked(s, p.x, p.z) || edge(p.x, p.z) < KM_BESIDE - 0.3 || y !== y) continue;
    out.push(thing('km', p.x, y, p.z, -p.tx, -p.tz, k)); block(p.x, p.z, ROADSIDE_R.km, y + TOPS.km);
  }
  // chevrons on the outside of a tight corner, from its first sixth to its last tenth, facing back along the road and in
  for (const c of st.segs) {
    if (c.type !== 'c' || c.sev > 2) continue;
    const len = c.s1 - c.s0, count = Math.max(3, Math.min(6, Math.round(len / 8)));
    for (let k = 0; k < count; k++) {
      const s = c.s0 + len * (0.15 + 0.75 * k / (count - 1)), p = at(s, -c.dir * CHEVRON_BESIDE), y = ground(p.x, p.z);
      if (blocked(s, p.x, p.z) || edge(p.x, p.z) < CHEVRON_BESIDE - 0.3 || y !== y || crowded(p.x, p.z, 1)) continue;
      const fx = -p.tx - c.dir * p.tz * 0.6, fz = -p.tz + c.dir * p.tx * 0.6, l = Math.hypot(fx, fz);
      out.push(thing('chevron', p.x, y, p.z, fx / l, fz / l, c.dir)); block(p.x, p.z, ROADSIDE_R.chevron, y + TOPS.chevron);
    }
  }
  if (grown) {
    // poles for wires: runs along the road, each on a side of its own
    let prev: RoadsideThing | null = null;
    for (let s = Math.max(0, st.startS - 150); s < Math.min(st.length, st.finishS + 150); s += POLE_EVERY) {
      if (noise2(s / 700, 0.5, st.seed + 59) < 0.05) { prev = null; continue; }
      const side = noise2(s / 2000, 2.5, st.seed + 61) > 0 ? 1 : -1, p = at(s, side * (POLE_BESIDE + R())), y = ground(p.x, p.z);
      if (blocked(s, p.x, p.z) || edge(p.x, p.z) < POLE_BESIDE - 1 || y !== y || crowded(p.x, p.z, 1)) { prev = null; continue; }
      const t = thing('pole', p.x, y, p.z, p.tx, p.tz);
      if (prev && Math.hypot(t.x - prev.x, t.z - prev.z) < 75) link(prev, t);
      out.push(t); block(p.x, p.z, ROADSIDE_R.pole, t.y + TOPS.pole); prev = t;
    }
    // fences where the forest opens into a field (where the trees thin out: buildScenery's clearing), a run of posts
    for (const side of [-1, 1]) {
      let run: RoadsideThing[] = [];
      const done = (): void => {
        if (run.length >= FENCE_LEAST) for (const t of run) { out.push(t); block(t.x, t.z, ROADSIDE_R.fence, t.y + TOPS.fence); posts.set(obstacles.length - 3, t); }
        else if (run.length) run[run.length - 1]!.len = 0;
        run = [];
      };
      for (let s = Math.max(0, st.startS - 60); s < Math.min(st.length, st.finishS + 60); s += FENCE_EVERY) {
        // (on farmland all along, in a village nowhere: its walls are of stone)
        const zone = zoneAt(s), p = at(s, side * FENCE_BESIDE), y = ground(p.x, p.z);
        const open = zone === 'farmland' || (zone !== 'village' && noise2(p.x / 110, p.z / 110, st.seed + 31) < -0.6);
        if (!open || blocked(s, p.x, p.z) || edge(p.x, p.z) < FENCE_BESIDE - 0.5 || y !== y || crowded(p.x, p.z, 1)) { done(); continue; }
        const t = thing('fence', p.x, y, p.z, p.tx, p.tz), last = run[run.length - 1];
        if (last && Math.hypot(t.x - last.x, t.z - last.z) < FENCE_EVERY / 2) continue;      // on the inside of a tight bend the posts would crowd: one is left out
        if (last && Math.hypot(t.x - last.x, t.z - last.z) > 2 * FENCE_EVERY) done();
        if (run.length) link(run[run.length - 1]!, t);
        run.push(t);
      }
      done();
    }
  }
  // on snow, poles at the road's edges
  if (def.surface === 'snow') for (let s = st.startS + 10; s < st.finishS; s += SNOWPOLE_EVERY) for (const side of [-1, 1]) {
    const p = at(s, side * SNOWPOLE_BESIDE), y = ground(p.x, p.z);
    if (blocked(s, p.x, p.z) || edge(p.x, p.z) < SNOWPOLE_BESIDE - 0.3 || y !== y) continue;
    out.push(thing('snowpole', p.x, y, p.z, p.tx, p.tz));
  }
  return out;
}

// Spectators (docs/PLAN.md, W, asked for by the user on 2026-12-14), from a stream of numbers of their own, placed
// after everything else. Groups stand where people watch a rally: on the inside of each hairpin, beside the crests
// that a car may jump, by a junction's side road, past the start and before the finish. A group reaches 1.6 to 3 m
// from its middle, of a person for every 0.8 m² or so where no tree or rock stands, three or more, a quarter of them
// sitting; round it is a ring RING_MORE m wider,
// that a car may not enter: race.ts puts a car back on the road before it does, with a penalty. No ring comes within
// CROWD_GAP m of the road's edge, of any leg of it, so a car on the road or its verge is never put back for them.
// Only on Earth, in the open and under its domes, as the user asked on 2026-12-14 (AU): on the other worlds no one
// stands outside, and the rally is watched from afar, by a camera on a stand where a group would be (under their
// domes too), which turns to follow the car as the people do and is no obstacle and has no ring (until then the
// groups stood under every dome, on whichever world). Every number is chosen. The people are no obstacle: the race
// keeps a car from them.
export const RING_MORE = 1.5, CROWD_GAP = 3;

function spectators(st: Stage, world: Land, obstacles: number[], town: Pick<Town, 'walls' | 'prints' | 'squares'>): { crowds: Crowd[]; stand: number[]; sit: number[]; cameras: number[] } {
  const crowds: Crowd[] = [], stand: number[] = [], sit: number[] = [], cameras: number[] = [], def = st.def;
  if (def.test || st.open !== undefined || def.form) return { crowds, stand, sit, cameras };
  // where a camera stands, as a group would: the next keeps as far from it
  const people = world.id === 'earth', stands: { x: number; z: number; r: number }[] = [];
  const R = rng(st.seed * 37 + 1009), tmp = {} as Ground;
  // how far a ring of radius `ring` at (x, z) is from the road's edge, at its nearest, over every sample of the road
  const clearOf = (x: number, z: number, ring: number): number => {
    let least = Infinity;
    for (let i = 0; i < st.n; i++) least = Math.min(least, Math.hypot(st.px[i]! - x, st.pz[i]! - z) - st.hw[i]!);
    if (st.parts?.side.length && onSideRoad(st.parts, x, z, ring + CROWD_GAP) >= 0) least = -1;
    return least - ring;
  };
  const free = (x: number, z: number, r: number): boolean => {
    for (let i = 0; i < obstacles.length; i += 3) if (Math.hypot(obstacles[i]! - x, obstacles[i + 1]! - z) < r + obstacles[i + 2]! + 0.4) return false;
    return !walledIn(town, x, z, r + 0.4);
  };
  /** A group beside the road at `s`, on `side` (1: right), its middle `out` m from the edge or further, facing the
   *  road. Tried further out by 2 m at a time, three times, until its ring is clear of the road. Whether it stands. */
  const group = (s: number, side: number, out: number): boolean => {
    if (s < 0 || s > st.length) return false;
    const g = 1.6 + R() * 1.4, ring = g + RING_MORE, q = roadAt(st, s);
    for (let k = 0; k < 4; k++) {
      const d = side * (q.hw + Math.max(out, g + RING_MORE + CROWD_GAP + 0.5) + 2 * k), x = q.x - q.tz * d, z = q.z + q.tx * d;
      if (clearOf(x, z, ring) < CROWD_GAP || walledIn(town, x, z, g)) continue;
      if (st.dome && Math.hypot(x - st.dome.x, z - st.dome.z) > st.dome.r - DOME_WALL / 2) return false;
      if ((people ? crowds : stands).some(c => Math.hypot(c.x - x, c.z - z) < c.r + g + 1)) return false;
      const y0 = groundAt(st, x, z, -1, tmp).h;
      if (y0 !== y0) continue;
      // facing the road: a model's front (+z) turned by `a` looks along (sin a, cos a)
      const face = Math.atan2(q.x - x, q.z - z);
      if (!people) {
        // a camera on its stand at the group's middle, where no tree or rock stands
        if (!free(x, z, 0.6)) continue;
        cameras.push(x, y0, z, 1, face, 0, 1); stands.push({ x, z, r: g });
        return true;
      }
      const n = Math.round(g * g * 1.3), placed: number[] = [], up: number[] = [], down: number[] = [];
      for (let tries = 0; placed.length < n * 2 && tries < n * 8; tries++) {
        const a = R() * TAU, rr = g * Math.sqrt(R()), px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
        let ok = true;
        for (let j = 0; j < placed.length; j += 2) if (Math.hypot(placed[j]! - px, placed[j + 1]! - pz) < 0.65) { ok = false; break; }
        // each where no tree or rock stands: a group stands among them
        if (!ok || !free(px, pz, 0.3)) continue;
        const y = groundAt(st, px, pz, -1, tmp).h;
        if (y !== y || Math.abs(y - y0) > 1.5) continue;
        placed.push(px, pz);
        // the tint picks the clothes and the skin (render/gl.ts: WATCH)
        const sitting = R() < 0.25, tint = R();
        (sitting ? down : up).push(px, y, pz, 0.92 + R() * 0.16, face + (R() - 0.5) * 0.8, tint, 0.94 + R() * 0.12);
      }
      // three or more make a group
      if (placed.length < 6) continue;
      stand.push(...up); sit.push(...down);
      crowds.push({ x, z, r: g, ring, s });
      return true;
    }
    return false;
  };
  for (const c of st.segs) {
    if (c.type !== 'c') continue;
    // on the inside of a hairpin, and of a one now and then: at its middle, or where else along it there is room (the
    // inside of a corner often has a bank of rocks, and a hairpin's other leg is near)
    if (c.sev === 0 || (c.sev === 1 && R() < 0.3)) for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) if (group(c.s0 + (c.s1 - c.s0) * f, c.dir, 6)) break;
  }
  for (const c of st.crests) if (c.h >= 0.8) group(c.s, R() < 0.5 ? -1 : 1, 5);
  for (const r of st.parts?.side ?? []) {
    // by a junction, on the side road's side, past its mouth
    const p = { i: -1, t: 0, d: 0, s: 0 } as Projection; projectStage(st, r.x + r.tx * 20, r.z + r.tz * 20, -1, p);
    if (p.i >= 0) group(p.s + 15, Math.sign(p.d) || 1, 5);
  }
  for (const s of [st.startS + 12, st.finishS - 40]) for (const side of [-1, 1]) group(s, side, 4);
  // in each village, on its square
  for (const q of town.squares) group(q.s, q.side, 4);
  return { crowds, stand, sit, cameras };
}

// Farms (docs/PLAN.md, X, asked for by the user on 2026-12-14): a house, a barn and a shed or two round a yard, in the
// forest's clearings (buildScenery's), from a stream of numbers of their own, placed after everything else. Every
// building stands BUILDING_CLEAR m or more from every sample of the road: a car is put back on it past OFF_ROAD
// (38 m, race.ts) from its middle, so none can reach a building, and they are no obstacle. None stands where a tree
// or a rock does, nor on a side road, nor on ground that falls more than its foundation is deep. Only on Earth's land
// where things grow, and not under a dome. Sizes chosen, as of a farm in a northern forest: a house of two floors,
// 10 by 7 m; a barn 20 by 11 m; sheds 5 by 4 m.
export const BUILDING: Readonly<Record<BuildingKind, { w: number; d: number }>> = { house: { w: 10, d: 7 }, barn: { w: 20, d: 11 }, shed: { w: 5, d: 4 } };
export const BUILDING_CLEAR = 45;
/** How far the ground may fall under a building: its foundation is this deep below its floor (render/models.ts). */
export const FOUNDATION = 2.5;
/** A building's tint: its walls of eight colours, its roof of four and its door of four (render/gl.ts: BUILT). */
export const paint = (wall: number, roof: number, door: number): number => (wall + (roof + (door + 0.5) / 4) / 4) / 8;
// the paints each kind is given (gl.ts: WALLS): a house any but the barns' brown; a barn and a shed red, grey or brown
const WALLS_OF: Readonly<Record<BuildingKind, readonly number[]>> = { house: [0, 1, 2, 4, 5, 7], barn: [0, 0, 0, 3, 6], shed: [0, 0, 3, 6] };
// a farm's buildings round its yard: where each stands from the house's middle, the road ahead (+z), its turn, and
// how often it is there
const FARM: readonly { kind: BuildingKind; x: number; z: number; turn: number; p: number }[] = [
  { kind: 'house', x: 0, z: 0, turn: 0, p: 1 },
  { kind: 'barn', x: -4, z: -17, turn: 0, p: 1 },
  { kind: 'shed', x: 12, z: -8, turn: -TAU / 4, p: 1 },
  { kind: 'shed', x: -11, z: 2, turn: TAU / 4, p: 0.5 },
];
// a farm is tried every FARM_EVERY m along the road on each side, its house FARM_OUT m from the road's edge, and no
// two are nearer than FARM_APART m
const FARM_EVERY = 120, FARM_OUT: [number, number] = [70, 110], FARM_APART = 300;

function farms(st: Stage, land: Land, inst: Record<InstanceKind, number[]>): { farms: { x: number; z: number }[]; out: Record<BuildingKind, number[]> } {
  const out: Record<BuildingKind, number[]> = { house: [], barn: [], shed: [] }, yards: { x: number; z: number }[] = [];
  if (st.def.test || st.dome || st.open !== undefined || st.def.form || !land.plants) return { farms: yards, out };
  const R = rng(st.seed * 41 + 2003), tmp = {} as Ground, cell = 10, cw = Math.ceil(st.sizeX / cell) + 1;
  // the trees and rocks, in cells of 10 m
  const near = new Map<number, number[]>();
  for (const kind of ['spruce', 'birch', 'rock'] as const) {
    const a = inst[kind];
    for (let i = 0; i < a.length; i += 7) {
      const k = Math.floor(a[i]! / cell) + Math.floor(a[i + 2]! / cell) * cw;
      let l = near.get(k); if (!l) near.set(k, l = []); l.push(a[i]!, a[i + 2]!);
    }
  }
  // where a building of `kind` stands at (x, z) turned by t: the height of its floor, or null where it cannot
  const site = (kind: BuildingKind, x: number, z: number, t: number): number | null => {
    const { w, d } = BUILDING[kind], c = Math.cos(t), s = Math.sin(t), hx = w / 2, hz = d / 2, half = Math.hypot(hx, hz);
    for (let i = 0; i < st.n; i++) if (Math.hypot(st.px[i]! - x, st.pz[i]! - z) < half + BUILDING_CLEAR) return null;
    // the ground under its corners and its middle (a model's x turned by t lies along (c, −s), its z along (s, c))
    let lo = Infinity, hi = -Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
      const gx = x + u * hx * c + v * hz * s, gz = z + v * hz * c - u * hx * s, h = groundAt(st, gx, gz, -1, tmp).h;
      if (h !== h || (st.parts?.side.length && onSideRoad(st.parts, gx, gz, 6) >= 0)) return null;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > FOUNDATION) return null;
    // no tree or rock within 3 m of its walls
    const m = half + 3;
    for (let gz = Math.floor((z - m) / cell); gz <= Math.floor((z + m) / cell); gz++) for (let gx = Math.floor((x - m) / cell); gx <= Math.floor((x + m) / cell); gx++) {
      const l = near.get(gx + gz * cw); if (!l) continue;
      for (let j = 0; j < l.length; j += 2) {
        const dx = l[j]! - x, dz = l[j + 1]! - z;
        if (Math.abs(dx * c - dz * s) < hx + 3 && Math.abs(dx * s + dz * c) < hz + 3) return null;
      }
    }
    return hi;
  };
  for (let s = Math.max(0, st.startS); s < Math.min(st.length, st.finishS); s += FARM_EVERY) for (const side of [-1, 1]) {
    const q = roadAt(st, s), o = q.hw + FARM_OUT[0] + R() * (FARM_OUT[1] - FARM_OUT[0]), fx = q.x - q.tz * side * o, fz = q.z + q.tx * side * o;
    // in a clearing (where buildScenery's trees thin out), and not near another farm
    const farmland = !!st.zone && ZONE_KINDS[st.zone[q.i]!] === 'farmland';
    if ((!farmland && noise2(fx / 110, fz / 110, st.seed + 31) > -0.55) || yards.some(y => Math.hypot(y.x - fx, y.z - fz) < FARM_APART)) continue;
    // the house faces the road, give or take
    const a = Math.atan2(q.x - fx, q.z - fz) + (R() - 0.5) * 0.6, c = Math.cos(a), sn = Math.sin(a), roof = st.def.surface === 'snow' ? 3 : Math.floor(R() * 3);
    const placed: [BuildingKind, number, number, number, number][] = [];
    let whole = true;
    for (const b of FARM) {
      if (R() >= b.p) continue;
      const x = fx + b.x * c + b.z * sn, z = fz + b.z * c - b.x * sn, t = a + b.turn, y = site(b.kind, x, z, t);
      // a farm has its house and its barn; a shed it may go without
      if (y === null) { if (b.kind !== 'shed') { whole = false; break; } continue; }
      placed.push([b.kind, x, y, z, t]);
    }
    if (!whole) continue;
    for (const [kind, x, y, z, t] of placed) {
      const walls = WALLS_OF[kind], wall = walls[Math.floor(R() * walls.length)]!;
      // a house's roof of metal, black or of tiles; the rest of metal or black; under snow, all white
      const top = kind === 'house' || roof === 3 ? roof : Math.floor(R() * 2);
      out[kind].push(x, y, z, 1, t, paint(wall, top, Math.floor(R() * 4)), 1);
    }
    yards.push({ x: fx, z: fz });
  }
  return { farms: yards, out };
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
  buildScenery(st, land, world);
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
