// The frame loop's clock. The simulation always moves in steps of the same length, whatever the frame rate.
// Ported from the accumulator in Loose Gravel's frame().

/** Seconds per simulation tick. */
export const STEP = 1 / 60;
/** A frame longer than this counts as this long: a tab that was hidden does not fast-forward. */
const MAX_FRAME = 0.1;
/** At most this many ticks in one frame. When a frame needs more, the time still owed is dropped. */
const MAX_TICKS = 5;

export interface Stepper {
  /** Adds one frame's time and runs the ticks that are due. Returns how many ran. */
  advance(frameSeconds: number, tick: (dt: number) => void): number;
}

export function createStepper(): Stepper {
  let owed = 0;
  return {
    advance(frameSeconds, tick) {
      owed += Math.min(MAX_FRAME, frameSeconds || 0);
      let n = 0;
      while (owed >= STEP && n < MAX_TICKS) { tick(STEP); owed -= STEP; n++; }
      if (n === MAX_TICKS) owed = 0;
      return n;
    },
  };
}
