// Rain as the eye sees it: drops that fall at their terminal speed in a box that moves with the eye, each drawn as the
// streak that it makes in the time that the eye takes a moving point in. A drop goes along with the wind it falls
// through. A streak that passes through the car's cabin is not drawn (glass.ts: crossesCabin), so that it does not
// rain in the car. Numbers only, so that the tests can run it; view.ts draws it (gl.ts: rainMaterial).

import type { Seen } from '../sim/physics.ts';
import { rng, type Vec3 } from '../sim/util.ts';
import { crossesCabin } from './glass.ts';
import { CG } from './models.ts';

/** A drop of 2 mm falls at 6.5 m/s in Earth's air at sea level (Gunn & Kinzer 1949, "The terminal velocity of fall for
 *  water droplets in stagnant air", J. Meteor. 6, 243, whose drops of 0.1 to 5.3 mm are the standard; the 6.5 m/s is
 *  quoted from memory: its table was not found): every drop here is one. */
export const DROP_FALL = 6.5;
/** How long the eye takes a moving point in, s: a drop is drawn as the streak it makes in that time (chosen). */
export const SHUTTER = 1 / 40;
/** The box of drops around the eye: 18 m to each side, from 4 m below the eye to 10 m above it (chosen). */
export const RAIN_HALF = 18, RAIN_BELOW = 4, RAIN_TALL = 14;

export interface Rain {
  /** Each drop's place from the eye, m: x, y, z. */
  readonly at: Float32Array;
  /** The streaks to draw in the world: two ends each, six numbers, the first `drawn` of them. */
  readonly lines: Float32Array;
  drawn: number;
}

export function createRain(count: number, seed = 1): Rain {
  const r = rng(seed), at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at[i * 3] = (r() * 2 - 1) * RAIN_HALF; at[i * 3 + 1] = r() * RAIN_TALL - RAIN_BELOW; at[i * 3 + 2] = (r() * 2 - 1) * RAIN_HALF;
  }
  return { at, lines: new Float32Array(count * 6), drawn: 0 };
}

const wrap = (x: number, lo: number, span: number): number => x < lo ? x + span * Math.ceil((lo - x) / span) : x >= lo + span ? x - span * Math.floor((x - lo) / span) : x;
/** No streak this far from the car's centre of mass can reach its cabin, m. */
const NEAR = 4;
const a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0, 0];

const STILL: Readonly<Vec3> = [0, 0, 0];
/** Moves the drops on by dt for an eye at `eye` that moves at `eyeVel`: each falls, the eye moves on, and a drop that
 *  leaves the box comes in at the other side. Then each streak is the way the drop went past the eye in SHUTTER; with
 *  a `car`, those that pass through its cabin are left out. `wind`: the air's velocity, which every drop has (a drop of
 *  2 mm takes some metres to take up a change in it: left out). */
export function stepRain(rain: Rain, eye: Vec3, eyeVel: Vec3, dt: number, car?: Pick<Seen, 'pos' | 'right' | 'up' | 'fwd'>, wind: Readonly<Vec3> = STILL): void {
  const at = rain.at, l = rain.lines, n = at.length / 3;
  const rx = wind[0] - eyeVel[0], ry = -DROP_FALL - eyeVel[1], rz = wind[2] - eyeVel[2];      // a drop's velocity against the eye
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 3, x = wrap(at[k]! + rx * dt, -RAIN_HALF, 2 * RAIN_HALF), y = wrap(at[k + 1]! + ry * dt, -RAIN_BELOW, RAIN_TALL), z = wrap(at[k + 2]! + rz * dt, -RAIN_HALF, 2 * RAIN_HALF);
    at[k] = x; at[k + 1] = y; at[k + 2] = z;
    const x0 = eye[0] + x, y0 = eye[1] + y, z0 = eye[2] + z, x1 = x0 - rx * SHUTTER, y1 = y0 - ry * SHUTTER, z1 = z0 - rz * SHUTTER;
    if (car && Math.hypot(x0 - car.pos[0], y0 - car.pos[1], z0 - car.pos[2]) < NEAR && crossesCabin(inCar(car, x0, y0, z0, a), inCar(car, x1, y1, z1, b))) continue;
    const j = kept++ * 6;
    l[j] = x0; l[j + 1] = y0; l[j + 2] = z0; l[j + 3] = x1; l[j + 4] = y1; l[j + 5] = z1;
  }
  rain.drawn = kept;
}

/** A point of the world as the car's models have it: to its right, up from the ground under its centre of mass, and
 *  back. */
function inCar(car: Pick<Seen, 'pos' | 'right' | 'up' | 'fwd'>, x: number, y: number, z: number, out: Vec3): Vec3 {
  const dx = x - car.pos[0], dy = y - car.pos[1], dz = z - car.pos[2];
  out[0] = dx * car.right[0] + dy * car.right[1] + dz * car.right[2];
  out[1] = dx * car.up[0] + dy * car.up[1] + dz * car.up[2] + CG;
  out[2] = -(dx * car.fwd[0] + dy * car.fwd[1] + dz * car.fwd[2]);
  return out;
}
