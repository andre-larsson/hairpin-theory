import { EARTH_LAND, MARS_LAND, MOON_LAND, TITAN_LAND, type Land } from './land.ts';

/** The physical world a stage is driven in. The simulation takes it as an input and must not assume Earth. */
export interface Environment {
  readonly id: string;
  /** Acceleration of free fall, in m/s². */
  readonly gravity: number;
  /** Density of the air, in kg/m³. */
  readonly airDensity: number;
  /** Density of the oxygen in that air, in kg/m³: what an engine that breathes the air can burn its fuel in. */
  readonly oxygen: number;
  /** Temperature, in K, of the air, and of what a hot part of the car gives its heat to by radiation. Where there is
   *  no air, it is the temperature that the part's surroundings come to: half the sky and half the ground. */
  readonly temperature: number;
  /** The land where nothing is built (land.ts): what grows on it, whether snow lies on it, what lies on it. Under a
   *  dome it is the land outside; the floor under the dome is planted. */
  readonly land: Land;
}

/** Gravity and air are the values Loose Gravel has as literals, which `test/reference.test.ts` holds to the
 *  reference. Oxygen is 23.1% of the mass of dry air. */
export const EARTH: Environment = Object.freeze({ id: 'earth', gravity: 9.81, airDensity: 1.2, oxygen: 0.278, temperature: 288, land: EARTH_LAND });

/** Other places to drive: the gravity at the ground and the density of the air there. The Moon has no air, the air
 *  of Mars is a sixtieth of Earth's, and Titan's is four and a half times as thick under a seventh of the gravity.
 *  None has oxygen to burn a fuel in: the air of Mars is carbon dioxide with 0.16% oxygen by volume, a ten-thousandth
 *  of what Earth's air has in a cubic metre, and Titan's is nitrogen and methane.
 *  The temperatures are of the day, as the stages are drawn: Earth's is the mean at the ground (15 °C). On the Moon
 *  by day the ground is at about 390 K, and a part under the car that sees half of it and half of the black sky
 *  gives off its heat as to surroundings at 330 K. Mars's air by day near the equator is at about 250 K, and Titan's
 *  is at 94 K by day and by night. */
export const MOON: Environment = Object.freeze({ id: 'moon', gravity: 1.62, airDensity: 0, oxygen: 0, temperature: 330, land: MOON_LAND });
export const MARS: Environment = Object.freeze({ id: 'mars', gravity: 3.71, airDensity: 0.02, oxygen: 2.4e-5, temperature: 250, land: MARS_LAND });
export const TITAN: Environment = Object.freeze({ id: 'titan', gravity: 1.35, airDensity: 5.4, oxygen: 0, temperature: 94, land: TITAN_LAND });
export const WORLDS: readonly Environment[] = [EARTH, MOON, MARS, TITAN];

/** The air of a dome, which the dome keeps at 20 °C whatever the world outside it does. */
export const DOME_TEMPERATURE = 293;

/** A course under a dome: the world's gravity, and the air that the dome holds, which is Earth's at sea level and
 *  at DOME_TEMPERATURE. An engine that breathes runs there, and air cools the brakes. At 1 bar against a vacuum,
 *  every square metre of the shell is pushed outward with about 10 tonnes-force: a dome joined to a sealed floor is
 *  a closed vessel and rests on the ground, with the load as tension in its skin. On Titan the air outside is at 1.5 bar, so the shell is
 *  pressed in, as Earth's domes are. On Earth a dome holds the air that is there, and the course is under a roof. */
export function underDome(world: Environment): Environment {
  if (world.airDensity === EARTH.airDensity && world.oxygen === EARTH.oxygen) return world;
  return Object.freeze({ ...world, id: world.id + '-dome', airDensity: EARTH.airDensity, oxygen: EARTH.oxygen, temperature: DOME_TEMPERATURE });
}

/** The gravity under which Loose Gravel's numbers for the driver were chosen: how far the steering turns, and how
 *  fast the reference speeds take a crest. Such a number is written as it was chosen and then scaled: an
 *  acceleration by `gravity / CALIBRATION_GRAVITY`, a speed by the square root of that. Under this gravity the
 *  scale is exactly 1. */
export const CALIBRATION_GRAVITY = 9.81;
