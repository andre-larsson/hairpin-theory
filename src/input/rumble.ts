// The controller's rumble, as numbers: from the car as it is seen and what happened to it, how hard each of a
// gamepad's two motors turns. The strong motor (the heavy weight, a low rumble) is for blows: a hit, the body on the
// ground, a landing. The weak one (the light weight, a buzz) is for what the tyres say: the texture of the ground off
// the road as it goes by under them, and a tyre past the slip at which it grips best, sliding or spinning. So a driver
// feels a wheel leave the road for the verge, and feels the grip go before the car has turned far. On the road itself
// the texture is not felt: a buzz there said nothing (the user, 2026-12-12, felt it all through a stage on tarmac).
// The texture goes by the car's own speed on every world, as the bumps go by under the tyres as fast whatever the
// gravity: until 2026-12-20 it went by the speed over the car's speedScale, so on the Moon it was full from 36 km/h
// and buzzed nearly all the time off the road (the user: "rumbles constantly when offroad, which is too much").
//
// Every number here is chosen, to be judged in the hand: nothing is measured. Nothing here touches the browser
// (haptics.ts does), so the tests run it.

import type { RaceEvent } from '../game/race.ts';
import type { Seen } from '../sim/physics.ts';
import { ZONE_OTHER, ZONE_ROAD } from '../sim/stage.ts';
import { clamp, smooth } from '../sim/util.ts';

/** What each motor is asked for, 0 to 1. */
export interface Rumble { strong: number; weak: number }
export const STILL: Rumble = { strong: 0, weak: 0 };

export const RUMBLE = {
  /** The ground's roughness (GroundZone.rough, m) that buzzes fully at speed, off the road: the gravel verge's. */
  rough: 0.022,
  /** The speed, m/s, from which the texture buzzes as much as it will, on any world. */
  speed: 25,
  /** The most the texture buzzes, so that a slide is felt over it. */
  texture: 0.3,
  /** A tyre's slip over the slip at its peak (Wheel.slip): from where it starts to buzz, and where it buzzes fully. */
  slipFrom: 0.9, slipFull: 1.8,
  /** The most the sliding tyres buzz, all four at once. */
  slide: 0.7,
  /** The speed of a hit, m/s, that kicks fully: into an obstacle, and down onto the ground. */
  hit: 8, scrape: 8,
  /** A landing kicks by the speed of the fall over `fall`, m/s, after at least `air` seconds off the ground. */
  fall: 6, air: 0.25,
  /** A gear going in: a small kick of the weak motor. */
  shift: 0.25,
  /** How fast a kick dies down, of full strength a second. */
  decay: 5,
} as const;

export interface Rumbler {
  /** One frame, `dt` seconds after the last: what the motors are asked for, times the driver's setting `strength`;
   *  `scale` is the car's speedScale. */
  step(car: Seen, events: readonly RaceEvent[], dt: number, strength?: number, scale?: number): Rumble;
  /** For a new run, or a car put back on the road: nothing is still ringing. */
  reset(): void;
}

/** What the tyres say, 0 to 1, before the kicks: the texture under the wheels that touch the verge or the ground off
 *  the road (a road, of any surface, gives none), by the car's speed, and the slip past the peak of every wheel that
 *  touches. `g` is the car's speedScale: the speed below which a slide is not felt was chosen on Earth, where it is 1. */
export function tyreBuzz(car: Seen, g = 1): number {
  let texture = 0, slide = 0;
  for (const w of car.wheel) {
    if (!w.contact) continue;
    const zone = car.ground[w.zone] ?? car.ground[0];
    if (w.zone !== ZONE_ROAD && w.zone !== ZONE_OTHER) texture += Math.min(1.5, zone.rough / RUMBLE.rough) * Math.min(1, car.speed / RUMBLE.speed);
    slide += smooth(RUMBLE.slipFrom, RUMBLE.slipFull, w.slip) * Math.min(1, car.speed / (3 * g));
  }
  return clamp(RUMBLE.texture * texture / 4 + RUMBLE.slide * slide / 4, 0, 1);
}

export function createRumbler(): Rumbler {
  let kick = 0, tick = 0, wasAir = 0, fall = 0;
  return {
    step(car, events, dt, strength = 1, scale = 1) {
      kick = Math.max(0, kick - RUMBLE.decay * dt); tick = Math.max(0, tick - RUMBLE.decay * dt);
      for (const e of events) {
        if (e.type === 'hit') kick = Math.max(kick, Math.min(1, e.v / (e.ground ? RUMBLE.scrape : RUMBLE.hit)));
        else if (e.type === 'shift') tick = Math.max(tick, RUMBLE.shift);
        else if (e.type === 'reset') { kick = 0; tick = 0; wasAir = 0; fall = 0; }
      }
      // a landing: on the ground again after a while in the air, by the speed at which it was falling
      if (car.onGround > 0 && wasAir > RUMBLE.air) kick = Math.max(kick, Math.min(1, fall / RUMBLE.fall));
      if (car.onGround === 0) fall = Math.max(0, -car.vel[1]);
      wasAir = car.air;
      const k = clamp(strength, 0, 1);
      return { strong: k * kick, weak: k * clamp(Math.max(tyreBuzz(car, scale), tick, 0.5 * kick), 0, 1) };
    },
    reset() { kick = 0; tick = 0; wasAir = 0; fall = 0; },
  };
}
