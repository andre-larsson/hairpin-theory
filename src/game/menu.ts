// The menu as data: which screen is open, the row the keys are on, the choice it holds and what the driver means by the
// setup; what a screen shows (its rows, the card beside them, the line at its foot and its keys); and what a key does to
// it. The page (src/main.ts) hands it what it cannot know: today's date, whether a run is in progress behind it, the
// best times and the stages' routes; src/ui/menu.ts draws a screen. Nothing here needs a browser.
//
//   home    where the menu opens with nothing behind it: tiles, each a thing to drive (the choice as it is, the stage
//           of the day, a rally, any stage, the driving school), and under them the options and the lab
//   pause   where it opens over a run: go on, start the stage again, the assists, the options, and the home
//   hub     what is driven, before it is: the choice, a row for each part of it, and START
//   options the cameras' field of view and shake and the gamepad's rumble, which are the page's and not the choice's
//           (prefs.ts)
//   event   a time trial, a rally, or the stage of the day
//   map     the worlds on a chart (atlas.ts), and a world of the driver's own off it
//   custom  that world: the world it is based on, and its gravity, its air and its temperature
//   stage   the stages, those under a dome and a stage of the driver's own; in a rally, its stages, to read
//   own     a stage of the driver's own (own.ts)
//   car     the four cars
//   assists the driver's aids, each at its level (assists.ts): the page's, as the camera's settings are
//   lab     parts of the physics on a switch, for testing (lab.ts): part of the choice
//   setup   the preset, the car set up for the world, the rear wing, the driver's setup and the build
//
// In a list to choose one from (event, map, stage, car), moving to a row chooses what it holds, so that the card and
// the picture follow; Enter keeps it and goes back, and Esc puts back what was chosen when the screen opened. What
// cannot be chosen can be moved to, to read why, and chooses nothing. On a screen where the driver sets things (custom,
// own, setup), each change is made as the keys make it, and Enter and Esc go back. From the custom world and a stage of
// the driver's own, Enter goes on back to the hub, so that what was set there is kept (on the map or the stages, Enter
// on it would open it again); Esc goes back one screen. Each screen goes back to the one it was opened from, on the row
// that opened it (the assists and the options open from two places); Esc on the first screen goes back to the run, if
// one is behind the menu. On the home the keys move over the tiles and choose nothing: a tile's choice is made by
// Enter, so that the picture behind is not built again for each tile passed.

import { EARTH, WORLDS, ownWorld, type Conditions, type Environment } from '../sim/environment.ts';
import { DOME_FLOOR, type Land } from '../sim/land.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, MOUNTAIN_STAGES, ROAD_STAGES, SPRINT, STAGES, sprintOf, sprintable, type StageDef } from '../sim/stage.ts';
import { BUILD_KEYS, TUNE_KEYS, VEHICLES, limitSpeed, setUpFor, withBuild, withTune, type Tune, type Vehicle } from '../sim/vehicle.ts';
import { landStage } from '../sim/world.ts';
import { ATLAS, CUSTOM, atlasStep, worldFacts } from './atlas.ts';
import {
  buildOf, buildRows, buildWhy, celsius, planetRows, planetWhy, presetOf, rallyKeyOf, reasonsOf, recommendationOf, recommendedChoice, resolve, rowsOf,
  stepRow, trackIn, trackRows, trackWhy, tuneOf, tuneRows, tuneWhy, type Choice, type Item, type Preset, type Run,
  firstCourse, legLine, rallyRuns, practises, sameChoice, sprints,
} from './choice.ts';
import { dayStage } from './daily.ts';
import { ANTILAG_NOTE, ASSIST_KEYS, ASSIST_LABELS, ASSIST_LEVELS, ASSIST_NOTES, ASSIST_STEPS, NO_TURBO, STANDARD, assistText, type AssistKey } from './assists.ts';
import { LAB_KEYS, LAB_LABELS, LAB_NOTES, labOf, labToggle, labWords } from './lab.ts';
import { TEST_GROUNDS, TEST_KINDS, TEST_NOTES, testStage, type TestKind } from './proving.ts';
import { CALL_STEPS, DEFAULT_PREFS, DUCK_STEPS, FOV_STEPS, LEVEL_STEPS, RUMBLE_STEPS, SHAKE_STEPS, callsName, fovName, shakeName, type Prefs } from './prefs.ts';
import { FIRST_TRACK } from './own.ts';
import { RALLIES, courseById, legsOf, rallyPath, type PathStep, type RallyDef } from './rally.ts';
import { LESSONS, barOf, figureText, lessonOf, type Lesson } from './school.ts';
import { RIVALS } from './rivals.ts';
import type { Standing } from './race.ts';
import type { Route } from './route.ts';

export type ScreenId = 'home' | 'first' | 'pause' | 'result' | 'options' | 'hub' | 'event' | 'map' | 'custom' | 'stage' | 'own' | 'car' | 'build' | 'setup' | 'assists' | 'lab' | 'school';
export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'enter' | 'back';
/** What the page must do after a key: drive the choice, go on with the run that is paused behind the menu, go back to
 *  that run as it was (paused, or on a rally's screen), start its stage again, or nothing. */
export type MenuAct = 'none' | 'drive' | 'resume' | 'back' | 'lesson' | 'restart' | 'replay';

/** The driver's own rear wing and setup, kept while a preset is chosen, so that it can be chosen again. */
export type OwnSetup = Pick<Choice, 'wing' | keyof Tune>;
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
  /** The driver's own car, kept while a car as built is chosen. */
  /** The cars of the driver's own, each one of the four built otherwise (one as built is not built yet), at most
   *  GARAGE_MOST of them; `slot` is the one the build screen builds, and `garage` is that one. */
  cars: readonly Garage[]; slot: number; garage: Garage;
  /** The row the keys are on, by its id. */
  focus: string;
  /** What was kept when each screen on the way here opened, and the screen and the row it was opened from: the first
   *  screen's child first. */
  opened: Opened[];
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
  clock(seconds: number): string; delta(seconds: number): string;
}
export interface MenuContext {
  /** The run behind the menu is at its result: the result screen's. */
  finish?: Finish | null;
  /** The rally under way behind the menu, as a path (rally.ts: rallyPath): the pause's. */
  path?: PathStep[];
  /** The lesson behind the menu was judged: its id, whether it passed, and the verdict in words (school.ts). */
  verdict?: { lesson: string; passed: boolean; text: string } | null;
  /** Today, YYYY-MM-DD, in UTC: the stage of the day's. */
  today: string;
  /** A run is in progress behind the menu: the driver started it and it has not reached its result, or a rally is
   *  under way. */
  running: boolean;
  /** Why the run behind the menu cannot start its stage again (a rally's stage is driven once), or '' where it can. */
  norestart?: string;
  /** The run behind the menu is practice (choice.ts: practises; not a lesson's, whose choice is the driver's as it
   *  was): the pause has its setup, which the run takes as it goes on. */
  retune?: boolean;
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
  bar?(lesson: Lesson): number;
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
  /** On a tile: a picture behind it, by its name (as a card's), or none. */
  picture?: string;
}
/** A thing that the card says: "Gravity", "3.71 m/s²", and for a bar, its share of the largest, 0 to 1. */
export interface Fact { label: string; value: string; share?: number }
export interface Card {
  title: string; sub: string;
  /** A picture of what the card is about, by its name in src/pictures/ ("north-cut.moon" for a stage or a world, "car.classic" for a car), or none. */
  picture?: string;
  route: Route | null;
  facts: Fact[];
  lines: string[];
  /** A table, a row of cells each, with the driver's row marked; a row of one cell is a heading, and a row with `head`
   *  names the columns. */
  table: { cells: string[]; mark: boolean; head?: boolean }[];
  note: string;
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
  /** A button on the card that does what Enter does, in words ("Choose Mars"): where a pointer has no other clear
   *  way to keep what is shown; else ''. */
  confirm: string;
}
export interface MenuResult { state: MenuState; act: MenuAct; /** With 'lesson': the lesson of the driving school to drive. */ lesson?: string }

// ---- what a choice is ----

/** "the Moon", "Mars". */
const the = (w: Environment): string => w.id === 'moon' ? 'the Moon' : w.name;
/** The world a choice runs on, in a sentence: "the Moon", or "this world" for a world of the driver's own. */
const placeOf = (r: Run): string => r.world === r.home ? the(r.home) : 'this world';
/** Whether a custom world is another than the world it is based on: more or less air on a world with none is not. */
const changed = (c: Custom): boolean => !!c.gravity || !!c.temperature || c.air !== 1 && (WORLDS.find(w => w.id === c.world) ?? EARTH).airDensity > 0;
const customOf = (c: Choice): Custom => ({ world: c.world, gravity: c.gravity, air: c.air, temperature: c.temperature });
const trialOf = (c: Choice): Trial => ({ stage: c.stage, land: c.land, track: c.track, reverse: c.reverse });
const ownOf = (c: Choice): OwnSetup => ({ wing: c.wing, ride: c.ride, springs: c.springs, brakes: c.brakes, diff: c.diff, gearing: c.gearing });
const keptOf = (s: Kept): Kept => ({ choice: s.choice, preset: s.preset, own: s.own, custom: s.custom, trial: s.trial });
const rallyOf = (c: Choice): RallyDef | undefined => RALLIES.find(x => x.id === c.rally);
const firstOf = (x: RallyDef): number => firstCourse(x);
/** The event of a choice: a time trial, a rally by its id, or the stage of the day. */
const eventOf = (c: Choice): string => c.rally ? 'rally:' + c.rally : c.day && !c.track && !c.test ? 'day' : 'trial';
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
  const r = resolve(c), x = rallyOf(c), parts = [r.home.name.toUpperCase() + (changed(c) ? ' · CUSTOM' : '')];
  if (x) parts.push(x.name, `${stagesIn(x)} stages in ${x.loops.length} sections`);
  else parts.push(r.def.name, lengthOf(r.def, r.world.land) + (r.def.dome ? ' under a dome' : '') + (eventOf(c) === 'day' ? ', the stage of the day' : ''));
  parts.push(r.base.name.toUpperCase());
  const w = conditionsText(r);
  if (w) parts.push(w);
  return parts.join(' · ');
}

/** The power of a car, W: its engine's most, from its torque's points, or its motors' together. */
function powerOf(v: Vehicle): number {
  return v.powertrain === 'electric' ? (v.front?.power ?? 0) + (v.rear?.power ?? 0) : Math.max(...v.torque.map(([rpm, nm]) => nm * rpm * Math.PI / 30));
}
/** A car as it runs in a choice's world: in the driver's build, and set up for the gravity if the choice says so; no
 *  wing, as built. */
function carHere(c: Choice, r: Run, v: Vehicle): Vehicle {
  const built = withBuild(v, { mass: c.mass, power: c.power, grip: c.grip });
  return c.setUp ? setUpFor(built, r.env.gravity) : built;
}

/** One line for each world, of what driving there is like, from what environment.ts says of it. */
const WORLD_LINES: Readonly<Record<string, string>> = {
  earth: 'Gravel, snow and tarmac through forest, in rain, fog or the dark: the world the cars were built for.',
  moon: 'A sixth of Earth\'s gravity and no air: every speed is lower, nothing cools the brakes but their glow, and only the electric car runs.',
  mars: 'Three-eighths of Earth\'s gravity, in air a sixtieth as thick and with no oxygen to burn, and storms of dust.',
  titan: 'A seventh of Earth\'s gravity under air four and a half times as thick: drag and downforce count for more than anywhere.',
  lhs1140b: 'Nearly twice Earth\'s gravity, on snow over a frozen ocean, under a red dwarf that stands still in the sky.',
};
/** A world's facts for its card (atlas.ts: worldFacts), each once: what it is goes under the card's title, and the
 *  line of how it drives is the card's own. The custom world is nowhere, even while it is a world as it is. */
function factsOf(w: Environment, custom = false): { facts: Fact[]; driving: string } {
  const all = worldFacts(w), apart = ['Body', 'Driving', ...(custom ? ['Distance'] : [])];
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
/** In a row of numbers in rising order, from a number `x` that is between its steps (an address's ?mass=1.1), the
 *  item past it that way; -1 where there is none. */
const past = (items: readonly Item[], key: 'gravity' | 'air' | 'temperature' | 'mass' | 'power' | 'grip', x: number, dir: 1 | -1): number =>
  dir > 0 ? items.findIndex(i => !i.off && i.choice[key] > x) : items.findLastIndex(i => !i.off && i.choice[key] < x);
/** Steps through a list round past its ends, from `at`. */
const cycle = <T>(list: readonly T[], at: number, dir: 1 | -1): T => list[((at < 0 ? (dir > 0 ? -1 : 0) : at) + dir + list.length) % list.length]!;

/** The screens where the driver chooses one thing, which Esc puts back as it was. */
const CHOOSE_ONE: readonly ScreenId[] = ['event', 'map', 'stage', 'car'];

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
function withPreset(s: MenuState, p: Preset): MenuState {
  if (p === 'recommended') return settle({ ...s, preset: p });
  if (p === 'built') return settle({ ...s, preset: p, choice: { ...s.choice, wing: -1, ride: 0, springs: 0, brakes: 0, diff: 0, gearing: 0 } });
  return settle({ ...s, preset: p, choice: { ...s.choice, ...(s.own ?? ownOf(s.choice)) } });
}

function open(s: MenuState, screen: ScreenId, focus: string): MenuResult {
  return none({ ...s, screen, focus, opened: [...s.opened, { ...keptOf(s), screen: s.screen, focus: s.focus }] });
}
/** Back to the screen this one opened from, on its row: keeping what was chosen here, or putting back what was chosen
 *  when it opened. */
function leave(s: MenuState, keep: boolean): MenuResult {
  const was = s.opened[s.opened.length - 1], opened = s.opened.slice(0, -1);
  if (!was) return none(s);
  // the pause is the run's: back on it, the choice is the run's again, whatever was set on the way; but in practice the
  // setup set from it is kept, which the run takes when it goes on
  const kept = keep && (was.screen !== 'pause' || s.screen === 'setup' && practises(was.choice));
  return none({ ...s, ...(kept ? {} : keptOf(was)), screen: was.screen, focus: was.focus, opened });
}

/** The menu as it opens on a choice: on the home, on the tile that drives it; with a run in progress, on the pause, on
 *  RESUME. On a new visit the choice is the recommendation for it; else the preset is what the choice's wing and setup
 *  are. */
export function openMenu(c: Choice, running: boolean, fresh = false, prefs: Prefs = DEFAULT_PREFS, on: '' | 'result' | 'first' = '', kept: readonly Garage[] = []): MenuState {
  const preset: Preset = fresh ? 'recommended' : presetOf(c), { cars, slot } = garageWith(kept, c);
  return settle({ screen: on || (running ? 'pause' : 'home'), focus: on === 'result' ? 'retry' : running ? 'resume' : 'drive', choice: c, preset, own: preset === 'own' ? ownOf(c) : null, custom: customOf(c), trial: trialOf(c), opened: [], prefs, cars, slot, garage: cars[slot]! });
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
    line({ id: 'fov', label: 'FOV', value: fovName(s.prefs.fov), group: 'Camera', note: FOV_NOTE, ...setting(s, 'fov', FOV_STEPS, true) }),
    line({ id: 'shake', label: 'Shake', value: shakeName(s.prefs.shake), note: SHAKE_NOTE, ...setting(s, 'shake', SHAKE_STEPS) }),
    line({ id: 'rumble', label: 'Rumble', value: shakeName(s.prefs.rumble), group: 'Gamepad', note: RUMBLE_NOTE, ...setting(s, 'rumble', RUMBLE_STEPS) }),
    line({ id: 'voice', label: 'Co-driver', value: shakeName(s.prefs.voice), group: 'Sound', note: VOICE_NOTE, ...setting(s, 'voice', LEVEL_STEPS) }),
    line({ id: 'sounds', label: 'Other sounds', value: shakeName(s.prefs.sounds), note: SOUNDS_NOTE, ...setting(s, 'sounds', LEVEL_STEPS) }),
    line({ id: 'duck', label: 'Under calls', value: s.prefs.duck ? `−${Math.round(s.prefs.duck * 100)}%` : 'Off', note: DUCK_NOTE, ...setting(s, 'duck', DUCK_STEPS) }),
    line({ id: 'calls', label: 'Calls', value: callsName(s.prefs.calls), note: CALLS_NOTE, ...setting(s, 'calls', CALL_STEPS) }),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}

/** What a choice drives, in a line: "Earth · 6.4 km of gravel · Four-wheel drive". */
function driveLine(c: Choice): string {
  const r = resolve(c), x = rallyOf(c), place = r.home.name + (changed(c) ? ' · custom' : '');
  return [...(practises(c) ? ['Practice'] : []), ...(x && legsOf(x).every(q => q.world) ? [] : [place]), x ? `${stagesIn(x)} stages in ${x.loops.length} sections` : lengthOf(r.def, r.world.land), r.base.name, sentence(conditionsText(r))].filter(Boolean).join(' · ');
}
/** The home's tiles. A tile chooses on Enter and not as the keys pass it. Each opens its screen from the home, so Esc
 *  there comes back to its tile with the choice as it was. */
function homeLines(s: MenuState, ctx: MenuContext): Line[] {
  const c = s.choice, r = resolve(c), x = rallyOf(c), events = eventItems(s, ctx);
  // practice keeps no best time, and its tile says none
  const key = x ? rallyKeyOf(c) : r.key, best = practises(c) ? '' : ctx.best(key);
  /** Opens a screen from this tile, with an event chosen. */
  const to = (tile: string, screen: ScreenId, focus: string, e: EventItem | undefined): MenuResult => {
    const o = open({ ...s, focus: tile }, screen, focus).state;
    return none(e ? chooseEvent(o, e) : o);
  };
  const day = events.find(e => e.id === 'day'), trial = events.find(e => e.id === 'trial'), rallies = events.filter(e => e.id.startsWith('rally:'));
  const rally = rallies.find(e => e.id === eventOf(c)) ?? rallies[0];
  const dayRun = day ? resolve(day.choice) : null, dayBest = dayRun ? ctx.best(dayRun.key) : '';
  const passed = LESSONS.filter(q => ctx.figure?.(q) != null).length, next = LESSONS.find(q => ctx.figure?.(q) == null);
  const stages = COURSES.length + LAND_STAGES.length;
  return [
    line({
      id: 'drive', size: 'wide', label: best ? 'Drive again' : 'Drive', value: x ? x.name : r.def.name, detail: driveLine(c),
      // the home has no card for a note: over a run, the tile says what driving does to it
      tag: ctx.running ? 'The paused run ends' : best ? `Best ${best}` : '', enter: () => ({ state: s, act: 'drive' }),
    }),
    ...(day && dayRun ? [line({
      id: 'day', size: 'tile', label: 'Stage of the day', value: dayRun.def.name, detail: lengthOf(dayRun.def, dayRun.world.land), tag: dayBest ? `Best ${dayBest}` : 'No time yet',
      enter: () => to('day', 'hub', 'start', day), note: EVENT_NOTES.day,
    })] : []),
    line({
      id: 'rally', size: 'tile', label: 'Rally', value: x ? x.name : `${rallies.length} rallies`, detail: x ? `${stagesIn(x)} stages in ${x.loops.length} sections` : `Against ${RIVALS.length} rivals`,
      enter: () => to('rally', 'event', rally?.id ?? '', rally), note: EVENT_NOTES.rally,
    }),
    line({
      id: 'free', size: 'tile', label: 'Free drive', value: 'Any world', detail: `${WORLDS.length} worlds · ${stages} stages · ${VEHICLES.length} cars`,
      enter: () => to('free', 'hub', 'start', trial && { ...trial, choice: { ...trial.choice, practice: false } }), note: EVENT_NOTES.trial,
    }),
    line({
      id: 'practice', size: 'tile', label: 'Practice', value: 'Any stage', detail: 'No rivals · any setup',
      enter: () => to('practice', 'hub', 'start', trial && { ...trial, choice: { ...trial.choice, practice: true } }), note: EVENT_NOTES.practice,
    }),
    line({
      id: 'school', size: 'tile', label: 'School', value: next ? next.name : 'All passed', detail: `${passed} of ${LESSONS.length} passed`,
      enter: () => open({ ...s, focus: 'school' }, 'school', (next ?? LESSONS[0]!).id), note: SCHOOL_NOTE,
    }),
    line({ id: 'options', size: 'small', label: 'Options', enter: () => open({ ...s, focus: 'options' }, 'options', 'fov') }),
    line({ id: 'lab', size: 'small', label: 'Lab', value: c.lab ? sentence(labWords(c.lab)) : '', enter: () => open({ ...s, focus: 'lab' }, 'lab', LAB_KEYS[0]!), note: LAB_NOTE }),
  ];
}
/** Whether a screen's rows are tiles: the home, a first visit, and a time trial's stages. */
const tiled = (s: MenuState): boolean => s.screen === 'home' || s.screen === 'first' || s.screen === 'stage' && !rallyOf(s.choice);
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

function pauseLines(s: MenuState, ctx: MenuContext): Line[] {
  const r = resolve(s.choice);
  return [
    line({ id: 'resume', label: 'Resume', action: true, enter: () => ({ state: s, act: 'resume' }), note: 'Back to the run, where it was.' }),
    line({ id: 'restart', label: 'Restart stage', off: ctx.norestart ?? '', enter: () => ({ state: s, act: 'restart' }), note: 'The stage again, from its start: this run ends.' }),
    ...(ctx.retune ? [line({ id: 'setup', label: 'Setup', value: presetName(s.preset, r), enter: () => open(s, 'setup', 'preset'), note: 'Practice: the car goes on from where it is, set up anew, when the run goes on.' })] : []),
    line({ id: 'assists', label: 'Assists', value: assistText(s.prefs, hasTurbo(r.base)), enter: () => open(s, 'assists', 'abs'), note: ASSISTS_NOTE }),
    line({ id: 'options', label: 'Options', enter: () => open(s, 'options', 'fov'), note: 'The cameras\' field of view and shake, the gamepad\'s rumble, the co-driver\'s and the other sounds\' levels, and when the calls come.' }),
    line({ id: 'home', label: 'Main menu', enter: () => open(s, 'home', 'drive'), note: 'The run stays behind the menu, paused, until another starts.' }),
  ];
}

// The result of a time trial.

/** The stage after this one, in the list it is from: the stages and this world's landforms and domes, or the test
 *  tracks; after the last, the first. None for the stage of the day or a stage of the driver's own. */
function nextStage(c: Choice): StageItem | null {
  if (eventOf(c) !== 'trial' || c.track) return null;
  const all = stageItems(c, resolve(c)), list = all.filter(i => i.id !== 'own' && i.id.startsWith('test:') === !!c.test), at = list.findIndex(i => i.id === stageId(c));
  return at < 0 || list.length < 2 ? null : list[(at + 1) % list.length]!;
}
/** The school from a lesson's result, one way: the home, and its list of lessons over it. */
const toSchool = (s: MenuState, lesson: string): MenuResult => open({ ...s, screen: 'home', focus: 'school', opened: [] }, 'school', lesson);
function resultLines(s: MenuState, ctx: MenuContext): Line[] {
  const judged = ctx.verdict ? lessonOf(ctx.verdict.lesson) : undefined;
  if (judged) {
    // a lesson of the school: again, the lesson after it, or the list
    const after = LESSONS[LESSONS.indexOf(judged) + 1];
    return [
      line({ id: 'retry', label: 'Retry', action: !ctx.verdict!.passed || !after, enter: () => ({ state: s, act: 'restart' }), note: judged.tip }),
      line({ id: 'next', label: 'Next lesson', value: after?.name ?? '', action: ctx.verdict!.passed && !!after, off: after ? '' : 'This is the last lesson.', enter: () => ({ state: s, act: 'lesson', lesson: after!.id }), note: after ? `Next, ${after.name}: ${after.task}` : '' }),
      line({ id: 'school', label: 'Driving school', enter: () => toSchool(s, judged.id), note: 'The list of the lessons.' }),
      line({ id: 'home', label: 'Main menu', enter: () => none({ ...s, screen: 'home', focus: 'drive', opened: [] }), note: 'Leaves the lesson.' }),
    ];
  }
  const c = s.choice, next = nextStage(c);
  const why = eventOf(c) === 'day' ? 'The stage of the day is one stage.' : c.track ? 'A stage of your own has none after it.' : '';
  return [
    line({ id: 'retry', label: 'Retry', action: true, enter: () => ({ state: s, act: 'restart' }), note: 'The stage again, from its start.' }),
    line({ id: 'next', label: 'Next stage', value: next?.def.name ?? '', off: next ? '' : why || 'There is no other stage.', enter: () => ({ state: withChoice(s, next!.choice), act: 'drive' }), note: next ? `${next.def.name}, with the same car, on the same world.` : '' }),
    line({ id: 'replay', label: 'Watch replay', enter: () => ({ state: s, act: 'replay' }), note: 'The run again, from its record.' }),
    // one way: with no run in progress the picture follows the home's choice, so this run is not kept behind it
    line({ id: 'home', label: 'Main menu', enter: () => none({ ...s, screen: 'home', focus: 'drive', opened: [] }), note: 'Leaves this result.' }),
  ];
}
/** What the result's title says of the time: a first best, a new best, or how far from the best it was. */
function resultWords(f: Finish): string {
  if (f.fresh) return f.was ? `A new best · ${f.delta(f.time - f.was.time)}` : 'A first best time';
  return f.was ? `${f.delta(f.time - f.was.time)} on the best, ${f.clock(f.was.time)}` : '';
}
function resultCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const judged = ctx.verdict ? lessonOf(ctx.verdict.lesson) : undefined;
  if (judged) return { ...schoolCard(ctx, line({ id: judged.id, label: judged.name })), lines: [judged.task], note: l.off || l.note };
  const r = resolve(s.choice), f = ctx.finish;
  const base = { title: r.def.name, sub: `${r.base.name} · ${r.home.name}${changed(s.choice) ? ' · custom' : ''}`, route: null, lines: [] };
  if (!f) return { ...base, facts: [], table: [], note: l.off || l.note };
  // each split against the best run's time there, where that run kept its splits
  const versus = !!f.was && f.was.splits.length > 0;
  // with no splits (a run from along the stage) the time is said once, above
  const splits = f.splits.length ? [...f.splits.map((t, i): [string, number] => [`Split ${i + 1}`, t]), ['Finish', f.time] as [string, number]] : [];
  const beside = (i: number): number | undefined => i < f.splits.length ? f.was?.splits[i] : f.was?.time;
  return {
    ...base,
    facts: [
      { label: 'Time', value: f.clock(f.time) },
      ...(f.penalty ? [{ label: 'Penalties in it', value: `${f.penalty} s` }] : []),
      ...(f.was ? [{ label: f.fresh ? 'The best before' : 'Best', value: f.clock(f.was.time) }] : []),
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
  trial: 'One stage against the clock. Your best run drives beside you as a ghost.',
  rally: 'Stages one after the other, with one time. Tyres and spares for each section of stages, a service between the sections, and the damage that a stage leaves on the car stays for the next.',
  day: 'The same stage for everyone today.',
  practice: 'One stage with no best time, no ghost and no rivals, and no result at the finish. Paused, change the setup: the car goes on from where it was, set up anew.',
};

interface EventItem { id: string; name: string; value: string; choice: Choice; group: string }
function eventItems(s: MenuState, ctx: MenuContext): EventItem[] {
  const c = s.choice, day = c.day || ctx.today;
  return [
    { id: 'trial', name: 'Time trial', value: 'One stage', choice: eventOf(c) === 'trial' ? c : { ...c, rally: '', day: '', ...s.trial }, group: '' },
    ...RALLIES.map((x, i): EventItem => ({ id: 'rally:' + x.id, name: x.name, value: `${stagesIn(x)} stages`, choice: { ...c, rally: x.id, day: '', land: '', track: '', test: '', reverse: false, practice: false, stage: firstOf(x) }, group: i ? '' : 'Rallies' })),
    ...(day ? [{ id: 'day', name: 'Stage of the day', value: dayStage(day).name, choice: { ...c, rally: '', day, land: '', track: '' as const, test: '' as const, reverse: false, practice: false }, group: 'Today' }] : []),
  ];
}
/** Chooses an event; the stage of the time trial is kept while another is chosen. */
const chooseEvent = (s: MenuState, e: EventItem): MenuState => withChoice({ ...s, trial: eventOf(s.choice) === 'trial' ? trialOf(s.choice) : s.trial }, e.choice);
const eventName = (c: Choice): string => { const x = rallyOf(c); return x ? `Rally · ${x.name}` : eventOf(c) === 'day' ? 'Stage of the day' : practises(c) ? 'Practice' : 'Time trial'; };

/** The stages a time trial can choose: the open stages and this world's landforms, those under a dome, and a stage of
 *  the driver's own. */
interface StageItem { id: string; def: StageDef; choice: Choice; group: string }
function stageItems(c: Choice, r: Run): StageItem[] {
  const leave = { rally: '', day: '', land: '', track: '' as const, test: '' as const };
  const tests = TEST_KINDS.map((k, i): StageItem => ({ id: 'test:' + k, def: testStage(k, c.ground), choice: { ...c, ...leave, test: k }, group: i ? '' : 'Test tracks' }));
  const course = (d: StageDef, group: string): StageItem => ({ id: 'course:' + d.id, def: d, choice: { ...c, ...leave, stage: COURSES.indexOf(d) }, group });
  const open = [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES].map((d, i) => course(d, i ? '' : 'Stages'));
  const forms = LAND_STAGES.filter(d => d.world === r.home.id).map((d): StageItem => ({ id: 'land:' + d.id, def: d, choice: { ...c, ...leave, land: d.id }, group: '' }));
  const own = { ...c, ...leave, track: c.track || FIRST_TRACK.surface };
  return [...open, ...forms, ...DOME_STAGES.map((d, i) => course(d, i ? '' : 'Under a dome')), { id: 'own', def: resolve(own).def, choice: own, group: 'Your own' }, ...tests];
}
/** The stage item that a choice runs, by its id. */
const stageId = (c: Choice): string => c.test ? 'test:' + c.test : c.track ? 'own' : c.land && LAND_STAGES.some(d => d.id === c.land && d.world === c.world) ? 'land:' + c.land : 'course:' + COURSES[c.stage]!.id;

const presetName = (p: Preset, r: Run): string => p === 'recommended' ? `Recommended for ${placeOf(r)}` : p === 'built' ? 'As built' : 'Your own';
/** The presets that the setup row steps through: your own only while there is one that is neither of the others. */
function presets(s: MenuState): Preset[] {
  const rec = recommendedChoice(s.choice), own = s.preset === 'own' ? ownOf(s.choice) : s.own;
  const same = (a: OwnSetup, b: OwnSetup): boolean => a.wing === b.wing && TUNE_KEYS.every(k => a[k] === b[k]);
  const neither = !!own && !same(own, ownOf(rec)) && !same(own, { wing: -1, ride: 0, springs: 0, brakes: 0, diff: 0, gearing: 0 });
  return neither ? ['recommended', 'built', 'own'] : ['recommended', 'built'];
}
// short, so that the card holds them under a stage's route on a wide screen (at 2560×1080 the type is larger)
const FOV_NOTE = 'The field of view from top to bottom, in the chase camera, the cockpit and the bonnet: 68° in the cockpit as standard.';
const SHAKE_NOTE = 'How far a hit or a hard landing shakes the picture; less on a screen wider than 16:9. Off while your system asks for less motion.';
const ASSISTS_NOTE = 'The anti-lock brakes, the traction control and the steering help, each at its level. They can be set over a paused run, and the car has them as it goes on. A best time with other levels than Standard is kept apart.';
const SCHOOL_NOTE = 'The driving school: short lessons, each with one thing to do and a bar to pass, in the four-wheel-drive car on Earth.';
const LAB_NOTE = 'For testing: parts of the physics switched off, to find out what each does to the car. A run in the lab keeps no best time. The test tracks are at the foot of the stages.';
const RUMBLE_NOTE = 'How hard a gamepad\'s motors turn: a kick for a hit or a landing, a buzz for the ground under the tyres and for tyres that slide or spin.';
const VOICE_NOTE = 'How loud the co-driver calls the notes. Off: no calls are said, and the notes still show.';
const SOUNDS_NOTE = 'How loud everything else is: the engine, the tyres, the wind and the hits.';
const DUCK_NOTE = 'How far everything else goes down while the co-driver speaks, so that each call is heard.';
const CALLS_NOTE = 'When the co-driver calls a note: Normal about three seconds before it at speed, Early sooner, Late later.';

const PRESET_NOTES: Record<Preset, string> = {
  recommended: 'The rear wing and the setup that suit this car on this world and this ground. They follow the world, the car and the stage as they change.',
  built: 'The car as it is built: no wing, and every setting in the middle.',
  own: 'Your own wing and setup, as you set them.',
};

function hubLines(s: MenuState, ctx: MenuContext): Line[] {
  const c = s.choice, r = resolve(c), x = rallyOf(c), rows = rowsOf(c, ctx.today), row = (label: string) => rows.find(q => q.label === label)!;
  // the home's tiles choose the event; a rally's hub has a row for which rally
  const rallies = eventItems(s, ctx).filter(i => i.id.startsWith('rally:')), e = rallies.findIndex(i => i.id === eventOf(c));
  const day = eventOf(c) === 'day', stages = x || day ? [] : stageItems(c, r), st = stages.findIndex(i => i.id === stageId(c));
  const ps = presets(s), car = row('car'), weather = row('weather'), hour = row('hour');
  const world = WORLDS.indexOf(r.home);
  return [
    line({ id: 'start', label: 'Start', action: true, enter: () => ({ state: s, act: 'drive' }), note: ctx.running ? 'Drives this choice: the run behind the menu ends.' : '' }),
    ...(x ? [line({ id: 'event', label: 'Rally', value: x.name, step: d => chooseEvent(s, cycle(rallies, e, d)), enter: () => open(s, 'event', eventOf(c)), note: EVENT_NOTES.rally })] : []),
    line({
      id: 'world', label: 'World', value: x && legsOf(x).every(q => q.world) ? 'The rally\'s own' : r.home.name + (changed(c) ? ' · custom' : ''), enter: () => open(s, 'map', changed(c) ? CUSTOM : c.world),
      off: x && legsOf(x).every(q => q.world) ? 'This rally names the world of each of its stages.' : '',
      step: d => { const w = cycle(WORLDS, world, d); return withChoice(s, worldChoice(c, w.id)); },
    }),
    line({
      id: 'stage', label: 'Stage', value: x ? `${stagesIn(x)} stages in ${x.loops.length} sections` : c.track ? 'Own stage' : r.def.name,
      off: day ? 'The stage of the day is the same for everyone.' : '', ...(stages.length ? { step: (d: 1 | -1) => withChoice(s, cycle(stages, st, d).choice) } : {}),
      enter: () => open(s, 'stage', x ? 'rally:0:0' : stageId(c)),
    }),
    line({
      id: 'car', label: 'Car', value: ownCar(c) ? `Your car · ${r.base.name}` : r.base.name, enter: () => open(s, 'car', ownCar(c) ? ownId(Math.max(0, s.cars.findIndex(g => sameCar(g, garageOf(c))))) : 'car:' + r.base.id), note: reasonsOf(car).join(' '),
      // ← → go through the cars as built that run here and, once it is built, the driver's own
      step: d => {
        const list: Choice[] = [...VEHICLES.filter(v => !r.refused.get(v.id)).map(v => ({ ...c, car: v.id, mass: 1, power: 1, grip: 1 })), ...s.cars.filter(g => ownCar({ ...c, ...g }) && !r.refused.get(g.car)).map(g => ({ ...c, ...g }))];
        return list.length > 1 ? withChoice(s, cycle(list, list.findIndex(x => sameChoice(x, c)), d)) : null;
      },
    }),
    line({ id: 'setup', label: 'Setup', value: presetName(s.preset, r), step: d => withPreset(s, cycle(ps, ps.indexOf(s.preset), d)), enter: () => open(s, 'setup', 'preset'), note: PRESET_NOTES[s.preset] }),
    line({ id: 'assists', label: 'Assists', value: assistText(s.prefs, hasTurbo(r.base)), enter: () => open(s, 'assists', 'abs'), note: ASSISTS_NOTE }),
    line({ id: 'weather', label: 'Weather', value: weather.items.find(i => i.current)?.name ?? '', step: d => { const n = stepItems(weather.items, d); return n && withChoice(s, n); }, note: reasonsOf(weather).join(' ') }),
    line({ id: 'hour', label: 'Time of day', value: hour.items.find(i => i.current)?.name ?? '', step: d => { const n = stepItems(hour.items, d); return n && withChoice(s, n); }, note: reasonsOf(hour).join(' ') }),
    // a time trial against the clock, or practice (the home's tile for it sets it too)
    ...(x || day ? [] : [line({ id: 'mode', label: 'Mode', value: c.practice ? 'Practice' : 'Against the clock', step: () => withChoice(s, { ...c, practice: !c.practice }), note: c.practice ? EVENT_NOTES.practice : EVENT_NOTES.trial })]),
  ];
}
/** A world as it is: a course on a landform stays chosen only on its own world. */
const worldChoice = (c: Choice, world: string): Choice => ({ ...c, world, gravity: 0, air: 1, temperature: 0, land: LAND_STAGES.some(d => d.id === c.land && d.world === world) ? c.land : '' });

function hubCard(s: MenuState, ctx: MenuContext): Card {
  const c = s.choice, r = resolve(c), x = rallyOf(c), env = r.env, n = (v: number): number => +v.toFixed(2);
  const world = `${r.home.name}${changed(c) ? ' · custom' : ''} · ${n(env.gravity)} m/s² · air ${n(env.airDensity)} kg/m³ · ${celsius(env.temperature)}${r.def.dome && !x ? ' under the dome' : ''}`;
  if (x) {
    return {
      title: x.name, sub: `${stagesIn(x)} stages in ${x.loops.length} sections, ${x.service} min of service between them`, route: null,
      facts: [{ label: 'Car', value: r.base.name }, ...bestFacts(ctx, rallyKeyOf(c), 'No result yet with this car')],
      lines: [x.about, ...(legsOf(x).every(q => q.world) ? [] : [world]), ...loopLines(c, x)], table: [], note: '',
    };
  }
  return {
    title: r.def.name, sub: lengthOf(r.def, r.world.land) + (r.def.dome ? ' under a dome of Earth\'s air' : ''), route: ctx.route(r.def, r.world.land),
    facts: [{ label: 'Car', value: r.base.name }, ...(practises(c) ? [] : bestFacts(ctx, r.key, 'No time yet with this car'))],
    // the briefing: the world in figures, and in a line what it does to the driving (a custom world has none written)
    lines: [world, ...(changed(c) || r.def.dome ? [] : [WORLD_LINES[r.home.id] ?? ''].filter(Boolean))], table: [], note: r.unoffered,
  };
}
/** "Section 1: NORTH CUT 6.4 km of gravel, MILL RACE 5.6 km of gravel". */
const loopLines = (c: Choice, x: RallyDef): string[] => rallyRuns(c, x).map((l, i) => `Section ${i + 1}: ` + l.map(r => legLine(r).replace(' · ', ' ')).join(', '));

// Event.

/** Whether this screen was opened from the home. */
const fromHome = (s: MenuState): boolean => s.opened[s.opened.length - 1]?.screen === 'home';
function eventLines(s: MenuState, ctx: MenuContext): Line[] {
  const now = eventOf(s.choice), home = fromHome(s);
  // the rallies: from the home's tile Enter goes on to what is driven, which Esc leaves for the home; from the hub's
  // row it goes back there
  return eventItems(s, ctx).filter(e => e.id.startsWith('rally:')).map(e => line({
    id: e.id, label: e.name, value: e.value, current: e.id === now, pick: t => chooseEvent(t, e),
    enter: () => home ? none({ ...s, screen: 'hub', focus: 'start' }) : leave(s, true), note: EVENT_NOTES.rally,
  }));
}
function eventCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const c = s.choice, x = rallyOf(c);
  if (!x) return hubCard(s, ctx);
  return {
    title: x.name, sub: `${stagesIn(x)} stages in ${x.loops.length} sections`, route: null,
    facts: [{ label: 'Service', value: `${x.service} min` }, { label: 'Rivals', value: String(RIVALS.length) }, ...bestFacts(ctx, rallyKeyOf(c), 'No result yet with this car')],
    lines: [x.about, ...loopLines(c, x)], table: [], note: l.note,
  };
}

// The map.

const BODIES = ATLAS.filter(b => b.world || b.id === CUSTOM);
function mapLines(s: MenuState): Line[] {
  const c = s.choice, chosen = changed(c) ? CUSTOM : c.world;
  return BODIES.map(b => {
    const w = WORLDS.find(x => x.id === b.world);
    return line({
      id: b.id, label: b.name, value: w ? `${n3(w.gravity)} m/s²` : customText(s.custom), current: b.id === chosen,
      pick: t => withChoice(t, w ? worldChoice(t.choice, w.id) : { ...t.choice, ...t.custom }),
      enter: () => w ? leave(s, true) : open(s, 'custom', 'based'),
    });
  });
}
/** A world's card on the map: its name, what it is, its facts, and how it drives. */
function mapCard(s: MenuState, l: Line): Card {
  const b = BODIES.find(x => x.id === l.id)!, custom = b.id === CUSTOM, c = custom ? { ...s.choice, ...s.custom } : worldChoice(s.choice, b.world);
  const home = WORLDS.find(w => w.id === c.world) ?? EARTH, w = custom ? ownWorld(home, c.gravity || home.gravity, home.airDensity * c.air, c.temperature || home.temperature) : home;
  const { facts, driving } = factsOf(w, custom);
  // the world's picture is its NORTH CUT (a world of the driver's own: the one it is based on)
  return { title: b.name, sub: custom ? customText(s.custom) || `Based on ${home.name}, as it is` : b.what, route: null, facts, lines: [], table: [], note: driving, picture: `${COURSES[0]!.id}.${home.id}` };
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
      id: 'based', label: 'Based on', value: home.name, enter: done, note: 'The land, the sky and the gas are its; the gravity, the air and the temperature are what you set.',
      // the gravity, the air and the temperature stay what they are set to, on the other world
      step: d => { const w = cycle(WORLDS, WORLDS.indexOf(home), d).id; return withChoice(s, { ...c, world: w, land: LAND_STAGES.some(q => q.id === c.land && q.world === w) ? c.land : '' }); },
    }),
    line({ id: 'gravity', label: 'Gravity', value: c.gravity ? `${c.gravity} m/s²` : 'As it is', step: stepper(gravity!.items, 'gravity'), enter: done, note: why[0]! }),
    line({ id: 'air', label: 'Air', value: home.airDensity > 0 ? air!.items.find(i => i.current)?.name ?? `×${c.air}` : 'None', step: stepper(air!.items, 'air'), enter: done, note: [...reasonsOf(air!), why[1]!].join(' ') }),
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

function stageLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c), x = rallyOf(c), land = r.world.land, back = () => leave(s, true);
  if (x) {
    return rallyRuns(c, x).flatMap((l, i) => l.map((q, j) =>
      line({ id: `rally:${i}:${j}`, label: q.onLand.name, value: legLine(q, ' · ').slice(q.onLand.name.length + 3), group: j ? '' : `Section ${i + 1}`, enter: back, note: 'A rally drives its stages as they are.' })));
  }
  const now = stageId(c), dome = 'Earth\'s air under a dome: every car runs.';
  // the stages are tiles, two by two, each with its picture on this world; what it is (a stage, a course under a
  // dome, a test track) is the tile's label, so that the domes are found; over them, small, how they are driven
  // each course as the choice would drive it: its sprint, where it has one and the sprint is asked for
  const sized = (d: StageDef): StageDef => c.short && sprintable(d) ? sprintOf(d) : d;
  // the weather and the hour of each tile's picture: the choice's, as that stage has them (a dome has neither)
  const seen = (to: Partial<Choice>): Conditions => resolve({ ...c, ...to }).conditions;
  return [
    line({ id: 'direction', size: 'small', label: 'Direction', value: c.reverse ? 'Reverse' : 'Forward', step: () => withChoice(s, { ...c, reverse: !c.reverse }), note: 'Each stage can be driven the other way, from its finish to its start.' }),
    line({
      id: 'length', size: 'small', label: 'Length', value: c.short ? 'Sprint' : 'Full', step: () => withChoice(s, { ...c, short: !c.short }),
      note: `A sprint is the first third of a stage, for when there is little time: the same road, with the finish sooner. Its best time is its own. For the stages of ${SPRINT.least} km and more; a course under a dome and a stage of your own are as long as they are.`,
    }),
    line({
      id: 'ground', size: 'small', label: 'Test ground', value: sentence(onLand(testStage('strip', c.ground), land).label.toLowerCase()), step: d => withChoice(s, { ...c, ground: cycle(TEST_GROUNDS, TEST_GROUNDS.indexOf(c.ground), d) }),
      note: 'The surface of the test tracks at the foot of this list: tarmac, gravel or snow, as this world has them.',
    }),
    ...stageItems(c, r).map(i => {
      const t = trackIn(c), own = i.id === 'own';
      return line({
        id: i.id, size: 'tile', label: own ? 'Your own' : i.def.dome ? 'Under a dome' : i.id.startsWith('test:') ? 'Test track' : i.id.startsWith('land:') ? `On ${the(r.home)}` : 'Stage',
        value: own ? 'Own stage' : i.def.name, detail: own ? `${t.km} km · ${t.surface}` : `${sized(i.def).km} km · ${onLand(sized(i.def), land).label.toLowerCase()}`,
        picture: pictureOf(i.def, r.home.id, seen(i.choice)), current: i.id === now, pick: u => withChoice(u, { ...u.choice, ...i.choice, reverse: u.choice.reverse }),
        enter: own ? () => open(s, 'own', 'surface') : back, note: own ? 'A stage of your own: its surface, its length, its layout, its corners, its hills, its trees and its villages. Enter sets it.' : i.def.dome ? dome : i.id.startsWith('test:') ? TEST_NOTES[i.id.slice(5) as TestKind] : '',
      });
    }),
  ];
}
/** A stage's card: its route (which says the climb and the descent), its name, its length and ground, and the best time
 *  with this car. */
function courseCard(def: StageDef, land: Land, key: string, note: string, ctx: MenuContext): Card {
  const route = ctx.route(def, land);
  const facts: Fact[] = [{ label: 'Length', value: `${def.km} km` }, { label: 'Ground', value: onLand(def, land).label.toLowerCase() }, ...(key ? bestFacts(ctx, key, 'No time yet with this car') : [{ label: 'Best', value: 'No time yet with this car' }])];
  return { title: onLand(def, land).name, sub: def.dome ? 'Under a dome' : def.reverse ? (def.short ? 'A sprint, the other way' : 'The other way') : def.short ? `The first third of ${def.short.name}` : def.form ? 'On this world\'s land' : '', route, facts, lines: [], table: [], note };
}
function stageCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const c = s.choice, r = resolve(c), x = rallyOf(c);
  if (x) {
    // the stage as the rally drives it, on the land of the world it is on
    const [, i, j] = l.id.split(':'), q = rallyRuns(c, x)[+i!]?.[+j!] ?? r;
    return { ...courseCard(q.def, q.world.land, '', l.note, ctx), picture: pictureOf(q.def, q.home.id, q.conditions) };
  }
  // (a time trial's stages have their pictures on their tiles)
  return courseCard(r.def, r.world.land, r.key, l.note || (r.def.dome ? 'Earth\'s air under a dome: every car runs.' : ''), ctx);
}
/** The picture of a stage on a world, "north-cut.moon": its course's, whichever way and however far it is driven (a
 *  landform's on its own world); in a weather or at an hour that is not a clear day, that picture,
 *  "north-cut.earth.rain.night"; none for a test track or a stage of the driver's own. */
export function pictureOf(def: StageDef, world: string, at: { weather: string; hour: string } = { weather: 'clear', hour: 'day' }): string {
  const d = [...COURSES, ...LAND_STAGES].find(q => def.id === q.id || def.id.startsWith(q.id + '-'));
  return d ? `${d.id}.${d.world ?? world}` + (at.weather === 'clear' && at.hour === 'day' ? '' : `.${at.weather}.${at.hour}`) : '';
}

// A stage of the driver's own.

function ownLines(s: MenuState): Line[] {
  const c = s.choice, why = trackWhy(), done = () => leave(leave(s, true).state, true);
  return [
    ...trackRows(c).map((row, i) => line({
      id: row.label === 'surface' ? 'surface' : 'track:' + row.label.replace(/ /g, '-'), label: sentence(row.label), value: row.items.find(it => it.current)?.name ?? (row.label === 'length' ? `${c.km} km` : row.label === 'layout' ? String(c.layout) : ''),
      step: d => { const n = stepItems(row.items, d); return n && withChoice(s, n); }, enter: done, note: why[i] ?? '',
    })),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}
function ownCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const r = resolve(s.choice);
  return { ...courseCard(r.def, r.world.land, r.key, l.note, ctx), title: 'Own stage', sub: lengthOf(r.def, r.world.land) };
}

// Car.

/** The car of the driver's own: a car and what is built otherwise on it. */
export interface Garage { car: string; mass: number; power: number; grip: number }
const AS_BUILT_CAR = { mass: 1, power: 1, grip: 1 };
/** How many cars of the driver's own there can be. Chosen. */
export const GARAGE_MOST = 3;
export const garageOf = (c: Choice): Garage => ({ car: c.car, mass: c.mass, power: c.power, grip: c.grip });
/** Whether a choice drives a car built otherwise than as built: the driver's own. */
const ownCar = (c: Choice): boolean => c.mass !== 1 || c.power !== 1 || c.grip !== 1;
const sameCar = (a: Garage, b: Garage): boolean => a.car === b.car && a.mass === b.mass && a.power === b.power && a.grip === b.grip;
const ownId = (k: number): string => k ? `own:${k + 1}` : 'own';
/** The cars kept, with the choice's among them where it is one of the driver's own (in the place of one not built yet,
 *  else after them, else in the first's place), and which of them the choice drives. There is always one. */
function garageWith(kept: readonly Garage[], c: Choice): { cars: Garage[]; slot: number } {
  const cars = kept.slice(0, GARAGE_MOST).map(g => ({ ...g })), mine = garageOf(c);
  if (!ownCar(c)) return { cars: cars.length ? cars : [mine], slot: 0 };
  let slot = cars.findIndex(g => sameCar(g, mine));
  if (slot < 0) { slot = cars.findIndex(g => !ownCar({ ...c, ...g })); if (slot < 0) slot = cars.length < GARAGE_MOST ? cars.length : 0; cars[slot] = mine; }
  return { cars, slot };
}
/** A choice with the driver's own car, kept as the garage's: in the place that is being built. */
const withGarage = (s: MenuState, c: Choice): MenuState => { const g = garageOf(c); return withChoice({ ...s, garage: g, cars: Object.assign([...s.cars], { [s.slot]: g }) }, c); };
/** The cars: the four as built, and the driver's own, each one of them built otherwise. Choosing a car as built
 *  leaves the driver's own in the garage, as they were. Once every car of the driver's own is built there is a
 *  place for one more, up to GARAGE_MOST. */
function carLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c), own = ownCar(c), isBuilt = (g: Garage): boolean => ownCar({ ...c, ...g }), driven = own ? s.cars.findIndex(g => sameCar(g, garageOf(c))) : -1;
  const places: Garage[] = [...s.cars, ...(s.cars.every(isBuilt) && s.cars.length < GARAGE_MOST ? [{ car: c.car, ...AS_BUILT_CAR }] : [])];
  return [...VEHICLES.map(v => line({
    id: 'car:' + v.id, label: v.name, value: `${Math.round(powerOf(carHere({ ...c, ...AS_BUILT_CAR }, r, v)) / 1000)} kW`, current: v === r.base && !own, off: r.refused.get(v.id) ?? '',
    pick: t => withChoice(t, { ...t.choice, car: v.id, ...AS_BUILT_CAR }), enter: () => leave(s, true),
  })), ...places.map((g, k) => {
    const base = VEHICLES.find(v => v.id === g.car) ?? VEHICLES[0]!, built = isBuilt(g);
    // the build is of this place: of the car as it is kept there, or, not built yet, of the car that is chosen as built
    const here = (t: MenuState): MenuState => { const at = built ? g : { car: t.choice.car, ...AS_BUILT_CAR }; return withChoice({ ...t, slot: k, garage: at, cars: Object.assign([...t.cars], { [k]: at }) }, { ...t.choice, ...at }); };
    return line({
      // not built yet, it is the way to the build
      id: ownId(k), label: k ? `Your car ${k + 1}` : 'Your car', value: built ? base.name : 'Not built yet', ...(k ? {} : { group: 'Your own' }), current: k === driven, off: built ? r.refused.get(base.id) ?? '' : '',
      ...(built ? { pick: (t: MenuState) => withChoice({ ...t, slot: k, garage: g }, { ...t.choice, ...g }) } : {}), enter: () => open(here(s), 'build', 'based'), note: (built ? buildText({ ...c, ...g }) + '. ' : '') + BUILD_NOTE,
    });
  })];
}
/** "Mass 120% · Power 150%": what of a choice's build is not as built, or ''. */
const buildText = (c: Choice): string => buildRows(c).map((row, i) => c[BUILD_KEYS[i]!] === 1 ? '' : `${sentence(row.label)} ${Math.round(c[BUILD_KEYS[i]!] * 100)}%`).filter(Boolean).join(' · ');
const BUILD_NOTE = `A car of your own: one of the four, with its mass, its power and its tyres' grip built otherwise. Enter builds it. You can keep ${GARAGE_MOST}. The rivals drive the same build, and a best time with it is kept apart.`;
/** The build: the car of the driver's own, as the car it is based on and its mass, power and grip against that car
 *  as built. Every change is kept, in the choice and in the garage; Enter and Done go back to what is driven, Esc to
 *  the cars. */
function buildLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c), build = buildRows(c), notes = buildWhy(c), done = () => leave(leave(s, true).state, true);
  const able = VEHICLES.filter(v => !r.refused.get(v.id));
  return [
    line({
      id: 'based', label: 'Based on', value: r.base.name, enter: done, note: 'The car that yours is built from.',
      ...(able.length > 1 ? { step: (d: 1 | -1) => withGarage(s, { ...c, car: cycle(able, able.indexOf(r.base), d).id }) } : {}),
    }),
    ...build.map((row, i) => {
      const items = row.items, at = items.findIndex(x => x.current), k = BUILD_KEYS[i]!;
      return line({
        id: 'build:' + k, label: sentence(row.label), value: items[at]?.name ?? `${Math.round(c[k] * 100)}%`, gauge: { steps: items.length, at, built: items.findIndex(x => x.name === 'Standard') }, enter: done,
        note: notes[i] ?? '', step: d => { const j = at < 0 ? past(items, k, c[k], d) : at + d; return j < 0 || j >= items.length ? null : withGarage(s, items[j]!.choice); },
      });
    }),
    line({ id: 'reset', label: 'Reset', action: true, enter: () => none(withGarage(s, { ...c, ...AS_BUILT_CAR })), note: 'The car as built.' }),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}
function carCard(s: MenuState, l: Line): Card {
  const c = s.choice, r = resolve(c), all = VEHICLES.map(v => carHere(c, r, v)), v = all[VEHICLES.findIndex(x => 'car:' + x.id === l.id)] ?? all[0]!;
  const kw = (x: Vehicle): number => powerOf(x) / 1000, per = (x: Vehicle): number => kw(x) / (x.mass / 1000), most = (f: (x: Vehicle) => number): number => Math.max(...all.map(f));
  const drive = v.powertrain === 'electric' ? (v.front && v.rear ? 'Four wheels' : v.front ? 'Front wheels' : 'Rear wheels') : v.driveFront >= 1 ? 'Front wheels' : v.driveFront > 0 ? 'Four wheels' : 'Rear wheels';
  const engine = v.powertrain === 'electric' ? (v.front && v.rear ? 'A motor on each axle' : 'One motor') : v.turbo > 0 ? 'Engine with a turbo' : 'Engine, no turbo';
  const here = c.setUp && v.setupGravity !== VEHICLES[0]!.setupGravity ? `As it runs here: set up for ${n3(r.env.gravity)} m/s², its power in proportion, so that the tyres get as much of what they can hold as on Earth.` : '';
  return {
    // the drive, where the car's name does not already say it
    title: v.name, sub: v.name.toLowerCase().includes(drive.split(' ')[0]!.toLowerCase()) ? engine : drive + ' · ' + engine.toLowerCase(), route: null,
    facts: [
      { label: 'Power', value: `${Math.round(kw(v))} kW`, share: kw(v) / most(kw) },
      { label: 'Mass', value: `${Math.round(v.mass)} kg`, share: v.mass / most(x => x.mass) },
      // the label is set in capitals, so the unit goes with the number
      { label: 'Per tonne', value: `${Math.round(per(v))} kW`, share: per(v) / most(per) },
    ],
    lines: [], table: [], note: [l.off, here].filter(Boolean).join(' '), picture: 'car.' + v.id,
  };
}

// Setup.

const WING_NAMES: readonly [string, number][] = [['None', -1], ['Flat', 0], ['Half', 0.5], ['Steep', 1]];
const WING_WHY = 'More grip in fast corners for more drag on the straights, in proportion to the air: on a world with none it does nothing.';
const TUNE_LABELS: Record<keyof Tune, string> = { ride: 'Ride height', springs: 'Springs', brakes: 'Front brakes', diff: 'Differentials', gearing: 'Gearing' };

function setupLines(s: MenuState): Line[] {
  const c = s.choice, r = resolve(c), ps = presets(s), done = () => leave(s, true);
  const earth = Math.abs(r.env.gravity - r.base.setupGravity) < 1e-9;
  const wingAt = WING_NAMES.findIndex(([, x]) => x === c.wing);
  const tune = tuneRows(c), tuneNotes = tuneWhy(c);
  const gaugeOf = (items: readonly Item[], built: number): Gauge => ({ steps: items.length, at: items.findIndex(i => i.current), built });
  return [
    line({ id: 'preset', label: 'Preset', value: presetName(s.preset, r), step: d => withPreset(s, cycle(ps, ps.indexOf(s.preset), d)), enter: done, note: PRESET_NOTES[s.preset] }),
    line({
      id: 'gravity', label: 'Set up', value: c.setUp ? `For ${placeOf(r)}` : 'As on Earth', group: `The car on ${placeOf(r)}`, step: () => withChoice(s, { ...c, setUp: !c.setUp }), enter: done,
      off: earth ? 'The cars are built for Earth\'s gravity: here there is nothing to set them up for.' : '',
      note: `Set up for the gravity, the car is Earth's with every speed by the square root of the gravity's share (×${n2(Math.sqrt(r.env.gravity / r.base.setupGravity))}): its springs carry it at the same height, its brakes and its couplings hold the wheels as much, and its gears reach their limit at the same share of its top speed. The anti-roll bars change with the springs, and the rear with the front.`,
    }),
    line({
      id: 'wing', label: 'Rear wing', value: wingAt >= 0 ? WING_NAMES[wingAt]![0] : `${Math.round(c.wing * 100)}%`, group: 'Aero',
      gauge: { steps: WING_NAMES.length, at: wingAt, built: 0 }, enter: done, note: WING_WHY,
      // from a setting between the steps (an address's ?wing=0.6), to the step past it that way
      step: d => {
        const i = wingAt >= 0 ? wingAt + d : d > 0 ? WING_NAMES.findIndex(([, x]) => x > c.wing) : WING_NAMES.findLastIndex(([, x]) => x < c.wing);
        return i < 0 || i >= WING_NAMES.length ? null : ownSetup(s, { ...c, wing: WING_NAMES[i]![1] });
      },
    }),
    ...TUNE_KEYS.map((k, i) => {
      const items = tune[i]!.items, at = items.findIndex(x => x.current);
      return line({
        id: 'tune:' + k, label: TUNE_LABELS[k], value: items[at]?.name ?? String(c[k]), group: i ? '' : 'Setup', gauge: gaugeOf(items, 2), enter: done, note: tuneNotes[i]!,
        step: d => { const j = at < 0 ? -1 : at + d; return j < 0 || j >= items.length ? null : ownSetup(s, items[j]!.choice); },
      });
    }),
    line({ id: 'done', label: 'Done', action: true, enter: done }),
  ];
}
/** What setting the car up for the world's gravity (vehicle.ts: setUpFor) changes on it, in its build and with the
 *  driver's setup: a row for each thing, as on Earth and as set up, under a row that names the columns. The numbers
 *  are the front's where the rear changes alike; the centre of mass rests where makeCar (physics.ts) puts it, as the
 *  springs press in under the weight here. */
function setUpTable(c: Choice, r: Run): Card['table'] {
  const g = r.env.gravity, built = withBuild(r.base, buildOf(c)), surface = r.onLand.surface;
  const cars = [withTune(built, tuneOf(c)), withTune(setUpFor(built, g), tuneOf(c))];
  const rests = (v: Vehicle): number => {
    const su = v.setups[surface], L = v.a + v.b, k = (v.setupGravity - g) * v.mass / 2 / L;
    return su.cgH + (v.b * k * v.b / su.kf + v.a * k * v.a / su.kr) / L;
  };
  // the most that the differentials' couplings pass, of the one that passes most
  const coupling = (v: Vehicle): number => Math.max(v.diffFMax, v.diffRMax, v.powertrain === 'combustion' ? v.diffCMax : 0);
  const row = (label: string, f: (v: Vehicle) => string): Card['table'][number] => ({ cells: [label, ...cars.map(f)], mark: false });
  return [
    { cells: ['', 'As on Earth', `For ${placeOf(r)}`], mark: false, head: true },
    row('Springs, front', v => `${n2(v.setups[surface].kf / 1000)} N/mm`),
    row('Springs, rear', v => `${n2(v.setups[surface].kr / 1000)} N/mm`),
    row('Dampers, front', v => `${n2(v.setups[surface].cb / 1000)} kN·s/m`),
    row('Centre of mass', v => `${Math.round(rests(v) * 100)} cm up`),
    row('Brakes, front', v => `${n2(v.brakeF)} N·m`),
    row('Differentials', v => `${n2(coupling(v))} N·m`),
    row('Power', v => `${Math.round(powerOf(v) / 1000)} kW`),
    row('Geared for', v => `${Math.round(limitSpeed(v) * 3.6)} km/h`),
    row('Tyres made for', v => `${n2(v.tyres[surface].load / 1000)} kN`),
  ];
}

function setupCard(s: MenuState, l: Line): Card {
  const c = s.choice, r = resolve(c), rec = recommendationOf(c), tune = tuneRows(c), card: Card = { title: l.label, sub: '', route: null, facts: [], lines: [], table: [], note: l.off || l.note };
  const recName = (k: keyof Tune): string => tune[TUNE_KEYS.indexOf(k)]!.items[rec.tune[k] + 2]?.name ?? String(rec.tune[k]);
  const k = l.id === 'wing' ? 'wing' : l.id.startsWith('tune:') ? l.id.slice(5) as keyof Tune : null;
  // the preset's row: what is recommended here, each with its reason; each setting's row: what is recommended for it,
  // with its reason while the preset is the recommendation
  if (l.id === 'preset') return { ...card, title: `Recommended for ${placeOf(r)}`, lines: (['wing', ...TUNE_KEYS] as const).map(q => rec.why[q]) };
  if (k && s.preset === 'recommended') return { ...card, lines: [rec.why[k]] };
  if (k) return { ...card, facts: [{ label: 'Recommended', value: k === 'wing' ? WING_NAMES.find(([, x]) => x === rec.wing)?.[0] ?? `${Math.round(rec.wing * 100)}%` : recName(k) }] };
  if (l.id === 'gravity' && !l.off) return { ...card, table: setUpTable(c, r) };
  if (l.id === 'done') return { ...card, title: 'Setup', sub: `${r.base.name} on ${placeOf(r)}` };
  return card;
}

/** The driving school: its lessons, each with its best figure once passed. Enter drives the lesson. */
function schoolLines(s: MenuState, ctx: MenuContext): Line[] {
  return LESSONS.map((q, i) => {
    const best = ctx.figure?.(q) ?? null;
    return line({ id: q.id, label: q.name, value: best === null ? 'Not passed' : 'Passed · ' + figureText(q, best), group: i ? '' : 'Lessons', enter: () => ({ state: s, act: 'lesson', lesson: q.id }), note: q.tip });
  });
}
function schoolCard(ctx: MenuContext, l: Line): Card {
  const q = lessonOf(l.id) ?? LESSONS[0]!, d = courseById(q.leg.course), best = ctx.figure?.(q) ?? null, bar = q.goal.kind === 'pace' && !ctx.bar ? null : (ctx.bar ?? (x => barOf(x, 0)))(q);
  return {
    title: q.name, sub: `${d?.name ?? ''}${q.leg.short ? ' SPRINT' : ''} · Earth · four-wheel drive`, route: null,
    facts: [{ label: 'Bar', value: bar === null ? `${q.goal.kind === 'pace' ? Math.round(q.goal.share * 100) : 0}% of the pace` : figureText(q, bar) }, { label: 'Best', value: best === null ? 'Not passed yet' : figureText(q, best) }],
    lines: [q.task, q.tip], table: [], note: 'Enter drives the lesson. The assists are as you have set them.',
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
    lines: [lab ? 'A run with any of it off keeps no best time and no ghost.' : 'With everything on, a run is timed as ever.', 'T shows the testing mode while you drive: the steering, each wheel\'s load and slip, the forces and the hits.', 'The test tracks are at the foot of the stages: a straight, jumps and open ground.'],
    note: l.note,
  };
}

const hasTurbo = (v: Vehicle): boolean => v.powertrain === 'combustion' && v.turbo > 0;
/** The driver's aids, each on a gauge of its levels. They are the page's, so Esc does not put them back. */
function assistLines(s: MenuState): Line[] {
  const done = () => leave(s, true), turbo = hasTurbo(resolve(s.choice).base), lag = s.prefs.antilag === 1;
  const to = (k: AssistKey, x: number | undefined): MenuState | null => x === undefined || x === s.prefs[k] ? null : { ...s, prefs: { ...s.prefs, [k]: x } };
  return [
    ...ASSIST_KEYS.map(k => line({
      id: k, label: ASSIST_LABELS[k], value: ASSIST_LEVELS[s.prefs[k]] ?? '', gauge: { steps: ASSIST_STEPS.length, at: ASSIST_STEPS.indexOf(s.prefs[k]), built: STANDARD },
      step: d => to(k, ASSIST_STEPS[ASSIST_STEPS.indexOf(s.prefs[k]) + d]), enter: done, note: ASSIST_NOTES[k],
    })),
    line({
      id: 'antilag', label: 'Anti-lag', value: turbo ? lag ? 'On' : 'Off' : 'No turbo', group: 'Turbo', gauge: { steps: 2, at: lag ? 1 : 0, built: 0 }, off: turbo ? '' : NO_TURBO,
      step: d => d > 0 === lag ? null : { ...s, prefs: { ...s.prefs, antilag: lag ? 0 : 1 } }, enter: done, note: ANTILAG_NOTE,
    }),
    line({ id: 'done', label: 'Done', action: true, enter: done, note: '' }),
  ];
}
function assistCard(s: MenuState, ctx: MenuContext, l: Line): Card {
  const turbo = hasTurbo(resolve(s.choice).base);
  return {
    title: 'Assists', sub: assistText(s.prefs, turbo), route: null, facts: ASSIST_KEYS.map(k => ({ label: ASSIST_LABELS[k], value: ASSIST_LEVELS[s.prefs[k]] ?? '' })), table: [],
    lines: [ctx.running ? 'The car behind the menu has them as it goes on.' : '', 'One best time is kept whatever the assists, and it says which it was set with: beat it, or find the levels that do.'].filter(Boolean),
    note: l.off || l.note,
  };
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
    case 'stage': return stageLines(s);
    case 'own': return ownLines(s);
    case 'car': return carLines(s);
    case 'build': return buildLines(s);
    case 'setup': return setupLines(s);
    case 'assists': return assistLines(s);
    case 'lab': return labLines(s);
    case 'school': return schoolLines(s, ctx);
  }
}
/** The focused row's place: where its id is gone (the stage of the day's tile, with no day), the first row. */
function focusIn(lines: readonly Line[], id: string): number {
  return Math.max(0, lines.findIndex(l => l.id === id));
}

const TITLES: Record<ScreenId, string> = { home: 'Hairpin Theory', first: 'Hairpin Theory', pause: 'Paused', result: 'Finish', options: 'Options', hub: 'Time trial', event: 'Rally', map: 'World', custom: 'Custom world', stage: 'Stage', own: 'Own stage', car: 'Car', build: 'Your car', setup: 'Setup', assists: 'Assists', lab: 'Lab', school: 'Driving school' };
const MOVE: KeyHint = { key: '↑ ↓', does: 'move' }, CHANGE: KeyHint = { key: '← →', does: 'change' };
function keysOf(s: MenuState, ctx: MenuContext): KeyHint[] {
  const run: KeyHint[] = ctx.running && !s.opened.length ? [{ key: 'Esc', does: 'back to the run' }] : s.opened.length ? [{ key: 'Esc', does: 'back' }] : [];
  if (s.screen === 'home') return [{ key: '↑ ↓ ← →', does: 'move' }, { key: 'Enter', does: 'choose' }, ...run];
  if (s.screen === 'first') return [{ key: 'Enter', does: s.focus === 'menu' ? 'the menu' : 'drive' }, MOVE];
  if (s.screen === 'pause') return [MOVE, { key: 'Enter', does: 'choose' }, ...run];
  if (s.screen === 'result') return [MOVE, { key: 'Enter', does: 'choose' }, { key: 'Esc', does: 'the car' }];
  if (s.screen === 'options') return [MOVE, CHANGE, { key: 'Esc', does: 'done' }];
  if (s.screen === 'hub') return [MOVE, CHANGE, { key: 'Enter', does: 'choose' }, ...run];
  if (s.screen === 'map') return [{ key: '← →', does: 'worlds' }, { key: '↑ ↓', does: 'custom world' }, { key: 'Enter', does: s.focus === CUSTOM ? 'set it' : 'keep' }, { key: 'Esc', does: 'as it was' }];
  // a rally's stages, to read
  if (s.screen === 'stage' && rallyOf(s.choice)) return [MOVE, { key: 'Enter/Esc', does: 'back' }];
  if (s.screen === 'stage') return [{ key: '↑ ↓ ← →', does: 'choose' }, { key: 'Enter', does: ['direction', 'length', 'ground'].includes(s.focus) ? 'change' : s.focus === 'own' ? 'set it' : 'keep' }, { key: 'Esc', does: 'as it was' }];
  if (CHOOSE_ONE.includes(s.screen)) return [{ key: '↑ ↓', does: 'choose' }, { key: 'Enter', does: 'keep' }, { key: 'Esc', does: 'as it was' }];
  // the custom world and a stage of your own: Enter keeps what is set there and goes back to the hub, Esc to the map or the stages
  if (s.screen === 'custom' || s.screen === 'own' || s.screen === 'build') return [MOVE, CHANGE, { key: 'Enter', does: 'done' }, { key: 'Esc', does: s.screen === 'custom' ? 'the map' : s.screen === 'own' ? 'the stages' : 'the cars' }];
  return [MOVE, CHANGE, { key: 'Enter/Esc', does: 'done' }];
}

/** What a state shows. */
export function screenOf(s: MenuState, ctx: MenuContext): Screen {
  const lines = linesOf(s, ctx), focus = focusIn(lines, s.focus), l = lines[focus]!;
  let card: Card;
  switch (s.screen) {
    case 'home': case 'first': card = { title: '', sub: '', route: null, facts: [], lines: [], table: [], note: '' }; break;
    case 'pause': case 'hub': card = hubCard(s, ctx); card.note = l.off || l.note || card.note; break;
    case 'result': card = resultCard(s, ctx, l); break;
    case 'options': card = { title: 'Options', sub: '', route: null, facts: [], lines: ['They are kept on this device, and a run that is paused goes on with them.'], table: [], note: l.note }; break;
    case 'event': card = eventCard(s, ctx, l); break;
    case 'map': card = mapCard(s, l); break;
    case 'custom': card = customCard(s, l); break;
    case 'stage': card = stageCard(s, ctx, l); break;
    case 'own': card = ownCard(s, ctx, l); break;
    case 'car': card = l.id.startsWith('own') ? { ...carCard(s, line({ id: 'car:' + resolve(s.choice).base.id, label: '' })), note: l.note } : carCard(s, l); break;
    case 'build': card = { ...carCard(s, line({ id: 'car:' + resolve(s.choice).base.id, label: '' })), note: l.note }; break;
    case 'setup': card = setupCard(s, l); break;
    case 'assists': card = assistCard(s, ctx, l); break;
    case 'lab': card = labCard(s, l); break;
    case 'school': card = schoolCard(ctx, l); break;
  }
  const rows = lines.map(({ id, label, value, steps, gauge, group, off, current, action, detail, tag, size, picture }): MenuRow => ({ id, label, value, steps, gauge, group, off, current, action, detail, tag, size, ...(picture ? { picture } : {}) }));
  const f = s.screen === 'result' && !ctx.verdict ? ctx.finish : null, judged = s.screen === 'result' ? ctx.verdict : null;
  const title = judged ? (judged.passed ? 'Passed' : 'Not yet') : f ? f.clock(f.time) : s.screen === 'hub' ? eventName(s.choice).split(' · ')[0]! : TITLES[s.screen];
  return {
    id: s.screen, title, sub: s.screen === 'home' || s.screen === 'first' ? 'Rally stages on five worlds.' : judged ? judged.text.replace(/^(Passed|Not yet) · /, '') : f ? resultWords(f) : '', rows, focus, tiles: tiled(s), card,
    chart: s.screen === 'map' ? { focus: l.id, chosen: changed(s.choice) ? CUSTOM : s.choice.world, custom: customText(s.custom) } : null,
    footer: choiceLine(s.choice), keys: keysOf(s, ctx), back: s.opened.length > 0 || ctx.running || s.screen === 'result',
    // a rally's path: on what is driven, all of it ahead; on the pause, as the rally under way has it
    path: s.screen === 'pause' ? ctx.path ?? [] : (s.screen === 'hub' || s.screen === 'event') && rallyOf(s.choice) ? rallyPath(rallyOf(s.choice)!, null) : [],
    confirm: s.screen !== 'map' ? '' : l.id === CUSTOM ? 'Set the custom world' : `Choose ${l.label}`,
  };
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
    if (!s.opened.length) return { state: s, act: ctx.running || s.screen === 'result' ? 'back' : 'none' };
    return leave(s, !CHOOSE_ONE.includes(s.screen));
  }
  if (tiled(s) && key !== 'enter') return none(focusOn(s, lines, tileStep(lines, i, key)));
  if (s.screen === 'map' && key !== 'enter') return none(focusOn(s, lines, lines.findIndex(x => x.id === atlasStep(l.id, key))));
  if (key === 'up' || key === 'down') return none(focusOn(s, lines, (i + (key === 'up' ? n - 1 : 1)) % n));
  if (key === 'left' || key === 'right') return none(l.step?.(key === 'left' ? -1 : 1) ?? s);
  if (l.off) return none(s);
  if (l.enter) return l.enter();
  return none(l.step?.(1) ?? s);
}

/** A click on a row: on its ◂ or ▸ (−1, 1) it steps; elsewhere it moves the keys to it and does what Enter does, but
 *  on a row that steps where Enter means done, it steps. */
export function clickMenu(s: MenuState, row: number, part: -1 | 0 | 1, ctx: MenuContext): MenuResult {
  const lines = linesOf(s, ctx), t = focusOn(s, lines, row), l = lines[row];
  if (!l) return none(s);
  if (part) return pressMenu(t, part < 0 ? 'left' : 'right', ctx);
  return pressMenu(t, l.step && !l.action && !['hub', 'stage'].includes(s.screen) ? 'right' : 'enter', ctx);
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
