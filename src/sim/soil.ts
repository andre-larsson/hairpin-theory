// Soft ground, as terramechanics models it: how far a wheel sinks into it by its load, how hard it is to roll through,
// and how much it can push on the wheel before it shears. The laws are Bekker's for a rigid wheel, with Reece's
// pressure-sinkage relation, which says how the ground's own weight, and so the gravity, holds it up (J. Y. Wong,
// "Predicting the performances of rigid rover wheels on extraterrestrial surfaces based on test results obtained on
// earth", Journal of Terramechanics 49 (2012) 49-61, equations 3, 4, 5 and 6).
//
//   pressure:   p = (kc / b + kφ · g / gSoil) · zⁿ          (Reece: the frictional part goes by the gravity)
//   sinkage:    z = [3 W / ((3 - n) (kc + b kφ') √D)]^(2 / (2n + 1)),   kφ' = kφ · g / gSoil
//   compaction: Rc = (kc + b kφ') z^(n + 1) / (n + 1)       (the work of pressing the rut, per metre rolled)
//   shear:      H = A c + W tan φ,   A = b √(D z)           (Mohr-Coulomb over the patch: the most it pushes)
//
// Peat under a mat of roots (moor; Wong's muskeg) is held up otherwise: by the peat under it, kp z, and by the mat,
// which bends round the patch's edge, 4 mm z² / Dh, Dh = 4 A / perimeter of the patch (J. Y. Wong, Radforth &
// Preston-Thomas 1982, J. Terramechanics 19, as He et al., J. Terramechanics 81 (2019) 3-22, equations 25 and 26 give
// it, read in full; its compaction resistance as Rahman et al., IIUM Engineering Journal 6 (2005), equation 5, read in
// full). A rigid wheel's patch is taken as b by √(D z), and its load as the pressure under it from its bottom to where
// it enters the ground, as Bekker's law has it (which is exactly this for n = 1):
//
//   load:       W = b √(D z) (⅔ kp z + 8/15 · 4 mm z² / Dh),   Dh = 2 b √(D z) / (b + √(D z))
//   compaction: Rc = b (kp z² / 2 + 4 mm z³ / (3 Dh))
//
// b is the tread's width, D the wheel's diameter and W its load. A tyre is taken as a rigid wheel: it is one while
// the pressure under it is less than its inflation pressure (Wong, Theory of Ground Vehicles), which on these grounds
// is so (test/soil.test.ts). Soft ground is plastic: it keeps its rut, where here a wheel that carries less rises.

export interface Soil {
  /** The exponent of the pressure-sinkage relation. */
  readonly n: number;
  /** The cohesive modulus, N/m^(n+1), and the frictional modulus, N/m^(n+2), measured under the gravity `g`. */
  readonly kc: number; readonly kphi: number; readonly g: number;
  /** Cohesion, Pa, and the angle of internal friction, rad. */
  readonly c: number; readonly phi: number;
  /** Peat under a mat (Wong's muskeg): the stiffness of the peat, kp, and of its mat, mm, both N/m³. Where it is given,
   *  the ground holds a wheel up by it, and n, kc and kφ are not used; measured on Earth, and so far only there. */
  readonly mat?: { readonly kp: number; readonly mm: number };
}

/** The width of a tyre's tread, m: a rally car's, about 205 mm (chosen, for every car). */
export const TREAD = 0.2;

/** The frictional modulus under the gravity g: the ground's own weight holds it up (Reece). */
const kphiAt = (s: Soil, g: number): number => s.kphi * (g / s.g);

/** How far a rigid wheel of diameter D, with a tread b wide, sinks under a load W, under the gravity g. */
export function sinkage(s: Soil, g: number, W: number, D: number, b: number): number {
  if (W <= 0) return 0;
  if (s.mat) {      // W grows with z: halve the range 48 times, from 0 to 2 m
    let lo = 0, hi = 2;
    for (let k = 0; k < 48; k++) { const z = (lo + hi) / 2; if (matHolds(s.mat, z, D, b) < W) lo = z; else hi = z; }
    return (lo + hi) / 2;
  }
  return (3 * W / ((3 - s.n) * (s.kc + b * kphiAt(s, g)) * Math.sqrt(D))) ** (2 / (2 * s.n + 1));
}

/** The force it takes to roll a wheel of diameter D through, with its rut z deep (D matters only to a mat). */
export function compaction(s: Soil, g: number, z: number, b: number, D: number): number {
  if (s.mat) { if (!(z > 0)) return 0; const l = Math.sqrt(D * z), dh = 2 * b * l / (b + l); return b * (s.mat.kp * z * z / 2 + 4 * s.mat.mm * z * z * z / (3 * dh)); }
  return z > 0 ? (s.kc + b * kphiAt(s, g)) * z ** (s.n + 1) / (s.n + 1) : 0;
}

/** The most that the ground can push on the wheel, along it or across it, before it shears. */
export function shear(s: Soil, W: number, z: number, D: number, b: number): number {
  return b * Math.sqrt(D * Math.max(0, z)) * s.c + W * Math.tan(s.phi);
}

/** What peat under a mat holds a rigid wheel up by with its rut z deep. */
function matHolds(m: { kp: number; mm: number }, z: number, D: number, b: number): number {
  const l = Math.sqrt(D * z), dh = 2 * b * l / (b + l);
  return b * l * (2 / 3 * m.kp * z + 8 / 15 * 4 * m.mm * z * z / dh);
}
