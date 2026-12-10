// The cameras: where the eye is and what it looks at, as numbers. Nothing here is three.js, so the tests run it; the
// view (view.ts) puts the shot into its camera.
//
//   chase      behind the car, turning with it and a little with its slide, on a sprung arm: it falls back as the car
//              speeds up, comes nearer as it brakes, and dips and swings back up when it lands. The driver's look
//              turns it around the car: to the sides, and to the front of the car to see what follows.
//   cockpit    the driver's eye, in the left seat. The head sits on the neck, a spring, so a landing or a hit jolts the
//              eye in the cabin. The look turns the head.
//   bonnet     over the bonnet, with nothing of the car in the way: bolted to the body, it moves only as the body does.
//   trackside  for a replay: cameras that stand beside the road, each following the car past it.
//
// The arm and the neck are a mass on a spring and a damper at a point of the car (`Mount`), moved by how the car's
// velocity changes from one frame to the next: so they work the same in a race and a replay, on every world, and
// for a landing, a hit or a hard stop alike. Every number of them is chosen, but for the neck's, which are as a
// seated body's are measured to shake (from memory, below).

import type { Seen } from '../sim/physics.ts';
import { groundAt, roadAt, type Ground } from '../sim/stage.ts';
import { TAU, clamp, vadd, vdot, vnorm, vscale, type Vec3 } from '../sim/util.ts';
import { CG, SEAT_X } from './models.ts';

/** The cameras that C goes through while driving, and in a replay. */
export const CAMERAS = ['chase', 'cockpit', 'bonnet'] as const;
export const REPLAY_CAMERAS = ['trackside', 'chase', 'cockpit', 'bonnet'] as const;
export type CameraMode = typeof REPLAY_CAMERAS[number];

/** Where the driver looks, from straight ahead: `yaw` to the right, `pitch` up, rad; and `zoom`, by which the chase
 *  camera stands further off. */
export interface Look { yaw: number; pitch: number; zoom: number }
export const AHEAD: Look = { yaw: 0, pitch: 0, zoom: 1 };
/** The picture of one frame: the eye, the point it looks at, which way is up, the field of view in degrees from top
 *  to bottom, and how near the eye the picture begins, m. */
export interface Shot { eye: Vec3; at: Vec3; up: Vec3; fov: number; near: number }

/** The driver's eye in the car: to the right of, above and behind the centre of mass, m. It sits in the left seat. */
export const SEAT: Vec3 = [SEAT_X, 1.1 - CG, 0.15];
const BONNET: Vec3 = [0, 1.1 - CG, -1.0];
/** How far the look turns in a second, as a share of what is left: a held look comes in a fifth of a second. */
const LOOK_RATE = 12;
/** A camera beside the road for every so many metres of it, this far past the middle of its stretch, so that the car
 *  comes toward it for longer than it leaves; and how far from the road's edge and how high it stands. */
const POST_EVERY = 170, POST_AT = 0.62, POST_OUT = 5, POST_HIGH = [1.6, 3.4, 2.2, 6] as const;

/** A spring that a mass hangs on, along three axes: how fast it swings, rad/s, and its damping ratio (1 swings back
 *  without passing where it rests); and how far it can go from there, m, before it stops against something. */
export interface Spring { omega: Vec3; zeta: Vec3; most: number }
/** The chase camera's arm, along the world's three axes (y up): softer across the ground (braking at 1 g brings it
 *  0.39 m nearer), stiffer and more lively up and down, so that a landing dips it and it swings back once. It stops
 *  1.2 m from where it rests, well inside the 2.65 m that the nearest chase camera stands off. Chosen. */
export const ARM: Spring = { omega: [5, 8, 5], zeta: [0.6, 0.4, 0.6], most: 1.2 };
/** The arm for a driver who asks for less motion: as stiff, and damped so that it does not swing past. */
export const CALM_ARM: Spring = { omega: ARM.omega, zeta: [1, 1, 1], most: ARM.most };
/** The driver's head on the neck, along the car's right, up and back. A seated body shakes most at 4 to 6 Hz up and
 *  down (from memory: Griffin, Handbook of Human Vibration, 1990); across and along the car, held by the seat and the
 *  harness, the head is taken to swing at 3 Hz (chosen): braking at 1 g moves it 2.8 cm forward. It stops 6 cm from
 *  where it rests (chosen), so the cabin (no nearer than 0.2 m to the seat's eye) stays beyond where the picture begins. */
export const NECK: Spring = { omega: [TAU * 3, TAU * 5, TAU * 3], zeta: [0.4, 0.35, 0.4], most: 0.06 };

/** A damped spring, stepped exactly: an offset `x` from where it rests and its rate `v`, `dt` seconds later, for a
 *  spring of `omega` rad/s and damping ratio `zeta` (at most 1). Exact for a step of any length, so a long frame moves
 *  it as many short ones would, and a frame of no seconds leaves it as it was. */
export function spring(x: number, v: number, omega: number, zeta: number, dt: number): [number, number] {
  if (!(dt > 0)) return [x, v];
  const a = Math.min(1, zeta) * omega, e = Math.exp(-a * dt);
  if (zeta >= 1) { const b = v + omega * x; return [e * (x + b * dt), e * (v - omega * b * dt)]; }
  const wd = omega * Math.sqrt(1 - zeta * zeta), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
  return [e * (x * c + (v + a * x) / wd * s), e * (v * c - (a * v + omega * omega * x) / wd * s)];
}

/** A mass on a spring at a point of the car: where it is from where it rests (`x`, m, along the spring's axes), how
 *  fast it moves from there (`v`), and the car's velocity at the last frame. */
export interface Mount { x: Vec3; v: Vec3; was: Vec3 }
export const mountAt = (vel: Vec3): Mount => ({ x: [0, 0, 0], v: [0, 0, 0], was: [vel[0], vel[1], vel[2]] });
/** Moves a mount on by a frame of `dt` seconds in which the car's velocity came to `vel`. The mass keeps its own
 *  velocity as the car's changes, and the spring pulls it back: so under an acceleration a it stands a/ω² behind
 *  where it rests, and after a sudden change (a landing, a hit) it swings. The change is taken as spread evenly over
 *  the frame, however many ticks it held, so that a steady acceleration gives a/ω² at any frame rate. A frame of no
 *  seconds in which the car's velocity changed (a tick at a time while paused) moves nothing, and its change is let
 *  go: kept, it would come out at once when the race went on. `axes` are the spring's, unit and square. */
export function sway(m: Mount, vel: Vec3, axes: readonly [Vec3, Vec3, Vec3], s: Spring, dt: number): void {
  const dv: Vec3 = [vel[0] - m.was[0], vel[1] - m.was[1], vel[2] - m.was[2]];
  m.was = [vel[0], vel[1], vel[2]];
  if (!(dt > 0)) return;
  for (let k = 0; k < 3; k++) {
    const d = vdot(dv, axes[k]!), w = s.omega[k]!;
    // under the frame's acceleration the spring holds the mass at `held`: it swings about there for the frame
    const held = -d / dt / (w * w), [x, v] = spring(m.x[k]! - held, m.v[k]!, w, s.zeta[k]!, dt);
    m.x[k] = x + held; m.v[k] = v;
  }
  // at the stop it goes no further, and keeps only the speed that brings it back
  const r = Math.hypot(m.x[0], m.x[1], m.x[2]);
  if (r > s.most) {
    const n = vscale(m.x, 1 / r), out = vdot(m.v, n);
    m.x = vscale(n, s.most);
    if (out > 0) m.v = [m.v[0] - n[0] * out, m.v[1] - n[1] * out, m.v[2] - n[2] * out];
  }
}
const WORLD: readonly [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function angDiff(a: number, b: number): number { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

/** The look a moment later, on its way to where the driver looks now: the short way round, so that from one side to
 *  the back it goes on turning. */
export function easeLook(now: Look, to: Look, seconds: number): Look {
  const k = Math.min(1, Math.max(0, seconds) * LOOK_RATE);
  return { yaw: now.yaw + angDiff(to.yaw, now.yaw) * k, pitch: now.pitch + (to.pitch - now.pitch) * k, zoom: now.zoom + (to.zoom - now.zoom) * k };
}

/** A point of the car, given to the right of, above and behind its centre of mass. */
const inCar = (car: Seen, l: Vec3): Vec3 => [0, 1, 2].map(k => car.pos[k]! + car.right[k]! * l[0] + car.up[k]! * l[1] - car.fwd[k]! * l[2]) as Vec3;
/** The way the driver looks: the car's forward, turned by the look. */
const gaze = (car: Seen, look: Look, down: number): Vec3 => {
  const cy = Math.cos(look.yaw), sy = Math.sin(look.yaw), p = clamp(look.pitch - down, -1.2, 1.2), cp = Math.cos(p), sp = Math.sin(p);
  return [0, 1, 2].map(k => (car.fwd[k]! * cy + car.right[k]! * sy) * cp + car.up[k]! * sp) as Vec3;
};

/** Where the trackside camera stands for a car `s` metres along the stage: beside the road, on one side and the other
 *  in turn, at one of a few heights. */
export function postOf(st: Seen['st'], s: number): Vec3 {
  const k = Math.floor(s / POST_EVERY), q = roadAt(st, clamp((k + POST_AT) * POST_EVERY, 0, st.length)), side = k % 2 ? 1 : -1, out = q.hw + POST_OUT;
  const x = q.x - q.tz * side * out, z = q.z + q.tx * side * out, h = groundAt(st, x, z, q.i, {} as Ground).h;
  return [x, (h === h ? h : q.y) + POST_HIGH[((k % 4) + 4) % 4]!, z];
}

export interface Chaser {
  /** The shot of this frame. `snap` puts the chase camera straight behind the car, as at a start or after a reset, and
   *  stills the arm and the head. `calm`, for a driver who asks for less motion: the arm does not swing past where it
   *  rests, and the head stays still in the seat. */
  follow(car: Seen, mode: CameraMode, look: Look, dt: number, snap: boolean, calm?: boolean): Shot;
}

export function createChaser(): Chaser {
  const g = {} as Ground;
  let yaw = 0, last: CameraMode | '' = '', m = mountAt([0, 0, 0]);
  return {
    follow(car, mode, look, dt, snap, calm = false) {
      const P = car.pos;
      if (snap || last !== mode) m = mountAt(car.vel);
      let shot: Shot;
      if (mode === 'chase') {
        const hd = Math.atan2(car.fwd[0], -car.fwd[2]);
        let target = hd;
        if (car.speedF > 6) target = hd + clamp(angDiff(Math.atan2(car.vel[0], -car.vel[2]), hd), -0.6, 0.6) * 0.4;
        if (snap || last !== mode) yaw = target;
        yaw += angDiff(target, yaw) * Math.min(1, dt * 7);
        sway(m, car.vel, WORLD, calm ? CALM_ARM : ARM, dt);
        // the look turns the camera around the car, and tilts it: a look down lifts the eye over the car. The arm
        // moves the camera and what it looks at alike: it swings, and does not turn.
        const r = m.x, a = yaw + look.yaw, tilt = clamp(look.pitch, -1.2, 0.3), dx = Math.sin(a), dz = -Math.cos(a);
        const dist = (5.3 + Math.min(1.4, car.speed * 0.03)) * clamp(look.zoom, 0.5, 3), flat = dist * Math.cos(tilt);
        const ex = P[0] - dx * flat + r[0], ez = P[2] - dz * flat + r[2], gh = groundAt(car.st, ex, ez, car.hint, g).h;
        shot = {
          eye: [ex, Math.max(P[1] + 2.0 + r[1] - dist * Math.sin(tilt), (gh === gh ? gh : -1e9) + 0.7), ez],
          at: [P[0] + dx * 5 + r[0], P[1] + 0.7 + r[1], P[2] + dz * 5 + r[2]], up: [0, 1, 0],
          fov: 60 + Math.min(12, car.speed * 0.2), near: 0.3,
        };
      } else if (mode === 'cockpit') {
        // the head moves on the neck and turns in the car; the car's up is the picture's, so the cabin stands still
        // around the eye but for the head's jolts. The head does not tip with them: a driver holds the gaze.
        if (calm) m = mountAt(car.vel);
        else sway(m, car.vel, [car.right, car.up, vscale(car.fwd, -1)], NECK, dt);
        const eye = inCar(car, vadd(SEAT, m.x)), d = gaze(car, look, 0.07);
        shot = { eye, at: vadd(eye, vscale(d, 10)), up: [car.up[0], car.up[1], car.up[2]], fov: 68, near: 0.12 };
      } else if (mode === 'bonnet') {
        const eye = inCar(car, BONNET), d = gaze(car, look, 0.09);
        shot = { eye, at: vadd(eye, vscale(d, 10)), up: vnorm(vadd(vscale(car.up, 0.7), [0, 0.3, 0])), fov: 64, near: 0.2 };
      } else {
        // a long lens that keeps the car as large as it was: about 14 m of the road from top to bottom
        const eye = postOf(car.st, car.s), far = Math.hypot(P[0] - eye[0], P[1] - eye[1], P[2] - eye[2]);
        shot = { eye, at: [P[0], P[1] + 0.3, P[2]], up: [0, 1, 0], fov: clamp(2 * Math.atan(7 / Math.max(far, 1)) * 360 / TAU, 7, 55), near: 0.5 };
      }
      last = mode;
      return shot;
    },
  };
}
