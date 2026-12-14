// The air outside the car as a carrier of sound. Plain TypeScript with no browser, so that the tests can run it.
//
// The listener is the driver, in the seat, with air at Earth's pressure around the head: a closed cabin, or a helmet.
// Sound reaches the driver in two ways.
// - Through the car (structure-borne): the engine or the motors through their mounts, the wheels through the
//   suspension, stones and blows on the body. The panels give it to the air inside, which is the same on every
//   world, so the air outside plays no part, and it is heard in vacuum as well.
// - Through the air outside (airborne): the exhaust and the intake, the squeal and the roar of the tyres, the wind.
//   In vacuum there is none of it. Elsewhere, for a source that gives the same power W, the sound pressure at a
//   distance r is p = √(W ρc / 4πr²), so it goes with the square root of the air's acoustic impedance ρc; and on the
//   way to the driver the air absorbs some of the high frequencies.
//
// The environment gives the density of the air, of its oxygen and its temperature, but not what gas it is, so the
// gases are here: the speed of sound in each at a temperature (at another it goes with the square root of the
// temperature, as in an ideal gas), and how each absorbs. A gas is known by the share of oxygen in the air (Earth's
// air, under a dome as well), then by the world's id; air that is neither is taken to be Earth's gas.

import { EARTH, LHS_1140_B, MARS, TITAN, type Environment } from '../sim/environment.ts';

/** A gas, as sound goes through it. */
export interface Gas {
  readonly id: string;
  /** The speed of sound, m/s, at `temperature`, K. */
  readonly speed: number; readonly temperature: number;
  /** Shear viscosity and bulk viscosity (the share of the rotation of the molecules), Pa s; thermal conductivity,
   *  W/(m K); specific heat at constant pressure, J/(kg K); and the ratio of the specific heats. */
  readonly viscosity: number; readonly bulkViscosity: number; readonly conductivity: number; readonly cp: number; readonly gamma: number;
  /** The relaxations of the molecules' vibrations that absorb sound: for each, its frequency, Hz, and the absorption,
   *  Np/m, well above that frequency, both at `density`. Both go with the pressure, so with the density. */
  readonly relaxations: readonly (readonly [freq: number, plateau: number])[];
  /** The density, kg/m³, that the relaxations are given at. */
  readonly density: number;
}

// Earth's air at 20 °C and 50% relative humidity at sea level, by ISO 9613-1:1993 (Acoustics: attenuation of sound
// during propagation outdoors, part 1, equations 3 to 5): the relaxation frequencies of its oxygen and its nitrogen,
// which the water vapour sets, and how much each absorbs.
const T = 293.15, T0 = 293.15, T01 = 273.16, RH = 50;
const H = RH * 10 ** (-6.8346 * (T01 / T) ** 1.261 + 4.6151);      // water vapour, % of the molecules (1.15)
const FR_O = 24 + 4.04e4 * H * (0.02 + H) / (0.391 + H);           // Hz (35 kHz)
const FR_N = (T / T0) ** -0.5 * (9 + 280 * H * Math.exp(-4.17 * ((T / T0) ** (-1 / 3) - 1)));      // Hz (332 Hz)
const ISO_O = (T / T0) ** -2.5 * 0.01275 * Math.exp(-2239.1 / T), ISO_N = (T / T0) ** -2.5 * 0.1068 * Math.exp(-3352 / T);

/** Earth's air at 20 °C: 343 m/s. Viscosity, conductivity and heat capacity of dry air at 20 °C. Its bulk viscosity,
 *  0.6 times its shear viscosity, is the one at which `classical` gives ISO 9613-1's 1.84e-11 s²/m for the
 *  classical and rotational absorption. */
export const EARTH_AIR: Gas = Object.freeze<Gas>({
  id: 'earth', speed: 343, temperature: 293.15, viscosity: 1.81e-5, bulkViscosity: 0.6 * 1.81e-5, conductivity: 0.0257, cp: 1005, gamma: 1.4,
  relaxations: [[FR_O, ISO_O * FR_O], [FR_N, ISO_N * FR_N]], density: EARTH.airDensity,
});

/** The carbon dioxide of Mars at Jezero. Perseverance's microphones measured the speed of sound there, at 232 to
 *  240 K: 240 m/s below 240 Hz and about 250 m/s above (Maurice et al. 2022, "In situ recording of Mars soundscape", Nature 605, 653-658),
 *  where the vibration of CO₂ relaxes at about 240 Hz at Mars's pressure (at 40 kHz at Earth's). The same paper
 *  measured the absorption from 3 to 15 kHz, at 0.02 kg/m³ and 230 to 240 K: 0.21 ± 0.04 Np/m from 3 to 6 kHz,
 *  0.34 ± 0.05 from 6 to 11 and 0.43 ± 0.05 from 11 to 15 (95% intervals), against 0.01 on Earth at 8 kHz. Here the
 *  relaxation's plateau is 0.2 Np/m, and the classical absorption is computed from CO₂'s viscosity, conductivity and
 *  heat capacity at 740 Pa and 240 K (NIST Chemistry WebBook, fluid properties of carbon dioxide), with no bulk
 *  viscosity: the sum meets all three bands (0.23, 0.30 and 0.45 Np/m at their middles; a least-squares fit of the
 *  plateau gives 0.202). A single relaxation with the measured 10 m/s of dispersion would have a plateau of about
 *  0.25 Np/m. Below 3 kHz nothing was measured, and the absorption is what the relaxation gives: half the plateau
 *  at 240 Hz, and a fifth of it at 120 Hz. */
export const MARS_AIR: Gas = Object.freeze<Gas>({
  id: 'mars', speed: 240, temperature: 235, viscosity: 1.209e-5, bulkViscosity: 0, conductivity: 0.01228, cp: 780.4, gamma: 1.32,
  relaxations: [[240, 0.2]], density: MARS.airDensity,
});

/** The nitrogen of Titan at the surface: 1.47 bar and 94 K. Lorenz et al. 2014 ("Silence on Shangri-La: attenuation
 *  of Huygens acoustic signals suggests surface volatiles", Planetary and Space Science 90, 72-80) take the air at
 *  Huygens's landing site as 5.4 kg/m³ with a speed of sound of 194 m/s, and say that the low temperature makes the absorption by the gases themselves low. For pure nitrogen at 1.467 bar and
 *  94 K, the NIST Chemistry WebBook gives 5.45 kg/m³ and 193.8 m/s, and the viscosity, conductivity and heat capacity
 *  here. Nitrogen's vibration does not relax at 94 K (its vibrational temperature is 3352 K), so only the classical
 *  absorption is left, with the bulk viscosity in the same share as Earth's air. The few per cent of methane are
 *  left out. */
export const TITAN_AIR: Gas = Object.freeze<Gas>({
  id: 'titan', speed: 194, temperature: 94, viscosity: 6.59e-6, bulkViscosity: 0.6 * 6.59e-6, conductivity: 0.00886, cp: 1100, gamma: 1.447,
  relaxations: [], density: TITAN.airDensity,
});

/** The nitrogen of LHS 1140 b, as it is taken to be there (sim/environment.ts: an assumption): 1 bar at 267 K. The NIST
 *  Chemistry WebBook gives, for pure nitrogen at 1 bar and 267 K, 1.26255 kg/m³, 333.144 m/s, a viscosity of
 *  1.63324e-5 Pa s, a conductivity of 0.0235407 W/(m K), and heat capacities of 1041.45 and 742.847 J/(kg K) (Span et
 *  al. 2000; Lemmon & Jacobsen 2004; read on 2026-12-14: until then the air was at 250 K, 322.33 m/s). As on Titan, nitrogen's vibration does not relax at this temperature, with no
 *  water vapour or oxygen to help it, so only the classical absorption is left, with the bulk viscosity in the same
 *  share as Earth's air. */
export const LHS_1140_B_AIR: Gas = Object.freeze<Gas>({
  id: 'lhs1140b', speed: 333.144, temperature: 267, viscosity: 1.63324e-5, bulkViscosity: 0.6 * 1.63324e-5, conductivity: 0.0235407, cp: 1041.45, gamma: 1041.45 / 742.847,
  relaxations: [], density: LHS_1140_B.airDensity,
});

/** The gases by world. */
export const GASES: Readonly<Record<string, Gas>> = { earth: EARTH_AIR, mars: MARS_AIR, titan: TITAN_AIR, lhs1140b: LHS_1140_B_AIR };

/** The air outside the car: its gas and its density, or none. */
export interface Air {
  /** Null in vacuum. */
  readonly gas: Gas | null;
  readonly density: number;
  /** The speed of sound in it, m/s, at the environment's temperature. */
  readonly speed: number;
  /** The acoustic impedance ρc, kg/(m² s), and its square root against Earth's air: how loud a source that gives
   *  the same power is here, as a share of how loud it is on Earth. */
  readonly impedance: number; readonly level: number;
}

const EARTH_OXYGEN_SHARE = EARTH.oxygen / EARTH.airDensity;
/** The speed of sound in a gas at a temperature, K. */
export const speedIn = (gas: Gas, temperature: number): number => gas.speed * Math.sqrt((temperature > 0 ? temperature : gas.temperature) / gas.temperature);
/** The impedance of Earth's air, on Earth: what `level` is measured against. */
export const EARTH_IMPEDANCE = EARTH.airDensity * speedIn(EARTH_AIR, EARTH.temperature);

/** The air of an environment, as sound goes through it. */
export function airOf(env: Environment): Air {
  if (!(env.airDensity > 0)) return { gas: null, density: 0, speed: 0, impedance: 0, level: 0 };
  // Earth's air, wherever it is: on Earth, and under a dome on any world
  const earthLike = Math.abs(env.oxygen / env.airDensity / EARTH_OXYGEN_SHARE - 1) < 0.1;
  const gas = earthLike ? EARTH_AIR : GASES[env.id] ?? GASES[env.id.split('-')[0]!] ?? EARTH_AIR;
  const speed = speedIn(gas, env.temperature), impedance = env.airDensity * speed;
  return { gas, density: env.airDensity, speed, impedance, level: Math.sqrt(impedance / EARTH_IMPEDANCE) };
}

/** The classical absorption of a gas at a density, in Np/m per Hz², at the gas's own temperature (the worlds are
 *  within 15 K of theirs): what its viscosity and its conduction of heat take from a sound, α = 2π²f² / (ρc³) · (4μ/3 + μB + (γ-1)κ/cp) (Kinsler et al., Fundamentals of Acoustics, 4th
 *  ed., ch. 8). It goes against the density: thin air absorbs more. */
export function classical(gas: Gas, density: number): number {
  return 2 * Math.PI ** 2 / (density * gas.speed ** 3) * (4 / 3 * gas.viscosity + gas.bulkViscosity + (gas.gamma - 1) * gas.conductivity / gas.cp);
}

/** How much of a sound of frequency f the air absorbs, in Np/m of its amplitude: the classical absorption and each
 *  relaxation, which goes as (f/fr)² below its frequency and is flat above it. Nothing in vacuum, where there is no
 *  sound to absorb. */
export function absorption(air: Air, f: number): number {
  const gas = air.gas;
  if (!gas) return 0;
  const k = air.density / gas.density;
  let a = classical(gas, air.density) * f * f;
  for (const [fr0, plateau] of gas.relaxations) { const x = f / (fr0 * k); a += plateau * k * x * x / (1 + x * x); }
  return a;
}

/** Decibels from nepers. */
export const DB_PER_NEPER = 20 / Math.LN10;

/** How many decibels the air takes from a sound of frequency f over a path of r metres, on top of its spreading. */
export const lossDb = (air: Air, f: number, r: number): number => absorption(air, f) * r * DB_PER_NEPER;

/** The way from the sources outside the car to the driver's ear: the exhaust, the intake, the tyres and the edges of
 *  the body are one to three metres from the seat. */
export const AIR_PATH = 2;

/** What the air does to a sound on that way, as two filters: a high shelf for the relaxations in the audible band,
 *  and a low-pass for the rest, which grows as f². Without air nothing comes this way: `level` is 0. */
export interface AirFilter {
  /** Of the pressure that a source of the same power gives on Earth, the share it gives here: √(ρc / ρ₀c₀). */
  level: number;
  /** The shelf: its frequency, Hz, and what it takes above it, dB (0 or less). */
  shelfHz: number; shelfDb: number;
  /** The low-pass: where the rest of the absorption takes 3 dB, Hz. 20 kHz if it takes less there. */
  cutoff: number;
}

/** The highest frequency that the filters care about. */
export const TOP = 20000;
/** A relaxation at or above this frequency is in the low-pass, where it grows as f², and not in the shelf. */
const SHELF_TOP = 5000;

export function airFilter(air: Air, r = AIR_PATH): AirFilter {
  const gas = air.gas;
  if (!gas) return { level: 0, shelfHz: 1000, shelfDb: 0, cutoff: TOP };
  const k = air.density / gas.density, shelf = gas.relaxations.filter(([fr]) => fr * k < SHELF_TOP);
  let plateau = 0, weighted = 0;
  for (const [fr, p] of shelf) { plateau += p * k; weighted += p * k * fr * k; }
  const shelfDb = -plateau * r * DB_PER_NEPER, shelfHz = plateau > 0 ? weighted / plateau : 1000;
  // the rest: what the absorption takes beyond the shelf's plateau
  const rest = (f: number): number => lossDb(air, f, r) + shelfDb;
  let cutoff = TOP;
  if (rest(TOP) > 3) {
    let lo = 20, hi = TOP;
    for (let i = 0; i < 40; i++) { const mid = Math.sqrt(lo * hi); if (rest(mid) > 3) hi = mid; else lo = mid; }
    cutoff = Math.sqrt(lo * hi);
  }
  return { level: air.level, shelfHz, shelfDb, cutoff };
}
