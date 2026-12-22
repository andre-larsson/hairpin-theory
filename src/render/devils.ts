// The dust devils of Mars, on a clear day: columns of dust that turn and rise where the ground is warm, and go with the
// wind. For the picture only. Where each is and how it stands is a function of the stage and the time (sim/wind.ts
// says why), and it is drawn as a cloud of puffs, as the wheels' dust is (dust.ts: Cloud).
//
// What is known, by a search's summary (2026-12-22) of a study of those at Jezero with Perseverance: 29 m across on
// average and 25 at the median, from 6 to 132; at least 231 m tall on average; they go the way the wind blows; 1.3 to
// 3.4 form on a square kilometre in a sol. Over a stage's surroundings, some 18 km², in the five hours of a day that are
// warm (from memory), that is five to twelve an hour, each of some minutes: about one at a time, as here (DEVILS slots,
// each empty for a part of its time). The rest is chosen.

import type { Environment } from '../sim/environment.ts';
import type { Stage } from '../sim/stage.ts';
import { rng, smooth } from '../sim/util.ts';
import { share, type Wind } from '../sim/wind.ts';
import type { Cloud } from './dust.ts';

/** How many there may be at once, how long each has the place, s, and for what share of that it stands. */
export const DEVILS = 2, DEVIL_TIME = 240, DEVIL_STANDS = 0.7;
/** The puffs of one. */
export const DEVIL_PUFFS = 56;
/** The optical depth of a puff through its middle, so that a look through the middle of a column goes through about 1.6
 *  (chosen, so that it is seen against a sky that is of the same dust; measured over 60 of them). */
const THICK = 0.4;
/** How far from the road one forms, m, from the least to the most. */
const OFF: readonly [number, number] = [120, 700];
/** The speed of the air round it, m/s, a little out from its foot's edge, and up it. */
const ROUND = 9, UP = 6;

export interface Devil { x: number; z: number; across: number; tall: number; strength: number }
/** Whether there are any: on Mars as it is, by day, in clear weather. */
export const hasDevils = (st: Stage, env: Environment): boolean => env.id === 'mars' && !st.dome;

/** The devil in a slot at the wind's time: where its foot is, how wide it is at its foot and how tall, m, and how thick,
 *  0 to 1; null where none stands. */
export function devilAt(st: Stage, w: Wind, slot: number): Devil | null {
  const at = w.time / DEVIL_TIME + slot / DEVILS, n = Math.floor(at), age = (at - n) / DEVIL_STANDS;
  if (age >= 1) return null;
  const r = rng(st.def.seed * 7919 + n * 104729 + slot * 1299709 + 17), i = Math.floor(r() * (st.n - 1)), side = r() < 0.5 ? -1 : 1, off = OFF[0] + (OFF[1] - OFF[0]) * r(), turn = r() * 2 * Math.PI;
  // widths spread by the logarithm about the median of 25 m, from 8 to 80; the height goes with the width's root
  const across = Math.min(80, Math.max(8, 25 * Math.exp(0.6 * (r() + r() + r() - 1.5) * 2))), tall = 231 * Math.sqrt(across / 25) * (0.8 + 0.4 * r());
  // it passes its place by the road at the middle of its time, going with the wind (as strong as it is some way up)
  const gone = (age - 0.5) * DEVIL_TIME * DEVIL_STANDS * w.speed;
  return {
    x: st.px[i]! + Math.sin(turn) * off * side + w.to[0] * gone, z: st.pz[i]! + Math.cos(turn) * off * side + w.to[1] * gone,
    across, tall, strength: smooth(0, 0.15, age) * (1 - smooth(0.8, 1, age)),
  };
}

export const createDevils = (): Cloud => ({ draw: new Float32Array(DEVILS * DEVIL_PUFFS * 4), tau: new Float32Array(DEVILS * DEVIL_PUFFS), more: new Float32Array(DEVILS * DEVIL_PUFFS * 4), drawn: 0 });
/** Fills the cloud with the devils as they stand at the wind's time, on the land whose height `landAt` gives (they stand
 *  farther from the road than the stage's own land reaches; none where there is no land). */
export function standDevils(c: Cloud, st: Stage, w: Wind, landAt: (x: number, z: number) => number): void {
  let n = 0;
  for (let slot = 0; slot < DEVILS; slot++) {
    const d = devilAt(st, w, slot);
    if (!d) continue;
    const foot = landAt(d.x, d.z), most = share(w, d.tall);
    if (!Number.isFinite(foot)) continue;
    for (let k = 0; k < DEVIL_PUFFS; k++) {
      // each puff goes up the column and round it, and starts again at its foot; more of them low, where it is thick
      const own = (k * 0.6180339887) % 1, up = (own + w.time * UP / d.tall) % 1, high = up ** 1.4, y = high * d.tall;
      const wide = d.across / 2 * (0.7 + 1.1 * high), round = k * 2.399963 + w.time * ROUND / d.across * (k % 2 ? 1.6 : 1.2), sigma = wide * 0.55, q = n * 4;
      // its head is carried ahead of its foot, where the wind is stronger
      const ahead = 0.25 * d.tall * high * (most > 0 ? share(w, y) / most : 0);
      c.draw[q] = d.x + Math.sin(round) * wide * 0.6 + w.to[0] * ahead; c.draw[q + 1] = foot + y + sigma * 0.5; c.draw[q + 2] = d.z + Math.cos(round) * wide * 0.6 + w.to[1] * ahead; c.draw[q + 3] = 3 * sigma;
      c.tau[n] = THICK * d.strength * smooth(0, 0.04, up) * (1 - smooth(0.55, 1, up));
      c.more[q] = foot; c.more[q + 1] = 0; c.more[q + 2] = 0; c.more[q + 3] = own * 16 + w.time * 0.02;
      n++;
    }
  }
  c.drawn = n;
}
