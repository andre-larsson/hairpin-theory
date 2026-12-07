// The land of a world where nothing is built: whether anything grows on it, whether snow can lie on it, and what
// lies on it. The road is built and kept on every world (graded, sealed or groomed), as a dome is; the land around it
// is the world's own. Earth's nature grows only on Earth, and under a dome, whose floor is planted.

/** Small craters, as their numbers stand where new ones have made as many as they wipe out (equilibrium): the
 *  number at least D across in a square metre is about EQUILIBRIUM / D² on the lunar maria, D in metres. The D^-2 is
 *  Gault's (1970, J. Geophys. Res. 75, 4977, and Radio Science 5, 273); the coefficient 10^-1.1 is as later work
 *  quotes it, not checked against the papers. */
export const EQUILIBRIUM = 10 ** -1.1;
/** The smallest crater that the land's 5 m grid draws, across, m. */
export const CRATER_MIN = 12;

export interface Land {
  readonly id: 'earth' | 'moon' | 'mars' | 'titan' | 'lhs1140b' | 'dome';
  /** Trees, brush, ferns and grass grow on it: on Earth, and on the planted floor of a dome. */
  readonly plants: boolean;
  /** Snow can lie on it. A course on snow where none can is laid on the loose ground (`landStage` in world.ts). */
  readonly snow: boolean;
  /** What a course on snow is on here, and what a course on loose ground is on. */
  readonly snowName: string; readonly looseName: string;
  /** The loose ground is snow: a course on gravel is on snow here, and off a sealed road is snow. */
  readonly looseSnow: boolean;
  /** Boulders off the road, as a share of what a course on Earth has. */
  readonly boulders: number;
  /** Small craters: their number as a share of the lunar maria's equilibrium (1), and the largest, across, m. */
  readonly craters: number; readonly craterMax: number;
  /** Stones and cobbles too small to stop a car: how many lie by the road, where grass grows on Earth (per sample of
   *  the road and side), and out to 40 m from it (per 5 m cell); the largest, its radius in m; how flat they are
   *  (their height to their width). */
  readonly verge: number; readonly stones: number; readonly stoneMax: number; readonly flat: number;
}

/** Earth's land: forest, brush, ferns and grass, and snow where a course is on snow. The stages as they were. */
export const EARTH_LAND: Land = Object.freeze<Land>({
  id: 'earth', plants: true, snow: true, snowName: 'SNOW', looseName: 'GRAVEL', looseSnow: false, boulders: 1, craters: 0, craterMax: 0, verge: 0, stones: 0, stoneMax: 0, flat: 1,
});
/** The floor of a dome: planted, as the courses under a dome are (see DOME_STAGES). */
export const DOME_FLOOR: Land = Object.freeze<Land>({ ...EARTH_LAND, id: 'dome' });

/** The Moon: regolith, a dust of broken rock, with craters at equilibrium and boulders strewn from them. No snow: in
 *  sunlight ice sublimates in vacuum (water ice lasts only in craters near the poles that the sun never reaches). */
export const MOON_LAND: Land = Object.freeze<Land>({
  id: 'moon', plants: false, snow: false, snowName: 'SNOW', looseName: 'REGOLITH', looseSnow: false, boulders: 1, craters: 1, craterMax: 60, verge: 0.5, stones: 1.2, stoneMax: 0.25, flat: 0.8,
});
/** Mars: dust and soil over basalt, rocks everywhere (more than the Moon's plains have, as the landers saw; the 2.5 is
 *  a guess), and craters, worn down by the wind, far fewer than the Moon's (the 8% is a guess). Snow can lie: the
 *  seasonal caps are carbon dioxide snow and frost 1 to 2 m deep at the poles (Smith et al. 2001, Science 294, 2141,
 *  from Mars Global Surveyor's laser altimeter), Viking 2 saw water-ice frost at 48° N, and Phoenix saw snow fall. */
export const MARS_LAND: Land = Object.freeze<Land>({
  id: 'mars', plants: false, snow: true, snowName: 'FROST', looseName: 'DUST', looseSnow: false, boulders: 2.5, craters: 0.08, craterMax: 40, verge: 0.6, stones: 2, stoneMax: 0.25, flat: 0.7,
});
/** Titan: dark sand of organic grains, and rounded cobbles of water ice, 2 to 20 cm across, as Huygens saw where it
 *  landed (ESA's and JPL's captions of its pictures; they lay in a dry river bed). Few craters: the haze's rain and the
 *  wind bury them. No snow: water ice is Titan's rock, and its methane rains. */
export const TITAN_LAND: Land = Object.freeze<Land>({
  id: 'titan', plants: false, snow: false, snowName: 'SNOW', looseName: 'SAND', looseSnow: false, boulders: 0.25, craters: 0, craterMax: 0, verge: 0.9, stones: 3.5, stoneMax: 0.1, flat: 0.55,
});
/** LHS 1140 b (environment.ts): snow on ice, over an ocean frozen over. Nothing is known to grow there. Snow lies
 *  everywhere, so a course on loose ground is on snow, packed and groomed, and off a sealed road is snow. Blocks of
 *  ice stand where pressure has broken the ice, fewer than Earth's boulders, and chunks of ice lie by the road; no
 *  craters, as ice over an ocean is renewed (all three assumptions). */
export const LHS_1140_B_LAND: Land = Object.freeze<Land>({
  id: 'lhs1140b', plants: false, snow: true, snowName: 'SNOW', looseName: 'SNOW', looseSnow: true, boulders: 0.5, craters: 0, craterMax: 0, verge: 0.4, stones: 0.8, stoneMax: 0.2, flat: 0.6,
});
