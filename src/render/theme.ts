// Texture layers and the look of each surface. From Loose Gravel's 04-world.js.

import type { Surface } from '../sim/stage.ts';
import type { Vec3 } from '../sim/util.ts';

// Texture layers (see 07-textures.js).
export const L = {
  GRAVEL: 0, SHOULDER: 1, FOREST: 2, ROCK: 3, SNOWROAD: 4, SNOW: 5, TARMAC: 6, SNOWROCK: 7, BARK: 8, BIRCH: 9,
  SPRUCE: 10, SPRUCESNOW: 11, LEAVES: 12, FERN: 13, TUFT: 14, PAINT: 15, GLASS: 16, SIDEWIN: 17, LIGHTS: 18, WHEEL: 19,
  WHITE: 20, SIGNS: 21, TREAD: 22, DASH: 23, SHADOW: 24, DUST: 25, FROST: 26, GRILLE: 27, COUNT: 28,
};
/** How a surface looks. (How thick its ferns grow is part of the stage: FERNS in sim/world.ts.) */
export interface Theme {
  road: number; shoulder: number; ground: number; rock: number; spruce: number; leaves: number; fern: number; tuft: number; ferns: number;
  fog: Vec3; fogD: number; zenith: Vec3; amb: Vec3; sun: Vec3; dust: Vec3;
}
export const THEMES: Record<Surface, Theme> = {
  gravel: { road: L.GRAVEL, shoulder: L.SHOULDER, ground: L.FOREST, rock: L.ROCK, spruce: L.SPRUCE, leaves: L.LEAVES, fern: L.FERN, tuft: L.TUFT, ferns: 1,
    fog: [0.62, 0.69, 0.74], fogD: 190, zenith: [0.40, 0.49, 0.58], amb: [0.60, 0.64, 0.68], sun: [0.50, 0.48, 0.42], dust: [0.66, 0.64, 0.58] },
  snow: { road: L.SNOWROAD, shoulder: L.SNOW, ground: L.SNOW, rock: L.SNOWROCK, spruce: L.SPRUCESNOW, leaves: L.FROST, fern: L.FROST, tuft: L.FROST, ferns: 0.35,
    fog: [0.72, 0.78, 0.84], fogD: 170, zenith: [0.50, 0.58, 0.68], amb: [0.66, 0.70, 0.76], sun: [0.42, 0.42, 0.42], dust: [0.92, 0.94, 0.97] },
  tarmac: { road: L.TARMAC, shoulder: L.SHOULDER, ground: L.FOREST, rock: L.ROCK, spruce: L.SPRUCE, leaves: L.LEAVES, fern: L.FERN, tuft: L.TUFT, ferns: 0.8,
    fog: [0.66, 0.71, 0.74], fogD: 230, zenith: [0.42, 0.52, 0.63], amb: [0.60, 0.63, 0.66], sun: [0.56, 0.53, 0.45], dust: [0.75, 0.75, 0.74] },
};
