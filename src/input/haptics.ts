// The controller's motors, in the browser: plays what rumble.ts asks for on a gamepad that can. Chrome and Edge give a
// gamepad a `vibrationActuator` with `playEffect('dual-rumble', …)`; a browser with the older, non-standard
// `hapticActuators[0].pulse(value, ms)` has one motor, which gets the stronger of the two. A gamepad with neither is
// left alone. Read from MDN's pages on GamepadHapticActuator on 2026-12-11; which versions of which browser have
// which was not on the pages as they were read, so this asks the gamepad and not the browser.

import type { Rumble } from './rumble.ts';

interface Actuator { playEffect?: (type: string, params: object) => Promise<unknown>; reset?: () => Promise<unknown>; pulse?: (value: number, ms: number) => Promise<unknown> }
type Shakes = { vibrationActuator?: Actuator | null; hapticActuators?: readonly Actuator[] };

/** An effect lasts this long, ms, and a new one replaces it every `EVERY` ms while the motors turn: so they stop by
 *  themselves soon after the page stops asking (a script that halts, a tab that closes). */
const LASTS = 120, EVERY = 50;

export interface Haptics {
  /** Each frame: the gamepad that drives (null for none), what its motors are asked for, and the page's clock, ms. */
  play(pad: unknown, r: Rumble, now: number): void;
}

export function createHaptics(): Haptics {
  let last = -1e9, on = false;
  const quiet = (p: Promise<unknown> | undefined): void => { p?.catch(() => {}); };
  return {
    play(pad, r, now) {
      const g = pad as Shakes | null, a = g?.vibrationActuator ?? null, old = g?.hapticActuators?.[0] ?? null;
      const want = r.strong > 0.01 || r.weak > 0.01;
      if (!want && !on) return;
      if (want && now - last < EVERY) return;
      last = now; on = want;
      try {
        if (a?.playEffect) quiet(want ? a.playEffect('dual-rumble', { duration: LASTS, startDelay: 0, strongMagnitude: Math.min(1, r.strong), weakMagnitude: Math.min(1, r.weak) }) : a.reset ? a.reset() : a.playEffect('dual-rumble', { duration: 1, strongMagnitude: 0, weakMagnitude: 0 }));
        else if (old?.pulse) quiet(old.pulse(want ? Math.min(1, Math.max(r.strong, r.weak)) : 0, want ? LASTS : 1));
      } catch { /* a gamepad that went away */ }
    },
  };
}
