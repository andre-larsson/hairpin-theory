// A gamepad, read once a frame. With the standard mapping: the left stick steers, the right trigger is the
// throttle and the left one the brake, A is the handbrake, the bumpers shift (right up, left down), Y changes
// the camera, Back puts the car back on the road (or, paused, starts the stage again), Start pauses and the right stick
// pressed (R3) sets a fan car's fans. In the menu
// the d-pad, A and B choose (src/main.ts).
// A dead zone in the middle of the stick, and a curve that gives fine steering near it. The right stick looks: the
// way it is pushed is the way the driver looks, to the sides and, pulled back, behind.
//
// Nothing here touches the browser: the page hands in what navigator.getGamepads() gives, so the tests can hand
// in a pad of their own.

import type { Input } from '../sim/physics.ts';

/** The part of a browser's Gamepad that this reads. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly connected?: boolean;
}
/** The buttons of the standard mapping, by their place in `buttons`. */
export const BUTTONS = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const;
export type Button = keyof typeof BUTTONS;

/** The share of the stick's travel in the middle that does nothing, and the curve after it: the power that the travel
 *  past the dead zone is raised to (1, for testing with ?curve=1, is none). */
export const DEAD_ZONE = 0.1, CURVE = 1.6;
/** A trigger pressed less than this is not pressed: a worn trigger may rest a little above zero. */
const TRIGGER_REST = 0.05;

const clamp1 = (x: number): number => Math.max(-1, Math.min(1, x));

/** What the pad says the driver does, or null if the driver is not touching it. */
export function padInput(pad: PadLike, curve = CURVE): Input | null {
  const x = pad.axes[0] ?? 0, button = (b: Button) => pad.buttons[BUTTONS[b]];
  const over = Math.max(0, (Math.abs(x) - DEAD_ZONE) / (1 - DEAD_ZONE));
  const steer = clamp1(Math.sign(x) * over ** curve);
  const trigger = (b: Button): number => { const v = button(b)?.value ?? 0; return v < TRIGGER_REST ? 0 : Math.min(1, v); };
  const throttle = trigger('rt'), brake = trigger('lt'), handbrake = !!button('a')?.pressed;
  if (!steer && !throttle && !brake && !handbrake) return null;
  return { steer, throttle, brake, handbrake, analog: true };
}

/** The right stick pushed less than this far looks nowhere. */
export const LOOK_ZONE = 0.3;
/** Where the right stick says to look, rad to the right of straight ahead (pulled back: behind), or null if it is at rest. */
export function padLook(pad: PadLike): number | null {
  const x = pad.axes[2] ?? 0, y = pad.axes[3] ?? 0;
  return Math.hypot(x, y) < LOOK_ZONE ? null : Math.atan2(x, -y);
}

export interface Pad {
  /** Reads the first pad that is connected: what the driver does with it (null if nothing), the buttons that
   *  went down since the last poll, each once, where its right stick looks (null if nowhere), and the left stick
   *  across as it is held, before the dead zone and the curve, for the testing mode (null with no pad). */
  poll(pads: readonly (PadLike | null)[]): { input: Input | null; pressed: Button[]; look: number | null; stick: number | null };
}

/** A pad whose stick steers with the curve `curve` past its dead zone. */
export function createPad(curve = CURVE): Pad {
  let was = new Set<Button>();
  return {
    poll(pads) {
      const pad = pads.find(p => p && p.connected !== false) ?? null;
      if (!pad) { was = new Set(); return { input: null, pressed: [], look: null, stick: null }; }
      const now = new Set((Object.keys(BUTTONS) as Button[]).filter(b => pad.buttons[BUTTONS[b]]?.pressed));
      const pressed = [...now].filter(b => !was.has(b));
      was = now;
      return { input: padInput(pad, curve), pressed, look: padLook(pad), stick: pad.axes[0] ?? 0 };
    },
  };
}
