// Mesh builder. From Loose Gravel's 02-mesh.js; the code is the same and the types are new. One vertex is 32 bytes:
//   0  pos    3 x f32
//   12 uv     2 x f32
//   20 normal 4 x i8  (normalized)
//   24 colour 4 x u8  (normalized)
//   28 misc   4 x u8  (texture layer A, layer B, blend A->B, wind sway)
// Pure typed arrays: no GL here, so stages can be built in Node too.

import { vadd, vcross, vlen, vnorm, vscale, vsub, type Vec3 } from '../sim/util.ts';

export interface MeshData { verts: Uint8Array; idx: Uint32Array; nv: number; ni: number }
type UV = [u: number, v: number];

export class MeshB {
  cap: number; n = 0;
  buf: ArrayBuffer; f: Float32Array; u: Uint8Array; s: Int8Array;
  icap = 1024; idx = new Uint32Array(this.icap); ni = 0;
  // state used by tri/quad/box
  layer = 0; layerB = 0; blend = 0; sway = 0; col: Vec3 = [1, 1, 1]; alpha = 1; mirror = false;
  /** When set, every triangle gets this normal and not its own. */
  normal: Vec3 | null = null;

  constructor(cap?: number) {
    this.cap = cap || 512;
    this.buf = new ArrayBuffer(this.cap * 32);
    this.f = new Float32Array(this.buf); this.u = new Uint8Array(this.buf); this.s = new Int8Array(this.buf);
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, r: number, g: number, b: number, a: number, la: number, lb: number, bl: number, sw: number): number {
    if (this.n >= this.cap) {
      this.cap *= 2; const nb = new ArrayBuffer(this.cap * 32); new Uint8Array(nb).set(this.u);
      this.buf = nb; this.f = new Float32Array(nb); this.u = new Uint8Array(nb); this.s = new Int8Array(nb);
    }
    const i = this.n++, o = i * 8, p = i * 32, f = this.f, s = this.s, c = this.u;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = u; f[o + 4] = v;
    s[p + 20] = nx * 127; s[p + 21] = ny * 127; s[p + 22] = nz * 127;
    c[p + 24] = r >= 1 ? 255 : r * 255; c[p + 25] = g >= 1 ? 255 : g * 255; c[p + 26] = b >= 1 ? 255 : b * 255; c[p + 27] = a >= 1 ? 255 : a * 255;
    c[p + 28] = la; c[p + 29] = lb; c[p + 30] = bl >= 1 ? 255 : bl * 255; c[p + 31] = sw >= 1 ? 255 : sw * 255;
    return i;
  }
  idx3(a: number, b: number, c: number): void {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const n = new Uint32Array(this.icap); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  // Flat-shaded triangle, counter-clockwise seen from outside. ta..tc are [u, v].
  tri(a: Vec3, b: Vec3, c: Vec3, ta: UV, tb: UV, tc: UV, shade?: number): void {
    if (this.mirror) { a = [-a[0], a[1], a[2]]; const b2: Vec3 = [-c[0], c[1], c[2]]; c = [-b[0], b[1], b[2]]; b = b2; const t = tb; tb = tc; tc = t; }
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (this.normal) { nx = this.normal[0]; ny = this.normal[1]; nz = this.normal[2]; }
    const k = shade == null ? 1 : shade, r = this.col[0] * k, g = this.col[1] * k, bl = this.col[2] * k;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, ta[0], ta[1], r, g, bl, this.alpha, this.layer, this.layerB, this.blend, this.sway);
    this.vert(b[0], b[1], b[2], nx, ny, nz, tb[0], tb[1], r, g, bl, this.alpha, this.layer, this.layerB, this.blend, this.sway);
    this.vert(c[0], c[1], c[2], nx, ny, nz, tc[0], tc[1], r, g, bl, this.alpha, this.layer, this.layerB, this.blend, this.sway);
    this.idx3(i, i + 1, i + 2);
  }
  // Flat quad a, b, c, d counter-clockwise; uv rectangle: a = (u0, v0), b = (u1, v0), c = (u1, v1), d = (u0, v1).
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, u0?: number, v0?: number, u1?: number, v1?: number, shade?: number): void {
    if (u0 == null) { u0 = 0; v0 = 0; u1 = 1; v1 = 1; }
    this.tri(a, b, c, [u0, v0!], [u1!, v0!], [u1!, v1!], shade);
    this.tri(a, c, d, [u0, v0!], [u1!, v1!], [u0, v1!], shade);
  }
  // Axis-aligned box. uv scale: texture repeats every `ts` metres (0 = stretch once over each face).
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ts?: number, skip?: string): void {
    const u = (a: number, b: number): number => ts ? (b - a) / ts : 1, s = skip || '';
    const w = u(x0, x1), h = u(y0, y1), d = u(z0, z1);
    if (!s.includes('f')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, w, h);       // front (-z)
    if (!s.includes('b')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, w, h);       // back (+z)
    if (!s.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 0, 0, d, h);       // right (+x)
    if (!s.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 0, 0, d, h);       // left (-x)
    if (!s.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 0, w, d);       // top
    if (!s.includes('u')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, 0, w, d);       // underside
  }
  // A bar between two points with a square section (roll cage tubes, posts, branches).
  bar(p: Vec3, q: Vec3, w: number, ts?: number): void {
    const d = vnorm(vsub(q, p)), ref: Vec3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const a = vscale(vnorm(vcross(d, ref)), w / 2), b = vscale(vnorm(vcross(d, a)), w / 2);
    const len = vlen(vsub(q, p)), v1 = ts ? len / ts : 1;
    const c = [vadd(vadd(p, a), b), vadd(vsub(p, a), b), vsub(vsub(p, a), b), vsub(vadd(p, a), b)];
    const e = c.map(x => vadd(x, vsub(q, p)));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(c[i]!, c[j]!, e[j]!, e[i]!, 0, 0, 0.25, v1); }
    this.quad(c[3]!, c[2]!, c[1]!, c[0]!, 0, 0, 0.1, 0.1); this.quad(e[0]!, e[1]!, e[2]!, e[3]!, 0, 0, 0.1, 0.1);
  }
  data(): MeshData { return { verts: new Uint8Array(this.buf, 0, this.n * 32), idx: this.idx.subarray(0, this.ni), nv: this.n, ni: this.ni }; }
}
