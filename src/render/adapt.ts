// The eye's adaptation to the colour of the light (BD of docs/PLAN.md, as the user chose on 2026-12-14): an eye takes
// the light it is in as white, so snow under LHS 1140 b's star, or in Titan's orange noon, looks white after a while.
// light.ts keeps the light physical, scaled by one exposure for its brightness and not for its colour; this is the
// last step, where the picture is made (gl.ts: uAdapt, on every colour that a shader puts out). It is von Kries's law:
// a gain on each kind of cone, here in CAT02's space (the cone responses of CIECAM02), which sends the light's own
// white to a grey of its luminance. With a degree D the gain is D times that and 1 − D of none, as CIECAM02 mixes its
// degree of adaptation. Numbers only: the tests hold it to the closed forms.

import { luminance } from './light.ts';
import type { Vec3 } from '../sim/util.ts';

/** A 3×3 matrix, row by row. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Linear Rec. 709 RGB to CIE XYZ, white D65 (ITU-R BT.709 and IEC 61966-2-1; from memory). Its middle row is
 *  `luminance`'s. */
export const RGB_XYZ: Mat3 = [0.4124, 0.3576, 0.1805, 0.2126, 0.7152, 0.0722, 0.0193, 0.1192, 0.9505];
/** CIE XYZ to CAT02's cone responses (CIE 159:2004, CIECAM02; from memory). */
export const XYZ_CAT02: Mat3 = [0.7328, 0.4296, -0.1624, -0.7036, 1.6975, 0.0061, 0.0030, 0.0136, 0.9834];

export const mul = (a: Mat3, b: Mat3): Mat3 => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => {
  const r = Math.floor(k / 3), c = k % 3;
  return a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
}) as unknown as Mat3;
export const apply = (m: Mat3, v: Vec3): Vec3 => [0, 1, 2].map(r => m[r * 3]! * v[0] + m[r * 3 + 1]! * v[1] + m[r * 3 + 2]! * v[2]) as Vec3;
export function inverse(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  return [A / det, (c * h - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * e - b * d) / det];
}

/** Linear RGB to the cone responses, and back. */
const TO_CONES = mul(XYZ_CAT02, RGB_XYZ), FROM_CONES = inverse(TO_CONES);

/** What the picture's colour is multiplied by, for an eye adapted to the light `white` (linear RGB: a white surface in
 *  full light, as light.ts gives it) to the degree `degree` (0 none, 1 all): the light's white goes to a grey of its
 *  luminance, as far as the degree takes it, and is then exposed again as light.ts exposes (a white level surface in
 *  full light at 1.0, or its brightest channel at 1.0 where that is more). So fully adapted the white is white, 1.0
 *  in every channel; not at all, the picture is as light.ts made it, to the last bit; and a grey light is left as it
 *  is at every degree. */
export function adaptation(white: Vec3, degree: number): Mat3 {
  if (degree <= 0) return IDENTITY;
  const y = luminance(white), lw = apply(TO_CONES, white), lt = apply(TO_CONES, [y, y, y]);
  const g = [0, 1, 2].map(k => lw[k]! > 0 ? degree * lt[k]! / lw[k]! + 1 - degree : 1);
  const a = mul(FROM_CONES, mul([g[0]!, 0, 0, 0, g[1]!, 0, 0, 0, g[2]!], TO_CONES)), aw = apply(a, white);
  const k = 1 / Math.max(luminance(aw), aw[0], aw[1], aw[2], 1e-9);
  return a.map(x => x * k) as unknown as Mat3;
}

/** The settings (game/prefs.ts: ADAPT_STEPS): none, as the picture was until 2026-12-14; partly; fully; and over time. */
export const ADAPT_NONE = 0, ADAPT_PARTIAL = 1, ADAPT_FULL = 2, ADAPT_OVER_TIME = 3;
/** How far Partial adapts: half the way (chosen). */
export const PARTIAL = 0.5;
/** Over time: the eye's adaptation to a new light has a fast part and a slow one, which takes it most of the way. The
 *  slow part's half-life is about 20 s (Rinner and Gegenfurtner 2000, Vision Research 40, "Time course of chromatic
 *  adaptation for color appearance and discrimination": read in a search's summary), and the adaptation is 90% done
 *  after about 60 s (Fairchild and Reniff 1995, J. Opt. Soc. Am. A 12, 824: read in a search's summary of its
 *  abstract). So the fast part, taken as at once, is 0.2 of it and the slow part 0.8, which leaves 0.8 / 8 = 0.1 at
 *  60 s (the split is chosen to fit the two). */
export const ADAPT_HALF_LIFE = 20, ADAPT_SLOW = 0.8;
/** The degree of adaptation `seconds` after the eye came into a light, over time. */
export const adaptedBy = (seconds: number): number => 1 - ADAPT_SLOW * 2 ** (-Math.max(0, seconds) / ADAPT_HALF_LIFE);
/** The degree for a setting, `seconds` after the stage was shown. */
export function degreeOf(setting: number, seconds: number): number {
  return setting === ADAPT_FULL ? 1 : setting === ADAPT_PARTIAL ? PARTIAL : setting === ADAPT_OVER_TIME ? adaptedBy(seconds) : 0;
}
