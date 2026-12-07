// The land of a world where nothing is built: whether anything grows on it, whether snow can lie on it, and what
// lies on it. The road is built and kept on every world (graded, sealed or groomed), as a dome is; the land around it
// is the world's own. Earth's nature grows only on Earth, and under a dome, whose floor is planted.

/** Small craters, as their numbers stand where new ones have made as many as they wipe out (equilibrium): the
 *  number at least D across in a square metre is about EQUILIBRIUM / D² on the lunar maria (Gault 1970, "Saturation
 *  and equilibrium conditions for impact cratering on the lunar surface", Radio Science 5, 273-291: 10^-1.1 D^-2). */
export const EQUILIBRIUM = 10 ** -1.1;
/** The smallest crater that the land's 5 m grid draws, across, m. */
export const CRATER_MIN = 12;

export interface Land {
  readonly id: 'earth' | 'moon' | 'mars' | 'titan' | 'dome';
  /** Trees, brush, ferns and grass grow on it: on Earth, and on the planted floor of a dome. */
  readonly plants: boolean;
  /** Snow can lie on it. A course on snow where none can is laid on the loose ground (`landStage` in world.ts). */
  readonly snow: boolean;
  /** What a course on snow is on here, and what a course on loose ground is on. */
  readonly snowName: string; readonly looseName: string;
  /** Boulders off the road, as a share of what a course on Earth has. */
  readonly boulders: number;
  /** Small craters: their number as a share of the lunar maria's equilibrium (1), and the largest, across, m. */
  readonly craters: number; readonly craterMax: number;
  /** Stones and cobbles too small to stop a car: how many lie by the road, where grass grows on Earth (per sample of
   *  the road and side), and out to 40 m from it (per 5 m cell); how flat they are (their height to their width). */
  readonly verge: number; readonly stones: number; readonly flat: number;
}

/** Earth's land: forest, brush, ferns and grass, and snow where a course is on snow. The stages as they were. */
export const EARTH_LAND: Land = Object.freeze<Land>({
  id: 'earth', plants: true, snow: true, snowName: 'SNOW', looseName: 'GRAVEL', boulders: 1, craters: 0, craterMax: 0, verge: 0, stones: 0, flat: 1,
});
/** The floor of a dome: planted, as the courses under a dome are (see DOME_STAGES). */
export const DOME_FLOOR: Land = Object.freeze<Land>({ ...EARTH_LAND, id: 'dome' });

/** The Moon: regolith, a dust of broken rock, with craters at equilibrium and boulders strewn from them. No snow: in
 *  sunlight ice sublimates in vacuum (water ice lasts only in craters near the poles that the sun never reaches). */
export const MOON_LAND: Land = Object.freeze<Land>({
  id: 'moon', plants: false, snow: false, snowName: 'SNOW', looseName: 'REGOLITH', boulders: 1, craters: 1, craterMax: 60, verge: 0.5, stones: 1.2, flat: 0.8,
});
/** Mars: dust and soil over basalt, rocks everywhere (rock covers 5 to 20% of the ground at the landing sites), and
 *  craters, worn down by the wind, far fewer than the Moon's. Snow can lie: the seasonal caps are carbon dioxide frost
 *  up to a metre deep, Viking 2 saw water-ice frost at 48° N, and Phoenix saw snow fall. */
export const MARS_LAND: Land = Object.freeze<Land>({
  id: 'mars', plants: false, snow: true, snowName: 'FROST', looseName: 'DUST', boulders: 2.5, craters: 0.08, craterMax: 40, verge: 0.6, stones: 2, flat: 0.7,
});
/** Titan: dark sand of organic grains, and rounded cobbles of water ice, 3 to 15 cm, as Huygens saw where it landed.
 *  Few craters: the haze's rain and the wind bury them. No snow: water ice is Titan's rock, and its methane rains. */
export const TITAN_LAND: Land = Object.freeze<Land>({
  id: 'titan', plants: false, snow: false, snowName: 'SNOW', looseName: 'SAND', boulders: 0.25, craters: 0, craterMax: 0, verge: 0.9, stones: 3.5, flat: 0.55,
});
