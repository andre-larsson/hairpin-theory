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

import type { Soil } from './soil.ts';

/** The lunar soil that the Lunar Roving Vehicle was designed for, and that matched it best on Apollo 15 (Soil Type B):
 *  the Lunar Sourcebook's recommended trafficability parameters (Carrier, Olhoeft & Mendell 1991, table 9.14, p. 529,
 *  as W. D. Carrier, "Lunar soil simulation and trafficability parameters", 2006, gives them: cb 0.017 N/cm²,
 *  φb 35°, n 1, kc 0.14 N/cm², kφ 0.82 N/cm³). They hold under the Moon's gravity. Not measured on the Moon itself:
 *  they come from Surveyor and were checked against the rover's performance. */
export const LUNAR_SOIL: Soil = Object.freeze({ n: 1, kc: 1400, kphi: 820e3, g: 1.62, c: 170, phi: 35 * Math.PI / 180 });
/** Dry sand as J. Y. Wong tabulates it (n 1.1, kc 0.99 kN/m^(n+1), kφ 1528.43 kN/m^(n+2), c 1.04 kPa, φ 28°; as NASA
 *  TM-20250006958 and others quote it), measured on Earth. */
export const DRY_SAND: Soil = Object.freeze({ n: 1.1, kc: 990, kphi: 1528.43e3, g: 9.81, c: 1040, phi: 28 * Math.PI / 180 });
/** Mars's soil: no plate has pressed it, so it sinks as Earth's dry sand does (an assumption); its cohesion and
 *  friction are those that Spirit and Opportunity measured with their wheels in seven trenches, 0 to 2 kPa and 30 to
 *  37° (Sullivan et al. 2011, J. Geophys. Res. 116, E02006, as its abstract is summarised; not read in full): the
 *  middle of each. */
export const MARS_SOIL: Soil = Object.freeze({ ...DRY_SAND, c: 1000, phi: 33.5 * Math.PI / 180 });
/** Titan's ground where Huygens landed: sand of grains about 2 mm across, damp with methane and wetter with depth
 *  (Atkinson et al. 2010, Icarus 210, 843), bearing 50 to 500 kPa under the penetrometer's 1 to 2 cm² tip (Zarnecki et
 *  al. 2005, Nature 438, 792; neither paper read here: as these lines had them); how much it grips cannot be told from
 *  the probe's slide (Lorenz et al., arXiv 1702.00667). No damp sand has a measured set, so it is the damp granular
 *  ground of Wong's table that has one: sandy loam at 15% moisture (n 0.7, kc 5.27 kN/m^(n+1), kφ 1515.04 kN/m^(n+2),
 *  c 1.72 kPa, φ 29°; Wong, Theory of Ground Vehicles, as NASA TM-20250006958's table 1 quotes it, read in full). Under
 *  Titan's gravity it bears 56 to 141 kPa 2 to 5 cm down under such a tip, within what Huygens met (test/soil.test.ts);
 *  Earth's dry sand, which it was until 2026-12-12, bore 4 to 14. */
export const TITAN_SOIL: Soil = Object.freeze({ n: 0.7, kc: 5270, kphi: 1515.04e3, g: 9.81, c: 1720, phi: 29 * Math.PI / 180 });

/** A field ploughed to 18 cm, sandy loam: Massah & Noorolahi, "Effects of tillage operation on soil properties from
 *  Pakdasht, Iran", International Agrophysics 22 (2008) 143-146, table 2, read in full (kc 1.42 kg cm^-(n+1),
 *  kφ −0.036 kg cm^-(n+2), n 1.62, measured with plates 10 to 20 cm wide, which the tread of 20 cm is within; the
 *  negative kφ is their fit's, and holds the pressure positive for plates narrower than 39 cm). Its cohesion and
 *  friction were not measured there: they are those of the damp sandy loam of Wong's table (as Titan's soil, below).
 *  Measured dry (1% moisture), loose as the plough left it (1.14 g/cm³): a field in a wet winter is not followed. */
export const TILLED_SOIL: Soil = Object.freeze({ n: 1.62, kc: 1.42 * 98066.5 * 100 ** 0.62, kphi: -0.036 * 98066.5 * 100 ** 1.62, g: 9.81, c: 1720, phi: 29 * Math.PI / 180 });
/** Peat under a mat of roots, as a moor's is: the undrained peat of Sepang (Rahman et al., IIUM Engineering Journal 6
 *  (2005), table 1, from Rahman et al. 2004, read in full: kp 224.38 kN/m³, mm 27.07 kN/m³, c 1.36 kPa, φ 23.78°), held
 *  up by Wong's law for muskeg (soil.ts). Tropical peat, where a moor's is a blanket bog's, up to 6 or 7 m deep over
 *  rock or glacial till (the IUCN UK Peatland Programme; Parry et al., JGR Biogeosciences 119 (2014) 567): no measured
 *  set for a blanket bog was found. Its mat was 100 mm thick; past that it tears, which is not followed. */
export const PEAT: Soil = Object.freeze({ n: 1, kc: 0, kphi: 0, g: 9.81, c: 1360, phi: 23.78 * Math.PI / 180, mat: Object.freeze({ kp: 224.38e3, mm: 27.07e3 }) });
/** Mud: the wettest ground of Wong's table, clayey soil at 55% moisture (n 0.7, kc 16.03 kN/m^(n+1), kφ 1262.53
 *  kN/m^(n+2), c 2.07 kPa, φ 10°; Wong, Theory of Ground Vehicles, as NASA TM-20250006958's table 1 quotes it, read in
 *  full). */
export const MUD_SOIL: Soil = Object.freeze({ n: 0.7, kc: 16030, kphi: 1262.53e3, g: 9.81, c: 2070, phi: 10 * Math.PI / 180 });

export interface Land {
  readonly id: 'earth' | 'bare' | 'moon' | 'mars' | 'titan' | 'lhs1140b' | 'dome';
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
  /** The ground off the road, where it is soft (soil.ts): a wheel sinks into it, rolls through it, and it grips as it
   *  shears. With none, the ground off the road is as on Earth. */
  readonly soil?: Soil;
}

/** Earth's land: forest, brush, ferns and grass, and snow where a course is on snow. The stages as they were. */
export const EARTH_LAND: Land = Object.freeze<Land>({
  id: 'earth', plants: true, snow: true, snowName: 'SNOW', looseName: 'GRAVEL', looseSnow: false, boulders: 1, craters: 0, craterMax: 0, verge: 0, stones: 0, stoneMax: 0, flat: 1,
});
/** Earth with no air (environment.ts: ownWorld): nothing breathes, and water boils away, so nothing grows. The ground
 *  is Earth's, bare: its soil, its rock and its boulders, and the stones that the plants hid (how many: chosen). Snow
 *  still lies where a course is on snow: chosen, so that a course keeps its surface (in a vacuum at Earth's
 *  temperature it would not last). */
export const BARE_EARTH_LAND: Land = Object.freeze<Land>({
  id: 'bare', plants: false, snow: true, snowName: 'SNOW', looseName: 'GRAVEL', looseSnow: false, boulders: 1, craters: 0, craterMax: 0, verge: 0.4, stones: 1.5, stoneMax: 0.15, flat: 0.8,
});
/** The floor of a dome: planted, as the courses under a dome are (see DOME_STAGES). */
export const DOME_FLOOR: Land = Object.freeze<Land>({ ...EARTH_LAND, id: 'dome' });
const floors = new Map<Soil, Land>();
/** The floor of a dome on a world: planted, on the world's own soil where it has one (the regolith of the Moon, the
 *  dust of Mars, the sand of Titan), so that off the road a wheel sinks there as it does outside; else DOME_FLOOR,
 *  whose ground off the road is grass. Since 2026-12-12, at the user's word: the floor looked like regolith and drove
 *  as grass. */
export function domeFloor(world: Land): Land {
  const soil = world.soil;
  if (!soil) return DOME_FLOOR;
  let f = floors.get(soil);
  if (!f) { f = Object.freeze<Land>({ ...DOME_FLOOR, soil }); floors.set(soil, f); }
  return f;
}

/** The Moon: regolith, a dust of broken rock, with craters at equilibrium and boulders strewn from them. No snow: in
 *  sunlight ice sublimates in vacuum (water ice lasts only in craters near the poles that the sun never reaches). */
export const MOON_LAND: Land = Object.freeze<Land>({
  id: 'moon', plants: false, snow: false, snowName: 'SNOW', looseName: 'REGOLITH', looseSnow: false, boulders: 1, craters: 1, craterMax: 60, verge: 0.5, stones: 1.2, stoneMax: 0.25, flat: 0.8, soil: LUNAR_SOIL,
});
/** Mars: dust and soil over basalt, rocks everywhere (more than the Moon's plains have, as the landers saw; the 2.5 is
 *  a guess), and craters, worn down by the wind, far fewer than the Moon's (the 8% is a guess). Snow can lie: the
 *  seasonal caps are carbon dioxide snow and frost 1 to 2 m deep at the poles (Smith et al. 2001, Science 294, 2141,
 *  from Mars Global Surveyor's laser altimeter), Viking 2 saw water-ice frost at 48° N, and Phoenix saw snow fall. */
export const MARS_LAND: Land = Object.freeze<Land>({
  id: 'mars', plants: false, snow: true, snowName: 'FROST', looseName: 'DUST', looseSnow: false, boulders: 2.5, craters: 0.08, craterMax: 40, verge: 0.6, stones: 2, stoneMax: 0.25, flat: 0.7, soil: MARS_SOIL,
});
/** Titan: dark sand of organic grains, and rounded cobbles of water ice, 2 to 20 cm across, as Huygens saw where it
 *  landed (ESA's and JPL's captions of its pictures; they lay in a dry river bed). Few craters: the haze's rain and the
 *  wind bury them. No snow: water ice is Titan's rock, and its methane rains. */
export const TITAN_LAND: Land = Object.freeze<Land>({
  id: 'titan', plants: false, snow: false, snowName: 'SNOW', looseName: 'SAND', looseSnow: false, boulders: 0.25, craters: 0, craterMax: 0, verge: 0.9, stones: 3.5, stoneMax: 0.1, flat: 0.55, soil: TITAN_SOIL,
});
/** LHS 1140 b (environment.ts): snow on ice, over an ocean frozen over. Nothing is known to grow there. Snow lies
 *  everywhere, so a course on loose ground is on snow, packed and groomed, and off a sealed road is snow. Blocks of
 *  ice stand where pressure has broken the ice, fewer than Earth's boulders, and chunks of ice lie by the road; no
 *  craters, as ice over an ocean is renewed (all three assumptions). */
export const LHS_1140_B_LAND: Land = Object.freeze<Land>({
  id: 'lhs1140b', plants: false, snow: true, snowName: 'SNOW', looseName: 'SNOW', looseSnow: true, boulders: 0.5, craters: 0, craterMax: 0, verge: 0.4, stones: 0.8, stoneMax: 0.2, flat: 0.6,
});
