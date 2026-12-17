// Texture layers and the look of each surface, on each world's land.

import { EARTH_LAND, type Land } from '../sim/land.ts';
import type { StageDef, Surface } from '../sim/stage.ts';
import type { Vec3 } from '../sim/util.ts';

// Texture layers (see 07-textures.js).
export const L = {
  GRAVEL: 0, SHOULDER: 1, FOREST: 2, ROCK: 3, SNOWROAD: 4, SNOW: 5, TARMAC: 6, SNOWROCK: 7, BARK: 8, BIRCH: 9,
  SPRUCE: 10, SPRUCESNOW: 11, LEAVES: 12, FERN: 13, TUFT: 14, PAINT: 15, GLASS: 16, SIDEWIN: 17, LIGHTS: 18, WHEEL: 19,
  WHITE: 20, SIGNS: 21, TREAD: 22, DASH: 23, SHADOW: 24, DUST: 25, FROST: 26, GRILLE: 27, REGOLITH: 28, DOME: 29,
  // the land of other worlds
  MOON_ROAD: 30, MOON_SHOULDER: 31, MARS: 32, MARS_ROAD: 33, MARS_SHOULDER: 34, MARS_ROCK: 35, TITAN: 36, TITAN_ROAD: 37, TITAN_SHOULDER: 38, ICE: 39,
  // Earth's land with nothing growing on it
  BARE: 40, BARE_ROAD: 41, BARE_SHOULDER: 42,
  // buildings: boards for the walls, metal for the roofs, a window and a door side by side
  BOARDS: 43, ROOF: 44, OPENINGS: 45,
  // the banners of the splits' arches (stage-mesh.ts: buildArchMesh)
  SPLITS: 46,
  // the sea of LHS 1140 b, with its floes (far-land.ts: buildSea)
  SEA: 47,
  // Earth's ground off the road in a ploughed field and on moor (sim/stage.ts: ZONE_FIELD, ZONE_MOOR; stage-mesh.ts)
  FIELD: 48, MOOR: 49,
  // the tread of a spring tyre, made for a world too cold for rubber (sim/vehicle.ts: tyreMaterialOf)
  SPRING: 50,
  COUNT: 51,
};
/** How a surface looks: its textures, and the colour of its dust. The light is not here: light.ts makes it from the
 *  world's sun and air. (How thick its ferns grow is part of the stage: FERNS in sim/world.ts.) */
export interface Theme {
  road: number; shoulder: number; ground: number; rock: number; spruce: number; leaves: number; fern: number; tuft: number; ferns: number;
  dust: Vec3;
  /** Moss grows on the tops of the rocks. */
  moss: boolean;
}
export const THEMES: Record<Surface, Theme> = {
  gravel: { road: L.GRAVEL, shoulder: L.SHOULDER, ground: L.FOREST, rock: L.ROCK, spruce: L.SPRUCE, leaves: L.LEAVES, fern: L.FERN, tuft: L.TUFT, ferns: 1,
    dust: [0.66, 0.64, 0.58], moss: true },
  snow: { road: L.SNOWROAD, shoulder: L.SNOW, ground: L.SNOW, rock: L.SNOWROCK, spruce: L.SPRUCESNOW, leaves: L.FROST, fern: L.FROST, tuft: L.FROST, ferns: 0.35,
    dust: [0.92, 0.94, 0.97], moss: true },
  tarmac: { road: L.TARMAC, shoulder: L.SHOULDER, ground: L.FOREST, rock: L.ROCK, spruce: L.SPRUCE, leaves: L.LEAVES, fern: L.FERN, tuft: L.TUFT, ferns: 0.8,
    dust: [0.75, 0.75, 0.74], moss: true },
};

/** Under a dome: a crater's floor of dark basalt dust. (Its light, the world's through the dome's clear glass, is in light.ts.) */
const UNDER_DOME = { ground: L.REGOLITH, rock: L.ROCK };
export const DOME_THEMES: Record<Surface, Theme> = {
  gravel: { ...THEMES.gravel, ...UNDER_DOME, shoulder: L.SHOULDER },
  snow: { ...THEMES.snow, ...UNDER_DOME },
  tarmac: { ...THEMES.tarmac, ...UNDER_DOME, shoulder: L.SHOULDER },
};
/** Land where nothing grows: a road graded from the world's own ground, its verge, its ground and its rock, and no
 *  moss. Snow lies only on Mars's land of these (its frost looks as Earth's snow does). */
const bare = (road: number, shoulder: number, ground: number, rock: number, dust: Vec3): Record<Surface, Theme> => ({
  gravel: { ...THEMES.gravel, road, shoulder, ground, rock, ferns: 0, dust, moss: false },
  snow: { ...THEMES.snow, moss: false },
  tarmac: { ...THEMES.tarmac, shoulder, ground, rock, ferns: 0, dust, moss: false },
});
/** Snow on ice (LHS 1140 b): a course on loose ground is on snow (sim/world.ts, landStage), so the gravel's look is
 *  the snow's; a sealed road runs through snow; the rock is ice. */
const SNOW_ON_ICE: Record<Surface, Theme> = ((): Record<Surface, Theme> => {
  const snow: Theme = { ...THEMES.snow, rock: L.ICE, ferns: 0, moss: false };
  return { gravel: snow, snow, tarmac: { ...THEMES.tarmac, shoulder: L.SNOW, ground: L.SNOW, rock: L.ICE, ferns: 0, dust: THEMES.snow.dust, moss: false } };
})();
/** The look of each land (sim/land.ts), by the surface of the course. */
export const LAND_THEMES: Record<Land['id'], Record<Surface, Theme>> = {
  earth: THEMES,
  bare: bare(L.BARE_ROAD, L.BARE_SHOULDER, L.BARE, L.ROCK, THEMES.gravel.dust),
  dome: DOME_THEMES,
  moon: bare(L.MOON_ROAD, L.MOON_SHOULDER, L.REGOLITH, L.ROCK, [0.5, 0.5, 0.49]),
  mars: bare(L.MARS_ROAD, L.MARS_SHOULDER, L.MARS, L.MARS_ROCK, [0.62, 0.43, 0.3]),
  titan: bare(L.TITAN_ROAD, L.TITAN_SHOULDER, L.TITAN, L.ICE, [0.45, 0.39, 0.31]),
  lhs1140b: SNOW_ON_ICE,
};
/** How a stage looks: by its surface, on its land, and under a dome by the dome. */
export const themeOf = (def: StageDef, land: Land = EARTH_LAND): Theme => (def.dome ? DOME_THEMES : LAND_THEMES[land.id])[def.surface];

/** How each layer is laid when it is drawn on the land (gl.ts, the varied shader): 0 as it is, 1 a road (u runs across
 *  it, so only its length is varied), 2 ground (varied both ways). From the themes: a layer that is any theme's road
 *  is a road. */
export function layerKinds(): number[] {
  const kinds = new Array<number>(L.COUNT).fill(0), all = [...Object.values(LAND_THEMES), DOME_THEMES].flatMap(t => Object.values(t));
  for (const t of all) for (const l of [t.shoulder, t.ground, t.rock]) kinds[l] = 2;
  for (const t of all) kinds[t.road] = 1;
  kinds[L.FIELD] = kinds[L.MOOR] = kinds[L.SEA] = 2;
  return kinds;
}
