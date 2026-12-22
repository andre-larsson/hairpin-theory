import { BARE_EARTH_LAND, EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND, type Land } from './land.ts';
import { DEG } from './util.ts';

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
  /** The temperature, K, at the world's other hours: with its sun low, and at night. `temperature` is the day's. With
   *  none the world has one hour: its star stands still in its sky. */
  readonly hours?: { readonly low: number; readonly night: number };
  /** The light of its star where the world is, W/m², on a surface square to it above any air: what a panel that faces
   *  the sky takes in of it at most (vehicle.ts: SKY_PANEL). With none, none (a world made for a test). */
  readonly star?: number;
  /** The weather (on Earth as it is) and the hour (the plan's step 8), on open stages; with none, a clear day with the
   *  sun at 51°. */
  readonly conditions?: Conditions;
}

/** The weather: clear, rain (a wet road: `WET` in stage.ts, and an overcast sky), fog (the light only: the road
 *  stays dry), or dust (a storm of the world's own dust, on Mars; the light, as render/light.ts has it, and the
 *  wind, for the picture alone as in every weather: wind.ts. The car drives in still air). */
export type Weather = 'clear' | 'rain' | 'fog' | 'dust';
/** The hour: day (the sun at 51°), a low sun (7°), or night (the moon, and the car's lamps). */
export type Hour = 'day' | 'low' | 'night';
export interface Conditions { readonly weather: Weather; readonly hour: Hour }
/** How high the star stands at each hour, as the sine of its height over the horizon: 51° by day and 7° low, as the
 *  picture has them (render/light.ts: SUN, LOW_SUN), and under the horizon at night. (LHS 1140 b's courses, where it
 *  stands 79.6° up, are taken at 51° here too: only a panel that faces the sky reads it, and they have none.) */
export const STAR_UP: Readonly<Record<Hour, number>> = { day: Math.sin(51 * DEG), low: Math.sin(7 * DEG), night: 0 };
export const WEATHERS: readonly Weather[] = ['clear', 'rain', 'fog', 'dust'];
export const HOURS: readonly Hour[] = ['day', 'low', 'night'];

/** A world in some weather and at some hour: a new id (`earth-rain-night`), so that a best time in the rain is kept
 *  apart from a dry one. A clear day is the world itself. The temperature is the hour's (Environment.hours); rain and
 *  fog leave it (a warm rain: chosen), and so does dust (under a storm the day is colder and the night warmer: left
 *  out). */
export function inConditions(world: Environment, c: Conditions): Environment {
  if (c.weather === 'clear' && c.hour === 'day') return world;
  const id = [world.id, c.weather === 'clear' ? '' : c.weather, c.hour === 'day' ? '' : c.hour].filter(Boolean).join('-');
  return Object.freeze({ ...world, id, conditions: c, temperature: c.hour === 'day' ? world.temperature : world.hours?.[c.hour] ?? world.temperature });
}
/** Why a world has no storm of dust, by its id. Mars has them (render/light.ts: MARS_STORM, and why Titan's would
 *  not show); the Moon has no air. */
const NO_DUST: Readonly<Record<string, string>> = {
  earth: 'Earth\'s dust storms rise from deserts and dry fields, and these courses are on neither.',
  titan: 'Titan\'s dust storms, as Cassini saw them, are thin: under its haze they would not show from the road.',
  lhs1140b: 'LHS 1140 b is under snow and ice: it has no dust to raise.',
};
/** Why a weather or an hour is not offered on a course, or '' where it is. The hours are every world's that turns
 *  under its star; the weather is a world's as it is (not on a world with another gravity, air or temperature,
 *  ownWorld): rain and fog are of Earth's air and its water, and a storm of dust is of Mars (NO_DUST), on
 *  every surface (the frost of Mars lies under its storms too); under a dome the light is the panels' and there is no
 *  weather; and rain on snow is slush, which is not modelled. The hour's reason comes before the weather's. */
export function notOffered(world: Environment, surface: string, dome: boolean, w: Weather, h: Hour): string {
  if (w === 'clear' && h === 'day') return '';
  if (dome) return 'Under a dome there is no weather, and the light is the panels\'.';
  if (h !== 'day' && !world.hours) return `${world.name} keeps one face to its star, which stands still in its sky: it has one hour.`;
  if (w === 'clear') return '';
  if (w === 'dust') {
    const home = world.id.split('-')[0]!;
    if (world.id !== home) return 'A world of your own has clear weather.';
    if (!(world.airDensity > 0)) return 'Dust hangs in air, and there is none here.';
    return NO_DUST[home] ?? '';
  }
  if (world.id.startsWith('earth-')) return 'A world of your own has clear weather.';
  if (world.id !== 'earth') return 'Rain and fog are Earth\'s alone.';
  if (w === 'rain' && surface === 'snow') return 'It does not rain on the snow stages.';
  return '';
}
/** Of the weather and the hour that are asked for, what a course offers: each by itself, so that a night stays a
 *  night where it cannot rain. */
export function offered(world: Environment, surface: string, dome: boolean, c: Conditions): Conditions {
  return { weather: notOffered(world, surface, dome, c.weather, 'day') ? 'clear' : c.weather, hour: notOffered(world, surface, dome, 'clear', c.hour) ? 'day' : c.hour };
}

/** The Sun's light at a mean 1 AU, W/m²: the IAU's nominal total solar irradiance (Resolution B3, 2015, through a
 *  search's summary). The light of each world's star (Environment.star): the Moon's is the Sun's at 1 AU; Mars's the
 *  mean 590 W/m² of NASA's TM-103623 (Appelbaum and Flood, Solar radiation on Mars, 1990, through a search's summary);
 *  Titan's Saturn's mean, 15.04 W/m² (the table of PVEducation from ASTM E-490, through a search's summary);
 *  LHS 1140 b's 0.43 of what Earth gets (Cadieux et al. 2024a, as below). */
export const SUN_AT_EARTH = 1361;

/** Gravity and air are the values Loose Gravel has as literals, which `test/reference.test.ts` holds to the
 *  reference. Oxygen is 23.1% of the mass of dry air. */
export const EARTH: Environment = Object.freeze({ id: 'earth', name: 'Earth', gravity: 9.81, airDensity: 1.2, oxygen: 0.278, temperature: 288, hours: { low: 283, night: 278 }, star: SUN_AT_EARTH, land: EARTH_LAND });

/** Other places to drive: the gravity at the ground and the density of the air there. The Moon has no air, the air
 *  of Mars is a sixtieth of Earth's, and Titan's is four and a half times as thick under a seventh of the gravity.
 *  None has oxygen to burn a fuel in: the air of Mars is carbon dioxide with 0.16% oxygen by volume, a ten-thousandth
 *  of what Earth's air has in a cubic metre, and Titan's is nitrogen and methane.
 *  The temperatures are of the day, as the stages are drawn: Earth's is the mean at the ground (15 °C). On the Moon
 *  by day the ground is at about 390 K, and a part under the car that sees half of it and half of the black sky
 *  gives off its heat as to surroundings at 330 K. Mars's air by day near the equator is at about 250 K, and Titan's
 *  is at 94 K by day and by night.
 *  The other hours (Environment.hours). Earth: a clear night on land is some 10 K colder than its day, and a morning
 *  half of that (chosen). The Moon: its ground at the equator is at about 95 K before sunrise (Diviner, on the Lunar
 *  Reconnaissance Orbiter: 387 to 397 K at noon, about 95 K before sunrise, as an abstract of the AGU's 2015 fall
 *  meeting gives it, paper 59740; read as a search's summary, not in full), so a part that sees half of it and half of the sky is as in surroundings at 80 K; with the
 *  sun 7° up, ground that is at the temperature the sun holds it at (390 K × sin(7°)^¼, 230 K: the ground's own slowness
 *  left out) gives 194 K. Mars: Curiosity's air in Gale crater went from about 0 °C by day to −70 °C at night
 *  (NASA's caption of REMS's first half year, PIA16913): 203 K at night, and a morning soon after it, 210 K (chosen).
 *  Titan's thick air holds its 94 K. */
export const MOON: Environment = Object.freeze({ id: 'moon', name: 'Moon', gravity: 1.62, airDensity: 0, oxygen: 0, temperature: 330, hours: { low: 194, night: 80 }, star: SUN_AT_EARTH, land: MOON_LAND });
export const MARS: Environment = Object.freeze({ id: 'mars', name: 'Mars', gravity: 3.71, airDensity: 0.02, oxygen: 2.4e-5, temperature: 250, hours: { low: 210, night: 203 }, star: 590, land: MARS_LAND });
export const TITAN: Environment = Object.freeze({ id: 'titan', name: 'Titan', gravity: 1.35, airDensity: 5.4, oxygen: 0, temperature: 94, hours: { low: 94, night: 94 }, star: 15, land: TITAN_LAND });

/** Earth's mass times the constant of gravitation, m³/s², and its equatorial radius, m: the IAU's nominal values
 *  (Resolution B3, 2015), the Earth masses and Earth radii of the papers on planets of other stars. */
export const GM_EARTH = 3.986004e14, R_EARTH = 6.3781e6;

/** LHS 1140 b, a super-Earth 49 light years away, in the habitable zone of a red dwarf. Its mass is 5.60 ± 0.19
 *  Earth masses and its radius 1.730 ± 0.025 Earth radii (Cadieux et al. 2024, ApJL 960, L3, from its transits and
 *  the star's wobble): its gravity, from those, is 18.3 m/s², 1.87 times Earth's, more than any other world here.
 *  Its density says that a tenth or more of its mass is water, likely ice over its rock; the climate models of the
 *  same paper give it, with air like Earth's, a snowball with a "bull's-eye" ocean about 4000 km across under the
 *  star (the paper's press release, as eurekalert and sciencedaily give it, and Wikipedia; the paper not read). It
 *  is taken to be locked to its star, as the paper takes it, so the star stands still in its sky. Since 2026-12-14,
 *  as the user chose, the courses are on snowy islands at the icy edge of that ocean, 2000 km from the point under
 *  the star: 10.4° round a body of 11,034 km radius, so the star stands 79.6° up (render/light.ts: Place.sunUp).
 *  Until then they were 39° from that point, on the ice, with the star 51° up as on every world here.
 *  Its air is not known: JWST's transits rule out air rich in hydrogen, and hint at nitrogen at 2.3σ (Cadieux et al.
 *  2024, ApJL 970, L2), but do not rule out none. Ice in sunlight in vacuum would not last (at 250 K its vapour
 *  pressure is 76 Pa), so ice speaks for some air. Here it is the air of the paper's models, 1 bar of nitrogen (their
 *  400 ppm of carbon dioxide is left out): an assumption. NIST's density for nitrogen at 1 bar and 250 K is
 *  1.26255 kg/m³ at 267 K (the NIST Chemistry WebBook, Span et al. 2000, read on 2026-12-14; 1.3488 at 250 K before
 *  then). No oxygen: outside a dome only the electric cars run. The temperature is an assumption too: the star gives
 *  that place 576 W/m² (0.43 of the light Earth gets, Cadieux et al. 2024a, at 10.4° from the vertical), and snow
 *  that takes in half of it comes to 267 K. Half is chosen: snow and ice reflect far less of a red dwarf's light,
 *  most of which is near infrared, where they absorb, than of the Sun's (Joshi & Haberle 2012, Astrobiology 12, 3;
 *  Shields et al. 2013, Astrobiology 13, 715: their abstracts, read on 2026-12-14). Neither the air's warming nor the
 *  heat that it carries to the night side is known: 267 K, −6 °C, a little colder than sea water freezes, as it is
 *  at the edge of the ice. Until 2026-12-14, 455 W/m² at 39° gave 252 K, taken as 250 K. */
export const LHS_1140_B: Environment = Object.freeze({
  id: 'lhs1140b', name: 'LHS 1140 b', gravity: GM_EARTH * 5.60 / (1.730 * R_EARTH) ** 2, airDensity: 1.26255, oxygen: 0, temperature: 267, star: 0.43 * SUN_AT_EARTH, land: LHS_1140_B_LAND,
});
export const WORLDS: readonly Environment[] = [EARTH, MOON, MARS, TITAN, LHS_1140_B];

/** The gravity that a world of the driver's own may have, m/s²: about a tenth of Earth's to two and a half times it.
 *  Measured with `node tools/drive.ts --gravity`: the autopilot drives the courses at both ends, each car set up for
 *  the gravity (test/own.test.ts holds a part of it). And the most air, as a multiple of the world's own. */
export const OWN_GRAVITY: readonly [least: number, most: number] = [1, 25], OWN_AIR_MOST = 4;
/** The temperature that a world of the driver's own may have by day, K: from colder than Titan to hotter than the
 *  Moon's noon. Measured as the gravity was (`node tools/drive.ts --temperature`: Earth at both ends, LHS 1140 b at
 *  the hot one and Titan with four times its air at the cold one); see AGENTS.md for what the heat does to the
 *  electric car at the hot end. */
export const OWN_TEMPERATURE: readonly [least: number, most: number] = [50, 400];

/** A world of the driver's own: `base` with another gravity (m/s²) or with air of another density (kg/m³). The air is
 *  the world's own gas, thinner or thicker, with its oxygen in proportion; a world with no air has no gas to make
 *  thicker, and keeps none. The name, the temperature and the star stay the world's, and the land does but for its
 *  plants, which need the air: with none, Earth's land is bare (land.ts: BARE_EARTH_LAND). Its id is the world's with the
 *  numbers after it (`earth-g4.9-a2.4`), so a best time there is its own, and what goes by the world (its gas, its
 *  dust, its light) finds it by the id's first part. With the world's own numbers it is the world itself.
 *  It may have another temperature by day, K (`earth-t250`): what the parts of the car start at and cool against, and
 *  what the battery's pack is as cold or as warm as. Its other hours keep their share of the day's (a night that is
 *  278 K where the day is 288 K is 241 K where the day is 250 K): the swing is the world's own, whatever air the
 *  driver gives it (an Earth with no air would swing as Mars does or more: left out). */
export function ownWorld(base: Environment, gravity: number, airDensity: number, temperature: number = base.temperature): Environment {
  const air = base.airDensity > 0 ? airDensity : 0;
  if (gravity === base.gravity && air === base.airDensity && temperature === base.temperature) return base;
  if (!(gravity > 0) || !(air >= 0) || !(temperature > 0)) throw new RangeError(`no world has a gravity of ${gravity} m/s², air of ${airDensity} kg/m³ and a temperature of ${temperature} K`);
  const n = (x: number): number => +x.toPrecision(4), k = temperature / base.temperature;
  const id = base.id + (gravity === base.gravity ? '' : '-g' + n(gravity)) + (air === base.airDensity ? '' : '-a' + n(air)) + (k === 1 ? '' : '-t' + n(temperature));
  return Object.freeze({ ...base, id, gravity, airDensity: air, oxygen: base.airDensity > 0 ? base.oxygen * air / base.airDensity : 0, temperature,
    ...(base.hours && k !== 1 ? { hours: { low: base.hours.low * k, night: base.hours.night * k } } : {}),
    land: air === 0 && base.land.plants ? BARE_EARTH_LAND : base.land });
}

/** The air of a dome, which the dome keeps at 20 °C whatever the world outside it does. */
export const DOME_TEMPERATURE = 293;

/** A course under a dome: the world's gravity, and the air that the dome holds, which is Earth's at sea level and
 *  at DOME_TEMPERATURE. An engine that breathes runs there, and air cools the brakes. At 1 bar against a vacuum,
 *  every square metre of the shell is pushed outward with about 10 tonnes-force: a dome joined to a sealed floor is
 *  a closed vessel and rests on the ground, with the load as tension in its skin. On Titan the air outside is at 1.5 bar, so the shell is
 *  pressed in, as Earth's domes are. On Earth a dome holds the air that is there, and the course is under a roof (on
 *  an Earth with a temperature of the driver's own, the dome keeps its 20 °C as on any world). */
export function underDome(world: Environment): Environment {
  if (world.airDensity === EARTH.airDensity && world.oxygen === EARTH.oxygen && world.temperature === EARTH.temperature) return world;
  // the dome keeps its air at one temperature at every hour: it has no hours of its own
  const { hours: _, ...rest } = world;
  return Object.freeze({ ...rest, id: world.id + '-dome', airDensity: EARTH.airDensity, oxygen: EARTH.oxygen, temperature: DOME_TEMPERATURE });
}

/** The gravity under which Loose Gravel's numbers for the driver were chosen: how far the steering turns, and how
 *  fast the reference speeds take a crest. Such a number is written as it was chosen and then scaled: an
 *  acceleration by `gravity / CALIBRATION_GRAVITY`, a speed by the square root of that. Under this gravity the
 *  scale is exactly 1. */
export const CALIBRATION_GRAVITY = 9.81;
