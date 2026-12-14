// Where a wheel meets the ground (docs/notes/driving.md, "Where a wheel meets the ground"): the first point, down the
// line along the car's up axis from the wheel's top to the end of its reach, where the line comes into the ground as
// the wheel feels it. Held here to a march along that line over the same ground: on COL DESCENT, where the electric
// car on its side over the mountainside was thrown at 104 m/s by a wheel taken to meet the ground 25 m into it, and in
// a cut on SWITCHBACKS; on a tilted plane, where the meeting has a closed form; over a ridge that the line crosses
// twice, and a cliff; and into soft ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MOON } from '../src/sim/environment.ts';
import { MOON_LAND } from '../src/sim/land.ts';
import { FLAT_DROP, carStep, makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { COURSES, groundAt, underfoot, type Ground, type GroundZone, type Stage, type Underfoot } from '../src/sim/stage.ts';
import { noise2, qFromHeading } from '../src/sim/util.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage, steepest } from '../src/sim/world.ts';
import { makePad } from './pad.ts';

const course = (id: string): Stage => generateStage(COURSES.find(d => d.id === id)!, EARTH.land);
// (COL DESCENT as the car on its side was taken on it, before its zones: forest all along, with no fence by the road at
// 9.2 km, whose posts, which have no height (driving.md, Walls), would stop a car 15 m over them)
const st = generateStage({ ...COURSES.find(d => d.id === 'col-descent')!, zones: [{ at: 0, kind: 'forest' }] }, EARTH.land), cut = course('switchbacks'), car = setUpFor(ELECTRIC, EARTH.gravity);
const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true };
const DEG = Math.PI / 180;
// how close to the march's crossing the meeting must be: physics.ts finds it to a micrometre or two (MEET_TOL)
const NEAR = 1e-5;
// physics.ts's, written out again: a change there must change the test on purpose. Leaning far, it steps down a wheel's
// line by no less than MIN_STEP, and passes where the line goes into the ground and out again within a step: it went
// into it by no more than the ground can rise to meet it in half a step, (uy + steep · lean) · MIN_STEP / 2, with the
// stage's steepest at max(Grid.steep, ROAD_STEEP) + BUMPS_STEEP.
const MIN_STEP = 0.002, ROAD_STEEP = 3.5, BUMPS_STEEP = 0.5;
const grazes = (c: Car): number => { const up = c.up, steep = Math.max(c.st.grid.steep, ROAD_STEEP) + BUMPS_STEEP; return (up[1] + steep * Math.hypot(up[0], up[2])) * MIN_STEP / 2; };
const g = {} as Ground, u = {} as Underfoot;

/** The ground as a wheel feels it at (x, z), read from the road's sample `hint`: the ground, less a rut's dip, with
 *  the bumps of what lies there (their height by the zone, on noise2 at 0.8 a metre), less how far it has sunk. The
 *  law of physics.ts, written out again. */
function felt(c: Car, x: number, z: number, hint: number, sink: number): number {
  const on = c.st, zone = groundAt(on, x, z, hint, g).zone, ground = c.ground[zone]!;
  const uf = on.patch && g.i >= 0 ? underfoot(on.patch, g.i, g.t, g.d, zone, c.tyre.grip[zone]!.mu, c.tyre.grip[1].mu, u, c.wet[zone]) : null;
  const bumps = (ground.rough + (uf ? uf.rough : 0)) * noise2(x * 0.8, z * 0.8, 9);
  return g.h - (uf ? uf.dip : 0) + bumps - sink;
}

interface Line { top: [number, number, number]; reach: number; crossings: number[]; deepest: (from: number, to: number) => number }
/** A wheel's line as the substep that just ran took it (from `pos`, the car's place before it, and its axes then, which
 *  the car still holds), the ground read from the road's sample nearest the wheel's top as the wheel's `hint` before
 *  the substep finds it; and where along the line it comes into the ground, by a march of 1 mm and then by halves. */
function lineOf(c: Car, i: number, pos: readonly number[], hint: number, sink = 0): Line {
  const w = c.wheel[i]!, sp = c.spec, r = c.right, up = c.up, f = c.fwd;
  const top: [number, number, number] = [pos[0]! + r[0] * w.lx + up[0] * sp.top - f[0] * w.lz, pos[1]! + r[1] * w.lx + up[1] * sp.top - f[1] * w.lz, pos[2]! + r[2] * w.lx + up[2] * sp.top - f[2] * w.lz];
  const reach = w.free + sp.R - FLAT_DROP * c.parts.flat[i]!, near = groundAt(c.st, top[0], top[2], hint, g).i;
  const above = (t: number): number => top[1] - up[1] * t - felt(c, top[0] - up[0] * t, top[2] - up[2] * t, near, sink);
  const crossings: number[] = [], ts = [0], fs = [above(0)];
  if (fs[0]! <= 0) crossings.push(0);
  for (let a = 0; a < reach; a += 0.001) {
    const b = Math.min(a + 0.001, reach), was = fs[fs.length - 1]!, now = above(b);
    if (was > 0 && now <= 0) { let lo = a, hi = b; while (hi - lo > 1e-9) { const m = (lo + hi) / 2; if (above(m) > 0) lo = m; else hi = m; } crossings.push(hi); }
    ts.push(b); fs.push(now);
  }
  // how far the line goes into the ground at most between `from` and `to`, by the march's points
  const deepest = (from: number, to: number): number => { let d = 0; for (let k = 0; k < ts.length; k++) if (ts[k]! >= from && ts[k]! <= to) d = Math.max(d, -fs[k]!); return d; };
  return { top, reach, crossings, deepest };
}
/** How far down its line the wheel met the ground, from where the substep put its point of contact. */
const along = (c: Car, i: number, top: readonly number[]): number => { const w = c.wheel[i]!, up = c.up; return (top[0]! - w.cpx) * up[0] + (top[1]! - w.cpy) * up[1] + (top[2]! - w.cpz) * up[2]; };

/** The car on `on` at s along it and d to the right of its middle (or at x, z where `at` gives them), `high` metres
 *  over the ground there, its up axis leant `lean` from upright toward the heading `toward`, and itself headed
 *  `heading`; still. */
function carAt(on: Stage, s: number, d: number, high: number, lean: number, toward: number, heading: number, at?: [number, number]): Car {
  const c = makeCar(on, car, EARTH);
  placeCar(c, s, d);
  const n: [number, number, number] = [Math.sin(lean) * Math.sin(toward), Math.cos(lean), -Math.sin(lean) * Math.cos(toward)];
  c.q = qFromHeading(heading, n);
  const x = at ? at[0] : c.pos[0], z = at ? at[1] : c.pos[2];
  c.pos = [x, groundAt(on, x, z, -1, g).h + high, z];
  c.vel = [0, 0, 0]; c.w = [0, 0, 0];
  return c;
}

interface Tally { touch: number; clear: number; first: number; later: number; grazed: number; twice: number; passed: number }
const tally = (): Tally => ({ touch: 0, clear: 0, first: 0, later: 0, grazed: 0, twice: 0, passed: 0 });
/** Steps the car one substep and holds each wheel to its line: it touches where the line comes into the ground within
 *  its reach, and meets it where the line first comes into it. Where the line only grazes the ground (`grazes`) the
 *  wheel may miss that, and on ground that steps (`steps`) it may meet the ground where the line comes into it later;
 *  each is counted, with how deep into the ground the line went where it was passed (`passed`). */
function judge(c: Car, n: Tally, at: string, steps: boolean): void {
  const pos = [...c.pos], hints = c.wheel.map(w => w.hint);
  carStep(c, NOTHING, H, RAW);
  for (let i = 0; i < 4; i++) {
    const L = lineOf(c, i, pos, hints[i]!), w = c.wheel[i]!, first = L.crossings[0] ?? Infinity, where = `${at}: wheel ${i}`;
    if (w.contact) {
      n.touch++;
      const t = along(c, i, L.top);
      assert.ok(first <= L.reach, `${where} touches, and its line is clear of the ground to the end of its reach`);
      if (L.crossings.length > 1) n.twice++;
      if (Math.abs(t - first) <= NEAR) { n.first++; continue; }
      // a later crossing: the line came out of the ground between the two
      assert.ok(L.crossings.some(x => Math.abs(t - x) <= NEAR), `${where} meets the ground ${t.toFixed(6)} m down its line, where the line does not come into it (it does at ${L.crossings.map(x => x.toFixed(6)).join(', ')})`);
      const passed = L.deepest(first, t - NEAR);
      n.passed = Math.max(n.passed, passed);
      if (passed <= grazes(c)) { n.grazed++; continue; }
      // where the ground steps (where the road's samples meet on the inside of a corner, and at the edge of two grounds
      // whose bumps are of other heights)
      assert.ok(steps, `${where} meets the ground ${t.toFixed(6)} m down its line, and passed where the line came into it at ${first.toFixed(6)} m and went ${(passed * 1000).toFixed(2)} mm into it`);
      n.later++;
    } else {
      n.clear++;
      if (!(first < L.reach - NEAR)) continue;
      const passed = L.deepest(first, L.reach);
      n.passed = Math.max(n.passed, passed);
      assert.ok(passed <= grazes(c), `${where} does not touch, and its line comes into the ground ${first.toFixed(4)} m down it, within its reach of ${L.reach.toFixed(4)} m, and goes ${(passed * 1000).toFixed(2)} mm into it`);
      n.grazed++;
    }
  }
}

test('a wheel meets the ground where its line first comes into it: over the mountainside and in a cut, leant and level', () => {
  const n = tally();
  // where the car was thrown, and on the slope beside it; and both walls of a cut on SWITCHBACKS, at 2 in 1. Leant up
  // to 74°, where the wheels are still looked for.
  for (const [on, s, d] of [[st, 9169.8, -8.93], [st, 9169.8, -14], [st, 9100, 9], [cut, 4540, -7], [cut, 4540, 7]] as const)
    for (const high of [-0.6, -0.3, 0, 0.3, 0.6, 1, 2, 4, 8, 16]) for (const lean of [0, 15, 30, 45, 60, 70, 74])
      for (let k = 0; k < 8; k++) for (const heading of [0, Math.PI / 2])
        judge(carAt(on, s, d, high, lean * DEG, k * Math.PI / 4, heading), n, `s ${s}, d ${d}, ${high} m up, leant ${lean}° toward ${k * 45}°, heading ${heading}`, true);
  // a later crossing is where the ground steps, and rare, as is a graze: before 2026-12-10 wheels 17 m over the ground
  // touched
  assert.ok(n.touch > 5000 && n.clear > 5000 && n.later + n.grazed <= n.touch / 1000, JSON.stringify(n));
});

/** The pad, its ground `height` on a grid of `cell` metres from (0, 0) to (size, size). */
function padWith(height: (x: number, z: number) => number, cell: number, size: number): Stage {
  const pad = makePad('gravel'), m = Math.round(size / cell) + 1, h = new Float32Array(m * m);
  for (let iz = 0; iz < m; iz++) for (let ix = 0; ix < m; ix++) h[ix + iz * m] = height(ix * cell, iz * cell);
  pad.grid = { nx: m, nz: m, cell, h, dm: new Float32Array(m * m).fill(1e6), steep: 0 };
  pad.grid.steep = steepest(pad.grid);
  return pad;
}
/** The pad tilted: its ground is sx x + sz z. */
function tilted(sx: number, sz: number): Stage {
  const pad = makePad('gravel'), S = pad.grid.cell;
  pad.grid.h.set([0, sx * S, sz * S, (sx + sz) * S]);
  pad.grid.steep = steepest(pad.grid);
  return pad;
}
const BARE: GroundZone = { kind: 'gravel', rough: 0, drag: 0, heap: 0 };

test('on a tilted plane, a wheel meets it where the closed form puts it, and soft ground lowered by its sinking likewise', () => {
  // the ground h = sx x + sz z: the line from the top (x, y, z) down u meets it at t = (y - h(x, z)) / (uy - sx ux - sz uz)
  let checked = 0, steep = 0;
  for (const [sx, sz] of [[0, 0], [0.3, 0], [0, -0.7], [1, 1], [2, 0], [-1.5, 2.5]] as const) {
    const pad = tilted(sx, sz);
    assert.ok(Math.abs(pad.grid.steep - Math.hypot(sx, sz)) < 1e-9, 'the grid\'s steepest is the plane\'s slope');
    for (const lean of [0, 10, 25, 40, 60]) for (let k = 0; k < 8; k++) for (const high of [0.2, 0.4, 0.6]) {
      const c = carAt(pad, 0, 20000, high, lean * DEG, k * Math.PI / 4, 0.3);
      c.ground = [BARE, BARE, BARE];
      const pos = [...c.pos];
      carStep(c, NOTHING, H, RAW);
      for (let i = 0; i < 4; i++) {
        const w = c.wheel[i]!, L = lineOf(c, i, pos, -1), up = c.up, top = L.top, at = `slope ${sx}, ${sz}, leant ${lean}° toward ${k * 45}°, ${high} m up: wheel ${i}`;
        const fall = up[1] - sx * up[0] - sz * up[2], inside = top[1] <= sx * top[0] + sz * top[2];
        const t = inside ? 0 : (top[1] - sx * top[0] - sz * top[2]) / fall, meets = inside || (fall > 0 && t < L.reach);
        assert.equal(w.contact, meets, `${at}: the closed form ${meets ? 'meets' : 'does not meet'} the ground (t ${t.toFixed(4)}, reach ${L.reach.toFixed(4)})`);
        if (!meets) continue;
        assert.ok(Math.abs(along(c, i, top) - t) <= NEAR, `${at}: met ${along(c, i, top).toFixed(6)} m down the line, the closed form ${t.toFixed(6)}`);
        checked++;
        // κ, the slope along the lean times the lean's tangent: the two reads of the ground that this was found from
        // before 2026-12-10 were off by κ² of the depth
        if (Math.abs(1 - fall / up[1]) > 0.5) steep++;
      }
    }
  }
  assert.ok(checked > 1000 && steep > 100, `${checked} met, ${steep} of them with κ over a half`);

  // the Moon's soft ground, the plane at 0.3: the car stands on it held, and sinks; a wheel meets the ground as low as
  // it sank
  const pad = tilted(0.3, 0), soft: GroundZone = { ...BARE, soil: MOON_LAND.soil! };
  for (const lean of [0, 6]) {
    // set down square to the plane, and leant further across it by `lean`
    const c = makeCar(pad, setUpFor(ELECTRIC, MOON.gravity), MOON), a = Math.atan(0.3) + lean * DEG, n = [-Math.sin(a), Math.cos(a), 0] as const;
    placeCar(c, 0, 20000);
    c.ground = [soft, soft, soft];
    c.q = qFromHeading(0.4, [n[0], n[1], n[2]]);
    c.pos = [c.pos[0] + n[0] * (c.rideH + 0.02), 0.3 * c.pos[0] + n[1] * (c.rideH + 0.02), c.pos[2]];
    for (let k = 0; k < 240; k++) { c.hold = true; carStep(c, NOTHING, 1 / 60, RAW); }
    const pos = [...c.pos];
    carStep(c, NOTHING, H, RAW);
    let sunk = 0;
    for (let i = 0; i < 4; i++) {
      const w = c.wheel[i]!, up = c.up, top = lineOf(c, i, pos, -1, w.sink).top;
      const t = (top[1] - 0.3 * top[0] + w.sink) / (up[1] - 0.3 * up[0]);
      assert.ok(w.contact && Math.abs(along(c, i, top) - t) <= NEAR, `leant ${lean}°, wheel ${i}: sunk ${w.sink.toFixed(4)} m, met ${along(c, i, top).toFixed(6)} m down its line, the closed form ${t.toFixed(6)}`);
      if (w.sink > 0.005) sunk++;
    }
    assert.equal(sunk, 4, 'each wheel sank into the soft ground');
  }
});

test('over a ridge that its line crosses twice, and a cliff, a wheel meets the ground where its line first comes into it', () => {
  // a fin 1 m high and 0.1 m wide on the top, its sides at 20 in 1, across x = 18, that a leaning line goes through and
  // out of before it comes down to the ground beyond; and a cliff of 0.75 m at 15 in 1. (Within 9 m of the pad's road
  // across it, at x = 0, the ground is the road's.)
  const ridge = padWith(x => (x >= 17.999 && x <= 18.101 ? 1 : 0), 0.05, 24), cliff = padWith(x => (x >= 18.049 ? 0.75 : 0), 0.05, 24);
  assert.ok(Math.abs(ridge.grid.steep - 20) < 1e-3 && Math.abs(cliff.grid.steep - 15) < 1e-3, `${ridge.grid.steep}, ${cliff.grid.steep}`);
  for (const [name, on] of [['ridge', ridge], ['cliff', cliff]] as const) {
    const n = tally();
    for (let x = 16.4; x <= 19.6; x += 0.05) for (const high of [-0.1, 0.15, 0.4]) for (const lean of [0, 2, 5, 25, 45, 65])
      for (const toward of [Math.PI / 2, -Math.PI / 2]) {
        const c = carAt(on, 0, 20000, 0, lean * DEG, toward, Math.PI / 2, [x, 12]);
        c.pos[1] = high;      // over the base, wherever the fin is
        c.ground = [BARE, BARE, BARE];
        judge(c, n, `${name}: x ${x.toFixed(2)}, ${high} m up, leant ${lean}° toward ${toward.toFixed(2)}`, false);
      }
    // on these grounds, which do not step, every meeting is the first but where the line grazes an edge; and there are
    // lines that go through the fin and out before they come down to the ground beyond
    assert.ok(n.touch > 500 && n.grazed <= n.touch / 100 && (name === 'cliff' || n.twice >= 10), `${name}: ${JSON.stringify(n)}`);
  }
});

test('a wheel pushes at most as its spring, its bump stop and its anti-roll bar do pressed in to its top', () => {
  // the car level, low in the ground, and still: no damper; past its top, the body is in the ground and pushes it out
  let pressed = 0;
  for (const high of [-0.2, -0.4, -0.6, -0.8]) {
    const c = carAt(st, 9100, 0, high, 0, 0, 0);
    carStep(c, NOTHING, H, RAW);
    for (let i = 0; i < 4; i++) {
      const w = c.wheel[i]!, reach = w.free + c.spec.R, arb = w.front ? c.su.arbF : c.su.arbR;
      const most = w.k * reach + c.spec.bumpStop * Math.max(0, reach - w.cmax) + arb * (w.cmax + 0.03);
      assert.ok(w.contact && w.load <= most * (1 + 1e-9), `${high} m: wheel ${i} pushes ${w.load.toFixed(0)} N, more than the ${most.toFixed(0)} N it can at its top`);
      if (w.load > 0.9 * most) pressed++;
    }
  }
  assert.ok(pressed >= 8, 'the lower cars are pressed in to the wheels\' tops');
});

test('the car on its side over the mountainside, as it was before the tick that threw it, gains no more speed than gravity gives', () => {
  // its place, turn and motion at the start of that tick, to the last bit (the race itself does not run here)
  const c = makeCar(st, car, EARTH);
  placeCar(c, 9169.80075056996, -8.928642730649308);
  c.pos = [2320.2241517108473, -583.0230465115629, 774.63363783545];
  c.q = [0.08913919659403398, 0.47560085593347495, -0.6126345011299712, 0.6249295940273172];
  c.vel = [-4.868374206164219, -0.29982772579185724, -15.45450458072401];
  c.w = [9.697150173784774, 0.9045076907740635, 5.139258180390076];
  c.wheel[2].omega = c.wheel[3].omega = 18.65634835819622;
  const before = Math.hypot(...c.vel);
  for (let tick = 0; tick < 6; tick++) {
    const was = Math.hypot(...c.vel);
    carStep(c, { steer: 0, throttle: 1, brake: 0, handbrake: false, analog: false }, 1 / 60, { aids: true, auto: true });
    assert.ok(c.speed <= was + EARTH.gravity / 60 + 1e-9, `tick ${tick}: from ${was.toFixed(2)} to ${c.speed.toFixed(2)} m/s`);
    assert.equal(c.onGround, 0, 'its wheels are 15 m or more from the ground');
  }
  assert.ok(Math.abs(c.speed - before) < 1);
});
