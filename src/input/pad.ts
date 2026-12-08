// A gamepad, read once a frame. With the standard mapping: the left stick steers, the right trigger is the
// throttle and the left one the brake, A is the handbrake, the bumpers shift (right up, left down), Y changes
// the camera, Back puts the car back on the road (or, paused, starts the stage again) and Start pauses. In the menu
// the d-pad, A and B choose (src/main.ts).
// As in Loose Gravel's pollPad: a dead zone in the middle of the stick, and a curve that gives fine steering
// near it.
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
export const BUTTONS = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;
export type Button = keyof typeof BUTTONS;

/** The share of the stick's travel in the middle that does nothing, and the curve after it. */
export const DEAD_ZONE = 0.1;
const CURVE = 1.6;
/** A trigger pressed less than this is not pressed: a worn trigger may rest a little above zero. */
const TRIGGER_REST = 0.05;

const clamp1 = (x: number): number => Math.max(-1, Math.min(1, x));

/** What the pad says the driver does, or null if the driver is not touching it. */
export function padInput(pad: PadLike): Input | null {
  const x = pad.axes[0] ?? 0, button = (b: Button) => pad.buttons[BUTTONS[b]];
  const over = Math.max(0, (Math.abs(x) - DEAD_ZONE) / (1 - DEAD_ZONE));
  const steer = clamp1(Math.sign(x) * over ** CURVE);
  const trigger = (b: Button): number => { const v = button(b)?.value ?? 0; return v < TRIGGER_REST ? 0 : Math.min(1, v); };
  const throttle = trigger('rt'), brake = trigger('lt'), handbrake = !!button('a')?.pressed;
  if (!steer && !throttle && !brake && !handbrake) return null;
  return { steer, throttle, brake, handbrake, analog: true };
}

export interface Pad {
  /** Reads the first pad that is connected: what the driver does with it (null if nothing), and the buttons that
   *  went down since the last poll, each once. */
  poll(pads: readonly (PadLike | null)[]): { input: Input | null; pressed: Button[] };
}

export function createPad(): Pad {
  let was = new Set<Button>();
  return {
    poll(pads) {
      const pad = pads.find(p => p && p.connected !== false) ?? null;
      if (!pad) { was = new Set(); return { input: null, pressed: [] }; }
      const now = new Set((Object.keys(BUTTONS) as Button[]).filter(b => pad.buttons[BUTTONS[b]]?.pressed));
      const pressed = [...now].filter(b => !was.has(b));
      was = now;
      return { input: padInput(pad), pressed };
    },
  };
}
