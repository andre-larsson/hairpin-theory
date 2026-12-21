// What a car did, as figures: on a test track the page says them as they happen, and a lesson of the driving school
// can ask for one. A meter is handed the car once a tick and gives what was measured in that tick:
//
//   sprint    from rest to 100 km/h, and to 200: the time
//   distance  from rest over 400 m (or the distances a meter is set to: a lesson's quarter mile), the time and the
//             speed at its end
//   stop      from 100 km/h to rest with the brake held: the distance and the time
//   jump      off the ground for a quarter of a second or more: how far along the ground, and how long
//
// A speed is crossed between two ticks: where, is read off the line between them. The speeds and the distance are
// the usual ones of a road test, on every world. Nothing here needs a browser.

import type { Car } from '../sim/physics.ts';

export type Measure =
  | { type: 'sprint'; to: number; time: number }
  | { type: 'distance'; metres: number; time: number; speed: number }
  | { type: 'stop'; from: number; distance: number; time: number }
  | { type: 'jump'; distance: number; air: number };

const KMH = 1 / 3.6;
/** The speeds from rest that are timed, km/h; the distance from rest, m; the speed that a stop is measured from, km/h. */
export const SPRINTS: readonly number[] = [100, 200], RUN = 400, STOP_FROM = 100;
/** A quarter of a mile, m: 1609.344 / 4. */
export const QUARTER_MILE = 402.336;
/** A car is at rest under this speed, m/s; a stop is the brake held over `BRAKE_HELD` of its travel all the way; and a
 *  jump is at least `AIR` s with no wheel on the ground. */
export const REST = 0.3, BRAKE_HELD = 0.5, AIR = 0.25;
/** Under this speed, m/s, a stop is taken as made. */
const STOPPED = 1.5;

/** What a meter reads of a car. */
export type Measured = Pick<Car, 'pos' | 'speed' | 'speedF' | 'brake' | 'onGround'>;
export interface Meter {
  /** One tick of `dt` s: what was measured in it. */
  step(car: Measured, dt: number): Measure[];
  /** For a new run, or a car put back on the road: nothing is under way. */
  reset(): void;
  /** The distances from rest that it times, m: RUN until it is told others. */
  runs(list: readonly number[]): void;
  /** The speed that it measures a stop from, km/h: STOP_FROM until it is told another (the driving school's chapter on
   *  braking measures from 40, which the car reaches on every world). */
  stopsFrom(kmh: number): void;
}

export function createMeter(): Meter {
  // from rest: the clock and the distance since the car left it (-1: it has not been at rest, or is still there)
  let rested = false, since = -1, gone = 0, next = 0, ran = 0, was = 0, runs: readonly number[] = [RUN], stopFrom = STOP_FROM;
  // a stop: the distance and the time since the speed fell through STOP_FROM with the brake held (-1: none under way)
  let braked = -1, stopT = 0;
  // a jump: where the car left the ground, and for how long it has been off it
  let air = 0, fromX = 0, fromZ = 0;
  const out: Measure[] = [];
  return {
    step(car, dt) {
      out.length = 0;
      const v = Math.abs(car.speedF);
      // ---- from rest ----
      if (car.speed < REST) { rested = true; since = -1; }
      // it left rest some time before it was seen to: at the rate it gains speed now, v / a ago (at most half a second)
      else if (rested && since < 0) { since = v > was ? Math.min(0.5, v / ((v - was) / dt)) - dt : 0; gone = 0; next = 0; ran = 0; rested = false; }
      if (since >= 0) {
        const mid = (was + v) / 2;
        while (next < SPRINTS.length && v >= SPRINTS[next]! * KMH) {
          const to = SPRINTS[next]! * KMH, part = v > was ? (to - was) / (v - was) : 1;
          out.push({ type: 'sprint', to: SPRINTS[next]!, time: since + dt * Math.min(1, Math.max(0, part)) }); next++;
        }
        while (ran < runs.length && gone + mid * dt >= runs[ran]!) { const run = runs[ran]!, part = mid > 0 ? (run - gone) / (mid * dt) : 1; out.push({ type: 'distance', metres: run, time: since + dt * part, speed: (was + (v - was) * part) / KMH }); ran++; }
        since += dt; gone += mid * dt;
        if (car.brake > BRAKE_HELD) since = -1;      // a run from rest ends at the brake
      }
      // ---- a stop ----
      const from = stopFrom * KMH;
      if (car.brake > BRAKE_HELD) {
        if (braked < 0 && was >= from && v < from) { const part = (was - from) / (was - v); braked = (from + v) / 2 * dt * (1 - part); stopT = dt * (1 - part); }
        else if (braked >= 0) {
          // under STOPPED the stop is as good as made (an automatic gearbox takes the brake for reverse there): what is
          // left of it is added at the rate the car has lost speed so far, v² / 2a and v / a
          if (v < STOPPED) {
            const d = braked + (was + v) / 2 * dt, t = stopT + dt, a = (from - v) / t;
            out.push({ type: 'stop', from: stopFrom, distance: d + v * v / (2 * a), time: t + v / a }); braked = -1;
          }
          else { braked += (was + v) / 2 * dt; stopT += dt; }
        }
      } else braked = -1;
      // ---- a jump ----
      if (car.onGround === 0) { if (air === 0) { fromX = car.pos[0]; fromZ = car.pos[2]; } air += dt; }
      else { if (air >= AIR) out.push({ type: 'jump', distance: Math.hypot(car.pos[0] - fromX, car.pos[2] - fromZ), air }); air = 0; }
      was = v;
      return out;
    },
    reset() { rested = false; since = -1; braked = -1; air = 0; was = 0; },
    runs(list) { runs = [...list].sort((a, b) => a - b); ran = runs.length; },
    stopsFrom(kmh) { stopFrom = kmh; braked = -1; },
  };
}

/** "0–100 km/h in 5.0 s", "400 m in 13.9 s at 162 km/h", "100–0 km/h in 38 m", "Jump 21 m · 0.9 s in the air". */
export function measureText(m: Measure): string {
  switch (m.type) {
    case 'sprint': return `0–${m.to} km/h in ${m.time.toFixed(1)} s`;
    case 'distance': return `${m.metres === QUARTER_MILE ? `¼ mile (${(m.metres / 1000).toFixed(2)} km)` : `${m.metres} m`} in ${m.time.toFixed(1)} s at ${Math.round(m.speed)} km/h`;
    case 'stop': return `${m.from}–0 km/h in ${Math.round(m.distance)} m`;
    case 'jump': return `Jump ${Math.round(m.distance)} m · ${m.air.toFixed(1)} s in the air`;
  }
}
