// Rain as the eye sees it: drops that fall at their terminal speed in a box that moves with the eye, each drawn as the
// streak that it makes in the time that the eye takes a moving point in. Numbers only, so that the tests can run it;
// view.ts draws it (gl.ts: rainMaterial).

import { rng, type Vec3 } from '../sim/util.ts';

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
  /** Each drop's streak in the world: its two ends, six numbers. */
  readonly lines: Float32Array;
}

export function createRain(count: number, seed = 1): Rain {
  const r = rng(seed), at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    at[i * 3] = (r() * 2 - 1) * RAIN_HALF; at[i * 3 + 1] = r() * RAIN_TALL - RAIN_BELOW; at[i * 3 + 2] = (r() * 2 - 1) * RAIN_HALF;
  }
  return { at, lines: new Float32Array(count * 6) };
}

const wrap = (x: number, lo: number, span: number): number => x < lo ? x + span * Math.ceil((lo - x) / span) : x >= lo + span ? x - span * Math.floor((x - lo) / span) : x;

/** Moves the drops on by dt for an eye at `eye` that moves at `eyeVel`: each falls, the eye moves on, and a drop that
 *  leaves the box comes in at the other side. Then each streak is the way the drop went past the eye in SHUTTER. */
export function stepRain(rain: Rain, eye: Vec3, eyeVel: Vec3, dt: number): void {
  const a = rain.at, l = rain.lines, n = a.length / 3;
  const rx = -eyeVel[0], ry = -DROP_FALL - eyeVel[1], rz = -eyeVel[2];      // a drop's velocity against the eye
  for (let i = 0; i < n; i++) {
    const k = i * 3, x = wrap(a[k]! + rx * dt, -RAIN_HALF, 2 * RAIN_HALF), y = wrap(a[k + 1]! + ry * dt, -RAIN_BELOW, RAIN_TALL), z = wrap(a[k + 2]! + rz * dt, -RAIN_HALF, 2 * RAIN_HALF);
    a[k] = x; a[k + 1] = y; a[k + 2] = z;
    const j = i * 6;
    l[j] = eye[0] + x; l[j + 1] = eye[1] + y; l[j + 2] = eye[2] + z;
    l[j + 3] = l[j]! - rx * SHUTTER; l[j + 4] = l[j + 1]! - ry * SHUTTER; l[j + 5] = l[j + 2]! - rz * SHUTTER;
  }
}
