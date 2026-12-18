// The cameras, as numbers: the chase camera and the look that turns it around the car, the driver's eye in the
// cabin, the bonnet, the cameras beside the road for a replay; and the cabin that the driver's eye sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { STAGES, groundAt, roadAt, type Ground, type Stage } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { ELECTRIC, FAN, RALLY_CAR, CARS } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { AHEAD, ARM, CALM_ARM, armShare, CAMERAS, NECK, REPLAY_CAMERAS, SEAT, SHAKE, WIDE, createChaser, easeLook, groundFacing, jolt, mountAt, postOf, shakeAngles, shakeAt, shakeForWidth, spring, sway, swayAlong, turned, type Look, type Shot } from '../src/render/camera.ts';
import type { MeshData } from '../src/render/mesh.ts';
import { CG, DIALS, DIAL_R, PANEL_AT, SEAT_X, SEGMENTS, WHEEL_HUB, buildCockpit, buildDials, buildNeedle, buildSegments, buildSteeringWheel, gearSign, needleAngle } from '../src/render/models.ts';
import { TILT_RANGE, ZOOM_RANGE, dragged, lookOf, zoomed } from '../src/input/look.ts';
import { FOV_BASE, fovName } from '../src/game/prefs.ts';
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
const vscale3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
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
  for (const v of CARS) {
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
    assert.ok(least - NECK.most > near, `${v.id}: with the head at its stop too`);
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

/** The damped spring x'' = −ω²x − 2ζωx', by Runge and Kutta's fourth order in steps of a hundred-thousandth of a second. */
const rk4 = (x: number, v: number, omega: number, zeta: number, t: number): [number, number] => {
  const f = (x: number, v: number): [number, number] => [v, -omega * omega * x - 2 * zeta * omega * v], h = 1e-5;
  for (let i = 0; i < Math.round(t / h); i++) {
    const a = f(x, v), b = f(x + a[0] * h / 2, v + a[1] * h / 2), c = f(x + b[0] * h / 2, v + b[1] * h / 2), d = f(x + c[0] * h, v + c[1] * h);
    x += (a[0] + 2 * b[0] + 2 * c[0] + d[0]) * h / 6; v += (a[1] + 2 * b[1] + 2 * c[1] + d[1]) * h / 6;
  }
  return [x, v];
};

test('the spring is stepped exactly: as the equation goes, in a long step as in short ones, and not at all in none', () => {
  for (const [omega, zeta] of [[5, 0.6], [8, 0.4], [NECK.omega[1], NECK.zeta[1]], [8, 1]] as [number, number][]) {
    for (const t of [0.004, 0.1, 0.4]) {
      const [x, v] = spring(0.3, -2, omega, zeta, t), [X, V] = rk4(0.3, -2, omega, zeta, t);
      assert.ok(Math.abs(x - X) < 1e-9 && Math.abs(v - V) < 1e-8, `ω ${omega}, ζ ${zeta}, ${t} s: ${x} ${v}, by the equation ${X} ${V}`);
    }
    let s: [number, number] = [0.3, -2];
    for (let i = 0; i < 40; i++) s = spring(s[0], s[1], omega, zeta, 0.01);
    const one = spring(0.3, -2, omega, zeta, 0.4);
    assert.ok(Math.abs(s[0] - one[0]) < 1e-12 && Math.abs(s[1] - one[1]) < 1e-11, 'forty frames of 0.01 s are one of 0.4 s');
    assert.deepEqual(spring(0.3, -2, omega, zeta, 0), [0.3, -2]);
  }
  // let go from 1, an underdamped spring swings past to −exp(−πζ/√(1−ζ²)) at half its period; critically damped, it never passes
  for (const zeta of [ARM.zeta[1], ARM.zeta[0], ARM.zeta[2], NECK.zeta[1]]) {
    let s: [number, number] = [1, 0], least = Infinity;
    for (let i = 0; i < 300; i++) { s = spring(s[0], s[1], 8, zeta, 1 / 144); least = Math.min(least, s[0]); }
    const past = Math.exp(-Math.PI * zeta / Math.sqrt(1 - zeta * zeta));
    assert.ok(Math.abs(-least - past) < 0.01 * past, `ζ ${zeta}: swings past to ${least}, ${-past} by the formula`);
  }
  let s: [number, number] = [1, 0];
  for (let i = 0; i < 300; i++) { s = spring(s[0], s[1], 8, 1, 1 / 144); assert.ok(s[0] > 0); }
});

/** A car standing still at 400 m of the stage that moves only in its velocity: the arm and the neck read nothing else
 *  of how it moves. Its offsets are taken against a camera that has just snapped, which stands where it rests. */
const moving = (): Car => carAt(400, 0);
const setVel = (c: Car, v: Vec3): void => { c.vel = v; c.speed = len(v); c.speedF = dot(v, c.fwd); };
const rested = (c: Car, mode: 'chase' | 'cockpit'): Shot => createChaser().follow(c, mode, AHEAD, 1 / 60, true);

test('the chase camera hangs on a spring: braking brings it nearer by a/ω², a landing dips it, and it comes back', () => {
  // braking at 8 m/s² for 4 s, from 50 m/s: the camera comes a/ω² nearer, along the car
  const c = moving(), chaser = createChaser(), a = 8;
  setVel(c, vscale3(c.fwd, 50)); chaser.follow(c, 'chase', AHEAD, 1 / 60, true);
  let shot!: Shot;
  for (let i = 1; i <= 240; i++) { setVel(c, vscale3(c.fwd, 50 - a * i / 60)); shot = chaser.follow(c, 'chase', AHEAD, 1 / 60, false); }
  const nearer = dot(sub(shot.eye, rested(c, 'chase').eye), c.fwd), want = a / ARM.omega[2] ** 2;
  assert.ok(Math.abs(nearer - want) < 0.01 * want, `${nearer} m nearer, ${want} by a/ω²`);
  assert.ok(Math.abs(dot(sub(shot.at, rested(c, 'chase').at), c.fwd) - nearer) < 1e-9, 'what it looks at moves with it: it does not turn');
  // a landing: falling at 4 m/s, and stopped in a tick. The camera dips to Δv e^(−ζωt) sin(ω_d t) / ω_d at its
  // lowest, where tan(ω_d t) = ω_d / ζω; at 60 and at 144 frames a second, with the ticks at 60 alike
  const omega = ARM.omega[1], zeta = ARM.zeta[1], wd = omega * Math.sqrt(1 - zeta * zeta), tLow = Math.atan2(wd, zeta * omega) / wd;
  const low = 4 * Math.exp(-zeta * omega * tLow) * Math.sin(wd * tLow) / wd;
  const dips: number[][] = [];
  for (const fps of [60, 144]) {
    const l = moving(), ch = createChaser(), rest = rested(l, 'chase').eye[1], ys: number[] = [];
    setVel(l, [0, -4, 0]); ch.follow(l, 'chase', AHEAD, 1 / fps, true);
    setVel(l, [0, 0, 0]);
    for (let i = 1; i <= fps * 4; i++) ys.push(ch.follow(l, 'chase', AHEAD, 1 / fps, false).eye[1] - rest);
    const lowest = Math.min(...ys), highest = Math.max(...ys);
    assert.ok(Math.abs(-lowest - low) < 0.01 * low, `${fps} frames a second: down ${-lowest} m, ${low} by the formula`);
    assert.ok(highest > 0.1 * low, 'and it swings back up past where it rests');
    assert.ok(Math.abs(ys[ys.length - 1]!) < 1e-3, 'and settles');
    dips.push([0.25, 0.5, 1].map(t => ys[Math.round(t * fps) - 1]!));
  }
  // a tick's change is spread over the frame it falls in: over a 144th of a second, the dip comes 5 ms sooner
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(dips[0]![k]! - dips[1]![k]!) < 0.03 * low, `as many frames as the screen has: ${dips[0]} and ${dips[1]}`);
  // for a driver who asks for less motion, it dips and does not swing back past
  const l = moving(), ch = createChaser(), rest = rested(l, 'chase').eye[1];
  setVel(l, [0, -4, 0]); ch.follow(l, 'chase', AHEAD, 1 / 60, true, true);
  setVel(l, [0, 0, 0]);
  for (let i = 0; i < 240; i++) assert.ok(ch.follow(l, 'chase', AHEAD, 1 / 60, false, true).eye[1] - rest <= 1e-12);
  assert.ok(CALM_ARM.omega.every((w, k) => w >= ARM.omega[k]!), 'the calm arm lags no more than the arm');
  // a hit that stops the car from 30 m/s in a tick: the camera comes no nearer than its stop
  const h = moving(), hc = createChaser(), was = rested(h, 'chase').eye;
  setVel(h, vscale3(h.fwd, 30)); hc.follow(h, 'chase', AHEAD, 1 / 60, true);
  setVel(h, [0, 0, 0]);
  for (let i = 0; i < 60; i++) assert.ok(len(sub(hc.follow(h, 'chase', AHEAD, 1 / 60, false).eye, was)) <= ARM.most + 1e-9);
});

test('the chase arm springs along the camera\'s heading: braking moves it by a/ω² along it and a corner by a/ω² across it, whichever way the car points', () => {
  // the arm along the heading is stiffer and damped more than across it (the user asked for less spring fore and aft)
  assert.ok(ARM.omega[2]! > ARM.omega[0]! && ARM.zeta[2]! > ARM.zeta[0]!);
  // a level car pointed `deg` from the world's −z, held for 4 s at `a` m/s² along `dir` (its forward or its right):
  // the camera moves a/ω² along that, by the arm's own ω there, and not at all across it
  const pull = (deg: number, side: boolean, a: number): { along: number; across: number } => {
    const c = moving(), t = deg * Math.PI / 180;
    c.fwd = [Math.sin(t), 0, -Math.cos(t)]; c.right = [Math.cos(t), 0, Math.sin(t)]; c.up = [0, 1, 0];
    const dir = side ? c.right : c.fwd, other = side ? c.fwd : c.right, chaser = createChaser(), rest = rested(c, 'chase').eye;
    setVel(c, [0, 0, 0]); chaser.follow(c, 'chase', AHEAD, 1 / 60, true);
    let shot!: Shot;
    for (let i = 1; i <= 240; i++) { setVel(c, vscale3(dir, a * i / 60)); c.speed = 0; c.speedF = 0; shot = chaser.follow(c, 'chase', AHEAD, 1 / 60, false); }
    const d = sub(shot.eye, rest);
    return { along: -dot(d, dir), across: dot(d, other) };
  };
  for (const deg of [0, 45, 130, -100]) {
    const brake = pull(deg, false, 4), corner = pull(deg, true, 4);
    const wantB = 4 / ARM.omega[2]! ** 2, wantC = 4 / ARM.omega[0]! ** 2;
    assert.ok(Math.abs(brake.along - wantB) < 0.01 * wantB && Math.abs(brake.across) < 1e-6, `${deg}°: ${brake.along} m back, ${wantB} by a/ω²; ${brake.across} across`);
    assert.ok(Math.abs(corner.along - wantC) < 0.01 * wantC && Math.abs(corner.across) < 1e-6, `${deg}°: ${corner.along} m out, ${wantC} by a/ω²; ${corner.across} along`);
  }
  // the mount is kept along the world's axes: on a spring that is the same along every axis, turning axes change nothing
  const even = { omega: [5, 5, 5] as Vec3, zeta: [0.4, 0.4, 0.4] as Vec3, most: 10 }, m1 = mountAt([0, 0, 0]), m2 = mountAt([0, 0, 0]);
  const world: [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let i = 1; i <= 120; i++) {
    const t = i * 0.05, vel: Vec3 = [3 * Math.sin(t * 1.3), Math.cos(t * 2), 2 * t], cy = Math.cos(t * 3), sy = Math.sin(t * 3);
    sway(m1, vel, world, even, 1 / 60); swayAlong(m2, vel, [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], even, 1 / 60);
  }
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(m1.x[k]! - m2.x[k]!) < 1e-12 && Math.abs(m1.v[k]! - m2.v[k]!) < 1e-11, `${m1.x} and ${m2.x}`);
});

test('in the cockpit the head sits on the neck: it leans as the car brakes, rises when it flies, and stops in the seat', () => {
  const ahead = (c: Car, ch: ReturnType<typeof createChaser>, calm = false): Vec3 => inCar(c, ch.follow(c, 'cockpit', AHEAD, 1 / 60, false, calm).eye);
  // braking at 9.81 m/s² for 1.5 s: the head goes forward g/ω², and the gaze stays as it was
  const c = moving(), ch = createChaser(), g = 9.81;
  setVel(c, vscale3(c.fwd, 30)); ch.follow(c, 'cockpit', AHEAD, 1 / 60, true);
  let at: Vec3 = [0, 0, 0];
  for (let i = 1; i <= 90; i++) { setVel(c, vscale3(c.fwd, 30 - g * i / 60)); at = ahead(c, ch); }
  const fwd = SEAT[2] - at[2], want = g / NECK.omega[2] ** 2;
  assert.ok(Math.abs(fwd - want) < 0.01 * want && Math.abs(at[0] - SEAT[0]) < 1e-9 && Math.abs(at[1] - SEAT[1]) < 1e-9, `${fwd} m forward, ${want} by g/ω²`);
  const s = ch.follow(c, 'cockpit', AHEAD, 1 / 60, false), d = sub(s.at, s.eye), r = rested(c, 'cockpit'), e = sub(r.at, r.eye);
  assert.ok(Math.abs(dot(d, e) / len(d) / len(e) - 1) < 1e-12 && s.up.every((u, k) => u === r.up[k]), 'the head does not tip: the driver holds the gaze');
  // in the air the car falls at g, and the head, no longer pressed into the seat, floats up by g/ω²: along each of
  // the neck's axes by as much of g as is along it (the car stands on the road, a little tipped)
  const f = moving(), fc = createChaser();
  fc.follow(f, 'cockpit', AHEAD, 1 / 60, true);
  for (let i = 1; i <= 90; i++) { setVel(f, [0, -g * i / 60, 0]); at = ahead(f, fc); }
  const axes = [f.right, f.up, vscale3(f.fwd, -1)];
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(at[k]! - SEAT[k]! - g * axes[k]![1] / NECK.omega[k]! ** 2) < 1e-6, `along ${k}: ${at[k]! - SEAT[k]!} m`);
  assert.ok(at[1] - SEAT[1] > 0.9 * g / NECK.omega[1] ** 2);
  // a crash from 30 m/s: the head goes no further than its stop, and comes back to the seat
  const h = moving(), hc = createChaser();
  setVel(h, vscale3(h.fwd, 30)); hc.follow(h, 'cockpit', AHEAD, 1 / 60, true);
  setVel(h, [0, 0, 0]);
  let most = 0, stopped = 0;
  for (let i = 0; i < 180; i++) { at = ahead(h, hc); most = Math.max(most, len(sub(at, SEAT))); if (len(sub(at, SEAT)) > NECK.most - 1e-9) stopped++; }
  assert.ok(Math.abs(most - NECK.most) < 1e-9 && len(sub(at, SEAT)) < 1e-4, `${most} m at most, ${len(sub(at, SEAT))} m after 3 s`);
  assert.equal(stopped, 1, 'the stop takes the speed that goes into it: the head leaves it at the next frame');
  // ticks one at a time while paused, frames of no seconds: the head does not move, and nothing of them comes out
  // when the race goes on
  const p = moving(), pc = createChaser();
  setVel(p, vscale3(p.fwd, 30)); pc.follow(p, 'cockpit', AHEAD, 1 / 60, true);
  for (let i = 1; i <= 20; i++) { setVel(p, vscale3(p.fwd, 30 - g * i / 60)); assert.ok(len(sub(inCar(p, pc.follow(p, 'cockpit', AHEAD, 0, false).eye), SEAT)) < 1e-12); }
  for (let i = 0; i < 10; i++) assert.ok(len(sub(ahead(p, pc), SEAT)) < 1e-12, 'the race goes on at a steady speed: the head stays in the seat');
  // for a driver who asks for less motion, the head stays still
  const q = moving(), qc = createChaser();
  setVel(q, vscale3(q.fwd, 30)); qc.follow(q, 'cockpit', AHEAD, 1 / 60, true, true);
  setVel(q, [0, 0, 0]);
  for (let i = 0; i < 30; i++) assert.ok(len(sub(ahead(q, qc, true), SEAT)) < 1e-9);
});

/** The frames of a screen that shows `fps` a second for `seconds`, while the race ticks 60 times a second, as the
 *  page's stepper runs it: each frame's seconds, and how many ticks have been run by its end. */
const framesAt = (fps: number, seconds: number): [dt: number, ticks: number][] =>
  Array.from({ length: Math.round(seconds * fps) }, (_, i) => [1 / fps, Math.floor((i + 1) * 60 / fps + 1e-9)]);
/** The shake's strength frame by frame, for a car whose velocity and time in the air are `at` its nth tick, over
 *  ground that faces `up`; `replay` draws each frame as a replay does, partway from one tick to the next. */
const shaking = (fps: number, seconds: number, at: (tick: number) => { vel: Vec3; air: number }, replay = false, up: Vec3 = [0, 1, 0]): number[] => {
  const sh = shakeAt(at(0).vel);
  return framesAt(fps, seconds).map(([dt, n], i) => {
    const t = replay ? (i + 1) * 60 / fps : n, k = Math.floor(t), f = t - k, a = at(k), b = at(k + 1);
    jolt(sh, { vel: [0, 1, 2].map(j => a.vel[j]! + (b.vel[j]! - a.vel[j]!) * f) as Vec3, air: a.air + (b.air - a.air) * f }, dt, () => up);
    return sh.trauma;
  });
};
const angle = (a: Vec3, b: Vec3): number => Math.atan2(len([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]), dot(a, b));

test('the shot turns about its eye: to the right, up, and about the way it looks', () => {
  const s: Shot = { eye: [1, 2, 3], at: [1, 2, -7], up: [0, 1, 0], fov: 60, near: 0.3 }, ahead: Vec3 = [0, 0, -1], right: Vec3 = [1, 0, 0];
  assert.equal(turned(s, [0, 0, 0]), s);
  for (const [k, by] of [[0, 0.04], [1, -0.07], [2, 0.05]] as [number, number][]) {
    const t = turned(s, [k === 0 ? by : 0, k === 1 ? by : 0, k === 2 ? by : 0]), d = sub(t.at, t.eye);
    assert.deepEqual(t.eye, s.eye, 'the eye stays');
    assert.ok(Math.abs(len(d) - 10) < 1e-12 && Math.abs(dot(t.up, d)) < 1e-12 && Math.abs(len(t.up) - 1) < 1e-12);
    if (k === 0) assert.ok(Math.abs(dot(d, right) / 10 - Math.sin(by)) < 1e-12 && Math.abs(d[1]) < 1e-12, 'to the right');
    if (k === 1) assert.ok(Math.abs(d[1] / 10 - Math.sin(by)) < 1e-12 && Math.abs(d[0]) < 1e-12, 'up');
    if (k === 2) assert.ok(Math.abs(dot(t.up, right) - Math.sin(by)) < 1e-12 && Math.abs(angle(d, ahead)) < 1e-12, 'the top to the right');
  }
});

test('the way the ground faces under the car: across the road as it climbs and falls, and up on the flat', () => {
  const st = stage(), g = {} as Ground;
  let steepest = 0;
  for (let s = 200; s < st.length - 200; s += 97) {
    const c = carAt(s), a = roadAt(st, s - 1), b = roadAt(st, s + 1), n = groundFacing(c, g), along: Vec3 = [b.x - a.x, b.y - a.y, b.z - a.z];
    assert.ok(Math.abs(len(n) - 1) < 1e-12 && n[1] > 0.8, `${s} m: ${n}`);
    assert.ok(Math.abs(dot(n, along)) / len(along) < 0.02, `${s} m: across the road, ${dot(n, along) / len(along)}`);
    steepest = Math.max(steepest, Math.abs(along[1]) / len(along));
  }
  assert.ok(steepest > 0.05, `the road climbs and falls: up to ${steepest}`);
});

test('a hit or a hard landing shakes the picture, and driving does not, at 30, 60 and 144 frames a second', () => {
  const g = 9.81, most = 2.9 * g;
  // a landing at a speed into the ground shakes by SHAKE.land at most, nearing it as 1 − e^(−speed / landSpeed)
  const byLaw = (speed: number): number => SHAKE.land * (1 - Math.exp(-speed / SHAKE.landSpeed));
  for (const fps of [30, 60, 144]) {
    // braking, and a bend taken at the same speed, both at 2.9 g: under the 3 g of a hit, in a frame or in a tick
    assert.ok(shaking(fps, 2, n => ({ vel: [0, 0, -(40 - most * n / 60)], air: 0 })).every(t => t === 0), `${fps}: braking`);
    const w = most / 20;
    assert.ok(shaking(fps, 2, n => ({ vel: [20 * Math.sin(w * n / 60), 0, -20 * Math.cos(w * n / 60)], air: 0 })).every(t => t === 0), `${fps}: a bend`);
    // a hit: from 10 m/s to 6 in a tick. It shakes by what is over 3 g over the tick, or over the frame where that is
    // longer, of what shakes fully; and it dies down at its rate, to nothing
    const hit = shaking(fps, 2, n => ({ vel: [0, 0, n < 30 ? -10 : -6], air: 0 })), at = hit.findIndex(t => t > 0);
    const want = (4 - SHAKE.hit * Math.max(1 / fps, 1 / 60)) / SHAKE.hitFull;
    assert.ok(Math.abs(hit[at]! - want) < 1e-12 && Math.abs((at + 1) / fps - 0.5) < 1 / fps, `${fps}: ${hit[at]} at ${(at + 1) / fps} s, ${want} by the formula`);
    for (let k = at; k < hit.length; k++) assert.ok(Math.abs(hit[k]! - Math.max(0, want - SHAKE.decay * (k - at) / fps)) < 1e-12, `${fps}: dies down evenly`);
    // a landing after 16 ticks of falling, its fall taken up over 6 ticks at 2.9 g: by the speed it came down at
    const fall = g * 16 / 60, falling = (n: number) => ({ vel: [0, n <= 16 ? -g * n / 60 : Math.min(0, -fall + most * (n - 16) / 60), -5] as Vec3, air: n <= 16 ? n / 60 : 0 });
    const land = shaking(fps, 2, falling), landed = land.findIndex(t => t > 0);
    assert.ok(Math.abs(land[landed]! - byLaw(fall)) < 1e-12 && Math.abs((landed + 1) / fps - 17 / 60) < 1 / fps, `${fps}: landed ${land[landed]}, ${byLaw(fall)} by the formula`);
    // as a replay draws it, at 120 frames a second (a frame on each tick and one halfway): the frame before it lands
    // is halfway into the landing, so the landing is read where the car had been in the air the longest
    if (fps === 144) {
      const drawn = shaking(120, 2, falling, true);
      assert.ok(Math.abs(Math.max(...drawn) - byLaw(fall)) < 1e-12, `a replay: ${Math.max(...drawn)}`);
    }
    // the same fall onto a slope that falls away at 15°: by the speed across it, cos 15° of the fall less sin 15° of
    // the forward 5 m/s
    const slope = 15 * Math.PI / 180, down = shaking(fps, 2, falling, false, [0, Math.cos(slope), -Math.sin(slope)]);
    assert.ok(Math.abs(Math.max(...down) - byLaw(fall * Math.cos(slope) - 5 * Math.sin(slope))) < 1e-12, `${fps}: onto a slope ${Math.max(...down)}`);
    // a large jump: a second and a half in the air and down at 10 m/s, stopped in a tick (61 g, a bottoming out). The
    // landing shakes by the law alone, as the stop along the ground's normal is the landing's own; a hit across the
    // ground a fifth of a second later shakes as a hit does; and from SHAKE.settle on a stop along the normal is a hit
    const big = (n: number): { vel: Vec3; air: number } => ({ vel: [0, n <= 90 ? -10 * n / 90 : 0, -15], air: n <= 90 ? n / 60 : 0 });
    const hard = shaking(fps, 2, big), first = hard.findIndex(t => t > 0);
    assert.ok(Math.abs(hard[first]! - byLaw(10)) < 1e-12 && Math.max(...hard) === hard[first], `${fps}: a large landing shook ${Math.max(...hard)}, ${byLaw(10)} by the law`);
    assert.ok(byLaw(10) < 0.6 && byLaw(10) ** 2 < 0.37, 'a third of the angles, where a landing from 3 m/s up turned them fully');
    const across = shaking(fps, 2, n => ({ vel: [n > 102 ? 3.5 : 0, n <= 90 ? -10 * n / 90 : 0, -15], air: n <= 90 ? n / 60 : 0 }));
    const atHit = Math.ceil(103 * fps / 60 - 1e-9) - 1, grown = across[atHit]! - (hard[atHit]! ?? 0);
    assert.ok(Math.abs(grown - (3.5 - SHAKE.hit * Math.max(1 / fps, 1 / 60)) / SHAKE.hitFull) < 1e-9, `${fps}: a hit across the ground just after: ${grown}`);
    const later = shaking(fps, 3, n => ({ vel: [0, n <= 90 ? -10 * n / 90 : n < 90 + 60 * SHAKE.settle + 6 ? 0 : 6, -15], air: n <= 90 ? n / 60 : 0 }));
    assert.ok(Math.max(...later.slice(Math.ceil((90 + 60 * SHAKE.settle + 6) * fps / 60))) > Math.max(0, ...hard.slice(Math.ceil((90 + 60 * SHAKE.settle + 6) * fps / 60))) + 0.5, `${fps}: a stop along the normal later is a hit`);
    // a hop of 8 ticks is not a landing
    assert.ok(shaking(fps, 1, n => ({ vel: [0, n <= 8 ? -g * n / 60 : Math.min(0, -g * 8 / 60 + most * (n - 8) / 60), -15], air: n <= 8 ? n / 60 : 0 })).every(t => t === 0), `${fps}: a hop`);
  }
  // it shakes no more than fully, and turns the picture by no more than its angles, by the square of how strong it is
  const sh = shakeAt([0, 0, 0]), flat = (): Vec3 => [0, 1, 0];
  jolt(sh, { vel: [0, 0, -40], air: 0 }, 1 / 60, flat);
  assert.equal(sh.trauma, 1);
  let seen = 0;
  for (let i = 0; i < 200; i++) {
    jolt(sh, { vel: [0, 0, -40], air: 0 }, 1 / 240, flat);
    const a = shakeAngles(sh), k = sh.trauma * sh.trauma;
    assert.ok(Math.abs(a[0]) <= SHAKE.yaw * k && Math.abs(a[1]) <= SHAKE.pitch * k && Math.abs(a[2]) <= SHAKE.roll * k);
    seen = Math.max(seen, Math.abs(a[1]) / SHAKE.pitch);
  }
  assert.ok(seen > 0.3, `it turns the picture: up to ${seen} of its most`);
});

test('in the cockpit and from the chase camera a hit shakes the picture; not in calm, not after a snap, not paused', () => {
  const dir = (s: Shot): Vec3 => sub(s.at, s.eye);
  for (const mode of ['cockpit', 'chase'] as const) {
    // a hit at 10 m/s, stopped in a tick: the picture turns this way and that, and is still once the shake has died
    const c = moving(), ch = createChaser(), rest = dir(rested(c, mode)), T = (10 - SHAKE.hit / 60) / SHAKE.hitFull;
    setVel(c, vscale3(c.fwd, 10)); ch.follow(c, mode, AHEAD, 1 / 60, true);
    setVel(c, [0, 0, 0]);
    let most = 0, frame = 0, s!: Shot;
    for (; frame < 2 * 60; frame++) {
      s = ch.follow(c, mode, AHEAD, 1 / 60, false);
      const k = Math.max(0, Math.min(1, T) - SHAKE.decay * frame / 60) ** 2, by = angle(dir(s), rest);
      assert.ok(by <= Math.hypot(SHAKE.yaw, SHAKE.pitch) * k + 1e-9, `${mode}: ${by} rad at ${frame}`);
      most = Math.max(most, by);
    }
    assert.ok(most > 0.2 * SHAKE.pitch, `${mode}: turned up to ${most} rad`);
    assert.ok(angle(dir(s), rest) < 1e-9, `${mode}: still after it died down`);
    if (mode === 'cockpit') assert.ok(len(sub(s.up, c.up)) < 1e-9);
    // a landing after half a second in the air at 5 m/s down, its fall taken up over 10 ticks: the picture turns
    const l = moving(), lc = createChaser(), lrest = dir(rested(l, mode));
    lc.follow(l, mode, AHEAD, 1 / 60, true);
    for (let i = 1; i <= 30; i++) { l.air = i / 60; setVel(l, [0, -5 * i / 30, 0]); lc.follow(l, mode, AHEAD, 1 / 60, false); }
    let turn = 0;
    for (let i = 1; i <= 60; i++) { l.air = 0; setVel(l, [0, Math.min(0, -5 + 0.5 * i), 0]); turn = Math.max(turn, angle(dir(lc.follow(l, mode, AHEAD, 1 / 60, false)), lrest)); }
    assert.ok(turn > 0.1 * SHAKE.pitch, `${mode}: a landing turned the picture up to ${turn} rad`);
    // calm: nothing turns. A snap: the shake is gone. A frame of no seconds: the hit in it is let go
    for (const how of ['calm', 'snap', 'paused'] as const) {
      const q = moving(), qc = createChaser();
      setVel(q, vscale3(q.fwd, 10)); qc.follow(q, mode, AHEAD, 1 / 60, true, how === 'calm');
      setVel(q, [0, 0, 0]);
      if (how !== 'calm') qc.follow(q, mode, AHEAD, how === 'snap' ? 1 / 60 : 0, how === 'snap');
      for (let i = 0; i < 30; i++) assert.ok(angle(dir(qc.follow(q, mode, AHEAD, 1 / 60, false, how === 'calm')), rest) < 1e-9, `${mode}, ${how}: still`);
    }
  }
});

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => vscale3(a, 1 / len(a));
// a shot's axes: to the right, up, and the way it looks
const axes = (s: Shot): Vec3[] => { const f = unit(sub(s.at, s.eye)), r = unit(cross(f, s.up)); return [r, cross(r, f), f]; };
/** How far one shot is turned from another, whichever way: from the rotation that takes the one's axes to the other's. */
const turnedBy = (a: Shot, b: Shot): number => {
  const A = axes(a), B = axes(b), R = (i: number, j: number): number => A.reduce((t, x, k) => t + x[i]! * B[k]![j]!, 0);
  return Math.atan2(Math.hypot(R(2, 1) - R(1, 2), R(0, 2) - R(2, 0), R(1, 0) - R(0, 1)), R(0, 0) + R(1, 1) + R(2, 2) - 1);
};
/** The shots of a hit at 10 m/s, stopped in a tick, a frame each for a second, seen by a chaser for each of `how`: its
 *  setting and the picture's width for its height. */
const hitSeen = (mode: 'cockpit' | 'chase', how: [setting: number, aspect: number][]): Shot[][] => {
  const cars = how.map(() => moving()), ch = how.map(() => createChaser());
  cars.forEach((c, i) => { setVel(c, vscale3(c.fwd, 10)); ch[i]!.follow(c, mode, AHEAD, 1 / 60, true, false, ...how[i]!); setVel(c, [0, 0, 0]); });
  return Array.from({ length: 60 }, () => ch.map((x, i) => x.follow(cars[i]!, mode, AHEAD, 1 / 60, false, false, ...how[i]!)));
};

test('the driver\'s setting turns the picture by its share of the shake, and leaves the eye where it is', () => {
  const dir = (s: Shot): Vec3 => sub(s.at, s.eye);
  const shares = [0, 0.5, 1, 1.5];
  for (const mode of ['cockpit', 'chase'] as const) {
    // the same hit at 10 m/s, stopped in a tick, seen by a chaser at each share
    const cars = shares.map(() => moving()), ch = shares.map(() => createChaser());
    cars.forEach((c, i) => { setVel(c, vscale3(c.fwd, 10)); ch[i]!.follow(c, mode, AHEAD, 1 / 60, true, false, shares[i]); setVel(c, [0, 0, 0]); });
    let most = 0;
    for (let frame = 0; frame < 60; frame++) {
      const [none, half, whole, more] = ch.map((x, i) => x.follow(cars[i]!, mode, AHEAD, 1 / 60, false, false, shares[i])) as [Shot, Shot, Shot, Shot];
      for (const s of [half, whole, more]) assert.deepEqual(s.eye, none.eye, `${mode}: the eye at ${frame}`);
      assert.ok(angle(dir(none), dir(rested(cars[0]!, mode))) < 1e-9, `${mode}: off, nothing turns at ${frame}`);
      const one = turnedBy(whole, none);
      most = Math.max(most, one);
      // the three angles go as the share, so the whole turn does, to within its square's part (under 1% here)
      if (one > 0.005) for (const [s, k] of [[half, 0.5], [more, 1.5]] as const) {
        const by = turnedBy(s, none) / one;
        assert.ok(Math.abs(by - k) < 0.02 * k, `${mode}: at ${k} the picture turned ${by} as far as at 1, at ${frame}`);
      }
    }
    assert.ok(most > 0.2 * SHAKE.pitch, `${mode}: turned up to ${most} rad`);
  }
});

test('a picture wider than 16:9 is shaken less, so that its side edges move as a 16:9 one\'s; a narrower one as much as 16:9', () => {
  // the roll moves a point at the side's edge by its distance from the middle, half the width: at the share given,
  // as far as on 16:9 (in the picture's heights, for a roll of one radian)
  const edge = (aspect: number): number => aspect / 2 * shakeForWidth(aspect);
  for (const aspect of [2560 / 1080, 3440 / 1440, 5120 / 1440, 4]) assert.ok(Math.abs(edge(aspect) - edge(16 / 9)) < 1e-12, `${aspect}`);
  for (const aspect of [390 / 844, 1, 4 / 3, 1720 / 1440, 16 / 10, 16 / 9]) assert.equal(shakeForWidth(aspect), 1, `${aspect}`);
  assert.equal(WIDE, 16 / 9);
  // through the camera: a hit seen at 16:9, at half an ultrawide's width and at its whole, at 100% and at 50%
  for (const mode of ['cockpit', 'chase'] as const) {
    const how: [number, number][] = [[0, 16 / 9], [1, 16 / 9], [1, 1720 / 1440], [1, 3440 / 1440], [0.5, 3440 / 1440]], want = [1, 1, (16 / 9) / (3440 / 1440), 0.5 * (16 / 9) / (3440 / 1440)];
    let most = 0;
    for (const [none, ...shots] of hitSeen(mode, how)) {
      const one = turnedBy(shots[0]!, none!);
      most = Math.max(most, one);
      for (const s of shots) assert.deepEqual(s.eye, none!.eye, `${mode}: the eye`);
      if (one > 0.005) shots.forEach((s, i) => { const by = turnedBy(s, none!) / one; assert.ok(Math.abs(by - want[i]!) < 0.02 * want[i]!, `${mode}, ${how[i + 1]}: turned ${by} of 16:9's`); });
    }
    assert.ok(most > 0.2 * SHAKE.pitch, `${mode}: turned up to ${most} rad`);
  }
});

test('the driver\'s field of view widens the chase camera, the cockpit and the bonnet by its degrees, and moves nothing', () => {
  // the lenses as built, written out again: the chase camera 60° and a fifth of a degree for each m/s to 72°, the
  // cockpit 68°, the bonnet 64°; the cameras beside the road keep theirs, which hold the car at one size
  const built = { chase: (v: number): number => 60 + Math.min(12, v / 5), cockpit: (): number => 68, bonnet: (): number => 64 } as const;
  for (const speed of [0, 20, 80]) for (const wider of [-20, -5, 0, 10, 20]) {
    const car = carAt(400, speed);
    for (const mode of REPLAY_CAMERAS) {
      const as = createChaser().follow(car, mode, look(0.4, -0.1), 1 / 60, true), s = createChaser().follow(car, mode, look(0.4, -0.1), 1 / 60, true, false, 1, WIDE, wider);
      assert.equal(s.fov, mode === 'trackside' ? as.fov : built[mode](speed) + wider, `${mode} at ${speed} m/s, ${wider}°`);
      assert.deepEqual([s.eye, s.at, s.up, s.near], [as.eye, as.at, as.up, as.near], `${mode}: the shot is where it was`);
    }
  }
  // the menu says the setting as the chase camera's at rest (game/prefs.ts: FOV_BASE, fovName), so the two are one
  const rest = createChaser().follow(carAt(400, 0), 'chase', AHEAD, 1 / 60, true, false, 1, WIDE, -7).fov;
  assert.equal(rest, FOV_BASE - 7); assert.equal(fovName(-7), `${rest}°`);
  // and through a hit: the arm, the neck and the shake move as they did, frame by frame
  for (const mode of ['cockpit', 'chase'] as const) {
    const cars = [moving(), moving()], ch = [createChaser(), createChaser()], wider = [0, 15];
    cars.forEach((c, i) => { setVel(c, vscale3(c.fwd, 10)); ch[i]!.follow(c, mode, AHEAD, 1 / 60, true, false, 1, WIDE, wider[i]); setVel(c, [0, 0, 0]); });
    for (let frame = 0; frame < 60; frame++) {
      const [a, b] = ch.map((x, i) => x.follow(cars[i]!, mode, AHEAD, 1 / 60, false, false, 1, WIDE, wider[i])) as [Shot, Shot];
      assert.deepEqual([b.eye, b.at, b.up], [a.eye, a.at, a.up], `${mode} at ${frame}`);
      assert.equal(b.fov, a.fov + 15);
    }
  }
});

test('above Earth\'s gravity the chase arm swings as far for a load in the world\'s g as on Earth; below it, as it did', () => {
  // braking at a for 4 s, from 50 m/s: a/ω² nearer on Earth and on the Moon, and a/ω² · 9.81/g on a world of g = 2 · 9.81
  const nearer = (gravity: number | null, a: number): number => {
    const c = moving(), chaser = createChaser();
    if (gravity !== null) chaser.world(gravity, 0);
    setVel(c, vscale3(c.fwd, 50)); chaser.follow(c, 'chase', AHEAD, 1 / 60, true);
    let shot!: Shot;
    for (let i = 1; i <= 240; i++) { setVel(c, vscale3(c.fwd, 50 - a * i / 60)); shot = chaser.follow(c, 'chase', AHEAD, 1 / 60, false); }
    return dot(sub(shot.eye, rested(c, 'chase').eye), c.fwd);
  };
  const w = ARM.omega[2] ** 2;
  for (const [g, a, want] of [[null, 8, 8 / w], [9.81, 8, 8 / w], [1.62, 1.5, 1.5 / w], [2 * 9.81, 16, 8 / w]] as const) {
    const got = nearer(g, a);
    assert.ok(Math.abs(got - want) < 0.01 * want, `g ${g}, braking at ${a} m/s²: ${got} m nearer, ${want} wanted`);
  }
  assert.equal(armShare(9.81), 1); assert.equal(armShare(1.62), 1); assert.equal(armShare(18.35), 9.81 / 18.35);
});

test('a fan car\'s chase arm swings as far for a load in the pull of its gravity and its fans as on Earth, as the fans turn now', () => {
  // braking at 16 m/s² for 4 s, from 50 m/s, in a car of 1500 kg with the fans (FAN: 2,000 kg of force at full speed
  // in air of 1.2 kg/m³, and the pressure as the square of their speed): a/ω² · 9.81 / (9.81 + force spin² (ρ / 1.2) / m)
  const m = 1500, a = 16, w = ARM.omega[2] ** 2, force = 2000 * 9.81;
  const nearer = (gravity: number, rho: number, spin: number): number => {
    const c = moving(), chaser = createChaser();
    c.spec = { ...c.spec, mass: m, fan: FAN }; c.fanSpin = spin; chaser.world(gravity, rho);
    setVel(c, vscale3(c.fwd, 50)); chaser.follow(c, 'chase', AHEAD, 1 / 60, true);
    let shot!: Shot;
    for (let i = 1; i <= 240; i++) { setVel(c, vscale3(c.fwd, 50 - a * i / 60)); shot = chaser.follow(c, 'chase', AHEAD, 1 / 60, false); }
    return dot(sub(shot.eye, rested(c, 'chase').eye), c.fwd);
  };
  const cases: [g: number, rho: number, spin: number, pull: number][] = [
    [9.81, 1.2, 1, 9.81 + force / m],                // all of their force
    [9.81, 1.2, Math.SQRT1_2, 9.81 + force / 2 / m], // half of it: the speed √½
    [9.81, 1.2, 0, 9.81],                            // off: as any car
    [9.81, 0, 1, 9.81],                              // no air: they press with nothing
    [9.81, 2.4, Math.SQRT1_2, 9.81 + force / m],     // twice the air at √½ the speed
    [1.62, 1.2, 0.2, 1.62 + force * 0.04 / m],       // less than Earth's pull in all: as before
  ];
  for (const [g, rho, spin, pull] of cases) {
    const got = nearer(g, rho, spin), want = a / w * Math.min(1, 9.81 / pull);
    assert.ok(Math.abs(got - want) < 0.01 * want, `g ${g}, air ${rho}, spin ${spin}: ${got} m nearer, ${want} wanted`);
  }
});
