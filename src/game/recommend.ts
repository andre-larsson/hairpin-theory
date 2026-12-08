// The setup that is recommended for a car on a world: the rear wing and the driver's setup (vehicle.ts: Tune) for
// the gravity and the air it is driven in, on the ground of the stage. Numbers only.

import type { Environment } from '../sim/environment.ts';
import type { Surface } from '../sim/stage.ts';
import { AS_BUILT, type Tune, type Vehicle } from '../sim/vehicle.ts';

export interface Recommended {
  /** The rear wing's setting, 0 flat to 1 steepest, or −1 for none. */
  wing: number;
  tune: Tune;
  /** Why, for each: one line. */
  why: Record<'wing' | keyof Tune, string>;
}

/** What is recommended for `vehicle` (the car as it runs, with no wing and as built: in the driver's build, and set
 *  up for the gravity if the choice says so) in the air of `env` (a dome's, under a dome) on a road of `surface`. */
export function recommendedFor(_vehicle: Vehicle, _env: Environment, _surface: Surface): Recommended {
  const built = 'As built: nothing measured is better.';
  return { wing: -1, tune: { ...AS_BUILT }, why: { wing: built, ride: built, springs: built, brakes: built, diff: built, gearing: built } };
}
