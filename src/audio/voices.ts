// What the vehicles and the ground do not say about how they sound: the engines' cylinders, the motors' poles and
// their inverters' switching, and the sound of each kind of ground. Plain TypeScript with no browser.

import type { GroundZone } from '../sim/stage.ts';
import type { Vehicle } from '../sim/vehicle.ts';

/** The cylinders of each combustion car's engine, by vehicle id. A four-stroke engine fires each cylinder once in two
 *  turns of the crank, so it fires rpm/60 · cylinders/2 times a second. Chosen to suit each car:
 *  - rally-car: a turbocharged four, as a four-wheel-drive rally car of Loose Gravel's kind has;
 *  - classic: a V6 with no turbo that wants its revs (218 N m at 7000 rpm in a car of 980 kg), as the rear-wheel-drive
 *    rally cars of the 1970s had;
 *  - front: a four with no turbo that revs to 8600, as the front-wheel-drive kit cars of the 1990s had. */
export const CYLINDERS: Readonly<Record<string, number>> = { 'rally-car': 4, classic: 6, front: 4 };
/** For a combustion car that is not in the table. */
export const DEFAULT_CYLINDERS = 4;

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
  /** The wavelength, m, of the texture whose bumps come up the suspension as a rumble: at v m/s it rumbles at v/λ Hz. */
  wavelength: number;
}
export const GROUND_SOUNDS: Readonly<Record<GroundZone['kind'], GroundSound>> = {
  tarmac: { squeal: 1, grit: 0, gritHz: 3000, roar: 1, roarHz: 1000, wavelength: 0.12 },
  gravel: { squeal: 0, grit: 1, gritHz: 2600, roar: 0.8, roarHz: 1300, wavelength: 0.07 },
  snow: { squeal: 0.12, grit: 0.35, gritHz: 1100, roar: 0.45, roarHz: 700, wavelength: 0.2 },
  deepsnow: { squeal: 0, grit: 0.3, gritHz: 500, roar: 0.3, roarHz: 450, wavelength: 0.3 },
  grass: { squeal: 0, grit: 0.15, gritHz: 1500, roar: 0.4, roarHz: 600, wavelength: 0.25 },
};
