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
}

/** The width of a tyre's tread, m: a rally car's, about 205 mm (chosen, for every car). */
export const TREAD = 0.2;

/** The frictional modulus under the gravity g: the ground's own weight holds it up (Reece). */
const kphiAt = (s: Soil, g: number): number => s.kphi * (g / s.g);

/** How far a rigid wheel of diameter D, with a tread b wide, sinks under a load W, under the gravity g. */
export function sinkage(s: Soil, g: number, W: number, D: number, b: number): number {
  if (W <= 0) return 0;
  return (3 * W / ((3 - s.n) * (s.kc + b * kphiAt(s, g)) * Math.sqrt(D))) ** (2 / (2 * s.n + 1));
}

/** The force it takes to roll the wheel through, with its rut z deep. */
export function compaction(s: Soil, g: number, z: number, b: number): number {
  return z > 0 ? (s.kc + b * kphiAt(s, g)) * z ** (s.n + 1) / (s.n + 1) : 0;
}

/** The most that the ground can push on the wheel, along it or across it, before it shears. */
export function shear(s: Soil, W: number, z: number, D: number, b: number): number {
  return b * Math.sqrt(D * Math.max(0, z)) * s.c + W * Math.tan(s.phi);
}
