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
// A hit or a hard landing shakes the chase camera and the driver's eye: the picture turns this way and that, for up
// to a second.
//
// The arm and the neck are a mass on a spring and a damper at a point of the car (`Mount`), moved by how the car's
// velocity changes from one frame to the next: so they work the same in a race and a replay, on every world, and
// for a landing, a hit or a hard stop alike. Every number of them is chosen, but for the neck's, which are as a
// seated body's are measured to shake (from memory, below). The shake (`Shake`) is read from the same velocity, and
// from how long the car has been in the air; its numbers are chosen too.

import { EARTH } from '../sim/environment.ts';
import type { Seen } from '../sim/physics.ts';
import { groundAt, roadAt, type Ground } from '../sim/stage.ts';
import { DEG, TAU, clamp, noise1, vadd, vcross, vdot, vnorm, vscale, type Vec3 } from '../sim/util.ts';
import { STEP } from '../game/stepper.ts';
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
/** The chase camera's arm, along the camera's heading: across it (to the right), up, and along it (back), level
 *  whatever the slope. Soft across (a corner at 1 g swings it 0.48 m out, and it swings past by a third of that as
 *  the corner ends); stiffer and damped more along it, so that braking at 1 g brings it 0.39 m nearer and letting go
 *  of the brake swings it past by an eighth of that (e^(−πζ/√(1−ζ²)) at ζ 0.55), as the user asked on 2026-12-14,
 *  "make camera a bit less springy in forward/backward direction" (it was as across: 0.48 m, a third); stiffer up and
 *  down, and lively, so that a landing dips it and it bounces back up by nearly half the dip. It stops 1.2 m from
 *  where it rests, well inside the 2.65 m that the nearest chase camera stands off. Chosen. */
export const ARM: Spring = { omega: [4.5, 7, 5], zeta: [0.35, 0.25, 0.55], most: 1.2 };
/** The arm for a driver who asks for less motion: damped so that it does not swing past, and as stiff as the arm was
 *  before it was made springier, so that it lags no more than it did (0.39 m at 1 g). */
export const CALM_ARM: Spring = { omega: [5, 8, 5], zeta: [1, 1, 1], most: ARM.most };
/** The share of the car's change of velocity that moves the arm on a world of `gravity`, m/s²: all of it up to
 *  Earth's, and above it Earth's over the world's, so that the arm swings as far for a load in the world's g as for
 *  the same load on Earth (braking at 1.87 g on LHS 1140 b brings it as near as braking at 1 g on Earth). Under a
 *  stronger pull the car brakes, turns and bounces the harder, and the arm, moved by the acceleration in m/s², swung
 *  half as far again as on Earth (measured on 2026-12-12 with the electric car on North Cut: 0.35 m rms along the
 *  ground against 0.25, and 0.53 m up and down at the 99th percentile against 0.34), which the user found too much;
 *  on the Moon and Mars, where it swings far less, they found it right, and it is kept there. Chosen. The neck, the
 *  driver's own, feels the world's pull as it is. */
export const armShare = (gravity: number): number => gravity > EARTH.gravity ? EARTH.gravity / gravity : 1;
/** The pull that a car's tyres hold it to, m/s²: the world's `gravity`, and a fan car's fans pressing as they turn now
 *  in air of `rho` kg/m³, most spin² (rho / air) (vehicle.ts: fanSpinOf, as physics.ts's fanNow: the pressure a fan
 *  makes goes as ρ n²), over its mass, as physics.ts's `felt`; with every wheel on the ground, so that a jump does not
 *  change it. The fans press the fan car down with about one and a half times its weight on Earth, and it brakes and
 *  turns about as much harder as a car under that gravity would: so the arm takes `armShare` of this pull (since
 *  2026-12-18, as the user asked: "camera for fan car is a bit to springy/back-and-forth"), and as the fans spin up or
 *  down with the driver's button, or stop in a world with no air, the arm follows. Chosen, as armShare. */
export function pullOn(car: Pick<Seen, 'spec' | 'fanSpin'>, gravity: number, rho: number): number {
  const fan = car.spec.fan;
  return fan && rho > 0 ? gravity + fan.most * car.fanSpin * car.fanSpin * (rho / fan.air) / car.spec.mass : gravity;
}
/** The driver's head on the neck, along the car's right, up and back. A seated body shakes most at 4 to 6 Hz up and
 *  down (from memory: Griffin, Handbook of Human Vibration, 1990); across and along the car, held by the seat and the
 *  harness, the head is taken to swing at 3 Hz (chosen): braking at 1 g moves it 2.8 cm forward. It stops 6 cm from
 *  where it rests (chosen), so the cabin (no nearer than 0.2 m to the seat's eye) stays beyond where the picture begins. */
export const NECK: Spring = { omega: [TAU * 3, TAU * 5, TAU * 3], zeta: [0.4, 0.35, 0.4], most: 0.06 };

/** How a hit or a hard landing shakes the camera: the picture turns this way and that, by a noise, as far as the shake
 *  is strong (its square: a small one hardly shows, so the driving does not buzz), and the shake dies down at a steady
 *  rate. Chosen, and to be tuned by eye. */
export const SHAKE = {
  /** A change of the car's velocity beyond what this acceleration gives in the frame, m/s², is a hit: about 3 g, over
   *  what driving gives on the ground (measured, races at 0.9 of the pace: at most 2.5 g on Earth; 3.6 g on LHS
   *  1140 b, over 3 g in 10 ticks of 15 549). Hits into trees are 10 to 120 g, a landing that bottoms out 5 to 80 g. */
  hit: 30,
  /** The change beyond it that shakes the camera fully, m/s. */
  hitFull: 6,
  /** A landing after more than this in the air, s, shakes it by `land` at most, less as the speed at which the car
   *  came down into the ground is less: by 1 − e^(−speed / `landSpeed`) of it (`landShake`). Measured, across the
   *  ground: 1 to 10 m/s on Earth's jumps, up to 2.5 m/s on the Moon's. Until 2026-12-14 it was the speed over 3 m/s,
   *  so a landing from 3 m/s up shook fully; the user asked then to "reduce camera shakes for jumps, especially large
   *  jumps": a landing at 1 m/s turns the picture by 0.08 of the angles (it was 0.11), at 2.4 m/s by 0.23 (0.64), at
   *  4 m/s and more by 0.31 to 0.36 (1). */
  flight: 0.15, land: 0.6, landSpeed: 1.5,
  /** For this long after a landing, s, the change of velocity along the ground's normal is not a hit: it is the
   *  landing's own (the springs taken up, a bottoming out of 5 to 80 g), which the landing has shaken for. A change
   *  across the ground (a tree, a rock) is a hit still. */
  settle: 0.4,
  /** It dies down by this share of the whole a second: from the fullest, in a second. */
  decay: 1,
  /** At its fullest, the picture turns by up to these, rad: to the right, up, and about the way it looks. */
  yaw: 2.5 * DEG, pitch: 4 * DEG, roll: 3.5 * DEG,
  /** How many times a second the noise that turns it takes a new value. */
  rate: 16,
} as const;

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
 *  go: kept, it would come out at once when the race went on. `axes` are the spring's, unit and square; `share` of
 *  the change moves it (armShare). */
export function sway(m: Mount, vel: Vec3, axes: readonly [Vec3, Vec3, Vec3], s: Spring, dt: number, share = 1): void {
  const dv: Vec3 = [vel[0] - m.was[0], vel[1] - m.was[1], vel[2] - m.was[2]];
  m.was = [vel[0], vel[1], vel[2]];
  if (!(dt > 0)) return;
  for (let k = 0; k < 3; k++) {
    const d = vdot(dv, axes[k]!) * share, w = s.omega[k]!;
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
/** `sway` for a mount kept along the world's axes, on a spring whose axes turn (the chase camera's arm, which turn
 *  with its heading): the offset and its rate are taken along `axes` for the frame and back, so the mass stays where
 *  it is in the world as they turn under it, and only the spring's pull goes by them. With the world's axes, or a
 *  spring that is the same along every axis, it is `sway`. */
export function swayAlong(m: Mount, vel: Vec3, axes: readonly [Vec3, Vec3, Vec3], s: Spring, dt: number, share = 1): void {
  const [a, b, c] = axes, into = (w: Vec3): Vec3 => [vdot(w, a), vdot(w, b), vdot(w, c)];
  const back = (l: Vec3): Vec3 => [a[0] * l[0] + b[0] * l[1] + c[0] * l[2], a[1] * l[0] + b[1] * l[1] + c[1] * l[2], a[2] * l[0] + b[2] * l[1] + c[2] * l[2]];
  const local: Mount = { x: into(m.x), v: into(m.v), was: m.was };
  sway(local, vel, axes, s, dt, share);
  m.x = back(local.x); m.v = back(local.v); m.was = local.was;
}

/** How strong the shake is, of 1 (`trauma`), the time that the noise is read at (`clock`), s, and what it reads of
 *  the car: its velocity at the last frame, and of the flight it is in, the longest that it has been in the air and
 *  its velocity then. */
export interface Shake { trauma: number; clock: number; was: Vec3; flown: number; fall: Vec3; settle: number; normal: Vec3 }
export const shakeAt = (vel: Vec3): Shake => ({ trauma: 0, clock: 0, was: [vel[0], vel[1], vel[2]], flown: 0, fall: [0, 0, 0], settle: 0, normal: [0, 1, 0] });
/** How much a landing at `speed` into the ground, m/s, shakes the picture, of 1. */
export const landShake = (speed: number): number => SHAKE.land * (1 - Math.exp(-Math.max(0, speed) / SHAKE.landSpeed));
/** Moves the shake on by a frame of `dt` seconds in which the car came to `car`; `ground` gives the way the ground
 *  faces under the car, a unit vector, and is asked at a landing only. A hit is the change of velocity in the frame
 *  beyond what `SHAKE.hit` gives in it, or in a tick where the frame is shorter: the ticks come 60 times a second, and
 *  at 144 frames a second a tick's whole change falls in one frame. A landing is the frame where the car has a wheel
 *  on the ground again after a flight, and it shakes by the speed into the ground: across the ground, as the car
 *  leans in the air, and a landing on a slope that falls away is soft. For `SHAKE.settle` after it, a change of
 *  velocity along the ground's normal there is the landing's and not a hit. The velocity is read where the car had been
 *  in the air the longest, and not at the last frame, as a replay draws a frame between two ticks partway from one to
 *  the other. As the arm's, a frame of no seconds moves nothing, and what happened in it is let go. */
export function jolt(sh: Shake, car: Pick<Seen, 'vel' | 'air'>, dt: number, ground: () => Vec3): void {
  const v = car.vel, d: Vec3 = [v[0] - sh.was[0], v[1] - sh.was[1], v[2] - sh.was[2]];
  sh.was = [v[0], v[1], v[2]];
  let add = 0;
  if (car.air > 0) { if (car.air >= sh.flown) { sh.flown = car.air; sh.fall = [v[0], v[1], v[2]]; } }
  else if (sh.flown > 0) {
    if (sh.flown > SHAKE.flight && dt > 0) { const n = ground(); add += landShake(-vdot(sh.fall, n)); sh.settle = SHAKE.settle; sh.normal = n; }
    sh.flown = 0;
  }
  if (!(dt > 0)) return;
  let dv = Math.hypot(d[0], d[1], d[2]);
  if (sh.settle > 0) { const k = vdot(d, sh.normal); dv = Math.hypot(d[0] - k * sh.normal[0], d[1] - k * sh.normal[1], d[2] - k * sh.normal[2]); sh.settle -= dt; }
  add += Math.max(0, dv - SHAKE.hit * Math.max(dt, STEP)) / SHAKE.hitFull;
  sh.trauma = Math.min(1, Math.max(0, sh.trauma - SHAKE.decay * dt) + add);
  sh.clock += dt;
}
/** The way the ground faces under the car, from its height a metre to each side: up where it has none. */
export function groundFacing(car: Pick<Seen, 'st' | 'pos' | 'hint'>, g: Ground): Vec3 {
  const [x, , z] = car.pos, h = (dx: number, dz: number): number => groundAt(car.st, x + dx, z + dz, car.hint, g).h;
  const n: Vec3 = [h(-1, 0) - h(1, 0), 2, h(0, -1) - h(0, 1)];
  return n[0] === n[0] && n[2] === n[2] ? vnorm(n) : [0, 1, 0];
}
/** How far the shake turns the picture now: to the right, up, and about the way it looks, rad. */
/** The picture's width for its height that the shake was set for: 16:9 (chosen, as most screens are). */
export const WIDE = 16 / 9;
/** The share of the shake that a picture `aspect` wide for its height gets. A wider picture moves its side edges
 *  further for the same turn, and they are further out in the side of the eye, where motion is felt most: the roll
 *  moves a point at the side's edge by its distance from the middle, so by the width, and a turn to the side moves it
 *  by sec² of its angle from the middle. So the whole shake is turned down by WIDE over the width, which keeps the
 *  roll's movement at the side edges as on a 16:9 picture of the same height; the turn to the side's there is 5 to
 *  12% more at 21:9 and 27 to 44% more at 32:9, over the cameras' 60° to 72° of height. A narrower picture keeps it
 *  all: its middle moves as much as a 16:9 one's. As the user asked on 2026-12-10, who found the shake a bit too
 *  strong on an ultrawide screen and right, maybe a bit weak, in half of its width. */
export const shakeForWidth = (aspect: number): number => aspect > WIDE ? WIDE / aspect : 1;

export function shakeAngles(sh: Shake): Vec3 {
  const a = sh.trauma * sh.trauma, t = sh.clock * SHAKE.rate;
  return a > 0 ? [SHAKE.yaw * a * noise1(t, 11), SHAKE.pitch * a * noise1(t, 23), SHAKE.roll * a * noise1(t, 37)] : [0, 0, 0];
}
/** The shot turned about its eye: `yaw` to the right, `pitch` up, and `roll` about the way it looks, the top to the
 *  right. The eye stays where it is. */
export function turned(shot: Shot, [yaw, pitch, roll]: Vec3): Shot {
  if (yaw === 0 && pitch === 0 && roll === 0) return shot;
  const f: Vec3 = [shot.at[0] - shot.eye[0], shot.at[1] - shot.eye[1], shot.at[2] - shot.eye[2]], far = Math.hypot(f[0], f[1], f[2]);
  const fw = vscale(f, 1 / far), r = vnorm(vcross(fw, shot.up)), u = vcross(r, fw);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const d = [0, 1, 2].map(k => (fw[k]! * cy + r[k]! * sy) * cp + u[k]! * sp) as Vec3;
  // the right and up of the turned picture, before it rolls
  const r2: Vec3 = [r[0] * cy - fw[0] * sy, r[1] * cy - fw[1] * sy, r[2] * cy - fw[2] * sy], u2 = vcross(r2, d);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return { ...shot, at: vadd(shot.eye, vscale(d, far)), up: [u2[0] * cr + r2[0] * sr, u2[1] * cr + r2[1] * sr, u2[2] * cr + r2[2] * sr] };
}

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
   *  stills the arm, the head and the shake. `calm`, for a driver who asks for less motion: the arm does not swing past
   *  where it rests, the head stays still in the seat, and nothing shakes. `shake`, the driver's setting (game/prefs.ts):
   *  a hit or a landing turns the picture by this share of `SHAKE`'s angles, 1 if not given, and by less on a picture
   *  wider for its height than `WIDE` (`aspect`, WIDE if not given: shakeForWidth); the eye stays where it is. `wider`,
   *  the driver's setting too: degrees more (or fewer) of view from top to bottom, from the chase camera, the cockpit
   *  and the bonnet, 0 if not given; a camera beside the road keeps the lens that holds the car at one size. */
  follow(car: Seen, mode: CameraMode, look: Look, dt: number, snap: boolean, calm?: boolean, shake?: number, aspect?: number, wider?: number): Shot;
  /** The world's gravity, m/s², and its air's density, kg/m³, for the chase camera's arm (armShare of pullOn): Earth's
   *  gravity and no air until it is told. */
  world(gravity: number, rho: number): void;
}

export function createChaser(): Chaser {
  const g = {} as Ground;
  let yaw = 0, last: CameraMode | '' = '', m = mountAt([0, 0, 0]), sh = shakeAt([0, 0, 0]), gravity = EARTH.gravity, rho = 0;
  return {
    world(g, air) { gravity = g; rho = air; },
    follow(car, mode, look, dt, snap, calm = false, setting = 1, aspect = WIDE, wider = 0) {
      const P = car.pos;
      if (snap || last !== mode) { m = mountAt(car.vel); sh = shakeAt(car.vel); }
      jolt(sh, car, dt, () => groundFacing(car, g));
      // a hit or a hard landing shakes the chase camera and the driver's head; the bonnet is bolted to the body, which
      // shakes as the car does, and a camera beside the road is not hit
      // the setting and the picture's width scale the angles, not the shake's strength, which they go by the square of
      const strength = setting * shakeForWidth(aspect);
      const shake = calm || !(strength > 0) ? [0, 0, 0] as Vec3 : vscale(shakeAngles(sh), strength);
      let shot: Shot;
      if (mode === 'chase') {
        const hd = Math.atan2(car.fwd[0], -car.fwd[2]);
        let target = hd;
        if (car.speedF > 6) target = hd + clamp(angDiff(Math.atan2(car.vel[0], -car.vel[2]), hd), -0.6, 0.6) * 0.4;
        if (snap || last !== mode) yaw = target;
        yaw += angDiff(target, yaw) * Math.min(1, dt * 7);
        // the arm's axes: across the camera's heading, up, and along it, back
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        swayAlong(m, car.vel, [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], calm ? CALM_ARM : ARM, dt, armShare(pullOn(car, gravity, rho)));
        // the look turns the camera around the car, and tilts it: a look down lifts the eye over the car. The arm
        // moves the camera and what it looks at alike: it swings, and does not turn.
        const r = m.x, a = yaw + look.yaw, tilt = clamp(look.pitch, -1.2, 0.3), dx = Math.sin(a), dz = -Math.cos(a);
        const dist = (5.3 + Math.min(1.4, car.speed * 0.03)) * clamp(look.zoom, 0.5, 3), flat = dist * Math.cos(tilt);
        const ex = P[0] - dx * flat + r[0], ez = P[2] - dz * flat + r[2], gh = groundAt(car.st, ex, ez, car.hint, g).h;
        shot = {
          eye: [ex, Math.max(P[1] + 2.0 + r[1] - dist * Math.sin(tilt), (gh === gh ? gh : -1e9) + 0.7), ez],
          at: [P[0] + dx * 5 + r[0], P[1] + 0.7 + r[1], P[2] + dz * 5 + r[2]], up: [0, 1, 0],
          fov: 60 + Math.min(12, car.speed * 0.2) + wider, near: 0.3,
        };
        shot = turned(shot, shake);
      } else if (mode === 'cockpit') {
        // the head moves on the neck and turns in the car; the car's up is the picture's, so the cabin stands still
        // around the eye but for the head's jolts. The head does not tip with them, as a driver holds the gaze, but
        // for the shake of a hit or a hard landing.
        if (calm) m = mountAt(car.vel);
        else sway(m, car.vel, [car.right, car.up, vscale(car.fwd, -1)], NECK, dt);
        const eye = inCar(car, vadd(SEAT, m.x)), d = gaze(car, look, 0.07);
        shot = turned({ eye, at: vadd(eye, vscale(d, 10)), up: [car.up[0], car.up[1], car.up[2]], fov: 68 + wider, near: 0.12 }, shake);
      } else if (mode === 'bonnet') {
        const eye = inCar(car, BONNET), d = gaze(car, look, 0.09);
        shot = { eye, at: vadd(eye, vscale(d, 10)), up: vnorm(vadd(vscale(car.up, 0.7), [0, 0.3, 0])), fov: 64 + wider, near: 0.2 };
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
