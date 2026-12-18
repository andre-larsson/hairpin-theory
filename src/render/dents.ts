// The bodywork as the blows left it (physics.ts: Dent, Parts.dents): the body is crushed where each blow landed, as
// deep as the share of the bodywork it took says, its panels folded and their paint scraped. Numbers only, so that
// the tests can hold it; car-view.ts lays it on the body's mesh.
//
// How deep. A car's residual crush grows in a straight line with the speed it hits a barrier at, over a speed below
// which nothing stays bent (Campbell's model: v = b0 + b1 C). M. Batista, "A Note on Linear Force Model in Car Accident
// Reconstruction" (arXiv physics/0511127, 2005), read in its text: b1 = 21.6 s⁻¹ from the average stiffness of NHTSA's
// test 4248 (a BMW 325i into a barrier), and b0 from 2.2 to 4.3 m/s over the classes of CRASH3's defaults (its table).
// The simulation's bodywork takes nothing below 2.5 m/s and BODY_HIT of it for each m/s over that, so a blow that took
// the share k of the bodywork came at 2.5 + k / BODY_HIT m/s, and crushed the body k / (BODY_HIT b1) m: 1.32 m for all
// of it, 0.66 m for the most that one blow takes (half, at 17 m/s or more), 0.3 m at 9 m/s. Into a barrier: a tree or
// a post, narrower, takes the same depth over less of the car. At Gentle a blow hurts as one at half its speed, and is
// drawn so. A landing's share is by its own law (physics.ts: at most 3% a landing), and so its crush is at most 4 cm.
//
// Where. Each blow is a press: the thing the car met, moved into the car along the way it pushed (Dent.n) by the
// crush, from where it first met the body's surface. A tree or a post is a press as wide as itself, standing along the
// world's up then (Dent.a); the ground and a wall are flat. Every point of the body that the press passes is pushed
// ahead of it to where it stops, and the panels round it are drawn in, less the further from it, over a reach that
// grows with the crush (sheet metal pulls on what it is joined to): chosen, as is the core of the narrowest press.
// The blows are pressed one after the other, each on the body as the ones before left it.
//
// The mesh is cut first (subdivide): the body's triangles are up to 3 m long, and a dent needs points to move. Each edge
// is cut into a power of two of pieces no longer than DENT_EDGE, by its own length alone, at points worked out the same
// way from whichever triangle has it, so that two triangles that meet along an edge still meet there when it is bent.

import { BODY_HIT, type Dent } from '../sim/physics.ts';
import type { MeshData } from './mesh.ts';
import { GLASS } from './glass.ts';

/** The longest edge of the cut body, m (chosen: a dent's reach is 0.28 m and more; at 0.1 the four-wheel-drive car's body had 78,000 points, at 0.12 51,000). */
export const DENT_EDGE = 0.12;
/** b1 of Campbell's model, s⁻¹ (Batista 2005: the BMW 325i of NHTSA's test 4248). */
export const CRUSH_B1 = 21.6;
/** The crush of a blow that took all of the bodywork, m: the crush of a blow is its share times this. */
export const CRUSH_PER_SHARE = 1 / (BODY_HIT * CRUSH_B1);
/** A press's core, where it pushes the whole crush: half its width, and at least this, m; and the reach round it over
 *  which the panels are drawn in, m, from REACH at no crush, more by REACH_K of the crush. All chosen. */
export const CORE = 0.08, REACH = 0.2, REACH_K = 0.8;
/** The folds: what was pushed by M m moves by up to FOLD_K M more, by a noise as long as FOLD m. Chosen. */
export const FOLD = 0.14, FOLD_K = 0.3;
/** The paint scraped: toward SCRAPED by how far a point was pushed, all of it from SCRAPE_FULL m (chosen: the grey of
 *  bare steel and primer in shade). */
export const SCRAPED: readonly [number, number, number] = [0.36, 0.36, 0.37];
export const SCRAPE_FULL = 0.12;

// ---- cutting the mesh ----

/** The mesh with every edge cut to `most` m or less (see the header): each triangle is cut in two through the middle
 *  of its longest edge, and each half so, until no edge is longer. An edge is cut only while it is longer than `most`
 *  and always at its middle, which is the same reckoned from either end, so the points on an edge that two triangles
 *  share are the same from both. Every vertex its own, as the body's are (flat faces). */
export function subdivide(d: MeshData, most = DENT_EDGE): MeshData {
  const f = new Float32Array(d.verts.buffer, d.verts.byteOffset, d.nv * 8), src = d.verts, sb = new Int8Array(d.verts.buffer, d.verts.byteOffset, d.nv * 32);
  const outF: number[] = [], outB: number[] = [];      // per vertex: x y z u v, then nx ny nz, r g b a, misc 4
  // a point: where it is (each a 32-bit float, as the mesh keeps it) and its weights of the triangle's three corners
  type Pt = [x: number, y: number, z: number, wa: number, wb: number, wc: number];
  const len = (p: Pt, q: Pt): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const mid = (p: Pt, q: Pt): Pt => [Math.fround((p[0] + q[0]) / 2), Math.fround((p[1] + q[1]) / 2), Math.fround((p[2] + q[2]) / 2), (p[3] + q[3]) / 2, (p[4] + q[4]) / 2, (p[5] + q[5]) / 2];
  for (let t = 0; t < d.ni; t += 3) {
    const A = d.idx[t]!, B = d.idx[t + 1]!, C = d.idx[t + 2]!;
    const corner = (v: number, k: number): Pt => [f[v * 8]!, f[v * 8 + 1]!, f[v * 8 + 2]!, k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0];
    const put = (p: Pt): void => {
      const wa = p[3], wb = p[4], wc = p[5], mix = (o: number, s: Int8Array | Uint8Array): number => s[A * 32 + o]! * wa + s[B * 32 + o]! * wb + s[C * 32 + o]! * wc;
      outF.push(p[0], p[1], p[2], f[A * 8 + 3]! * wa + f[B * 8 + 3]! * wb + f[C * 8 + 3]! * wc, f[A * 8 + 4]! * wa + f[B * 8 + 4]! * wb + f[C * 8 + 4]! * wc);
      let nx = mix(20, sb), ny = mix(21, sb), nz = mix(22, sb); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      outB.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0,
        Math.round(mix(24, src)), Math.round(mix(25, src)), Math.round(mix(26, src)), Math.round(mix(27, src)),
        src[A * 32 + 28]!, src[A * 32 + 29]!, src[A * 32 + 30]!, src[A * 32 + 31]!);
    };
    const todo: [Pt, Pt, Pt][] = [[corner(A, 0), corner(B, 1), corner(C, 2)]];
    for (let tri = todo.pop(); tri; tri = todo.pop()) {
      const [p, q, r] = tri, lpq = len(p, q), lqr = len(q, r), lrp = len(r, p), most3 = Math.max(lpq, lqr, lrp);
      if (most3 <= most) { put(p); put(q); put(r); continue; }
      // the halves keep the way round of the whole
      if (lpq === most3) { const m = mid(p, q); todo.push([p, m, r], [m, q, r]); }
      else if (lqr === most3) { const m = mid(q, r); todo.push([q, m, p], [m, r, p]); }
      else { const m = mid(r, p); todo.push([r, m, q], [m, p, q]); }
    }
  }
  const nv = outF.length / 5, verts = new Uint8Array(nv * 32), vf = new Float32Array(verts.buffer), vs = new Int8Array(verts.buffer);
  for (let v = 0; v < nv; v++) {
    for (let c = 0; c < 5; c++) vf[v * 8 + c] = outF[v * 5 + c]!;
    for (let c = 0; c < 3; c++) vs[v * 32 + 20 + c] = outB[v * 12 + c]!;
    for (let c = 0; c < 8; c++) verts[v * 32 + 24 + c] = outB[v * 12 + 4 + c]!;
  }
  const idx = new Uint32Array(nv);
  for (let v = 0; v < nv; v++) idx[v] = v;
  return { verts, idx, nv, ni: nv };
}

// ---- the crush ----

/** One blow as a press on the body: its point and its way in, across it, its depth from where it first met the body
 *  (s0, along n from the point), its core and its reach; flat for the ground and a wall. */
export interface Press { px: number; py: number; pz: number; nx: number; ny: number; nz: number; tx: number; ty: number; tz: number; s0: number; crush: number; core: number; reach: number; flat: boolean }

/** How far a press pushes a point `l` m across it (from its middle), from where it first met the body. */
export function pressDepth(p: Press, l: number): number {
  if (p.flat || l <= p.core) return p.crush;
  if (l >= p.reach) return 0;
  const x = (l - p.core) / (p.reach - p.core);
  return p.crush * (1 - x * x * (3 - 2 * x));
}

/** Presses each blow into `pos` (x y z for each point; changed in place), in turn, and returns the presses, each
 *  as it was met on the body as the ones before had left it, so that another mesh on the car (its lamps' glow) is
 *  pressed by the same (pressWith). A blow that finds no point of the body under it is left out. */
export function crush(pos: Float32Array, dents: readonly Dent[]): Press[] {
  const out: Press[] = [], n = pos.length / 3;
  for (const d of dents) {
    const depth = d.share * CRUSH_PER_SHARE;
    if (!(depth > 0)) continue;
    const flat = !(d.wide < Infinity);
    // across the press: n × a, level in the world; any way square to n if n is along a
    let tx = d.ny * d.az - d.nz * d.ay, ty = d.nz * d.ax - d.nx * d.az, tz = d.nx * d.ay - d.ny * d.ax, tl = Math.hypot(tx, ty, tz);
    if (tl < 1e-6) { tx = -d.nz; ty = 0; tz = d.nx; tl = Math.hypot(tx, tz); if (tl < 1e-6) { tx = 1; tz = 0; tl = 1; } }
    tx /= tl; ty /= tl; tz /= tl;
    const core = Math.max(CORE, d.wide / 2), press: Press = {
      px: d.x, py: d.y, pz: d.z, nx: d.nx, ny: d.ny, nz: d.nz, tx, ty, tz, s0: Infinity, crush: depth, core, reach: core + REACH + REACH_K * depth, flat,
    };
    // where the press first meets the body: the point under its core that is furthest out along the way it pushes
    for (let v = 0; v < n; v++) {
      const x = pos[v * 3]! - d.x, y = pos[v * 3 + 1]! - d.y, z = pos[v * 3 + 2]! - d.z;
      if (!flat && Math.abs(x * tx + y * ty + z * tz) > core) continue;
      const s = x * d.nx + y * d.ny + z * d.nz;
      if (s < press.s0) press.s0 = s;
    }
    if (press.s0 === Infinity) continue;
    pressWith(pos, [press]);
    out.push(press);
  }
  return out;
}

/** Presses `pos` by presses that crush found, in their order. */
export function pressWith(pos: Float32Array, presses: readonly Press[]): void {
  const n = pos.length / 3;
  for (const p of presses) for (let v = 0; v < n; v++) {
    const x = pos[v * 3]! - p.px, y = pos[v * 3 + 1]! - p.py, z = pos[v * 3 + 2]! - p.pz;
    const D = pressDepth(p, Math.abs(x * p.tx + y * p.ty + z * p.tz));
    if (D <= 0) continue;
    const push = p.s0 + D - (x * p.nx + y * p.ny + z * p.nz);
    if (push > 0) { pos[v * 3] = x + p.px + p.nx * push; pos[v * 3 + 1] = y + p.py + p.ny * push; pos[v * 3 + 2] = z + p.pz + p.nz * push; }
  }
}

/** A value noise in 0..1, smooth over cells of 1, the same for the same point. */
function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const h = (a: number, b: number, c: number): number => {
    let k = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647) ^ Math.imul(seed, 144665);
    k = Math.imul(k ^ (k >>> 13), 1274126177); k ^= k >>> 16;
    return (k >>> 0) / 4294967296;
  };
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(l(l(h(ix, iy, iz), h(ix + 1, iy, iz), sx), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), sx), sy),
    l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), sx), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), sx), sy), sz);
}

/** Folds what was pushed: each point that moved from `base` to `pos` by M moves on by up to FOLD_K M, by a noise of
 *  where it was (so points that were one stay one). Returns how far each point moved in all, m. */
export function fold(base: Float32Array, pos: Float32Array): Float32Array {
  const n = base.length / 3, moved = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    const bx = base[v * 3]!, by = base[v * 3 + 1]!, bz = base[v * 3 + 2]!;
    const M = Math.hypot(pos[v * 3]! - bx, pos[v * 3 + 1]! - by, pos[v * 3 + 2]! - bz);
    if (M < 1e-5) continue;
    const k = M * FOLD_K * 2, x = bx / FOLD, y = by / FOLD, z = bz / FOLD;
    pos[v * 3] = pos[v * 3]! + k * (noise3(x, y, z, 1) - 0.5); pos[v * 3 + 1] = pos[v * 3 + 1]! + k * (noise3(x, y, z, 2) - 0.5); pos[v * 3 + 2] = pos[v * 3 + 2]! + k * (noise3(x, y, z, 3) - 0.5);
    moved[v] = Math.hypot(pos[v * 3]! - bx, pos[v * 3 + 1]! - by, pos[v * 3 + 2]! - bz);
  }
  return moved;
}

/** The faces of a mesh whose every three points are a triangle (subdivide's) after it was pressed: each face that
 *  moved gets the normal of where its points are now (its own, if it has no area left), and each point the paint of
 *  `col` scraped by how far it moved (SCRAPED, SCRAPE_FULL), by a noise so that the scrapes are patchy. A face that did
 *  not move keeps its normal and its paint. */
export function dress(pos: Float32Array, moved: Float32Array, baseNrm: Int8Array, baseCol: Uint8Array, nrm: Int8Array, col: Uint8Array): void {
  nrm.set(baseNrm); col.set(baseCol);
  for (let t = 0; t < moved.length; t += 3) {
    if (!(moved[t]! > 0 || moved[t + 1]! > 0 || moved[t + 2]! > 0)) continue;
    const a = t * 3, b = a + 3, c = a + 6;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-12) { nx /= l; ny /= l; nz /= l; for (let k = t; k < t + 3; k++) { nrm[k * 3] = Math.round(nx * 127); nrm[k * 3 + 1] = Math.round(ny * 127); nrm[k * 3 + 2] = Math.round(nz * 127); } }
    for (let k = t; k < t + 3; k++) {
      const m = moved[k]!;
      if (!(m > 0)) continue;
      const s = Math.min(1, m / SCRAPE_FULL) * (0.55 + 0.45 * noise3(pos[k * 3]! / 0.07, pos[k * 3 + 1]! / 0.07, pos[k * 3 + 2]! / 0.07, 4));
      for (let c2 = 0; c2 < 3; c2++) col[k * 4 + c2] = Math.round(baseCol[k * 4 + c2]! + (SCRAPED[c2]! * 255 - baseCol[k * 4 + c2]!) * s);
    }
  }
}

// ---- a flat tyre ----

/** A flat tyre (physics.ts: Parts.flat) is drawn on its rim: the wheel at its own size, its tread flattened where it
 *  meets the ground, FLAT_DROP below where a whole one would (the corner sits that much lower), and its sidewalls
 *  bulging out there by up to FLAT_BULGE m, over the FLAT_ZONE m above the ground. Until 2026-12-18 the whole wheel was
 *  drawn smaller, which read as a small wheel and not a flat one. A flat wheel is drawn with FLAT_SEGMENTS faces round
 *  it, so that the flat stays smooth as the wheel turns through it. Chosen, as is the bulge. */
export const FLAT_SEGMENTS = 40, FLAT_BULGE = 0.035, FLAT_ZONE = 0.07;

/** The points of a wheel's mesh (x y z each; its axle along x, from its hub), turned by `angle` as car-view turns it
 *  (about x, by −angle), flattened below the hub at `R − drop` and bulged out to the sides over FLAT_ZONE above that,
 *  and given back in the wheel's own frame, as the mesh keeps them: into `out`. `wide`: the tyre's half width. */
export function flatten(base: Float32Array, angle: number, R: number, drop: number, wide: number, out: Float32Array): void {
  const c = Math.cos(angle), s = Math.sin(angle), floor = -(R - drop);
  for (let v = 0; v < base.length; v += 3) {
    const x = base[v]!, y = base[v + 1]!, z = base[v + 2]!;
    // as the wheel stands now: y down toward the ground
    let yh = y * c + z * s;
    const zh = -y * s + z * c, low = Math.min(1, Math.max(0, (floor + FLAT_ZONE - yh) / FLAT_ZONE));
    if (yh < floor) yh = floor;
    out[v] = x + Math.sign(x) * FLAT_BULGE * low * Math.min(1, Math.abs(x) / wide);
    out[v + 1] = yh * c - zh * s; out[v + 2] = yh * s + zh * c;
  }
}

// ---- the windscreen's cracks ----

/** A laminated screen does not shatter: it cracks in stars and stays in place. It cracks where the body is bent
 *  enough to twist its frame, or where it is struck: a blow ahead of the centre of mass that crushed the body
 *  CRACK_CRUSH m or more (a tree at 9.0 m/s, 32 km/h) cracks it low down, toward the blow's side, as the frame twists
 *  at the screen's foot; a blow that pushed the car down from above (as a roll lands on the roof) cracks it at its top.
 *  Each such blow is a star, of rays that wander as they run out from it, from STAR_RAYS[0] to STAR_RAYS[1] of them as
 *  the crush grows, as long as STAR_REACH says, and rings across them; MOST_STARS at most. All chosen. */
export const CRACK_CRUSH = 0.3, STAR_RAYS: readonly [number, number] = [5, 11], MOST_STARS = 4;
/** A star's reach, m, from a front blow's crush or a blow from above's share. Chosen. */
export const starReach = (crush: number, above: boolean): number => above ? 0.25 + 3 * crush : Math.min(0.55, 0.15 + 0.8 * (crush - CRACK_CRUSH));

/** The cracks that the blows leave in the screen, as lines on it: x across and w up the glass from the middle of its
 *  foot (glass.ts: onScreen), four numbers a line, within the glass. The same blows give the same lines. */
export function cracks(dents: readonly Dent[]): number[] {
  const out: number[] = [];
  let stars = 0;
  for (const [i, d] of dents.entries()) {
    if (stars >= MOST_STARS) break;
    const crush = d.share * CRUSH_PER_SHARE, above = d.ny < -0.5, front = d.z < 0 && crush >= CRACK_CRUSH;
    if (!above && !front) continue;
    stars++;
    // a stream of numbers of its own, from the blow
    let seed = (Math.imul(i + 1, 2654435761) ^ Math.imul(Math.round(d.x * 1000), 40503) ^ Math.imul(Math.round(d.share * 1e6), 97)) >>> 0;
    const r = (): number => { seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0; seed ^= seed >>> 13; return (seed >>> 0) / 4294967296; };
    const reach = starReach(above ? d.share : crush, above), rays = Math.round(STAR_RAYS[0] + (STAR_RAYS[1] - STAR_RAYS[0]) * Math.min(1, reach / 0.5));
    const span = GLASS.top - GLASS.foot, cw = above ? GLASS.top - 0.08 - 0.08 * r() : GLASS.foot + 0.06 + 0.12 * r();
    const cx = Math.max(-0.5, Math.min(0.5, d.x * 0.6 + (r() - 0.5) * 0.2));
    const inGlass = (x: number, w: number): boolean => w > GLASS.foot && w < GLASS.foot + span && Math.abs(x) < GLASS.half(w);
    const ends: [number, number][][] = [];
    for (let k = 0; k < rays; k++) {
      let a = (k + 0.3 * r()) / rays * 2 * Math.PI, x = cx, w = cw, run = 0;
      const far = reach * (0.45 + 0.55 * r()), pts: [number, number][] = [[x, w]];
      while (run < far) {
        const step = 0.015 + 0.03 * r();
        a += (r() - 0.5) * 0.5;
        const nx = x + Math.cos(a) * step, nw = w + Math.sin(a) * step;
        if (!inGlass(nx, nw)) break;
        out.push(x, w, nx, nw);
        x = nx; w = nw; run += step; pts.push([x, w]);
      }
      ends.push(pts);
    }
    // rings: across from each ray to the next, at a share of the reach
    for (const ring of reach > 0.3 ? [0.16, 0.38] : [0.22]) {
      for (let k = 0; k < rays; k++) {
        const a = ends[k]!, b = ends[(k + 1) % rays]!, at = (pts: [number, number][]): [number, number] | null => {
          let run = 0;
          for (let j = 1; j < pts.length; j++) { run += Math.hypot(pts[j]![0] - pts[j - 1]![0], pts[j]![1] - pts[j - 1]![1]); if (run >= ring * reach) return pts[j]!; }
          return null;
        };
        const p = at(a), q = at(b);
        if (p && q && r() < 0.6) out.push(p[0], p[1], q[0], q[1]);
      }
    }
  }
  return out;
}

