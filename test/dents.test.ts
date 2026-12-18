// The blows on the bodywork (physics.ts: Dent) and the body crushed by them (render/dents.ts): where a blow is kept and
// with what share, the crush by Campbell's line, the mesh cut so that it does not tear, and each press's shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { MOST_DENTS, carStep, withDent, type Car, type Dent } from '../src/sim/physics.ts';
import type { Stage } from '../src/sim/stage.ts';
import { CRACK_CRUSH, MOST_STARS, cracks, CRUSH_PER_SHARE, FLAT_BULGE, FLAT_SEGMENTS, FLAT_ZONE, REACH, REACH_K, CORE, SCRAPED, crush, dress, flatten, fold, pressDepth, pressWith, subdivide } from '../src/render/dents.ts';
import { buildWheel, tyreHalf } from '../src/render/car-body.ts';
import { GLASS } from '../src/render/glass.ts';
import { COOLANT_MASS, FLASH, FUME_PUFF, SMOKE_RATE, STEAM, STEAM_FADE, createDust, dustAir, raiseFumes, smokeRate, steamRate, stepDust } from '../src/render/dust.ts';
import { ELECTRIC, RALLY_CAR } from '../src/sim/vehicle.ts';
import { FLAT_DROP } from '../src/sim/physics.ts';
import { MeshB, type MeshData } from '../src/render/mesh.ts';
import { makePad, padCar, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };

/** The pad with one post of radius 0.15 m on it, `ahead` m in front of a settled car and `aside` m to its right. */
function withPost(ahead: number, aside: number): { pad: Stage; c: Car } {
  const pad = makePad('tarmac'), c = padCar(pad, RALLY_CAR, EARTH);
  c.hold = true; for (let i = 0; i < 480; i++) step(c, NOTHING, RAW, H); c.hold = false;
  const ob = pad.obst, x = c.pos[0] + c.fwd[0] * ahead + c.right[0] * aside, z = c.pos[2] + c.fwd[2] * ahead + c.right[2] * aside;
  ob.list.push(x, z, 0.15); ob.w = 1 << 20;
  ob.map.set(Math.floor(x / ob.cell) + Math.floor(z / ob.cell) * ob.w, [0]);
  return { pad, c };
}
/** Drives at `v` into the post for two seconds; the first hit that hurt the car, as its event says. */
function into(ahead: number, aside: number, v: number): { c: Car; hits: { v: number; dent?: Dent }[] } {
  const { c } = withPost(ahead, aside), hits: { v: number; dent?: Dent }[] = [];
  c.vel = [c.fwd[0] * v, c.fwd[1] * v, c.fwd[2] * v]; c.speed = Math.abs(v); c.speedF = v;
  for (const w of c.wheel) w.omega = v / c.spec.R;
  for (let i = 0; i < 2 / H; i++) {
    carStep(c, NOTHING, H, RAW);
    for (const e of c.events) if (e.type === 'hit' && !e.ground) hits.push(e.dent ? { v: e.v, dent: e.dent } : { v: e.v });
    c.events.length = 0;
  }
  return { c, hits };
}

test('a blow that hurts the bodywork is kept where it landed, the way it pushed, with the share it took', () => {
  // softly: no blow is kept
  assert.equal(into(4, 0, 2).c.parts.dents.length, 0);
  // on the nose at 9 m/s: one blow, at the nose, pushing back into the car, by a post of 0.15 m standing up, with the
  // share (v − 2.5) × 3.5%, and the same blow in the hit's event
  const nose = into(4, 0, 9), d = nose.c.parts.dents[0]!;
  assert.equal(nose.c.parts.dents.length, 1);
  assert.equal(nose.hits.find(h => h.dent)!.dent, d);
  const v = nose.hits.find(h => h.dent)!.v;
  assert.ok(Math.abs(d.share - (v - 2.5) * 0.035) < 1e-12, `share ${d.share} at ${v} m/s`);
  assert.ok(d.z < -nose.c.spec.a, `at the nose: z ${d.z}`); assert.ok(Math.abs(d.x) < 0.1, `in the middle: x ${d.x}`);
  assert.ok(d.nz > 0.95, `pushed back: n ${d.nx} ${d.ny} ${d.nz}`); assert.ok(Math.abs(Math.hypot(d.nx, d.ny, d.nz) - 1) < 1e-9);
  assert.ok(d.ay > 0.99, `the post stands up: a ${d.ax} ${d.ay} ${d.az}`); assert.equal(d.wide, 0.15);
  // on the front-right corner: to the right, pushed to the left
  const side = into(4, 0.82, 16), e = side.c.parts.dents[0]!;
  assert.ok(e.x > 0.3 && e.nx < -0.3, `x ${e.x}, n ${e.nx}`);
});

test('the blows kept are at most MOST_DENTS: a new one takes the place of the least, if it is more', () => {
  const blow = (share: number): Dent => ({ x: 0, y: 0, z: -2, nx: 0, ny: 0, nz: 1, ax: 0, ay: 1, az: 0, wide: 0.2, share });
  let list: readonly Dent[] = [];
  for (let i = 0; i < MOST_DENTS; i++) list = withDent(list, blow(0.1 + i / 1000));
  const was = list;
  assert.equal(list.length, MOST_DENTS);
  list = withDent(list, blow(0.05));
  assert.equal(list, was, 'less than the least: the same list');
  list = withDent(list, blow(0.4));
  assert.equal(list.length, MOST_DENTS); assert.notEqual(list, was); assert.equal(was.length, MOST_DENTS, 'the old list is not changed');
  assert.equal(list[list.length - 1]!.share, 0.4); assert.ok(!list.some(x => x.share === 0.1), 'the least is gone');
});

test('the crush of a blow is Campbell\'s line: (v − 2.5 m/s) / 21.6 s⁻¹, b1 of a BMW 325i (Batista 2005)', () => {
  for (const v of [3, 9, 15.2, 16.7]) assert.ok(Math.abs((v - 2.5) * 0.035 * CRUSH_PER_SHARE - (v - 2.5) / 21.6) < 1e-12, `${v} m/s`);
  // one blow takes at most half the bodywork: a crush of 0.66 m, as at 16.8 m/s
  assert.ok(Math.abs(0.5 * CRUSH_PER_SHARE - (0.5 / 0.035) / 21.6) < 1e-12 && Math.abs(0.5 * CRUSH_PER_SHARE - 0.661) < 1e-3);
});

/** A closed box the size of a car's body: x ±0.9, y −0.5 to 0.8, z −2 (the nose) to 2. */
function body(): MeshData { const mb = new MeshB(); mb.col = [0.8, 0.9, 0.3]; mb.box(-0.9, -0.5, -2, 0.9, 0.8, 2); return mb.data(); }
const positions = (d: MeshData): Float32Array => {
  const f = new Float32Array(d.verts.buffer, d.verts.byteOffset, d.nv * 8), p = new Float32Array(d.nv * 3);
  for (let v = 0; v < d.nv; v++) { p[v * 3] = f[v * 8]!; p[v * 3 + 1] = f[v * 8 + 1]!; p[v * 3 + 2] = f[v * 8 + 2]!; }
  return p;
};
/** How many times each edge (its two ends, either way round) is an edge of a triangle. */
function edges(p: Float32Array, ni: number): Map<string, number> {
  const key = (v: number): string => `${p[v * 3]},${p[v * 3 + 1]},${p[v * 3 + 2]}`, m = new Map<string, number>();
  for (let t = 0; t < ni; t += 3) for (let e = 0; e < 3; e++) {
    const a = key(t + e), b = key(t + (e + 1) % 3), k = a < b ? a + '|' + b : b + '|' + a;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}
const area = (p: Float32Array): number => {
  let s = 0;
  for (let t = 0; t < p.length; t += 9) {
    const ux = p[t + 3]! - p[t]!, uy = p[t + 4]! - p[t + 1]!, uz = p[t + 5]! - p[t + 2]!, vx = p[t + 6]! - p[t]!, vy = p[t + 7]! - p[t + 1]!, vz = p[t + 8]! - p[t + 2]!;
    s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return s;
};

test('the body is cut to edges of DENT_EDGE or less, its surface and paint kept, and it stays closed', () => {
  const d = body(), cut = subdivide(d, 0.12), p = positions(cut);
  assert.ok(cut.nv > 50 * d.nv, `${d.nv} points to ${cut.nv}`);
  for (let t = 0; t < cut.nv; t += 3) for (let e = 0; e < 3; e++) {
    const a = t + e, b = t + (e + 1) % 3;
    assert.ok(Math.hypot(p[a * 3]! - p[b * 3]!, p[a * 3 + 1]! - p[b * 3 + 1]!, p[a * 3 + 2]! - p[b * 3 + 2]!) <= 0.12 + 1e-6);
  }
  // the box's surface: 2 (1.8 × 1.3 + 1.8 × 4 + 1.3 × 4)
  assert.ok(Math.abs(area(p) - 2 * (1.8 * 1.3 + 1.8 * 4 + 1.3 * 4)) < 1e-4, `area ${area(p)}`);
  // closed: every edge is two triangles' (a point of one triangle's edge in the middle of another's would leave it
  // once on each side)
  for (const [k, n] of edges(p, cut.ni)) assert.equal(n, 2, k);
  // each face keeps its paint and its normal
  const paint = [...d.verts.subarray(24, 28)];
  for (let v = 0; v < cut.nv; v++) assert.deepEqual([...cut.verts.subarray(v * 32 + 24, v * 32 + 28)], paint);
});

/** The cut box, pressed by `dents`, and folded: where its points were, and are. */
function pressed(dents: Dent[], doFold = false): { base: Float32Array; pos: Float32Array; ni: number } {
  const cut = subdivide(body(), 0.12), base = positions(cut), pos = base.slice();
  crush(pos, dents);
  if (doFold) fold(base, pos);
  return { base, pos, ni: cut.ni };
}
const wall = (share: number): Dent => ({ x: 0, y: 0, z: -2.2, nx: 0, ny: 0, nz: 1, ax: 0, ay: 1, az: 0, wide: Infinity, share });

test('a flat press (a wall) pushes the nose back by the crush, flat, and nothing behind where it stops', () => {
  const share = 0.3, C = share * CRUSH_PER_SHARE, { base, pos } = pressed([wall(share)]);
  for (let v = 0; v < base.length / 3; v++) {
    const z0 = base[v * 3 + 2]!, z = pos[v * 3 + 2]!;
    if (z0 < -2 + C) assert.ok(Math.abs(z - (-2 + C)) < 1e-5, `a point at z ${z0} is at ${z}`);
    else assert.equal(z, z0);
    assert.equal(pos[v * 3], base[v * 3]); assert.equal(pos[v * 3 + 1], base[v * 3 + 1]);      // straight back
  }
  // two such blows in turn push it back by both
  const two = pressed([wall(0.2), wall(0.1)]);
  for (let v = 0; v < two.base.length / 3; v++) if (two.base[v * 3 + 2]! === -2) assert.ok(Math.abs(two.pos[v * 3 + 2]! - (-2 + 0.3 * CRUSH_PER_SHARE)) < 1e-5);
});

test('a post presses its whole crush within its core, less across its reach by a smooth step, and none past it', () => {
  const share = 0.4, C = share * CRUSH_PER_SHARE, post: Dent = { x: 0.3, y: 0, z: -2.2, nx: 0, ny: 0, nz: 1, ax: 0, ay: 1, az: 0, wide: 0.15, share };
  const cut = subdivide(body(), 0.12), base = positions(cut), pos = base.slice(), [p] = crush(pos, [post]);
  assert.ok(p && p.s0 > 0.19 && p.s0 < 0.21, 'it first meets the nose, 0.2 m on');
  const core = Math.max(CORE, 0.15 / 2), reach = core + REACH + REACH_K * C;
  assert.equal(p.core, core); assert.ok(Math.abs(p.reach - reach) < 1e-12);
  for (let v = 0; v < base.length / 3; v++) {
    if (base[v * 3 + 2]! !== -2) continue;      // the nose
    const l = Math.abs(base[v * 3]! - 0.3), x = Math.min(1, Math.max(0, (l - core) / (reach - core)));
    const want = l <= core ? C : C * (1 - x * x * (3 - 2 * x));
    assert.ok(Math.abs(pos[v * 3 + 2]! - (-2 + want)) < 1e-5, `across ${l}: back ${pos[v * 3 + 2]! + 2}, not ${want}`);
    assert.equal(pressDepth(p, l) <= C, true);
  }
});

test('a pressed and folded body is still closed, and its lamps\' glow is pressed with it', () => {
  const dents: Dent[] = [wall(0.15), { x: 0.9, y: 0, z: 0.5, nx: -1, ny: 0, nz: 0, ax: 0, ay: 1, az: 0, wide: 0.2, share: 0.5 }, { x: 0, y: -0.6, z: 1.8, nx: 0, ny: 1, nz: 0, ax: 0, ay: 1, az: 0, wide: Infinity, share: 0.03 }];
  const { base, pos, ni } = pressed(dents, true);
  for (const [k, n] of edges(pos, ni)) assert.equal(n, 2, k);
  assert.ok(pos.some((x, i) => x !== base[i]), 'it moved');
  // a point pressed alone by the same presses goes where the body's point at the same place went (before the folds)
  const p2 = base.slice(), presses = crush(p2, dents), glow = base.slice(0, 300);
  pressWith(glow, presses);
  for (let i = 0; i < 300; i++) assert.equal(glow[i], p2[i]);
});

test('a face that moved takes the normal of where it is and paint scraped toward bare metal; one that did not keeps its own', () => {
  const cut = subdivide(body(), 0.12), base = positions(cut), pos = base.slice();
  crush(pos, [wall(0.2)]);
  const moved = fold(base, pos), n = cut.nv, sb = new Int8Array(cut.verts.buffer), baseNrm = new Int8Array(n * 3), baseCol = new Uint8Array(n * 4);
  for (let v = 0; v < n; v++) { for (let c = 0; c < 3; c++) baseNrm[v * 3 + c] = sb[v * 32 + 20 + c]!; for (let c = 0; c < 4; c++) baseCol[v * 4 + c] = cut.verts[v * 32 + 24 + c]!; }
  const nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4);
  dress(pos, moved, baseNrm, baseCol, nrm, col);
  let still = 0, bent = 0;
  for (let t = 0; t < n; t += 3) {
    const any = moved[t]! > 0 || moved[t + 1]! > 0 || moved[t + 2]! > 0;
    if (!any) { still++; for (let k = t * 3; k < t * 3 + 9; k++) assert.equal(nrm[k], baseNrm[k]); for (let k = t * 4; k < t * 4 + 12; k++) assert.equal(col[k], baseCol[k]); continue; }
    bent++;
    const a = t * 3, ux = pos[a + 3]! - pos[a]!, uy = pos[a + 4]! - pos[a + 1]!, uz = pos[a + 5]! - pos[a + 2]!, vx = pos[a + 6]! - pos[a]!, vy = pos[a + 7]! - pos[a + 1]!, vz = pos[a + 8]! - pos[a + 2]!;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, l = Math.hypot(cx, cy, cz);
    if (l > 1e-9) assert.ok(Math.abs(nrm[a]! - Math.round(cx / l * 127)) <= 0 && Math.abs(nrm[a + 2]! - Math.round(cz / l * 127)) <= 0);
    for (let k = t; k < t + 3; k++) for (let c = 0; c < 3; c++) {
      const lo = Math.min(baseCol[k * 4 + c]!, SCRAPED[c]! * 255) - 1, hi = Math.max(baseCol[k * 4 + c]!, SCRAPED[c]! * 255) + 1;
      assert.ok(col[k * 4 + c]! >= lo && col[k * 4 + c]! <= hi);
    }
  }
  assert.ok(still > 0 && bent > 0);
});

test('a flat tyre is flat where it meets the ground, R − FLAT_DROP below its hub, bulging there, and round above', () => {
  const R = RALLY_CAR.R, wide = tyreHalf(RALLY_CAR), d = buildWheel(RALLY_CAR, 'rubber', FLAT_SEGMENTS), base = positions(d), out = new Float32Array(base.length), floor = -(R - FLAT_DROP);
  for (const angle of [0, 0.4, 2.5, -7]) {
    flatten(base, angle, R, FLAT_DROP, wide, out);
    const c = Math.cos(angle), s = Math.sin(angle);
    let lowest = Infinity, patch = [Infinity, -Infinity];
    for (let v = 0; v < base.length; v += 3) {
      // as the wheel stands: the mesh turned by −angle about its axle
      const yb = base[v + 1]! * c + base[v + 2]! * s, y = out[v + 1]! * c + out[v + 2]! * s, z = -out[v + 1]! * s + out[v + 2]! * c, zb = -base[v + 1]! * s + base[v + 2]! * c;
      lowest = Math.min(lowest, y);
      assert.ok(Math.abs(z - zb) < 1e-6, 'along the ground, it stays where it was');
      if (yb >= floor + FLAT_ZONE) { assert.ok(Math.abs(out[v]! - base[v]!) < 1e-9 && Math.abs(y - yb) < 1e-6, 'above the flat, as it was'); continue; }
      assert.ok(Math.abs(y - Math.max(floor, yb)) < 1e-6, `at ${yb}: ${y}`);
      // the bulge: out by FLAT_BULGE at the ground, less up to FLAT_ZONE over it, by the point's share of the half width
      const k = Math.min(1, (floor + FLAT_ZONE - yb) / FLAT_ZONE);
      assert.ok(Math.abs(out[v]! - (base[v]! + Math.sign(base[v]!) * FLAT_BULGE * k * Math.min(1, Math.abs(base[v]!) / wide))) < 1e-6);
      if (Math.abs(y - floor) < 1e-6) { patch[0] = Math.min(patch[0]!, z); patch[1] = Math.max(patch[1]!, z); }
    }
    assert.ok(Math.abs(lowest - floor) < 1e-6, `the lowest point ${lowest}, the ground ${floor}`);
    // the flat on the ground is as long as the chord at R − FLAT_DROP below the hub, to a face of the wheel
    const chord = 2 * Math.sqrt(R * R - floor * floor), face = 2 * Math.PI * R / FLAT_SEGMENTS;
    assert.ok(patch[1]! - patch[0]! <= chord + 1e-6 && patch[1]! - patch[0]! >= chord - 2 * face, `the flat ${patch[1]! - patch[0]!}, the chord ${chord}`);
  }
});

test('the screen cracks for a front blow that crushed CRACK_CRUSH m or more and for one from above, within its glass, the same each time', () => {
  const front = (share: number, z = -2): Dent => ({ x: 0.4, y: -0.1, z, nx: 0, ny: 0, nz: 1, ax: 0, ay: 1, az: 0, wide: 0.2, share });
  const roof: Dent = { x: 0, y: 0.8, z: -0.3, nx: 0, ny: -1, nz: 0, ax: 0, ay: 1, az: 0, wide: Infinity, share: 0.01 };
  const at = CRACK_CRUSH / CRUSH_PER_SHARE;
  assert.equal(cracks([front(at * 0.99)]).length, 0, 'a blow just short of it');
  assert.equal(cracks([front(0.45, 2)]).length, 0, 'a blow behind');
  const one = cracks([front(0.45)]), again = cracks([front(0.45)]);
  assert.ok(one.length > 40); assert.deepEqual(one, again);
  // low on the screen, on the blow's side
  let sx = 0, sw = 0;
  for (let i = 0; i < one.length; i += 4) {
    for (const [x, w] of [[one[i]!, one[i + 1]!], [one[i + 2]!, one[i + 3]!]] as const) {
      assert.ok(w >= GLASS.foot && w <= GLASS.top && Math.abs(x) <= GLASS.half(w) + 1e-9, `${x} ${w}`);
      sx += x; sw += w;
    }
  }
  assert.ok(sx > 0 && sw / (one.length / 2) < (GLASS.foot + GLASS.top) / 2, 'right and low');
  const top = cracks([roof]);
  let tw = 0; for (let i = 1; i < top.length; i += 2) tw += top[i]!;
  assert.ok(top.length > 20 && tw / (top.length / 2) > (GLASS.foot + GLASS.top) / 2, 'a blow from above: high');
  // MOST_STARS at most: more blows add no more
  const many = Array.from({ length: MOST_STARS + 3 }, (_, k) => ({ ...front(0.45), x: -0.5 + k * 0.15 }));
  assert.deepEqual(cracks(many), cracks(many.slice(0, MOST_STARS)));
});

test('steam while a combustion engine\'s radiator leaks and coolant is left; smoke as it is held back for want of coolant', () => {
  const car = (spec: typeof RALLY_CAR | typeof ELECTRIC, radiator: number, coolant: number) => ({ spec, parts: { radiator, coolant, flat: [0, 0, 0, 0] as [number, number, number, number], rearToe: [0, 0] as [number, number], dents: [] } });
  // the coolant out through the radiator, all of it in 40 s at 1, and FLASH of it as steam
  assert.ok(Math.abs(steamRate(car(RALLY_CAR, 0.35, 0.8)) - COOLANT_MASS * 0.35 / 40 * FLASH) < 1e-15);
  assert.equal(steamRate(car(RALLY_CAR, 0.35, 0)), 0, 'none left');
  assert.equal(steamRate(car(RALLY_CAR, 0, 1)), 0, 'whole');
  assert.equal(steamRate(car(ELECTRIC, 0.35, 1)), 0, 'an electric car');
  // smoke: none from half the coolant up, as the power is whole; with a quarter, half of SMOKE_RATE; with none, all
  assert.equal(smokeRate(car(RALLY_CAR, 0.35, 0.5)), 0);
  assert.ok(Math.abs(smokeRate(car(RALLY_CAR, 0.35, 0.25)) - SMOKE_RATE / 2) < 1e-15);
  assert.ok(Math.abs(smokeRate(car(RALLY_CAR, 0.35, 0)) - SMOKE_RATE) < 1e-15);
  assert.equal(smokeRate(car(ELECTRIC, 1, 0)), 0);
});

test('what a hurt engine lets out comes out in puffs at its nose, all of it, and steam fades by e every STEAM_FADE s', () => {
  const { c, pad } = withPost(40, 0), d = createDust(5), air = dustAir(EARTH), rate = 0.01, dt = 1 / 60;
  let t = 0;
  for (let i = 0; i < 60; i++) { raiseFumes(d, c, rate, 0.35, air, dt); t += dt; }
  let sum = 0;
  for (let k = 0; k < d.puffs; k++) sum += d.mass[k]!;
  assert.equal(d.puffs, Math.floor(t / FUME_PUFF + 1e-9));
  assert.ok(Math.abs(sum + d.fume - rate * t) < 1e-8 * rate * t, `${sum} + ${d.fume} of ${rate * t}`);      // (each puff's mass a 32-bit float)
  // ahead of the centre of mass, by the nose
  const ahead = (d.puff[0]! - c.pos[0]) * c.fwd[0] + (d.puff[2]! - c.pos[2]) * c.fwd[2];
  assert.ok(ahead > 1.3 && ahead < 2, `ahead ${ahead}`);
  // in no air, nothing
  const none = createDust(6); raiseFumes(none, c, rate, 0.35, { density: 0, viscosity: 0, path: Infinity, gravity: 9.81 }, 1);
  assert.equal(none.puffs, 0);
  // steam's droplets evaporate: a puff's mass after a second is e^(−1/STEAM_FADE) of it
  const m0 = d.mass[0]!;
  for (let i = 0; i < 60; i++) stepDust(d, pad, STEAM, air, dt, STEAM_FADE);
  assert.ok(Math.abs(d.mass[0]! / m0 - Math.exp(-1 / STEAM_FADE)) < 1e-5, `faded to ${d.mass[0]! / m0}`);
});

