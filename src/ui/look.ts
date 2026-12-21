// What a step of the driving school shows of the physics while it is driven, in the HUD (school.ts: lookOf; since
// 2026-12-21, as the user asked for "the chapters physics visuals"), as data: no DOM here, so the tests run it; the
// HUD draws it (readout.ts). Each is read from the car as it drives, as the testing mode's readout is (telemetry.ts),
// since the record of a run keeps none of it, and a lesson has no replay.
//
//   grip     two dots on a circle, the front and the rear: the force that each end's tyres on the ground give, along
//            the wheel (up: pulling, down: braking) and across it (to the right), over the most that they could; on
//            the ring that end has no more to give. A dot is marked sliding once a tyre of that end slips past the
//            slip at which it grips most (Wheel.slip over 1): past it the force falls, so the dot may come in from the
//            ring while it slides (the advisor found it).
//   spin     the driven wheels' slip along the road over the slip at which the tyre grips most, as a bar with its line
//            at 1.
//   landing  after a jump of a quarter of a second or more: how far the car flew, how long it was up, and the speed at
//            which it came down into the ground (Wheel.into: its tyre's speed along the ground's normal, the car's spin
//            with it), the hardest of the wheels' in the half second after it, with the height on Earth that a fall from
//            rest reaches that speed at, v² / 2g; and the damage added in that half second (a bounce ends it early,
//            and a hit in it counts as the landing's).
//   gear     the gear the car is in and the speed at which it runs out of revs, the redline over the gear and the
//            final drive's ratios times the wheel's radius.
//   push     the air's push down on the car, the body's, the wing's and the floor's, as a share of its weight.
//
// The smoothing, the trail and how long a landing stays are chosen.

import type { Car, Wheel } from '../sim/physics.ts';
import type { LookKind } from '../game/school.ts';
import { AIR } from '../game/measure.ts';

/** What the looks read of the car. */
export type LookCar = Pick<Car, 'spec' | 'env' | 'pos' | 'speed' | 'speedF' | 'gear' | 'onGround' | 'damage' | 'airDown' | 'wingDown' | 'floorDown'> & {
  wheel: readonly Pick<Wheel, 'front' | 'contact' | 'load' | 'fLong' | 'fSide' | 'fMax' | 'slip' | 'slipX' | 'slipY' | 'into'>[];
};
/** A dot on the grip circle: across and along, each over the most the tyres could give (1 on the ring); whether a tyre
 *  of that end slides past its grip, whether more across than along (a slide, not a spin or a lock), and whether the
 *  end pulls (or brakes), as it does now: the dot is smoothed, its words are not (the advisor found a quick change
 *  from the throttle to the brake said the other way). */
export interface Dot { x: number; y: number; sliding: boolean; across: boolean; pulling: boolean }
export type LookView =
  | { kind: 'grip'; title: string; front: Dot | null; rear: Dot | null; trail: { front: readonly [number, number][]; rear: readonly [number, number][] }; text: string; note: string }
  | { kind: 'meter'; title: string; share: number; line: number | null; value: string; hot: boolean; note: string }
  | { kind: 'landing'; title: string; lines: string[]; note: string };

/** The smoothing of the dots and the bars, s; a point of the trail every TRAIL_EVERY s, TRAIL of them; a landing is
 *  shown for LANDING_HOLD s, or until the next. */
export const SMOOTH = 0.08, TRAIL_EVERY = 0.05, TRAIL = 10, LANDING_HOLD = 8;
/** How long after a landing its speed into the ground and its damage are taken, s (chosen). */
export const LANDED = 0.5;
const EARTH_G = 9.81;

/** The wheels that drive: an electric car's where it has a motor, a combustion car's by its share to the front. */
export function drivenWheels(c: Pick<Car, 'spec'>): number[] {
  const v = c.spec, front = v.powertrain === 'electric' ? v.front !== null : v.driveFront > 0, rear = v.powertrain === 'electric' ? v.rear !== null : v.driveFront < 1;
  return [...(front ? [0, 1] : []), ...(rear ? [2, 3] : [])];
}
/** The speed at which a combustion car's gear runs out of revs, m/s; null for an electric car, or no such gear. */
export function gearTop(c: Pick<Car, 'spec'>, gear: number): number | null {
  const v = c.spec;
  if (v.powertrain === 'electric') return null;
  const ratio = v.gears[gear - 1];
  return ratio ? v.redline / (ratio * v.final) * Math.PI / 30 * v.R : null;
}
/** An end's dot, from its wheels on the ground, null where none is. */
export function dotOf(c: LookCar, front: boolean): Dot | null {
  let fx = 0, fy = 0, most = 0, sliding = false, across = false;
  for (const w of c.wheel) {
    if (w.front !== front || !w.contact || !(w.load > 0) || !(w.fMax > 0)) continue;
    fx += w.fSide; fy += w.fLong; most += w.fMax;
    if (w.slip > 1) { sliding = true; if (Math.abs(w.slipY) > Math.abs(w.slipX)) across = true; }
  }
  return most > 0 ? { x: fx / most, y: fy / most, sliding, across, pulling: fy >= 0 } : null;
}

/** The share of the weight that the air presses the car down with. */
export function pushOf(c: LookCar): number {
  const weight = c.spec.mass * c.env.gravity;
  return weight > 0 ? (c.airDown + c.wingDown + c.floorDown) / weight : 0;
}

/** What the grip circle says of the ends that slide: a slide across as the nose running wide or the tail sliding, and
 *  one along as wheels that spin or lock (the advisor asked that a spin not be said as the nose running wide). */
export function gripText(front: Dot | null, rear: Dot | null): string {
  const f = front?.sliding && front.across, r = rear?.sliding && rear.across;
  if (f && r) return 'Both ends past their grip: the car slides';
  if (f) return 'Front past its grip: the nose runs wide';
  if (r) return 'Rear past its grip: the tail slides';
  const along = (d: Dot | null, end: string): string => d?.sliding ? `${end} wheels ${d.pulling ? 'spinning: ease the throttle' : 'locking: ease the brake'}` : '';
  return along(front, 'Front') || along(rear, 'Rear');
}

export interface Look {
  /** After each step of the race, `dt` s. */
  step(c: LookCar, dt: number): void;
  /** The car put back: what was being followed starts again. */
  reset(): void;
  view(): LookView | null;
}

export function createLook(kind: Exclude<LookKind, 'guide'>): Look {
  // grip: the dots, smoothed, and their trails; spin: the slip, smoothed
  let front: Dot | null = null, rear: Dot | null = null, since = 0, slip = 0, push = 0;
  const trail = { front: [] as [number, number][], rear: [] as [number, number][] };
  // landing: when the car left the ground, where, and its damage then; the fastest into the ground while it lands; the
  // last landing and how long ago
  // (from the last step on the ground: the car left it during the first step in the air)
  let up = -1, from: readonly [number, number, number] = [0, 0, 0], before = 0, t = 0, was: readonly [number, number, number] | null = null, wasT = 0;
  let last: { distance: number; air: number; into: number; broke: number; at: number } | null = null, landing = -1;
  let gear = 1, speed = 0, top: number | null = null;
  const ease = (a: number, b: number, dt: number): number => a + (b - a) * Math.min(1, dt / SMOOTH);
  const easeDot = (a: Dot | null, b: Dot | null, dt: number): Dot | null => !b ? null : !a ? b : { x: ease(a.x, b.x, dt), y: ease(a.y, b.y, dt), sliding: b.sliding, across: b.across, pulling: b.pulling };
  return {
    step(c, dt) {
      t += dt;
      if (kind === 'grip') {
        front = easeDot(front, dotOf(c, true), dt); rear = easeDot(rear, dotOf(c, false), dt);
        since += dt;
        if (since >= TRAIL_EVERY) {
          since = 0;
          for (const [list, d] of [[trail.front, front], [trail.rear, rear]] as const) { if (d) list.push([d.x, d.y]); if (list.length > TRAIL) list.shift(); }
        }
      } else if (kind === 'spin') {
        const driven = drivenWheels(c).map(i => c.wheel[i]!).filter(w => w.contact && w.load > 0);
        slip = ease(slip, driven.length ? Math.max(0, ...driven.map(w => w.slipX)) : 0, dt);
      } else if (kind === 'push') push = ease(push, pushOf(c), dt);
      else if (kind === 'gear') { gear = c.gear; speed = c.speedF; top = gearTop(c, c.gear); }
      else {
        // landing: up when no wheel touches; down when one does again, after AIR s or more
        if (c.onGround === 0) { if (up < 0) { up = was ? wasT : t - dt; from = was ?? [c.pos[0], c.pos[1], c.pos[2]]; before = c.damage; } landing = -1; }
        else if (up >= 0) {
          if (t - up >= AIR) {
            last = { distance: Math.hypot(c.pos[0] - from[0], c.pos[2] - from[2]), air: t - up, into: Math.max(0, ...c.wheel.map(w => w.into)), broke: 0, at: t };
            landing = t;
          }
          up = -1;
        }
        // in the half second after it: the hardest that a wheel came into the ground (one end may touch softly before
        // the other comes down), and the damage added. Not the landing's alone: a bounce ends it, and a hit in it counts
        if (last && landing >= 0 && t - landing <= LANDED) {
          last.into = Math.max(last.into, ...c.wheel.map(w => w.into));
          last.broke = Math.max(0, c.damage - before);
        }
        was = [c.pos[0], c.pos[1], c.pos[2]]; wasT = t;
      }
    },
    reset() {
      front = null; rear = null; trail.front.length = 0; trail.rear.length = 0; slip = 0; push = 0;
      up = -1; last = null; landing = -1; was = null;
    },
    view() {
      switch (kind) {
        case 'grip': {
          return { kind: 'grip', title: 'Grip used', front, rear, trail: { front: [...trail.front], rear: [...trail.rear] }, text: gripText(front, rear), note: 'On the ring: all the grip the tyres have' };
        }
        case 'spin': {
          const share = Math.min(1, slip / 2);
          return { kind: 'meter', title: 'Wheelspin', share, line: 0.5, value: slip > 1.3 ? 'Spinning' : slip > 1 ? 'Past best grip' : 'Gripping', hot: slip > 1.3, note: 'The line: where the tyres push hardest' };
        }
        case 'push':
          return { kind: 'meter', title: 'Downforce', share: Math.min(1, push), line: null, value: `${Math.round(push * 100)}% of the weight`, hot: false, note: 'The air pressing the car onto its tyres' };
        case 'gear': {
          const kmh = top === null ? null : Math.round(top * 3.6);
          return { kind: 'meter', title: kmh === null ? 'Gear' : `Gear ${gear} runs out at ${kmh} km/h`, share: top ? Math.max(0, Math.min(1, speed / top)) : 0, line: null, value: `${Math.round(Math.max(0, speed) * 3.6)} km/h`, hot: top !== null && speed / top > 0.97, note: 'The bar: the speed, against where the gear ends' };
        }
        case 'landing': {
          if (!last || t - last.at > LANDING_HOLD) return { kind: 'landing', title: 'Landing', lines: [], note: 'After each jump: the flight and the landing' };
          const drop = last.into * last.into / (2 * EARTH_G);
          return { kind: 'landing', title: 'Last jump', lines: [
            `${last.distance.toFixed(1)} m in ${last.air.toFixed(1)} s in the air`,
            `Down at ${last.into.toFixed(1)} m/s: as fast as a fall of ${drop.toFixed(1)} m on Earth`,
            last.broke >= 0.001 ? `Damage +${(last.broke * 100).toFixed(1)}%` : 'No damage',
          ], note: 'After each jump: the flight and the landing' };
        }
      }
    },
  };
}
