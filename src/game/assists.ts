// The driver's aids, each at a level of its own: the brakes' anti-lock, the traction control and the steering help. A
// rally or a race car has a dial for the first two, which the driver turns between corners; here they are set in the
// menu, also over a paused run, and the car has them from the next tick. They are the page's (prefs.ts), not the
// choice's: not in the address, and they rebuild nothing. The turbo's anti-lag, on or off, was set with them until
// 2026-12-14; since then it is part of the setup (choice.ts: Choice.antilag; AP of docs/PLAN.md), a strategy of the
// engine and not an aid to the driver, but a best time still says what it was set with, so it is said here.
//
// An aid at Standard is the car as it drove before there were levels, and gives the step nothing to read, so the
// arithmetic is the same to the last bit. The other levels are chosen, not measured. Nothing here needs a browser.

import { AID_KEYS, AID_PAD, type Options } from '../sim/physics.ts';

export type AssistKey = 'abs' | 'tc' | 'steer';
/** Each aid's level: 0 Off, 1 Low, 2 Standard, 3 High. */
export type Assists = Record<AssistKey, number> & { /** The turbo's anti-lag (the setup's): 1 on, else off; left out,
 *  nothing is said of it. */ antilag?: number; /** The damage: 0 Realistic, 1 Gentle (DAMAGE_HARM); left out,
 *  Realistic. */ damage?: number };
/** The damage's settings, as the user chose on 2026-12-14 (AY of docs/PLAN.md): Realistic, as the car was hurt before
 *  there was a setting, and Gentle. */
export const DAMAGE_NAMES: readonly string[] = ['Realistic', 'Gentle'];
/** At Gentle, the share of a hit's speed (and a hard landing's) that hurts the car (physics.ts: Options.harm): a hit
 *  hurts it as one at half the speed would. So a hit at 55 km/h costs the body 18% where it costs 45%, a tyre goes
 *  flat at a wheel only above 43 km/h where it does above 22, and a landing hurts only past 12 m/s of sink. Chosen. */
export const DAMAGE_HARM = 0.5;
/** The anti-lag as the car is built: on, as the user asked on 2026-12-14 ("Antilag should be on by default"); until
 *  then it was off. */
export const ANTILAG_DEFAULT = 1;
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

/** What the step is given for these levels, over `{ aids, auto }`: nothing for an aid at Standard, and the anti-lag
 *  only where it is on and the car's engine has a turbo (`turbo`). */
export function assistOptions(a: Assists, turbo = true): Pick<Options, 'aid' | 'aidKeys' | 'tc' | 'abs' | 'antilag' | 'harm'> {
  const abs = level(a.abs), tc = level(a.tc), steer = level(a.steer);
  return {
    ...(abs === STANDARD ? {} : { abs: ABS_SLIP[abs]! }),
    ...(tc === STANDARD ? {} : { tc: TC_SLIP[tc]! }),
    ...(steer === STANDARD ? {} : { aid: STEER_SHARE[steer]! * AID_PAD, aidKeys: STEER_SHARE[steer]! * AID_KEYS }),
    ...(a.antilag === 1 && turbo ? { antilag: true } : {}),
    ...(a.damage === 1 ? { harm: DAMAGE_HARM } : {}),
  };
}

/** "Standard", or what is not as the page starts: "ABS Low · TC Off", "TC Off · Anti-lag off". A best time kept before
 *  2026-12-14 says "Anti-lag" where it was on, and "Standard" with it off, as the page started then. */
export function assistText(a: Assists, turbo = true): string {
  const lag = a.antilag === undefined ? ANTILAG_DEFAULT : a.antilag === 1 ? 1 : 0;
  const said = [...ASSIST_KEYS.filter(k => level(a[k]) !== STANDARD).map(k => `${ASSIST_SHORT[k]} ${ASSIST_LEVELS[level(a[k])]}`), ...(turbo && lag !== ANTILAG_DEFAULT ? [lag ? 'Anti-lag' : 'Anti-lag off'] : []), ...(a.damage === 1 ? ['Damage gentle'] : [])];
  return said.length ? said.join(' · ') : 'Standard';
}

/** An aid a level up or down, for setting it while driving: it stops at Off and at High, or with `round` goes on from
 *  High to Off (one key that steps it). A level that is not one of the steps counts as Standard. */
export function stepAssist<T extends Assists>(a: T, key: AssistKey, dir: 1 | -1, round = false): T {
  const n = ASSIST_STEPS.length, to = level(a[key]) + dir;
  return { ...a, [key]: round ? (to + n) % n : Math.max(0, Math.min(n - 1, to)) };
}
/** "Traction · Low": an aid and its level, as the driver is told while driving. */
/** One of the aids on the panel that is up while they are set in a drive: its name, its level, and whether the keys are on it. */
export interface AidRow { label: string; value: string; on: boolean }
/** The aids as the panel shows them while driving: the three; `at` is the one the keys are on. Until 2026-12-14 the
 *  anti-lag came after them, where the engine has a turbo: it is the setup's now (AP of docs/PLAN.md). */
export function aidPanel(a: Assists, at: number): AidRow[] {
  return ASSIST_KEYS.map((k, i) => ({ label: ASSIST_LABELS[k], value: ASSIST_LEVELS[level(a[k])]!, on: i === at }));
}
export const assistLine = (a: Assists, key: AssistKey): string => `${ASSIST_LABELS[key]} · ${ASSIST_LEVELS[level(a[key])]}`;

export const DAMAGE_NOTE = 'Realistic: a hit costs the car about what it would cost a real one: at 55 km/h, half its bodywork and a tyre. Gentle: a hit hurts the car as one at half the speed would. A best time says which it was set with.';
export const ANTILAG_NOTE = 'Keeps the turbo turning for up to 3 s off the throttle, by burning in the exhaust: the boost is there at once when you come back to it. The engine brakes the car less, and it bangs.';
export const NO_TURBO = 'This car\'s engine has no turbo.';
/** What 4 says while driving, where it set the anti-lag until 2026-12-14. */
export const ANTILAG_IN_SETUP = 'The anti-lag is set in the setup.';
export const ASSIST_NOTES: Record<AssistKey, string> = {
  abs: 'When a braked wheel starts to lock, the brake lets go of it. Low lets the wheel slip further first, which on loose ground stops shorter and steers worse; High keeps it rolling. Off: a hard brake locks the wheels.',
  tc: 'Holds the driven wheels to the wheelspin at which the tyres grip best. Low lets them spin about twice as far, to steer the car with the throttle; High cuts in sooner. Off: the throttle is yours.',
  steer: 'Turns the front wheels a little into a slide, as a wheel that is let go does. Low is half of it, High half as much again. Off: the wheels go only where you point them.',
};
