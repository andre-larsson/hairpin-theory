// Anti-lag's bangs in the exhaust: when they come, for the sound (audio/mix.ts) and the flame at the pipe
// (render/car-view.ts) alike. The race steps it once a tick and says each bang as an event, so a replay has them too.

import type { Car } from '../sim/physics.ts';
import type { RaceEvent } from './race.ts';

/** With the throttle under `throttle` and the boost still over `boost` for longer than `after` s (with no anti-lag the
 *  boost is gone in a tenth of a second, so a car with none never bangs), a bang every `every[0]` to `every[1]` s, by a
 *  count that is the same in every run. Chosen. */
export const BANGS = { throttle: 0.2, boost: 0.5, after: 0.15, every: [0.09, 0.26] } as const;

export interface Bangs {
  /** How long the boost has been held off the throttle, s; how long until the next bang may come, s; bangs so far. */
  held: number; wait: number; count: number;
}
export const createBangs = (): Bangs => ({ held: 0, wait: 0, count: 0 });

/** One tick: the strength of a bang in it, 0.35 to 0.85, or 0 for none. Only a combustion engine with a turbo bangs. */
export function bangStep(b: Bangs, car: Pick<Car, 'spec' | 'throttle' | 'boost'>, dt: number): number {
  const banging = car.spec.powertrain === 'combustion' && car.spec.turbo > 0 && car.throttle < BANGS.throttle && car.boost > BANGS.boost;
  b.held = banging ? b.held + Math.max(0, dt) : 0;
  b.wait -= Math.max(0, dt);
  if (!(b.held > BANGS.after && b.wait <= 0)) return 0;
  const u = (b.count++ * 0.618034) % 1;      // the golden ratio's steps: spread evenly, and never in a rhythm
  b.wait = BANGS.every[0] + (BANGS.every[1] - BANGS.every[0]) * ((u * 7.31) % 1);
  return 0.35 + 0.5 * u;
}

/** The strongest bang among a frame's events, 0 for none: for the flame. */
export const bangOf = (events: readonly RaceEvent[]): number => events.reduce((m, e) => e.type === 'bang' ? Math.max(m, e.strength) : m, 0);
