// Texture layers and the look of each surface. From Loose Gravel's 04-world.js.

import type { StageDef, Surface } from '../sim/stage.ts';
import type { Vec3 } from '../sim/util.ts';

// Texture layers (see 07-textures.js).
export const L = {
  GRAVEL: 0, SHOULDER: 1, FOREST: 2, ROCK: 3, SNOWROAD: 4, SNOW: 5, TARMAC: 6, SNOWROCK: 7, BARK: 8, BIRCH: 9,
  SPRUCE: 10, SPRUCESNOW: 11, LEAVES: 12, FERN: 13, TUFT: 14, PAINT: 15, GLASS: 16, SIDEWIN: 17, LIGHTS: 18, WHEEL: 19,
  WHITE: 20, SIGNS: 21, TREAD: 22, DASH: 23, SHADOW: 24, DUST: 25, FROST: 26, GRILLE: 27, REGOLITH: 28, DOME: 29, COUNT: 30,
};
/** How a surface looks: its textures, and the colour of its dust. The light is not here: light.ts makes it from the
 *  world's sun and air. (How thick its ferns grow is part of the stage: FERNS in sim/world.ts.) */
export interface Theme {
  road: number; shoulder: number; ground: number; rock: number; spruce: number; leaves: number; fern: number; tuft: number; ferns: number;
  dust: Vec3;
}
export const THEMES: Record<Surface, Theme> = {
  gravel: { road: L.GRAVEL, shoulder: L.SHOULDER, ground: L.FOREST, rock: L.ROCK, spruce: L.SPRUCE, leaves: L.LEAVES, fern: L.FERN, tuft: L.TUFT, ferns: 1,
    dust: [0.66, 0.64, 0.58] },
  snow: { road: L.SNOWROAD, shoulder: L.SNOW, ground: L.SNOW, rock: L.SNOWROCK, spruce: L.SPRUCESNOW, leaves: L.FROST, fern: L.FROST, tuft: L.FROST, ferns: 0.35,
    dust: [0.92, 0.94, 0.97] },
  tarmac: { road: L.TARMAC, shoulder: L.SHOULDER, ground: L.FOREST, rock: L.ROCK, spruce: L.SPRUCE, leaves: L.LEAVES, fern: L.FERN, tuft: L.TUFT, ferns: 0.8,
    dust: [0.75, 0.75, 0.74] },
};

/** Under a dome: a crater's floor of dark basalt dust. (Its light, the dome's panels spreading the sun's, is in light.ts.) */
const UNDER_DOME = { ground: L.REGOLITH, rock: L.ROCK };
export const DOME_THEMES: Record<Surface, Theme> = {
  gravel: { ...THEMES.gravel, ...UNDER_DOME, shoulder: L.SHOULDER },
  snow: { ...THEMES.snow, ...UNDER_DOME },
  tarmac: { ...THEMES.tarmac, ...UNDER_DOME, shoulder: L.SHOULDER },
};
/** How a stage looks: by its surface, and under a dome by the dome as well. */
export const themeOf = (def: StageDef): Theme => (def.dome ? DOME_THEMES : THEMES)[def.surface];
