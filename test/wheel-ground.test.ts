// Where a wheel meets the ground (docs/notes/driving.md, "A wheel that met the ground far off"): the electric car on COL
// DESCENT in rain, driven with keys at 1.15 of the pace, was on its side in the air 16 m over the mountainside below
// the road; as it turned past 75° from upright its wheels were taken to meet the ground 25 m into it, and in one tick
// it was thrown from 16 to 60 m/s, and then to 782 m/s with its tyres at 12,611 °C. The wheel's meeting is held here
// to a march along its reach, and its push to what its spring, bump stop and anti-roll bar give at its top.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { FLAT_DROP, carStep, makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { COURSES, groundAt, type Ground, type Stage } from '../src/sim/stage.ts';
import { qFromHeading } from '../src/sim/util.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const st = generateStage(COURSES.find(d => d.id === 'col-descent')!, EARTH.land), car = setUpFor(ELECTRIC, EARTH.gravity);
const RAY_GAP = 0.5;      // physics.ts's, written out again: a change there must change the test on purpose
const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true };
const g = {} as Ground, ground = (x: number, z: number): number => groundAt(st, x, z, -1, g).h;

/** Each wheel's top, as physics.ts takes it, its reach down the car's up axis, and how far along that reach the line
 *  is in the ground at its deepest (below 0: all of it is above the ground), by a march of a millimetre at a time. */
function reachOf(c: Car, i: number): { reach: number; deepest: number } {
  const w = c.wheel[i]!, sp = c.spec, r = c.right, u = c.up, f = c.fwd, P = c.pos;
  const x = P[0] + r[0] * w.lx + u[0] * sp.top - f[0] * w.lz, y = P[1] + r[1] * w.lx + u[1] * sp.top - f[1] * w.lz, z = P[2] + r[2] * w.lx + u[2] * sp.top - f[2] * w.lz;
  const reach = w.free + sp.R - FLAT_DROP * c.parts.flat[i]!;
  let deepest = -Infinity;
  for (let t = 0; t <= reach; t += 0.001) deepest = Math.max(deepest, ground(x - u[0] * t, z - u[2] * t) - (y - u[1] * t));
  return { reach, deepest };
}

/** The car at s along the stage and d to the right of its middle, `high` metres over the ground there, its up axis
 *  leant `lean` from upright toward the heading `toward`, and itself headed `heading`; still. */
function carAt(s: number, d: number, high: number, lean: number, toward: number, heading: number): Car {
  const c = makeCar(st as Stage, car, EARTH);
  placeCar(c, s, d);
  const n: [number, number, number] = [Math.sin(lean) * Math.sin(toward), Math.cos(lean), -Math.sin(lean) * Math.cos(toward)];
  c.q = qFromHeading(heading, n);
  c.pos = [c.pos[0], ground(c.pos[0], c.pos[2]) + high, c.pos[2]];
  c.vel = [0, 0, 0]; c.w = [0, 0, 0];
  return c;
}

test('a wheel meets the ground where a march along its reach does, and no further: over the mountainside, leant and level', () => {
  let met = 0, missed = 0, judged = 0, touched = 0;
  const DEG = Math.PI / 180;
  // where the car was thrown, and on the slope beside it; leant up to 74°, where the wheels are still taken to touch
  for (const [s, d] of [[9169.8, -8.93], [9169.8, -14], [9100, 9]] as const)
    for (const high of [-0.6, -0.3, 0, 0.3, 0.6, 1, 2, 4, 8, 16]) for (const lean of [0, 15, 30, 45, 60, 70, 74])
      for (let k = 0; k < 8; k++) for (const heading of [0, Math.PI / 2]) {
        const c = carAt(s, d, high, lean * DEG, k * Math.PI / 4, heading), pos = [...c.pos] as const;
        carStep(c, NOTHING, H, RAW);
        c.pos = [pos[0], pos[1], pos[2]];      // the place the substep took the wheels from: its axes are still c.right, c.up, c.fwd
        for (let i = 0; i < 4; i++) {
          const { deepest } = reachOf(c, i);
          // the ground under a wheel is rough by a few centimetres, which the march does not see: judge clear cases
          if (!(Math.abs(deepest) > 0.1)) continue;
          judged++;
          if (deepest > 0) { if (c.wheel[i]!.contact) met++; else assert.fail(`s ${s}, d ${d}, ${high} m up, leant ${lean}° toward ${k * 45}°, heading ${heading}: wheel ${i}'s reach is ${deepest.toFixed(2)} m into the ground, and it does not touch`); }
          else if (!c.wheel[i]!.contact) missed++;
          // on a steep slope a wheel can touch with its reach a little clear of the ground: the two guesses that find
          // where it meets the ground are trusted while they are RAY_GAP or less apart across it, so that the
          // reference holds; past that, never (before 2026-12-10, wheels 17 m over the ground touched)
          else if (-deepest > RAY_GAP) assert.fail(`s ${s}, d ${d}, ${high} m up, leant ${lean}° toward ${k * 45}°, heading ${heading}: wheel ${i}'s reach stays ${(-deepest).toFixed(2)} m above the ground, and it touches with ${c.wheel[i]!.load.toFixed(0)} N`);
          else touched++;
        }
      }
  assert.ok(judged > 10000 && met > 1000 && missed > 1000 && touched < 10, `judged ${judged}, of them met ${met}, missed ${missed} and touched clear of the ground ${touched}`);
});

test('a wheel pushes at most as its spring, its bump stop and its anti-roll bar do pressed in to its top', () => {
  // the car level, low in the ground, and still: no damper; past its top, the body is in the ground and pushes it out
  let pressed = 0;
  for (const high of [-0.2, -0.4, -0.6, -0.8]) {
    const c = carAt(9100, 0, high, 0, 0, 0);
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
  const c = makeCar(st as Stage, car, EARTH);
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
