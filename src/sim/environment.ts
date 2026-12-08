import { BARE_EARTH_LAND, EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND, type Land } from './land.ts';

/** The physical world a stage is driven in. The simulation takes it as an input and must not assume Earth. */
export interface Environment {
  readonly id: string;
  /** What it is called. */
  readonly name: string;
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
  /** The weather and the hour (the plan's step 8), on Earth's open stages; with none, a clear day with the sun at 51°. */
  readonly conditions?: Conditions;
}

/** The weather: clear, rain (a wet road: `WET` in stage.ts, and an overcast sky), or fog (the light only: the road
 *  stays dry). */
export type Weather = 'clear' | 'rain' | 'fog';
/** The hour: day (the sun at 51°), a low sun (7°), or night (the moon, and the car's lamps). */
export type Hour = 'day' | 'low' | 'night';
export interface Conditions { readonly weather: Weather; readonly hour: Hour }
export const WEATHERS: readonly Weather[] = ['clear', 'rain', 'fog'];
export const HOURS: readonly Hour[] = ['day', 'low', 'night'];

/** A world in some weather and at some hour: a new id (`earth-rain-night`), so that a best time in the rain is kept
 *  apart from a dry one. A clear day is the world itself. The air's temperature stays the world's (a mild night, a
 *  warm rain: chosen). */
export function inConditions(world: Environment, c: Conditions): Environment {
  if (c.weather === 'clear' && c.hour === 'day') return world;
  const id = [world.id, c.weather === 'clear' ? '' : c.weather, c.hour === 'day' ? '' : c.hour].filter(Boolean).join('-');
  return Object.freeze({ ...world, id, conditions: c });
}
/** Why a weather or an hour is not offered on a course, or '' where it is. Earth's weather and the hours are Earth's
 *  (on the other worlds the hour would change what the ground and the sky are at, which is not modelled; nor on an
 *  Earth with another gravity or air, ownWorld); under a
 *  dome the light is the panels' and there is no weather; and rain on snow is slush, which is not modelled. */
export function notOffered(world: Environment, surface: string, dome: boolean, w: Weather, h: Hour): string {
  if (w === 'clear' && h === 'day') return '';
  if (dome) return 'Under a dome there is no weather, and the light is the panels\'.';
  if (world.id.startsWith('earth-')) return 'Weather and the hours are modelled on Earth as it is.';
  if (world.id !== 'earth') return 'Weather and the hours are modelled on Earth only.';
  if (w === 'rain' && surface === 'snow') return 'Rain on snow is slush, which is not modelled.';
  return '';
}

/** Gravity and air are the values Loose Gravel has as literals, which `test/reference.test.ts` holds to the
 *  reference. Oxygen is 23.1% of the mass of dry air. */
export const EARTH: Environment = Object.freeze({ id: 'earth', name: 'Earth', gravity: 9.81, airDensity: 1.2, oxygen: 0.278, temperature: 288, land: EARTH_LAND });

/** Other places to drive: the gravity at the ground and the density of the air there. The Moon has no air, the air
 *  of Mars is a sixtieth of Earth's, and Titan's is four and a half times as thick under a seventh of the gravity.
 *  None has oxygen to burn a fuel in: the air of Mars is carbon dioxide with 0.16% oxygen by volume, a ten-thousandth
 *  of what Earth's air has in a cubic metre, and Titan's is nitrogen and methane.
 *  The temperatures are of the day, as the stages are drawn: Earth's is the mean at the ground (15 °C). On the Moon
 *  by day the ground is at about 390 K, and a part under the car that sees half of it and half of the black sky
 *  gives off its heat as to surroundings at 330 K. Mars's air by day near the equator is at about 250 K, and Titan's
 *  is at 94 K by day and by night. */
export const MOON: Environment = Object.freeze({ id: 'moon', name: 'Moon', gravity: 1.62, airDensity: 0, oxygen: 0, temperature: 330, land: MOON_LAND });
export const MARS: Environment = Object.freeze({ id: 'mars', name: 'Mars', gravity: 3.71, airDensity: 0.02, oxygen: 2.4e-5, temperature: 250, land: MARS_LAND });
export const TITAN: Environment = Object.freeze({ id: 'titan', name: 'Titan', gravity: 1.35, airDensity: 5.4, oxygen: 0, temperature: 94, land: TITAN_LAND });

/** Earth's mass times the constant of gravitation, m³/s², and its equatorial radius, m: the IAU's nominal values
 *  (Resolution B3, 2015), the Earth masses and Earth radii of the papers on planets of other stars. */
export const GM_EARTH = 3.986004e14, R_EARTH = 6.3781e6;

/** LHS 1140 b, a super-Earth 49 light years away, in the habitable zone of a red dwarf. Its mass is 5.60 ± 0.19
 *  Earth masses and its radius 1.730 ± 0.025 Earth radii (Cadieux et al. 2024, ApJL 960, L3, from its transits and
 *  the star's wobble): its gravity, from those, is 18.3 m/s², 1.87 times Earth's, more than any other world here.
 *  Its density says that a tenth or more of its mass is water, likely ice over its rock; the climate models of the
 *  same paper give it an ocean frozen over but for a patch under the star. It is taken to be locked to its star, as
 *  the paper takes it, so the star stands still in its sky: at 51° up, as on every world here, the place is 39° from
 *  the point under the star, on the ice.
 *  Its air is not known: JWST's transits rule out air rich in hydrogen, and hint at nitrogen at 2.3σ (Cadieux et al.
 *  2024, ApJL 970, L2), but do not rule out none. Ice in sunlight in vacuum would not last (at 250 K its vapour
 *  pressure is 76 Pa), so ice speaks for some air. Here it is the air of the paper's models, 1 bar of nitrogen (their
 *  400 ppm of carbon dioxide is left out): an assumption. NIST's density for nitrogen at 1 bar and 250 K is
 *  1.3488 kg/m³ (the NIST Chemistry WebBook, Span et al. 2000). No oxygen: outside a dome only the electric car runs.
 *  The temperature is an assumption too: the star gives that place 455 W/m² (0.43 of the light Earth gets, Cadieux
 *  et al. 2024a, at 39° from the vertical), and snow that takes in half of it, as snow does of a red dwarf's light,
 *  most of which is near infrared, where snow absorbs, comes to 252 K. Neither the air's warming nor the heat that
 *  it carries to the night side is known: 250 K, −23 °C. */
export const LHS_1140_B: Environment = Object.freeze({
  id: 'lhs1140b', name: 'LHS 1140 b', gravity: GM_EARTH * 5.60 / (1.730 * R_EARTH) ** 2, airDensity: 1.3488, oxygen: 0, temperature: 250, land: LHS_1140_B_LAND,
});
export const WORLDS: readonly Environment[] = [EARTH, MOON, MARS, TITAN, LHS_1140_B];

/** The gravity that a world of the driver's own may have, m/s²: about a tenth of Earth's to two and a half times it.
 *  Measured with `node tools/drive.ts --gravity`: the autopilot drives the courses at both ends, each car set up for
 *  the gravity (test/own.test.ts holds a part of it). And the most air, as a multiple of the world's own. */
export const OWN_GRAVITY: readonly [least: number, most: number] = [1, 25], OWN_AIR_MOST = 4;

/** A world of the driver's own: `base` with another gravity (m/s²) or with air of another density (kg/m³). The air is
 *  the world's own gas, thinner or thicker, with its oxygen in proportion; a world with no air has no gas to make
 *  thicker, and keeps none. The name, the temperature and the star stay the world's, and the land does but for its
 *  plants, which need the air: with none, Earth's land is bare (land.ts: BARE_EARTH_LAND). Its id is the world's with the
 *  numbers after it (`earth-g4.9-a2.4`), so a best time there is its own, and what goes by the world (its gas, its
 *  dust, its light) finds it by the id's first part. With the world's own numbers it is the world itself. */
export function ownWorld(base: Environment, gravity: number, airDensity: number): Environment {
  const air = base.airDensity > 0 ? airDensity : 0;
  if (gravity === base.gravity && air === base.airDensity) return base;
  if (!(gravity > 0) || !(air >= 0)) throw new RangeError(`no world has a gravity of ${gravity} m/s² and air of ${airDensity} kg/m³`);
  const n = (x: number): number => +x.toPrecision(4);
  const id = base.id + (gravity === base.gravity ? '' : '-g' + n(gravity)) + (air === base.airDensity ? '' : '-a' + n(air));
  return Object.freeze({ ...base, id, gravity, airDensity: air, oxygen: base.airDensity > 0 ? base.oxygen * air / base.airDensity : 0,
    land: air === 0 && base.land.plants ? BARE_EARTH_LAND : base.land });
}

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
