// What the vehicles and the ground do not say about how they sound: the engines' cylinders, the motors' poles and
// their inverters' switching, and the sound of each kind of ground. Plain TypeScript with no browser.

import { DRY_SAND, LUNAR_SOIL, MARS_SOIL, MUD_SOIL, PEAT, TILLED_SOIL, TITAN_SOIL } from '../sim/land.ts';
import type { Soil } from '../sim/soil.ts';
import type { GroundZone } from '../sim/stage.ts';
import { smooth } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import type { EngineVoice } from './engine-model.ts';

/** The cylinders of each combustion car's engine, by vehicle id. A four-stroke engine fires each cylinder once in two
 *  turns of the crank, so it fires rpm/60 · cylinders/2 times a second. Chosen to suit each car:
 *  - rally-car: a turbocharged four, as a four-wheel-drive rally car of Loose Gravel's kind has;
 *  - classic: a V6 with no turbo that wants its revs (218 N m at 7000 rpm in a car of 980 kg), as the rear-wheel-drive
 *    rally cars of the 1970s had;
 *  - front: a four with no turbo that revs to 8600, as the front-wheel-drive kit cars of the 1990s had. */
export const CYLINDERS: Readonly<Record<string, number>> = { 'rally-car': 4, classic: 6, front: 4 };
/** For a combustion car that is not in the table. */
export const DEFAULT_CYLINDERS = 4;

/** Each combustion car's engine and exhaust as the engine model (engine-model.ts) hears them, by vehicle id. The
 *  vehicles have no displacement: each engine is taken as 2.0 L, as the engine braking takes them (vehicle.ts), and
 *  the rest is chosen to suit the car, as engines of their kind are built:
 *  - rally-car: a turbocharged four of 86 × 86 mm, compression 9, firing 1-3-4-2, its four primaries into the turbine
 *    unequal (0.30 and 0.38 m, as a cast manifold has them);
 *  - classic: an even-firing V6 of 86 × 57 mm with no turbo, compression 10, firing 1-4-2-5-3-6 so that the banks
 *    take turns, each bank's three primaries (0.6 m) into a collector, and the two banks' pipes meeting at the
 *    silencer, one 0.4 m longer than the other;
 *  - front: a four of 86 × 86 mm with no turbo, compression 11, firing 1-3-4-2, a 4-2-1 header of equal lengths
 *    (0.75 m primaries, 1 and 4 together and 2 and 3, 0.45 m secondaries).
 *  The silencers are taken to be made to the same noise limit (a rally's rules set one), so the model scales each
 *  engine to the same level at its reference (NORMAL_RMS at REFERENCE in engine-model.ts). */
export const ENGINE_VOICES: Readonly<Record<string, EngineVoice>> = {
  'rally-car': {
    bore: 0.086, stroke: 0.086, compression: 9, firing: [0, 540, 180, 360],
    primary: [0.30, 0.38, 0.38, 0.30], group: [0, 0, 0, 0], groupPipe: [0],
    tail: 0.6, tailDiameter: 0.065, turbine: 400, silencer: 1500,
  },
  classic: {
    bore: 0.086, stroke: 0.057, compression: 10, firing: [0, 240, 480, 120, 360, 600],
    primary: [0.6, 0.6, 0.6, 0.6, 0.6, 0.6], group: [0, 0, 0, 1, 1, 1], groupPipe: [0.9, 1.3],
    tail: 0.5, tailDiameter: 0.055, turbine: 0, silencer: 1200,
  },
  front: {
    bore: 0.086, stroke: 0.086, compression: 11, firing: [0, 540, 180, 360],
    primary: [0.75, 0.75, 0.75, 0.75], group: [0, 1, 1, 0], groupPipe: [0.45, 0.45],
    tail: 0.5, tailDiameter: 0.055, turbine: 0, silencer: 1800,
  },
};
/** For a combustion car that is not in the table: a four with no turbo and a 4-1 header of equal lengths. */
export const DEFAULT_ENGINE_VOICE: EngineVoice = {
  bore: 0.086, stroke: 0.086, compression: 10, firing: [0, 540, 180, 360],
  primary: [0.6, 0.6, 0.6, 0.6], group: [0, 0, 0, 0], groupPipe: [0.5],
  tail: 0.5, tailDiameter: 0.055, turbine: 0, silencer: 1500,
};
export const engineVoiceOf = (v: Vehicle): EngineVoice | null => v.powertrain === 'combustion' ? ENGINE_VOICES[v.id] ?? DEFAULT_ENGINE_VOICE : null;

/** An electric car's motors: the pole pairs of each (both axles' motors alike) and the frequency at which its
 *  inverter switches. A motor's currents, and the forces between its stator and its rotor, turn at the electrical
 *  frequency, rpm/60 · pole pairs; the whine is that frequency and its orders. The inverter's switching is heard as a
 *  steady tone with sidebands at twice the electrical frequency on either side. */
export interface MotorSound { polePairs: number; carrier: number }
/** By vehicle id. Chosen, as the vehicles do not say: electric, permanent-magnet motors with eight poles (four
 *  pole pairs) and an inverter that switches at 8 kHz, a frequency at which traction inverters can be heard. */
export const MOTOR_SOUNDS: Readonly<Record<string, MotorSound>> = { electric: { polePairs: 4, carrier: 8000 } };
export const DEFAULT_MOTOR_SOUND: MotorSound = { polePairs: 4, carrier: 8000 };

export const cylindersOf = (v: Vehicle): number => v.powertrain === 'combustion' ? CYLINDERS[v.id] ?? DEFAULT_CYLINDERS : 0;
export const motorSoundOf = (v: Vehicle): MotorSound => MOTOR_SOUNDS[v.id] ?? DEFAULT_MOTOR_SOUND;

/** How a kind of ground sounds under a tyre. Shares are of the loudest that the mix allows for each sound. */
export interface GroundSound {
  /** The squeal of a sliding tyre: the tread sticks and slips on a hard, smooth surface and sings. */
  squeal: number;
  /** Grit: stones, or snow, crushed under the tyre and thrown at the wheel arches and the floor; and the centre of
   *  its band, Hz. */
  grit: number; gritHz: number;
  /** The roar of the tyre on the texture of the ground, through the air, and the centre of its band, Hz. Tyre and
   *  road noise peaks at about 1 kHz (Sandberg and Ejsmont, Tyre/Road Noise Reference Book, 2002). */
  roar: number; roarHz: number;
  /** The wavelength, m, of the texture whose bumps come up the suspension as a rumble: at v m/s it rumbles at v/λ Hz.
   *  Effective wavelengths chosen for the low band in cabin recordings, not measured road geometry. */
  wavelength: number;
  /** How much of the roar's and the grit's level comes in sprays (SPRAY in mix.ts), 0 to 1: all of it on gravel,
   *  where it was measured in a cabin, and none on tarmac, which throws nothing. The rest are chosen: nobody has
   *  listened to them. */
  spray: number;
}
export const GROUND_SOUNDS: Readonly<Record<GroundZone['kind'], GroundSound>> = {
  tarmac: { squeal: 1, grit: 0, gritHz: 3000, roar: 1, roarHz: 1000, wavelength: 0.28, spray: 0 },
  gravel: { squeal: 0, grit: 1, gritHz: 2600, roar: 0.8, roarHz: 1300, wavelength: 0.30, spray: 1 },
  snow: { squeal: 0.12, grit: 0.35, gritHz: 1100, roar: 0.45, roarHz: 700, wavelength: 0.2, spray: 0.5 },
  deepsnow: { squeal: 0, grit: 0.3, gritHz: 500, roar: 0.3, roarHz: 450, wavelength: 0.3, spray: 0.5 },
  grass: { squeal: 0, grit: 0.15, gritHz: 1500, roar: 0.4, roarHz: 600, wavelength: 0.25, spray: 0.5 },
};

/** Soft ground, since 2026-12-15 (BC of docs/PLAN.md): a zone with a soil (soil.ts: a field, the moor, mud, and the
 *  loose soil of the other worlds off the road) is heard by its soil, not by the kind of ground it is drawn as: a tyre
 *  sinks into it and throws clods, mud or sand, not stones, so a field no longer sounds as gravel does. Clods thud on
 *  the floor, low; mud and peat slap, lower and softer; sand and regolith hiss, high, as fine grains do on the floor.
 *  Chosen, as the rest of the table: nobody has listened to them. */
export const SOIL_SOUNDS = {
  clods: { squeal: 0, grit: 0.25, gritHz: 450, roar: 0.35, roarHz: 400, wavelength: 0.35, spray: 0.7 },
  mud: { squeal: 0, grit: 0.12, gritHz: 300, roar: 0.3, roarHz: 250, wavelength: 0.4, spray: 0.6 },
  sand: { squeal: 0, grit: 0.4, gritHz: 4500, roar: 0.35, roarHz: 700, wavelength: 0.3, spray: 0.8 },
} as const satisfies Record<string, GroundSound>;
/** Each soil of land.ts and how it sounds. Titan's is damp (Huygens's landing site, from memory), so it throws clods. */
export const SOIL_KINDS: ReadonlyMap<Soil, GroundSound> = new Map<Soil, GroundSound>([
  [TILLED_SOIL, SOIL_SOUNDS.clods], [TITAN_SOIL, SOIL_SOUNDS.clods], [MUD_SOIL, SOIL_SOUNDS.mud], [PEAT, SOIL_SOUNDS.mud],
  [DRY_SAND, SOIL_SOUNDS.sand], [MARS_SOIL, SOIL_SOUNDS.sand], [LUNAR_SOIL, SOIL_SOUNDS.sand],
]);
/** Snow squeaks under a load when it is colder than about −10 °C: the pressure no longer melts its grains, and they
 *  are crushed (outreach pages on the squeak of snow, read in a search's summary; a manuscript of Laurentian
 *  University found the squeal of a bat rubbed on snow at −20 °C at 850 Hz and its multiples, the same). So from
 *  −10 °C to −20 °C the snow's crunch goes over to this: louder and higher, at twice that peak (chosen). Snow is at
 *  most 0 °C, whatever the air: Earth's snow, at 15 °C of air, crunches as before. */
export const SQUEAK = { grit: 0.6, gritHz: 1700 } as const;
export const SQUEAK_FROM = 263.15, SQUEAK_ALL = 253.15;
/** How a zone of ground sounds under a tyre at a temperature, K: by its soil where it has one and is not snow, the
 *  snow by how cold it is, and the rest by its kind. */
export function groundSound(zone: GroundZone, kelvin: number): GroundSound {
  const snowy = zone.kind === 'snow' || zone.kind === 'deepsnow';
  if (zone.soil && !snowy) return SOIL_KINDS.get(zone.soil) ?? SOIL_SOUNDS.clods;
  const g = GROUND_SOUNDS[zone.kind];
  if (!snowy) return g;
  const t = smooth(SQUEAK_FROM, SQUEAK_ALL, Math.min(273.15, kelvin));
  return t > 0 ? { ...g, grit: g.grit + (SQUEAK.grit - g.grit) * t, gritHz: g.gritHz + (SQUEAK.gritHz - g.gritHz) * t } : g;
}
