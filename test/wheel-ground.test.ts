// Where a wheel meets the ground (docs/notes/driving.md, "A wheel that met the ground far off"): the electric car on COL
// DESCENT in rain, driven with keys at 1.15 of the pace, was on its side in the air 16 m over the mountainside below
// the road; as it turned past 75° from upright its wheels were taken to meet the ground 25 m into it, and in one tick
// it was thrown from 16 to 60 m/s, and then to 782 m/s with its tyres at 12,611 °C. The wheel's meeting is held here
// to a march along its reach, there and in a cut on SWITCHBACKS, and its push to what its spring, bump stop and
// anti-roll bar give at its top.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { FLAT_DROP, carStep, makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { COURSES, groundAt, type Ground, type Stage } from '../src/sim/stage.ts';
import { qFromHeading } from '../src/sim/util.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const course = (id: string): Stage => generateStage(COURSES.find(d => d.id === id)!, EARTH.land);
const st = course('col-descent'), cut = course('switchbacks'), car = setUpFor(ELECTRIC, EARTH.gravity);
const RAY_GAP = 0.5;      // physics.ts's, written out again: a change there must change the test on purpose
const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true };
const g = {} as Ground, groundOf = (on: Stage, x: number, z: number): number => groundAt(on, x, z, -1, g).h;

/** Each wheel's top, as physics.ts takes it; along its reach down the car's up axis, how far the line is in the
 *  ground at its deepest (below 0: all of it is above the ground), where it first comes into it (Infinity: nowhere),
 *  and whether it is in it all along the last 0.1 m of height of its reach, where the tyre is, by a march of a
 *  millimetre at a time; and how far apart across the ground physics.ts's two guesses of where it meets the ground
 *  are: the first at the height of the ground straight below the top, the second at that read there. */
function reachOf(c: Car, i: number): { deepest: number; last: boolean; first: number; gap: number; top: [number, number, number] } {
  const w = c.wheel[i]!, sp = c.spec, r = c.right, u = c.up, f = c.fwd, P = c.pos, on = c.st;
  const x = P[0] + r[0] * w.lx + u[0] * sp.top - f[0] * w.lz, y = P[1] + r[1] * w.lx + u[1] * sp.top - f[1] * w.lz, z = P[2] + r[2] * w.lx + u[2] * sp.top - f[2] * w.lz;
  const reach = w.free + sp.R - FLAT_DROP * c.parts.flat[i]!;
  const under = (t: number): number => groundOf(on, x - u[0] * t, z - u[2] * t) - (y - u[1] * t);
  let deepest = -Infinity, first = Infinity, last = true;
  for (let t = 0; t <= reach; t += 0.001) {
    const d = under(t);
    deepest = Math.max(deepest, d);
    if (d > 0 && first === Infinity) first = t;
    if (t >= reach - 0.1 / u[1] && !(d > 0)) last = false;
  }
  const t0 = (y - groundOf(on, x, z)) / u[1], t1 = (y - groundOf(on, x - u[0] * t0, z - u[2] * t0)) / u[1];
  return { deepest, last: last && under(reach) > 0, first, gap: Math.abs(t1 - t0) * Math.hypot(u[0], u[2]), top: [x, y, z] };
}

/** The car at s along the stage and d to the right of its middle, `high` metres over the ground there, its up axis
 *  leant `lean` from upright toward the heading `toward`, and itself headed `heading`; still. */
function carAt(on: Stage, s: number, d: number, high: number, lean: number, toward: number, heading: number): Car {
  const c = makeCar(on, car, EARTH);
  placeCar(c, s, d);
  const n: [number, number, number] = [Math.sin(lean) * Math.sin(toward), Math.cos(lean), -Math.sin(lean) * Math.cos(toward)];
  c.q = qFromHeading(heading, n);
  c.pos = [c.pos[0], groundOf(on, c.pos[0], c.pos[2]) + high, c.pos[2]];
  c.vel = [0, 0, 0]; c.w = [0, 0, 0];
  return c;
}

/** The least and the most height of the ground within `r` across of (x, z), read on a grid of 5 cm. */
function heightsNear(on: Stage, x: number, z: number, r: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (let a = -r; a <= r; a += 0.05) for (let b = -r; b <= r; b += 0.05) if (a * a + b * b <= r * r) { const h = groundOf(on, x + a, z + b); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return [lo, hi];
}

test('a wheel meets the ground where a march along its reach does, and no further: over the mountainside, leant and level', () => {
  let met = 0, missed = 0, judged = 0, touched = 0, found = 0, contacts = 0;
  const DEG = Math.PI / 180;
  // where the car was thrown, and on the slope beside it; and both walls of a cut on SWITCHBACKS, at 2 in 1. Leant up
  // to 74°, where the wheels are still looked for.
  for (const [on, s, d] of [[st, 9169.8, -8.93], [st, 9169.8, -14], [st, 9100, 9], [cut, 4540, -7], [cut, 4540, 7]] as const)
    for (const high of [-0.6, -0.3, 0, 0.3, 0.6, 1, 2, 4, 8, 16]) for (const lean of [0, 15, 30, 45, 60, 70, 74])
      for (let k = 0; k < 8; k++) for (const heading of [0, Math.PI / 2]) {
        const c = carAt(on, s, d, high, lean * DEG, k * Math.PI / 4, heading), pos = [...c.pos] as const;
        carStep(c, NOTHING, H, RAW);
        c.pos = [pos[0], pos[1], pos[2]];      // the place the substep took the wheels from: its axes are still c.right, c.up, c.fwd
        for (let i = 0; i < 4; i++) {
          const { deepest, last, first, gap, top } = reachOf(c, i), w = c.wheel[i]!, u = c.up, at = `s ${s}, d ${d}, ${high} m up, leant ${lean}° toward ${k * 45}°, heading ${heading}: wheel ${i}`;
          if (w.contact) {
            contacts++;
            const along = (top[0] - w.cpx) * u[0] + (top[1] - w.cpy) * u[1] + (top[2] - w.cpz) * u[2];
            // Where it touches, it meets the ground at a height that the ground has within RAY_GAP across of where it
            // meets it, to the ground's roughness (a few centimetres, and its ruts); pressed in to its top, the ground
            // within RAY_GAP across of that top is above it. The two guesses that find where it meets the ground are
            // trusted while they are RAY_GAP or less apart across it, so that the reference holds: on a steep slope it
            // can touch with its reach a little clear of the ground. Before 2026-12-10, wheels 17 m over it touched.
            if (along < 1e-9) {
              const [, hi] = heightsNear(c.st, top[0], top[2], RAY_GAP);
              assert.ok(hi > top[1] - 0.1, `${at} is pressed in to its top, ${(top[1] - hi).toFixed(2)} m over the ground within ${RAY_GAP} m of it`);
            } else {
              const [lo, hi] = heightsNear(c.st, w.cpx, w.cpz, RAY_GAP);
              assert.ok(w.cpy >= lo - 0.1 && w.cpy <= hi + 0.1, `${at} meets the ground at ${w.cpy.toFixed(2)} m, where within ${RAY_GAP} m the ground is from ${lo.toFixed(2)} to ${hi.toFixed(2)} m; its reach is ${(-deepest).toFixed(2)} m clear of the ground`);
            }
            // where the guesses are far apart, it meets the ground where the march first comes into it
            if (gap > RAY_GAP && first < Infinity) {
              assert.ok(Math.abs(along - first) <= 0.1 / u[1], `${at} meets the ground ${along.toFixed(3)} m along its reach, the march ${first.toFixed(3)} m`);
              found++;
            }
          }
          // A wheel touches where the end of its reach, its tyre, is in the ground, and not where all of its reach is
          // clear of it; where its top is in the ground and its tyre out of it, the body is in the ground. The ground
          // under a wheel is rough by a few centimetres, which the march does not see, and which along a line that
          // leans far is more: judge clear cases.
          if (last) {
            judged++;
            if (w.contact) met++; else assert.fail(`${at}: its reach is in the ground all along its last ${(0.1 / u[1]).toFixed(2)} m, and it does not touch`);
            continue;
          }
          if (!(deepest < -0.1)) continue;
          judged++;
          if (!w.contact) missed++; else touched++;
        }
      }
  // the count of those that touched with their reach clear of the ground is for the message: each was held above
  assert.ok(judged > 10000 && met > 1000 && missed > 1000 && found > 200, `judged ${judged}, of them met ${met}, missed ${missed} and touched clear of the ground ${touched}; of ${contacts} that touched, ${found} far from both guesses`);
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
