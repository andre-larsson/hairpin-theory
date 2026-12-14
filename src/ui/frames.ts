// The frame meter, for testing (the testing mode, T or ?debug, and ?fps alone): how many frames a second the page
// runs, how long a frame is on average and at its longest, how long the page's own work in a frame takes (the frame
// loop, the step and the drawing as the processor sends it to the graphics card, which may still be drawing after),
// and how many of the frames were drawn (no picture is drawn when nothing moves: picture-and-sound.md). As numbers
// only: the page writes the text (src/main.ts).
//
// The screen's refresh caps the frames a second (60 on most screens, 144 on some): a page with time to spare runs
// at the refresh, and the work in a frame against the frame's length says how much is spare.

/** What the meter shows, over the last window. */
export interface FrameStats {
  /** Frames a second. */
  fps: number;
  /** A frame's length from one to the next, ms: on average, and the longest. */
  mean: number; worst: number;
  /** The page's own work in a frame, ms: on average, and the longest. */
  work: number; workWorst: number;
  /** Frames drawn a second. */
  drawn: number;
}

/** The meter takes its figures over this long a window, ms, and shows each until the next. */
export const FRAME_WINDOW = 500;
/** A frame that comes this long after the last, ms, or longer, comes after a pause in which the page did not run (a
 *  tab in the background): the window starts again from it. */
export const FRAME_GAP = 1000;

export interface FrameMeter {
  /** A frame that began at `now` (the frame's time, ms), in which the page worked `work` ms, and drew a picture or not. */
  frame(now: number, work: number, drew: boolean): void;
  /** The figures of the last whole window, or null before the first. */
  stats(): FrameStats | null;
}

export function createFrameMeter(): FrameMeter {
  let last = NaN, start = NaN, frames = 0, worst = 0, work = 0, workWorst = 0, drawn = 0, shown: FrameStats | null = null;
  const restart = (now: number): void => { start = now; frames = 0; worst = 0; work = 0; workWorst = 0; drawn = 0; };
  return {
    frame(now, w, drew) {
      const gap = now - last;
      last = now;
      // the first frame, or one after a pause: the window starts here, and this frame's length is not known
      if (!(gap < FRAME_GAP)) { restart(now); return; }
      frames++; worst = Math.max(worst, gap); work += w; workWorst = Math.max(workWorst, w); if (drew) drawn++;
      const span = now - start;
      if (span >= FRAME_WINDOW) {
        shown = { fps: frames * 1000 / span, mean: span / frames, worst, work: work / frames, workWorst, drawn: drawn * 1000 / span };
        restart(now);
      }
    },
    stats: () => shown,
  };
}

/** The meter in words: "60 FPS · 16.7 ms, at most 18.0 · work 3.2 ms, at most 5.1 · drawn 60". */
export function frameText(s: FrameStats | null): string {
  if (!s) return '… FPS';
  return `${Math.round(s.fps)} FPS · ${s.mean.toFixed(1)} ms, at most ${s.worst.toFixed(1)} · work ${s.work.toFixed(1)} ms, at most ${s.workWorst.toFixed(1)} · drawn ${Math.round(s.drawn)}`;
}
