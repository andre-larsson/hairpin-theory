/** The physical world a stage is driven in. The simulation takes it as an input and must not assume Earth. */
export interface Environment {
  readonly id: string;
  /** Acceleration of free fall, in m/s². */
  readonly gravity: number;
  /** Density of the air, in kg/m³. */
  readonly airDensity: number;
}

/** The two values Loose Gravel has as literals. `test/reference.test.ts` holds them to the reference. */
export const EARTH: Environment = Object.freeze({ id: 'earth', gravity: 9.81, airDensity: 1.2 });

/** Other places to drive: the gravity at the ground and the density of the air there. The Moon has no air, the air
 *  of Mars is a sixtieth of Earth's, and Titan's is four and a half times as thick under a seventh of the gravity. */
export const MOON: Environment = Object.freeze({ id: 'moon', gravity: 1.62, airDensity: 0 });
export const MARS: Environment = Object.freeze({ id: 'mars', gravity: 3.71, airDensity: 0.02 });
export const TITAN: Environment = Object.freeze({ id: 'titan', gravity: 1.35, airDensity: 5.4 });
export const WORLDS: readonly Environment[] = [EARTH, MOON, MARS, TITAN];

/** The gravity under which Loose Gravel's numbers for the driver were chosen: how far the steering turns, and how
 *  fast the reference speeds take a crest. Such a number is written as it was chosen and then scaled: an
 *  acceleration by `gravity / CALIBRATION_GRAVITY`, a speed by the square root of that. Under this gravity the
 *  scale is exactly 1. */
export const CALIBRATION_GRAVITY = 9.81;
