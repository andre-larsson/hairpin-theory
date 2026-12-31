// The driving school: lessons, each a short drive with one thing to do and a bar to pass, in three courses (since
// 2026-12-15, AR of docs/PLAN.md: the user asked on 2026-12-14 for "more variations in type of vehicles/worlds and
// setups, to teach the driver the differences"): the basics, in the four-wheel-drive car on Earth; the cars, tasks of
// the basics in the other four; and the worlds, the electric car on each. They are driven on the test strip and on the
// school's own tracks (proving.ts: SCHOOL_TRACKS), in clear weather by day, in the lesson's car as built (and built for
// its world's gravity), with the assists that the lesson fixes (the three at Standard and no anti-lag, unless it names
// others), so that a bar means the same for every driver: the user asked on 2026-12-14 for the assists to be locked in
// a lesson (AQ of docs/PLAN.md); until then they were the driver's own. A lesson is judged from the figures of the run
// (measure.ts) or from its finish, and nothing here needs a browser.
//
// The lessons, their order, their words and their bars are chosen (2026-12-11, proposed to the user as a first set;
// shorter since 2026-12-14, as the user asked; the cars and the worlds since 2026-12-15). Each bar is set from what the
// car does when driven by a rule, in Node (docs/notes/game.md, The driving school; test/school.test.ts drives each rule
// again).

import { STANDARD, type Assists } from './assists.ts';
import { QUARTER_MILE, REST, STOP_FROM, type Measure } from './measure.ts';
import type { LegDef } from './rally.ts';
import { stopAt, type Stops } from './stops.ts';
import type { Tune } from '../sim/vehicle.ts';
import type { Surface } from '../sim/stage.ts';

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
  | { kind: 'pace'; share: number }
  /** To the finish within so many seconds, with the car's middle on the road all the way: a bend is not to be cut. */
  | { kind: 'road'; within: number };

export interface Lesson {
  id: string; name: string;
  /** What to do, and how. */
  task: string; tip: string;
  /** Where: a test track or one of the school's own (proving.ts: SCHOOL_TRACKS). */
  leg: LegDef;
  goal: Goal;
  /** The car it is driven in, by id (vehicle.ts: CARS), where it is not the four-wheel-drive car. */
  car?: string;
  /** The world it is driven on, by id (environment.ts: WORLDS), where it is not Earth; in clear weather by day. */
  world?: string;
  /** A setting of the setup that the car comes with set badly on purpose, and that the lesson's screen opens for the
   *  driver to change (`start`, in the setup's steps: vehicle.ts, TUNE_STEP; for the wing, the aero kit's setting as
   *  the choice has it: −1 for none, 0 to 1 its wing, choice.ts: KIT_STEPS); the rest is as built. */
  setup?: { key: keyof Tune | 'wing'; start: number };
  /** The assists it is driven with, where they are not the three at Standard and no anti-lag (lessonAssists). */
  assists?: Partial<Assists>;
  /** The lesson it repeats with one thing changed, whose figure its result shows beside its own (comparedWith). */
  versus?: string;
  /** The game's own figure of it, for one judged by a figure: what the rule that its bar was set by does, s (measured
   *  in Node; test/school.test.ts and test/school-courses.test.ts drive each rule again). One on a stage has the time
   *  of the car's pace over it. */
  par?: number;
  /** Raised when the lesson becomes another task, so that a pass of the one before is not taken for it (lessonKey). */
  edition?: number;
  /** The chapter it is a step of (CHAPTERS), by id: the school's list shows the chapter as one row, and its screen
   *  goes through its steps. Every lesson is in one (since 2026-12-21). */
  chapter: string;
  /** Its name among the chapter's steps ("Gravel", "Mars"); the code's "variation". */
  variation: string;
  /** What to guess before it is driven (Quiz). */
  quiz?: Quiz;
  /** The car's stops with the brake held on the lesson's strip, measured (stops.ts: measureStops): the guide on the road
   *  and the quiz's answer read them. */
  stops?: Stops;
}

/** What a question asks about, measured by driving a step's car on its world with the assists it fixes
 *  (measure-probes.ts): `stop`, the road it needs to stop from `kmh` with the brake held, m, from the step's stops;
 *  `sprint`, the time from rest to `kmh` flat out, steered straight, on its own course or the test strip `on`, s
 *  (Infinity where it never gets there); `jump`, how far it flies off its course's `jump`th jump held at `kmh`, m;
 *  `bend`, the highest speed it holds through a bend of 180° of radius `rad` on a level strip `on`, km/h; `press`, what
 *  its aero kit presses it down with at `kmh` as a share of its weight, %. `setting` is the setup's one setting for a
 *  step of the setup, as the question names it, whatever the driver has set (its start where none is given), and `as`
 *  names it after the run, so that a driver who set another reads which it was (the advisor found it missing). */
export type Probe =
  | { kind: 'stop'; kmh: number }
  | { kind: 'sprint'; kmh: number; on?: Surface; setting?: number; as?: string }
  | { kind: 'jump'; jump: number; kmh: number }
  | { kind: 'bend'; rad: number; on: Surface }
  | { kind: 'press'; kmh: number; setting?: number; as?: string };
/** A question before a step of a chapter is driven (a dialog over its screen, menu.ts): a figure of the step's car,
 *  `ask`. The question says a figure to start from, `given` (of this step or another, with what it measures), so that
 *  it can be answered without the steps before it (the user, 2026-12-21: "some of the quiz questions only makes sense if
 *  you played the previous variants, which can be skipped"); the `options` are figures of the kind asked, the one
 *  closest to the one measured the `answer`; `there` names the given figure after the run ("On Earth"), and `why`
 *  says why. `figures` are the two, measured (tools/probes.ts), of the step and of the one given; a stop's are read
 *  from the stops. The tests hold the figure in the question and the answer to them, and them to the car driven. */
export interface Quiz {
  ask: Probe; given: { lesson: string; probe: Probe }; there: string;
  question: string; options: readonly number[]; answer: number; why: string;
  figures?: readonly [number, number];
}
/** A chapter: one task in variations that each change one thing (the ground, the car, the world), shown as one row of the
 *  school's list and one screen that steps through them (since 2026-12-21, as the user asked: a prototype of the school
 *  in chapters, with a quiz and a notebook; docs/notes/game.md, The braking chapter). */
export interface Chapter { id: string; name: string; note: string }

/** The assists that a lesson is driven with: the three at Standard, no anti-lag and Realistic damage, unless it names
 *  others. The bars were measured so. */
export const lessonAssists = (l: Lesson): Assists => ({ abs: STANDARD, tc: STANDARD, steer: STANDARD, antilag: 0, damage: 0, ...l.assists });
/** What the keys that set an aid while driving say in a lesson. */
export const ASSISTS_FIXED = 'A lesson fixes the assists.';

/** The share of the pace that the lessons on stages ask for (chosen: the autopilot at 0.8 of the pace passes each by
 *  a tenth). */
export const PACE_SHARE = 0.7;

/** The box of the lessons that stop in one: m past the start line of the school's straight, whose finish line is at
 *  300 m (proving.ts: SCHOOL_STRIP_KM); 20 m long, its end 30 m short of the line. Chosen; until 2026-12-14 it was at
 *  1160 to 1180 m of the test strip of 1.2 km. */
export const BOX: readonly [from: number, to: number] = [250, 270];

// The cars (2026-12-15): a task of the basics in each of the other four cars, and the snow in all four, whose times go
// beside the four-wheel-drive car's. Each bar is measured as the basics' are (test/school.test.ts). Since 2026-12-21
// each is a step of the chapter of its task, and the electric car's box on tarmac is no longer a lesson (the user chose
// to drop it, as close to its box on gravel in the chapter on braking: ELECTRIC, the box within 12.7 s, 12.03 s by its
// rule; its passes are kept in the store, and not counted).
const CAR_LESSONS: readonly Lesson[] = [
  { id: 'rear-launch', chapter: 'ch-launch', variation: 'Rear-wheel drive', name: 'REAR-WHEEL DRIVE', car: 'classic', assists: { tc: 0 }, leg: { course: 'test-strip-tarmac' }, goal: { kind: 'distance', metres: QUARTER_MILE, within: 15.5 }, versus: 'launch', par: 14.72,
    task: 'The quarter mile again, in the rear-wheel-drive car with no traction control: 0.40 km from rest in 15.5 seconds.',
    tip: 'Flat out, the rear wheels spin and the tail steps out: catch it with the wheel. Squeeze the throttle and feel for the grip, and give it more as the speed rises.' },
  { id: 'front-hairpins', chapter: 'ch-corners', variation: 'Front-wheel drive', name: 'FRONT-WHEEL DRIVE', car: 'front', leg: { course: 'school-hairpins' }, goal: { kind: 'pace', share: PACE_SHARE }, versus: 'hairpins',
    task: 'The four hairpins again, in the front-wheel-drive car, within the target time.',
    tip: 'The front wheels both pull and steer: on the throttle in a hairpin the nose runs wide. Lift to bring it in, and swing the tail with the handbrake.' },
  ...([['classic', 'REAR-WHEEL DRIVE', 'rear-wheel-drive car', 'Rear-wheel drive', 'The rear wheels push: too much throttle and the tail steps out. Be gentle with it out of each corner.'],
    ['front', 'FRONT-WHEEL DRIVE', 'front-wheel-drive car', 'Front-wheel drive', 'The front wheels pull the car through the corners, and the tail follows. Too much throttle and the nose runs wide.'],
    ['electric', 'ELECTRIC', 'electric car', 'Electric car', 'Heavy, and its battery low in the car: it is steady on snow, and its pull comes at once.'],
    ['fan', 'FAN CAR', 'fan car', 'Fan car', 'Its fans press it down whatever its speed: on snow it grips as no other car can.']] as const).map(([car, name, phrase, step, tip]): Lesson => ({
    id: 'snow-' + car, chapter: 'ch-snow', variation: step, name: 'SNOW · ' + name, car, leg: { course: 'school-snow' }, goal: { kind: 'pace', share: PACE_SHARE }, versus: 'snow',
    task: `FROST LINE's first 0.75 km again, in the ${phrase}, within the target time.`, tip })),
];

// The five worlds (2026-12-15), in the electric car, which runs on each: the box on gravel, the jumps and NORTH CUT's
// first kilometre, each measured as the basics' are (and again on 2026-12-17, when its motors and pack were sized for
// each world and the car became 300 kg lighter on the Moon, Mars and Titan and 360 kg heavier on LHS 1140 b: vehicle.ts,
// withDrive; on Mars it then took the jumps flat out in 48.2 s and held to 75 to 90 km/h in 36 to 39 s, and at 60 in
// 47.3 s, where the bar had been 51.5 s; and on 2026-12-20, with the panel that faces the sky and its mass on the Moon
// and Mars, vehicle.ts: withSkyPanel, the box on the Moon in 29.32 s where 29.30 and on Mars 21.03 where 20.98, the
// jumps on Mars held to 80 km/h in 37.63 s where 37.57, and flat out in 49.7 s with 0.054 of damage, too bent, where
// it was too slow with 0.021: flat out fails either way; and on 2026-12-21, with the wing meeting the air at an angle,
// vehicle.ts: Wing, and the third jump 16 m to each side where 12, proving.ts: SCHOOL_JUMPS, the jumps on Earth held
// to 80 km/h in 33.42 s where 33.55, on Mars in 37.70 where 37.63, and flat out on Mars, held straight ahead, in
// 36.5 s with 0.022 of damage, which passes at the edge; the box on Titan in 34.82 where 34.88 and on LHS 1140 b in
// 10.82 where 10.83). The jumps are not on the Moon nor on Titan: there the car does not reach on the
// jumps' track a speed that hurts it, and every speed above 70 km/h (the Moon) or 60 (Titan) crossed
// them in the same time (67.4 s and 73.9 s), so there was nothing to choose (docs/notes/game.md).
// The chapter on braking (2026-12-21): the box on tarmac and on gravel in the four-wheel-drive car, then on gravel in
// the electric car on each of the five worlds. The stops of each, km/h and m: flat out from rest on the lesson's strip to
// the speed, then the brake held to rest, with the lesson's assists (stops.ts: measureStops; written again with
// `node tools/stops.ts`, and held by test/school-chapter.test.ts). Each table ends at the last of these speeds that the
// car reaches within 290 m of the start line.
const TARMAC_STOPS: Stops = [[20, 2], [30, 4.3], [40, 7.1], [45, 8.9], [50, 10.6], [60, 14.8], [70, 19.7], [80, 25.6], [100, 38.6], [120, 54.3], [140, 71.7]];
const GRAVEL_STOPS: Stops = [[20, 2.5], [30, 5.1], [40, 8.9], [45, 10.8], [50, 13.1], [60, 17.2], [70, 23.2], [80, 29.8], [100, 44.3], [120, 60.9], [140, 82.7]];
const BOX_STOPS: Record<string, Stops> = {
  earth: [[20, 2.4], [30, 4.8], [40, 8.2], [45, 10.4], [50, 12.5], [60, 17.8], [70, 23.6], [80, 30.4], [100, 46], [120, 64.5], [140, 85.1], [160, 112]],
  moon: [[20, 12], [30, 26.1], [40, 45.7], [45, 57.6], [50, 71], [60, 102], [70, 142]],
  mars: [[20, 5.7], [30, 12.2], [40, 21], [45, 26.5], [50, 32.4], [60, 46.2], [70, 62.5], [80, 81.1]],
  titan: [[20, 13.2], [30, 26.6], [40, 42.6], [45, 51.1]],
  lhs1140b: [[20, 1.7], [30, 3.3], [40, 5.6], [45, 7], [50, 8.4], [60, 11.9], [70, 16], [80, 20.5], [100, 31.4], [120, 44.4], [140, 59.2], [160, 76]],
};
/** The speed that the quiz and the notebook take a stop from, km/h: one that the car reaches on every world (on Titan
 *  it barely passes 45). */
export const QUIZ_FROM = 40;
/** How much further than the car the guide on the road reaches, m: toward the car (`short`) and past it (`long`),
 *  chosen from the most that a stop with the brake held from where the guide said ended short of it, 2.16 m, and past
 *  it, 0.82 m (both the four-wheel-drive car on gravel, as the loose stuff heaps, on the keys and with a pad; measured
 *  on 2026-12-21 at six braking places and three throttles in each variation, with a pad and the keys). */
export const GUIDE_MARGIN = { short: 2.3, long: 1 } as const;
// The questions of the chapter's steps on the worlds all start from the electric car's stop on Earth, which they say
const ON_EARTH = 'On Earth the electric car stops from 40 km/h on gravel in 8 m with the brake held.';
const STOP: Probe = { kind: 'stop', kmh: QUIZ_FROM };
const FROM_EARTH = { ask: STOP, given: { lesson: 'box-earth', probe: STOP }, there: 'On Earth' } as const;
const BOX_QUIZ: Record<string, Quiz> = {
  earth: { ask: STOP, given: { lesson: 'loose', probe: STOP }, there: 'The four-wheel-drive car',
    question: 'On gravel the four-wheel-drive car stops from 40 km/h in 9 m with the brake held. The electric car is 170 kg heavier. What is its total braking distance from the same speed?', options: [6, 9, 12], answer: 1,
    why: 'More weight presses the tyres down, so they grip harder, but there is more car to stop: the two even out, and a heavier car stops in about the same distance.' },
  moon: { ...FROM_EARTH, question: `${ON_EARTH} The Moon's gravity is a sixth of Earth's. What is the car's total braking distance there, from the same speed?`, options: [8, 16, 46], answer: 2,
    why: 'The tyres grip by the weight that presses them down: with a sixth of the weight they give about a sixth of the grip, so the car needs about six times the road.' },
  mars: { ...FROM_EARTH, question: `${ON_EARTH} Mars's gravity is about two fifths of Earth's. What is the car's total braking distance there, from the same speed?`, options: [8, 21, 50], answer: 1,
    why: 'With about two fifths of the weight on its tyres the car has about two fifths of the grip, so it needs about two and a half times the road.' },
  titan: { ...FROM_EARTH, question: `${ON_EARTH} Titan's gravity is a seventh of Earth's, and its air is four and a half times as dense. What is the car's total braking distance there, from the same speed?`, options: [8, 43, 60], answer: 1,
    why: 'With a seventh of the weight alone it would need some 55 m, but the dense air pushes back on the car and slows it too.' },
  // (not half: LHS 1140 b's land is below freezing, and its loose stuff snow, test/school-chapter.test.ts)
  lhs1140b: { ...FROM_EARTH, question: `${ON_EARTH} LHS 1140 b's gravity is nearly twice Earth's. What is the car's total braking distance there, from the same speed?`, options: [6, 8, 16], answer: 0,
    why: 'Its gravity presses the tyres down nearly twice as hard, so they grip harder and the car needs less road. Not half as much: it is below freezing there, and the loose stuff on the gravel is snow, which grips less.' },
};
// The questions of the other chapters' steps (2026-12-21, as the user asked: "continue with the per-chapter questions"),
// each of a figure measured by driving the step's car (measure-probes.ts; the figures by tools/probes.ts), and its
// options what a reason that leaves something out would give. The answers' places are spread over the three. Kept here
// together, and given to their lessons in LESSONS.
const BEND = (rad: number, on: Surface): Probe => ({ kind: 'bend', rad, on });
const SPRINT = (kmh: number, on?: Surface, setting?: number, as?: string): Probe => ({ kind: 'sprint', kmh, ...(on ? { on } : {}), ...(setting !== undefined ? { setting } : {}), ...(as ? { as } : {}) });
const JUMP3 = (kmh: number): Probe => ({ kind: 'jump', jump: 3, kmh });
const QUIZZES: Record<string, Quiz> = {
  // LAUNCH
  'launch': { ask: SPRINT(100), given: { lesson: 'launch', probe: SPRINT(50) }, there: 'To 50 km/h', figures: [5.03, 1.73],
    question: 'From rest, flat out, the four-wheel-drive car reaches 50 km/h in 1.7 s. How long does it take from rest to 100 km/h?', options: [3.5, 5, 7], answer: 1,
    why: 'The faster the car goes, the more its power is spread over the speed, so the less hard it pulls, and the harder the air pushes back. Twice the speed takes about three times as long.' },
  'rear-launch': { ask: SPRINT(100), given: { lesson: 'launch', probe: SPRINT(100) }, there: 'The four-wheel-drive car', figures: [6.97, 5.03],
    question: 'From rest, flat out, the four-wheel-drive car reaches 100 km/h in 5.0 s. The rear-wheel-drive car is 200 kg lighter and has more power for its weight, but only its rear wheels drive, and it has no traction control. Flat out, steered straight, how long does it take?', options: [4.5, 5, 7], answer: 2,
    why: 'Only two wheels push, and flat out they spin: a spinning tyre pushes less than one that grips. With traction control, which eases the throttle as they start to spin, it takes 6.5 s. Here nothing does it for you: squeeze the throttle and feel for the grip.' },
  // JUMPS
  'jumps': { ask: JUMP3(90), given: { lesson: 'jumps', probe: JUMP3(70) }, there: 'At 70 km/h', figures: [27.6, 16.7],
    question: 'Held at 70 km/h, the four-wheel-drive car flies 17 m off the third jump. How far does it fly held at 90 km/h?', options: [17, 21, 28], answer: 2,
    why: 'The faster the car meets the slope, the faster it is thrown up, so it stays up longer, and it covers more ground while it does: off this jump the flight grows about as the square of the speed, (90 / 70)² = 1.65 times.' },
  'jumps-earth': { ask: JUMP3(90), given: { lesson: 'jumps', probe: JUMP3(90) }, there: 'The four-wheel-drive car', figures: [28.1, 27.6],
    question: 'Held at 90 km/h, the four-wheel-drive car flies 28 m off the third jump. The electric car is 170 kg heavier. How far does it fly at the same speed?', options: [28, 33, 40], answer: 0,
    why: 'Gravity pulls every kilogram down alike, so a heavier car falls just as a lighter one does: at the same speed it flies as far.' },
  'jumps-mars': { ask: JUMP3(70), given: { lesson: 'jumps-earth', probe: JUMP3(70) }, there: 'On Earth', figures: [46.1, 16.7],
    question: 'On Earth, held at 70 km/h, the electric car flies 17 m off the third jump. Mars\'s gravity is about two fifths of Earth\'s. How far does it fly there at the same speed?', options: [17, 27, 46], answer: 2,
    why: 'Gravity pulls it down at two fifths of the rate, so it stays up about two and a half times as long at the same speed: it flies about two and a half times as far. Mars\'s thin air hardly holds it back.' },
  'jumps-lhs1140b': { ask: JUMP3(90), given: { lesson: 'jumps-earth', probe: JUMP3(90) }, there: 'On Earth', figures: [14.6, 28.1],
    question: 'On Earth, held at 90 km/h, the electric car flies 28 m off the third jump. LHS 1140 b\'s gravity is nearly twice Earth\'s. How far does it fly there at the same speed?', options: [15, 20, 28], answer: 0,
    why: 'Nearly twice the gravity pulls it down in about half the time: it flies about half as far.' },
  // CORNERS
  'corners': { ask: BEND(25, 'gravel'), given: { lesson: 'corners', probe: BEND(100, 'gravel') }, there: 'A bend of 100 m', figures: [48, 96],
    question: 'On gravel the four-wheel-drive car can hold up to 96 km/h through a bend of 100 m radius. How fast can it take a bend of 25 m, a quarter of the radius?', options: [24, 48, 96], answer: 1,
    why: 'To turn, the tyres must pull the car towards the bend\'s middle, and the pull it needs grows as the square of its speed over the radius: a quarter of the radius allows half the speed.' },
  'hairpins': { ask: BEND(25, 'tarmac'), given: { lesson: 'corners', probe: BEND(25, 'gravel') }, there: 'On gravel', figures: [55, 48],
    question: 'On gravel the four-wheel-drive car can hold up to 48 km/h through a bend of 25 m. How fast can it take it on tarmac?', options: [48, 55, 63], answer: 1,
    why: 'Tarmac grips about a third better than gravel, whose stones roll under the tyres, and the speed in a bend grows as the square root of the grip: some 15% faster.' },
  'front-hairpins': { ask: BEND(25, 'tarmac'), given: { lesson: 'hairpins', probe: BEND(25, 'tarmac') }, there: 'The four-wheel-drive car', figures: [53, 55],
    question: 'On tarmac the four-wheel-drive car can hold up to 55 km/h through a bend of 25 m. How fast can the front-wheel-drive car take it?', options: [40, 53, 70], answer: 1,
    why: 'At a steady speed the tyres\' grip holds the car in the bend, whichever wheels drive: about the same. Out of a bend its front wheels must steer and pull at once, so ease onto the throttle.' },
  'corners-earth': { ask: BEND(100, 'gravel'), given: { lesson: 'corners', probe: BEND(100, 'gravel') }, there: 'The four-wheel-drive car', figures: [93, 96],
    question: 'On gravel the four-wheel-drive car can hold up to 96 km/h through a bend of 100 m. The electric car is 170 kg heavier. How fast can it take it?', options: [70, 80, 93], answer: 2,
    why: 'As in braking, the weight evens out: more weight presses the tyres down harder, but there is more car to turn. About the same.' },
  'corners-moon': { ask: BEND(100, 'gravel'), given: { lesson: 'corners-earth', probe: BEND(100, 'gravel') }, there: 'On Earth', figures: [37, 93],
    question: 'On Earth the electric car can hold up to 93 km/h through a bend of 100 m on gravel. The Moon\'s gravity is a sixth of Earth\'s. How fast can it take the bend there?', options: [16, 37, 93], answer: 1,
    why: 'A sixth of the weight gives a sixth of the grip, and the speed in a bend goes as the square root of the grip: about two fifths of it. A stop takes six times the road, but a bend is not six times as slow.' },
  'corners-lhs1140b': { ask: BEND(100, 'gravel'), given: { lesson: 'corners-earth', probe: BEND(100, 'gravel') }, there: 'On Earth', figures: [113, 93],
    question: 'On Earth the electric car can hold up to 93 km/h through a bend of 100 m on gravel. LHS 1140 b\'s gravity is nearly twice Earth\'s, and it is below freezing there. How fast can it take the bend?', options: [112, 128, 174], answer: 0,
    why: 'Nearly twice the grip would allow 1.37 times the speed, 128 km/h; but below freezing the loose stuff on the gravel is snow, which grips less: it takes the bend at about 1.2 times.' },
  // SNOW
  'snow': { ask: BEND(100, 'snow'), given: { lesson: 'corners', probe: BEND(100, 'gravel') }, there: 'On gravel', figures: [83, 96],
    question: 'On gravel the four-wheel-drive car can hold up to 96 km/h through a bend of 100 m. How fast can it take it on snow?', options: [48, 83, 96], answer: 1,
    why: 'Packed snow grips about three quarters as well as gravel, and the speed in a bend goes as the square root of the grip: some seven eighths of it.' },
  'snow-classic': { ask: SPRINT(60, 'snow'), given: { lesson: 'snow', probe: SPRINT(60, 'snow') }, there: 'The four-wheel-drive car', figures: [6.4, 3.25],
    question: 'On snow, flat out, the four-wheel-drive car reaches 60 km/h from rest in 3.3 s. Only the rear-wheel-drive car\'s rear wheels drive. How long does it take?', options: [3.3, 6.4, 13], answer: 1,
    why: 'On snow the grip, not the engine, sets how hard a car pulls: two driven wheels of four push with about half of it, so it takes about twice as long.' },
  'snow-front': { ask: SPRINT(60, 'snow'), given: { lesson: 'snow-classic', probe: SPRINT(60, 'snow') }, there: 'The rear-wheel-drive car', figures: [6.67, 6.4],
    question: 'On snow, flat out, the rear-wheel-drive car reaches 60 km/h from rest in 6.4 s. Only the front-wheel-drive car\'s front wheels drive. How long does it take?', options: [6.7, 9.5, 13], answer: 0,
    why: 'Two wheels drive either way, so it takes about as long: on snow the grip of the driven wheels, not the engine, sets the pull.' },
  'snow-electric': { ask: SPRINT(60, 'snow'), given: { lesson: 'snow', probe: SPRINT(60, 'snow') }, there: 'The four-wheel-drive car', figures: [3.12, 3.25],
    question: 'On snow, flat out, the four-wheel-drive car reaches 60 km/h from rest in 3.3 s. The electric car drives all four wheels too, is 170 kg heavier and has more power. How long does it take?', options: [3.1, 4, 5], answer: 0,
    why: 'On snow the grip sets the pull, not the power, and the extra weight presses the tyres down as much as it holds the car back: with all four wheels driving it takes about as long.' },
  'snow-fan': { ask: BEND(100, 'snow'), given: { lesson: 'snow-electric', probe: BEND(100, 'snow') }, there: 'The electric car', figures: [132, 82],
    question: 'On snow the electric car can hold up to 82 km/h through a bend of 100 m. The fan car\'s fans press it down with about 1.4 times its own weight, at any speed. How fast can it take the bend?', options: [82, 100, 130], answer: 2,
    why: 'The fans press its tyres down as weight would, but with no more car to turn: about two and a half times the grip for its mass, and the speed goes as the square root of that, over one and a half times.' },
  // SETUP (each names the setting it asks of, whatever the driver has set)
  'gearing': { ask: SPRINT(200, undefined, 2, 'in the shortest gearing'), given: { lesson: 'gearing', probe: SPRINT(100, undefined, 2) }, there: 'To 100 km/h', figures: [Infinity, 4.98],
    question: 'In its shortest gearing, flat out, the car reaches 100 km/h from rest in 5.0 s, as quickly as in its stock gearing. How long does it take from rest to 200 km/h?', options: [10, 22, Infinity], answer: 2,
    why: 'Short gears pull hard but run out of revs: in the shortest, top gear ends at 193 km/h, so the car never gets there. In its stock gearing it reaches 200 km/h in 22 s.' },
  'wing': { ask: { kind: 'press', kmh: 40, setting: 0.5, as: 'at Medium' }, given: { lesson: 'corners-earth', probe: { kind: 'press', kmh: 40 } }, there: 'On Earth', figures: [41.27, 0.98],
    question: 'On Earth, at 40 km/h, the aero kit at Medium presses the electric car down with about 1% of its weight. On Titan, with the kit at Medium, how much does it press it down with at the same speed?', options: [1, 5, 40], answer: 2,
    why: 'Titan\'s air is four and a half times as dense, so the kit pushes four and a half times as hard; and the car weighs about a ninth of what it does on Earth, as Titan\'s gravity is a seventh of Earth\'s and the car is built 300 kg lighter for it. Together they make its push some forty times the share of the car\'s weight: on Titan the kit matters even at a crawl.' },
};
/** The school's chapters (since 2026-12-21, as the user asked: the first, on braking, as a prototype; then the rest of
 *  the school, each lesson a step of one). Their ids are not lessons' ids, as the menu's cards look a row's id up. */
export const CHAPTERS: readonly Chapter[] = [
  { id: 'ch-launch', name: 'LAUNCH', note: 'From rest down the straight, flat out: in the four-wheel-drive car, then in the rear-wheel-drive car with no traction control. Before each, guess how long the car will take.' },
  { id: 'ch-braking', name: 'BRAKING', note: 'Seven steps: stop in the box on tarmac and on gravel, in two cars, and on all five worlds. Before each, guess how much road the car will need.' },
  { id: 'ch-jumps', name: 'JUMPS', note: 'Over three jumps with the car in one piece: in the four-wheel-drive car, then in the electric car on Earth, Mars and LHS 1140 b. Before each, guess how far the car will fly.' },
  { id: 'ch-corners', name: 'CORNERS', note: 'Corners and hairpins within the target time: in three cars, and in the electric car on Earth, the Moon and LHS 1140 b. Before each, guess how fast the car can take a bend.' },
  { id: 'ch-snow', name: 'SNOW', note: 'FROST LINE on snow in all five cars: which wheels drive, and what presses them down, matter more than on gravel. Before each, guess how the car will grip.' },
  { id: 'ch-setup', name: 'SETUP', note: 'The car comes set badly: set it before you drive. The gearing, then the wing on Titan. Before each, guess what the setting does.' },
];

const WORLD_TABLE = ([
  ['earth', 'EARTH', 'Earth', 13.1, 36, 12.42, 33.42, 'The electric car on Earth, against which the other worlds are measured: from 135 km/h it stops in some 80 m on gravel.',
    'The electric car is heavier than the four-wheel-drive car and lands harder: flat out the jumps break it.', 'The electric car on Earth, against which the other worlds are measured.'],
  ['moon', 'THE MOON', 'the Moon', 31, 0, 29.32, 0, 'A sixth of Earth\'s gravity presses the tyres down, so they push and stop with a sixth of the force: from 60 km/h the car needs some 100 m. Brake early, very early.',
    '', 'A sixth of the grip: the corners are taken at some 0.4 of Earth\'s speed. Brake long before them and turn in gently.'],
  ['mars', 'MARS', 'Mars', 22.2, 40, 21.03, 37.7, 'With 0.38 of Earth\'s gravity the car needs some 80 m to stop from 80 km/h. Brake far sooner than on Earth.',
    'The car flies far here, and turns nose down in the air: flat out it comes down on its nose. Take the crests gently and keep the wheels on the ground.', ''],
  ['titan', 'TITAN', 'Titan', 36.8, 0, 34.82, 0, 'Less gravity than the Moon\'s and air four times as thick as Earth\'s: the car barely passes 45 km/h on the straight, and needs some 45 m to stop from 40.',
    '', ''],
  ['lhs1140b', 'LHS 1140 B', 'LHS 1140 b', 11.5, 35, 10.82, 33.07, 'Nearly twice Earth\'s gravity presses the tyres down: the car pulls harder and stops sooner, from 150 km/h in some 70 m. Brake later than on Earth.',
    'Nearly twice Earth\'s gravity: the car barely leaves the ground, and lands hard. Flat out the jumps break it.', 'Nearly twice the grip: the corners are taken far faster. Brake later and harder.'],
] as const);
// The box on each world, since 2026-12-21 a variation of the chapter on braking (CHAPTERS, below) and no longer of this
// course: its id, task, bar and passes are as they were.
const WORLD_BOXES: readonly Lesson[] = WORLD_TABLE.map(([world, name, place, box, , boxPar, , boxTip]): Lesson => (
  { id: 'box-' + world, chapter: 'ch-braking', variation: world === 'earth' ? 'Electric car' : place === 'the Moon' ? 'The Moon' : place, name: name + ' · THE BOX', car: 'electric', world, leg: { course: 'school-strip-gravel' }, goal: { kind: 'box', from: BOX[0], to: BOX[1], within: box },
    versus: world === 'earth' ? 'loose' : 'box-earth', par: boxPar, quiz: BOX_QUIZ[world], stops: BOX_STOPS[world],
    task: `The box ${world === 'earth' ? 'on gravel ' : ''}on ${place}, in the electric car: stop with the whole car in it before the finish, within ${box.toFixed(1)} seconds.`, tip: boxTip }));
// (since 2026-12-21 the jumps on each world are steps of the chapter on jumps and the corners of the chapter on corners;
// the corners on Mars and Titan, close to the Moon's, are no longer lessons, as the user chose: their passes are kept in
// the store, and not counted)
const WORLD_LESSONS: readonly Lesson[] = WORLD_TABLE.flatMap(([world, name, place, , jumps, , jumpsPar, , jumpsTip, cornersTip]): Lesson[] => [
    ...(jumps ? [{ id: 'jumps-' + world, chapter: 'ch-jumps', variation: world === 'earth' ? 'Electric car' : place, name: name + ' · JUMPS', car: 'electric', world, leg: { course: 'school-jumps-gravel' }, goal: { kind: 'whole', within: jumps, damage: 0.03 },
      versus: world === 'earth' ? 'jumps' : 'jumps-earth', par: jumpsPar,
      task: `The three jumps on ${place}, in the electric car, to the finish in ${jumps} seconds with the car in one piece.`, tip: jumpsTip } as const] : []),
    ...(cornersTip ? [{ id: 'corners-' + world, chapter: 'ch-corners', variation: world === 'earth' ? 'Electric car' : place === 'the Moon' ? 'The Moon' : place, name: name + ' · CORNERS', car: 'electric', world, leg: { course: 'school-corners' }, goal: { kind: 'pace', share: PACE_SHARE },
      versus: world === 'earth' ? 'corners' : 'corners-earth',
      task: `NORTH CUT's first kilometre on ${place}, in the electric car, within the target time.`, tip: cornersTip } as const] : []),
]);

// The setup (2026-12-15, step 3 of AR): the car comes with one setting set badly, which the lesson's screen opens, and
// the bar is passed only with a setting that suits. The gearing is the one setting of the plan's with a gap: in the
// four-wheel-drive car flat out on the 1.2 km straight the shortest gearing tops out at 193 km/h in top gear, and every
// longer one reaches 200 km/h, in 21.9 to 22.4 s. Of the other settings only the aero kit made a gap, on Titan (THE WING,
// below), measured on the task a lesson would use: the ride height and the springs over the jumps (the damage and the
// time of the five settings in no order), the brakes' balance in a stop with no anti-lock at the best pedal (39.6 m at
// every step in the four-wheel-drive car, 43.2 to 46.3 m in the others), and the differentials at the limit on a circle
// on the open ground (0 to 2%) (docs/notes/game.md, The setup).
const SETUP_LESSONS: readonly Lesson[] = [
  { id: 'gearing', chapter: 'ch-setup', variation: 'Gearing', name: 'THE GEARING', setup: { key: 'gearing', start: 2 }, leg: { course: 'test-strip-tarmac' }, goal: { kind: 'sprint', to: 200, within: 24 }, par: 22.21,
    task: 'The car comes with its shortest gearing. Set the gearing here, then from rest to 200 km/h within 24 seconds.',
    tip: 'Short gears pull hard and run out of revs: in the shortest, top gear ends at 193 km/h. A longer gearing gives up a little pull for the speed.' },
  // The wing (2026-12-15, step 4 of AR): Titan's air, four and a half times as dense as Earth's, is where the aero kit makes a gap.
  // The electric car on the school's bend (proving.ts: SCHOOL_BEND), its middle on the road (a bend cut is not taken):
  // with no kit it must slow to about 35 km/h to stay on the road and finishes in 51.0 s at best, where on the inside
  // line, as a 180° bend at the limit takes a time as the square root of its radius, about 2.5% less, 49.7 s; with the
  // kit at Low and Medium it stays on the road flat out, in 46.4 and 45.8 s, and at High held to 40 km/h in 47.0 s. The
  // bar between them (docs/notes/game.md, The setup). (Measured on 2026-12-17 with the car's motors and pack sized for
  // Titan, 300 kg lighter: vehicle.ts, withDrive. Before, 52.3 s with no kit and 48.6 s with it, and the bar 50 s.)
  { id: 'wing', chapter: 'ch-setup', variation: 'The wing', name: 'THE WING', car: 'electric', world: 'titan', setup: { key: 'wing', start: -1 }, leg: { course: 'school-bend-gravel' }, goal: { kind: 'road', within: 49 }, par: 45.8,
    task: 'On Titan the car comes with no aero kit. Set the wing here, then through the bend within 49 seconds, on the road all the way.',
    tip: "Titan's air is four and a half times as dense as Earth's: the wing presses the car onto its tyres as it goes faster. With no kit the car must slow to about 35 km/h to stay on the road through the bend." },
];

// Until 2026-12-14 the first two were THE START, 0 to 100 km/h in 6 s, and BRAKING, from 100 km/h to rest in 42 m;
// then the user asked for a quarter mile, in km, and for a time to the finish and a stop in a marked place. They keep
// their ids, so that an address that names one still drives it; their passes went with the best times of v19. The same
// day the user asked for shorter tracks (AQ of docs/PLAN.md): lessons 2 to 7 became other tasks, in edition 2, whose
// passes are kept apart from those before (lessonKey). Since 2026-12-21 every lesson is a step of a chapter, and the list
// goes by chapter, each's steps in the order they are written here (the basics' first, then the cars', the worlds' and
// the setup's).
const ALL_LESSONS: readonly Lesson[] = [
  { id: 'launch', chapter: 'ch-launch', variation: 'Four-wheel drive', name: 'THE QUARTER MILE', leg: { course: 'test-strip-tarmac' }, goal: { kind: 'distance', metres: QUARTER_MILE, within: 14.5 }, par: 13.39,
    task: 'From rest, a quarter mile (0.40 km) in 14.5 seconds.',
    tip: 'Full throttle from the lights, and keep it there: the quarter mile ends at the first arch.' },
  { id: 'braking', chapter: 'ch-braking', variation: 'Tarmac', stops: TARMAC_STOPS, name: 'STOP IN THE BOX',
    quiz: { ask: { kind: 'stop', kmh: 80 }, given: { lesson: 'braking', probe: STOP }, there: 'From 40 km/h',
      question: 'On tarmac this car stops from 40 km/h in 7 m with the brake held. What is its total braking distance from 80 km/h, twice the speed?', options: [14, 26, 56], answer: 1,
      why: 'The road a stop takes grows with the square of the speed: twice the speed, roughly four times as far.' }, leg: { course: 'school-strip-tarmac' }, goal: { kind: 'box', from: BOX[0], to: BOX[1], within: 13.7 }, par: 12.55, edition: 2,
    task: 'Down the straight and stop with the whole car in the box before the finish, within 13.7 seconds.',
    tip: 'Flat out, then brake hard and in a straight line where the car will stop in the box: from 135 km/h it takes some 70 m. Too late and you are past it; too early and the clock runs while you creep up to it.' },
  { id: 'loose', chapter: 'ch-braking', variation: 'Gravel', stops: GRAVEL_STOPS, name: 'BRAKING ON GRAVEL', leg: { course: 'school-strip-gravel' }, goal: { kind: 'box', from: BOX[0], to: BOX[1], within: 14.1 }, par: 12.92, edition: 2, versus: 'braking',
    quiz: { ask: STOP, given: { lesson: 'braking', probe: STOP }, there: 'On tarmac',
      question: 'On tarmac this car stops from 40 km/h in 7 m with the brake held. What is its total braking distance on gravel, from the same speed?', options: [5, 7, 9], answer: 2,
      why: 'Loose gravel gives the tyres less grip than tarmac, so the car needs about a quarter more road.' },
    task: 'The box again, on gravel: stop with the whole car in it before the finish, within 14.1 seconds.',
    tip: 'Loose ground gives less grip and takes longer to give it: brake sooner than you would on tarmac, and keep the car straight.' },
  // the chapter's other five, which until 2026-12-21 were the course of the worlds' first lessons
  ...WORLD_BOXES,
  { id: 'jumps', chapter: 'ch-jumps', variation: 'Four-wheel drive', name: 'JUMPS', leg: { course: 'school-jumps-gravel' }, goal: { kind: 'whole', within: 35, damage: 0.03 }, par: 30.37, edition: 2,
    task: 'Over three jumps to the finish in 35 seconds, with the car in one piece.',
    tip: 'Each jump is higher than the last. Lift before the crest, land straight and with the wheels turning at the road\'s speed. Flat out, the last jump breaks the car.' },
  { id: 'corners', chapter: 'ch-corners', variation: 'North Cut', name: 'CORNERS', leg: { course: 'school-corners' }, goal: { kind: 'pace', share: PACE_SHARE }, edition: 2,
    task: 'NORTH CUT\'s first kilometre, six corners, within the target time.',
    tip: 'Listen to the calls: the number is the gear to take the corner in. Brake before the corner, turn in, and take the throttle up as the road opens.' },
  { id: 'hairpins', chapter: 'ch-corners', variation: 'Hairpins', name: 'HAIRPINS', leg: { course: 'school-hairpins' }, goal: { kind: 'pace', share: PACE_SHARE }, edition: 2,
    task: 'Four hairpins up a slope, within the target time.',
    tip: 'A hairpin is slower than it looks. Brake in a straight line, turn in late, and use the handbrake to bring the tail round where the road is too tight.' },
  { id: 'snow', chapter: 'ch-snow', variation: 'Four-wheel drive', name: 'SNOW', leg: { course: 'school-snow' }, goal: { kind: 'pace', share: PACE_SHARE }, edition: 2,
    task: 'FROST LINE\'s first 0.75 km, six corners on snow, within the target time.',
    tip: 'Everything takes longer on snow. Be early and gentle with the brake and the wheel, and let the car slide a little: the banks will not forgive a late turn.' },
  ...CAR_LESSONS, ...WORLD_LESSONS, ...SETUP_LESSONS,
];
export const LESSONS: readonly Lesson[] = CHAPTERS.flatMap(c => ALL_LESSONS.filter(l => l.chapter === c.id)).map(l => {
  const q = QUIZZES[l.id];
  return q && !l.quiz ? { ...l, quiz: q } : l;
});
export const lessonOf = (id: string): Lesson | undefined => LESSONS.find(l => l.id === id);
/** The lessons whose figures a lesson's result shows beside its own (step 2 of AR): the one it repeats with one thing
 *  changed, and the others that repeat that one on the same track and world (the snow in four cars), in the list's
 *  order. */
export function comparedWith(l: Lesson): Lesson[] {
  const v = l.versus ? lessonOf(l.versus) : undefined;
  return v ? [v, ...LESSONS.filter(x => x !== l && x.versus === l.versus && x.leg.course === l.leg.course && x.world === l.world)] : [];
}
/** The game's own figure of a lesson, s: for one on a stage the time of its car's pace over it, `pace`; for one judged
 *  by a figure, its rule's (`par`). */
export const gameFigure = (l: Lesson, pace: number): number | null => l.goal.kind === 'pace' ? pace : l.par ?? null;
/** The lesson after this one: its chapter's next step, or the next chapter's first; none after the last. */
export const lessonAfter = (l: Lesson): Lesson | undefined => LESSONS[LESSONS.indexOf(l) + 1];

/** A lesson's chapter (every lesson's is one of CHAPTERS: test/school.test.ts). */
export const chapterOf = (l: Lesson): Chapter => CHAPTERS.find(c => c.id === l.chapter)!;
/** What a step shows of the physics while it is driven (since 2026-12-21, as the user asked for "the chapters physics
 *  visuals"): braking's stopping guide on the road (stops.ts), and in the HUD the launch's wheelspin, the jumps'
 *  landing, the grip that each end of the car uses in the corners and on snow, and in the setup the gear's top speed and
 *  the air's push (src/ui/look.ts). Fixed by the step and always on: until 2026-12-31 it was on a switch, when the user
 *  asked to "remove choices affecting driving for lessons". */
export type LookKind = 'guide' | 'spin' | 'landing' | 'grip' | 'gear' | 'push';
export function lookOf(l: Lesson): LookKind {
  switch (l.chapter) {
    case 'ch-braking': return 'guide';
    case 'ch-launch': return 'spin';
    case 'ch-jumps': return 'landing';
    case 'ch-setup': return l.setup?.key === 'wing' ? 'push' : 'gear';
    default: return 'grip';
  }
}
/** Each look's name, and what it shows, in words: on a step's card, before it is driven. */
export const LOOKS: Record<LookKind, { name: string; note: string }> = {
  guide: { name: 'Stopping guide', note: 'White bars on the road ahead show where the car would stop if you braked fully now. Once you brake, they stay where they said.' },
  spin: { name: 'Wheelspin', note: 'A bar of how much the driven wheels spin. Past its line they spin faster than grips best, and push the car less.' },
  landing: { name: 'Landing', note: 'After each jump: how far the car flew, how long it was in the air, and how fast it came down.' },
  grip: { name: 'Grip circle', note: 'Two dots, the front and the rear: how much of its tyres\' grip each end uses, and which way. On the ring it has no more to give.' },
  gear: { name: 'Gears', note: 'The gear the car is in, and the speed at which that gear runs out of revs.' },
  push: { name: 'Downforce', note: 'How hard the air presses the car down onto its tyres, as a share of its weight.' },
};
/** A chapter's variations, in their order. */
export const variationsOf = (c: Chapter): Lesson[] => LESSONS.filter(l => l.chapter === c.id);
/** How far the car stops from `kmh` with the brake held in a lesson, m, from its measured stops; null where it has none. */
export const stopFrom = (l: Lesson, kmh = QUIZ_FROM): number | null => l.stops ? stopAt(l.stops, kmh / 3.6) : null;
/** A question's option as the dialog and the result say it: "26 m", "5 s", "Never", "48 km/h", "40% of its weight". */
export function optionText(q: Quiz, x: number): string {
  switch (q.ask.kind) {
    case 'stop': case 'jump': return `${x} m`;
    case 'sprint': return Number.isFinite(x) ? `${x} s` : 'Never';
    case 'bend': return `${x} km/h`;
    case 'press': return `${x}% of its weight`;
  }
}
/** What a probe measures, as a name: "the stop from 80 km/h, brake held", "a bend of 25 m on gravel". */
export function probeName(p: Probe): string {
  switch (p.kind) {
    case 'stop': return `the stop from ${p.kmh} km/h, brake held`;
    case 'sprint': return `from rest to ${p.kmh} km/h, flat out${p.as ? `, ${p.as}` : ''}`;
    case 'jump': return `the ${['first', 'second', 'third'][p.jump - 1] ?? `${p.jump}th`} jump at ${p.kmh} km/h`;
    case 'bend': return `a bend of ${p.rad} m on ${p.on}`;
    case 'press': return `the kit's push at ${p.kmh} km/h${p.as ? `, ${p.as}` : ''}`;
  }
}
/** A probe's figure, written: "25.6 m", "5.0 s", "never", "up to 48 km/h", "41.3% of its weight". */
export function probeValue(p: Probe, x: number): string {
  switch (p.kind) {
    case 'stop': case 'jump': return `${x.toFixed(1)} m`;
    case 'sprint': return Number.isFinite(x) ? `${x.toFixed(1)} s` : 'never';
    case 'bend': return `up to ${x} km/h`;
    case 'press': return `${x.toFixed(1)}% of its weight`;
  }
}
/** A question's two figures, measured: of the step, and of the one the question gives; null where there are none. */
export function quizFigures(l: Lesson): readonly [number, number] | null {
  const q = l.quiz, other = q ? lessonOf(q.given.lesson) : undefined;
  if (!q || !other) return null;
  if (q.ask.kind === 'stop' && q.given.probe.kind === 'stop') {
    const here = stopFrom(l, q.ask.kmh), there = stopFrom(other, q.given.probe.kmh);
    return here !== null && there !== null ? [here, there] : null;
  }
  return q.figures ?? null;
}
const capital = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
/** A question after the run, as the result shows it (since 2026-12-31 a part of its own with the question said again: the
 *  user "did not see any clear feedback on my initial quiz answer", which was the first of the card's lines): whether
 *  the guess was `right`, `wrong` or `none` (skipped, or never asked), a heading that says so, the question, its options
 *  with the guess and the answer marked, and `lines`: the figure asked of and the one the question gave, and why. */
export interface Answer { guess: 'right' | 'wrong' | 'none'; title: string; question: string; options: { text: string; mark: 'right' | 'wrong' | ''; note: string }[]; lines: string[] }
/** The answer to a lesson's question, for the guess `pick` (an option's place; −1 for none); null for one with none. */
export function quizAnswer(l: Lesson, pick: number): Answer | null {
  const q = l.quiz, f = quizFigures(l);
  if (!q) return null;
  const guess = q.options[pick] === undefined ? 'none' : pick === q.answer ? 'right' : 'wrong';
  return {
    guess, title: guess === 'none' ? 'You made no guess' : `Your guess: ${guess}`, question: q.question,
    options: q.options.map((x, i) => ({
      text: optionText(q, x), mark: i === q.answer ? 'right' : i === pick ? 'wrong' : '',
      note: i === q.answer ? guess === 'right' ? 'Your guess: right' : Number.isFinite(x) ? 'The closest' : 'The answer' : i === pick ? 'Your guess' : '',
    })),
    lines: [...(f ? [`${capital(probeName(q.ask))}: ${probeValue(q.ask, f[0])}. ${q.there}: ${probeValue(q.given.probe, f[1])}.`] : []), q.why],
  };
}

/** What a lesson's key in the store of best times is: its best figure is kept there, once it is passed. */
export const lessonKey = (l: Lesson): string => 'school:' + l.id + (l.edition ? '@' + l.edition : '');
/** The bar as a number: seconds, or metres for a stop. `pace` is the time of the car's pace over the stage, s. */
export const barOf = (l: Lesson, pace: number): number => l.goal.kind === 'pace' ? pace / l.goal.share : l.goal.within;
/** A figure of a lesson, written: "5.2 s", "38.9 m", "1:52.4". */
export function figureText(l: Lesson, x: number): string {
  if (l.goal.kind === 'stop') return x.toFixed(1) + ' m';
  if (l.goal.kind === 'sprint' || l.goal.kind === 'distance' || l.goal.kind === 'box' || l.goal.kind === 'road') return x.toFixed(1) + ' s';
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
  if (g.kind === 'stop' && m.type === 'stop' && m.from === STOP_FROM) return verdict(l, m.distance, g.within, m.distance <= g.within);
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

/** A lesson that keeps to the road, a tick: the verdict once the car's middle is more than the road's half-width `hw`
 *  from the road's middle (`d`, m); none while it is on the road. */
export function judgeRoad(l: Lesson, d: number, hw: number, time: number): Verdict | null {
  const g = l.goal;
  return g.kind === 'road' && Math.abs(d) > hw ? verdict(l, time, g.within, false, 'off the road: keep the car on it through the bend') : null;
}

/** The run's finish: the verdict, if the lesson is judged there. `time` with its penalties, `damage` the car's, `bar`
 *  the lesson's bar (`barOf`: on a stage, from the time of the car's pace over it), the one its card shows. A lesson
 *  that is judged by a figure and reached the finish without it has not been passed. (Until 2026-12-21 it took the
 *  pace and made the bar of it, where the page gave it the bar: a lesson on a stage passed in the browser within the
 *  pace over 0.49, where its card said 0.7, some 43% slower; the advisor found it.) */
export function judgeFinish(l: Lesson, time: number, damage: number, bar: number): Verdict {
  const g = l.goal;
  if (g.kind === 'whole') return damage > g.damage ? verdict(l, time, bar, false, 'the car is too bent: land more gently') : verdict(l, time, bar, time <= bar);
  if (g.kind === 'pace' || g.kind === 'road') return verdict(l, time, bar, time <= bar);
  return { passed: false, figure: Infinity, text: g.kind === 'stop' ? 'Not yet · stop from 100 km/h before the finish' : g.kind === 'box' ? 'Not yet · stop in the box, before the finish' : g.kind === 'sprint' ? `Not yet · the car never reached ${g.to} km/h` : 'Not yet · start from rest, flat out' };
}
