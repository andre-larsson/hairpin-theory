// The cars' bodies (src/render/car-body.ts): nine that are told apart by their shape alone, each with its lamps and its
// wheels in sight, a pipe only where there is an engine, and the fans where they are seen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FANS, FAN_R, PANEL_Y, buildBrakeGlow, buildCarBody, buildFan, buildFender, buildWheel, exhaustOf, isOpen, onArms } from '../src/render/car-body.ts';
import { CG } from '../src/render/models.ts';
import type { MeshData } from '../src/render/mesh.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { MARS, MOON } from '../src/sim/environment.ts';
import { CARS, MOON_ROVER, withKit, withSkyPanel, type Vehicle } from '../src/sim/vehicle.ts';

/** A mesh's triangles by their corners, from the ground where `lift` is CG. */
const triangles = (d: MeshData, lift = 0): [Vec3, Vec3, Vec3][] => {
  const f = new Float32Array(d.verts.buffer, d.verts.byteOffset, d.nv * 8), at = (i: number): Vec3 => [f[i * 8]!, f[i * 8 + 1]! + lift, f[i * 8 + 2]!];
  return Array.from({ length: d.ni / 3 }, (_, i) => [at(d.idx[i * 3]!), at(d.idx[i * 3 + 1]!), at(d.idx[i * 3 + 2]!)]);
};
/** Whether (u, v) is in the triangle as it is seen along the axis that `a` and `b` leave out. */
const covers = (t: readonly Vec3[], a: number, b: number, u: number, v: number): boolean => {
  const side = (p: Vec3, q: Vec3): number => (q[a]! - p[a]!) * (v - p[b]!) - (q[b]! - p[b]!) * (u - p[a]!);
  const s = [side(t[0]!, t[1]!), side(t[1]!, t[2]!), side(t[2]!, t[0]!)];
  return s.every(x => x >= 0) || s.every(x => x <= 0);
};
/** The car's shadow on a grid of 4 cm, from the side (z, y) and from behind (x, y), with no paint: a string of cells. */
const shape = (v: Vehicle): Set<string> => {
  const out = new Set<string>(), body = triangles(buildCarBody(v), CG);
  for (const t of body) for (const a of [2, 0]) {
    const us = t.map(p => p[a]!), vs = t.map(p => p[1]);
    for (let i = Math.ceil(Math.min(...us) / 0.04); i * 0.04 <= Math.max(...us); i++) for (let j = Math.ceil(Math.min(...vs) / 0.04); j * 0.04 <= Math.max(...vs); j++) {
      if (covers(t, a, 1, i * 0.04, j * 0.04)) out.add(`${a} ${i} ${j}`);
    }
  }
  return out;
};

test('the nine bodies are told apart by their outlines, with no paint and no wheels', () => {
  const shapes = CARS.map(v => ({ id: v.id, cells: shape(v) }));
  assert.equal(shapes.length, 9);
  shapes.forEach((a, i) => shapes.slice(i + 1).forEach(b => {
    const either = new Set([...a.cells, ...b.cells]).size, both = [...a.cells].filter(c => b.cells.has(c)).length;
    assert.ok(1 - both / either > 0.03, `${a.id} and ${b.id} differ in ${((1 - both / either) * 100).toFixed(1)}% of their outlines`);
  }));
});

test('a body keeps near the hull that the simulation has, with the kit and without, and with a panel that faces the sky', () => {
  for (const car of CARS) for (const v of [car, withKit(car, 1), withSkyPanel(withKit(car, 1), MARS)]) {
    for (const p of triangles(buildCarBody(v), CG).flat()) {
      assert.ok(Math.abs(p[0]) <= 0.95 && Math.abs(p[2]) <= 2.17 && p[1] >= 0.04 && p[1] <= 1.85, `${v.id}: ${p}`);
    }
  }
});

test('the brake lamps are in sight from behind: nothing of the body is over the middle of one', () => {
  for (const v of [...CARS, ...CARS.map(c => withSkyPanel(c, MARS))]) {
    const body = triangles(buildCarBody(v), CG), glow = triangles(buildBrakeGlow(v), CG);
    assert.equal(glow.length, 4, v.id + ': two lamps');
    for (let i = 0; i < glow.length; i += 2) {
      const six = [...glow[i]!, ...glow[i + 1]!], x = (Math.min(...six.map(p => p[0])) + Math.max(...six.map(p => p[0]))) / 2, y = (Math.min(...six.map(p => p[1])) + Math.max(...six.map(p => p[1]))) / 2, z = six[0]![2];
      for (const t of body) if (Math.max(...t.map(p => p[2])) > z && covers(t, 0, 1, x, y)) assert.fail(`${v.id}: the body covers the lamp at ${x.toFixed(2)}, ${y.toFixed(2)}`);
      assert.ok(body.some(t => t.every(p => p[2] < z && p[2] > z - 0.02) && covers(t, 0, 1, x, y)), v.id + ': it lies on the body');
    }
  }
});

test('the wheels stand out of the sides they turn in, and a rover\'s fender clears its tyre', () => {
  for (const v of CARS) {
    const half = Math.max(...triangles(buildWheel(v)).flat().map(p => p[0])), body = triangles(buildCarBody(v), CG), y = v.R;
    if (onArms(v)) {
      const fender = triangles(buildFender(v)).flat();
      assert.ok(fender.every(p => Math.abs(p[0]) > half || Math.hypot(p[1], p[2]) > v.R + 0.01), v.id + ': the fender clears the tyre');
      assert.ok(fender.every(p => p[1] > -0.1), v.id + ': and is over it');
      continue;
    }
    // where the hub is, nothing of the body's side is further out than the tyre
    for (const z of [-v.a, v.b]) for (const t of body) {
      if (t.every(p => p[0] > 0) && covers(t, 2, 1, z + 0.011, y + 0.013)) assert.ok(Math.max(...t.map(p => p[0])) < v.track + half, `${v.id}: the side hides the wheel at ${z}`);
    }
  }
});

test('a pipe on the cars with an engine, and on no other', () => {
  for (const v of CARS) {
    const pipe = exhaustOf(v);
    assert.equal(!!pipe, v.powertrain === 'combustion', v.id);
    if (pipe) assert.ok(triangles(buildCarBody(v), CG).flat().some(p => Math.hypot(p[0] - pipe[0], p[1] - pipe[1]) < 0.07 && Math.abs(p[2] - pipe[2]) < 1e-5), v.id + ': the flame is at the pipe\'s end');
  }
});

test('the fans are seen from behind: each turns clear in its duct, with nothing of the car over it', () => {
  const fan = CARS.find(v => v.fan)!, body = triangles(buildCarBody(fan), CG), rotor = triangles(buildFan()).flat();
  assert.equal(CARS.filter(v => v.fan).length, 1); assert.equal(FANS.length, 2);
  assert.ok(rotor.every(p => Math.hypot(p[0], p[1]) <= FAN_R + 1e-6) && Math.max(...rotor.map(p => Math.hypot(p[0], p[1]))) > 0.25, 'half a metre across');
  for (const c of FANS) for (let k = 0; k < 12; k++) for (const r of [0.1, 0.18, 0.26]) {
    const x = c[0] + r * Math.cos(k), y = c[1] + r * Math.sin(k);
    for (const t of body) if (covers(t, 0, 1, x, y)) assert.ok(Math.min(...t.map(p => p[2])) < c[2] + 0.02, `the body is over the fan at ${x.toFixed(2)}, ${y.toFixed(2)}`);
  }
});

test('only the Moon rover is open', () => { assert.deepEqual(CARS.filter(isOpen), [MOON_ROVER]); });

test('a panel that faces the sky is drawn as large as it is, in tiles that face up over the roof, on the cars that have one', () => {
  /** The area of the triangles that lie flat, facing up, at a height y, m². */
  const flatAt = (d: MeshData, y: number): number => triangles(d, CG).filter(t => t.every(p => Math.abs(p[1] - y) < 1e-4)).reduce((n, [a, b, c]) => {
    const u = [b[0] - a[0], b[2] - a[2]], w = [c[0] - a[0], c[2] - a[2]];
    return n + Math.abs(u[0]! * w[1]! - u[1]! * w[0]!) / 2;
  }, 0);
  let drawn = 0;
  for (const car of CARS) for (const env of [MOON, MARS]) {
    const v = withSkyPanel(car, env), top = (isOpen(v) ? 1.43 : PANEL_Y) + 0.002, area = v.powertrain === 'electric' && v.skyPanel ? v.skyPanel.front + v.skyPanel.rear : 0;
    // its tiles, with a gap of 8 mm round each of about 20 cm: some 85% of it
    const tiles = flatAt(buildCarBody(v), top);
    if (!area) { assert.equal(tiles, 0, car.id + ': no panel, no tiles'); continue; }
    assert.ok(tiles > 0.8 * area && tiles < area, `${car.id} on ${env.id}: ${tiles.toFixed(3)} m² of tiles on a panel of ${area.toFixed(3)} m²`);
    assert.equal(flatAt(buildCarBody(car), top), 0, car.id + ': none on the car with none');
    drawn++;
  }
  assert.ok(drawn >= 4, 'the electric car and the fan car on both worlds: ' + drawn);
});
