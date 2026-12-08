// The cameras: where the eye is and what it looks at, as numbers. Nothing here is three.js, so the tests run it; the
// view (view.ts) puts the shot into its camera.
//
//   chase      behind the car, turning with it and a little with its slide. The driver's look turns it around the
//              car: to the sides, and to the front of the car to see what follows.
//   cockpit    the driver's eye, in the left seat. The look turns the head.
//   bonnet     over the bonnet, with nothing of the car in the way.
//   trackside  for a replay: cameras that stand beside the road, each following the car past it.

import type { Seen } from '../sim/physics.ts';
import { groundAt, roadAt, type Ground } from '../sim/stage.ts';
import { TAU, clamp, vadd, vnorm, vscale, type Vec3 } from '../sim/util.ts';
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
  /** The shot of this frame. `snap` puts the chase camera straight behind the car, as at a start or after a reset. */
  follow(car: Seen, mode: CameraMode, look: Look, dt: number, snap: boolean): Shot;
}

export function createChaser(): Chaser {
  const g = {} as Ground;
  let yaw = 0, h = 0, last: CameraMode | '' = '';
  return {
    follow(car, mode, look, dt, snap) {
      const P = car.pos;
      let shot: Shot;
      if (mode === 'chase') {
        const hd = Math.atan2(car.fwd[0], -car.fwd[2]);
        let target = hd;
        if (car.speedF > 6) target = hd + clamp(angDiff(Math.atan2(car.vel[0], -car.vel[2]), hd), -0.6, 0.6) * 0.4;
        if (snap || last !== mode) { yaw = target; h = P[1] + 2.0; }
        yaw += angDiff(target, yaw) * Math.min(1, dt * 7);
        h += (P[1] + 2.0 - h) * Math.min(1, dt * 9);
        // the look turns the camera around the car, and tilts it: a look down lifts the eye over the car
        const a = yaw + look.yaw, tilt = clamp(look.pitch, -1.2, 0.3), dx = Math.sin(a), dz = -Math.cos(a);
        const dist = (5.3 + Math.min(1.4, car.speed * 0.03)) * clamp(look.zoom, 0.5, 3), flat = dist * Math.cos(tilt);
        const ex = P[0] - dx * flat, ez = P[2] - dz * flat, gh = groundAt(car.st, ex, ez, car.hint, g).h;
        shot = {
          eye: [ex, Math.max(h - dist * Math.sin(tilt), (gh === gh ? gh : -1e9) + 0.7), ez], at: [P[0] + dx * 5, P[1] + 0.7, P[2] + dz * 5], up: [0, 1, 0],
          fov: 60 + Math.min(12, car.speed * 0.2), near: 0.3,
        };
      } else if (mode === 'cockpit') {
        // the head turns in the car, and the car's up is the picture's: the cabin stands still around the eye
        const eye = inCar(car, SEAT), d = gaze(car, look, 0.07);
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
