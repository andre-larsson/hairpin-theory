// A stage's route as a small map: the road's middle seen from above, and its height along it. Numbers only;
// src/ui/route.ts draws it.

import type { Stage } from '../sim/stage.ts';

export interface Route {
  /** The road's middle from the start line to the finish, seen from above with north (−z) up, fitted into a square
   *  of side 1 with its shape kept: x, y pairs, y down. */
  line: Float32Array;
  start: [number, number]; finish: [number, number];
  /** The splits' places on it. */
  splits: [number, number][];
  /** Metres climbed and descended from the start line to the finish. */
  up: number; down: number;
  /** The road's height along it, from the start line to the finish, fitted into 0 (lowest) to 1 (highest). */
  profile: Float32Array;
}

export function routeOf(stage: Stage, samples = 160): Route {
  const first = Math.round(stage.startS / stage.length * (stage.n - 1)), last = Math.round(stage.finishS / stage.length * (stage.n - 1));
  const at = (k: number): number => Math.round(first + (last - first) * k / (samples - 1));
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity, up = 0, down = 0;
  for (let i = first; i <= last; i++) {
    x0 = Math.min(x0, stage.px[i]!); x1 = Math.max(x1, stage.px[i]!); z0 = Math.min(z0, stage.pz[i]!); z1 = Math.max(z1, stage.pz[i]!);
    y0 = Math.min(y0, stage.py[i]!); y1 = Math.max(y1, stage.py[i]!);
    if (i > first) { const d = stage.py[i]! - stage.py[i - 1]!; if (d > 0) up += d; else down -= d; }
  }
  const size = Math.max(x1 - x0, z1 - z0) || 1, ox = (size - (x1 - x0)) / 2, oz = (size - (z1 - z0)) / 2;
  const place = (i: number): [number, number] => [(stage.px[i]! - x0 + ox) / size, (stage.pz[i]! - z0 + oz) / size];
  const line = new Float32Array(samples * 2), profile = new Float32Array(samples);
  for (let k = 0; k < samples; k++) { const i = at(k); line.set(place(i), k * 2); profile[k] = (stage.py[i]! - y0) / (y1 - y0 || 1); }
  return { line, start: place(first), finish: place(last), splits: [], up, down, profile };
}
