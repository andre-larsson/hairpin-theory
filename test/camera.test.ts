// The cameras, as numbers: the chase camera and the look that turns it around the car, the driver's eye in the
// cabin, the bonnet, the cameras beside the road for a replay; and the cabin that the driver's eye sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { STAGES, groundAt, roadAt, type Ground, type Stage } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { AHEAD, CAMERAS, REPLAY_CAMERAS, SEAT, createChaser, easeLook, postOf, type Look, type Shot } from '../src/render/camera.ts';
import type { MeshData } from '../src/render/mesh.ts';
import { CG, DIALS, DIAL_R, PANEL_AT, SEAT_X, SEGMENTS, WHEEL_HUB, buildCockpit, buildDials, buildNeedle, buildSegments, buildSteeringWheel, gearSign, needleAngle } from '../src/render/models.ts';
import { TILT_RANGE, ZOOM_RANGE, dragged, lookOf, zoomed } from '../src/input/look.ts';
import { LOOK_ZONE, padLook } from '../src/input/pad.ts';

let cut: Stage | undefined;
const stage = (): Stage => cut ??= generateStage(STAGES[0]!);
const carAt = (s: number, speed = 0): Car => {
  const c = makeCar(stage(), RALLY_CAR, EARTH);
  placeCar(c, s, 0);
  c.vel = [c.fwd[0] * speed, c.fwd[1] * speed, c.fwd[2] * speed]; c.speed = speed; c.speedF = speed;
  return c;
};
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const look = (yaw: number, pitch = 0, zoom = 1): Look => ({ yaw, pitch, zoom });
const shot = (car: Car, mode: Shot extends never ? never : Parameters<ReturnType<typeof createChaser>['follow']>[1], l: Look = AHEAD): Shot => createChaser().follow(car, mode, l, 1 / 60, true);
/** A point as the car has it: to its right, above and behind its centre of mass. */
const inCar = (car: Car, p: Vec3): Vec3 => { const d = sub(p, car.pos); return [dot(d, car.right), dot(d, car.up), -dot(d, car.fwd)]; };
const positions = (d: MeshData): Vec3[] => { const f = new Float32Array(d.verts.buffer, d.verts.byteOffset, d.nv * 8); return Array.from({ length: d.nv }, (_, i) => [f[i * 8]!, f[i * 8 + 1]!, f[i * 8 + 2]!] as Vec3); };

test('the cameras that C goes through: the chase camera first, and a replay starts beside the road', () => {
  assert.deepEqual([...CAMERAS], ['chase', 'cockpit', 'bonnet']);
  assert.deepEqual([...REPLAY_CAMERAS], ['trackside', 'chase', 'cockpit', 'bonnet']);
});

test('the chase camera stands behind the car, and the look turns it around the car', () => {
  const car = carAt(400, 20), g = {} as Ground;
  const behind = shot(car, 'chase'), at = inCar(car, behind.eye);
  assert.ok(at[2] > 5 && at[2] < 7 && Math.abs(at[0]) < 0.2 && at[1] > 1, `behind and above: ${at}`);
  assert.ok(inCar(car, behind.at)[2] < -4, 'it looks past the car, ahead');
  // to the right: the camera is on the car's left; behind: in front of the car, looking back over it
  const right = inCar(car, shot(car, 'chase', look(Math.PI / 2)).eye), back = shot(car, 'chase', look(Math.PI)), left = inCar(car, shot(car, 'chase', look(-Math.PI / 2)).eye);
  assert.ok(right[0] < -5 && Math.abs(right[2]) < 0.5, `looking right, it stands to the left: ${right}`);
  assert.ok(left[0] > 5 && Math.abs(left[2]) < 0.5, `looking left, to the right: ${left}`);
  assert.ok(inCar(car, back.eye)[2] < -5 && inCar(car, back.at)[2] > 4, 'looking back, in front of the car and looking past it to what follows');
  // as far from the car all the way round, and the car in the middle of the picture's width
  for (let a = -3; a <= 3; a += 0.5) {
    const s = shot(car, 'chase', look(a)), e = sub(s.eye, car.pos), d = sub(s.at, s.eye);
    assert.ok(Math.abs(Math.hypot(e[0], e[2]) - Math.hypot(sub(behind.eye, car.pos)[0], sub(behind.eye, car.pos)[2])) < 1e-9, `at ${a}`);
    assert.ok(Math.abs(e[0] * d[2] - e[2] * d[0]) < 1e-9, 'the car is on the line it looks along');
    assert.ok(s.eye[1] >= groundAt(car.st, s.eye[0], s.eye[2], car.hint, g).h + 0.7 - 1e-9, 'clear of the ground');
  }
  // a look down lifts it over the car, a look up takes it down to the ground and no further; the wheel takes it off
  const down = shot(car, 'chase', look(0, -1)), up = shot(car, 'chase', look(0, 5));
  assert.ok(down.eye[1] > behind.eye[1] + 3 && inCar(car, down.eye)[2] < at[2] - 1.5);
  assert.ok(up.eye[1] < behind.eye[1] && up.eye[1] >= groundAt(car.st, up.eye[0], up.eye[2], car.hint, g).h + 0.7 - 1e-9);
  const off = (l: Look): number => { const e = sub(shot(car, 'chase', l).eye, car.pos); return Math.hypot(e[0], e[2]); };
  assert.ok(Math.abs(off(look(0, 0, 2)) / off(AHEAD) - 2) < 1e-9);
  assert.ok(Math.abs(off(look(0, 0, 99)) / off(AHEAD) - 3) < 1e-9 && Math.abs(off(look(0, 0, 0.01)) / off(AHEAD) - 0.5) < 1e-9, 'no further than three times, no nearer than half');
  // while nothing moves, the look still turns it: a frame of no seconds
  const chaser = createChaser();
  chaser.follow(car, 'chase', AHEAD, 1 / 60, true);
  assert.ok(inCar(car, chaser.follow(car, 'chase', look(Math.PI / 2), 0, false).eye)[0] < -5);
});

test('the cockpit camera is the driver\'s eye, in the cabin, and the look turns the head', () => {
  for (const s of [300, 1500, 3100]) {
    const car = carAt(s, 10), ahead = shot(car, 'cockpit'), eye = inCar(car, ahead.eye);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(eye[k]! - SEAT[k]!) < 1e-9);
    assert.deepEqual(ahead.up, [...car.up], 'the cabin stands still around the eye');
    const d = sub(ahead.at, ahead.eye), fwd = dot(d, car.fwd) / len(d), upward = dot(d, car.up) / len(d);
    assert.ok(fwd > 0.99 && upward < 0 && upward > -0.1, 'ahead, and a little down at the road');
    for (const [yaw, way] of [[Math.PI / 2, car.right], [-Math.PI / 2, car.right.map(x => -x) as Vec3], [Math.PI, car.fwd.map(x => -x) as Vec3]] as [number, Vec3][]) {
      const t = shot(car, 'cockpit', look(yaw)), dir = sub(t.at, t.eye);
      assert.ok(dot(dir, way) / len(dir) > 0.99, `the head turned by ${yaw}`);
      assert.deepEqual(t.eye, ahead.eye);
    }
    const high = shot(car, 'cockpit', look(0, 9)), dir = sub(high.at, high.eye);
    assert.ok(dot(dir, car.up) / len(dir) < 0.95, 'the head does not tip over backward');
  }
  // the seat is in the cabin: left of the middle, under the roof, behind the screen and before the hoop of the cage
  assert.ok(SEAT[0] === SEAT_X && SEAT[0] < -0.2 && SEAT[0] > -0.6 && SEAT[1] + CG > 0.95 && SEAT[1] + CG < 1.25 && SEAT[2] > -0.2 && SEAT[2] < 0.35);
  assert.ok(shot(carAt(300), 'cockpit').near <= 0.15 && shot(carAt(300), 'bonnet').near <= 0.25);
});

test('the bonnet camera is over the bonnet, and looks where the driver looks', () => {
  const car = carAt(900, 15), s = shot(car, 'bonnet'), eye = inCar(car, s.eye);
  assert.ok(Math.abs(eye[0]) < 1e-9 && eye[2] < -0.8 && eye[1] + CG > 0.9);
  const back = shot(car, 'bonnet', look(Math.PI));
  assert.ok(dot(sub(back.at, back.eye), car.fwd) < -8);
});

test('the cameras beside the road stand clear of it, one for each stretch, on one side and the other', () => {
  const st = stage(), g = {} as Ground, sides: number[] = [];
  for (let s = 200; s < 3000; s += 170) {
    const p = postOf(st, s), q = roadAt(st, (Math.floor(s / 170) + 0.62) * 170), across = (p[0] - q.x) * -q.tz + (p[2] - q.z) * q.tx;
    assert.ok(Math.abs(Math.abs(across) - q.hw - 5) < 1e-6, `${across} m from the road's middle, ${q.hw} to its edge`);
    assert.ok(p[1] > groundAt(st, p[0], p[2], q.i, g).h + 1.5, 'above the ground');
    assert.deepEqual(postOf(st, s + 100 - (s % 170)), p, 'the same camera for the whole stretch');
    sides.push(Math.sign(across));
  }
  assert.ok(sides.every((x, i) => i === 0 || x === -sides[i - 1]!), 'in turn');
  // it looks at the car, through a longer lens the further off the car is
  const near = carAt(170 * 3.6), far = carAt(170 * 3.02), a = shot(near, 'trackside'), b = shot(far, 'trackside');
  assert.deepEqual(a.eye, postOf(st, near.s)); assert.deepEqual(a.eye, b.eye);
  assert.ok(len(sub(a.at, near.pos)) < 0.5 && len(sub(b.at, far.pos)) < 0.5);
  assert.ok(b.fov < a.fov && a.fov <= 55 && b.fov >= 7, `${a.fov}° near, ${b.fov}° far`);
  assert.ok(Number.isFinite(postOf(st, -50)[1]) && Number.isFinite(postOf(st, st.length + 500)[1]), 'before the road and past its end');
});

test('a look comes in over a fifth of a second, the short way round', () => {
  let l = AHEAD;
  for (let i = 0; i < 12; i++) l = easeLook(l, look(Math.PI / 2), 1 / 60);
  assert.ok(l.yaw > 0.85 * Math.PI / 2 && l.yaw < Math.PI / 2, `after 0.2 s: ${l.yaw}`);
  // from the left to behind it goes on turning left, through the back, and not round by the front
  l = look(-Math.PI / 2);
  for (let i = 0; i < 6; i++) { l = easeLook(l, look(Math.PI), 1 / 60); assert.ok(l.yaw < -Math.PI / 2); }
  assert.deepEqual(easeLook(look(1, 0.2, 2), look(-1, 0, 1), 5), look(-1, 0, 1), 'a long frame goes all the way, and no further');
  assert.deepEqual(easeLook(look(1, 0.2, 2), look(-1, 0, 1), 0), look(1, 0.2, 2));
});

test('the keys, the stick and the mouse say where to look', () => {
  const drag = look(0.3, -0.1, 1.5);
  assert.deepEqual(lookOf(true, false, null, drag), look(-Math.PI / 2, 0, 1.5));
  assert.deepEqual(lookOf(false, true, 1, drag), look(Math.PI / 2, 0, 1.5), 'a key before the stick');
  assert.deepEqual(lookOf(true, true, null, drag), look(Math.PI, 0, 1.5), 'both: behind');
  assert.deepEqual(lookOf(false, false, -2, drag), look(-2, 0, 1.5));
  assert.equal(lookOf(false, false, null, drag), drag);
  // the stick: the way it is pushed is the way the driver looks
  const pad = (x: number, y: number) => ({ axes: [0, 0, x, y], buttons: [] });
  assert.equal(padLook(pad(0, 0)), null); assert.equal(padLook(pad(LOOK_ZONE * 0.7, LOOK_ZONE * 0.7)), null); assert.equal(padLook({ axes: [1], buttons: [] }), null);
  assert.ok(Math.abs(padLook(pad(1, 0))! - Math.PI / 2) < 1e-12 && Math.abs(padLook(pad(-1, 0))! + Math.PI / 2) < 1e-12);
  assert.equal(Math.abs(padLook(pad(0, 1))!), Math.PI); assert.equal(padLook(pad(0, -1)), 0);
  // the mouse: to the right turns right and up looks up, within what the head and the camera do
  const d = dragged(AHEAD, 0.25, -0.1);
  assert.ok(d.yaw > 1 && d.yaw < 1.1 && d.pitch > 0.2 && d.zoom === 1);
  assert.equal(dragged(AHEAD, 0, 9).pitch, TILT_RANGE[0]); assert.equal(dragged(AHEAD, 0, -9).pitch, TILT_RANGE[1]);
  let round = AHEAD;
  for (let i = 0; i < 40; i++) { round = dragged(round, 0.3, 0); assert.ok(Math.abs(round.yaw) <= Math.PI + 1e-9); }
  assert.ok(zoomed(AHEAD, 1).zoom > 1 && zoomed(AHEAD, -1).zoom < 1);
  assert.equal(zoomed(AHEAD, 99).zoom, ZOOM_RANGE[1]); assert.equal(zoomed(AHEAD, -99).zoom, ZOOM_RANGE[0]);
});

test('the cabin is inside the body, and nothing of it is at the driver\'s eye', () => {
  const eye: Vec3 = [SEAT[0], SEAT[1], SEAT[2]], near = shot(carAt(300), 'cockpit').near;
  for (const v of VEHICLES) {
    const cabin = buildCockpit(v), at = positions(cabin);
    assert.ok(cabin.nv > 500 && cabin.ni % 3 === 0);
    for (const p of at) assert.ok(Math.abs(p[0]) <= 0.78 && p[1] + CG >= 0.27 && p[1] + CG <= 1.36 && p[2] >= -0.83 && p[2] <= 1.73, `${v.id}: ${p}`);      // the panels, and half a tube of the cage
    // every triangle, at its corners and its middle, is further from the eye than where the picture begins
    let least = Infinity;
    for (let i = 0; i < cabin.ni; i += 3) {
      const [a, b, c] = [at[cabin.idx[i]!]!, at[cabin.idx[i + 1]!]!, at[cabin.idx[i + 2]!]!];
      for (const p of [a, b, c, [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3] as Vec3]) least = Math.min(least, len(sub(p, eye)));
    }
    assert.ok(least > near + 0.08, `${v.id}: the nearest of the cabin is ${least} m from the eye`);
  }
  // the wheel is before the driver, below the eye, and its rim clears the dashboard's panel
  const wheel = positions(buildSteeringWheel()), reach = Math.max(...wheel.map(p => Math.hypot(p[0], p[1])));
  assert.ok(reach > 0.15 && reach < 0.2 && wheel.every(p => Math.abs(p[2]) < 0.04));
  assert.ok(WHEEL_HUB[0] === SEAT_X && WHEEL_HUB[1] - CG < SEAT[1] - 0.2 && WHEEL_HUB[2] < SEAT[2] - 0.25 && PANEL_AT[2] < WHEEL_HUB[2] - 0.2 && PANEL_AT[0] === SEAT_X);
});

test('the dials: a needle from lower left clockwise to lower right, and a digit for every gear', () => {
  assert.ok(Math.abs(needleAngle(0) - 225 * Math.PI / 180) < 1e-12 && Math.abs(needleAngle(1) + 45 * Math.PI / 180) < 1e-12 && Math.abs(needleAngle(0.5) - Math.PI / 2) < 1e-12);
  assert.equal(needleAngle(-3), needleAngle(0)); assert.equal(needleAngle(7), needleAngle(1));
  const dials = positions(buildDials(0.9));
  assert.ok(dials.every(p => Math.abs(p[2]) < 0.002 && Math.min(...DIALS.map(x => Math.hypot(p[0] - x, p[1]))) <= DIAL_R + 1e-6), 'in the panel\'s plane, in their circles');
  const needle = positions(buildNeedle());
  assert.ok(Math.max(...needle.map(p => p[0])) < DIAL_R && Math.max(...needle.map(p => Math.abs(p[1]))) < 0.004);
  const segments = buildSegments();
  assert.equal(segments.length, 7);
  for (const s of segments) assert.ok(positions(s).every(p => Math.abs(p[0]) < DIALS[1] - DIAL_R && Math.abs(p[1]) < 0.06), 'between the dials');
  const signs = new Set<string>();
  for (let gear = -1; gear <= 8; gear++) for (const electric of [false, true]) {
    const sign = gearSign(gear, electric), lit = SEGMENTS[sign];
    assert.ok(lit && /^[a-g]+$/.test(lit), `gear ${gear}: "${sign}"`);
    signs.add(sign);
  }
  assert.deepEqual([gearSign(-1, false), gearSign(0, true), gearSign(1, true), gearSign(3, false)], ['R', 'N', 'D', '3']);
  assert.equal(new Set([...signs].map(s => SEGMENTS[s])).size, signs.size, 'no two gears are written alike');
  assert.ok(ELECTRIC.powertrain === 'electric');
});
