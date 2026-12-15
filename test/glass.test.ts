// The cabin's glass (src/render/glass.ts, and its panes and wiper in models.ts): where the panes are, against the
// cabin's shell and the body's own panes; what a pane mirrors, against Fresnel's equations; the rain kept out of the
// cabin; and the wiper and the drops it clears, against the wiper's angle stepped through time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { RALLY_CAR, CARS } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { AHEAD, SEAT, createChaser } from '../src/render/camera.ts';
import { BAND, DROPS, FILM, GLASS, OUTER, WIPER, crossesCabin, dropOf, dropQuads, dropsAt, onScreen, letThrough, pane, wiperAngle } from '../src/render/glass.ts';
import type { MeshData } from '../src/render/mesh.ts';
import { buildCarBody, isOpen } from '../src/render/car-body.ts';
import { CG, buildCockpit, buildGlass } from '../src/render/models.ts';
import { DROP_FALL, SHUTTER, createRain, stepRain } from '../src/render/rain.ts';
import { L } from '../src/render/theme.ts';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
/** Each vertex of a mesh: its place from the ground (the models are shifted down by CG), its normal, its u and v, and
 *  its texture's layer. */
const vertices = (d: MeshData, lift = CG): { at: Vec3; n: Vec3; uv: [number, number]; layer: number }[] => {
  const f = new Float32Array(d.verts.buffer, d.verts.byteOffset, d.nv * 8), s = new Int8Array(d.verts.buffer, d.verts.byteOffset, d.nv * 32);
  return Array.from({ length: d.nv }, (_, i) => ({
    at: [f[i * 8]!, f[i * 8 + 1]! + lift, f[i * 8 + 2]!] as Vec3, n: unit([s[i * 32 + 20]!, s[i * 32 + 21]!, s[i * 32 + 22]!]),
    uv: [f[i * 8 + 3]!, f[i * 8 + 4]!] as [number, number], layer: d.verts[i * 32 + 28]!,
  }));
};
/** The glass's panes, each its two triangles' six corners, as buildGlass makes them. */
const panes = (): { corners: Vec3[]; tris: Vec3[][]; out: Vec3; screen: boolean }[] => {
  const v = vertices(buildGlass()), out = [];
  for (let i = 0; i < v.length; i += 6) {
    const six = v.slice(i, i + 6), corners: Vec3[] = [];
    for (const p of six) if (!corners.some(c => len(sub(c, p.at)) < 1e-6)) corners.push(p.at);
    out.push({ corners, tris: [six.slice(0, 3).map(p => p.at), six.slice(3).map(p => p.at)], out: six[0]!.n, screen: six[0]!.uv[0] === 1 });
  }
  return out;
};
const middle = (ps: Vec3[]): Vec3 => ps.reduce((m, p) => add(m, p, 1 / ps.length), [0, 0, 0] as Vec3);
/** The eye in the seat, from the ground as the models are. */
const EYE: Vec3 = [SEAT[0], SEAT[1] + CG, SEAT[2]];
/** Whether p, in the plane of the triangle, is in it. */
const inTriangle = (p: Vec3, t: Vec3[]): boolean => {
  const n = cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!));
  return [0, 1, 2].every(k => dot(cross(sub(t[(k + 1) % 3]!, t[k]!), sub(p, t[k]!)), n) >= -1e-12);
};

test('a pane in each opening of the cabin\'s shell, facing the driver, just inside the body\'s own pane', () => {
  const glass = panes();
  assert.equal(glass.length, 6);
  assert.equal(glass.filter(p => p.screen).length, 1, 'one screen, with the band');
  for (const v of CARS.filter(v => !isOpen(v))) {
    const shell = vertices(buildCockpit(v)), body = vertices(buildCarBody(v)).filter(p => p.layer === L.GLASS);
    const shellTris: Vec3[][] = [];
    for (let i = 0; i < shell.length; i += 3) shellTris.push([shell[i]!.at, shell[i + 1]!.at, shell[i + 2]!.at]);
    for (const p of glass) {
      assert.equal(p.corners.length, 4);
      const mid = middle(p.corners);
      // its corners are the opening's: corners of the shell's panels around it
      for (const c of p.corners) assert.ok(shell.some(s => len(sub(s.at, c)) < 1e-5), `${c} is a corner of the shell`);
      // and the opening is open: no triangle of the shell lies over its middle
      for (const t of shellTris) {
        const n = unit(cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!)));
        if (Math.abs(dot(sub(mid, t[0]!), n)) < 0.01) assert.ok(!inTriangle(mid, t), `${v.id}: the shell covers the pane at ${mid}`);
      }
      // drawn from the seat: its faces turn toward the eye, and its normal is the way out, away from it
      for (const t of p.tris) assert.ok(dot(cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!)), sub(EYE, t[0]!)) > 0, 'it faces the driver');
      assert.ok(dot(p.out, sub(mid, EYE)) > 0, 'its normal is the way out');
      // the body's own pane, seen from outside, is OUTER further out, corner for corner
      for (const c of p.corners) assert.ok(body.some(b => len(sub(b.at, add(c, p.out, OUTER))) < 2e-4), `${v.id}: the body's pane over ${c}`);
      // inside the body, as the cabin is (test/camera.test.ts), and clear of where the picture begins
      for (const c of p.corners) assert.ok(Math.abs(c[0]) <= 0.78 && c[1] >= 0.27 && c[1] <= 1.36 && c[2] >= -0.83 && c[2] <= 1.73, `${c}`);
      assert.ok(Math.min(...p.tris.flat().map(c => len(sub(c, EYE)))) > 0.2);
    }
  }
});

test('a pane mirrors and lets through as Fresnel\'s equations say, and straight ahead the screen lets nine tenths through', () => {
  // Fresnel for a face of glass, n = 1.5, for light polarised across the plane of incidence and in it, and a pane of
  // two faces with the light going to and fro between them (Stokes): 2R / (1 + R) of each polarisation
  const n = 1.5, faces = (deg: number): [number, number] => {
    if (deg === 0) { const r = ((n - 1) / (n + 1)) ** 2; return [r, r]; }
    const i = deg * Math.PI / 180, t = Math.asin(Math.sin(i) / n);
    return [(Math.sin(i - t) / Math.sin(i + t)) ** 2, (Math.tan(i - t) / Math.tan(i + t)) ** 2];
  };
  const fresnel = (deg: number): number => faces(deg).reduce((s, r) => s + 2 * r / (1 + r), 0) / 2;
  assert.ok(Math.abs(pane(1).mirrors - fresnel(0)) < 1e-12 && Math.abs(fresnel(0) - 0.08 / 1.04) < 1e-12, `square on: ${pane(1).mirrors}`);
  let was = 0;
  for (let deg = 0; deg <= 85; deg += 5) {
    const p = pane(Math.cos(deg * Math.PI / 180));
    assert.ok(Math.abs(p.mirrors + p.through - 1) < 1e-12, 'what it does not mirror it lets through');
    assert.ok(p.mirrors >= was, `more toward a glancing look: ${deg}°`); was = p.mirrors;
    assert.ok(Math.abs(p.mirrors - fresnel(deg)) < (deg <= 70 ? 0.025 : 0.05), `${deg}°: ${p.mirrors} against ${fresnel(deg)}`);
  }
  assert.ok(pane(Math.cos(80 * Math.PI / 180)).mirrors > 0.5, 'more than half at a glancing 80°');
  // the driver's look straight ahead, through the screen: where it meets the glass, and at what angle
  const st = generateStage(STAGES[0]!), car: Car = makeCar(st, RALLY_CAR, EARTH);
  placeCar(car, 300, 0);
  const shot = createChaser().follow(car, 'cockpit', AHEAD, 1 / 60, true), d = sub(shot.at, shot.eye);
  const gaze = unit([dot(d, car.right), dot(d, car.up), -dot(d, car.fwd)]), screen = panes().find(p => p.screen)!;
  const [a, b, , c] = screen.corners, normal = unit(cross(sub(b!, a!), sub(c!, a!)));
  const hit = add(EYE, gaze, dot(sub(a!, EYE), normal) / dot(gaze, normal));
  assert.ok(screen.tris.some(t => inTriangle(hit, t)), 'the look goes through the screen');
  const cos = Math.abs(dot(gaze, normal)), heights = screen.corners.map(p => p[1]);
  assert.ok(cos > 0.55 && cos < 0.75, `the screen leans: ${Math.acos(cos) * 180 / Math.PI}°`);
  assert.ok(letThrough(cos) >= 0.9 && letThrough(cos) < pane(cos).through, `it lets ${letThrough(cos)} through`);
  assert.ok((hit[1] - Math.min(...heights)) / (Math.max(...heights) - Math.min(...heights)) < BAND.from, 'under the band');
  assert.ok(Math.abs(letThrough(1) - 1.0 / 1.04 * 0.96 * Math.exp(-FILM.depth)) < 1e-12, 'square on: the glass and the film');
});

test('the rain\'s streaks are not drawn in the cabin, and are outside it', () => {
  const st = generateStage(STAGES[0]!), car = makeCar(st, RALLY_CAR, EARTH);
  placeCar(car, 900, 0);
  // a point of the car (from the ground, as the models are) in the world: written out here again
  const world = (p: Vec3): Vec3 => [0, 1, 2].map(k => car.pos[k]! + car.right[k]! * p[0] + car.up[k]! * (p[1] - CG) - car.fwd[k]! * p[2]) as Vec3;
  const rise = DROP_FALL * SHUTTER;      // a streak of a drop that falls past an eye that stands still: this far up
  const drops: [Vec3, boolean][] = [
    [[-0.2, 0.7, 0.4], false],         // in the cabin, by the seats
    [[0.3, 0.9, -0.5], false],         // over the dashboard, behind the screen
    [[0, 1.6, -2.5], true],            // over the bonnet, ahead of the screen
    [[1.2, 0.8, 0.2], true],           // beside the door
    [[0, 1.9, 0.5], true],             // over the roof
    [[0.5, 1.33 - rise / 2, -0.2], false], // under the roof, and out through it
  ];
  const rain = createRain(drops.length);
  drops.forEach(([p], i) => rain.at.set(sub(world(p), car.pos), i * 3));
  stepRain(rain, [car.pos[0], car.pos[1], car.pos[2]], [0, 0, 0], 0);
  assert.equal(rain.drawn, drops.length, 'with no car, every streak');
  stepRain(rain, [car.pos[0], car.pos[1], car.pos[2]], [0, 0, 0], 0, car);
  const kept = drops.filter(d => d[1]);
  assert.equal(rain.drawn, kept.length);
  kept.forEach(([p], i) => { const w = world(p); for (let k = 0; k < 3; k++) assert.ok(Math.abs(rain.lines[i * 6 + k]! - w[k]!) < 1e-4, `${p} kept`); });
  // the shell itself: the eye is in it, and a little in and out of each pane is in and out of it
  assert.ok(crossesCabin(EYE, EYE));
  for (const p of panes()) {
    const mid = middle(p.corners);
    assert.ok(crossesCabin(add(mid, p.out, -0.03), add(mid, p.out, -0.03)) && !crossesCabin(add(mid, p.out, 0.03), add(mid, p.out, 0.03)), `${mid}`);
    // and a streak across a pane, from outside to in, is left out
    assert.ok(crossesCabin(add(mid, p.out, 0.2), add(mid, p.out, -0.2)));
  }
  // a streak that cuts the corner at the screen's top, both its ends outside the cabin, and one that passes over it
  assert.ok(crossesCabin([0, 1.4, 0], [0, 1.2, -0.6]) && !crossesCabin([0, 1.5, 0], [0, 1.3, -0.6]));
});

test('the wiper sweeps its arc and back, and clears the drops it passes', () => {
  const lo = WIPER.park - WIPER.sweep, hi = WIPER.park;
  let least = Infinity, most = -Infinity;
  for (let t = 0; t < 3 * WIPER.period; t += 0.001) {
    const a = wiperAngle(t);
    assert.ok(a >= lo - 1e-12 && a <= hi + 1e-12, `${a} at ${t} s`);
    assert.ok(Math.abs(wiperAngle(t + WIPER.period) - a) < 1e-9, 'once a period');
    least = Math.min(least, a); most = Math.max(most, a);
  }
  assert.ok(least - lo < 1e-5 && hi - most < 1e-5, 'end to end');
  // where a drop is on the arc: within the blade's reach, and the angle of the blade over it
  const polar = (x: number, w: number): [r: number, a: number] => [Math.hypot(x - WIPER.at[0], w - WIPER.at[1]), Math.atan2(w - WIPER.at[1], x - WIPER.at[0])];
  const onArc = (x: number, w: number): boolean => { const [r, a] = polar(x, w); return r >= WIPER.blade && r <= WIPER.reach && a >= lo && a <= hi; };
  const at = (t: number): { x: number; w: number; r: number }[] => {
    const out = new Float32Array(3000), n = dropsAt(t, out);
    assert.ok(n < 1000, 'all of them');
    return Array.from({ length: n }, (_, i) => ({ x: out[i * 3]!, w: out[i * 3 + 1]!, r: out[i * 3 + 2]! }));
  };
  const angle = (d: { x: number; w: number }): number => polar(d.x, d.w)[1], crossed = (t0: number, t1: number, a: number): boolean => Math.sign(wiperAngle(t0) - a) !== Math.sign(wiperAngle(t1) - a);
  let cleared = 0;
  for (const t0 of [20, 37.3, 61.9]) {
    const drops = at(t0), on = drops.filter(d => onArc(d.x, d.w)), off = drops.filter(d => !onArc(d.x, d.w));
    assert.ok(off.length > 5 * on.length, `the wiped arc is clearer: ${on.length} on it, ${off.length} off`);
    drops: for (const d of on) {
      // follow the drop (it may be running down the glass) in steps of 10 ms until the blade passes it, then find the
      // moment to half a millisecond: just before it the drop is there, and just after it is not
      const same = (e: { x: number; r: number }): boolean => e.x === d.x && e.r === d.r;
      let t = t0, now = d;
      for (;;) {
        if (crossed(t, t + 0.01, angle(now))) break;
        const next = at(t + 0.01).find(same);
        // one that ran into the arc from above it may run off the glass's foot before the blade comes
        if (!next && now.w - DROPS.run * 0.01 <= GLASS.foot) continue drops;
        assert.ok(next, `the drop at ${now.x}, ${now.w} went with no blade over it`);
        now = next; t += 0.01;
        assert.ok(t - t0 < WIPER.period, 'the blade comes within a period');
      }
      if (angle(now) < lo + 0.2 || angle(now) > hi - 0.2) continue;      // near its ends the blade is too slow to time
      while (!crossed(t, t + 0.0005, angle(now))) t += 0.0005;
      if (t - t0 > 0.002) assert.ok(at(t - 0.001).some(same), `a drop at ${now.x}, ${now.w} until the blade comes`);
      assert.ok(!at(t + 0.0015).some(same), `the blade cleared the drop at ${now.x}, ${now.w}, ${(t - t0).toFixed(3)} s on`);
      cleared++;
    }
    // where the blade lies now, mid-sweep, the glass is clear
    const now = wiperAngle(t0);
    if (now > lo + 0.3 && now < hi - 0.3) assert.ok(!drops.some(d => onArc(d.x, d.w) && Math.abs(polar(d.x, d.w)[1] - now) < 0.002), 'under the blade');
  }
  assert.ok(cleared >= 10, `${cleared} drops seen cleared`);
});

test('a drop leaves the screen only off its foot or under the blade, and one that is wiped does not come back', () => {
  // each drop is followed by its place across the screen and its radius, which stay its own, sixty times a second
  const out = new Float32Array(3 * 4096), dt = 1 / 60, key = (i: number): string => `${out[i * 3]},${out[i * 3 + 2]}`;
  const pivot = (x: number, w: number): number => Math.atan2(w - WIPER.at[1], x - WIPER.at[0]);
  // the blade turns at most this far in a sixtieth: half its sweep times the phase's rate, and the drop moves a little
  const turn = WIPER.sweep / 2 * (2 * Math.PI / WIPER.period) * dt + 0.02;
  const lowest = GLASS.foot + DROPS.run * dt;
  let before = new Map<string, [number, number]>(), gone = new Set<string>(), left = 0, back = 0, far = 0;
  for (let k = 0; k < 60 * 30; k++) {
    const t = 30 + k * dt, n = dropsAt(t, out), now = new Map<string, [number, number]>();
    assert.ok(n < 4096, 'the test holds every drop');
    for (let i = 0; i < n; i++) { now.set(key(i), [out[i * 3]!, out[i * 3 + 1]!]); if (gone.has(key(i))) back++; }
    for (const [id, [x, w]] of before) {
      if (now.has(id)) continue;
      gone.add(id); left++;
      // off the foot: within what it runs in a sixtieth of the glass's foot (the lowest any drop is seen is the foot)
      const ran = w - DROPS.run * dt, a = pivot(x, ran);
      const blade = Math.min(Math.abs(wiperAngle(t) - a), Math.abs(wiperAngle(t - dt) - a), Math.abs(wiperAngle(t - dt / 2) - a));
      if (ran > lowest && blade > turn) far++;
    }
    before = now;
  }
  assert.ok(left > 1000, 'drops leave: ' + left);
  assert.equal(back, 0, 'none comes back');
  assert.equal(far, 0, 'none leaves with the blade elsewhere');
});

test('the drops are drawn as squares on the screen, as wide as each drop, a little out of the glass', () => {
  const drops = new Float32Array(3 * 2048), quads = new Float32Array(12 * 2048), lift = 0.004, sink = 0.5, n = dropQuads(47.3, drops, lift, sink, quads);
  assert.equal(n, dropsAt(47.3, drops)); assert.ok(n > 100);
  for (let i = 0; i < n; i++) {
    const x = drops[i * 3]!, w = drops[i * 3 + 1]!, r = drops[i * 3 + 2]!, at = (c: number): Vec3 => [quads[i * 12 + c * 3]!, quads[i * 12 + c * 3 + 1]! + sink, quads[i * 12 + c * 3 + 2]!];
    const middle = onScreen(x, w, lift), d = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // four corners, each r·√2 from the drop's middle, the sides 2r, in the screen's plane
    for (let c = 0; c < 4; c++) { assert.ok(Math.abs(d(at(c), middle) - r * Math.SQRT2) < 1e-6); assert.ok(Math.abs(d(at(c), at((c + 1) % 4)) - 2 * r) < 1e-6); }
  }
});

test('each drop is on the screen or not as stepping along its path says: wiped where the blade crossed it on the arc', () => {
  // the law written out again: the drop stands and then runs down; every 2 ms, has the blade's angle crossed the
  // drop's since the last, with the drop on the blade's length? A drop near an edge of the arc, or crossed within
  // 5 ms of the time asked, is left out: there the two may differ by the step.
  const lo = WIPER.park - WIPER.sweep, out = new Float32Array(3 * 4096), step = 0.002, edge = 0.002;
  let wipedSeen = 0, keptSeen = 0;
  for (const t of [47.3, 1084.85]) {
    const n = dropsAt(t, out), shown = new Set<string>();
    for (let i = 0; i < n; i++) shown.add(`${out[i * 3]},${out[i * 3 + 2]}`);
    for (let j = Math.floor(t * DROPS.rate); j >= Math.floor((t - 12) * DROPS.rate); j--) {
      const d = dropOf(j);
      if (d.born > t) continue;
      const w = (tau: number): number => d.h - DROPS.run * Math.max(0, tau - d.born - d.stand);
      if (w(t) < GLASS.foot + edge) continue;
      let crossed = false, near = false, before = 0;
      for (let tau = d.born, first = true; tau <= t + 2 * step; tau += step, first = false) {
        const dw = w(tau) - WIPER.at[1], dx = d.x - WIPER.at[0], r = Math.hypot(dx, dw), a = Math.atan2(dw, dx), f = wiperAngle(tau) - a;
        if (!first && f * before <= 0) {
          const inside = r > WIPER.blade + edge && r < WIPER.reach - edge && a > lo + 0.01, outside = r < WIPER.blade - edge || r > WIPER.reach + edge || a < lo - 0.01;
          if (inside && tau < t - 0.005 && tau > d.born + 0.005) crossed = true; else if (!outside) near = true;
        }
        before = f;
      }
      if (near && !crossed) continue;
      const here = shown.has(`${Math.fround(d.x)},${Math.fround(d.radius)}`);
      assert.equal(here, !crossed, `drop ${j} at ${t} s: ${here ? 'shown' : 'not shown'}, and the blade ${crossed ? 'crossed' : 'did not cross'} it`);
      if (crossed) wipedSeen++; else keptSeen++;
    }
  }
  assert.ok(wipedSeen > 500 && keptSeen > 500, `${wipedSeen} wiped, ${keptSeen} kept`);
});
