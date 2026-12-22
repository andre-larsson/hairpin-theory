// The wind in the trees, as it is heard at a place: every tree round it sounds with the gust that is at that tree, the one
// that leans it in the picture (sim/wind.ts), so a gust is heard as it comes through the forest. Numbers only.
//
// What makes the sound: the air leaves each needle and twig in eddies, which push on it back and forth, a dipole, as the
// wind on a car's body is (mix.ts: windLevel). So its pressure goes as ρ U³ / c, and its pitch as U over the needle's
// thickness (Strouhal). A poster of KTH's Marcus Wallenberg Laboratory (Holmberg and Bolin, "Acoustic Projects", no date)
// says so of conifers, and its figure has their sound as measured at two winds, by third octaves: a broad hump at 1 kHz, 1.5
// dB lower at 2 kHz and some 8 at 4 kHz (read off by eye, 2026-12-22; the winds are not given). The birches are taken as
// the spruces are, though leaves rustle otherwise.

import type { Stage } from '../sim/stage.ts';
import { GUST, gustAt, type Wind } from '../sim/wind.ts';

/** Strouhal's number of a thin cylinder (from memory), and how thick a spruce's needle is, m (from memory, 1 to 1.5 mm):
 *  1 kHz at 5 m/s. */
export const STROUHAL = 0.2, NEEDLE = 0.001;
/** The trees are counted in cells this wide, m, and heard this many cells to each side; one is no nearer than TREE_NEAR,
 *  about as far as its crown is over the ear. Chosen so that a gust is heard to come and go: over 45 m the level moves by 8
 *  dB from a lull to a gust (NORTH CUT, 10th to 90th part of the time), over 80 m by 5, and a forest whose gusts even out is
 *  a steady hiss, which the user has twice taken for a fault (docs/notes/picture-and-sound.md). */
export const TREE_CELL = 10, TREE_REACH = 4, TREE_NEAR = 6;
/** The sum of 1 / r² over the trees that is a forest all round: 1. */
export const FOREST = 0.1;

interface Counted { w: number; cells: Map<number, number> }
const counted = new WeakMap<Stage, Counted>();
/** How many trees stand in each cell of a stage: once for each stage. A sapling is heard by nobody. */
function count(st: Stage): Counted {
  let c = counted.get(st);
  if (c) return c;
  c = { w: Math.ceil(st.sizeX / TREE_CELL) + 2 * TREE_REACH + 2, cells: new Map() };
  for (const kind of ['spruce', 'birch'] as const) {
    const { data, count: n } = st.inst[kind];
    for (let i = 0; i < n; i++) if (data[i * 8 + 3]! >= 0.5) { const o = Math.floor(data[i * 8]! / TREE_CELL) + c.w * Math.floor(data[i * 8 + 2]! / TREE_CELL); c.cells.set(o, (c.cells.get(o) ?? 0) + 1); }
  }
  counted.set(st, c);
  return c;
}

/** The trees heard at a place: `amount`, their pressure against a forest's all round in the same steady wind (trees far
 *  apart do not sound in step, so their powers add, each falling as 1 / r²); `swell`, the wind now in the trees that are
 *  heard, against the mean wind, by the sixth power, as their power goes; and `pitch`, Hz, the middle of their sound. */
export function treesHeard(st: Stage, w: Wind, x: number, z: number): { amount: number; swell: number; pitch: number } {
  const { w: wide, cells } = count(st), cx = Math.floor(x / TREE_CELL), cz = Math.floor(z / TREE_CELL);
  let steady = 0, power = 0, pitch = 0;
  if (w.speed > 0 && cells.size) for (let i = cx - TREE_REACH; i <= cx + TREE_REACH; i++) for (let j = cz - TREE_REACH; j <= cz + TREE_REACH; j++) {
    const n = cells.get(i + wide * j);
    if (!n) continue;
    const tx = (i + 0.5) * TREE_CELL, tz = (j + 0.5) * TREE_CELL, g = 1 + GUST * gustAt(w, tx, tz), near = n / ((tx - x) ** 2 + (tz - z) ** 2 + TREE_NEAR ** 2);
    steady += near; power += near * g ** 6; pitch += near * g ** 7;
  }
  return steady > 0 ? { amount: Math.sqrt(steady / FOREST), swell: (power / steady) ** (1 / 6), pitch: STROUHAL / NEEDLE * w.speed * pitch / power } : { amount: 0, swell: 0, pitch: 0 };
}
