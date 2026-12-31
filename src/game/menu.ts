// The menu as data: which screen is open, the row the keys are on, the choice it holds and what the driver means by the
// setup; what a screen shows (its rows, the card beside them, the line at its foot and its keys); and what a key does to
// it. The page (src/main.ts) hands it what it cannot know: today's date, whether a run is in progress behind it, the
// best times and the stages' routes; src/ui/menu.ts draws a screen. Nothing here needs a browser.
//
//   home    where the menu opens with nothing behind it: tiles, each a thing to drive (the choice as it is, the stage
//           of the day, a rally, any stage, the driving school), and under them the options and the lab
//   pause   where it opens over a run: go on, start the stage again, what is driven (the hub, to start again with
//           another car or stage), the assists, the options, and the home
//   hub     what is driven, before it is: the choice, a row for each part of it, and START
//   options the cameras' field of view and shake and the gamepad's rumble, which are the page's and not the choice's
//           (prefs.ts)
//   event   a time trial, a rally, or the stage of the day
//   map     the worlds on a chart (atlas.ts), and a world of the driver's own off it
//   custom  that world: the world it is based on, and its gravity, its air and its temperature
//   stage   the shelves of stages (since 2026-12-18): those made for this world, those under a dome, those made for
//           other worlds, a stage of the driver's own and the test tracks; in a rally, its stages, to read
//   shelf   the stages on one shelf
//   own     a stage of the driver's own (own.ts)
//   car     the five cars
//   assists the driver's aids, each at its level (assists.ts): the page's, as the camera's settings are
//   lab     parts of the physics on a switch, for testing (lab.ts): part of the choice
//   setup   the preset, the car set up for the world, the rear wing, the driver's setup and the build
//
// In a list to choose one from (event, map, shelf, car), moving to a row chooses what it holds, so that the card and
// the picture follow; Enter keeps it and goes back, and Esc puts back what was chosen when the screen opened. What
// cannot be chosen can be moved to, to read why, and chooses nothing. On a screen where the driver sets things (custom,
// own, setup), each change is made as the keys make it, and Enter and Esc go back. From the custom world and a stage of
// the driver's own, Enter goes on back to the hub, so that what was set there is kept (on the map or the stages, Enter
// on it would open it again); Esc goes back one screen. Each screen goes back to the one it was opened from, on the row
// that opened it (the assists and the options open from two places). At the top, the pause while a run is in progress
// and the home otherwise, Esc is Resume on the pause and does nothing on the home (AS of docs/PLAN.md). On the home the keys move over the tiles and choose nothing: a tile's choice is made by
// Enter, so that the picture behind is not built again for each tile passed.

import { EARTH, WORLDS, ownWorld, type Environment } from '../sim/environment.ts';
import { stageWind } from '../sim/wind.ts';
import { DOME_FLOOR, type Land } from '../sim/land.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, SPRINT, cornerScale, sprintOf, sprintable, type StageDef } from '../sim/stage.ts';
import { DRIVE_STEPS, FAN_FORCES, KIT_BUILT, TUNE_KEYS, TUNE_MOST, VEHICLES, fanPress, setUpFor, withBuild, withDrive, withKit, withSkyPanel, withTune, type Tune, type Vehicle } from '../sim/vehicle.ts';
import { landStage } from '../sim/world.ts';
import { ATLAS, CUSTOM, atlasStep, worldAbout, worldFacts } from './atlas.ts';
import {
  NO_OXYGEN, TOO_LIGHT, buildOf, buildsOf, celsius, fansIn, fansMost, spanOf, planetRows, planetWhy, presetOf, rallyKeyOf, recommendationOf, recommendedChoice, resolve, rowsOf,
  stepRow, trackIn, trackRows, trackWhy, tuneOf, tuneRows, tuneWhy, type Choice, type Item, type Preset, type Row, type Run,
  FIRST_CHOICE, KIT_STEPS, firstCourse, inLab, legLine, legMore, onWorld, ownCourses, rallyRuns, practises, resolveLesson, sprints, tuneRowOf,
} from './choice.ts';
import { dayStage } from './daily.ts';
import { DAMAGE_NAMES, DAMAGE_NOTE, ANTILAG_NOTE, ASSIST_KEYS, ASSIST_LABELS, ASSIST_LEVELS, ASSIST_NOTES, ASSIST_STEPS, STANDARD, assistText, type AssistKey } from './assists.ts';
import { LAB_KEYS, LAB_LABELS, LAB_NOTES, labOf, labToggle, labWords } from './lab.ts';
import { TEST_GROUNDS, TEST_KINDS, TEST_NOTES, testStage, type TestKind } from './proving.ts';
import { ADAPT_STEPS, CALL_STEPS, DEFAULT_PREFS, DUCK_STEPS, FOV_STEPS, LEVEL_STEPS, RUMBLE_STEPS, SHAKE_STEPS, adaptName, callsName, fovName, shakeName, type Prefs } from './prefs.ts';
import { FIRST_TRACK } from './own.ts';
import { EVENTS, PORTAL_TRACKS, RALLIES, courseById, worldsOf, type PathStep, type RallyDef } from './rally.ts';
import { CHAPTERS, LESSONS, QUIZ_FROM, barOf, chapterOf, comparedWith, figureText, gameFigure, lessonAfter, lessonAssists, lessonOf, LOOKS, lookOf, optionText, probeName, quizAnswer, stopFrom, variationsOf, type Answer, type Lesson } from './school.ts';
import { TRACE_STEP, type Page, type SpeedChart } from './notebook.ts';
import { RIVALS } from './rivals.ts';
import { PORTAL_CAR } from './recommend.ts';
import type { Standing } from './race.ts';
import type { Route } from './route.ts';
import { legTimes, portalTrack } from './portals.ts';
import { carFigures, flatOutFor, powerOf, previewTable, valueText } from './preview.ts';

export type ScreenId = 'home' | 'first' | 'pause' | 'result' | 'options' | 'hub' | 'event' | 'map' | 'custom' | 'stage' | 'shelf' | 'own' | 'car' | 'setup' | 'assists' | 'lab' | 'school' | 'chapter' | 'lesson' | 'notebook' | 'quiz';
/** A shelf of the stages (since 2026-12-18, as the user asked: "submenus for test tracks, world-specific track, dome
 *  tracks, custom etc instead of showing all tracks at once"): those made for the world chosen, those under a dome,
 *  those made for other worlds, a stage of the driver's own, and the test tracks. */
export type Shelf = 'here' | 'dome' | 'away' | 'own' | 'test';
export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'enter' | 'back';
/** What the page must do after a key: drive the choice, go on with the run that is paused behind the menu, go back to
 *  that run as it was (paused, or on a rally's screen), start its stage again, or nothing. */
export type MenuAct = 'none' | 'drive' | 'resume' | 'back' | 'lesson' | 'restart' | 'replay';

/** The driver's own rear wing and setup, kept while a preset is chosen, so that it can be chosen again. */
export type OwnSetup = Pick<Choice, 'wing' | keyof Tune | 'antilag' | 'fans' | 'drive' | 'builtFor'>;
/** The world of the driver's own: the world it is based on, and its gravity, air and temperature as the choice has them. */
export type Custom = Pick<Choice, 'world' | 'gravity' | 'air' | 'temperature'>;
/** The stage of a time trial, kept while a rally or the stage of the day is chosen. */
export type Trial = Pick<Choice, 'stage' | 'land' | 'track' | 'reverse'>;
/** What Esc puts back. */
export interface Kept { choice: Choice; preset: Preset; own: OwnSetup | null; custom: Custom; trial: Trial }
/** A screen that another was opened from, and what was chosen then. */
export interface Opened extends Kept { screen: ScreenId; focus: string }
export interface MenuState extends Kept {
  screen: ScreenId;
  /** What the driver sets for the page (prefs.ts): not part of the choice, and not put back by Esc. The page keeps it
   *  when it changes. */
  prefs: Prefs;
  /** The row the keys are on, by its id. */
  focus: string;
  /** What was kept when each screen on the way here opened, and the screen and the row it was opened from: the first
   *  screen's child first. */
  opened: Opened[];
  /** The one setting that a lesson of the setup opens, as the driver has set it on the lesson's screen (school.ts:
   *  Lesson.setup); none, the lesson's start. Not part of the choice: a lesson's car is its own. */
  setting?: number;
  /** The shelf of stages open: the shelf screen's. */
  shelf?: Shelf;
  /** The lesson that a lesson's screen, and the question before one, tells of, by id. */
  lesson?: string;
}

/** What the menu is handed. */
/** A time trial's run that reached its finish, as the page knows it: the time with its penalties in it, the times at
 *  the splits, the best time as it was before this run (the store holds this run's once it is the best), whether
 *  this run is the best now, a line where it is not kept or the best was set otherwise, the rivals' places, and how
 *  the page writes a time and a difference. */
export interface Finish {
  time: number; penalty: number; splits: readonly number[];
  was: { time: number; splits: readonly number[] } | null;
  fresh: boolean; note: string; standings: readonly Standing[];
  /** On a portal track, the world of each of its stages: the splits are the times at the portals. */
  worlds?: readonly string[];
  clock(seconds: number): string; delta(seconds: number): string;
}
export interface MenuContext {
  /** The run behind the menu is at its result: the result screen's. */
  finish?: Finish | null;
  /** The rally under way behind the menu, as a path (rally.ts: rallyPath): the pause's. */
  path?: PathStep[];
  /** The lesson behind the menu was judged: its id, whether it passed, and the verdict in words (school.ts). */
  verdict?: { lesson: string; passed: boolean; text: string; /** This run's figure (Infinity where it has none). */ figure?: number;
    /** In a chapter's step: the answer to its quiz chosen before the run (none, or −1: skipped), the stop from the quiz's
     *  speed with the brake held in this run, m, and the car's speed along the strip, km/h, every TRACE_STEP m. */
    guess?: number; stop?: number; trace?: readonly number[] } | null;
  /** Today, YYYY-MM-DD, in UTC: the stage of the day's. */
  today: string;
  /** A run is in progress behind the menu: the driver started it and it has not reached its result, or a rally is
   *  under way. */
  running: boolean;
  /** A lesson of the driving school is the run behind the menu: its pause has no Assists row, as a lesson fixes them
   *  (school.ts: lessonAssists). */
  taught?: boolean;
  /** The choice of the run behind the menu, which the pause has: the one Back goes up to from a home that a row went to
   *  one way. Without it, the home's own choice. */
  runChoice?: Choice;
  /** Why the run behind the menu cannot start its stage again (a rally's stage is driven once), or '' where it can. */
  norestart?: string;
  /** The run behind the menu is practice (choice.ts: practises; not a lesson's, whose choice is the driver's as it
   *  was): the pause has its setup, which the run takes as it goes on. */
  retune?: boolean;
  /** In the lab (choice.ts: inLab), what was measured of each way the car was, as the pause's card shows it
   *  (figures.ts: labTable). */
  figures?: Card['table'];
  /** The best time kept under a key (best.ts), written as the page writes times, or ''. */
  best(key: string): string;
  /** The assists that the best time under a key was set with ("Standard", "TC Off · Anti-lag"), or '' where that
   *  is not known. */
  bestAids?(key: string): string;
  /** The route of a course on a land (route.ts), or null where there is none to show. */
  route(def: StageDef, land: Land): Route | null;
  /** The driving school (school.ts): a lesson's best figure once it is passed, or null; and its bar. Without them
   *  no lesson counts as passed, and the bars of the lessons on stages are not said as times. */
  figure?(lesson: Lesson): number | null;
  /** Whether a lesson is passed: with a best figure, or by a pass kept with none (notebook.ts: Page.passed). Without it,
   *  a lesson is passed where it has a figure. */
  passed?(lesson: Lesson): boolean;
  bar?(lesson: Lesson): number;
  /** The driving school's notebook (notebook.ts): a lesson's page, by its id. */
  notebook?(lesson: string): Page;
}

/** A gauge of steps: how many, the one that is set (−1: none of them), and the car as built; a slider, for a setting
 *  of many steps, is drawn as a track with a mark on it, and a press on it, or a drag, sets it (slideMenu). */
export interface Gauge { steps: number; at: number; built: number; slider?: boolean }
export interface MenuRow {
  id: string; label: string; value: string;
  /** ← → step it. */
  steps: boolean;
  gauge: Gauge | null;
  /** The heading of the group that begins with it, or ''. */
  group: string;
  /** Why it cannot be chosen, or ''. */
  off: string;
  /** It is what is chosen now, in a list to choose one from. */
  current: boolean;
  /** The screen's main action: START, DONE. */
  action: boolean;
  /** On a screen of tiles: a line under the value, and a figure in the tile's corner (a best time). */
  detail: string; tag: string;
  /** On a screen of tiles: a tile as wide as the list, one of two side by side, or a small one at the foot. */
  size: '' | 'wide' | 'tile' | 'small';
  /** On a stage's tile: its route from above (route.ts), as the tile drives it, or none. Since 2026-12-17 in place of a
   *  picture of the stage: the stage itself is drawn behind the menu as the keys come to its tile. */
  route?: Route;
}
/** A thing that the card says: "Gravity", "3.71 m/s²", and for a bar, its share of the largest, 0 to 1. */
export interface Fact { label: string; value: string; share?: number }
export interface Card {
  title: string; sub: string;
  route: Route | null;
  facts: Fact[];
  lines: string[];
  /** A table, a row of cells each, with the driver's row marked; a row of one cell is a heading, and a row with `head`
   *  names the columns. */
  table: { cells: string[]; mark: boolean; head?: boolean }[];
  note: string;
  /** Speeds along a lesson's strip, to draw (a chapter's result); none where there is nothing to draw. */
  chart?: SpeedChart | null;
  /** On a lesson's result, its question with the guess and the answer (school.ts: quizAnswer), over the rest. */
  answer?: Answer | null;
}
/** A key and what it does here; "Enter/Esc" is two keys that do the same. */
export interface KeyHint { key: string; does: string }
export interface Screen {
  id: string; title: string;
  /** A line under the title: the hub's. */
  sub: string;
  rows: MenuRow[];
  /** The row the keys are on. */
  focus: number;
  /** The rows are tiles (their `size`), and the keys move over them in two directions. */
  tiles: boolean;
  /** What is focused; with no title, there is no card. */
  card: Card;
  /** The chart of the worlds, on the map: the body the keys are on, the one chosen, and what the custom world is. */
  chart: { focus: string; chosen: string; custom: string } | null;
  /** The whole choice, in one line, and this screen's keys. */
  footer: string; keys: KeyHint[];
  /** Whether Esc goes anywhere. */
  back: boolean;
  /** A rally as a path, over the screen's rows: its stages, services and finish, with where it is; or none. */
  path: PathStep[];
  /** The card has more to read than most (a rally's stages, what a world is) and is drawn wider. */
  wide: boolean;
  /** The card's button is for every pointer (the chart, where a click on a body only goes to it); else it is for a
   *  finger, whose first tap on a row only goes to it. */
  pointed: boolean;
  /** A button on the card that does what Enter does, in words ("Choose Mars"): where a pointer has no other clear
   *  way to keep what is shown; else ''. */
  confirm: string;
  /** Beside the rows, whatever row the keys are on: the setup's preview, the car's figures as set and how far each is
   *  from stock (preview.ts), on the setup's screen and a lesson of the setup's; or none. */
  preview: Pick<Card, 'title' | 'sub' | 'table'> | null;
  /** A dialog over the screen, which then cannot be reached: the question before a step of the driving school is driven
   *  (since 2026-12-21, as the user asked: "I want the quiz question to appear as a new window/modal shown to the
   *  player, not as part of the menu settings"). The screen beneath is the step's, as it was; the keys, a click and the
   *  pointer go to the dialog's rows, and `focus` is the one of them that the keys are on. */
  dialog: { /** The id of the screen beneath, which keeps its look. */ over: string; title: string; text: string; note: string; rows: MenuRow[]; focus: number } | null;
}
export interface MenuResult { state: MenuState; act: MenuAct; /** With 'lesson': the lesson of the driving school to drive, the one setting it opens, and the guess of its quiz. */ lesson?: string; setting?: number; guess?: number }

// ---- what a choice is ----

/** "the Moon", "Mars". */
export const the = (w: Environment): string => w.id === 'moon' ? 'the Moon' : w.name;
/** The world a choice runs on, in a sentence: "the Moon", or "this world" for a world of the driver's own. */
const placeOf = (r: Run): string => r.world === r.home ? the(r.home) : 'this world';
/** Whether a custom world is another than the world it is based on: more or less air on a world with none is not. */
const changed = (c: Custom): boolean => !!c.gravity || !!c.temperature || c.air !== 1 && (WORLDS.find(w => w.id === c.world) ?? EARTH).airDensity > 0;
const customOf = (c: Choice): Custom => ({ world: c.world, gravity: c.gravity, air: c.air, temperature: c.temperature });
const trialOf = (c: Choice): Trial => ({ stage: c.stage, land: c.land, track: c.track, reverse: c.reverse });
const ownOf = (c: Choice): OwnSetup => ({ wing: c.wing, ride: c.ride, springs: c.springs, brakes: c.brakes, diff: c.diff, gearing: c.gearing, antilag: c.antilag, fans: c.fans, drive: c.drive, builtFor: c.builtFor });
const keptOf = (s: Kept): Kept => ({ choice: s.choice, preset: s.preset, own: s.own, custom: s.custom, trial: s.trial });
const rallyOf = (c: Choice): RallyDef | undefined => EVENTS.find(x => x.id === c.rally);
const firstOf = (x: RallyDef): number => firstCourse(x);
/** The event of a choice: a time trial, a rally by its id, a portal track, or the stage of the day. */
const eventOf = (c: Choice): string => portalTrack(c.rally) ? 'portals:' + c.rally : c.rally ? 'rally:' + c.rally : c.day && !c.track && !c.test ? 'day' : 'trial';
const stagesIn = (x: RallyDef): number => x.loops.reduce((n, l) => n + l.length, 0);
/** A course as it is on a land: under a dome, on the dome's floor. */
const onLand = (def: StageDef, land: Land): StageDef => landStage(def, def.dome ? DOME_FLOOR : land);
const lengthOf = (def: StageDef, land: Land): string => `${def.km} km of ${onLand(def, land).label.toLowerCase()}`;
const n3 = (x: number): number => +x.toPrecision(3), n2 = (x: number): number => +x.toPrecision(2);
/** "In the road" of "in the road". */
const sentence = (s: string): string => s ? s[0]!.toUpperCase() + s.slice(1) : s;

/** "Mars with 5 m/s², air ×2, −23 °C", or '' for a world as it is. */
export function customText(c: Custom): string {
  const home = WORLDS.find(w => w.id === c.world) ?? EARTH, parts: string[] = [];
  if (c.gravity) parts.push(`${c.gravity} m/s²`);
  if (c.air !== 1 && home.airDensity > 0) parts.push(c.air ? `air ×${c.air}` : 'no air');
  if (c.temperature) parts.push(celsius(c.temperature));
  return parts.length ? `${home.name} with ${parts.join(', ')}` : '';
}

/** What the weather and the hour of a run are, in words: "rain, night", or '' for a clear day. */
function conditionsText(r: Run): string {
  const w = r.conditions.weather, h = r.conditions.hour;
  return [w === 'clear' ? '' : w === 'dust' ? 'a storm of dust' : w, h === 'day' ? '' : h === 'low' ? 'low sun' : 'night'].filter(Boolean).join(', ');
}

/** The whole choice, in one line: "EARTH · NORTH CUT · 6.4 km of gravel · FOUR-WHEEL DRIVE · rain, night". */
export function choiceLine(c: Choice): string {
  const r = resolve(c), x = rallyOf(c), parts = x ? [] : [r.home.name.toUpperCase() + (changed(c) ? ' · CUSTOM' : '')];
  if (x) parts.push(x.name, `${stagesIn(x)} stages`, whereOf(x));
  else parts.push(r.def.name, lengthOf(r.def, r.world.land) + (r.def.dome ? ' under a dome' : '') + (eventOf(c) === 'day' ? ', the stage of the day' : ''));
  parts.push(r.base.name.toUpperCase());
  // (a rally has a weather and an hour for each stage, which its card tells)
  const w = x ? '' : conditionsText(r);
  if (w) parts.push(w);
  return parts.join(' · ');
}

/** Where a rally is driven: "Earth", or "5 worlds". */
const whereOf = (x: RallyDef): string => { const w = worldsOf(x); return w.length > 1 ? `${w.length} worlds` : WORLDS.find(q => q.id === w[0])?.name ?? ''; };
/** A rally's length, km, to a tenth. */
const kmOf = (c: Choice, x: RallyDef): number => Math.round(rallyRuns(c, x).flat().reduce((n, q) => n + q.def.km, 0) * 10) / 10;

/** A car as it runs in a choice's world: in the driver's build, and set up for the gravity if the choice says so, with
 *  the motors and the battery for it (stock: the setup's own are the setup's); its aero kit as built. On a portal
 *  track the one car that runs every world there, stock but for the world it is built for (`builtFor`: what the
 *  setup's preset gives it once it is picked, forPicked). */
function carHere(c: Choice, r: Run, v: Vehicle, builtFor = c.builtFor): Vehicle {
  if (portalTrack(c.rally)) return resolve({ ...c, ...STOCK, car: v.id, builtFor }).vehicle;
  const built = withBuild(v, { mass: c.mass, power: c.power, grip: c.grip });
  return withSkyPanel(withKit(c.setUp ? setUpFor(withDrive(built, 1, r.env.gravity), r.env.gravity) : built, KIT_BUILT), r.env);
}

/** One line for each world, of what driving there is like, from what environment.ts says of it. */
const WORLD_LINES: Readonly<Record<string, string>> = {
  earth: 'Forest roads of gravel, snow and tarmac, in rain, fog or the dark.',
  moon: 'A sixth of Earth\'s gravity and no air: slow corners and long, slow jumps under a black sky.',
  mars: 'Three-eighths of Earth\'s gravity in thin air: slower corners, and storms of dust that hide the road.',
  titan: 'A seventh of Earth\'s gravity under thick air: the slowest corners, and drag on every straight.',
  lhs1140b: 'Nearly twice Earth\'s gravity, on snow: faster corners than anywhere, and hard landings.',
};
/** A world's facts for its card (atlas.ts: worldFacts), each once: what it is goes under the card's title, and the
 *  line of how it drives is the card's own. The custom world is nowhere, even while it is a world as it is. */
function factsOf(w: Environment, custom = false): { facts: Fact[]; driving: string } {
  // (the ground is in what the card tells of the world; a custom world keeps it, having nothing told of it)
  const all = worldFacts(w), apart = ['Body', 'Driving', ...(custom ? ['Distance'] : ['Ground'])];
  return { facts: all.filter(f => !apart.includes(f.label)), driving: all.find(f => f.label === 'Driving')?.value ?? '' };
}

// ---- the lines of a screen: a row and what the keys do on it ----

interface Line extends MenuRow {
  /** Moving to it, in a list to choose one from: the state that chooses what it holds. */
  pick?: (s: MenuState) => MenuState;
  /** ← →: the next state, or null where nothing else can be set. */
  step?: (dir: 1 | -1) => MenuState | null;
  /** On a slider, the state with the step nearest `share` of the way along it (0 to 1), or null where that is set. */
  slide?: (share: number) => MenuState | null;
  /** Enter. With none, a row that steps steps, and any other does nothing. */
  enter?: () => MenuResult;
  /** The card's note while it is focused. */
  note: string;
}
// a row that is struck does not step: ← →, a click and the gamepad leave it as it is
const line = (l: Partial<Line> & { id: string; label: string }): Line =>
  ({ value: '', gauge: null, group: '', off: '', current: false, action: false, detail: '', tag: '', size: '', note: '', ...l, steps: !!l.step && !l.off, ...(l.off ? { step: undefined, slide: undefined } : {}) });
/** A best time as facts: the time, and under it the assists it was set with, where that is known. */
const bestFacts = (ctx: MenuContext, key: string, without: string): Fact[] => {
  const best = ctx.best(key), aids = best ? ctx.bestAids?.(key) ?? '' : '';
  return [{ label: 'Best', value: best || without }, ...(aids ? [{ label: 'Set with', value: aids }] : [])];
};
const none = (state: MenuState): MenuResult => ({ state, act: 'none' });

/** The item `dir` steps to from the current one of a menu row (choice.ts: stepRow), as a choice; or null. */
function stepItems(items: readonly Item[], dir: 1 | -1): Choice | null {
  const i = stepRow(items, dir);
  return i < 0 ? null : items[i]!.choice;
}
/** In a row of numbers in rising order, from a number `x` that is between its steps (an address's ?gravity=4.2), the
 *  item past it that way; -1 where there is none. */
const past = (items: readonly Item[], key: 'gravity' | 'air' | 'temperature', x: number, dir: 1 | -1): number =>
  dir > 0 ? items.findIndex(i => !i.off && i.choice[key] > x) : items.findLastIndex(i => !i.off && i.choice[key] < x);
/** Steps through a list round past its ends, from `at`. */
const cycle = <T>(list: readonly T[], at: number, dir: 1 | -1): T => list[((at < 0 ? (dir > 0 ? -1 : 0) : at) + dir + list.length) % list.length]!;

/** The screens where the driver chooses one thing, which Esc puts back as it was. */
const CHOOSE_ONE: readonly ScreenId[] = ['event', 'map', 'shelf', 'car'];

/** Keeps what follows from the choice: while the preset is the recommendation, the wing and the setup follow the
 *  world, the car and the stage; and the custom world is the choice's while it is chosen, and while it is as it is,
 *  the world chosen. */
function settle(s: MenuState): MenuState {
  const c = s.preset === 'recommended' ? recommendedChoice(s.choice) : s.choice;
  const custom = changed(c) ? customOf(c) : changed(s.custom) ? s.custom : { ...s.custom, world: c.world };
  return { ...s, choice: c, custom };
}
const withChoice = (s: MenuState, c: Choice): MenuState => settle({ ...s, choice: c });
/** A change to the wing or the setup: the setup is the driver's own from then on. */
const ownSetup = (s: MenuState, c: Choice): MenuState => settle({ ...s, choice: c, preset: 'own', own: ownOf(c) });
/** The wing and the setup of the Stock preset: the car as built. */
const STOCK: OwnSetup = Object.freeze({ wing: KIT_BUILT, ride: 0, springs: 0, brakes: 0, diff: 0, gearing: 0, antilag: true, fans: 1, drive: 1, builtFor: '' });
function withPreset(s: MenuState, p: Preset): MenuState {
  if (p === 'recommended') return settle({ ...s, preset: p });
  if (p === 'built') return settle({ ...s, preset: p, choice: { ...s.choice, ...STOCK } });
  return settle({ ...s, preset: p, choice: { ...s.choice, ...(s.own ?? ownOf(s.choice)) } });
}

function open(s: MenuState, screen: ScreenId, focus: string): MenuResult {
  return none({ ...s, screen, focus, opened: [...s.opened, { ...keptOf(s), screen: s.screen, focus: s.focus }] });
}
/** Keeps what is chosen now as what Esc on this screen puts back: a list to choose one from that goes on to another
 *  screen (the rallies, to what is driven) has kept its choice by then. */
function commit(s: MenuState): MenuState {
  const was = s.opened[s.opened.length - 1];
  return was ? { ...s, opened: [...s.opened.slice(0, -1), { ...was, ...keptOf(s) }] } : s;
}
/** Back to the screen this one opened from, on its row: keeping what was chosen here, or putting back what was chosen
 *  when it opened. */
function leave(s: MenuState, keep: boolean): MenuResult {
  const was = s.opened[s.opened.length - 1], opened = s.opened.slice(0, -1);
  if (!was) return none(s);
  // the pause is the run's: back on it, the choice is the run's again, whatever was set on the way; but in practice the
  // setup set from it is kept, which the run takes when it goes on, and in the lab the physics' switches too
  const kept = keep && (was.screen !== 'pause' || practises(was.choice) && (s.screen === 'setup' || s.screen === 'lab' && inLab(was.choice)));
  return none({ ...s, ...(kept ? {} : keptOf(was)), screen: was.screen, focus: was.focus, opened });
}

/** The menu as it opens on a choice: on the home, on the tile that drives it; with a run in progress, on the pause, on
 *  RESUME. On a new visit the choice is the recommendation for it; else the preset is what the choice's wing and setup
 *  are. */
export function openMenu(c: Choice, running: boolean, fresh = false, prefs: Prefs = DEFAULT_PREFS, on: '' | 'result' | 'first' = ''): MenuState {
  const preset: Preset = fresh ? 'recommended' : presetOf(c);
  return settle({ screen: on || (running ? 'pause' : 'home'), focus: on === 'result' ? 'retry' : running ? 'resume' : 'drive', choice: c, preset, own: preset === 'own' ? ownOf(c) : null, custom: customOf(c), trial: trialOf(c), opened: [], prefs });
}

// The home, the pause and the options.

/** A setting of the page's, on a gauge of its steps, or with many on a slider; from a value between them, ← → go to
 *  the step past it that way. */
function setting<K extends keyof Prefs>(s: MenuState, k: K, steps: readonly number[], slider = false): Pick<Line, 'gauge' | 'step' | 'slide'> {
  const at = steps.indexOf(s.prefs[k]), to = (x: number | undefined): MenuState | null => x === undefined || x === s.prefs[k] ? null : { ...s, prefs: { ...s.prefs, [k]: x } };
  return {
    gauge: { steps: steps.length, at, built: steps.indexOf(DEFAULT_PREFS[k]), ...(slider ? { slider } : {}) },
    step: d => to(steps[at >= 0 ? at + d : d > 0 ? steps.findIndex(y => y > s.prefs[k]) : steps.findLastIndex(y => y < s.prefs[k])]),
    ...(slider ? { slide: (share: number) => to(steps[Math.round(Math.min(1, Math.max(0, share)) * (steps.length - 1))]) } : {}),
  };
}
function optionLines(s: MenuState): Line[] {
  const done = () => leave(s, true);
  return [
    // "Field of view" in the label is cut short beside its slider at 1280×720; the note says it in words
    line({ id: 'fov', label: 'Field of view', value: fovName(s.prefs.fov), group: 'Camera', note: FOV_NOTE, ...setting(s, 'fov', FOV_STEPS, true) }),
    line({ id: 'shake', label: 'Camera shake', value: shakeName(s.prefs.shake), note: SHAKE_NOTE, ...setting(s, 'shake', SHAKE_STEPS) }),
    line({ id: 'adapt', label: 'Eye adaptation', value: adaptName(s.prefs.adapt), group: 'Picture', note: ADAPT_NOTE, ...setting(s, 'adapt', ADAPT_STEPS) }),
    line({ id: 'rumble', label: 'Rumble', value: shakeName(s.prefs.rumble), group: 'Gamepad', note: RUMBLE_NOTE, ...setting(s, 'rumble', RUMBLE_STEPS) }),
    line({ id: 'voice', label: 'Co-driver', value: shakeName(s.prefs.voice), group: 'Sound', note: VOICE_NOTE, ...setting(s, 'voice', LEVEL_STEPS) }),
    line({ id: 'sounds', label: 'Engine and effects', value: shakeName(s.prefs.sounds), note: SOUNDS_NOTE, ...setting(s, 'sounds', LEVEL_STEPS) }),
    line({ id: 'duck', label: 'During calls', value: s.prefs.duck ? `−${Math.round(s.prefs.duck * 100)}%` : 'Off', note: DUCK_NOTE, ...setting(s, 'duck', DUCK_STEPS) }),
    line({ id: 'calls', label: 'Call timing', value: callsName(s.prefs.calls), note: CALLS_NOTE, ...setting(s, 'calls', CALL_STEPS) }),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}

/** What a choice drives, in a line: "Earth · 6.4 km of gravel · Four-wheel drive". */
function driveLine(c: Choice): string {
  const r = resolve(c), x = rallyOf(c), place = r.home.name + (changed(c) ? ' · custom' : '');
  return [...(practises(c) ? ['Practice'] : []), x ? whereOf(x) : place, x ? `${stagesIn(x)} stages` : lengthOf(r.def, r.world.land), r.base.name, x ? '' : sentence(conditionsText(r))].filter(Boolean).join(' · ');
}
/** The home's tiles. A tile chooses on Enter and not as the keys pass it. Each opens its screen from the home, so Esc
 *  there comes back to its tile with the choice as it was. */
function homeLines(s: MenuState, ctx: MenuContext): Line[] {
  const c = s.choice, r = resolve(c), x = rallyOf(c), tour = x?.portals ? undefined : x, events = eventItems(s, ctx);
  // practice keeps no best time, and its tile says none
  const key = x ? rallyKeyOf(c) : r.key, best = practises(c) ? '' : ctx.best(key);
  /** Opens a screen from this tile, with an event chosen. */
  const to = (tile: string, screen: ScreenId, focus: string, e: EventItem | undefined): MenuResult => {
    const o = open({ ...s, focus: tile }, screen, focus).state;
    return none(e ? chooseEvent(o, e) : o);
  };
  const day = events.find(e => e.id === 'day'), trial = events.find(e => e.id === 'trial'), rallies = events.filter(e => e.id.startsWith('rally:'));
  const rally = rallies.find(e => e.id === eventOf(c)) ?? rallies[0];
  // the portal tracks, as the rallies: the tile names the one chosen, and opens their list on it
  const hops = events.filter(e => e.id.startsWith('portals:')), hop = hops.find(e => e.id === eventOf(c)) ?? hops[0], through = x?.portals ? x : undefined;
  const dayRun = day ? resolve(day.choice) : null, dayBest = dayRun ? ctx.best(dayRun.key) : '';
  const passed = LESSONS.filter(q => passedOf(ctx, q)).length, next = LESSONS.find(q => !passedOf(ctx, q));
  const stages = COURSES.length + LAND_STAGES.length;
  return [
    line({
      id: 'drive', size: 'wide', label: best ? 'Drive again' : 'Drive', value: x ? x.name : r.def.name, detail: driveLine(c),
      // the home has no card for a note: over a run, the tile says what driving does to it
      tag: ctx.running ? 'The paused run ends' : best ? `Best ${best}` : '', enter: () => ({ state: s, act: 'drive' }), note: best ? 'Your last drive, again.' : 'Start driving.',
    }),
    ...(day && dayRun ? [line({
      id: 'day', size: 'tile', label: 'Stage of the day', value: dayRun.def.name, detail: lengthOf(dayRun.def, dayRun.world.land), tag: dayBest ? `Best ${dayBest}` : 'No time yet',
      enter: () => to('day', 'hub', 'start', day), note: EVENT_NOTES.day,
    })] : []),
    line({
      id: 'rally', size: 'tile', label: 'Rally', value: tour ? tour.name : `${rallies.length} rallies`, detail: tour ? `${stagesIn(tour)} stages · ${whereOf(tour)}` : `Against ${RIVALS.length} rivals`,
      enter: () => to('rally', 'event', rally?.id ?? '', rally), note: EVENT_NOTES.rally,
    }),
    line({
      // "Free drive" until 2026-12-14, when the user asked for it to be called what it is; its id stays
      id: 'free', size: 'tile', label: 'Time trial', value: 'One stage', detail: `${WORLDS.length} worlds · ${stages} stages · ${VEHICLES.length} cars`,
      enter: () => to('free', 'hub', 'start', trial && { ...trial, choice: { ...trial.choice, practice: false, lab: '' } }), note: EVENT_NOTES.trial,
    }),
    line({
      id: 'practice', size: 'tile', label: 'Practice', value: 'No clock', detail: 'Any stage · any setup',
      enter: () => to('practice', 'hub', 'start', trial && { ...trial, choice: { ...trial.choice, practice: true, test: '', lab: '' } }), note: EVENT_NOTES.practice,
    }),
    line({
      // the lab as a game mode (AM of docs/PLAN.md, 2026-12-15): practice on a test track (choice.ts: inLab)
      id: 'lab', size: 'tile', label: 'Lab', value: 'Test tracks', detail: 'Change the car or the world at speed',
      enter: () => to('lab', 'hub', 'start', trial && { ...trial, choice: { ...trial.choice, practice: true, test: trial.choice.test || 'strip', lab: inLab(c) ? c.lab : '' } }), note: EVENT_NOTES.lab,
    }),
    line({
      id: 'school', size: 'tile', label: 'School', value: next ? next.name : 'All passed', detail: `${passed} of ${LESSONS.length} passed`,
      enter: () => open({ ...s, focus: 'school' }, 'school', rowOf(next ?? LESSONS[0]!)), note: SCHOOL_NOTE,
    }),
    line({
      id: 'portals', size: 'tile', label: 'Portals', value: through ? through.name : `${PORTAL_TRACKS.length} tracks`,
      detail: through ? `${worldsOf(through).length} worlds · ${kmOf(c, through)} km` : `${worldsOf(PORTAL_TRACKS[0]!).length} worlds in one run`,
      enter: () => to('portals', 'event', hop?.id ?? '', hop), note: EVENT_NOTES.portals,
    }),
    line({ id: 'options', size: 'small', label: 'Options', enter: () => open({ ...s, focus: 'options' }, 'options', 'fov'), note: 'Camera, gamepad and sound.' }),
  ];
}
/** Whether a screen's rows are tiles: the home, a first visit, and a time trial's shelves of stages and the stages on one. */
const tiled = (s: MenuState): boolean => s.screen === 'home' || s.screen === 'first' || s.screen === 'shelf' || s.screen === 'stage' && !rallyOf(s.choice);
/** The tiles as they stand: a wide one alone, the others two by two, the small ones on a line. */
function gridOf(lines: readonly Line[]): number[][] {
  const out: number[][] = [];
  lines.forEach((l, i) => {
    const last = out[out.length - 1], kind = last ? lines[last[0]!]!.size : '';
    if (last && kind === l.size && (l.size === 'small' || l.size === 'tile' && last.length < 2)) last.push(i); else out.push([i]);
  });
  return out;
}
/** The tile that a key moves to from tile `i`: along its line, or to the line above or below, in the same column or
 *  its last; at an edge, where it is. */
function tileStep(lines: readonly Line[], i: number, key: 'up' | 'down' | 'left' | 'right'): number {
  const grid = gridOf(lines), y = grid.findIndex(g => g.includes(i)), x = grid[y]?.indexOf(i) ?? 0;
  if (key === 'left' || key === 'right') return grid[y]?.[x + (key === 'left' ? -1 : 1)] ?? i;
  const to = grid[y + (key === 'up' ? -1 : 1)];
  return to ? to[Math.min(x, to.length - 1)]! : i;
}

/** A first visit: one tile that drives, and under it the way to everything else. One way: the home has nothing under it. */
function firstLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c);
  return [
    line({ id: 'drive', size: 'wide', label: 'Drive', value: r.def.name, detail: driveLine(c), tag: sprints(c) ? 'A sprint to begin with' : '', enter: () => ({ state: s, act: 'drive' }) }),
    line({ id: 'menu', size: 'small', label: 'Menu', value: `${WORLDS.length} worlds, rallies, the driving school`, 
      // the sprint was to begin with: the home has the stage whole
      enter: () => none({ ...withChoice(s, { ...c, short: false }), screen: 'home', focus: 'drive', opened: [] }),
    }),
  ];
}

/** The lab's car and world, which step in place: on its pause, and on its panel while driving (liveLines). */
const driveOnLines = (s: MenuState, r: Run): Line[] => [
  line({ id: 'car', label: 'Car', value: r.base.name, note: 'Drive on in another car, at the same speed. A car that does not run on this world is not offered.',
    step: d => { const cars = carsHere(s.choice, r); return cars.length > 1 ? withChoice(s, cycle(cars, cars.findIndex(q => q.car === r.base.id), d)) : null; } }),
  line({ id: 'world', label: 'World', value: r.home.name, note: 'Drive on, at the same speed, on the same track on another world. Where the car does not run, the electric car drives on.',
    step: d => withChoice(s, onWorld(s.choice, cycle(WORLDS, WORLDS.indexOf(r.home), d).id, false)) }),
];

function pauseLines(s: MenuState, ctx: MenuContext): Line[] {
  const r = resolve(s.choice);
  return [
    line({ id: 'resume', label: 'Resume', action: true, enter: () => ({ state: s, act: 'resume' }), note: '' }),
    ...(ctx.norestart ? [] : [line({ id: 'restart', label: portalTrack(s.choice.rally) ? 'Restart run' : 'Restart stage', enter: () => ({ state: s, act: 'restart' }), note: portalTrack(s.choice.rally) ? 'From the first world\'s start line. This run ends.' : 'From the start line. This run ends.' })]),
    // what is driven, over the run (the user, 2026-12-18: "an option to be able to go back to run setup and e.g. change
    // car, when sensible. even if it would restart the track"): the hub, on its Car row, so that a second Enter does
    // not end the run; its START drives the choice from the start, and Esc comes back here, the choice the run's again.
    // Not in a rally, whose car is the rally's and whose stage is driven once, nor in a lesson, which fixes its car.
    ...(ctx.norestart || ctx.taught ? [] : [line({ id: 'change', label: 'Run setup', enter: () => open(s, 'hub', 'car'), note: RUN_SETUP_NOTE })]),
    // in the lab, the car and the world step in place (← →), so that a change is Start, ← →, Start with a gamepad
    ...(ctx.retune && inLab(s.choice) ? driveOnLines(s, r) : []),
    ...(ctx.retune ? [line({ id: 'setup', label: 'Setup', value: presetName(s.preset, r), enter: () => open(s, 'setup', 'preset'), note: 'Change the setup and drive on from where the car is.' })] : []),
    ...(ctx.retune && inLab(s.choice) ? [labLine(s)] : []),
    ...(ctx.taught ? [] : [line({ id: 'assists', label: 'Assists', value: assistText(s.prefs, hasTurbo(r.base)), enter: () => open(s, 'assists', 'abs'), note: ASSISTS_NOTE })]),
    line({ id: 'options', label: 'Options', enter: () => open(s, 'options', 'fov'), note: 'Camera, gamepad and sound.' }),
    line({ id: 'home', label: 'Main menu', enter: () => open(s, 'home', 'drive'), note: 'This run stays paused until you start another.' }),
  ];
}

// The result of a time trial.

/** The stage after this one, on the shelf it is from (since 2026-12-18; until then in the list of every stage but the
 *  test tracks, or of those); after the last, the first. None for the stage of the day or a stage of the driver's own. */
function nextStage(c: Choice): StageItem | null {
  if (eventOf(c) !== 'trial' || c.track) return null;
  const list = shelfItems(c, resolve(c)), at = list.findIndex(i => i.id === stageId(c));
  return at < 0 || list.length < 2 ? null : list[(at + 1) % list.length]!;
}
/** The school from a lesson's result, one way: the home, and its list of chapters over it. */
const toSchool = (s: MenuState, q: Lesson): MenuResult => open({ ...s, screen: 'home', focus: 'school', opened: [] }, 'school', rowOf(q));
/** A lesson of the setup's screen from a result, over its chapter's steps, on its setting: as it was set, or as it comes. */
const toSetting = (s: MenuState, q: Lesson, setting?: number): MenuResult => open({ ...open(toSchool(s, q).state, 'chapter', q.id).state, lesson: q.id, setting }, 'lesson', 'setting');
function resultLines(s: MenuState, ctx: MenuContext): Line[] {
  const judged = ctx.verdict ? lessonOf(ctx.verdict.lesson) : undefined;
  if (judged) {
    // a lesson of the school: the lesson after it, again, or the list; passed, the next lesson first, else Retry
    const after = lessonAfter(judged), passed = ctx.verdict!.passed;
    const retry = line({ id: 'retry', label: 'Retry', action: !passed || !after, enter: () => ({ state: s, act: 'restart' }), note: judged.tip });
    // the next lesson (its chapter's next step, or the next chapter's first) starts from here: its question, over the
    // result, and it drives (since 2026-12-31, as the user asked: "a button to start next lesson, directly skipping
    // normal setup screen"; until then its screen). One of the setup opens its screen, as its setting is the task
    const next = after && line({ id: 'next', label: 'Next lesson', value: after.chapter === judged.chapter ? stepName(after) : `${chapterOf(after).name} · ${after.variation}`, action: passed,
      enter: () => after.setup ? toSetting(s, after) : askOrDrive({ ...s, lesson: after.id, setting: undefined }, ctx), note: after.task });
    return [
      ...(next && passed ? [next, retry] : [retry]),
      // a lesson of the setup: back to its screen, on its setting
      ...(judged.setup ? [line({ id: 'setting', label: `Change the ${settingSteps(judged).label.toLowerCase()}`, enter: () => toSetting(s, judged, s.setting), note: '' })] : []),
      ...(next && !passed ? [next] : []),
      line({ id: 'school', label: 'Driving school', enter: () => toSchool(s, judged), note: '' }),
      line({ id: 'home', label: 'Main menu', enter: () => none({ ...s, screen: 'home', focus: 'drive', opened: [] }), note: '' }),
    ];
  }
  const c = s.choice, next = nextStage(c);
  return [
    line({ id: 'retry', label: 'Retry', action: true, enter: () => ({ state: s, act: 'restart' }), note: '' }),
    ...(next ? [line({ id: 'next', label: 'Next stage', value: next.def.name, enter: () => ({ state: withChoice(s, next.choice), act: 'drive' }), note: 'The same car, on the same world.' })] : []),
    // (a record is of one stage: of a portal track there is none yet)
    ...(portalTrack(c.rally) ? [] : [line({ id: 'replay', label: 'Watch replay', enter: () => ({ state: s, act: 'replay' }), note: '' })]),
    // one way: with no run in progress the picture follows the home's choice, so this run is not kept behind it
    line({ id: 'home', label: 'Main menu', enter: () => none({ ...s, screen: 'home', focus: 'drive', opened: [] }), note: '' }),
  ];
}
/** What the result's title says of the time: a first best, a new best, or how far from the best it was. */
function resultWords(f: Finish): string {
  if (f.fresh) return f.was ? `A new best · ${f.delta(f.time - f.was.time)}` : 'A first best time';
  return f.was ? `${f.delta(f.time - f.was.time)} off your best, ${f.clock(f.was.time)}` : '';
}
/** Whether a lesson is passed (MenuContext.passed), or where the page does not say, whether it has a figure. */
const passedOf = (ctx: MenuContext, l: Lesson): boolean => ctx.passed ? ctx.passed(l) : ctx.figure?.(l) != null;
/** The step whose own world the picture behind the menu shows: the one whose screen or question is open, or that the
 *  keys are on in its chapter's list; 'keep' on the school's list, its notebook, a result (which shows over its run) and
 *  a question asked over one, where the picture stays as it is; null elsewhere, where the picture is the menu's choice
 *  (since 2026-12-21, as the user asked). */
export function stepBehind(s: MenuState): Lesson | null | 'keep' {
  if (s.screen === 'chapter') return lessonOf(s.focus) ?? 'keep';
  if (s.screen === 'quiz' && s.opened[s.opened.length - 1]?.screen === 'result') return 'keep';
  if (s.screen === 'lesson' || s.screen === 'quiz') return briefOf(s);
  return s.screen === 'school' || s.screen === 'notebook' || s.screen === 'result' ? 'keep' : null;
}
function resultCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const judged = ctx.verdict ? lessonOf(ctx.verdict.lesson) : undefined;
  // a lesson: its question's answer; then for a step whose stops are measured (the chapter on braking) the driver's stop
  // and the speeds, and for another its figure beside those of the steps it repeats
  // (of its facts the best alone: its target is under the screen's title)
  if (judged) return { ...lessonInfo(ctx, judged), facts: lessonInfo(ctx, judged).facts.filter(f => f.label === 'Best'), answer: quizAnswer(judged, ctx.verdict?.guess ?? -1), lines: judged.stops ? ownStop(judged, ctx) : [], table: judged.stops ? [] : comparison(judged, ctx), chart: judged.stops ? chartOf(judged, ctx) : null, note: l.off || l.note };
  const r = resolve(s.choice), f = ctx.finish, x = rallyOf(s.choice);
  const base = { title: x ? x.name : r.def.name, sub: x ? `${r.base.name} · ${whereOf(x)}` : `${r.base.name} · ${r.home.name}${changed(s.choice) ? ' · custom' : ''}`, route: null, lines: [] };
  if (!f) return { ...base, facts: [], table: [], note: l.off || l.note };
  // each split against the best run's time there, where that run kept its splits
  const versus = !!f.was && f.was.splits.length > 0;
  // with no splits (a run from along the stage) the time is said once, above
  // a portal track: the time on each world, against the best run's there, and the whole
  if (f.worlds && f.splits.length) {
    const mine = legTimes(f.splits, f.time), theirs = versus ? legTimes(f.was!.splits, f.was!.time) : [], all: [string, number, number | undefined][] = [...f.worlds.map((w, i): [string, number, number | undefined] => [w, mine[i]!, theirs[i]]), ['Finish', f.time, f.was?.time]];
    return {
      ...base,
      facts: [{ label: 'Time', value: f.clock(f.time) }, ...(f.penalty ? [{ label: 'Penalties', value: `${f.penalty} s` }] : []), ...(f.was ? [{ label: f.fresh ? 'Previous best' : 'Best', value: f.clock(f.was.time) }] : [])],
      table: [...(versus ? [{ cells: ['', 'Time', 'Best'], mark: false, head: true }] : []), ...all.map(([name, t, b]) => ({ cells: versus ? [name, f.clock(t), b === undefined ? '' : f.delta(t - b)] : [name, f.clock(t)], mark: false }))],
      note: l.off || f.note || l.note,
    };
  }
  const splits = f.splits.length ? [...f.splits.map((t, i): [string, number] => [`Split ${i + 1}`, t]), ['Finish', f.time] as [string, number]] : [];
  const beside = (i: number): number | undefined => i < f.splits.length ? f.was?.splits[i] : f.was?.time;
  return {
    ...base,
    facts: [
      { label: 'Time', value: f.clock(f.time) },
      ...(f.penalty ? [{ label: 'Penalties', value: `${f.penalty} s` }] : []),
      ...(f.was ? [{ label: f.fresh ? 'Previous best' : 'Best', value: f.clock(f.was.time) }] : []),
    ],
    table: [
      ...(versus ? [{ cells: ['', 'Time', 'Best'], mark: false, head: true }] : []),
      ...splits.map(([name, t], i) => { const b = beside(i); return { cells: versus ? [name, f.clock(t), b === undefined ? '' : f.delta(t - b)] : [name, f.clock(t)], mark: false }; }),
      ...(f.standings.length ? [{ cells: ['Standings'], mark: false }, ...f.standings.map((x, i) => ({ cells: [`${i + 1} · ${x.name}`, f.clock(x.time), ...(versus ? [''] : [])], mark: x.you }))] : []),
    ],
    note: l.off || f.note || l.note,
  };
}

// The hub.

const EVENT_NOTES = {
  trial: 'One stage against the clock, on any world, with your best run beside you as a ghost.',
  rally: `Several stages for one time, against ${RIVALS.length} rivals. Choose tyres for each section and repair the car at the service: damage stays with it.`,
  day: 'A stage made for today alone, the same for everyone. It is not among the other stages, and tomorrow brings a new one.',
  portals: 'Five worlds in one run, from each to the next through a portal, at speed. Only a car that needs no air runs them.',
  practice: 'One stage with no clock and no rivals. Pause to change the setup, and drive on.',
  lab: 'A test track with no clock. Pause to change the car, the world, the setup or the physics, and drive on at the same speed; what each does is measured side by side.',
};

interface EventItem { id: string; name: string; value: string; choice: Choice; group: string }
function eventItems(s: MenuState, ctx: MenuContext): EventItem[] {
  const c = s.choice, day = c.day || ctx.today;
  return [
    { id: 'trial', name: 'Time trial', value: 'One stage', choice: eventOf(c) === 'trial' ? c : { ...c, rally: '', day: '', ...s.trial }, group: '' },
    // (the lab is practice's: a rally and the stage of the day are driven with everything on)
    ...RALLIES.map((x, i): EventItem => ({ id: 'rally:' + x.id, name: x.name, value: `${stagesIn(x)} stages`, choice: { ...c, rally: x.id, day: '', land: '', track: '', test: '', reverse: false, practice: false, lab: '', stage: firstOf(x) }, group: i ? '' : 'Rallies' })),
    ...PORTAL_TRACKS.map((x, i): EventItem => ({ id: 'portals:' + x.id, name: x.name, value: `${worldsOf(x).length} worlds`, choice: { ...c, rally: x.id, day: '', land: '', track: '', test: '', reverse: false, practice: false, lab: '', stage: firstOf(x) }, group: i ? '' : 'Portals' })),
    ...(day ? [{ id: 'day', name: 'Stage of the day', value: dayStage(day).name, choice: { ...c, rally: '', day, land: '', track: '' as const, test: '' as const, reverse: false, practice: false, lab: '' }, group: 'Today' }] : []),
  ];
}
/** Chooses an event; the stage of the time trial is kept while another is chosen. */
const chooseEvent = (s: MenuState, e: EventItem): MenuState => withChoice({ ...s, trial: eventOf(s.choice) === 'trial' ? trialOf(s.choice) : s.trial }, e.choice);
const eventName = (c: Choice): string => { const x = rallyOf(c); return x?.portals ? 'Portals' : x ? `Rally · ${x.name}` : eventOf(c) === 'day' ? 'Stage of the day' : inLab(c) ? 'Lab' : practises(c) ? 'Practice' : 'Time trial'; };

/** The stages a time trial can choose, each on its shelf: those made for this world (StageDef.world), those under a
 *  dome, those made for the other worlds (by world), a stage of the driver's own, and the test tracks. */
interface StageItem { id: string; def: StageDef; choice: Choice; shelf: Shelf }
function stageItems(c: Choice, r: Run): StageItem[] {
  const leave = { rally: '', day: '', land: '', track: '' as const, test: '' as const };
  const item = (d: StageDef, shelf: Shelf): StageItem => d.form
    ? { id: 'land:' + d.id, def: d, choice: { ...c, ...leave, land: d.id }, shelf }
    : { id: 'course:' + d.id, def: d, choice: { ...c, ...leave, stage: COURSES.indexOf(d) }, shelf };
  const away = WORLDS.filter(w => w !== r.home).flatMap(w => ownCourses(w.id).map(d => item(d, 'away')));
  const own = { ...c, ...leave, track: c.track || FIRST_TRACK.surface };
  return [
    ...ownCourses(r.home.id).map(d => item(d, 'here')), ...DOME_STAGES.map(d => item(d, 'dome')), ...away,
    { id: 'own', def: resolve(own).def, choice: own, shelf: 'own' },
    ...TEST_KINDS.map((k): StageItem => ({ id: 'test:' + k, def: testStage(k, c.ground), choice: { ...c, ...leave, test: k }, shelf: 'test' })),
  ];
}
/** The stage item that a choice runs, by its id. */
const stageId = (c: Choice): string => c.test ? 'test:' + c.test : c.track ? 'own' : c.land && LAND_STAGES.some(d => d.id === c.land) ? 'land:' + c.land : 'course:' + COURSES[c.stage]!.id;
/** The shelf of what a choice runs, and the stages on it. */
const shelfOf = (c: Choice, r: Run): Shelf => stageItems(c, r).find(i => i.id === stageId(c))?.shelf ?? 'here';
const shelfItems = (c: Choice, r: Run, shelf = shelfOf(c, r)): StageItem[] => stageItems(c, r).filter(i => i.shelf === shelf);

const presetName = (p: Preset, r: Run, rally = false): string => p === 'recommended' ? rally ? 'Recommended' : `Recommended for ${placeOf(r)}` : p === 'built' ? 'Stock' : 'Your own';
/** The presets that the setup row steps through: your own only while there is one that is neither of the others. */
function presets(s: MenuState): Preset[] {
  const rec = recommendedChoice(s.choice), own = s.preset === 'own' ? ownOf(s.choice) : s.own;
  const same = (a: OwnSetup, b: OwnSetup): boolean => a.wing === b.wing && TUNE_KEYS.every(k => a[k] === b[k]) && a.antilag === b.antilag && a.fans === b.fans && a.drive === b.drive && (a.builtFor === b.builtFor || !portalTrack(s.choice.rally));
  const neither = !!own && !same(own, ownOf(rec)) && !same(own, STOCK);
  return neither ? ['recommended', 'built', 'own'] : ['recommended', 'built'];
}
// short, so that the card holds them under a stage's route on a wide screen (at 2560×1080 the type is larger)
const FOV_NOTE = `How wide the chase camera sees, from top to bottom: ${fovName(0)} as standard. The cockpit sees 8° more and the bonnet 4° more.`;
const ADAPT_NOTE = 'How far the picture takes out the colour of a world\'s light, as an eye adapts to it. None: as a camera set for sunlight shows it (Titan\'s noon orange, snow under LHS 1140 b\'s star tan). Full: a white surface in full light is white. Partial: half the way. Over time: as an eye does, from the start of a stage, most of the way in a minute.';
const SHAKE_NOTE = 'How far a hit or a hard landing shakes the picture. Off while your system asks for less motion.';
const RUN_SETUP_NOTE = 'Change the car, or anything else this run lets you set. Start ends this run and starts again from the start line; Back returns here.';
const ASSISTS_NOTE = 'Anti-lock brakes, traction control and steering help, each at its own level. A best time says which it was set with.';
const SCHOOL_NOTE = 'Six chapters of short lessons, each with one thing to do and a target to beat: launch, braking, jumps, corners, snow and the setup.';
const LAB_NOTE = 'Switch off damage, heat, the aerodynamics or the boost pressure\'s build-up, to feel what each does to the car.';
const RUMBLE_NOTE = 'How hard a gamepad shakes: a kick for a hit or a landing, a buzz for rough ground and for tyres that slide or spin.';
const VOICE_NOTE = 'How loud the co-driver calls the corners. Off: nothing is said, and the notes still show.';
const SOUNDS_NOTE = 'How loud the engine, the tyres, the wind and the hits are.';
const DUCK_NOTE = 'How far the other sounds drop while the co-driver speaks.';
const CALLS_NOTE = 'How long before a corner it is called: about three seconds at Normal.';

const PRESET_NOTES: Record<Preset, string> = {
  recommended: 'The aero kit and the setup that suit this car, this world and this ground. They change with them.',
  built: 'The aero kit at Medium, every setting in the middle, and the anti-lag on where the engine has a turbo.',
  own: 'The aero kit and the setup as you set them.',
};

/** What is driven, before it is: START and a row for each thing that can be set here. A row is there only where there
 *  is something to choose (the user, 2026-12-14: "if no option or only one option it should not be a menu item"): a
 *  rally fixes its stages, its worlds, its weather and its hours, which its card tells; the stage of the day is one
 *  stage; a weather or an hour that the world has one of is not a row; and what the home's tile chose (the rally,
 *  practice or the clock) is not asked again. The car stays a row where the electric cars alone run, and its card says why the others do not. */
function hubLines(s: MenuState, ctx: MenuContext): Line[] {
  const c = s.choice, r = resolve(c), x = rallyOf(c), rows = rowsOf(c, ctx.today);
  // ← → step through the stages on the shelf of the one chosen (the lab's is the test tracks'); where it has one, the
  // row only opens the shelves
  const day = eventOf(c) === 'day', stages = x || day ? [] : shelfItems(c, r), st = stages.findIndex(i => i.id === stageId(c));
  const ps = presets(s);
  const world = WORLDS.indexOf(r.home), cars = carsHere(c, r);
  return [
    line({ id: 'start', label: x && !x.portals ? 'Start rally' : 'Start', action: true, enter: () => ({ state: s, act: 'drive' }), note: ctx.running ? 'The paused run ends.' : '' }),
    ...(x ? [line({ id: 'stage', label: 'Stages', value: `${stagesIn(x)} · ${kmOf(c, x)} km`, enter: () => open(s, 'stage', 'rally:0:0'), note: 'Each stage, with its route.' })] : []),
    ...(x ? [] : [line({
      id: 'world', label: 'World', value: r.home.name + (changed(c) ? ' · custom' : ''), enter: () => open(s, 'map', changed(c) ? CUSTOM : c.world),
      step: d => withChoice(s, onWorld(c, cycle(WORLDS, world, d).id)),
    })]),
    ...(x || day ? [] : [line({
      id: 'stage', label: 'Stage', value: c.track ? 'Own stage' : r.def.name, enter: () => open(s, 'stage', shelfTile(shelfOf(c, r))),
      ...(stages.length > 1 ? { step: (d: 1 | -1) => withChoice(s, cycle(stages, st, d).choice) } : {}),
    })]),
    line({
      // a build of the driver's own is named by an address only (?mass, ?power, ?grip): the menu offers the cars as built
      id: 'car', label: 'Car', value: r.base.name + (builtOtherwise(c) ? ' · built otherwise' : ''), enter: () => open(s, 'car', 'car:' + r.base.id), note: onlyCar(r, !!x),
      // ← → go through the cars as built that run here
      ...(cars.length > 1 ? { step: (d: 1 | -1) => withChoice(s, cycle(cars, cars.findIndex(q => q.car === r.base.id), d)) } : {}),
    }),
    line({ id: 'setup', label: 'Setup', value: presetName(s.preset, r, !!x), step: d => withPreset(s, cycle(ps, ps.indexOf(s.preset), d)), enter: () => open(s, 'setup', 'preset'), note: PRESET_NOTES[s.preset] }),
    line({ id: 'assists', label: 'Assists', value: assistText(s.prefs, hasTurbo(r.base)), enter: () => open(s, 'assists', 'abs'), note: ASSISTS_NOTE }),
    ...(x ? [] : conditionLines(s, rows)),
    // parts of the car's physics on a switch: the lab's (a tile of the home's until 2026-12-14, then a row of practice's
    // until the lab became a game mode, AM of docs/PLAN.md)
    ...(inLab(c) ? [labLine(s)] : []),
  ];
}
/** The rows of the weather and the hour, each where the stage has more than one. */
const conditionLines = (s: MenuState, rows: readonly Row[]): Line[] => ([['weather', 'Weather'], ['hour', 'Time of day']] as const).flatMap(([id, label]) => {
  const items = rows.find(q => q.label === id)!.items;
  return items.filter(i => !i.off).length < 2 ? [] : [line({ id, label, value: items.find(i => i.current)?.name ?? '', step: d => { const n = stepItems(items, d); return n && withChoice(s, n); } })];
});
/** The row of the physics' switches (lab.ts), on the lab's screen of what is driven and on its pause. */
const labLine = (s: MenuState): Line => line({ id: 'lab', label: 'Physics', value: s.choice.lab ? sentence(labWords(s.choice.lab)) : 'Everything on', enter: () => open(s, 'lab', LAB_KEYS[0]!), note: LAB_NOTE });
/** The cars that run here, as built, as a row steps through them. */
const carsHere = (c: Choice, r: Run): Choice[] => r.cars.filter(v => !r.refused.get(v.id)).map(v => ({ ...c, car: v.id, ...AS_BUILT_CAR }));
/** Why the other cars do not run here, where only the electric cars do, in a line: for the car's row and the cars' card. */
const onlyCar = (r: Run, rally: boolean): string => {
  const x = portalTrack(r.choice.rally), why = new Set(r.refused.values());
  if (x) return [why.has(NO_OXYGEN) ? 'The other cars burn fuel, and this track leads through worlds with no air for that.' : '',
    why.has(TOO_LIGHT) ? `The rovers are made for lighter worlds: on ${the(spanOf(r.choice, x).heavy)} their springs would not carry them.` : ''].filter(Boolean).join(' ');
  return !r.refused.size ? '' : rally ? 'The other cars burn fuel, and this rally has stages with no air for that.' : 'The other cars burn fuel, and the air here has too little oxygen for that. Under a dome they all run.';
};

/** A rally's card, on its list and on what is driven: what it is, its figures, and its stages in order with where
 *  and in what each is driven, the service between its sections among them. */
function rallyCard(s: MenuState, ctx: MenuContext, x: RallyDef): Card {
  const c = s.choice, runs = rallyRuns(c, x);
  let n = 0;
  return {
    title: x.name, sub: x.about, route: null,
    facts: [{ label: 'Stages', value: `${stagesIn(x)} · ${kmOf(c, x)} km` }, { label: 'Where', value: whereOf(x) }, ...(x.portals ? [] : [{ label: 'Rivals', value: String(RIVALS.length) }]), ...bestFacts(ctx, rallyKeyOf(c), x.portals ? 'No time yet with this car' : 'No result yet')],
    lines: [],
    table: runs.flatMap((loop, i) => [
      ...(i ? [{ cells: [`Service · ${x.service} min`], mark: false }] : []),
      ...loop.map(q => ({ cells: [`${++n} · ${q.onLand.name}`, [`${q.def.km} km`, q.onLand.label.toLowerCase(), ...legMore(q)].join(' · ')], mark: false })),
    ]),
    note: '',
  };
}
function hubCard(s: MenuState, ctx: MenuContext): Card {
  const c = s.choice, r = resolve(c), x = rallyOf(c), env = r.env, n = (v: number): number => +v.toFixed(2), wind = stageWind(r.def, env);
  if (x) return rallyCard(s, ctx, x);
  const world = `${r.home.name}${changed(c) ? ' · custom' : ''} · ${n(env.gravity)} m/s² · air ${n(env.airDensity)} kg/m³${wind ? ` · wind ${n(wind)} m/s` : ''} · ${celsius(env.temperature)}${r.def.dome ? ' under the dome' : ''}`;
  return {
    title: r.def.name, sub: lengthOf(r.def, r.world.land) + (r.def.dome ? ' under a dome of Earth\'s air' : ''), route: ctx.route(r.def, r.world.land),
    facts: [...madeFact(r.def), { label: 'Car', value: r.base.name }, ...(practises(c) ? [] : bestFacts(ctx, r.key, 'No time yet with this car'))],
    // the briefing: the world in figures, and in a line what it does to the driving (a custom world has none written)
    lines: [world, ...(changed(c) || r.def.dome ? [] : [WORLD_LINES[r.home.id] ?? ''].filter(Boolean))], table: [], note: awayNote(r.def, r.home),
  };
}

// Event.

/** The rallies, or the portal tracks when one of them is chosen. Enter goes on to what is driven, from which Esc comes
 *  back here; Esc here goes back to the home and puts back what was chosen, or the one that Enter last kept. */
function eventLines(s: MenuState, ctx: MenuContext): Line[] {
  const now = eventOf(s.choice), kind = now.startsWith('portals:') ? 'portals:' : 'rally:';
  return eventItems(s, ctx).filter(e => e.id.startsWith(kind)).map(e => {
    const x = EVENTS.find(q => kind + q.id === e.id)!;
    const value = x.portals ? `${worldsOf(x).length} worlds · ${kmOf(s.choice, x)} km` : `${stagesIn(x)} stages · ${whereOf(x)}`;
    return line({ id: e.id, label: e.name, value, current: e.id === now, pick: t => chooseEvent(t, e), enter: () => open(commit(s), 'hub', 'start') });
  });
}
function eventCard(s: MenuState, ctx: MenuContext): Card {
  const x = rallyOf(s.choice);
  return x ? rallyCard(s, ctx, x) : hubCard(s, ctx);
}

// The map.

const BODIES = ATLAS.filter(b => b.world || b.id === CUSTOM);
function mapLines(s: MenuState): Line[] {
  const c = s.choice, chosen = changed(c) ? CUSTOM : c.world;
  // the stage on each world follows from the choice as the map opened (onWorld), whichever worlds the keys passed since
  const was = s.opened[s.opened.length - 1]?.choice ?? c, track = (t: Choice, world: string): Choice => {
    const f = onWorld(was, world);
    return { ...t, world, land: f.land, stage: f.stage };
  };
  return BODIES.map(b => {
    const w = WORLDS.find(x => x.id === b.world);
    return line({
      id: b.id, label: b.name, value: w ? `${n3(w.gravity)} m/s²` : customText(s.custom), current: b.id === chosen,
      pick: t => withChoice(t, w ? { ...track(t.choice, w.id), gravity: 0, air: 1, temperature: 0 } : { ...track(t.choice, t.custom.world), ...t.custom }),
      enter: () => w ? leave(s, true) : open(s, 'custom', 'based'),
    });
  });
}
/** A world's card on the map: its name, what it is, its facts, and how it drives. */
function mapCard(s: MenuState, l: Line): Card {
  const b = BODIES.find(x => x.id === l.id)!, custom = b.id === CUSTOM, c = custom ? { ...s.choice, ...s.custom } : onWorld(s.choice, b.world);
  const home = WORLDS.find(w => w.id === c.world) ?? EARTH, w = custom ? ownWorld(home, c.gravity || home.gravity, home.airDensity * c.air, c.temperature || home.temperature) : home;
  const { facts, driving } = factsOf(w, custom), own = ownCourses(home.id).map(d => d.name);
  // what is made for it (since 2026-12-18): the stages laid for it
  return { title: b.name, sub: custom ? customText(s.custom) || `Based on ${home.name}, as it is` : b.what, route: null, facts, lines: [...worldAbout(w), ...(own.length ? [`Made for ${the(home)}: ${own.join(', ')}.`] : [])], table: [], note: driving };
}

// The custom world.

function customLines(s: MenuState): Line[] {
  const c = s.choice, home = WORLDS.find(w => w.id === c.world) ?? EARTH, [gravity, air, temperature] = planetRows(c), why = planetWhy(c), done = () => leave(leave(s, true).state, true);
  const stepper = (items: readonly Item[], key: 'gravity' | 'air' | 'temperature') => (d: 1 | -1): MenuState | null => {
    const n = items.some(i => i.current) ? stepItems(items, d) : items[past(items, key, c[key], d)]?.choice;
    return n ? withChoice(s, n) : null;
  };
  return [
    line({
      id: 'based', label: 'Based on', value: home.name, enter: done, note: 'The land and the sky of this world, with the gravity, air and temperature you set.',
      // the gravity, the air and the temperature stay what they are set to, on the other world
      step: d => withChoice(s, { ...onWorld(c, cycle(WORLDS, WORLDS.indexOf(home), d).id), gravity: c.gravity, air: c.air, temperature: c.temperature }),
    }),
    line({ id: 'gravity', label: 'Gravity', value: c.gravity ? `${c.gravity} m/s²` : 'As it is', step: stepper(gravity!.items, 'gravity'), enter: done, note: why[0]! }),
    ...(home.airDensity > 0 ? [line({ id: 'air', label: 'Air', value: air!.items.find(i => i.current)?.name ?? `×${c.air}`, step: stepper(air!.items, 'air'), enter: done, note: why[1]! })] : []),
    line({ id: 'temperature', label: 'Temperature', value: c.temperature ? celsius(c.temperature) : 'As it is', step: stepper(temperature!.items, 'temperature'), enter: done, note: why[2]! }),
    line({ id: 'reset', label: 'Reset', action: true, enter: () => none(withChoice({ ...s, custom: { ...s.custom, gravity: 0, air: 1, temperature: 0 } }, { ...c, gravity: 0, air: 1, temperature: 0 })), note: `${home.name} as it is.` }),
    line({ id: 'done', label: 'Done', action: true, enter: done, note: '' }),
  ];
}
/** The world that results: its facts and how it drives (the title is set in capitals, so what it is made of, with its
 *  units, is in the facts), and what the row sets. */
function customCard(s: MenuState, l: Line): Card {
  const r = resolve(s.choice), { facts, driving } = factsOf(r.world, true);
  return { title: `${r.home.name}${changed(s.choice) ? ' · custom' : ' as it is'}`, sub: '', route: null, facts, lines: [driving], table: [], note: l.note };
}

// Stage.

/** A shelf's name: the world's own, as the World row says it ("Moon"), beside "Dome" and "Other worlds" (since
 *  2026-12-18, as the user asked: "rename Made for [World] to just [World]"; "[Under a Dome] -> [Dome]"). */
const shelfName = (sh: Shelf, home: Environment): string => sh === 'here' ? home.name : SHELF_NAMES[sh];
const SHELF_NAMES: Record<Exclude<Shelf, 'here'>, string> = { dome: 'Dome', away: 'Other worlds', own: 'Your own', test: 'Test tracks' };
/** The world a course is made for, as a tile's label on Other worlds: "Moon"; or ''. */
const madeLabel = (def: StageDef): string => WORLDS.find(x => x.id === def.world)?.name ?? '';
/** What is on a shelf, in a line. */
function shelfAbout(sh: Shelf, home: Environment): string {
  switch (sh) {
    case 'here': return `Laid for ${the(home)}'s gravity, on its land.`;
    case 'dome': return 'Short courses wound to fit under a dome: Earth\'s air under glass, in this world\'s gravity. Every car runs.';
    case 'away': return `Laid for other worlds, and driven here on ${the(home)}'s land, in its gravity. They run, but were not made for it.`;
    case 'own': return 'A stage you make: its surface, length, corners, hills and trees.';
    case 'test': return 'Straight and flat, for testing the car.';
  }
}
/** The row of a shelf on the Stage screen, by its id: a stage of the driver's own is its own row. */
const shelfTile = (sh: Shelf): string => sh === 'own' ? 'own' : 'shelf:' + sh;
/** A stage of a shelf, chosen: the way it is driven stays. */
const pickTrack = (c: Choice, i: StageItem): Choice => ({ ...c, ...i.choice, reverse: c.reverse });
/** Opens a shelf, on the stage chosen if it is there; else on its first, which is then chosen, as moving to it would
 *  (Esc there puts back what was chosen before). */
function openShelf(s: MenuState, sh: Shelf, list: readonly StageItem[]): MenuResult {
  const now = stageId(s.choice), at = list.find(i => i.id === now) ?? list[0]!, o = open({ ...s, shelf: sh }, 'shelf', at.id).state;
  return none(at.id === now ? o : withChoice(o, pickTrack(o.choice, at)));
}
/** Who a course is made for, as a card's fact (since 2026-12-18, as the user asked: "Shown clearly in-game which world
 *  each track is designed for"): a world, or a dome on any; none for a test track, the stage of the day and your own. */
const madeFact = (def: StageDef): Fact[] => {
  const w = WORLDS.find(x => x.id === def.world);
  return def.dome ? [{ label: 'Made for', value: 'A dome, on any world' }] : w ? [{ label: 'Made for', value: sentence(the(w)) }] : [];
};
/** What a course made for another world is like here: how wide its corners are laid against those laid for this
 *  world (stage.ts: cornerScale, a figure of the tables the roads are laid from, not of a road as built). The user
 *  asked for these to be offered, "but then not certain they are 'fun'". The bounds of "about as wide" are chosen. */
function awayNote(def: StageDef, home: Environment): string {
  const made = WORLDS.find(w => w.id === def.world), own = ownCourses(home.id)[0];
  if (!made || made === home || !own) return '';
  const k = cornerScale(def) / cornerScale(own), times = (x: number): string => x.toFixed(1).replace(/\.0$/, '');
  if (k >= 1.25) return `Laid for ${the(made)}, with corners ${times(k)} times as wide as those laid for ${the(home)}: open here.`;
  if (k <= 0.8) return `Laid for ${the(made)}. Those laid for ${the(home)} have corners ${times(1 / k)} times as wide: this one is tight here.`;
  return `Laid for ${the(made)}, with corners about as wide as those laid for ${the(home)}.`;
}

/** The Stage screen: the shelves, as tiles (since 2026-12-18; until then every stage on one screen), those made for
 *  this world first and wide; the keys move over them and choose nothing, as on the home, and Enter opens one, or a
 *  stage of the driver's own, chosen, on its screen. In a rally, its stages, to read. */
function stageLines(s: MenuState, ctx: MenuContext): Line[] {
  const c = s.choice, r = resolve(c), x = rallyOf(c), back = () => leave(s, true);
  if (x) {
    return rallyRuns(c, x).flatMap((l, i) => l.map((q, j) =>
      line({ id: `rally:${i}:${j}`, label: q.onLand.name, value: legLine(q, ' · ').slice(q.onLand.name.length + 3), group: j || x.portals ? '' : `Section ${i + 1}`, enter: back, note: '' })));
  }
  const items = stageItems(c, r), now = stageId(c), t = trackIn(c);
  const shelf = (sh: Shelf, size: 'wide' | 'tile'): Line[] => {
    const list = items.filter(i => i.shelf === sh), chosen = list.find(i => i.id === now), shown = chosen ?? list[0];
    if (!shown) return [];
    // each with the route of its stage that is chosen, or of its first
    const q = resolve(shown.choice), route = ctx.route(q.def, q.world.land), n = list.length;
    if (sh === 'own') {
      return [line({
        id: 'own', size, label: 'Made by you', value: 'Own stage', detail: `${t.km} km · ${t.surface}`, ...(route ? { route } : {}), current: !!chosen,
        enter: () => open(withChoice(s, shown.choice), 'own', 'surface'), note: shelfAbout(sh, r.home),
      })];
    }
    // what it holds, in a line: the names where the tile is wide; else short, as a half tile holds about 22 letters
    // beside its route at 1280×720, and the card has the names
    const worlds = new Set(list.map(i => i.def.world)).size;
    const detail = size === 'wide' ? list.map(i => i.def.name).join(' · ') : sh === 'dome' ? 'Earth\'s air, any world' : sh === 'away' ? `From ${worlds} worlds` : `On ${onLand(testStage('strip', c.ground), r.world.land).label.toLowerCase()}`;
    return [line({
      id: shelfTile(sh), size, label: `${n} ${sh === 'test' ? 'track' : 'stage'}${n > 1 ? 's' : ''}`, value: shelfName(sh, r.home), detail,
      tag: chosen ? chosen.def.name : '', ...(route ? { route } : {}), current: !!chosen, enter: () => openShelf(s, sh, list), note: shelfAbout(sh, r.home),
    })];
  };
  return [...shelf('here', 'wide'), ...shelf('dome', 'tile'), ...shelf('away', 'tile'), ...shelf('own', 'tile'), ...shelf('test', 'tile')];
}
/** A shelf's card on the Stage screen: what it is, and its stages, the one chosen marked; your own stage's card. */
function shelfCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const c = s.choice, r = resolve(c), items = stageItems(c, r), now = stageId(c);
  if (l.id === 'own') {
    const q = resolve(items.find(i => i.id === 'own')!.choice);
    return { ...courseCard(q.def, q.world.land, q.key, l.note, ctx), title: 'Own stage', sub: lengthOf(q.def, q.world.land) };
  }
  const sh = l.id.slice('shelf:'.length) as Shelf, list = items.filter(i => i.shelf === sh);
  return {
    title: shelfName(sh, r.home), sub: '', route: null, facts: [], lines: [],
    // (on the shelf of other worlds, the world each is made for)
    table: list.map(i => ({ cells: [i.def.name, sh === 'away' ? madeLabel(i.def) : `${i.def.km} km · ${onLand(i.def, r.world.land).label.toLowerCase()}`], mark: i.id === now })),
    note: l.note,
  };
}
/** A shelf's stages, as tiles two by two, each with its route as it is driven on this world (until 2026-12-17 a picture
 *  of it; the stage itself is drawn behind the menu as the keys come to its tile) and its best time with this car;
 *  over them, small, how they are driven, or on the test tracks' shelf what they are made of. On the shelf of other
 *  worlds each says the world it is made for. Enter keeps the stage and goes back to what is driven; Esc puts back
 *  what was chosen and goes back to the shelves. */
function shelfLines(s: MenuState, ctx: MenuContext): Line[] {
  const c = s.choice, r = resolve(c), land = r.world.land, sh = s.shelf ?? shelfOf(c, r), now = stageId(c), done = () => leave(leave(s, true).state, true);
  // each course as the choice would drive it: its sprint, where it has one and the sprint is asked for
  const sized = (d: StageDef): StageDef => c.short && sprintable(d) ? sprintOf(d) : d;
  const tile = (i: StageItem): Line => {
    const q = resolve(i.choice), route = ctx.route(q.def, q.world.land), best = ctx.best(q.key);
    return line({
      id: i.id, size: 'tile', label: sh === 'away' ? madeLabel(i.def) : '', value: i.def.name, detail: `${sized(i.def).km} km · ${onLand(sized(i.def), land).label.toLowerCase()}`, tag: best ? `Best ${best}` : '',
      ...(route ? { route } : {}), current: i.id === now, pick: u => withChoice(u, pickTrack(u.choice, i)), enter: done,
      note: i.def.test ? TEST_NOTES[i.id.slice(5) as TestKind] : awayNote(i.def, r.home),
    });
  };
  const direction = line({ id: 'direction', size: 'small', label: 'Direction', value: c.reverse ? 'Reverse' : 'Forward', step: () => withChoice(s, { ...c, reverse: !c.reverse }), note: 'Drive each stage from its finish to its start.' });
  const way = [
    direction,
    line({
      id: 'length', size: 'small', label: 'Length', value: c.short ? 'Sprint' : 'Full', step: () => withChoice(s, { ...c, short: !c.short }),
      note: `A sprint is the first third of a stage, with a best time of its own. Stages of ${SPRINT.least} km and more have one.`,
    }),
  ];
  // the test tracks, and over them what they are made of (until 2026-12-14 that was over the stages, far from them)
  const ground = line({
    id: 'ground', size: 'small', label: 'Made of', value: onLand(testStage('strip', c.ground), land).label.toLowerCase(), step: d => withChoice(s, { ...c, ground: cycle(TEST_GROUNDS, TEST_GROUNDS.indexOf(c.ground), d) }),
    note: 'What the test tracks are made of.',
  });
  // (the small ones two on a line, as the keys go over them: gridOf)
  return [...(sh === 'test' ? [direction, ground] : way), ...shelfItems(c, r, sh).map(tile)];
}
/** A stage's card: its route (which says the climb and the descent), its name, who it is made for, its length and
 *  ground, and the best time with this car. */
function courseCard(def: StageDef, land: Land, key: string, note: string, ctx: MenuContext): Card {
  const route = ctx.route(def, land);
  const facts: Fact[] = [...madeFact(def), { label: 'Length', value: `${def.km} km` }, { label: 'Ground', value: onLand(def, land).label.toLowerCase() }, ...(key ? bestFacts(ctx, key, 'No time yet with this car') : [{ label: 'Best', value: 'No time yet with this car' }])];
  return { title: onLand(def, land).name, sub: def.dome ? 'Under a dome' : def.reverse ? (def.short ? 'A sprint, the other way' : 'The other way') : def.short ? `The first third of ${def.short.name}` : '', route, facts, lines: [], table: [], note };
}
function stageCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const c = s.choice, r = resolve(c), x = rallyOf(c);
  if (x) {
    // the stage as the rally drives it, on the land of the world it is on
    const [, i, j] = l.id.split(':'), q = rallyRuns(c, x)[+i!]?.[+j!] ?? r;
    return courseCard(q.def, q.world.land, '', l.note, ctx);
  }
  return courseCard(r.def, r.world.land, r.key, l.note || (r.def.dome ? shelfAbout('dome', r.home) : awayNote(r.def, r.home)), ctx);
}

// A stage of the driver's own.

function ownLines(s: MenuState): Line[] {
  const c = s.choice, why = trackWhy(), done = () => leave(leave(s, true).state, true);
  return [
    ...trackRows(c).map((row, i) => line({
      id: row.label === 'surface' ? 'surface' : 'track:' + row.label.replace(/ /g, '-'), label: sentence(row.label), value: row.items.find(it => it.current)?.name ?? (row.label === 'length' ? `${c.km} km` : row.label === 'layout' ? String(c.layout) : ''),
      step: d => { const n = stepItems(row.items, d); return n && withChoice(s, n); }, enter: done, note: why[i] ?? '',
    })),
    // the way it is driven, which the shelves' Direction sets for the others (until 2026-12-18 on the one screen of stages)
    line({ id: 'direction', label: 'Direction', value: c.reverse ? 'Reverse' : 'Forward', step: () => withChoice(s, { ...c, reverse: !c.reverse }), enter: done, note: 'Drive it from its finish to its start.' }),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}
function ownCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const r = resolve(s.choice);
  return { ...courseCard(r.def, r.world.land, r.key, l.note, ctx), title: 'Own stage', sub: lengthOf(r.def, r.world.land) };
}

// Car.

/** The cars as built. A build of the driver's own (?mass, ?power, ?grip in an address) is not offered: the user asked
 *  on 2026-12-14 for the menu to keep the four as built only, to make it simpler; until then it had a screen to build
 *  up to three cars of the driver's own, kept between visits. */
const AS_BUILT_CAR = { mass: 1, power: 1, grip: 1 };
/** Whether a choice drives a car built otherwise than as built: only an address names one now. */
const builtOtherwise = (c: Choice): boolean => c.mass !== 1 || c.power !== 1 || c.grip !== 1;
/** The cars that run here, as built: a car whose engine has no air to burn in is left out, and the card says so
 *  once (until 2026-12-14 it was a struck row with its power, which was no car's); a car made for another world is
 *  not offered (choice.ts: Run.cars). */
/** On a portal track, the world a car is built for once it is picked: with the preset at the recommendation, that
 *  car's; else the choice's. */
const forPicked = (s: MenuState, v: Vehicle): string => s.preset === 'recommended' ? recommendationOf({ ...s.choice, car: v.id }).builtFor : s.choice.builtFor;
function carLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c);
  return r.cars.filter(v => !r.refused.get(v.id)).map(v => line({
    // (on a portal track the car recommended there says so: recommend.ts, PORTAL_CAR)
    id: 'car:' + v.id, label: v.name, value: `${Math.round(powerOf(carHere({ ...c, ...AS_BUILT_CAR }, r, v, forPicked(s, v))) / 1000)} kW` + (portalTrack(c.rally) && v.id === PORTAL_CAR ? ' · recommended' : ''), current: v === r.base,
    pick: t => withChoice(t, { ...t.choice, car: v.id, ...AS_BUILT_CAR }), enter: () => leave(s, true),
  }));
}
function carCard(s: MenuState, l: Line): Card {
  const c = s.choice, r = resolve(c), all = r.cars.map(v => carHere(c, r, v, forPicked(s, v))), at = r.cars.findIndex(x => 'car:' + x.id === l.id);
  const v = all[at] ?? all[0]!, made = r.cars[at] ?? r.cars[0]!;
  const kw = (x: Vehicle): number => powerOf(x) / 1000, per = (x: Vehicle): number => kw(x) / (x.mass / 1000), most = (f: (x: Vehicle) => number): number => Math.max(...all.map(f));
  const drive = v.powertrain === 'electric' ? (v.front && v.rear ? 'Four wheels' : v.front ? 'Front wheels' : 'Rear wheels') : v.driveFront >= 1 ? 'Front wheels' : v.driveFront > 0 ? 'Four wheels' : 'Rear wheels';
  const engine = v.powertrain === 'electric' ? (v.front && v.rear ? 'A motor on each axle' : 'One motor') : v.turbo > 0 ? 'Engine with a turbo' : 'Engine, no turbo';
  const here = portalTrack(c.rally) ? `Built for ${the(builtWorld(v))}, and driven as it is on every world here.` : made.home ? `Made for ${placeOf(r)}, and driven only here.`
    : c.setUp && v.setupGravity !== VEHICLES[0]!.setupGravity ? `Set up for the gravity here: its power is ${v.setupGravity < VEHICLES[0]!.setupGravity ? 'cut' : 'raised'} to what the tyres can use.` : '';
  return {
    // the drive, where the car's name does not already say it
    title: v.name, sub: v.name.toLowerCase().includes(drive.split(' ')[0]!.toLowerCase()) ? engine : drive + ' · ' + engine.toLowerCase(), route: null,
    facts: [
      { label: 'Power', value: `${Math.round(kw(v))} kW`, share: kw(v) / most(kw) },
      { label: 'Mass', value: `${Math.round(v.mass)} kg`, share: v.mass / most(x => x.mass) },
      // the label is set in capitals, so the unit goes with the number
      { label: 'Per tonne', value: `${Math.round(per(v))} kW`, share: per(v) / most(per) },
    ],
    lines: [], table: [], note: [portalTrack(c.rally) && made.id === PORTAL_CAR ? 'Recommended here: the quickest car over the whole track.' : '', here, onlyCar(r, !!rallyOf(c))].filter(Boolean).join(' '),
  };
}

// Setup.

const WING_NAMES = KIT_STEPS;
const WING_WHY = 'A splitter, a floor and a wing: more grip the faster you go, more drag on the straights. The thicker the air, the more of both. High puts more of it on the rear, Low on the front.';
/** Why the anti-lag is recommended (recommend.ts: Recommended.antilag, on everywhere). */
const ANTILAG_WHY = 'Anti-lag on: the boost is there at once out of every corner.';
const TUNE_LABELS: Record<keyof Tune, string> = { ride: 'Ride height', springs: 'Springs', brakes: 'Front brakes', diff: 'Differentials', gearing: 'Gearing' };

/** The world whose gravity a car is set up for (one of WORLDS), or Earth. */
const builtWorld = (v: Vehicle): Environment => WORLDS.find(w => w.gravity === v.setupGravity) ?? EARTH;
const BUILT_FOR_NOTE = 'The car is set up for one world\'s gravity and driven as it is through every portal: its springs, brakes, gears and power suit that world. Only the worlds whose build still carries the car on the heaviest world here are offered.';
/** On a portal track, the world the car is built for, of those whose build carries it on every world of the track, from
 *  the least gravity to the most (choice.ts: buildsOf; since 2026-12-21, as the user asked: one car through every
 *  world). Its card compares the car as built with the car built so. */
function builtForLine(s: MenuState, r: Run, builds: readonly Environment[], done: () => MenuResult): Line {
  const c = s.choice, own = r.base.setupGravity, at = builds.findIndex(w => w.gravity === r.vehicle.setupGravity);
  return line({
    id: 'gravity', label: 'Built for', value: sentence(the(builtWorld(r.vehicle))), group: 'Gravity', enter: done, note: BUILT_FOR_NOTE,
    gauge: { steps: builds.length, at, built: builds.findIndex(w => w.gravity === own) },
    step: d => { const w = builds[at + d]; return w ? ownSetup(s, { ...c, builtFor: w.gravity === own ? '' : w.id }) : null; },
  });
}

function setupLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c), ps = presets(s), done = () => leave(s, true);
  const earth = Math.abs(r.env.gravity - r.base.setupGravity) < 1e-9, x = rallyOf(c), many = !!x && worldsOf(x).length > 1, builds = buildsOf(c);
  const wingAt = WING_NAMES.findIndex(([, x]) => x === c.wing);
  const tune = tuneRows(c), tuneNotes = tuneWhy(c);
  const gaugeOf = (items: readonly Item[], built: number): Gauge => ({ steps: items.length, at: items.findIndex(i => i.current), built });
  return [
    line({ id: 'preset', label: 'Preset', value: presetName(s.preset, r, !!x), step: d => withPreset(s, cycle(ps, ps.indexOf(s.preset), d)), enter: done, note: PRESET_NOTES[s.preset] }),
    // (on Earth there is no other gravity to build the car for, and no row; on a portal track the worlds that carry the
    // car, where there is more than one)
    ...(x?.portals ? builds.length > 1 ? [builtForLine(s, r, builds, done)] : [] : earth && !many ? [] : [line({
      id: 'gravity', label: 'Built for', value: !c.setUp ? 'Earth' : many ? 'Each world' : sentence(placeOf(r)), group: 'Gravity', step: () => withChoice(s, { ...c, setUp: !c.setUp }), enter: done,
      note: `Set up for ${placeOf(r)}, the springs, the brakes, the gears and the power suit its gravity. As on Earth, the car is the one you drive there.`,
    })]),
    // (a car built with no kit has no row for it: vehicle.ts, bare)
    ...(r.base.bare ? [] : [line({
      id: 'wing', label: 'Aero kit', value: wingAt >= 0 ? WING_NAMES[wingAt]![0] : `${Math.round(c.wing * 100)}%`, group: 'Aero',
      gauge: { steps: WING_NAMES.length, at: wingAt, built: WING_NAMES.findIndex(([, x]) => x === KIT_BUILT) }, enter: done, note: WING_WHY,
      // from a setting between the steps (an address's ?wing=0.6), to the step past it that way
      step: d => {
        const i = wingAt >= 0 ? wingAt + d : d > 0 ? WING_NAMES.findIndex(([, x]) => x > c.wing) : WING_NAMES.findLastIndex(([, x]) => x < c.wing);
        return i < 0 || i >= WING_NAMES.length ? null : ownSetup(s, { ...c, wing: WING_NAMES[i]![1] });
      },
    })]),
    ...TUNE_KEYS.map((k, i) => {
      const items = tune[i]!.items, at = items.findIndex(x => x.current);
      return line({
        id: 'tune:' + k, label: TUNE_LABELS[k], value: items[at]?.name ?? String(c[k]), group: i ? '' : 'Setup', gauge: gaugeOf(items, 2), enter: done, note: tuneNotes[i]!,
        step: d => { const j = at < 0 ? -1 : at + d; return j < 0 || j >= items.length ? null : ownSetup(s, items[j]!.choice); },
      });
    }),
    // the turbo's anti-lag, a strategy of the engine (AP of docs/PLAN.md: until 2026-12-14 among the assists)
    ...(hasTurbo(r.base) ? [line({
      id: 'antilag', label: 'Anti-lag', value: c.antilag ? 'On' : 'Off', group: 'Engine', gauge: { steps: 2, at: c.antilag ? 1 : 0, built: 1 }, enter: done, note: ANTILAG_NOTE,
      step: d => d > 0 === c.antilag ? null : ownSetup(s, { ...c, antilag: !c.antilag }),
    })] : []),
    // an electric car's motors and battery (vehicle.ts: withDrive), since 2026-12-17 as the user asked
    ...(r.vehicle.powertrain === 'electric' && r.vehicle.battery ? [motorsLine(s, r, done)] : []),
    // a fan car's fans' force (vehicle.ts: withFans), since 2026-12-15 as the user asked
    ...(r.base.fan ? [fansLine(s, r, done)] : []),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}
/** Under the setup's title, the car and what it weighs as set up: its build, the gravity's setup, the motors and the
 *  battery, the aero kit and the fans (since 2026-12-17, as the user asked). */
function weighs(c: Choice): string {
  const r = resolve(c);
  return `${r.base.name} · ${Math.round(r.vehicle.mass)} kg`;
}
const MOTORS_WHY = 'The motors and the battery together: more power needs a bigger pack, and both weigh. Each step doubles the power and makes the pack 1.4 times as big. Stock is sized for the gravity here. More power pays most in thick air, as on Titan; elsewhere the tyres can use little more of it.';
/** An electric car's motors' power and its pack's energy: "11 kW · 5.5 kWh". */
const motorsName = (v: Vehicle): string => v.powertrain === 'electric' && v.battery ? `${n3(((v.front?.power ?? 0) + (v.rear?.power ?? 0)) / 1000)} kW · ${n3(v.battery.capacity / 3.6e6)} kWh` : '';
/** The setup's row of the motors and the battery: its steps (DRIVE_STEPS), each named by what it is here. */
function motorsLine(s: MenuState, r: Run, done: () => MenuResult): Line {
  const c = s.choice, at = DRIVE_STEPS.indexOf(c.drive);
  return line({
    id: 'motors', label: 'Motors', value: motorsName(r.vehicle), group: 'Power', enter: done, note: MOTORS_WHY,
    gauge: { steps: DRIVE_STEPS.length, at, built: DRIVE_STEPS.indexOf(1) },
    // from a share between the steps (an address's ?drive=1.5), to the step past it that way
    step: d => {
      const i = at >= 0 ? at + d : d > 0 ? DRIVE_STEPS.findIndex(x => x > c.drive) : DRIVE_STEPS.findLastIndex(x => x < c.drive);
      return i < 0 || i >= DRIVE_STEPS.length ? null : ownSetup(s, { ...c, drive: DRIVE_STEPS[i]! });
    },
  });
}
/** What the motors and the battery are as the choice has them: for the row's card. */
function motorsFacts(r: Run): Fact[] {
  const v = r.vehicle;
  if (v.powertrain !== 'electric' || !v.battery) return [];
  const power = powerOf(v);
  return [
    { label: 'Motors', value: `${n3(power / 1000)} kW` },
    { label: 'Battery', value: `${n3(v.battery.capacity / 3.6e6)} kWh, flat out for ${Math.round(flatOutFor(v) / 60)} min` },
    { label: 'Car', value: `${Math.round(v.mass)} kg, ${Math.round(power / v.mass)} W/kg` },
  ];
}
const FANS_WHY = 'How hard the fans press the car down, at any speed. The car is built for it: its springs, brakes and tyres. More grips more and draws more from the battery. While driving, a button sets the fans to all of it, off or half.';
/** A fan force's name: Stock, or its share of the stock force. */
const fansName = (x: number): string => x === 1 ? 'Stock' : `${Math.round(x * 100)}%`;
/** The fan car as its choice runs it, but with its fans at their stock force; and the most they can press with in the air
 *  of the run, as a share of it (choice.ts: fansMost). */
function fansStock(c: Choice, r: Run): { stock: Vehicle; most: number } {
  const stock = resolve({ ...c, fans: 1 }).vehicle;
  return { stock, most: fansMost(stock, r.env.airDensity) };
}
/** The setup's row of the fans' force: its steps (FAN_FORCES), past what the fans can press with here none. */
function fansLine(s: MenuState, r: Run, done: () => MenuResult): Line {
  const c = s.choice, { stock, most } = fansStock(c, r), held = fansIn(c.fans, stock, r.env.airDensity);
  const open = FAN_FORCES.filter(x => x <= 1 || x <= most);
  return line({
    id: 'fans', label: 'Fan force', value: fansName(held), group: 'Fans', enter: done, note: FANS_WHY,
    gauge: { steps: open.length, at: open.indexOf(held), built: open.indexOf(1) },
    step: d => { const i = d > 0 ? open.findIndex(x => x > held) : open.findLastIndex(x => x < held); return i < 0 ? null : ownSetup(s, { ...c, fans: open[i]! }); },
  });
}
/** What the fans press with as the choice has them, and the most they could here: for the row's card. */
function fansFacts(c: Choice, r: Run): Fact[] {
  const { stock, most } = fansStock(c, r), v = r.vehicle, rho = r.env.airDensity, weight = v.mass * r.env.gravity;
  const press = v.fan ? fanPress(v.fan, rho) : 0, all = stock.fan ? fanPress(stock.fan, rho) * most : 0;
  const kN = (f: number): string => `${n3(f / 1000)} kN, ${n2(f / weight)} × its weight`;
  return !(rho > 0) ? [{ label: 'Presses with', value: 'nothing: there is no air' }]
    : [{ label: 'Presses with', value: kN(press) }, { label: 'Most in this air', value: kN(all) }];
}
/** What setting the car up for the world's gravity (vehicle.ts: setUpFor) changes on it, in its build and with the
 *  driver's setup: a row for each thing, as on Earth and as set up, under a row that names the columns. The figures are
 *  the setup's preview's (preview.ts: carFigures), each car's to its own digits; the centre of mass rests where makeCar
 *  (physics.ts) puts it, as the springs press in under the weight here. */
const SET_UP_ROWS = ['Springs, front', 'Springs, rear', 'Dampers, front', 'Centre of mass', 'Brake torque', 'Differentials', 'Power', 'Battery', 'Mass', 'Geared for', 'Tyres made for'];
function setUpTable(c: Choice, r: Run): Card['table'] {
  const g = r.env.gravity, built = withBuild(r.base, buildOf(c)), surface = r.onLand.surface, portal = !!portalTrack(c.rally);
  // (on a portal track the car built for each world offered, as the track has it: choice.ts, buildsOf)
  const cars = portal ? buildsOf(c).map(w => resolve({ ...c, builtFor: w.id }).vehicle)
    : [withTune(withSkyPanel(withKit(withDrive(built, c.drive, built.setupGravity), c.wing), r.env), tuneOf(c)), withTune(withSkyPanel(withKit(setUpFor(withDrive(built, c.drive, g), g), c.wing), r.env), tuneOf(c))];
  const figures = cars.map(v => carFigures(v, r.env, surface));
  return [
    { cells: ['', ...portal ? cars.map(v => `For ${the(builtWorld(v))}`) : ['As on Earth', `For ${placeOf(r)}`]], mark: false, head: true },
    ...SET_UP_ROWS.flatMap(label => {
      const each = figures.map(fs => fs.find(f => f.label === label));
      return each.every(f => f) ? [{ cells: [label, ...each.map(f => valueText(f!))], mark: false }] : [];
    }),
  ];
}

/** The setup's preview (preview.ts): the car as a run has it, and how far each of its figures is from the car as built
 *  in the same run (`stock`); with `antilag`, the anti-lag's setting in each, for a car with a turbo. */
export type Preview = Pick<Card, 'title' | 'sub' | 'table'>;
function previewFrom(stock: Run, now: Run, antilag?: readonly [boolean, boolean]): Preview {
  const figures = (q: Run, lag?: boolean): ReturnType<typeof carFigures> => carFigures(q.vehicle, q.env, q.onLand.surface, lag);
  return { title: 'The car', sub: `On ${placeOf(now)}`, table: previewTable(figures(stock, antilag?.[0]), figures(now, antilag?.[1])) };
}
/** The setup's preview of a choice, which the setup's screen shows whatever row the keys are on, and the lab's panel
 *  beside its rows while the car drives (since 2026-12-17, as the user asked): the car as the choice runs it against
 *  the Stock preset, both as resolve makes them (in the lab, with its parts of the physics off). */
export function previewOf(s: Pick<MenuState, 'choice'>): Preview {
  const c = s.choice, r = resolve(c), stock = resolve({ ...c, ...STOCK });
  return previewFrom(stock, r, hasTurbo(r.base) ? [stock.choice.antilag, c.antilag] : undefined);
}
/** A lesson of the setup's preview, on its screen (since 2026-12-17, as the user asked): the lesson's car with its one
 *  setting as set there, against the same car with that setting as built (school.ts: Lesson.setup). Its anti-lag is the
 *  lesson's, not to be set, and has no row. None for another lesson. */
function lessonPreview(s: MenuState): Preview | null {
  const q = briefOf(s);
  if (!q.setup) return null;
  return previewFrom(resolveLesson(s.choice, q, q.setup.key === 'wing' ? KIT_BUILT : 0), resolveLesson(s.choice, q, settingOf(s, q)));
}

function setupCard(s: MenuState, l: Line): Card {
  const c = s.choice, r = resolve(c), rec = recommendationOf(c), tune = tuneRows(c), card: Card = { title: l.label, sub: '', route: null, facts: [], lines: [], table: [], note: l.off || l.note };
  const recName = (k: keyof Tune): string => tune[TUNE_KEYS.indexOf(k)]!.items[rec.tune[k] + 2]?.name ?? String(rec.tune[k]);
  const k = l.id === 'wing' ? 'wing' : l.id.startsWith('tune:') ? l.id.slice(5) as keyof Tune : null;
  // the preset's row: what is recommended here, each with its reason; each setting's row: what is recommended for it,
  // with its reason while the preset is the recommendation
  // (on a portal track for the track, and first the world it is built for, where there is more than one to choose)
  const x = portalTrack(c.rally), built = x && rec.why.builtFor && buildsOf(c).length > 1 ? [rec.why.builtFor] : [];
  if (l.id === 'preset') return { ...card, title: `Recommended for ${x ? x.name : placeOf(r)}`, lines: [...built, ...([...(r.base.bare ? [] : ['wing'] as const), ...TUNE_KEYS, ...(rec.why.drive ? ['drive'] as const : []), ...(r.base.fan ? ['fans'] as const : [])] as const).map(q => rec.why[q] ?? '')] };
  if (l.id === 'motors') return { ...card, facts: [...motorsFacts(r), ...(s.preset === 'recommended' ? [] : [{ label: 'Recommended', value: rec.drive === 1 ? 'Stock' : motorsName(resolve({ ...c, drive: rec.drive }).vehicle) }])], lines: s.preset === 'recommended' && rec.why.drive ? [rec.why.drive] : [] };
  if (l.id === 'fans') return { ...card, facts: [...fansFacts(c, r), ...(s.preset === 'recommended' ? [] : [{ label: 'Recommended', value: fansName(rec.fans) }])], lines: s.preset === 'recommended' && rec.why.fans ? [rec.why.fans] : [] };
  if (k && s.preset === 'recommended') return { ...card, lines: [rec.why[k]] };
  if (k) return { ...card, facts: [{ label: 'Recommended', value: k === 'wing' ? WING_NAMES.find(([, x]) => x === rec.wing)?.[0] ?? `${Math.round(rec.wing * 100)}%` : recName(k) }] };
  if (l.id === 'gravity' && !l.off) return { ...card, table: setUpTable(c, r), ...(built.length ? s.preset === 'recommended' ? { lines: built } : { facts: [{ label: 'Recommended', value: sentence(the(builtWorld(resolve({ ...c, builtFor: rec.builtFor }).vehicle))) }] } : {}) };
  if (l.id === 'antilag') return s.preset === 'recommended' ? { ...card, lines: [ANTILAG_WHY] } : { ...card, facts: [{ label: 'Recommended', value: rec.antilag ? 'On' : 'Off' }] };
  if (l.id === 'done') return { ...card, title: 'Setup', sub: `${r.base.name} on ${placeOf(r)}` };
  return card;
}

/** The driving school: its lessons, each with its best figure once passed. Enter, or a click, opens the lesson's
 *  screen (since 2026-12-14, as the user asked: "before starting any section, show popup/screen with the
 *  instructions"; until then it drove the lesson at once). */
function schoolLines(s: MenuState, ctx: MenuContext): Line[] {
  return [
    // a chapter is one row (since 2026-12-21: until then the lessons, under the names of their courses): it opens on its
    // steps, at the first not passed
    ...CHAPTERS.map(c => {
      const all = variationsOf(c), done = all.filter(x => passedOf(ctx, x)).length, first = all.find(x => !passedOf(ctx, x)) ?? all[0]!;
      return line({ id: c.id, label: c.name, value: `${done} of ${all.length} passed`, enter: () => open({ ...s, focus: c.id }, 'chapter', first.id), note: c.note });
    }),
    // the notebook of every chapter (since 2026-12-31, as the user asked: "Move notebook to main driving school menu";
    // until then each chapter's, on its steps' screens and results)
    line({ id: 'notebook', label: 'Notebook', enter: () => open({ ...s, focus: 'notebook' }, 'notebook', (LESSONS.find(x => !passedOf(ctx, x)) ?? LESSONS[0]!).id), note: NOTEBOOK_NOTE }),
  ];
}
/** The school's row of a lesson: its chapter's. */
const rowOf = (q: Lesson): string => q.chapter;
/** A chapter's steps, each a row that starts it (since 2026-12-31, as the user asked: "remove the steps chooser, instead
 *  having steps as a submenu"; until then one screen with a row that stepped through them). The card is the step's that
 *  the keys are on: what it asks, before it is started. A step has nothing to set, so it has no screen of its own, but
 *  for one of the setup, whose setting is the task. */
function chapterLines(s: MenuState, ctx: MenuContext): Line[] {
  return variationsOf(chapterOf(lessonOf(s.focus) ?? briefOf(s))).map(x => {
    const best = ctx.figure?.(x) ?? null, t = { ...s, focus: x.id, lesson: x.id, setting: undefined };
    return line({ id: x.id, label: stepName(x), value: best !== null ? `Passed · ${figureText(x, best)}` : passedOf(ctx, x) ? 'Passed' : '', note: lookNote(x),
      // (a finger's first tap goes to it, to read its card, and the card's button starts it)
      pick: p => p, enter: () => x.setup ? open(t, 'lesson', 'setting') : askOrDrive(t, ctx) });
  });
}
/** Drives the lesson of a state: at once, or after its question, a dialog over the screen it is started from, until that
 *  is answered (one skipped is asked again). */
function askOrDrive(s: MenuState, ctx: MenuContext): MenuResult {
  const q = briefOf(s), set = settingOf(s, q);
  return q.quiz && !ctx.notebook?.(q.id).answer ? open(s, 'quiz', 'a0') : { state: s, act: 'lesson', lesson: q.id, ...(set !== undefined ? { setting: set } : {}) };
}
/** What a step shows of the physics while it is driven, on its card: its name and what it is. */
const lookNote = (q: Lesson): string => { const k = LOOKS[lookOf(q)]; return `On screen: ${k.name}. ${k.note}`; };
/** Under a lesson's name: its chapter and its step. */
function lessonSub(q: Lesson): string {
  const c = chapterOf(q), all = variationsOf(c);
  return `${sentence(c.name.toLowerCase())} · step ${all.indexOf(q) + 1} of ${all.length}`;
}
/** The lesson that a lesson's screen, or the question before it, tells of. */
const briefOf = (s: MenuState): Lesson => lessonOf(s.lesson ?? '') ?? LESSONS[0]!;
/** How a lesson of each kind is judged, in words. */
const JUDGED: Record<Lesson['goal']['kind'], string> = {
  sprint: 'The clock runs from when the car leaves rest to when it reaches the speed.',
  distance: 'The clock runs from when the car leaves rest until it has gone the distance.',
  stop: 'Measured from where the car passes 100 km/h with the brake held to where it stops.',
  box: 'The clock runs from GO until the car stands still with all of it inside the lime box. Past the box, the lesson is not passed.',
  whole: 'The clock runs from GO to the finish, and the car must come through in one piece.',
  pace: 'The clock runs from GO to the finish.',
  road: "The clock runs from GO to the finish, and the car's middle must stay on the road all the way: off it, the lesson is not passed.",
};
/** The one setting that a lesson of the setup opens, as it is now: the driver's, or the lesson's start. */
const settingOf = (s: MenuState, q: Lesson): number | undefined => q.setup ? s.setting ?? q.setup.start : undefined;
/** The setting that a lesson of the setup opens, as the setup's screen names it, and its steps: the setup's five
 *  (choice.ts: tuneRowOf), or the aero kit's four (KIT_STEPS). */
function settingSteps(q: Lesson): { label: string; steps: readonly { at: number; name: string }[] } {
  const key = q.setup?.key ?? 'gearing';
  if (key === 'wing') return { label: 'Aero kit', steps: KIT_STEPS.map(([name, at]) => ({ at, name })) };
  const row = tuneRowOf(FIRST_CHOICE, key);
  return { label: row.label[0]!.toUpperCase() + row.label.slice(1), steps: row.items.map((x, i) => ({ at: i - TUNE_MOST, name: x.name })) };
}
/** The setting's name and the name of its step now. */
function settingWords(s: MenuState, q: Lesson): { label: string; value: string } | null {
  if (!q.setup) return null;
  const { label, steps } = settingSteps(q), now = settingOf(s, q);
  return { label, value: steps.find(x => x.at === now)?.name ?? '' };
}
/** The screen of a lesson of the setup: its one setting, ← → to change it (step 3 of AR), and Start lesson. Until
 *  2026-12-31 every lesson had one, with a switch for what it shows of the physics, the notebook and All lessons, which
 *  went where Back goes. */
function lessonLines(s: MenuState, ctx: MenuContext): Line[] {
  const q = briefOf(s), set = settingOf(s, q), words = settingWords(s, q);
  return [
    ...(q.setup && words ? [line({ id: 'setting', label: words.label, value: words.value, step: dir => { const { steps } = settingSteps(q), to = steps[steps.findIndex(x => x.at === set) + dir]; return to ? { ...s, setting: to.at } : null; },
      note: `The car comes with the ${words.label.toLowerCase()} set to ${(settingSteps(q).steps.find(x => x.at === q.setup!.start)?.name ?? '').toLowerCase()}; set it here before you start. The rest of the setup is as built.` })] : []),
    line({ id: 'start', label: 'Start lesson', action: true, enter: () => askOrDrive(s, ctx), note: lookNote(q) }),
  ];
}
/** A step's card before it is driven: what it asks, how it is judged and a tip, its bar and its best. */
function lessonCard(ctx: MenuContext, q: Lesson, note: string, words: { label: string; value: string } | null = null): Card {
  const card = lessonInfo(ctx, q);
  // the tip of a step with a question tells the answer, so it waits until the question is answered
  const hidden = !!q.quiz && !ctx.notebook?.(q.id).answer;
  return { ...card, facts: [...card.facts, ...(words ? [{ label: words.label, value: words.value }] : [])], lines: [q.task, JUDGED[q.goal.kind], ...(hidden ? [] : [q.tip])], note };
}
/** The question's rows: its answers, and Skip, which starts it with none. Each starts the step. */
function quizLines(s: MenuState): Line[] {
  const q = briefOf(s), quiz = q.quiz, set = settingOf(s, q);
  const go = (guess: number): MenuResult => ({ state: leave(s, true).state, act: 'lesson', lesson: q.id, guess, ...(set !== undefined ? { setting: set } : {}) });
  return [
    ...(quiz?.options ?? []).map((m, i) => line({ id: `a${i}`, label: optionText(quiz!, m), enter: () => go(i), note: '' })),
    line({ id: 'skip', label: 'Skip the question', enter: () => go(-1), note: '' }),
  ];
}
/** A step's name with its place: "3 · Electric car". */
function stepName(q: Lesson): string {
  return `${variationsOf(chapterOf(q)).indexOf(q) + 1} · ${q.variation}`;
}
/** The notebook: every chapter's steps, each with the driver's own figure: in the chapter on braking the stop from the
 *  quiz's speed, else the best; Enter goes to it among its chapter's steps. */
const NOTEBOOK_NOTE = 'Your figures and guesses in each step, beside the game\'s own.';
function notebookLines(s: MenuState, ctx: MenuContext): Line[] {
  return LESSONS.map(x => {
    const page = ctx.notebook?.(x.id) ?? {}, best = ctx.figure?.(x) ?? null;
    const value = x.stops ? page.stop !== undefined ? `${page.stop.toFixed(1)} m` : '—' : best !== null ? figureText(x, best) : passedOf(ctx, x) ? 'Passed' : '—';
    return line({ id: x.id, label: x.variation, value, note: x.task, group: variationsOf(chapterOf(x))[0] === x ? chapterOf(x).name : '', enter: () => open({ ...s, focus: x.id }, 'chapter', x.id) });
  });
}
function notebookCard(ctx: MenuContext, l: Line): Card {
  const q = lessonOf(l.id) ?? LESSONS[0]!, c = chapterOf(q), all = variationsOf(c), braking = all.every(x => x.stops);
  const page = ctx.notebook?.(q.id) ?? {}, best = ctx.figure?.(q) ?? null;
  // the guess, of what its question asked (braking's first step asks of 80 km/h, and the bars are from 40)
  const quiz = q.quiz, a = page.answer, chosen = quiz && a ? quiz.options[a.pick] : undefined;
  const guess = quiz ? chosen !== undefined ? [`Your guess for ${probeName(quiz.ask)}: ${optionText(quiz, chosen)}${a!.right ? ', right' : `; ${Number.isFinite(quiz.options[quiz.answer]!) ? 'the closest is' : 'the answer is'} ${optionText(quiz, quiz.options[quiz.answer]!)}`}.`] : ['No guess yet.'] : [];
  const mine = `${q.variation}: ${best !== null ? 'best ' + figureText(q, best) : passedOf(ctx, q) ? 'passed, no best time yet' : 'not passed yet'}.`;
  if (braking) {
    const most = Math.max(...all.map(x => stopFrom(x) ?? 0), ...all.map(x => ctx.notebook?.(x.id).stop ?? 0), 1);
    // each step: what the car can do with the brake held, as a bar, and the driver's own stop
    const facts: Fact[] = all.map(x => {
      const car = stopFrom(x), own = ctx.notebook?.(x.id).stop;
      return { label: x.variation, value: (car !== null ? `${car.toFixed(1)} m` : '—') + (own !== undefined ? ` · you ${own.toFixed(1)} m` : ''), ...(car !== null ? { share: car / most } : {}) };
    });
    return { title: 'Notebook', sub: `${sentence(c.name.toLowerCase())} · from ${QUIZ_FROM} km/h to a stop`, route: null, facts,
      lines: ['Each bar: the car with the brake held all the way. Beside it, your own shortest stop.', mine, ...guess], table: [], note: l.note };
  }
  // each step: the game's own figure (its rule's, or on a stage the pace's), as a bar, and the driver's best
  const game = (x: Lesson): number | null => { const g = gameFigure(x, x.goal.kind === 'pace' && ctx.bar ? ctx.bar(x) * x.goal.share : NaN); return g !== null && Number.isFinite(g) ? g : null; };
  const most = Math.max(...all.map(x => game(x) ?? 0), ...all.map(x => ctx.figure?.(x) ?? 0), 1);
  const facts: Fact[] = all.map(x => {
    const g = game(x), own = ctx.figure?.(x) ?? null;
    return { label: x.variation, value: (g !== null ? figureText(x, g) : '—') + (own !== null ? ` · you ${figureText(x, own)}` : ''), ...(g !== null ? { share: g / most } : {}) };
  });
  return { title: 'Notebook', sub: `${sentence(c.name.toLowerCase())} · the game's time and yours`, route: null, facts,
    lines: ['Each bar: the game\'s own time for the step; the target allows more. Beside it, your best.', mine, ...guess], table: [], note: l.note };
}
/** A step of braking's result, in words: the driver's stop from the quiz's speed, where the run had one. */
function ownStop(q: Lesson, ctx: MenuContext): string[] {
  const v = ctx.verdict, car = stopFrom(q);
  return v?.stop !== undefined ? [`Your stop from ${QUIZ_FROM} km/h with the brake held: ${v.stop.toFixed(1)} m${car !== null ? `; the car can do it in ${car.toFixed(1)} m` : ''}.`] : [];
}
/** A chapter's result as a chart: this run's speed along the strip, and the run that set the best time in the step
 *  whose stop its question gives (or else in this step), where one is kept. */
function chartOf(q: Lesson, ctx: MenuContext): SpeedChart | null {
  const mine = ctx.verdict?.trace, g = q.goal;
  if (!mine?.length || g.kind !== 'box') return null;
  const given = q.quiz ? lessonOf(q.quiz.given.lesson) : undefined, other = given !== q ? given : undefined, theirs = other ? ctx.notebook?.(other.id).trace : ctx.notebook?.(q.id).trace;
  const them = theirs?.length ? [{ name: other ? `${other.variation}, your best` : 'Your best', speeds: theirs, mark: false }] : [];
  return { length: courseById(q.leg.course)?.km ? courseById(q.leg.course)!.km * 1000 : (mine.length - 1) * TRACE_STEP, step: TRACE_STEP, box: [g.from, g.to], lines: [{ name: 'This run', speeds: mine, mark: true }, ...them] };
}
/** A lesson's result beside the lessons it is compared with (school.ts: comparedWith; step 2 of AR): this run's figure,
 *  then each other's, the driver's best where it was passed, or else the game's own (its pace, or its rule's). */
function comparison(q: Lesson, ctx: MenuContext): Card['table'] {
  const others = comparedWith(q);
  if (!others.length) return [];
  const mine = ctx.verdict?.figure ?? Infinity;
  const row = (x: Lesson, cells: [string, string]) => ({ cells: [x.name, ...cells], mark: x === q });
  const theirs = (x: Lesson): [string, string] => {
    const best = ctx.figure?.(x) ?? null, game = gameFigure(x, x.goal.kind === 'pace' && ctx.bar ? ctx.bar(x) * x.goal.share : NaN);
    return best !== null ? [figureText(x, best), 'your best'] : game !== null && Number.isFinite(game) ? [figureText(x, game), x.goal.kind === 'pace' ? 'the pace' : 'the game\'s'] : ['—', ''];
  };
  return [{ cells: ['', 'Time', ''], mark: false, head: true }, row(q, [Number.isFinite(mine) ? figureText(q, mine) : '—', 'this run']), ...others.map(x => row(x, theirs(x)))];
}
/** A chapter's row on the school's list: what it is, how many of its steps are passed, and which comes next. */
function chapterCard(ctx: MenuContext, id: string): Card | null {
  const c = CHAPTERS.find(x => x.id === id);
  if (!c) return null;
  const all = variationsOf(c), done = all.filter(x => passedOf(ctx, x)).length, next = all.find(x => !passedOf(ctx, x));
  return { title: c.name, sub: `${all.length} steps · ${all.map(x => x.variation).join(', ')}`, route: null,
    facts: [{ label: 'Passed', value: `${done} of ${all.length}`, share: done / all.length }, { label: 'Next', value: next ? stepName(next) : 'All passed' }],
    lines: [c.note], table: [], note: '' };
}
/** The school's card: the chapter's, or on the notebook's row how much of each chapter is passed. */
function schoolCard(ctx: MenuContext, l: Line): Card {
  return chapterCard(ctx, l.id) ?? { title: 'Notebook', sub: `${LESSONS.filter(x => passedOf(ctx, x)).length} of ${LESSONS.length} passed`, route: null,
    facts: CHAPTERS.map(c => { const all = variationsOf(c), done = all.filter(x => passedOf(ctx, x)).length; return { label: c.name, value: `${done} of ${all.length}`, share: done / all.length }; }),
    lines: [l.note], table: [], note: '' };
}
/** A lesson's card: its track, world and car, its target, the best and the assists, its task and its tip. */
function lessonInfo(ctx: MenuContext, q: Lesson): Card {
  const d = courseById(q.leg.course), best = ctx.figure?.(q) ?? null, bar = q.goal.kind === 'pace' && !ctx.bar ? null : (ctx.bar ?? (x => barOf(x, 0)))(q);
  return {
    title: q.name, sub: `${d?.name ?? ''}${q.leg.short ? ' SPRINT' : ''} · ${(WORLDS.find(w => w.id === q.world) ?? EARTH).name} · ${(VEHICLES.find(v => v.id === q.car) ?? VEHICLES[0]!).name}`, route: null,
    facts: [{ label: 'Target', value: bar === null ? `${q.goal.kind === 'pace' ? Math.round(q.goal.share * 100) : 0}% of the pace` : figureText(q, bar) }, { label: 'Best', value: best !== null ? figureText(q, best) : passedOf(ctx, q) ? 'Passed · no best time yet' : 'Not passed yet' },
      // fixed by the lesson (school.ts: lessonAssists); the anti-lag is the setup's, and is not said
      { label: 'Assists', value: assistText({ ...lessonAssists(q), antilag: undefined }) }],
    lines: [q.task, q.tip], table: [], note: '',
  };
}

/** The lab: each part of the physics on a switch. It is part of the choice, so Esc on the hub's child keeps it as a
 *  setup's changes are kept. */
function labLines(s: MenuState): Line[] {
  const c = s.choice, done = () => leave(s, true), off = labOf(c.lab);
  return [
    ...LAB_KEYS.map(k => {
      const on = !off.includes(k);
      return line({ id: k, label: LAB_LABELS[k], value: on ? 'On' : 'Off', gauge: { steps: 2, at: on ? 1 : 0, built: 1 }, step: d => d > 0 === on ? null : withChoice(s, { ...c, lab: labToggle(c.lab, k) }), enter: done, note: LAB_NOTES[k] });
    }),
    line({ id: 'done', label: 'Done', action: true, enter: done, note: '' }),
  ];
}
function labCard(s: MenuState, l: Line): Card {
  const lab = s.choice.lab;
  return {
    title: 'Lab', sub: lab ? sentence(labWords(lab)) : 'Everything on', route: null, facts: [], table: [],
    lines: [LAB_NOTE, 'Press T while driving to see the steering, each wheel\'s load and slip, and the forces on the car.', 'The test tracks are the last of the stages: a straight, jumps and open ground.'],
    note: l.note,
  };
}

const hasTurbo = (v: Vehicle): boolean => v.powertrain === 'combustion' && v.turbo > 0;
/** The driver's aids, each on a gauge of its levels. They are the page's, so Esc does not put them back. */
function assistLines(s: MenuState): Line[] {
  const done = () => leave(s, true);
  const to = (k: AssistKey, x: number | undefined): MenuState | null => x === undefined || x === s.prefs[k] ? null : { ...s, prefs: { ...s.prefs, [k]: x } };
  return [
    ...ASSIST_KEYS.map(k => line({
      id: k, label: ASSIST_LABELS[k], value: ASSIST_LEVELS[s.prefs[k]] ?? '', gauge: { steps: ASSIST_STEPS.length, at: ASSIST_STEPS.indexOf(s.prefs[k]), built: STANDARD },
      step: d => to(k, ASSIST_STEPS[ASSIST_STEPS.indexOf(s.prefs[k]) + d]), enter: done, note: ASSIST_NOTES[k],
    })),
    // how much a hit hurts the car (AY of docs/PLAN.md): Realistic, as before, or Gentle
    line({
      id: 'damage', label: 'Damage', value: DAMAGE_NAMES[s.prefs.damage] ?? '', group: 'Damage', gauge: { steps: DAMAGE_NAMES.length, at: s.prefs.damage, built: 0 },
      step: d => { const x = s.prefs.damage + d; return x < 0 || x >= DAMAGE_NAMES.length ? null : { ...s, prefs: { ...s.prefs, damage: x } }; }, enter: done, note: DAMAGE_NOTE,
    }),
    line({ id: 'done', label: 'Done', action: true, enter: done, note: '' }),
  ];
}
function assistCard(s: MenuState, l: Line): Card {
  const turbo = hasTurbo(resolve(s.choice).base);
  return {
    title: 'Assists', sub: assistText(s.prefs, turbo), route: null, facts: [...ASSIST_KEYS.map(k => ({ label: ASSIST_LABELS[k], value: ASSIST_LEVELS[s.prefs[k]] ?? '' })), { label: 'Damage', value: DAMAGE_NAMES[s.prefs.damage] ?? '' }], table: [],
    lines: ['A best time says which assists it was set with.'],
    note: l.off || l.note,
  };
}

// ---- the lab's panel, while driving ----

/** A row of the lab's panel: what it sets and what that is now, the group's name on the first row of each, and whether
 *  the keys are on it. */
export interface LiveRow { id: string; label: string; value: string; group: string; on: boolean }
export type LiveKey = 'up' | 'down' | 'left' | 'right';
/** Everything that the lab changes without another road, on one list: the rows of the screens that set it, so that
 *  the panel and the pause step alike. Not the track, which is another road, nor a row with nothing to step. A row's
 *  id has its group before it, as the physics' Damage and the assists' are two things. */
function liveLines(s: MenuState): Line[] {
  const r = resolve(s.choice);
  const groups: [string, Line[]][] = [
    ['Drive', [...driveOnLines(s, r), ...conditionLines(s, rowsOf(s.choice))]],
    // (the world is two rows up, so the preset need not name it)
    ['Setup', setupLines(s).map(l => l.id === 'preset' ? { ...l, value: presetName(s.preset, r, true) } : l)],
    ['Physics', labLines(s)], ['Assists', assistLines(s)],
  ];
  return groups.flatMap(([name, lines]) => lines.filter(l => l.steps).map((l, i) => ({ ...l, id: `${name.toLowerCase()}:${l.id}`, group: i ? '' : name })));
}
/** The panel's rows as they are shown. */
export function liveRows(s: MenuState): LiveRow[] {
  const lines = liveLines(s), at = focusIn(lines, s.focus);
  return lines.map((l, i) => ({ id: l.id, label: l.label, value: l.value, group: l.group, on: i === at }));
}
/** A key on the panel: up and down go through its rows and round past its ends; left and right change the one it is
 *  on, as ← → do on the row's own screen. */
export function pressLive(s: MenuState, key: LiveKey): MenuState {
  const lines = liveLines(s), n = lines.length, i = focusIn(lines, s.focus), l = lines[i]!;
  if (key === 'up' || key === 'down') return { ...s, focus: lines[(i + (key === 'up' ? n - 1 : 1)) % n]!.id };
  return l.step?.(key === 'left' ? -1 : 1) ?? s;
}

// ---- the screens ----

function linesOf(s: MenuState, ctx: MenuContext): Line[] {
  switch (s.screen) {
    case 'home': return homeLines(s, ctx);
    case 'first': return firstLines(s);
    case 'pause': return pauseLines(s, ctx);
    case 'result': return resultLines(s, ctx);
    case 'options': return optionLines(s);
    case 'hub': return hubLines(s, ctx);
    case 'event': return eventLines(s, ctx);
    case 'map': return mapLines(s);
    case 'custom': return customLines(s);
    case 'stage': return stageLines(s, ctx);
    case 'shelf': return shelfLines(s, ctx);
    case 'own': return ownLines(s);
    case 'car': return carLines(s);
    case 'setup': return setupLines(s);
    case 'assists': return assistLines(s);
    case 'lab': return labLines(s);
    case 'school': return schoolLines(s, ctx);
    case 'chapter': return chapterLines(s, ctx);
    case 'lesson': return lessonLines(s, ctx);
    case 'notebook': return notebookLines(s, ctx);
    case 'quiz': return quizLines(s);
  }
}
/** The focused row's place: where its id is gone (the stage of the day's tile, with no day), the first row. */
function focusIn(lines: readonly Line[], id: string): number {
  return Math.max(0, lines.findIndex(l => l.id === id));
}

const TITLES: Record<ScreenId, string> = { home: 'Hairpin Theory', first: 'Hairpin Theory', pause: 'Paused', result: 'Finish', options: 'Options', hub: 'Time trial', event: 'Rally', map: 'World', custom: 'Custom world', stage: 'Stage', shelf: 'Stages', own: 'Own stage', car: 'Car', setup: 'Setup', assists: 'Assists', lab: 'Physics', school: 'Driving school', chapter: 'Lessons', lesson: 'Lesson', notebook: 'Notebook', quiz: 'Lesson' };
const MOVE: KeyHint = { key: '↑ ↓', does: 'move' }, CHANGE: KeyHint = { key: '← →', does: 'change' };
function keysOf(s: MenuState, ctx: MenuContext): KeyHint[] {
  // Esc goes one level up (pressMenu): on the pause it is Resume; on the home with no run behind and nothing over it, none
  const run: KeyHint[] = s.opened.length || ctx.running && s.screen === 'home' ? [{ key: 'Esc', does: 'back' }] : s.screen === 'pause' ? [{ key: 'Esc', does: 'resume' }] : [];
  if (s.screen === 'home') return [{ key: '↑ ↓ ← →', does: 'move' }, { key: 'Enter', does: 'select' }, ...run];
  if (s.screen === 'first') return [{ key: 'Enter', does: s.focus === 'menu' ? 'menu' : 'drive' }, MOVE];
  if (s.screen === 'pause') return [MOVE, { key: 'Enter', does: 'select' }, ...run];
  if (s.screen === 'result') return [MOVE, { key: 'Enter', does: 'select' }, { key: 'Esc', does: 'hide' }];
  if (s.screen === 'options') return [MOVE, CHANGE, { key: 'Esc', does: 'done' }];
  if (s.screen === 'hub') return [MOVE, CHANGE, { key: 'Enter', does: s.focus === 'start' ? 'start' : 'open' }, ...run];
  if (s.screen === 'lesson') return [MOVE, CHANGE, { key: 'Enter', does: 'select' }, { key: 'Esc', does: 'back' }];
  if (s.screen === 'school') return [MOVE, { key: 'Enter', does: 'open' }, { key: 'Esc', does: 'back' }];
  if (s.screen === 'chapter') return [MOVE, { key: 'Enter', does: lessonOf(s.focus)?.setup ? 'open' : 'start' }, { key: 'Esc', does: 'back' }];
  if (s.screen === 'notebook') return [MOVE, { key: 'Enter', does: 'open' }, { key: 'Esc', does: 'back' }];
  if (s.screen === 'quiz') return [MOVE, { key: 'Enter', does: 'choose' }, { key: 'Esc', does: 'back' }];
  if (s.screen === 'map') return [{ key: '← →', does: 'worlds' }, { key: '↑ ↓', does: 'custom world' }, { key: 'Enter', does: s.focus === CUSTOM ? 'set up' : 'select' }, { key: 'Esc', does: 'cancel' }];
  // a rally's stages, to read
  if (s.screen === 'stage' && rallyOf(s.choice)) return [MOVE, { key: 'Enter/Esc', does: 'back' }];
  if (s.screen === 'stage') return [{ key: '↑ ↓ ← →', does: 'move' }, { key: 'Enter', does: s.focus === 'own' ? 'set up' : 'open' }, { key: 'Esc', does: 'back' }];
  if (s.screen === 'shelf') return [{ key: '↑ ↓ ← →', does: 'move' }, { key: 'Enter', does: ['direction', 'length', 'ground'].includes(s.focus) ? 'change' : 'select' }, { key: 'Esc', does: 'cancel' }];
  if (CHOOSE_ONE.includes(s.screen)) return [MOVE, { key: 'Enter', does: 'select' }, { key: 'Esc', does: 'cancel' }];
  // the custom world and a stage of your own: Enter keeps what is set there and goes back to the hub, Esc to the map or the stages
  if (s.screen === 'custom' || s.screen === 'own') return [MOVE, CHANGE, { key: 'Enter', does: 'done' }, { key: 'Esc', does: 'back' }];
  return [MOVE, CHANGE, { key: 'Enter/Esc', does: 'done' }];
}

/** The screens with the whole choice at their foot: those that set a part of it, away from the rows that say the rest.
 *  Until 2026-12-14 every screen had it: the options and a lesson named a stage that was not about to be driven. */
const FOOTED: readonly ScreenId[] = ['event', 'map', 'custom', 'stage', 'shelf', 'own', 'car', 'setup', 'lab'];
/** What a state shows. */
export function screenOf(s: MenuState, ctx: MenuContext): Screen {
  const lines = linesOf(s, ctx), focus = focusIn(lines, s.focus), l = lines[focus]!;
  if (s.screen === 'quiz') return quizScreen(s, ctx, lines, focus);
  let card: Card;
  switch (s.screen) {
    case 'home': case 'first': card = { title: '', sub: '', route: null, facts: [], lines: [], table: [], note: '' }; break;
    case 'pause': case 'hub': card = hubCard(s, ctx); card.note = l.off || l.note || card.note;
      // the lab's pause: what was measured of each way the car was (figures.ts)
      if (s.screen === 'pause' && inLab(s.choice) && ctx.figures?.length) card.table = ctx.figures;
      break;
    case 'result': card = resultCard(s, ctx, l); break;
    case 'options': card = { title: 'Options', sub: '', route: null, facts: [], lines: ['Saved on this device.'], table: [], note: l.note }; break;
    case 'event': card = eventCard(s, ctx); break;
    case 'map': card = mapCard(s, l); break;
    case 'custom': card = customCard(s, l); break;
    case 'stage': card = rallyOf(s.choice) ? stageCard(s, ctx, l) : shelfCard(s, ctx, l); break;
    case 'shelf': card = stageCard(s, ctx, l); break;
    case 'own': card = ownCard(s, ctx, l); break;
    case 'car': card = carCard(s, l); break;
    case 'setup': card = setupCard(s, l); break;
    case 'assists': card = assistCard(s, l); break;
    case 'lab': card = labCard(s, l); break;
    case 'school': card = schoolCard(ctx, l); break;
    case 'chapter': card = lessonCard(ctx, lessonOf(l.id)!, l.note); break;
    case 'lesson': card = lessonCard(ctx, briefOf(s), l.note, settingWords(s, briefOf(s))); break;
    case 'notebook': card = notebookCard(ctx, l); break;
  }
  const rows = lines.map(rowOfLine);
  const f = s.screen === 'result' && !ctx.verdict ? ctx.finish : null, judged = s.screen === 'result' ? ctx.verdict : null;
  const brief = s.screen === 'lesson' ? briefOf(s) : null, chapter = s.screen === 'chapter' ? chapterOf(lessonOf(l.id)!) : null;
  const shelf = s.screen === 'shelf' ? s.shelf ?? 'here' : null, home = resolve(s.choice).home;
  const title = judged ? (judged.passed ? 'Passed' : 'Not yet') : f ? f.clock(f.time) : s.screen === 'hub' || s.screen === 'event' && portalTrack(s.choice.rally) ? eventName(s.choice).split(' · ')[0]! : brief ? brief.name : chapter ? chapter.name : shelf ? shelfName(shelf, home) : TITLES[s.screen];
  return {
    id: s.screen, title, sub: s.screen === 'setup' ? weighs(s.choice) : shelf ? shelfAbout(shelf, home) : s.screen === 'home' || s.screen === 'first' ? 'Rally stages on five worlds.' : judged ? judged.text.replace(/^(Passed|Not yet) · /, '') : f ? resultWords(f) : brief ? lessonSub(brief) : chapter ? `${variationsOf(chapter).filter(x => passedOf(ctx, x)).length} of ${variationsOf(chapter).length} passed` : '', rows, focus, tiles: tiled(s), card,
    chart: s.screen === 'map' ? { focus: l.id, chosen: changed(s.choice) ? CUSTOM : s.choice.world, custom: customText(s.custom) } : null,
    footer: s.screen === 'home' ? l.note : FOOTED.includes(s.screen) ? choiceLine(s.choice) : '', keys: keysOf(s, ctx), back: s.opened.length > 0 || ctx.running && (s.screen === 'home' || s.screen === 'pause') || s.screen === 'result',
    // a rally's path, on the pause, as the rally under way has it (what is driven has its stages on its card)
    path: s.screen === 'pause' ? ctx.path ?? [] : [],
    wide: s.screen === 'map' || !!card.answer || (s.screen === 'hub' || s.screen === 'event') && !!rallyOf(s.choice),
    // on the chart always; in the other lists to choose one from it is drawn for a finger only (ui/menu.ts)
    confirm: s.screen === 'map' ? l.id === CUSTOM ? 'Set the custom world' : `Choose ${l.label}` : chapter ? lessonOf(l.id)?.setup ? 'Open lesson' : 'Start lesson' : l.pick ? l.id === 'own' ? 'Set up your stage' : `Choose ${l.size ? l.value : l.label}` : '',
    pointed: s.screen === 'map',
    preview: s.screen === 'setup' ? previewOf(s) : s.screen === 'lesson' ? lessonPreview(s) : null,
    dialog: null,
  };
}
const rowOfLine = ({ id, label, value, steps, gauge, group, off, current, action, detail, tag, size, route }: Line): MenuRow => ({ id, label, value, steps, gauge, group, off, current, action, detail, tag, size, ...(route ? { route } : {}) });
/** The question before a step, as a dialog over the screen it is started from (its chapter's steps, its own screen, or
 *  the result of the lesson before it), which is as it was under it. */
function quizScreen(s: MenuState, ctx: MenuContext, lines: readonly Line[], focus: number): Screen {
  const from = leave(s, true).state, under = screenOf(from.screen === 'quiz' ? { ...s, screen: 'chapter', focus: briefOf(s).id } : from, ctx), q = briefOf(s);
  return { ...under, id: 'quiz', keys: keysOf(s, ctx), confirm: '',
    dialog: { over: under.id, title: `${q.name} · Guess before you drive`, text: q.quiz?.question ?? '', note: 'Choose the closest. The result gives the answer.', rows: lines.map(rowOfLine), focus } };
}

/** Moves the keys to a row: in a list to choose one from, that chooses what it holds, if it can be chosen. */
function focusOn(s: MenuState, lines: readonly Line[], i: number): MenuState {
  const l = lines[i];
  if (!l) return s;
  const t = { ...s, focus: l.id };
  return l.pick && !l.off ? l.pick(t) : t;
}

/** What a key does to a state; `repeat`, when the keyboard repeats a key that is held, which goes on only on a slider. */
export function pressMenu(s: MenuState, key: MenuKey, ctx: MenuContext, repeat = false): MenuResult {
  const lines = linesOf(s, ctx), i = focusIn(lines, s.focus), l = lines[i]!, n = lines.length;
  // a key held down goes on only where it slides: ← → on a slider; elsewhere it does what it did once
  if (repeat && !((key === 'left' || key === 'right') && l.slide)) return none(s);
  if (key === 'back') {
    // Back goes one level up, always (the user, 2026-12-14: AS of docs/PLAN.md). The top is the pause while a run is in
    // progress and the home otherwise: on the pause Back is Resume and on the home it does nothing, so that no key
    // leaves the menu for a run that is still paused. The home that a row went to one way (the result's Main menu and
    // Driving school, the first visit's Menu) has the pause over it while a run is in progress. The result hides, to
    // show the car where it stopped, as it did: the run behind it is over.
    if (!s.opened.length) {
      if (s.screen === 'pause') return { state: s, act: 'resume' };
      if (s.screen === 'result') return { state: s, act: 'back' };
      if (ctx.running && s.screen === 'home') return none({ ...openMenu(ctx.runChoice ?? s.choice, true, false, s.prefs), focus: 'home' });
      return none(s);
    }
    const to = leave(s, !CHOOSE_ONE.includes(s.screen));
    // from a rally back to the rallies: what was set for it (its car, its setup) is what Esc there puts back
    return s.screen === 'hub' && to.state.screen === 'event' ? none(commit(to.state)) : to;
  }
  if (tiled(s) && key !== 'enter') return none(focusOn(s, lines, tileStep(lines, i, key)));
  if (s.screen === 'map' && key !== 'enter') return none(focusOn(s, lines, lines.findIndex(x => x.id === atlasStep(l.id, key))));
  if (key === 'up' || key === 'down') return none(focusOn(s, lines, (i + (key === 'up' ? n - 1 : 1)) % n));
  if (key === 'left' || key === 'right') return none(l.step?.(key === 'left' ? -1 : 1) ?? s);
  if (l.off) return none(s);
  if (l.enter) return l.enter();
  return none(l.step?.(1) ?? s);
}

/** The pointer came to a row: the keys go to it, as ↑ ↓ would take them, and nothing more, so that its card can be
 *  read without choosing it (the user, 2026-12-14: a click on a rally entered it "when I just want to read the
 *  description"). In a list to choose one from that chooses what the row holds, as the keys do, and Esc puts it back. */
export function hoverMenu(s: MenuState, row: number, ctx: MenuContext): MenuResult {
  const lines = linesOf(s, ctx), l = lines[row];
  return none(l && l.id !== s.focus ? focusOn(s, lines, row) : s);
}
/** The pointer came to a body on the chart: as a key that goes to it. */
export function hoverBody(s: MenuState, id: string, ctx: MenuContext): MenuResult {
  const lines = linesOf(s, ctx), i = lines.findIndex(l => l.id === id);
  return none(s.screen === 'map' && i >= 0 && id !== s.focus ? focusOn(s, lines, i) : s);
}

/** A click on a row: on its ◂ or ▸ (−1, 1) it steps; elsewhere it moves the keys to it and does what Enter does, but
 *  on a row that steps where Enter means done, it steps. A finger (`touch`) has no pointer to come to a row with: in
 *  a list to choose one from, its first tap on a row moves the keys there, so that the card can be read, and a tap
 *  on that row again, or on the card's button, is Enter. */
export function clickMenu(s: MenuState, row: number, part: -1 | 0 | 1, ctx: MenuContext, touch = false): MenuResult {
  const lines = linesOf(s, ctx), t = focusOn(s, lines, row), l = lines[row];
  if (!l) return none(s);
  if (touch && !part && l.pick && l.id !== s.focus) return none(t);
  if (part) return pressMenu(t, part < 0 ? 'left' : 'right', ctx);
  return pressMenu(t, l.step && !l.action && !['hub', 'stage', 'shelf'].includes(s.screen) ? 'right' : 'enter', ctx);
}

/** A press on a row's slider `share` of the way along it, 0 to 1, or a drag over it: the keys go to the row, and its
 *  setting to the step nearest there. On a row that does not slide, the keys go to it. */
export function slideMenu(s: MenuState, row: number, share: number, ctx: MenuContext): MenuResult {
  const t = focusOn(s, linesOf(s, ctx), row), l = linesOf(t, ctx)[row];
  return none(l?.slide?.(share) ?? t);
}

/** A body on the chart was clicked: the keys go to it, and it is chosen; clicked again, it is as Enter on it. */
export function pickBody(s: MenuState, id: string, ctx: MenuContext): MenuResult {
  if (s.screen !== 'map') return none(s);
  if (id === s.focus) return pressMenu(s, 'enter', ctx);
  const lines = linesOf(s, ctx);
  return none(focusOn(s, lines, lines.findIndex(l => l.id === id)));
}
