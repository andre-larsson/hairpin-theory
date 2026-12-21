// How far a car takes to stop with the brake held, for the driving school's chapter on braking (school.ts: CHAPTERS):
// measured by driving the lesson's car on its own strip (measure-stops.ts), kept in school.ts as figures (Lesson.stops), as
// a lesson's `par` is, and read between them (stopAt). The guide on the road (createGuide) says where the car would come
// to rest if the brake were held from now. Nothing here needs a browser; the page does not measure, it reads the figures.

import { BRAKE_ON } from '../sim/physics.ts';

/** A car's stops: each the speed, km/h, that it was taken to from rest flat out on the lesson's strip, and the distance,
 *  m, in which it then came to rest with the brake held all the way. In rising order of speed. */
export type Stops = readonly (readonly [kmh: number, m: number])[];

const KMH = 1 / 3.6;

/** The distance, m, in which the car stops from `v` m/s with the brake held, read between the table's speeds. Over a
 *  stop the deceleration changes little with the speed (the air's drag and the anti-lock's swing make it grow a
 *  little), so its mean over each stop, v² / 2d, is read on a straight line between two speeds, and the distance is
 *  v² over twice that; below the first speed, the first's, and past the last, the last's. */
export function stopAt(t: Stops, v: number): number {
  if (!(v > 0) || !t.length) return 0;
  const decel = ([kmh, m]: readonly [number, number]): number => (kmh * KMH) ** 2 / (2 * m);
  let a = decel(t[0]!);
  if (v >= t[t.length - 1]![0] * KMH) a = decel(t[t.length - 1]!);
  else for (let i = 1; i < t.length; i++) {
    const lo = t[i - 1]!, hi = t[i]!;
    if (v < hi[0] * KMH) { if (v >= lo[0] * KMH) { const f = (v - lo[0] * KMH) / ((hi[0] - lo[0]) * KMH); a = decel(lo) + (decel(hi) - decel(lo)) * f; } break; }
  }
  return v * v / (2 * a);
}

/** How much later a stop on the keys ends than one with a pad's brake, as the figures are measured, s of the speed: a
 *  key's brake goes on over a sixth of a second where a pad's goes on over a thirtieth (physics.ts: BRAKE_ON), and a
 *  brake that rises evenly to full loses half its time at full. Within 1.1 m of a stop driven on the keys in every
 *  variation of the chapter on braking (2026-12-21; test/school-chapter.test.ts). */
export const KEYS_LATE = (1 / BRAKE_ON.keys - 1 / BRAKE_ON.pad) / 2;
/** The brake is held, for the guide: more than this share of the pedal. */
export const GUIDE_HELD = 0.9;
/** The guide lets go of where it said once the brake is under this share. */
export const GUIDE_LET = 0.5;
/** Under this speed, m/s, the guide is not shown: the car is as good as at rest. */
export const GUIDE_SLOW = 1;

/** The guide on the road, a tick at a time: where the car would stand at rest if the brake were held from now, from its
 *  tail to its nose, m past the start line, with `margin.short` m more toward the car and `margin.long` past it; or
 *  null, at rest. While the brake is held
 *  it stays where it said when the brake went on, so that it does not creep back as the car slows (the figures are of
 *  stops from a speed, which take longer than the rest of a stop already under way); let go of, it follows again. */
export interface Guide {
  /** `s`: the car's middle, m past the start line; `v`: its speed along the road, m/s; `brake`: the pedal, 0 to 1;
   *  `keys`: the keys drive, whose brake goes on more slowly than the pad's that the figures are of (KEYS_LATE). */
  step(s: number, v: number, brake: number, keys?: boolean): readonly [from: number, to: number] | null;
  /** Whether it stays where it said, the brake held since (the HUD's caption says so: ui/hud.ts guideCaption). */
  held(): boolean;
  reset(): void;
}
export function createGuide(t: Stops, half: number, margin: { short: number; long: number }): Guide {
  let held: number | null = null;
  return {
    step(s, v, brake, keys = false) {
      if (v < GUIDE_SLOW) { held = null; return null; }
      if (brake < GUIDE_LET) held = null;
      const rest = held ?? s + stopAt(t, v) + (keys ? v * KEYS_LATE : 0);
      if (held === null && brake >= GUIDE_HELD) held = rest;
      return [rest - half - margin.short, rest + half + margin.long];
    },
    held: () => held !== null,
    reset() { held = null; },
  };
}
