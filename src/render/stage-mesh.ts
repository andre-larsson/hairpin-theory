// The meshes of a stage: the land, the road ribbon and the gates. Typed arrays only: nothing here needs a browser,
// so the tests build them in Node and hold them to the digests in the reference.

import { clamp, lerp, noise1, noise2, smooth, vadd, type Vec3 } from '../sim/util.ts';
import { DS, FIELD_EDGE, LINE_HALF, RIB, ZONE_KINDS, gridH, groundAt, ribbonProfile, roadAt, sideRoadEdge, softZones, TOPS, type Gate, type Ground, type Stage } from '../sim/stage.ts';
import { CHUNK, GRID } from '../sim/world.ts';
import { SPLIT_SHARES } from '../game/route.ts';
import { MeshB, type MeshData } from './mesh.ts';
import { L, themeOf } from './theme.ts';

/** A part of a mesh that is drawn by itself: its indices, and a sphere around it. `key` is the chunk of the land. */
export interface Chunk { key?: number; x: number; y: number; z: number; r: number; off: number; count: number }
export interface ChunkedMesh { mesh: MeshData; chunks: Chunk[] }

/** How far the land is drawn under its height near the road, m, by a vertex's distance from the middle of the road: so
 *  that it stays under the road ribbon, which follows the road and comes to the land's height at its edge (RIB). Until
 *  2026-12-12 every vertex within RIB + 1 m went down 1 m; the land's cells are GRID wide, so past the ribbon's edge
 *  the land sagged by as much as that metre, and the ribbon's skirt stood over it as a step (a median of 0.6 m on five
 *  courses). Sunk by less towards the edge, and not at all from it on, the step is a median of 0.06 m and 0.17 m at
 *  the 95th percentile, and the land comes up through the ribbon at fewer than 1 in 200 of its points (measured on
 *  five courses, docs/notes/picture-and-sound.md: The road's edge). The 6 m are chosen from those measured. */
export const sunk = (dm: number): number => smooth(RIB, RIB - 6, dm);

function terrainTint(st: Stage, x: number, z: number): number { return 0.72 + 0.28 * (0.5 + 0.5 * noise2(x / 23, z / 23, st.seed + 41)) - 0.14 * smooth(0.1, 0.7, noise2(x / 7, z / 7, st.seed + 42)); }

/** LHS 1140 b's islands (2026-12-14, as the user asked for an ocean world): in the picture its land past SHORE[0] m
 *  from the road falls by up to SHORE_FALL m at SHORE[1], where the land of other stages rises 11 m, so that the sea
 *  is seen past it (far-land.ts). In the picture only: the stage's land stays as it is, which leaves the driving as it
 *  was (the wheels' search for the ground goes by the land's steepest slope, physics.ts), and no car is that far off
 *  the road, which puts one back at OFF_ROAD (past an end of the road, by its distance from that end, since 2026-12-14:
 *  race.ts). The things that stand there are lowered with it (`shoreDrop`). Chosen. */
export const SHORE: readonly [number, number] = [95, 170], SHORE_FALL = 22;
export const shores = (st: Stage): boolean => st.land.id === 'lhs1140b' && !st.dome;
/** How far the land is lowered at `dm` m from the road, m (negative). */
export const shoreAt = (dm: number): number => -SHORE_FALL * smooth(SHORE[0], SHORE[1], dm);
/** How far the land is lowered at (x, z), m: from the land grid's distance to the road there, between its points; 0
 *  where the stage has no shore. */
export function shoreDrop(st: Stage, x: number, z: number): number {
  if (!shores(st)) return 0;
  const g = st.grid, fx = Math.min(Math.max(x / g.cell, 0), g.nx - 1.001), fz = Math.min(Math.max(z / g.cell, 0), g.nz - 1.001);
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, D = (i: number, j: number): number => Math.min(g.dm[i + j * g.nx]!, 1e4);
  return shoreAt(D(ix, iz) * (1 - u) * (1 - v) + D(ix + 1, iz) * u * (1 - v) + D(ix, iz + 1) * (1 - u) * v + D(ix + 1, iz + 1) * u * v);
}

/** Of each sample of a stage with fields and moor (softZones), how much its zone is a field's and a moor's, smoothed
 *  along the road over 40 m each way (as the trees thin: world.ts, treesKept); null on a stage with none. */
function softShares(st: Stage): { field: Float32Array; moor: Float32Array } | null {
  if (!st.zone || !softZones(st)) return null;
  const n = st.n, w = 20, smoothOf = (kind: string): Float32Array => {
    const raw = Float32Array.from(st.zone!, k => ZONE_KINDS[k] === kind ? 1 : 0), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += raw[j]!; c++; } out[i] = s / c; }
    return out;
  };
  return { field: smoothOf('farmland'), moor: smoothOf('moor') };
}

export function buildTerrainMesh(st: Stage): ChunkedMesh {
  const g = st.grid, nx = g.nx, nz = g.nz, dm = g.dm, th = themeOf(st.def, st.land), soft = softShares(st);
  const h = shores(st) ? Float32Array.from(g.h, (y, o) => y + shoreAt(dm[o]!)) : g.h;
  const mb = new MeshB(1 << 16), map = new Int32Array(nx * nz).fill(-1);
  const H = (ix: number, iz: number, fb: number): number => { if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return fb; const v = h[ix + iz * nx]!; return v === v ? v : fb; };
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const o = ix + iz * nx, y = h[o]!; if (y !== y) continue;
    const x = ix * GRID, z = iz * GRID;
    let ax = (H(ix - 1, iz, y) - H(ix + 1, iz, y)) / (2 * GRID), az = (H(ix, iz - 1, y) - H(ix, iz + 1, y)) / (2 * GRID);
    const l = Math.hypot(ax, 1, az), ny = 1 / l, t = terrainTint(st, x, z);
    const rocky = smooth(0.86, 0.7, ny) * (0.6 + 0.4 * smooth(-0.3, 0.3, noise2(x / 31, z / 31, st.seed + 43)));
    // a side road (stage.ts: RoadParts) is drawn as the road, fading out over 4 m beyond its edge; the vertices within
    // 10 m of it take the road as their second layer, so that every triangle that touches it does
    const side = st.parts?.side.length ? sideRoadEdge(st.parts, x, z) : Infinity;
    // the open ground of a test track is drawn as its road, fading into the land over 10 m past its edge
    if (st.open !== undefined && dm[o]! < st.open + 10) map[o] = mb.vert(x, y - sunk(dm[o]!), z, ax / l, ny, az / l, x / 4, z / 4, t, t, t, 1, th.ground, th.road, 1 - smooth(st.open, st.open + 10, dm[o]!), 0);
    else if (side < 10) map[o] = mb.vert(x, y - sunk(dm[o]!), z, ax / l, ny, az / l, x / 4, z / 4, t, t, t, 1, th.ground, th.road, 1 - smooth(0, 4, side), 0);
    else {
      // a ploughed field past its fence and moor off the road (sim/stage.ts: ZONE_FIELD, ZONE_MOOR) take the place of
      // the rock as the second layer where their zone is, and a cell further, so that every triangle that touches them does
      let second = th.rock, blend = rocky;
      const i = soft && g.near ? g.near[o]! : -1;
      if (soft && i >= 0) {
        const e = dm[o]! - st.hw[i]!, field = soft.field[i]!, moor = soft.moor[i]!;
        if (moor > 0 && moor >= field) { second = L.MOOR; blend = moor * smooth(0, 2, e); }
        else if (field > 0 && e > FIELD_EDGE - GRID) { second = L.FIELD; blend = field * smooth(FIELD_EDGE, FIELD_EDGE + 2, e); }
      }
      map[o] = mb.vert(x, y - sunk(dm[o]!), z, ax / l, ny, az / l, x / 4, z / 4, t, t, t, 1, th.ground, second, blend, 0);
    }
  }
  const chunks: Chunk[] = [], cwid = st.chunkW, cht = Math.ceil(st.sizeZ / st.chunkSize) + 1;
  for (let cz = 0; cz < cht; cz++) for (let cx = 0; cx < cwid; cx++) {
    const start = mb.ni; let lo = Infinity, hi = -Infinity;
    for (let iz = cz * CHUNK; iz < (cz + 1) * CHUNK && iz < nz - 1; iz++) for (let ix = cx * CHUNK; ix < (cx + 1) * CHUNK && ix < nx - 1; ix++) {
      const o = ix + iz * nx, a = map[o]!, b = map[o + 1]!, c = map[o + nx + 1]!, d = map[o + nx]!;
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (dm[o]! < RIB - 2.5 && dm[o + 1]! < RIB - 2.5 && dm[o + nx]! < RIB - 2.5 && dm[o + nx + 1]! < RIB - 2.5) continue;   // under the road
      mb.idx3(a, d, c); mb.idx3(a, c, b);
      lo = Math.min(lo, h[o]!, h[o + nx + 1]!); hi = Math.max(hi, h[o]!, h[o + nx + 1]!);
    }
    if (mb.ni > start) chunks.push({ key: cx + cz * cwid, x: (cx + 0.5) * st.chunkSize, y: (lo + hi) / 2, z: (cz + 0.5) * st.chunkSize, r: st.chunkSize * 0.75 + (hi - lo) / 2 + 22, off: start, count: mb.ni - start });
  }
  return { mesh: mb.data(), chunks };
}

/** How a road's surface map looks at sample i, d m right of the middle: loose stuff beside the swept line lighter, the
 *  line darker, ice pale, mud and damp dark. */
function patchTint(st: Stage, i: number, d: number): number {
  const p = st.patch!, off = smooth(LINE_HALF, LINE_HALF + 1, Math.abs(d - p.line[i]!)) * p.loose;
  return (1 - 0.06 * p.loose + 0.16 * off) * (1 + 0.45 * p.ice[i]!) * (1 - 0.4 * p.mud[i]!) * (1 - 0.25 * p.damp * p.shade[i]!);
}

// The road ribbon: road surface, verges and ditches, following every road sample.
const VERGE_E = [0, 0.5, 1, 1.5, 2.2, 3, 4.3];
export function buildRoadMesh(st: Stage): ChunkedMesh {
  const th = themeOf(st.def, st.land), n = st.n, mb = new MeshB(1 << 16);
  // past a change of surface, the road is drawn as the other surface's
  const change = st.parts?.change, other = change ? themeOf({ ...st.def, surface: change.surface }, st.land).road : th.road;
  const NK = 25, pos = new Float32Array(n * NK * 3), dd = new Float32Array(NK);
  for (let i = 0; i < n; i++) {
    const hw = st.hw[i]!, cx = st.px[i]!, cz = st.pz[i]!, rx = -st.tz[i]!, rz = st.tx[i]!;
    for (let k = 0; k < 7; k++) dd[9 + k] = hw * (k / 3 - 1);
    for (let k = 0; k < 7; k++) { dd[8 - k] = -(hw + VERGE_E[k]!); dd[16 + k] = hw + VERGE_E[k]!; }
    dd[1] = -RIB; dd[23] = RIB; dd[0] = -RIB - 0.3; dd[24] = RIB + 0.3;
    for (let k = 0; k < NK; k++) {
      const d = dd[k]!, x = cx + rx * d, z = cz + rz * d, o = (i * NK + k) * 3;
      let y: number;
      if (k === 0 || k === 24) y = pos[(i * NK + (k === 0 ? 1 : 23)) * 3 + 1]! - 1.6;
      else {
        const ad = Math.abs(d), e = ad - hw;
        y = ribbonProfile(d, hw, st.py[i]!, st.bank[i]!, st.dl[i]!, st.dr[i]!);
        if (e > 2.6) { const gh = gridH(st, x, z); if (gh === gh) y = lerp(y, gh, smooth(2.6, RIB - hw, e)); }
      }
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
    }
    // the left skirt is read before the left edge is written when k runs upward: fix it up
    pos[i * NK * 3 + 1] = pos[(i * NK + 1) * 3 + 1]! - 1.6;
  }
  const P = (i: number, k: number): number => (clamp(i, 0, n - 1) * NK + clamp(k, 1, 23)) * 3;
  const emit = (i: number, k: number, layerA: number, layerB: number, blend: number, u: number, v: number, tint: number): number => {
    const o = (i * NK + k) * 3, a = P(i, k - 1), b = P(i, k + 1), c = P(i - 1, k), d = P(i + 1, k);
    const ex = pos[b]! - pos[a]!, ey = pos[b + 1]! - pos[a + 1]!, ez = pos[b + 2]! - pos[a + 2]!;      // across, to the right
    const fx = pos[d]! - pos[c]!, fy = pos[d + 1]! - pos[c + 1]!, fz = pos[d + 2]! - pos[c + 2]!;      // along, forward
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz) || 1;
    return mb.vert(pos[o]!, pos[o + 1]!, pos[o + 2]!, nx / l, ny / l, nz / l, u, v, tint, tint, tint, 1, layerA, layerB, blend, 0);
  };
  // A side road (stage.ts: RoadParts) crosses a verge on its way out: there the verge is drawn as the road. A layer is
  // flat, and a quad takes it from its corner at (i, k) (the last vertex of both its triangles), so a verge's rows
  // take the road as their second layer from the row before the first that the side road comes near to the row after
  // the last, and the rows on either side of those fade from the shoulder to the ground: a quad between two of them
  // then shows the shoulder whichever pair it takes. `sideAt` is the side road's edge at each vertex, and `apart` how
  // many rows each row is from the nearest that a side road comes within 3 m of, for each verge (0 left, 1 right).
  const parts = st.parts?.side.length ? st.parts : null, sideAt = new Float32Array(parts ? n * NK : 0);
  const apart = [new Float32Array(n).fill(Infinity), new Float32Array(n).fill(Infinity)] as const;
  if (parts) {
    for (let i = 0; i < n; i++) for (let k = 0; k < NK; k++) {
      if (k > 8 && k < 16) continue;
      const o = i * NK + k, e = sideRoadEdge(parts, pos[o * 3]!, pos[o * 3 + 2]!);
      sideAt[o] = e; if (e < 3) apart[k < 9 ? 0 : 1][i] = 0;
    }
    for (const a of apart) { for (let i = 1; i < n; i++) a[i] = Math.min(a[i]!, a[i - 1]! + 1); for (let i = n - 2; i >= 0; i--) a[i] = Math.min(a[i]!, a[i + 1]! + 1); }
  }
  const verge = (i: number, k: number, e: number, t: number, side: 0 | 1): void => {
    const o = (i * NK + k) * 3, far = apart[side][i]!;
    // the skirt goes 1.6 m down over 0.3 m: its texture is laid as if it went on outward by those 1.6 m, so that where
    // it shows over the land it is not stretched down its face
    let u = pos[o]! / 4, v = pos[o + 2]! / 4;
    if (k === 0 || k === NK - 1) { const q = (i * NK + (k === 0 ? 1 : NK - 2)) * 3, out = 1.6 / 0.3; u += (pos[o]! - pos[q]!) * out / 4; v += (pos[o + 2]! - pos[q + 2]!) * out / 4; }
    // beside the road of an open ground there is no verge: it is the road's surface on
    if (st.open !== undefined) { emit(i, k, th.road, th.road, 0, u, v, t); return; }
    if (far <= 1) emit(i, k, th.shoulder, th.road, 1 - smooth(0, 1.5, sideAt[i * NK + k]!), u, v, t);
    else emit(i, k, th.shoulder, th.ground, parts ? smooth(0.7, 3, e) * smooth(2, 6, far) : smooth(0.7, 3, e), u, v, t);
  };
  const rows: number[] = [];        // per sample: vertex index of each of the 3 strips' first vertex
  for (let i = 0; i < n; i++) {
    const s = i * DS, hw = st.hw[i]!, wear = 0.9 + 0.1 * noise1(s / 37, st.seed + 51);
    const first = mb.n;
    for (let k = 0; k <= 8; k++) {       // left verge, from the skirt in to the road edge
      const o = (i * NK + k) * 3, e = (k <= 1 ? RIB : hw + VERGE_E[8 - k]!) - hw;
      verge(i, k, e, terrainTint(st, pos[o]!, pos[o + 2]!) * (0.9 + 0.1 * smooth(0, 1.5, e)), 0);
    }
    for (let k = 9; k <= 15; k++) {      // road
      const q = (k - 12) / 3, edge = 1 - 0.1 * q * q;
      const road = change && s >= change.s ? other : th.road;
      emit(i, k, road, road, 0, (k - 9) / 6, s / 6.4, wear * edge * (st.patch ? patchTint(st, i, hw * q) : 1));
    }
    for (let k = 16; k <= 24; k++) {     // right verge
      const o = (i * NK + k) * 3, e = (k >= 23 ? RIB : hw + VERGE_E[k - 16]!) - hw;
      verge(i, k, e, terrainTint(st, pos[o]!, pos[o + 2]!) * (0.9 + 0.1 * smooth(0, 1.5, e)), 1);
    }
    rows.push(first);
  }
  const chunks: Chunk[] = [], SEG = 24;
  for (let i0 = 0; i0 < n - 1; i0 += SEG) {
    const start = mb.ni, i1 = Math.min(n - 1, i0 + SEG);
    for (let i = i0; i < i1; i++) {
      const a = rows[i]!, b = rows[i + 1]!;
      for (let k = 0; k < NK - 1; k++) {
        if (k === 8 || k === 15) continue;     // strips do not share vertices
        mb.idx3(a + k, a + k + 1, b + k); mb.idx3(a + k + 1, b + k + 1, b + k);
      }
    }
    const m = Math.min(n - 1, i0 + SEG / 2);
    chunks.push({ x: st.px[m]!, y: st.py[m]!, z: st.pz[m]!, r: SEG * DS / 2 + RIB + 8, off: start, count: mb.ni - start });
  }
  return { mesh: mb.data(), chunks };
}

// Start and finish gates: two posts and a banner over the road, plus tape along the verge. Of a portal track's gates
// that are portals (`portals`: portal.ts), the posts are the same, which a car hits, and a beam is over them, with no banner.
export function buildGateMesh(st: Stage, portals: readonly Gate['kind'][] = []): MeshData {
  const mb = new MeshB(1024);
  for (const gt of st.gates) {
    const q = gt.q, rx = -q.tz, rz = q.tx, w = gt.w, top = Math.max(gt.yl, gt.yr, q.y) + TOPS.gate;
    const at = (d: number, y: number, f?: number): Vec3 => [q.x + rx * d + q.tx * (f || 0), y, q.z + rz * d + q.tz * (f || 0)];
    mb.layer = L.WHITE; mb.col = [0.16, 0.2, 0.24];
    mb.bar(at(-w, gt.yl - 0.3), at(-w, top), 0.2); mb.bar(at(w, gt.yr - 0.3), at(w, top), 0.2);
    // banner: readable from the direction of travel and from behind
    if (portals.includes(gt.kind)) mb.bar(at(-w, top), at(w, top), 0.2);
    mb.layer = L.SIGNS; mb.col = [1, 1, 1];
    const v0 = gt.kind === 'start' ? 0 : 0.25, v1 = v0 + 0.25, y0 = top - 1.25, y1 = top - 0.05;
    if (!portals.includes(gt.kind)) {
      mb.quad(at(-w, y0, -0.03), at(w, y0, -0.03), at(w, y1, -0.03), at(-w, y1, -0.03), 0, v1, 1, v0);
      mb.quad(at(w, y0, 0.03), at(-w, y0, 0.03), at(-w, y1, 0.03), at(w, y1, 0.03), 0, v1, 1, v0);
    }
    // tape on short stakes before and after the gate
    for (const sg of [-1, 1]) for (let k = -3; k < 3; k++) {
      const s0 = gt.s + k * 5, a = roadAt(st, s0), b = roadAt(st, s0 + 5), d = sg * (a.hw + 1.0), d2 = sg * (b.hw + 1.0);
      const tmp = {} as Ground; groundAt(st, a.x - a.tz * d, a.z + a.tx * d, a.i, tmp); const ya = tmp.h;
      groundAt(st, b.x - b.tz * d2, b.z + b.tx * d2, b.i, tmp); const yb = tmp.h;
      const pa: Vec3 = [a.x - a.tz * d, ya, a.z + a.tx * d], pb: Vec3 = [b.x - b.tz * d2, yb, b.z + b.tx * d2];
      mb.layer = L.WHITE; mb.col = [0.2, 0.22, 0.24]; mb.bar(pa, vadd(pa, [0, 0.95, 0]), 0.06);
      if (k === 2) mb.bar(pb, vadd(pb, [0, 0.95, 0]), 0.06);
      mb.layer = L.SIGNS; mb.col = [1, 1, 1];
      const ta = vadd(pa, [0, 0.9, 0]), tb = vadd(pb, [0, 0.9, 0]), ba = vadd(pa, [0, 0.74, 0]), bb = vadd(pb, [0, 0.74, 0]);
      mb.quad(ba, bb, tb, ta, 0, 0.56, 5, 0.5); mb.quad(bb, ba, ta, tb, 0, 0.56, 5, 0.5);
    }
  }
  return mb.data();
}

/** The splits' arches, as the user asked on 2026-12-14 ("add checkpoint markers to track"): an arch of cloth blown up
 *  over the road where the race takes each split (race.ts: run; game/route.ts: SPLIT_SHARES), its legs ARCH_OUT m
 *  beyond the road's edges, ARCH_HIGH m from the higher of its feet and the road to the middle of its top, of a tube
 *  ARCH_TUBE m thick, round at the corners; and a banner on its top that says which split it is, to a car that comes
 *  either way. Air in cloth, so it stops nothing, as the snow poles do (sim/world.ts: roadside): the picture has it and
 *  the stage does not, and no race changes. On every world and under every dome, as the start and the finish; none on
 *  open ground, where no split is taken. Nothing stands where its feet are on any course, the other way, its sprint,
 *  150 of the driver's own stages both ways or 120 stages of the day (docs/notes/stages.md, The splits' arches). Sizes and
 *  colours chosen. On a world with no air (`airless`: the Moon, or a world of the driver's own with none; not under a
 *  dome), where nothing blows an arch up, a small sign on a post at each foot's place instead, its board facing each
 *  way, as the user asked on 2026-12-14 ("on the moon and planets without atmosphere, remake the checkpoint arcs to
 *  small roadside signs (that does not stop the car)"): it is in the picture only, as the arch is. */
export const ARCH_OUT = 1.2, ARCH_TUBE = 0.45, ARCH_HIGH = 5.4, ARCH_CORNER = 1.6, ARCH_BANNER: readonly [w: number, h: number] = [4.8, 1.2];
/** The sign: its post's thickness, the height of its top over its foot, and its board's width and height, m (the
 *  banner's shape, 4 to 1). Chosen: a board about as high as a car's roof, as a road sign stands. */
export const SIGN_POST = 0.08, SIGN_TOP = 1.6, SIGN_BOARD: readonly [w: number, h: number] = [1.6, 0.4];
/** The sign's post: grey metal. */
const SIGN_COL: Vec3 = [0.55, 0.57, 0.6];
/** The arch's cloth: the game's lime, as the start's banner has it. */
const ARCH_COL: Vec3 = [0.62, 0.74, 0.2];
/** Where the race takes its splits, m along the stage: none on open ground. */
export const splitsOf = (st: Stage): number[] => st.open !== undefined ? [] : SPLIT_SHARES.map(f => st.startS + (st.finishS - st.startS) * f);

export function buildArchMesh(st: Stage, airless = false): MeshData {
  const mb = new MeshB(2048), tmp = {} as Ground, SIDES = 10;
  splitsOf(st).forEach((s, k) => {
    const q = roadAt(st, s), rx = -q.tz, rz = q.tx, W = q.hw + ARCH_OUT;
    // the point `d` m to the right of the road's middle, `f` m on along it, at height y
    const at = (d: number, y: number, f = 0): Vec3 => [q.x + rx * d + q.tx * f, y, q.z + rz * d + q.tz * f];
    const foot = (d: number): number => { const h = groundAt(st, q.x + rx * d, q.z + rz * d, q.i, tmp).h; return h === h ? h : q.y; };
    const yl = foot(-W), yr = foot(W), v0 = k * 0.25, v1 = v0 + 0.25;
    if (airless && !st.dome) {
      // a sign at each foot's place: a post from under the ground, and a board on its top facing each way
      for (const [d, y] of [[-W, yl], [W, yr]] as const) {
        mb.layer = L.WHITE; mb.layerB = L.WHITE; mb.col = SIGN_COL;
        mb.bar(at(d, y - 0.3), at(d, y + SIGN_TOP), SIGN_POST);
        mb.layer = L.SPLITS; mb.layerB = L.SPLITS; mb.col = [1, 1, 1];
        const [bw, bh] = SIGN_BOARD, f = SIGN_POST / 2 + 0.01, b0 = y + SIGN_TOP - bh, b1 = y + SIGN_TOP;
        mb.quad(at(d - bw / 2, b0, -f), at(d + bw / 2, b0, -f), at(d + bw / 2, b1, -f), at(d - bw / 2, b1, -f), 0, v1, 1, v0);
        mb.quad(at(d + bw / 2, b0, f), at(d - bw / 2, b0, f), at(d - bw / 2, b1, f), at(d + bw / 2, b1, f), 0, v1, 1, v0);
      }
      return;
    }
    const top = Math.max(yl, yr, q.y) + ARCH_HIGH, C = ARCH_CORNER;
    // the tube's middle line in the arch's plane, (d, y): up the left leg from under the ground, round, across, round, down
    const line: [number, number][] = [[-W, yl - 0.3], [-W, top - C]];
    for (let j = 1; j <= 6; j++) { const a = j / 6 * Math.PI / 2; line.push([-W + C - C * Math.cos(a), top - C + C * Math.sin(a)]); }
    for (let j = 0; j <= 6; j++) { const a = j / 6 * Math.PI / 2; line.push([W - C + C * Math.sin(a), top - C + C * Math.cos(a)]); }
    line.push([W, yr - 0.3]);
    // rings round it, each square to the line where it is (halfway between its two pieces at a bend)
    const rings: number[] = [];
    line.forEach(([d, y], i) => {
      const [d0, y0] = line[Math.max(0, i - 1)]!, [d1, y1] = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(d1 - d0, y1 - y0) || 1;
      const nd = -(y1 - y0) / l, ny = (d1 - d0) / l, first = mb.n;
      for (let j = 0; j < SIDES; j++) {
        const a = j / SIDES * 2 * Math.PI, c = Math.cos(a), sn = Math.sin(a);
        // out from the line: across it in the arch's plane, and along the road
        const n: Vec3 = [rx * nd * c + q.tx * sn, ny * c, rz * nd * c + q.tz * sn], p = at(d, y);
        mb.vert(p[0] + n[0] * ARCH_TUBE, p[1] + n[1] * ARCH_TUBE, p[2] + n[2] * ARCH_TUBE, n[0], n[1], n[2], j / SIDES, i, ARCH_COL[0], ARCH_COL[1], ARCH_COL[2], 1, L.WHITE, L.WHITE, 0, 0);
      }
      rings.push(first);
    });
    // each quad between two rings, wound so that it faces out (the side it is seen from)
    const pos = (v: number): Vec3 => [mb.f[v * 8]!, mb.f[v * 8 + 1]!, mb.f[v * 8 + 2]!];
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < SIDES; j++) {
      const a = rings[i]! + j, b = rings[i]! + (j + 1) % SIDES, c = rings[i + 1]! + (j + 1) % SIDES, e = rings[i + 1]! + j;
      const pa = pos(a), pb = pos(b), pc = pos(c), mid = at(...line[i]!);
      const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
      const nrm = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      if (nrm[0]! * (pa[0] - mid[0]) + nrm[1]! * (pa[1] - mid[1]) + nrm[2]! * (pa[2] - mid[2]) > 0) { mb.idx3(a, b, c); mb.idx3(a, c, e); }
      else { mb.idx3(a, c, b); mb.idx3(a, e, c); }
    }
    // the banner, on the top's face toward each way, its row of the texture for this split
    mb.layer = L.SPLITS; mb.layerB = L.SPLITS; mb.col = [1, 1, 1];
    const [bw, bh] = ARCH_BANNER, f = ARCH_TUBE + 0.04, b0 = top - bh / 2, b1 = top + bh / 2;
    mb.quad(at(-bw / 2, b0, -f), at(bw / 2, b0, -f), at(bw / 2, b1, -f), at(-bw / 2, b1, -f), 0, v1, 1, v0);
    mb.quad(at(bw / 2, b0, f), at(-bw / 2, b0, f), at(-bw / 2, b1, f), at(bw / 2, b1, f), 0, v1, 1, v0);
  });
  return mb.data();
}

/** The box of the driving school's lesson that stops in one (game/school.ts: BOX), painted on the road: a line 0.5 m
 *  wide across it at each end, `from` and `to` m past the start line, and along it 0.5 m in from each edge, in the
 *  game's lime, 5 cm over the road or the ground there, whichever is higher (chosen). */
export const BOX_LINE = 0.5;
export function buildBoxMesh(st: Stage, from: number, to: number): MeshData {
  const mb = new MeshB(256), tmp = {} as Ground;
  mb.layer = L.WHITE; mb.layerB = L.WHITE; mb.col = [0.62, 0.74, 0.2]; mb.normal = [0, 1, 0];
  // the point d m right of the middle at s m past the start line, on the ground
  const at = (s: number, d: number): Vec3 => { const q = roadAt(st, st.startS + s), x = q.x - q.tz * d, z = q.z + q.tx * d, h = groundAt(st, x, z, q.i, tmp).h; return [x, Math.max(h === h ? h : q.y, q.y) + 0.05, z]; };
  const strip = (s0: number, s1: number, d0: number, d1: number): void => {
    const steps = Math.max(1, Math.ceil((s1 - s0) / 2));
    for (let k = 0; k < steps; k++) { const a = s0 + (s1 - s0) * k / steps, b = s0 + (s1 - s0) * (k + 1) / steps; mb.quad(at(a, d0), at(a, d1), at(b, d1), at(b, d0)); }
  };
  const W = roadAt(st, st.startS + (from + to) / 2).hw - 0.5;
  strip(from - BOX_LINE / 2, from + BOX_LINE / 2, -W, W); strip(to - BOX_LINE / 2, to + BOX_LINE / 2, -W, W);
  strip(from, to, -W, -W + BOX_LINE); strip(from, to, W - BOX_LINE, W);
  mb.normal = null;
  return mb.data();
}

/** How high a dome rises over its rim, for its radius. A shallow cap: its skin carries the pressure as tension. */
export const DOME_RISE = 0.32;
const DOME_RINGS = 10, DOME_RIBS = 48;
/** The dome's footing: a wall of concrete from the skirt's foot to this high over the lowest ground at the wall, m;
 *  the frame's members, as wide as this, m; the glass's alpha, what it reflects of the light inside (two faces of
 *  glass reflect about 8% straight on, more at a slant: from memory). All chosen. */
export const DOME_FOOT = 4, DOME_MEMBER = 1.2, DOME_GLASS = 0.1;
const FOOT_COL: Vec3 = [0.52, 0.52, 0.5], FRAME_COL: Vec3 = [0.3, 0.32, 0.35];

/** The shell of a course under a dome, seen from inside, as the user asked on 2026-12-14 (clear, so that the world's
 *  own sky shows through; it was frosted panels, lit evenly): `frame`, what is opaque, a footing of concrete from
 *  under the land to DOME_FOOT over it and on it a frame of rings and ribs; and `glass`, the clear panes between them.
 *  The cap's rim is on the lowest ground at the wall. Every face faces in. */
export function buildDomeMesh(st: Stage): { frame: MeshData; glass: MeshData } | null {
  const d = st.dome; if (!d) return null;
  let low = Infinity;
  for (let j = 0; j < 180; j++) { const a = j / 180 * 2 * Math.PI, y = gridH(st, d.x + Math.cos(a) * d.r, d.z + Math.sin(a) * d.r); if (y === y) low = Math.min(low, y); }
  if (low === Infinity) low = 60;
  const rise = d.r * DOME_RISE, R = (d.r * d.r + rise * rise) / (2 * rise), cy = low - 2 + rise - R, top = Math.asin(d.r / R);
  // the angle from the top of the point of the cap at height y
  const angle = (y: number): number => Math.acos(Math.min(1, (y - cy) / R)), foot = angle(low + DOME_FOOT);
  // the point of the cap at angle th from the top, round by a from +x, `inward` m in from it; and the way in there
  const on = (th: number, a: number, inward = 0): Vec3 => { const r = R - inward; return [d.x + Math.cos(a) * r * Math.sin(th), cy + r * Math.cos(th), d.z + Math.sin(a) * r * Math.sin(th)]; };
  const inOf = (p: Vec3): Vec3 => { const x = d.x - p[0], y = cy - p[1], z = d.z - p[2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const frame = new MeshB(1 << 14), glass = new MeshB(1 << 12);
  // a quad that faces in: wound so, whichever way its corners come
  const quad = (mb: MeshB, a: Vec3, b: Vec3, c: Vec3, e: Vec3, uv: [number, number, number, number] = [0, 0, 1, 1]): void => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!], i = inOf(a);
    if (n[0]! * i[0] + n[1]! * i[1] + n[2]! * i[2] >= 0) mb.quad(a, b, c, e, ...uv); else mb.quad(a, e, c, b, ...uv);
  };
  const ribA = (j: number): number => j / DOME_RIBS * 2 * Math.PI;
  // the footing: straight down from the rim into the land, and up the cap to DOME_FOOT, in panels of concrete
  frame.layer = L.WHITE; frame.layerB = L.WHITE; frame.col = FOOT_COL;
  for (let j = 0; j < DOME_RIBS; j++) {
    const a0 = ribA(j), a1 = ribA(j + 1), r0 = on(top, a0), r1 = on(top, a1);
    quad(frame, [r0[0], low - 40, r0[2]], [r1[0], low - 40, r1[2]], r1, r0);
    quad(frame, r0, r1, on(foot, a1), on(foot, a0));
  }
  // the glass, from the footing to the top in rings between the ribs
  glass.layer = L.WHITE; glass.layerB = L.WHITE; glass.col = [1, 1, 1]; glass.alpha = DOME_GLASS;
  const ringTh = (k: number): number => foot * (1 - k / DOME_RINGS);
  for (let k = 0; k < DOME_RINGS; k++) for (let j = 0; j < DOME_RIBS; j++) {
    const t0 = ringTh(k), t1 = ringTh(k + 1), a0 = ribA(j), a1 = ribA(j + 1);
    if (k === DOME_RINGS - 1) { const p = on(t0, a0), q = on(t0, a1), c = on(0, 0); quad(glass, p, q, c, c); continue; }      // the last to the top: a triangle
    quad(glass, on(t0, a0), on(t0, a1), on(t1, a1), on(t1, a0));
  }
  // the frame, a little inside the glass: a ring at the footing's top and at each ring of glass, and the ribs
  frame.col = FRAME_COL;
  const half = DOME_MEMBER / 2 / R, IN = 0.3;
  for (let k = 0; k < DOME_RINGS; k++) for (let j = 0; j < DOME_RIBS; j++) {
    const t = ringTh(k), a0 = ribA(j), a1 = ribA(j + 1);
    quad(frame, on(t - half, a0, IN), on(t - half, a1, IN), on(t + half, a1, IN), on(t + half, a0, IN));
  }
  for (let j = 0; j < DOME_RIBS; j++) for (let k = 0; k < DOME_RINGS - 1; k++) {
    const a = ribA(j), t0 = ringTh(k), t1 = ringTh(k + 1), s0 = half / Math.max(Math.sin(t0), 1e-3), s1 = half / Math.max(Math.sin(t1), 1e-3);
    quad(frame, on(t0, a - s0, IN), on(t0, a + s0, IN), on(t1, a + s1, IN), on(t1, a - s1, IN));
  }
  return { frame: frame.data(), glass: glass.data() };
}
