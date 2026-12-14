// The driving school: lessons, each a short drive with one thing to do and a bar to pass. They are driven on the test
// tracks (proving.ts) and on the sprints of the stages that are there, on Earth in clear weather by day, in the
// four-wheel-drive car as built, so that a bar means the same for every driver; the assists are the driver's own. A
// lesson is judged from the figures of the run (measure.ts) or from its finish, and nothing here needs a browser.
//
// The lessons, their order and their bars are chosen (2026-12-11, proposed to the user as a first set). Each bar is
// set from what the car does when driven by a rule, in Node (docs/notes/game.md, The driving school).

import { QUARTER_MILE, REST, type Measure } from './measure.ts';
import type { LegDef } from './rally.ts';

export type Goal =
  /** From rest to `to` km/h within so many seconds. */
  | { kind: 'sprint'; to: number; within: number }
  /** From rest over `metres` within so many seconds. */
  | { kind: 'distance'; metres: number; within: number }
  /** To rest with the whole car in the box from `from` to `to` m past the start line, within so many seconds from GO. */
  | { kind: 'box'; from: number; to: number; within: number }
  /** From 100 km/h to rest within so many metres. */
  | { kind: 'stop'; within: number }
  /** To the finish within so many seconds, with no more damage than this. */
  | { kind: 'whole'; within: number; damage: number }
  /** To the finish within the time of the car's pace over the stage (pace.ts) divided by this share. */
  | { kind: 'pace'; share: number };

export interface Lesson {
  id: string; name: string;
  /** What to do, and how. */
  task: string; tip: string;
  /** Where: a test track or a stage's sprint. */
  leg: LegDef;
  goal: Goal;
}

/** The share of the pace that the lessons on stages ask for (chosen: the autopilot at 0.8 of the pace passes each by
 *  a tenth). */
export const PACE_SHARE = 0.7;

/** The box of the lesson that stops in one: m past the start line of the tarmac straight, whose finish line is at
 *  1200 m; 20 m long, its end 20 m short of the line. Chosen. */
export const BOX: readonly [from: number, to: number] = [1160, 1180];

// Until 2026-12-14 the first two were THE START, 0 to 100 km/h in 6 s, and BRAKING, from 100 km/h to rest in 42 m;
// then the user asked for a quarter mile, in km, and for a time to the finish and a stop in a marked place. They keep
// their ids, so that an address that names one still drives it; their passes went with the best times of v19.
export const LESSONS: readonly Lesson[] = [
  { id: 'launch', name: 'THE QUARTER MILE', leg: { course: 'test-strip-tarmac' }, goal: { kind: 'distance', metres: QUARTER_MILE, within: 14.5 },
    task: 'From rest, a quarter mile (0.40 km) in 14.5 seconds.',
    tip: 'Full throttle from the lights, and keep it there: the quarter mile ends at the first arch. With traction control off, hold the wheels at the edge of spinning: a wheel that spins pushes less.' },
  { id: 'braking', name: 'STOP IN THE BOX', leg: { course: 'test-strip-tarmac' }, goal: { kind: 'box', from: BOX[0], to: BOX[1], within: 33 },
    task: 'Down the straight and stop with the whole car in the box before the finish, within 33 seconds.',
    tip: 'Flat out, then brake hard and in a straight line where the car will stop in the box: from 200 km/h it takes some 150 m. Too late and you are past it; too early and the clock runs while you creep up to it.' },
  { id: 'loose', name: 'BRAKING ON GRAVEL', leg: { course: 'test-strip-gravel' }, goal: { kind: 'stop', within: 47 },
    task: 'Reach 100 km/h on gravel, then stop within 47 m.',
    tip: 'Loose ground gives less grip and takes longer to give it. Start the stop earlier than you would on tarmac, and keep the car straight.' },
  { id: 'jumps', name: 'JUMPS', leg: { course: 'test-jumps-gravel' }, goal: { kind: 'whole', within: 75, damage: 0.03 },
    task: 'Over six jumps to the finish in 75 seconds, with the car in one piece.',
    tip: 'Each jump is higher than the last. Lift before the crest, land straight and with the wheels turning at the road\'s speed. Flat out, the last jumps break the car.' },
  { id: 'corners', name: 'CORNERS', leg: { course: 'north-cut', short: true }, goal: { kind: 'pace', share: PACE_SHARE },
    task: 'NORTH CUT\'s sprint within the target time.',
    tip: 'Listen to the calls: the number is the gear to take the corner in. Brake before the corner, turn in, and take the throttle up as the road opens.' },
  { id: 'hairpins', name: 'HAIRPINS', leg: { course: 'switchbacks', short: true }, goal: { kind: 'pace', share: PACE_SHARE },
    task: 'SWITCHBACKS\' sprint within the target time.',
    tip: 'A hairpin is slower than it looks. Brake in a straight line, turn in late, and use the handbrake to bring the tail round where the road is too tight.' },
  { id: 'snow', name: 'SNOW', leg: { course: 'frost-line', short: true }, goal: { kind: 'pace', share: PACE_SHARE },
    task: 'FROST LINE\'s sprint within the target time.',
    tip: 'Everything takes longer on snow. Be early and gentle with the brake and the wheel, and let the car slide a little: the banks will not forgive a late turn.' },
];
export const lessonOf = (id: string): Lesson | undefined => LESSONS.find(l => l.id === id);

/** What a lesson's key in the store of best times is: its best figure is kept there, once it is passed. */
export const lessonKey = (l: Lesson): string => 'school:' + l.id;
/** The bar as a number: seconds, or metres for a stop. `pace` is the time of the car's pace over the stage, s. */
export const barOf = (l: Lesson, pace: number): number => l.goal.kind === 'pace' ? pace / l.goal.share : l.goal.within;
/** A figure of a lesson, written: "5.2 s", "38.9 m", "1:52.4". */
export function figureText(l: Lesson, x: number): string {
  if (l.goal.kind === 'stop') return x.toFixed(1) + ' m';
  if (l.goal.kind === 'sprint' || l.goal.kind === 'distance' || l.goal.kind === 'box') return x.toFixed(1) + ' s';
  const m = Math.floor(x / 60), s = x - m * 60;
  return `${m}:${s < 9.95 ? '0' : ''}${s.toFixed(1)}`;
}

export interface Verdict { passed: boolean; figure: number; text: string }
const verdict = (l: Lesson, figure: number, bar: number, passed: boolean, why = ''): Verdict =>
  ({ passed, figure, text: passed ? `Passed · ${figureText(l, figure)} (the bar is ${figureText(l, bar)})` : `Not yet · ${why || `${figureText(l, figure)}, and the bar is ${figureText(l, bar)}`}` });

/** A figure of the run, as it is measured: the verdict, if the lesson is judged by such a figure and this is it. */
export function judgeMeasure(l: Lesson, m: Measure): Verdict | null {
  const g = l.goal;
  if (g.kind === 'sprint' && m.type === 'sprint' && m.to === g.to) return verdict(l, m.time, g.within, m.time <= g.within);
  if (g.kind === 'stop' && m.type === 'stop') return verdict(l, m.distance, g.within, m.distance <= g.within);
  if (g.kind === 'distance' && m.type === 'distance' && m.metres === g.metres) return verdict(l, m.time, g.within, m.time <= g.within);
  return null;
}
/** A lesson of the box, a tick: the verdict once the car is at rest with all of it in the box, or once its front is
 *  past the box; none while it is short of it. `s` is where its middle is, m past the start line, `half` half its
 *  length, `speed` its speed, m/s, and `time` the race's clock. */
export function judgeBox(l: Lesson, s: number, half: number, speed: number, time: number): Verdict | null {
  const g = l.goal;
  if (g.kind !== 'box') return null;
  if (s + half > g.to) return verdict(l, time, g.within, false, 'past the box: brake sooner');
  if (speed < REST && s - half >= g.from) return verdict(l, time, g.within, time <= g.within);
  return null;
}

/** The run's finish: the verdict, if the lesson is judged there. `time` with its penalties, `damage` the car's, `pace`
 *  the time of the car's pace over the stage. A lesson that is judged by a figure and reached the finish without it
 *  has not been passed. */
export function judgeFinish(l: Lesson, time: number, damage: number, pace: number): Verdict {
  const g = l.goal, bar = barOf(l, pace);
  if (g.kind === 'whole') return damage > g.damage ? verdict(l, time, bar, false, 'the car is too bent: land more gently') : verdict(l, time, bar, time <= bar);
  if (g.kind === 'pace') return verdict(l, time, bar, time <= bar);
  return { passed: false, figure: Infinity, text: g.kind === 'stop' ? 'Not yet · stop from 100 km/h before the finish' : g.kind === 'box' ? 'Not yet · stop in the box, before the finish' : 'Not yet · start from rest, flat out' };
}
