// What the driver chooses before a run: the stage, the world, the car, its wing and its setup, the weather and the
// hour, and whether a car on another world is set up for its gravity. A choice is read from the page's address and written back
// to it, and it resolves to what runs: the course on the world's land, the air it is driven in and the car, with the
// reasons for what is not offered. The menu's rows are made of it. Nothing here needs a browser.

import { EARTH, HOURS, WEATHERS, WORLDS, inConditions, notOffered, underDome, type Conditions, type Environment, type Hour, type Weather } from '../sim/environment.ts';
import { engineRuns } from '../sim/physics.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, MOUNTAIN_STAGES, ROAD_STAGES, STAGES, otherWay, type StageDef } from '../sim/stage.ts';
import { clamp } from '../sim/util.ts';
import { AS_BUILT, TUNE_KEYS, TUNE_MOST, TUNE_STEP, VEHICLES, setUpFor, withTune, withWing, type Tune, type Vehicle } from '../sim/vehicle.ts';
import { landStage } from '../sim/world.ts';
import { bestKey } from './best.ts';
import { DAY, dayStage } from './daily.ts';
import { RALLIES } from './rally.ts';

export interface Choice {
  /** The course: its place in COURSES, which old addresses number it by. */
  stage: number;
  /** The world's id. */
  world: string;
  /** The car's id, as asked: a car that cannot run in the world's air gives way to the first that can (resolve). */
  car: string;
  /** The rear wing's setting, 0 flat to 1 steepest, or −1 for no wing. */
  wing: number;
  /** As asked: where they are not offered, the run is clear and by day (resolve). */
  weather: Weather; hour: Hour;
  /** Whether a car on another world is set up for its gravity; if not, it is as it is on Earth. */
  setUp: boolean;
  /** The rally's id (rally.ts: RALLIES), or '' for one stage. A rally drives its own courses: `stage` is the one that
   *  runs now. */
  rally: string;
  /** The stage of a day (daily.ts), YYYY-MM-DD, in place of `stage`; or ''. */
  day: string;
  /** A course on a landform of one world's land (stage.ts: LAND_STAGES), its id, in place of `stage` on that world;
   *  elsewhere `stage` runs; or ''. */
  land: string;
  /** Whether the stage is driven the other way (stage.ts: otherWay). A rally drives its stages as they are. */
  reverse: boolean;
  /** The driver's setup (vehicle.ts: Tune), each in steps from −2 to 2; 0 is the car as built. */
  ride: number; springs: number; brakes: number; diff: number; gearing: number;
}

export const FIRST_CHOICE: Choice = Object.freeze({ stage: 0, world: EARTH.id, car: VEHICLES[0]!.id, wing: -1, weather: 'clear', hour: 'day', setUp: true, rally: '', day: '', land: '', reverse: false, ...AS_BUILT });

/** The keys of the address that a choice is written in. The page has others of its own (auto, at, camera, gearbox,
 *  check), which a choice leaves as they are. */
export const CHOICE_KEYS = ['stage', 'world', 'car', 'wing', 'weather', 'hour', 'setup', 'rally', 'day', 'land', 'reverse', ...TUNE_KEYS] as const;

/** The part of an address's search parameters that a choice is read from. */
export interface Params { get(key: string): string | null; has(key: string): boolean }

/** The choice that an address names: what it leaves out, or names wrongly, is the first choice's. */
export function choiceOf(q: Params): Choice {
  return {
    stage: clamp(Math.round(+(q.get('stage') ?? 0)) || 0, 0, COURSES.length - 1),
    world: (WORLDS.find(w => w.id === q.get('world')) ?? EARTH).id,
    car: (VEHICLES.find(v => v.id === q.get('car')) ?? VEHICLES[0]!).id,
    // ?wing alone is the steepest
    wing: q.has('wing') ? clamp(+(q.get('wing') || 1) || 0, 0, 1) : -1,
    weather: WEATHERS.find(w => w === q.get('weather')) ?? 'clear',
    hour: HOURS.find(h => h === q.get('hour')) ?? 'day',
    setUp: q.get('setup') !== 'earth',
    rally: RALLIES.find(r => r.id === q.get('rally'))?.id ?? '',
    day: DAY.test(q.get('day') ?? '') ? q.get('day')! : '',
    land: LAND_STAGES.find(d => d.id === q.get('land'))?.id ?? '',
    reverse: q.has('reverse') && q.get('reverse') !== '0',
    ...tuneOf(Object.fromEntries(TUNE_KEYS.map(k => [k, clamp(Math.round(+(q.get(k) ?? 0)) || 0, -TUNE_MOST, TUNE_MOST)])) as unknown as Tune),
  };
}

/** The driver's setup of a choice. */
export const tuneOf = (c: Tune): Tune => ({ ride: c.ride, springs: c.springs, brakes: c.brakes, diff: c.diff, gearing: c.gearing });
const asBuilt = (c: Tune): boolean => TUNE_KEYS.every(k => !c[k]);
/** What a car's name gets in a best time's key: its wing, at its setting, and its setup, where they are not as built. */
const carKey = (id: string, c: Choice): string => id + (c.wing < 0 ? '' : `+wing${Math.round(c.wing * 100)}`) + TUNE_KEYS.filter(k => c[k]).map(k => `+${k}${c[k]}`).join('');

/** The address's parameters for a choice, each left out where it is the first choice's, so that the first choice is
 *  the bare address. The page writes them over the choice's keys of its address (CHOICE_KEYS) and keeps the others. */
export function paramsOf(c: Choice): [key: string, value: string][] {
  const p: [string, string][] = [];
  if (c.stage) p.push(['stage', String(c.stage)]);
  if (c.world !== FIRST_CHOICE.world) p.push(['world', c.world]);
  if (c.car !== FIRST_CHOICE.car) p.push(['car', c.car]);
  if (c.wing >= 0) p.push(['wing', String(c.wing)]);
  if (c.weather !== 'clear') p.push(['weather', c.weather]);
  if (c.hour !== 'day') p.push(['hour', c.hour]);
  if (!c.setUp) p.push(['setup', 'earth']);
  if (c.rally) p.push(['rally', c.rally]);
  if (c.day) p.push(['day', c.day]);
  if (c.land) p.push(['land', c.land]);
  if (c.reverse) p.push(['reverse', '1']);
  for (const k of TUNE_KEYS) if (c[k]) p.push([k, String(c[k])]);
  return p;
}

const CHOICE_FIELDS = Object.keys(FIRST_CHOICE) as (keyof Choice)[];
export const sameChoice = (a: Choice, b: Choice): boolean => CHOICE_FIELDS.every(k => a[k] === b[k]);

/** What a choice runs. */
export interface Run {
  choice: Choice;
  /** The course as it is defined (driven the other way, if it is), and as it is on the world's land (what it is called
   *  by there). */
  def: StageDef; onLand: StageDef;
  world: Environment;
  /** The air and the light it is driven in: under a dome, the dome's; else the world's, in the weather and at the hour. */
  env: Environment;
  conditions: Conditions;
  /** Why the weather or the hour asked is not offered here, or ''. */
  unoffered: string;
  /** The car that runs, that car set up for the world and with its wing and the driver's setup, and the car that the
   *  rivals drive: the same without the driver's setup. */
  base: Vehicle; vehicle: Vehicle; rivalCar: Vehicle;
  /** Why a car cannot run here, by its id: its engine needs the oxygen of the air. */
  refused: Map<string, string>;
  /** What its best time is kept under (best.ts). A car with the wing is another car, at each setting. */
  key: string;
}

const dryDay: Conditions = Object.freeze({ weather: 'clear', hour: 'day' });
/** The course on a landform that a choice runs: only on its own world, and not in a rally or on a day's stage. */
const landOf = (c: Choice, world: string): StageDef | undefined => c.rally || c.day ? undefined : LAND_STAGES.find(d => d.id === c.land && d.world === world);

export function resolve(c: Choice): Run {
  const world = WORLDS.find(w => w.id === c.world) ?? EARTH;
  const course = c.day && !c.rally ? dayStage(c.day) : landOf(c, world.id) ?? COURSES[clamp(c.stage, 0, COURSES.length - 1)]!;
  const def = c.reverse && !c.rally ? otherWay(course) : course;
  const unoffered = notOffered(world, def.surface, !!def.dome, c.weather, c.hour);
  const conditions = unoffered ? dryDay : { weather: c.weather, hour: c.hour };
  const env = def.dome ? underDome(world) : inConditions(world, conditions);
  const setUp = (v: Vehicle): Vehicle => withWing(c.setUp ? setUpFor(v, env.gravity) : v, c.wing);
  const refused = new Map(VEHICLES.filter(v => !engineRuns(setUp(v), env)).map(v => [v.id, `Its engine needs oxygen in the air, and the air of ${world.name} has too little.`]));
  const asked = VEHICLES.find(v => v.id === c.car) ?? VEHICLES[0]!, base = refused.has(asked.id) ? VEHICLES.find(v => !refused.has(v.id))! : asked;
  return {
    choice: c, def, onLand: landStage(def, world.land), world, env, conditions, unoffered, base, vehicle: withTune(setUp(base), tuneOf(c)), rivalCar: setUp(base), refused,
    key: bestKey(def.id, env.id, carKey(base.id, c), c.setUp),
  };
}

/** What a rally's best time is kept under: the rally, the world in the weather and at the hour that any of its
 *  courses offers (a course that does not offer them is driven clear and by day), and the car. The same for each of
 *  its stages, whichever is chosen now. */
export function rallyKeyOf(c: Choice): string {
  const x = RALLIES.find(y => y.id === c.rally);
  if (!x) throw new RangeError('no rally: ' + c.rally);
  const runs = x.loops.flat().map(id => resolve({ ...c, stage: COURSES.findIndex(s => s.id === id) })), first = runs[0]!;
  const weather = runs.find(r => r.conditions.weather !== 'clear')?.conditions.weather ?? 'clear', hour = runs.find(r => r.conditions.hour !== 'day')?.conditions.hour ?? 'day';
  return bestKey('rally:' + x.id, inConditions(first.world, { weather, hour }).id, carKey(first.base.id, c), c.setUp);
}

/** "NORTH CUT · 4.9 km of gravel", and under a dome that it holds Earth's air. */
export const aboutRun = (r: Run): string => `${r.def.name} · ${r.def.km} km of ${r.onLand.label.toLowerCase()}${r.def.dome ? ' under a dome of Earth\'s air' : ''}${r.choice.day && !r.choice.rally ? ` · the stage of ${r.choice.day}` : ''}`;

/** One thing that can be chosen in a row of the menu: the choice that choosing it makes, whether it is the one that
 *  runs now, and why it cannot be chosen here, if it cannot. */
export interface Item { name: string; choice: Choice; current: boolean; off: string }
export interface Row { label: string; items: Item[] }

const WINGS = [['None', -1], ['Flat', 0], ['Half', 0.5], ['Steep', 1]] as const;
const WEATHER_NAMES: readonly [string, Weather][] = [['Clear', 'clear'], ['Rain', 'rain'], ['Fog', 'fog']];
const HOUR_NAMES: readonly [string, Hour][] = [['Day', 'day'], ['Low sun', 'low'], ['Night', 'night']];

/** The menu's rows for a choice: the stages (the mountain and the road stages among them, numbered after the courses
 *  under a dome so that old addresses hold, and the stage of the day: of `today`, or of the day chosen), the courses
 *  under a dome, the way, the rallies, the worlds, the cars, the wing, the weather and the hour, and the setup. What is
 *  current is what runs, so a car that cannot run here is never current. */
export function rowsOf(c: Choice, today = ''): Row[] {
  const r = resolve(c), surface = r.def.surface, dome = !!r.def.dome, w = r.conditions;
  const course = COURSES[clamp(c.stage, 0, COURSES.length - 1)]!, day = c.day || today;
  const land = landOf(c, r.world.id);
  const stage = (s: StageDef): Item => ({ name: s.name, choice: { ...c, stage: COURSES.indexOf(s), rally: '', day: '', land: '' }, current: !c.rally && !c.day && !land && s === course, off: '' });
  // the courses on this world's landforms, after the courses
  const forms = LAND_STAGES.filter(d => d.world === r.world.id).map((d): Item => ({ name: d.name, choice: { ...c, land: d.id, rally: '', day: '' }, current: d === land, off: '' }));
  return [
    { label: 'stage', items: [...[...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES].map(stage), ...forms, ...(day ? [{ name: dayStage(day).name, choice: { ...c, day, rally: '', land: '' }, current: !c.rally && !!c.day, off: '' }] : [])] },
    { label: 'dome', items: DOME_STAGES.map(stage) },
    // the way the stage is driven: a rally's stages are driven as they are
    { label: 'way', items: [['Forward', false], ['Reverse', true]].map(([name, x]) => ({ name: name as string, choice: { ...c, reverse: x as boolean }, current: !c.rally && c.reverse === x, off: c.rally ? 'A rally drives its stages as they are.' : '' })) },
    // a rally starts at its first course
    { label: 'rally', items: RALLIES.map(x => ({ name: x.name, choice: { ...c, rally: x.id, reverse: false, day: '', land: '', stage: COURSES.findIndex(s => s.id === x.loops[0]![0]) }, current: c.rally === x.id, off: '' })) },
    // a course on a landform stays chosen only on its own world
    { label: 'world', items: WORLDS.map(x => ({ name: x.name, choice: { ...c, world: x.id, land: LAND_STAGES.some(d => d.id === c.land && d.world === x.id) ? c.land : '' }, current: x === r.world, off: '' })) },
    { label: 'car', items: VEHICLES.map(v => ({ name: v.name, choice: { ...c, car: v.id }, current: v === r.base, off: r.refused.get(v.id) ?? '' })) },
    // the rear wing: more grip in fast corners for more drag on the straights, in proportion to the air
    { label: 'wing', items: WINGS.map(([name, x]) => ({ name, choice: { ...c, wing: x }, current: x === c.wing, off: '' })) },
    // the weather and the hour: on Earth's open courses, and no rain on snow
    { label: 'weather', items: WEATHER_NAMES.map(([name, x]) => ({ name, choice: { ...c, weather: x }, current: x === w.weather, off: notOffered(r.world, surface, dome, x, w.hour) })) },
    { label: 'hour', items: HOUR_NAMES.map(([name, x]) => ({ name, choice: { ...c, hour: x }, current: x === w.hour, off: notOffered(r.world, surface, dome, w.weather, x) })) },
    // the driver's setup: as built, or the driver's own, which the page sets on a screen of its own (tuneRows)
    { label: 'setup', items: [{ name: 'As built', choice: { ...c, ...AS_BUILT }, current: asBuilt(c), off: '' }, { name: asBuilt(c) ? 'Change' : 'Own', choice: c, current: !asBuilt(c), off: '' }] },
  ];
}

/** The front's share of the braking of the car that a choice runs, as built. */
const brakeShare = (c: Choice): number => { const v = resolve({ ...c, ...AS_BUILT }).vehicle; return v.brakeF / (v.brakeF + v.brakeR); };

/** The rows of the setup's screen: each of the driver's settings in its five steps, named by what it does to the car
 *  that runs (the brakes by the front's share of the braking, as built among them). */
export function tuneRows(c: Choice): Row[] {
  const share = brakeShare(c), steps = [-2, -1, 0, 1, 2];
  const row = (label: string, k: keyof Tune, name: (n: number) => string, built = 'As built'): Row => ({ label, items: steps.map(n => ({ name: n ? name(n) : built, choice: { ...c, [k]: n }, current: c[k] === n, off: '' })) });
  const pc = (n: number): string => `${Math.round((share + n * TUNE_STEP.brakes) * 100)}%`;
  const signed = (x: number): string => (x < 0 ? '\u2212' : '+') + Math.abs(x);
  return [
    row('ride height', 'ride', n => `${signed(Math.round(n * TUNE_STEP.ride * 100))} cm`),
    row('springs', 'springs', n => ['Softest', 'Soft', '', 'Stiff', 'Stiffest'][n + 2]!),
    row('front brakes', 'brakes', pc, pc(0)),
    row('differentials', 'diff', n => ['Loosest', 'Looser', '', 'Tighter', 'Tightest'][n + 2]!),
    row('gearing', 'gearing', n => ['Longest', 'Longer', '', 'Shorter', 'Shortest'][n + 2]!),
  ];
}
/** What each of the setup's rows does, for the line under them. */
export const tuneWhy = (c: Choice): string[] => [
  'Higher clears bumps, crests and landings; lower keeps the car flatter in the corners.',
  'Stiffer springs and anti-roll bars, damped alike, answer the steering sooner and grip less over bumps; the ride height stays.',
  `The front's share of the braking, ${Math.round(brakeShare(c) * 100)}% as built: more at the front keeps the car straight under the brakes; more at the back turns it in.`,
  'Tighter couplings in the differentials put the power down on loose ground and push the car wide in tight corners.',
  'Shorter gearing pulls harder out of the corners and reaches the limiter sooner on the straights.',
];

/** The item `dir` steps to from the current one of a row, round past the ends, passing over what cannot be chosen; from
 *  a row with none current, the first or the last that can. -1 where nothing else can be chosen. Any screen's rows. */
export function stepRow(items: readonly { current: boolean; off: string }[], dir: 1 | -1): number {
  const n = items.length, at = items.findIndex(i => i.current);
  for (let k = 1; k <= n; k++) {
    const i = at < 0 ? (dir > 0 ? k - 1 : n - k) : ((at + dir * k) % n + n) % n, item = items[i]!;
    if (!item.off && !item.current) return i;
  }
  return -1;
}

/** Why things in a row cannot be chosen, each reason once. */
export const reasonsOf = (row: Row): string[] => [...new Set(row.items.map(i => i.off).filter(Boolean))];
