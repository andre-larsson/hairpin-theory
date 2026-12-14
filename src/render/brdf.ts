// What a glossy surface sends back of the light that falls on it, as the world's fragment shader (gl.ts) computes it
// for each pixel: written here again without three.js, so that the tests can hold it. The two must say the same.
//
// A gloss (the clear coat of a car's paint, a window) is a dielectric: Fresnel's reflectance at normal incidence is
// ((n − 1) / (n + 1))², 0.04 for n = 1.5, rising to 1 at grazing incidence (Schlick's approximation). Its rough
// surface is a field of tiny mirrors whose normals are spread by GGX (Trowbridge-Reitz; Walter et al. 2007), shadowing
// each other by Smith's G (Schlick-GGX, k = α/2), with α the square of the roughness (Burley 2012). Under it the paint
// is Lambertian and gets what the gloss lets through. The sun is the only light with a direction; the sky and the
// ground are seen in the mirror direction, by the share that the lobe sends back from a light all round (Karis 2014,
// "Physically Based Shading on Mobile": an approximation of that integral).
//
// Units are the shader's: a radiance L is drawn as π L times the exposure, so a white Lambertian surface under an
// irradiance E is drawn as E (times the exposure), and a BRDF f is drawn with π f.

import type { Vec3 } from '../sim/util.ts';
import type { Lighting } from './light.ts';

/** Fresnel's reflectance at normal incidence for a refractive index n, against vacuum or air. */
export const fresnel0 = (n: number): number => ((n - 1) / (n + 1)) ** 2;
/** A clear coat or glass: n = 1.5. */
export const F0_GLOSS = fresnel0(1.5);

/** A car's paint: a clear coat over the colour, smooth as a polished coat is (the roughness is an assumption). The
 *  windows are in the same mesh, and glass is as smooth, with the same n. */
export const PAINT_GLOSS = { f0: F0_GLOSS, roughness: 0.15 };

/** Schlick's approximation of Fresnel's reflectance, at the cosine of the angle between the light and the half vector. */
export const schlick = (f0: number, cos: number): number => f0 + (1 - f0) * (1 - Math.max(0, cos)) ** 5;
/** GGX's distribution of the microfacets' normals, per steradian of the half vector, at the cosine to the normal. */
export function ggx(alpha: number, nh: number): number {
  const a2 = alpha * alpha, d = nh * nh * (a2 - 1) + 1;
  return a2 / (Math.PI * d * d);
}
/** Smith's shadowing and masking, Schlick-GGX with k = α/2, for the light's and the eye's cosines. */
export function smith(alpha: number, nl: number, nv: number): number {
  const k = alpha / 2;
  return nl / (nl * (1 - k) + k) * nv / (nv * (1 - k) + k);
}
/** The gloss's BRDF (per steradian) for a light in `l` seen from `v`, about the normal `n` (unit vectors). */
export function specular(f0: number, roughness: number, n: Vec3, l: Vec3, v: Vec3): number {
  const nl = dot(n, l), nv = dot(n, v);
  if (nl <= 0 || nv <= 0) return 0;
  const h = unit([l[0] + v[0], l[1] + v[1], l[2] + v[2]]), alpha = roughness * roughness;
  return ggx(alpha, dot(n, h)) * smith(alpha, nl, nv) * schlick(f0, dot(v, h)) / (4 * nl * nv);
}
/** The share of a light from all round that the gloss sends back toward `nv` (Karis's fit; the shader's EnvBRDFApprox). */
export function envShare(f0: number, roughness: number, nv: number): number {
  const r = [roughness * -1 + 1, roughness * -0.0275 + 0.0425, roughness * -0.572 + 1.04, roughness * 0.022 - 0.04];
  const a004 = Math.min(r[0]! * r[0]!, 2 ** (-9.28 * nv)) * r[0]! + r[1]!;
  return f0 * (-1.04 * a004 + r[2]!) + (1.04 * a004 + r[3]!);
}

/** The rain's water on what faces up, as the world's fragment shader lays it (gl.ts, FS). How wet a surface is goes
 *  from none where its normal rises 0.3 to all of it at 0.8, as the rain runs off a slope (`wetness`; chosen). Wet, it
 *  is a third darker (chosen). On a road the water lies as a film, smooth (roughness `road`) and with water's
 *  reflectance, 2% square on (n = 1.33); the ground drinks the water or holds it in drops on what grows, and so do the
 *  trees, the rocks and what stands by the road, so their gloss stays rough (`ground`; chosen). The gloss goes with how wet the surface is, as a share of it under water: until
 *  2026-12-14 a surface barely wet had the whole film's gloss, which mirrored the horizon's sky by 45% at a glance
 *  (docs/PLAN.md, 5). */
export const WET = { f0: 0.02, darken: 1 / 3, road: 0.25, ground: 0.6 } as const;
export const wetness = (ny: number): number => { const t = Math.min(1, Math.max(0, (ny - 0.3) / 0.5)); return t * t * (3 - 2 * t); };
/** The share of the sky that a wet surface mirrors toward `nv`: `ground` from 0 (a road's layer) to 1 (the ground's). */
export const wetShare = (wet: number, ground: number, nv: number): number => wet * envShare(WET.f0, WET.road + (WET.ground - WET.road) * ground, nv);

/** The sky as the sky's shader draws it (gl.ts, SKY_FS), without the haze near the sun, the disc and the clouds: from
 *  the horizon's radiance to the zenith's, by the elevation; below the horizon the ground's. */
export function skyAt(L: Pick<Lighting, 'zenith' | 'horizon' | 'ground'>, d: Vec3): Vec3 {
  if (d[1] < 0) return L.ground;
  const el = d[1] / Math.max(Math.hypot(d[0], d[2]), 1e-4), t = Math.min(1, Math.max(0, el * 1.6)) ** 0.6;
  return [0, 1, 2].map(c => L.horizon[c]! + (L.zenith[c]! - L.horizon[c]!) * t) as Vec3;
}

/** What the gloss adds to a pixel, as drawn: the sun's glint and the sky and the ground in the mirror. */
export function gloss(L: Pick<Lighting, 'zenith' | 'horizon' | 'ground' | 'sun' | 'sunDir'>, f0: number, roughness: number, n: Vec3, v: Vec3): Vec3 {
  const nv = Math.max(dot(n, v), 1e-4), r: Vec3 = [2 * nv * n[0] - v[0], 2 * nv * n[1] - v[1], 2 * nv * n[2] - v[2]];
  const env = skyAt(L, r), share = envShare(f0, roughness, nv), glint = Math.PI * specular(f0, roughness, n, L.sunDir, v) * Math.max(0, dot(n, L.sunDir));
  return [0, 1, 2].map(c => env[c]! * share + L.sun[c]! * glint) as Vec3;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
