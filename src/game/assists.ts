// The driver's aids, each at a level of its own: the brakes' anti-lock, the traction control and the steering help. A
// rally or a race car has a dial for the first two, which the driver turns between corners; here they are set in the
// menu, also over a paused run, and the car has them from the next tick. They are the page's (prefs.ts), not the
// choice's: not in the address, and they rebuild nothing.
//
// Standard is the car as it drove before there were levels, and gives the step nothing to read, so the arithmetic is
// the same to the last bit. The other levels are chosen, not measured. Nothing here needs a browser.

import { AID_KEYS, AID_PAD, type Options } from '../sim/physics.ts';

export type AssistKey = 'abs' | 'tc' | 'steer';
/** Each aid's level: 0 Off, 1 Low, 2 Standard, 3 High. */
export type Assists = Record<AssistKey, number>;
export const ASSIST_KEYS: readonly AssistKey[] = ['abs', 'tc', 'steer'];
export const ASSIST_LEVELS: readonly string[] = ['Off', 'Low', 'Standard', 'High'];
export const STANDARD = 2;
export const ASSIST_STEPS: readonly number[] = [0, 1, 2, 3];
/** Short, so that a focused row holds the label beside its gauge at 1280×720 ("Traction control" was cut there). */
export const ASSIST_LABELS: Record<AssistKey, string> = { abs: 'Anti-lock', tc: 'Traction', steer: 'Steering' };
/** In a few letters, for the HUD and a best time's key. */
export const ASSIST_SHORT: Record<AssistKey, string> = { abs: 'ABS', tc: 'TC', steer: 'Steer' };

/** By level. The anti-lock and the traction control: of the slip at which the tyres grip best, the share that the aid
 *  lets a wheel reach before it steps in, against Standard (so Low is the aid that does less: it lets the wheel slip
 *  further). The steering help: its share of Standard's. All chosen. */
export const ABS_SLIP: readonly number[] = [0, 1.6, 1, 0.8];
export const TC_SLIP: readonly number[] = [0, 2, 1, 0.8];
export const STEER_SHARE: readonly number[] = [0, 0.5, 1, 1.5];

const level = (x: number): number => ASSIST_STEPS.includes(x) ? x : STANDARD;

/** What the step is given for these levels, over `{ aids, auto }`: nothing for an aid at Standard. */
export function assistOptions(a: Assists): Pick<Options, 'aid' | 'aidKeys' | 'tc' | 'abs'> {
  const abs = level(a.abs), tc = level(a.tc), steer = level(a.steer);
  return {
    ...(abs === STANDARD ? {} : { abs: ABS_SLIP[abs]! }),
    ...(tc === STANDARD ? {} : { tc: TC_SLIP[tc]! }),
    ...(steer === STANDARD ? {} : { aid: STEER_SHARE[steer]! * AID_PAD, aidKeys: STEER_SHARE[steer]! * AID_KEYS }),
  };
}

/** "Standard", or what is not: "ABS Low · TC Off". */
export function assistText(a: Assists): string {
  const off = ASSIST_KEYS.filter(k => level(a[k]) !== STANDARD);
  return off.length ? off.map(k => `${ASSIST_SHORT[k]} ${ASSIST_LEVELS[level(a[k])]}`).join(' · ') : 'Standard';
}

/** What a best time's key gets for these levels: nothing at Standard, so the times kept before there were levels stay
 *  where they are; else the three levels, so a time with other aids is kept apart, as a car with a build is. */
export function assistKey(a: Assists): string {
  return ASSIST_KEYS.every(k => level(a[k]) === STANDARD) ? '' : `|aids:${ASSIST_KEYS.map(k => level(a[k])).join('')}`;
}

export const ASSIST_NOTES: Record<AssistKey, string> = {
  abs: 'When a braked wheel starts to lock, the brake lets go of it. Low lets the wheel slip further first, which on loose ground stops shorter and steers worse; High keeps it rolling. Off: a hard brake locks the wheels.',
  tc: 'Holds the driven wheels to the wheelspin at which the tyres grip best. Low lets them spin about twice as far, to steer the car with the throttle; High cuts in sooner. Off: the throttle is yours.',
  steer: 'Turns the front wheels a little into a slide, as a wheel that is let go does. Low is half of it, High half as much again. Off: the wheels go only where you point them.',
};
