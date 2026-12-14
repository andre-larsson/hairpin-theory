// Walls (src/sim/physics.ts: collideWalls; src/sim/world.ts: wallIndex): a wall is met as a circle of its r at the
// point of its line nearest a car's circle, so a car hit square on is struck as by a post there; a car driven at a
// wall, square or at a glance, never comes through it; and the index lists every wall a circle can touch in the cell
// its middle is in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, type Environment } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { WALL_REACH, type Stage } from '../src/sim/stage.ts';
import { RALLY_CAR, VEHICLES, type Vehicle } from '../src/sim/vehicle.ts';
import { wallIndex } from '../src/sim/world.ts';
import { makePad, padCar, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };

function settled(vehicle: Vehicle, env: Environment, pad: Stage): Car {
  const c = padCar(pad, vehicle, env);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, NOTHING, RAW, H);
  c.hold = false;
  return c;
}
const moving = (c: Car, vx: number, vz: number): void => {
  const v = Math.hypot(vx, vz);
  c.vel = [vx, 0, vz]; c.speed = v; c.speedF = v;
  for (const w of c.wheel) w.omega = v / c.spec.R;
};
/** A point `ahead` m in front of the car and `aside` m to its right. */
const at = (c: Car, ahead: number, aside: number): [number, number] => [c.pos[0] + c.fwd[0] * ahead + c.right[0] * aside, c.pos[2] + c.fwd[2] * ahead + c.right[2] * aside];
/** How far (x, z) is from the line from a to b, and on which side (+1: to its left, going from a to b). */
function fromLine(a: [number, number], b: [number, number], x: number, z: number): number {
  const ex = b[0] - a[0], ez = b[1] - a[1];
  return ((x - a[0]) * ez - (z - a[1]) * ex) / Math.hypot(ex, ez);
}

test('every car\'s circle is within the reach that the walls\' cells allow for', () => {
  for (const v of VEHICLES) assert.ok(v.bumperR < WALL_REACH, `${v.id}: ${v.bumperR} m`);
});

test('the index lists every wall that a circle of WALL_REACH can touch, in the cell its middle is in', () => {
  let seed = 7;
  const R = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list: number[] = [];
  for (let i = 0; i < 200; i++) { const x = 100 + R() * 400, z = 100 + R() * 400, a = R() * 6.3, l = 0.5 + R() * 30; list.push(x, z, x + Math.cos(a) * l, z + Math.sin(a) * l, R() * 0.5); }
  const w = wallIndex(list, 8, 80);
  for (let k = 0; k < 20000; k++) {
    const x = 90 + R() * 440, z = 90 + R() * 440, cell = w.map.get(Math.floor(x / 8) + Math.floor(z / 8) * 80) ?? [];
    for (let i = 0; i < list.length; i += 5) {
      // the distance from (x, z) to the segment, written out again
      const ax = list[i]!, az = list[i + 1]!, ex = list[i + 2]! - ax, ez = list[i + 3]! - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
      if (d < list[i + 4]! + WALL_REACH) assert.ok(cell.includes(i), `a wall ${d.toFixed(2)} m away is not in the cell`);
    }
  }
});

test('a wall hit square on strikes a car as a post of its thickness would, at the point nearest it', () => {
  // the same car, at 12 m/s, once at a wall across its way 4 m ahead and once at a post 4 m ahead of radius r
  const r = 0.2, wall = makePad('tarmac'), post = makePad('tarmac');
  const a = settled(RALLY_CAR, EARTH, wall), b = settled(RALLY_CAR, EARTH, post);
  const p = at(a, 4, -10), q = at(a, 4, 10);
  wall.walls = wallIndex([p[0], p[1], q[0], q[1], r], 8, 1 << 20);
  const [x, z] = at(b, 4, 0);
  post.obst.list.push(x, z, r); post.obst.w = 1 << 20; post.obst.map.set(Math.floor(x / 8) + Math.floor(z / 8) * post.obst.w, [0]);
  moving(a, a.fwd[0] * 12, a.fwd[2] * 12); moving(b, b.fwd[0] * 12, b.fwd[2] * 12);
  let hitA = -1, hitB = -1;
  for (let i = 0; i < 240; i++) {
    step(a, NOTHING, RAW, H); step(b, NOTHING, RAW, H);
    if (hitA < 0 && a.damage > 0) hitA = i;
    if (hitB < 0 && b.damage > 0) hitB = i;
    if (hitA >= 0 && hitB >= 0) break;
  }
  assert.ok(hitA > 0, 'the wall struck the car');
  assert.equal(hitA, hitB, 'on the same step');
  // the first blow, which a car that comes square on takes at the wall's point straight ahead: the post stands where
  // the car was aimed before it moved, and as it moves it drifts by a hair, so the two agree to that hair
  assert.ok(Math.abs(a.damage - b.damage) < 1e-6 * b.damage, `damage ${a.damage} and ${b.damage}`);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.vel[i]! - b.vel[i]!) < 1e-3, `velocity ${a.vel} and ${b.vel}`);
  assert.ok(Math.abs(b.vel[2]) < 0.2 * 12, 'and the car was stopped');
});

test('a car driven at a wall, square on or at a glance, never comes through it', () => {
  for (const [angle, v] of [[90, 30], [45, 40], [20, 46], [5, 46]] as const) {
    const pad = makePad('tarmac'), c = settled(RALLY_CAR, EARTH, pad), r = 0.25;
    // a wall 6 m ahead, turned so that the car meets it at `angle` degrees
    const t = (90 - angle) * Math.PI / 180, m = at(c, 6, 0), ux = c.fwd[0] * Math.sin(t) + c.right[0] * Math.cos(t), uz = c.fwd[2] * Math.sin(t) + c.right[2] * Math.cos(t);
    const a: [number, number] = [m[0] - ux * 60, m[1] - uz * 60], b: [number, number] = [m[0] + ux * 60, m[1] + uz * 60];
    pad.walls = wallIndex([a[0], a[1], b[0], b[1], r], 8, 1 << 20);
    const side = Math.sign(fromLine(a, b, c.pos[0], c.pos[2]));
    moving(c, c.fwd[0] * v, c.fwd[2] * v);
    let least = Infinity;
    for (let i = 0; i < 2 / H; i++) {
      step(c, NOTHING, RAW, H);
      // each of the car's three circles stays on its side, its edge no nearer the line than the wall's r
      for (const k of [-1, 0, 1]) {
        const [x, z] = at(c, k * c.spec.bumperStep, 0), d = side * fromLine(a, b, x, z);
        least = Math.min(least, d - c.spec.bumperR - r);
      }
    }
    assert.ok(least > -0.15, `at ${angle}° and ${v} m/s a circle came ${(-least).toFixed(2)} m into the wall`);
    assert.ok(c.damage > 0 || angle < 10, `at ${angle}°: no blow`);
  }
});
