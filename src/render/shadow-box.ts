// Where the sun's shadow map is: a box that the sun looks along, around the part of the stage that the eye sees near
// it. Its middle is snapped to the map's texels, across the sun's beam, so that a shadow does not crawl as the box
// follows the car. No three.js here, so the tests can run it.

import { vdot, vnorm, type Vec3 } from '../sim/util.ts';

export interface ShadowBox {
  /** The middle of the box, snapped; where the sun's camera stands (half the depth back from it toward the sun). */
  middle: Vec3; eye: Vec3;
  /** The sun's camera: it looks along `fwd` (the way the light goes), with `up` up and `right` to the right. */
  fwd: Vec3; up: Vec3; right: Vec3;
  /** Half the width and the height of the box, m; its depth, m; the size of one texel of the map, m. */
  half: number; depth: number; texel: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The box around `at`, `half` m to each side across the beam of a sun in `sunDir` (toward the sun), `depth` m along it,
 *  for a map of `size` texels a side. */
export function shadowBox(at: Vec3, sunDir: Vec3, half: number, depth: number, size: number): ShadowBox {
  const fwd = vnorm([-sunDir[0], -sunDir[1], -sunDir[2]]);
  // across the beam: right is level, unless the sun is overhead
  const ref: Vec3 = Math.abs(fwd[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0];
  const right = vnorm(cross(fwd, ref)), up = cross(right, fwd);
  const texel = 2 * half / size, snap = (x: number): number => Math.round(x / texel) * texel;
  const a = snap(vdot(at, right)), b = snap(vdot(at, up)), c = vdot(at, fwd);
  const middle: Vec3 = [a * right[0] + b * up[0] + c * fwd[0], a * right[1] + b * up[1] + c * fwd[1], a * right[2] + b * up[2] + c * fwd[2]];
  const eye: Vec3 = [middle[0] - fwd[0] * depth / 2, middle[1] - fwd[1] * depth / 2, middle[2] - fwd[2] * depth / 2];
  return { middle, eye, fwd, up, right, half, depth, texel };
}
