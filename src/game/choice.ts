// What the driver chooses before a run: the stage, the world, the car, its wing and its setup, the weather and the
// hour, and whether a car on another world is set up for its gravity; and what the driver makes: a stage, a world and
// a car of the driver's own (own.ts, environment.ts: ownWorld, vehicle.ts: withBuild). A choice is read from the
// page's address and written back to it, and it resolves to what runs: the course on the world's land, the air it is
// driven in and the car, with the reasons for what is not offered. The menu's rows are made of it. Nothing here needs
// a browser.

import { EARTH, HOURS, OWN_AIR_MOST, OWN_GRAVITY, OWN_TEMPERATURE, WEATHERS, WORLDS, inConditions, notOffered, offered, ownWorld, underDome, type Conditions, type Environment, type Hour, type Weather } from '../sim/environment.ts';
import { engineRuns } from '../sim/physics.ts';
import { labOf, labParts, labText } from './lab.ts';
import { TEST_GROUNDS, TEST_KINDS, testStage, type TestKind } from './proving.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, MOUNTAIN_STAGES, ROAD_STAGES, STAGES, SURFACE_NAMES, otherWay, sprintOf, sprintable, type StageDef, type Surface } from '../sim/stage.ts';
import { clamp } from '../sim/util.ts';
import { AS_BUILT, BUILD_KEYS, BUILD_RANGE, CARS, DRIVE_STEPS, FAN_FORCES, STANDARD, TUNE_KEYS, TUNE_MOST, TUNE_STEP, VEHICLES, KIT_BUILT, carries, fanReach, setUpFor, tyreMaterialOf, withBuild, withDrive, withFans, withKit, withLab, withSkyPanel, withTune, type Build, type Tune, type TyreMaterial, type Vehicle } from '../sim/vehicle.ts';
import { landStage } from '../sim/world.ts';
import { bestKey } from './best.ts';
import { DAY, dayStage } from './daily.ts';
import { FIRST_TRACK, TRACK_STEP_KEYS, ownStage, trackOf, type Track } from './own.ts';
import type { Lesson } from './school.ts';
import { EVENTS, RALLIES, courseById, legOf, legsOf, worldsOf, type LegDef, type RallyDef } from './rally.ts';
import { PORTAL_CAR, portalRecommendedFor, recommendedFor, type Recommended } from './recommend.ts';

export interface Choice {
  /** The course: its place in COURSES, which old addresses number it by. */
  stage: number;
  /** The world's id. */
  world: string;
  /** The car's id, as asked: a car that cannot run in the world's air gives way to the first that can (resolve). */
  car: string;
  /** The aero kit's setting, which is its wing's, 0 flat to 1 steepest, or −1 for no kit (vehicle.ts: withKit); as
   *  built KIT_BUILT. Named for the wing that the kit took the place of on 2026-12-15, as the address is. */
  wing: number;
  /** As asked: where they are not offered, the run is clear and by day (resolve). */
  weather: Weather; hour: Hour;
  /** Whether a car on another world is set up for its gravity; if not, it is as it is on Earth. Not on a portal track,
   *  which has `builtFor`. */
  setUp: boolean;
  /** On a portal track, the world whose gravity the car is set up for (one of WORLDS), and driven as it is on every
   *  world of the track; '' for the car as it is built (Earth's car for Earth, a car made for one world for that one).
   *  A car made for one world is always as it is built. Elsewhere not read. */
  builtFor: string;
  /** The id of a rally or of a portal track (rally.ts: EVENTS), or '' for one stage. A rally drives its own courses: `stage` is the one that
   *  runs now. */
  rally: string;
  /** The stage of a day (daily.ts), YYYY-MM-DD, in place of `stage`; or ''. */
  day: string;
  /** A course on a landform of one world's land (stage.ts: LAND_STAGES), its id, in place of `stage`; or ''. Since
   *  2026-12-18 on any world (until then only on its own, and elsewhere `stage` ran). */
  land: string;
  /** Whether the stage is driven the other way (stage.ts: otherWay). A rally drives its stages as they are. */
  reverse: boolean;
  /** Whether the stage's sprint is driven (stage.ts: sprintOf), where the stage has one; not in a rally, on the stage
   *  of the day or on a stage of the driver's own. */
  short: boolean;
  /** Practice: a stage driven with no best time, no ghost, no rivals and no result, whose setup can be changed from the
   *  pause (the playtest of 2026-12-12); not in a rally or on the stage of the day (practises). */
  practice: boolean;
  /** A test track (proving.ts) in place of every stage, but in a rally: its kind, or ''; and the surface it is on. */
  test: '' | TestKind; ground: Surface;
  /** What the lab switches off, for testing (lab.ts): its keys joined by full stops, or ''. Such a run keeps no best time. */
  lab: string;
  /** The driver's setup (vehicle.ts: Tune), each in steps from −2 to 2; 0 is the car as built. */
  ride: number; springs: number; brakes: number; diff: number; gearing: number;
  /** The turbo's anti-lag (assists.ts: ANTILAG), on as the car is built: part of the setup since 2026-12-14 (AP of
   *  docs/PLAN.md), where it was one of the page's settings beside the aids. Nothing for a car with no turbo, and not
   *  in a best time's key: a best time says what it was set with. */
  antilag: boolean;
  /** A fan car's fans' force (vehicle.ts: withFans), as a share of the force it is built with, 1, from half to four
   *  times (FAN_FORCES): the car is built for that load. Part of the setup since 2026-12-15, as the user asked; nothing
   *  for a car with no fans. More than the fans can press with in the air of the run is held to that (fansIn). */
  fans: number;
  /** An electric car's motors and battery together (vehicle.ts: withDrive), as a share of the power it has for the
   *  world as built, 1, with a pack to match: from a quarter to four times (DRIVE_STEPS). Part of the setup since
   *  2026-12-17, as the user asked; nothing for a car with an engine. */
  drive: number;
  /** A stage of the driver's own (own.ts), in place of `stage`: its surface, or '' for none; and its numbers (Track),
   *  which are kept while it is not chosen. A rally drives its own courses. */
  track: Surface | '';
  km: number; layout: number; corners: number; width: number; hills: number; crests: number; extras: number; trees: number; villages: number;
  /** A world of the driver's own (environment.ts: ownWorld): the world chosen, with this gravity, m/s² (0: its own),
   *  its air this many times as dense (1: as it is), and this temperature by day, K (0: its own). */
  gravity: number; air: number; temperature: number;
  /** A car of the driver's own build (vehicle.ts: Build): each a multiple of the car as it is, 1. */
  mass: number; power: number; grip: number;
}

const { surface: _first, ...TRACK_NUMBERS } = FIRST_TRACK;

export const FIRST_CHOICE: Choice = Object.freeze({ stage: 0, world: EARTH.id, car: VEHICLES[0]!.id, wing: KIT_BUILT, weather: 'clear', hour: 'day', setUp: true, builtFor: '', rally: '', day: '', land: '', reverse: false, short: false, practice: false, test: '', ground: 'tarmac', lab: '', ...AS_BUILT, antilag: true, fans: 1, drive: 1, track: '', ...TRACK_NUMBERS, gravity: 0, air: 1, temperature: 0, ...STANDARD });

/** The keys of the address that a choice is written in. The page has others of its own (auto, at, camera, gearbox,
 *  check), which a choice leaves as they are. */
export const CHOICE_KEYS = ['stage', 'world', 'car', 'wing', 'weather', 'hour', 'setup', 'for', 'rally', 'day', 'land', 'reverse', 'short', 'practice', 'test', 'ground', 'lab', ...TUNE_KEYS, 'antilag', 'fans', 'drive', 'track', 'km', 'layout', ...TRACK_STEP_KEYS, 'gravity', 'air', 'temperature', ...BUILD_KEYS] as const;

/** The part of an address's search parameters that a choice is read from. */
export interface Params { get(key: string): string | null; has(key: string): boolean }

/** The choice that an address names: what it leaves out, or names wrongly, is the first choice's. */
export function choiceOf(q: Params): Choice {
  // a number of the address, or `or` where it is left out or is not a number; to the hundredth, so that it is written as read
  const num = (key: string, or: number): number => { const x = q.has(key) ? +(q.get(key) || NaN) : NaN; return Number.isFinite(x) ? Math.round(x * 100) / 100 : or; };
  const surface = SURFACES.find(s => s === q.get('track')) ?? '';
  const { surface: _, ...track } = surface ? trackOf({ surface, km: num('km', FIRST_TRACK.km), layout: num('layout', FIRST_TRACK.layout), ...Object.fromEntries(TRACK_STEP_KEYS.map(k => [k, num(k, 0)])) } as Track) : FIRST_TRACK;
  return {
    stage: clamp(Math.round(+(q.get('stage') ?? 0)) || 0, 0, COURSES.length - 1),
    world: (WORLDS.find(w => w.id === q.get('world')) ?? EARTH).id,
    car: (CARS.find(v => v.id === q.get('car')) ?? VEHICLES[0]!).id,
    // the aero kit: ?wing alone is the steepest, ?wing=off none, and with no ?wing the kit is as built (an address of
    // before 2026-12-15 that named no wing had none; one that named a setting now has the kit at that setting)
    wing: !q.has('wing') ? KIT_BUILT : q.get('wing') === 'off' ? -1 : clamp(+(q.get('wing') || 1) || 0, 0, 1),
    weather: WEATHERS.find(w => w === q.get('weather')) ?? 'clear',
    hour: HOURS.find(h => h === q.get('hour')) ?? 'day',
    setUp: q.get('setup') !== 'earth',
    builtFor: WORLDS.find(w => w.id === q.get('for'))?.id ?? '',
    rally: EVENTS.find(r => r.id === q.get('rally'))?.id ?? '',
    day: DAY.test(q.get('day') ?? '') ? q.get('day')! : '',
    land: LAND_STAGES.find(d => d.id === q.get('land'))?.id ?? '',
    reverse: q.has('reverse') && q.get('reverse') !== '0',
    short: q.has('short') && q.get('short') !== '0',
    practice: q.has('practice') && q.get('practice') !== '0',
    test: TEST_KINDS.find(k => k === q.get('test')) ?? '', ground: TEST_GROUNDS.find(g => g === q.get('ground')) ?? 'tarmac', lab: labText(labOf(q.get('lab') ?? '')),
    ...tuneOf(Object.fromEntries(TUNE_KEYS.map(k => [k, clamp(Math.round(+(q.get(k) ?? 0)) || 0, -TUNE_MOST, TUNE_MOST)])) as unknown as Tune),
    // on unless ?antilag=0
    antilag: q.get('antilag') !== '0',
    fans: clamp(num('fans', 1), FAN_FORCES[0]!, FAN_FORCES[FAN_FORCES.length - 1]!),
    drive: clamp(num('drive', 1), DRIVE_STEPS[0]!, DRIVE_STEPS[DRIVE_STEPS.length - 1]!),
    track: surface, ...track,
    gravity: num('gravity', 0) > 0 ? clamp(num('gravity', 0), OWN_GRAVITY[0], OWN_GRAVITY[1]) : 0, air: clamp(num('air', 1), 0, OWN_AIR_MOST),
    temperature: num('temperature', 0) > 0 ? clamp(num('temperature', 0), OWN_TEMPERATURE[0], OWN_TEMPERATURE[1]) : 0,
    ...Object.fromEntries(BUILD_KEYS.map(k => [k, clamp(num(k, 1), BUILD_RANGE[k][0], BUILD_RANGE[k][1])])) as unknown as Build,
  };
}

const SURFACES = Object.keys(SURFACE_NAMES) as Surface[];
/** The track of a choice (own.ts), whether or not it is chosen now: on gravel, where no surface is. */
export const trackIn = (c: Choice): Track => ({ surface: c.track || FIRST_TRACK.surface, km: c.km, layout: c.layout, corners: c.corners, width: c.width, hills: c.hills, crests: c.crests, extras: c.extras, trees: c.trees, villages: c.villages });
/** The build of a choice's car. */
export const buildOf = (c: Build): Build => ({ mass: c.mass, power: c.power, grip: c.grip });
const standard = (c: Build): boolean => BUILD_KEYS.every(k => c[k] === 1);

/** The most of its force, as a share of the force it is built with, that a fan car's fans can press with in air of `rho`
 *  kg/m³ (vehicle.ts: fanPress, with no force to hold them): at least 1. */
export function fansMost(v: Vehicle, rho: number): number {
  return v.fan ? Math.max(1, fanReach(v.fan, rho) / v.fan.force) : 1;
}
/** The fans' force that a choice asks for, held to what they can press with in the air (fansMost): a car built for a
 *  force its fans cannot reach is not built. Less than 1 is as asked. */
export const fansIn = (asked: number, v: Vehicle, rho: number): number => asked > 1 ? Math.min(asked, fansMost(v, rho)) : asked;

/** The driver's setup of a choice. */
export const tuneOf = (c: Tune): Tune => ({ ride: c.ride, springs: c.springs, brakes: c.brakes, diff: c.diff, gearing: c.gearing });
const asBuilt = (c: Tune): boolean => TUNE_KEYS.every(k => !c[k]);
/** What a car's name gets in a best time's key: its aero kit, at its setting or off (none for a car built with no
 *  kit), its setup and its build, where they are not as built ("+mass120": 1.2 times the mass). */
const carKey = (v: Vehicle, c: Choice): string => v.id + (c.wing === KIT_BUILT || v.bare ? '' : c.wing < 0 ? '+kitoff' : `+kit${Math.round(c.wing * 100)}`) + TUNE_KEYS.filter(k => c[k]).map(k => `+${k}${c[k]}`).join('')
  + (v.fan && c.fans !== 1 ? `+fans${Math.round(c.fans * 100)}` : '')
  + (v.powertrain === 'electric' && c.drive !== 1 ? `+drive${Math.round(c.drive * 100)}` : '')
  + BUILD_KEYS.filter(k => c[k] !== 1).map(k => `+${k}${Math.round(c[k] * 100)}`).join('');

/** On a portal track, the worlds that a choice's car can be built for, from the least gravity to the most: of the
 *  track's, those whose build carries it on the heaviest (vehicle.ts: carries), its own among them, which resolve keeps
 *  (it builds the car as it is built for one that does not). None for a car made for one world, nor off a portal track. */
export function buildsOf(c: Choice): Environment[] {
  const x = EVENTS.find(y => y.id === c.rally);
  if (!x?.portals || resolve(c).base.home) return [];
  return worldsOf(x).flatMap(id => WORLDS.filter(w => w.id === id)).sort((a, b) => a.gravity - b.gravity)
    .filter(w => resolve({ ...c, builtFor: w.id }).vehicle.setupGravity === w.gravity);
}

/** Why a car cannot run: its engine needs the oxygen of the air; or, on a portal track, it is made for a lighter world
 *  than its heaviest, on which its springs would not carry it (vehicle.ts: carries). */
export const NO_OXYGEN = 'Its engine needs more oxygen than the air here has.';
export const TOO_LIGHT = 'It is made for a lighter world: on the heaviest world here its springs would not carry it.';

/** What a car on a portal track gets in a best time's key for the world it is built for, where that is not its own:
 *  "+for-lhs1140b". */
const forKey = (v: Vehicle, gravity: number | false | undefined): string => gravity && !v.home && gravity !== v.setupGravity ? `+for-${WORLDS.find(w => w.gravity === gravity)?.id ?? gravity}` : '';

/** The address's parameters for a choice, each left out where it is the first choice's, so that the first choice is
 *  the bare address. The page writes them over the choice's keys of its address (CHOICE_KEYS) and keeps the others. */
export function paramsOf(c: Choice): [key: string, value: string][] {
  const p: [string, string][] = [];
  if (c.stage) p.push(['stage', String(c.stage)]);
  if (c.world !== FIRST_CHOICE.world) p.push(['world', c.world]);
  if (c.car !== FIRST_CHOICE.car) p.push(['car', c.car]);
  if (c.wing !== KIT_BUILT) p.push(['wing', c.wing < 0 ? 'off' : String(c.wing)]);
  if (c.weather !== 'clear') p.push(['weather', c.weather]);
  if (c.hour !== 'day') p.push(['hour', c.hour]);
  if (!c.setUp) p.push(['setup', 'earth']);
  if (c.builtFor) p.push(['for', c.builtFor]);
  if (c.rally) p.push(['rally', c.rally]);
  if (c.day) p.push(['day', c.day]);
  if (c.land) p.push(['land', c.land]);
  if (c.reverse) p.push(['reverse', '1']);
  if (c.short) p.push(['short', '1']);
  if (c.practice) p.push(['practice', '1']);
  if (c.lab) p.push(['lab', c.lab]);
  if (c.test) { p.push(['test', c.test]); if (c.ground !== 'tarmac') p.push(['ground', c.ground]); }
  for (const k of TUNE_KEYS) if (c[k]) p.push([k, String(c[k])]);
  if (!c.antilag) p.push(['antilag', '0']);
  if (c.fans !== 1) p.push(['fans', String(c.fans)]);
  if (c.drive !== 1) p.push(['drive', String(c.drive)]);
  // the numbers of a stage of the driver's own are written only while it is chosen
  if (c.track) {
    p.push(['track', c.track]);
    for (const k of ['km', 'layout', ...TRACK_STEP_KEYS] as const) if (c[k] !== FIRST_TRACK[k]) p.push([k, String(c[k])]);
  }
  if (c.gravity) p.push(['gravity', String(c.gravity)]);
  if (c.air !== 1) p.push(['air', String(c.air)]);
  if (c.temperature) p.push(['temperature', String(c.temperature)]);
  for (const k of BUILD_KEYS) if (c[k] !== 1) p.push([k, String(c[k])]);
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
  /** The world chosen, as it is (one of WORLDS), and the world that runs: the same, or that world with the driver's
   *  own gravity and air (environment.ts: ownWorld). */
  home: Environment; world: Environment;
  /** The air and the light it is driven in: under a dome, the dome's; else the world's, in the weather and at the hour. */
  env: Environment;
  conditions: Conditions;
  /** Why the weather or the hour asked is not offered here, or ''. */
  unoffered: string;
  /** The cars offered here (CARS: those made for another world, or for this one changed, are not), the car that runs
   *  (one of them), that car in the driver's build, set up for the world and with its wing and
   *  the driver's setup, and the car that the rivals drive: the same without the driver's setup. */
  cars: readonly Vehicle[]; base: Vehicle; vehicle: Vehicle; rivalCar: Vehicle;
  /** Why a car cannot run here, by its id: its engine needs the oxygen of the air. */
  refused: Map<string, string>;
  /** What its best time is kept under (best.ts). A car with the wing is another car, at each setting. */
  key: string;
}

/** The course on a landform that a choice runs, on any world; not in a rally or on a day's stage. */
const landOf = (c: Choice): StageDef | undefined => c.rally || c.day ? undefined : LAND_STAGES.find(d => d.id === c.land);

/** The courses laid for a world (StageDef.world): Earth's, or the courses on its landforms. */
export const ownCourses = (world: string): StageDef[] => [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES, ...LAND_STAGES].filter(d => d.world === world);
/** A choice on another world, as it is (with no gravity, air or temperature of the driver's own). With `follow` (the
 *  menu's choice of a world), a course laid for the world it leaves goes to the new world's own: on Earth the course
 *  of Earth's that `stage` holds (or the first), elsewhere that world's first; a course from another world, one under
 *  a dome, the driver's own, a test track, a rally and the stage of the day stay as they are, and so does a course on
 *  a world with none of its own. Without it (the lab's world, changed at speed) the course stays. Since 2026-12-18:
 *  until then a course on a landform was dropped on another world, and `stage` ran there. */
export function onWorld(c: Choice, world: string, follow = true): Choice {
  const to: Choice = { ...c, world, gravity: 0, air: 1, temperature: 0 };
  if (!follow || world === c.world || c.rally || c.day || c.track || c.test) return to;
  const def = landOf(c) ?? COURSES[clamp(c.stage, 0, COURSES.length - 1)]!, own = ownCourses(world);
  if (def.world !== c.world || !own.length) return to;
  if (world !== EARTH.id) return { ...to, land: own.find(d => d.form)?.id ?? '' };
  return { ...to, land: '', stage: own.includes(COURSES[c.stage]!) ? c.stage : COURSES.indexOf(own[0]!) };
}

/** The place in COURSES of a rally's first course (0 where it is a course on a world's land): what `stage` holds while
 *  the rally is chosen. */
export const firstCourse = (x: RallyDef): number => Math.max(0, COURSES.findIndex(s => s.id === legOf(x.loops[0]![0]!).course));
/** A rally's stages as a choice runs them, loop by loop. */
export const rallyRuns = (c: Choice, x: RallyDef): Run[][] => { const of = c.rally === x.id ? c : { ...c, rally: x.id }; return x.loops.map(loop => loop.map(l => resolve(of, legOf(l)))); };
/** Where and in what a stage of a rally is driven, where that is not the plain: its world, in a rally that has more
 *  than one, "under a dome", and a weather and an hour that are not a clear day: ["Mars", "dust storm"]. */
export function legMore(r: Run): string[] {
  const x = EVENTS.find(y => y.id === r.choice.rally), c = r.conditions;
  return [x && worldsOf(x).length > 1 ? r.home.name : '', r.def.dome ? 'under a dome' : '', c.weather === 'dust' ? 'dust storm' : c.weather !== 'clear' ? c.weather : '', c.hour === 'low' ? 'low sun' : c.hour === 'night' ? 'night' : ''].filter(Boolean);
}
/** What a stage of a rally is, in a line: "NORTH CUT · 6.4 km of gravel", and where and in what: "· Mars · dust storm". */
export function legLine(r: Run, sep = ' of '): string {
  const more = legMore(r);
  return `${r.onLand.name} · ${r.def.km} km${sep}${r.onLand.label.toLowerCase()}` + (more.length ? ' · ' + more.join(' · ') : '');
}

/** Whether a choice asks for a sprint where one can be driven: a time trial on a course. */
export const sprints = (c: Choice): boolean => c.short && !c.rally && !c.day && !c.track && !c.test;
/** Whether a choice is driven as practice: not a rally's or the stage of the day's. */
export const practises = (c: Choice): boolean => c.practice && !c.rally && !c.day;
/** Whether a choice is driven in the lab: practice on a test track, whose car, world, setup and switches change at
 *  speed from the pause (AM of docs/PLAN.md; figures.ts). */
export const inLab = (c: Choice): boolean => practises(c) && !!c.test;

/** What a choice runs. A rally's choice runs its first stage; with `leg`, that stage of it. A stage of a rally may fix
 *  its own world, weather, hour, direction and length (rally.ts: LegDef); the run's `choice` stays the rally's, so
 *  that none of it reaches the address or the menu. A car is refused in a rally if any of its stages refuses it, and
 *  offered only if every one of them offers it. */
export function resolve(choice: Choice, leg?: LegDef): Run {
  const x = EVENTS.find(y => y.id === choice.rally);
  if (!x) return one(choice, undefined);
  const legs = legsOf(x), all = new Map<string, string>();
  let common: readonly Vehicle[] = CARS;
  for (const l of legs) {
    const run = one(choice, l);
    for (const [id, why] of run.refused) if (!all.has(id)) all.set(id, why);
    common = common.filter(v => run.cars.includes(v));
  }
  return one(choice, leg ?? legs[0]!, all, common, x.portals ? spanOf(choice, x) : undefined);
}

/** What a portal track's one car is made for (resolve): the gravity it is set up for, m/s², or 0 for the car as it is
 *  built; the thickest air of the track's worlds, which its fans' force is held to; the thinnest, which its panel that
 *  faces the sky is made for; the tyres that the coldest needs; and the heaviest world, on which its springs must carry
 *  it (vehicle.ts: carries). Since 2026-12-21, as the user asked ("the same car
 *  with the exact same setup throughout"): until then the car was set up for each world as it came through a portal. */
export interface Span { gravity: number; thick: number; thin: number; shod: TyreMaterial['id']; heavy: Environment }
const COLDER: readonly TyreMaterial['id'][] = ['rubber', 'cold-rubber', 'spring'];
/** A portal track's span for a choice, from its worlds as they are (its stages are in their open air, whose density and
 *  coldest hour no weather or hour changes). */
export function spanOf(c: Pick<Choice, 'builtFor'>, x: RallyDef): Span {
  const worlds = worldsOf(x).map(id => WORLDS.find(w => w.id === id) ?? EARTH), air = worlds.map(w => w.airDensity);
  const shod = COLDER[Math.max(...worlds.map(w => COLDER.indexOf(tyreMaterialOf(w).id)))]!;
  const heavy = worlds.reduce((a, w) => w.gravity > a.gravity ? w : a);
  return { gravity: WORLDS.find(w => w.id === c.builtFor)?.gravity ?? 0, thick: Math.max(...air), thin: Math.min(...air), shod, heavy };
}

/** What a lesson of the driving school runs (school.ts): its track on its world (Earth where it names none) as it is,
 *  clear and by day, in its car (the four-wheel-drive car where it names none) as built, and built for the world's
 *  gravity as the first choice is; a lesson of the setup with its one setting at `setting`. The run's `choice` stays the driver's, so that the menu and the address keep what
 *  they had. */
export function resolveLesson(choice: Choice, lesson: Lesson, setting?: number): Run {
  // the one setting that a lesson of the setup opens, as its screen has it (its start where none is given)
  const tuned = lesson.setup ? { [lesson.setup.key]: setting ?? lesson.setup.start } : {};
  return { ...one({ ...FIRST_CHOICE, car: lesson.car ?? FIRST_CHOICE.car, ...tuned }, { ...lesson.leg, world: lesson.world ?? EARTH.id, weather: 'clear', hour: 'day' }), choice };
}

function one(choice: Choice, leg: LegDef | undefined, refusedToo?: ReadonlyMap<string, string>, onlyThese: readonly Vehicle[] = CARS, span?: Span): Run {
  // a stage that names its world is on that world as it is
  const c: Choice = leg ? { ...choice, ...(leg.world ? { world: leg.world, gravity: 0, air: 1, temperature: 0 } : {}), weather: leg.weather ?? choice.weather, hour: leg.hour ?? choice.hour } : choice;
  const home = WORLDS.find(w => w.id === c.world) ?? EARTH, world = ownWorld(home, c.gravity || home.gravity, home.airDensity * c.air, c.temperature || home.temperature);
  const course = leg ? courseById(leg.course) ?? COURSES[0]! : c.test && !c.rally ? testStage(c.test, c.ground) : c.track && !c.rally ? ownStage(trackIn(c)) : c.day && !c.rally ? dayStage(c.day) : landOf(c) ?? COURSES[clamp(c.stage, 0, COURSES.length - 1)]!;
  // (a stage of a portal track is the course's first part, under the course's own name, and its id says how much of
  // it, so that two tracks that drive the same course to other lengths name two stages: the menu's routes are kept by it)
  const sized = leg?.share ? { ...sprintOf({ ...course, sprint: leg.share }), id: `${course.id}-portal-${Math.round(leg.share * 100)}`, name: course.name } : (leg ? !!leg.short : sprints(c)) && sprintable(course) ? sprintOf(course) : course;
  const def = (leg ? !!leg.reverse : c.reverse && !c.rally) ? otherWay(sized) : sized;
  const unoffered = notOffered(world, def.surface, !!def.dome, c.weather, c.hour);
  const conditions = offered(world, def.surface, !!def.dome, c);
  const env = def.dome ? underDome(world) : inConditions(world, conditions);
  const build = buildOf(c), off = labParts(c.lab).off, built = (v: Vehicle): Vehicle => withBuild(v, build);
  // (the lab's parts come off last, so that with no air on the body there is no wing either)
  // (a fan car's fans' force comes after the gravity's, as its own share of the force set up for it, held to the air)
  // (an electric car's motors and battery, sized for the gravity it is set up for, before it is set up for it)
  // (on a portal track one car for every world: set up for the gravity of the world it is built for, or as it is
  // built, a car made for one world always; its fans held to the thickest air, its panel made for the thinnest, its
  // tyres for the coldest)
  // (a build that would not carry the car on the track's heaviest world is not offered there, and the car is as built)
  const upFor = (v: Vehicle, at: number): Vehicle => { const b = built(v); return at ? setUpFor(withDrive(b, c.drive, at), at) : withDrive(b, c.drive, b.setupGravity); };
  const upOf = (v: Vehicle): Vehicle => {
    if (!span) return upFor(v, c.setUp ? env.gravity : 0);
    const at = v.home ? 0 : span.gravity, x = upFor(v, at);
    return at && !carries(withFans(x, fansIn(c.fans, x, span.thick)), span.heavy.gravity, span.heavy.airDensity) ? upFor(v, 0) : x;
  };
  const fansOf = (v: Vehicle): number => fansIn(c.fans, upOf(v), span ? span.thick : env.airDensity);
  // (an electric car on a world whose air cannot carry its motors' heat has a panel that faces the sky, set up or not)
  const fitted = (v: Vehicle): Vehicle => withLab(withSkyPanel(withKit(withFans(upOf(v), fansOf(v)), c.wing), span ? { airDensity: span.thin } : env), off);
  const setUp = (v: Vehicle): Vehicle => span ? { ...fitted(v), shod: span.shod } : fitted(v);
  // a car made for one world is offered on that world as it is, in its open air and under its domes (AL)
  // (but on a portal track, which leads through every world, on all of them)
  const everywhere = !!EVENTS.find(y => y.id === c.rally)?.portals;
  const cars = onlyThese.filter(v => !v.home || everywhere || (v.home === home.id && world === home));
  const refused = new Map([...cars.filter(v => !engineRuns(setUp(v), env)).map(v => [v.id, NO_OXYGEN] as const),
    // (on a portal track, a car whose springs would not carry it on the heaviest world: a car made for a lighter one)
    ...cars.filter(v => span && !carries(setUp(v), span.heavy.gravity, span.heavy.airDensity)).map(v => [v.id, TOO_LIGHT] as const), ...(refusedToo ?? [])]);
  // (a car that does not run here gives way to the first that does; on a portal track to the car recommended there)
  const asked = cars.find(v => v.id === c.car) ?? cars[0]!, runs = cars.filter(v => !refused.has(v.id));
  const base = refused.has(asked.id) ? (span && runs.find(v => v.id === PORTAL_CAR)) || runs[0]! : asked;
  return {
    choice, def, onLand: landStage(def, world.land), home, world, env, conditions, unoffered, cars, base, vehicle: withTune(setUp(base), tuneOf(c)), rivalCar: setUp(base), refused,
    // (the fans' force as the air holds it: 400% asked on Earth is the stock car, and its best time)
    key: bestKey(def.id, env.id, carKey(base, { ...c, fans: fansOf(base) }) + forKey(base, span && upOf(base).setupGravity), !!span || c.setUp || !!base.home),      // a car made for its world is built for it either way
  };
}

/** What a rally's best time is kept under: the rally (and its revision, RallyDef.revision), the world in the weather and at the hour that any of its
 *  courses offers (a course that does not offer them is driven clear and by day), and the car. The same for each of
 *  its stages, whichever is chosen now. */
export function rallyKeyOf(c: Choice): string {
  const x = EVENTS.find(y => y.id === c.rally);
  if (!x) throw new RangeError('no rally: ' + c.rally);
  const runs = legsOf(x).map(l => resolve(c, l)), first = runs[0]!;
  const weather = runs.find(r => r.conditions.weather !== 'clear')?.conditions.weather ?? 'clear', hour = runs.find(r => r.conditions.hour !== 'day')?.conditions.hour ?? 'day';
  return bestKey('rally:' + x.id + (x.revision ? '@' + x.revision : ''), inConditions(first.world, { weather, hour }).id, carKey(first.base, c) + forKey(first.base, x.portals && first.vehicle.setupGravity), !!x.portals || c.setUp || !!first.base.home);
}

/** What is recommended for a choice (recommend.ts): for the car that it runs, in the driver's build and set up for the
 *  world if the choice says so, with no wing and as built; in the air it is driven in; on the ground of its stage on
 *  the world's land, and whether that stage is laid for its world. For a rally, on the ground of its first stage, and
 *  that holds for the whole rally, whose stages are on roads of every kind. */
export function recommendationOf(c: Choice): Recommended {
  // on a portal track the car as built, for its own world, on all of its worlds
  const x = EVENTS.find(y => y.id === c.rally);
  if (x?.portals) return portalRecommendedFor(resolve({ ...c, wing: -1, ...AS_BUILT, fans: 1, drive: 1, builtFor: '' }).vehicle, worldsOf(x).flatMap(id => WORLDS.filter(w => w.id === id)));
  const r = resolve({ ...c, wing: -1, ...AS_BUILT, fans: 1, drive: 1 });
  // (a road laid for another world is driven as any other road: the recommendation for a laid road was made on its own)
  return recommendedFor(r.vehicle, r.env, r.onLand.surface, !c.rally && !!r.onLand.laying && r.def.world === r.home.id);
}
/** The choice with the recommended wing and setup. Only the menu applies it: an address means what it names. */
export function recommendedChoice(c: Choice): Choice {
  const r = recommendationOf(c);
  return { ...c, wing: r.wing, ...tuneOf(r.tune), antilag: r.antilag, fans: r.fans, drive: r.drive, ...(onPortals(c) ? { builtFor: r.builtFor } : {}) };
}
/** Whether a choice drives a portal track, where the world the car is built for is part of its setup. */
const onPortals = (c: Choice): boolean => !!EVENTS.find(y => y.id === c.rally)?.portals;
/** What the wing and the setup of a choice are: the recommendation, the car as built, or the driver's own. Where the
 *  recommendation is the car as built, it is the recommendation. */
export type Preset = 'recommended' | 'built' | 'own';
export function presetOf(c: Choice): Preset {
  const r = recommendationOf(c);
  const portals = onPortals(c);
  if (c.wing === r.wing && TUNE_KEYS.every(k => c[k] === r.tune[k]) && c.antilag === r.antilag && c.fans === r.fans && c.drive === r.drive && (!portals || c.builtFor === r.builtFor)) return 'recommended';
  return c.wing === KIT_BUILT && asBuilt(c) && c.antilag && c.fans === 1 && c.drive === 1 && (!portals || !c.builtFor) ? 'built' : 'own';
}

/** "NORTH CUT · 4.9 km of gravel", and under a dome that it holds Earth's air. */
export const aboutRun = (r: Run): string => `${r.def.name} · ${r.def.km} km of ${r.onLand.label.toLowerCase()}${r.def.dome ? ' under a dome of Earth\'s air' : ''}${r.choice.day && !r.choice.rally && !r.choice.track ? ` · the stage of ${r.choice.day}` : ''}`;

/** One thing that can be chosen in a row of the menu: the choice that choosing it makes, whether it is the one that
 *  runs now, and why it cannot be chosen here, if it cannot. */
export interface Item { name: string; choice: Choice; current: boolean; off: string }
export interface Row { label: string; items: Item[] }

/** The aero kit's steps: off, and its wing flat, at half (as built) and steepest. */
export const KIT_STEPS: readonly (readonly [string, number])[] = [['Off', -1], ['Low', 0], ['Medium', KIT_BUILT], ['High', 1]];
const WEATHER_NAMES: readonly [string, Weather][] = [['Clear', 'clear'], ['Rain', 'rain'], ['Fog', 'fog'], ['Dust', 'dust']];
const HOUR_NAMES: readonly [string, Hour][] = [['Day', 'day'], ['Low sun', 'low'], ['Night', 'night']];

/** The menu's rows for a choice: the stages (the mountain and the road stages among them, numbered after the courses
 *  under a dome so that old addresses hold, and the stage of the day: of `today`, or of the day chosen), the courses
 *  under a dome, the way, the rallies, the worlds, the cars, the wing, the weather and the hour, and the setup. What is
 *  current is what runs, so a car that cannot run here is never current. */
export function rowsOf(c: Choice, today = ''): Row[] {
  const r = resolve(c), surface = r.def.surface, dome = !!r.def.dome, w = r.conditions;
  const course = COURSES[clamp(c.stage, 0, COURSES.length - 1)]!, day = c.day || today;
  // a stage of the driver's own runs in place of every other, but in a rally
  const own = !!c.track && !c.rally, land = own ? undefined : landOf(c), changed = r.world !== r.home;
  const stage = (s: StageDef): Item => ({ name: s.name, choice: { ...c, stage: COURSES.indexOf(s), rally: '', day: '', land: '', track: '', test: '' }, current: !c.rally && !own && !c.day && !land && !c.test && s === course, off: '' });
  // the courses on this world's landforms, after the courses (those of other worlds are the menu's: menu.ts, shelves)
  const forms = LAND_STAGES.filter(d => d.world === r.home.id || d === land).map((d): Item => ({ name: d.name, choice: { ...c, land: d.id, rally: '', day: '', track: '', test: '' }, current: d === land && !c.test, off: '' }));
  return [
    { label: 'stage', items: [...[...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES].map(stage), ...forms, ...(day ? [{ name: dayStage(day).name, choice: { ...c, day, rally: '', land: '', track: '' as const, test: '' as const }, current: !c.rally && !own && !!c.day && !c.test, off: '' }] : [])] },
    { label: 'dome', items: DOME_STAGES.map(stage) },
    // a stage of the driver's own, which the page sets on a screen of its own (trackRows): it leaves a rally
    { label: 'track', items: [{ name: 'Course', choice: { ...c, track: '' }, current: !own, off: '' }, { name: 'Own', choice: { ...c, track: c.track || FIRST_TRACK.surface, rally: '', day: '', land: '', test: '' }, current: own && !c.test, off: '' }] },
    // the way the stage is driven: a rally's stages are driven as they are
    { label: 'way', items: [['Forward', false], ['Reverse', true]].map(([name, x]) => ({ name: name as string, choice: { ...c, reverse: x as boolean }, current: !c.rally && c.reverse === x, off: c.rally ? 'A rally drives its stages as they are.' : '' })) },
    // a rally starts at its first course
    { label: 'rally', items: RALLIES.map(x => ({ name: x.name, choice: { ...c, rally: x.id, reverse: false, day: '', land: '', track: '', test: '', stage: firstCourse(x) }, current: c.rally === x.id, off: '' })) },
    // a course laid for the world it leaves goes to the new world's own (onWorld); the driver's own gravity, air and
    // temperature stay (planet)
    { label: 'world', items: WORLDS.map(x => ({ name: x.name, choice: { ...onWorld(c, x.id), gravity: c.gravity, air: c.air, temperature: c.temperature }, current: x === r.home, off: '' })) },
    // the world with a gravity and an air of the driver's own (planetRows)
    { label: 'planet', items: [{ name: 'As it is', choice: { ...c, gravity: 0, air: 1, temperature: 0 }, current: !changed, off: '' }, { name: changed ? 'Own' : 'Change', choice: c, current: changed, off: '' }] },
    { label: 'car', items: r.cars.map(v => ({ name: v.name, choice: { ...c, car: v.id }, current: v === r.base, off: r.refused.get(v.id) ?? '' })) },
    // the car in a build of the driver's own (buildRows)
    { label: 'build', items: [{ name: 'Standard', choice: { ...c, ...STANDARD }, current: standard(c), off: '' }, { name: standard(c) ? 'Change' : 'Own', choice: c, current: !standard(c), off: '' }] },
    // the rear wing: more grip in fast corners for more drag on the straights, in proportion to the air
    { label: 'wing', items: KIT_STEPS.map(([name, x]) => ({ name, choice: { ...c, wing: x }, current: x === c.wing, off: '' })) },
    // the weather on a world's open courses: Earth's rain and fog, with no rain on snow, and the dust of Mars; the hour on every open course of a world that turns
    { label: 'weather', items: WEATHER_NAMES.map(([name, x]) => ({ name, choice: { ...c, weather: x }, current: x === w.weather, off: notOffered(r.world, surface, dome, x, w.hour) })) },
    { label: 'hour', items: HOUR_NAMES.map(([name, x]) => ({ name, choice: { ...c, hour: x }, current: x === w.hour, off: notOffered(r.world, surface, dome, w.weather, x) })) },
    // the driver's setup: stock (as built), or the driver's own, which the page sets on a screen of its own (tuneRows)
    { label: 'setup', items: [{ name: 'Stock', choice: { ...c, ...AS_BUILT }, current: asBuilt(c), off: '' }, { name: asBuilt(c) ? 'Change' : 'Own', choice: c, current: !asBuilt(c), off: '' }] },
  ];
}

/** The front's share of the braking of the car that a choice runs, as built. */
const brakeShare = (c: Choice): number => { const v = resolve({ ...c, ...AS_BUILT }).vehicle; return v.brakeF / (v.brakeF + v.brakeR); };

/** A setting's row of the setup's screen, in the order of TUNE_KEYS: its name ("gearing") and each step's
 *  ("Shortest", "−4 cm", "Stock"), as a lesson of the setup says them. */
export const tuneRowOf = (c: Choice, k: keyof Tune): Row => tuneRows(c)[TUNE_KEYS.indexOf(k)]!;
/** The rows of the setup's screen: each of the driver's settings in its five steps, named by what it does to the car
 *  that runs (the brakes by the front's share of the braking, as built among them). */
export function tuneRows(c: Choice): Row[] {
  const share = brakeShare(c), steps = [-2, -1, 0, 1, 2];
  const row = (label: string, k: keyof Tune, name: (n: number) => string, built = 'Stock'): Row => ({ label, items: steps.map(n => ({ name: n ? name(n) : built, choice: { ...c, [k]: n }, current: c[k] === n, off: '' })) });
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
  `The front's share of the braking, ${Math.round(brakeShare(c) * 100)}% stock: more at the front keeps the car straight under the brakes; more at the back turns it in.`,
  'Tighter couplings in the differentials put the power down on loose ground and push the car wide in tight corners.',
  'Shorter gearing pulls harder out of the corners and reaches the limiter sooner on the straights.',
];

const signedPc = (x: number): string => `${Math.round(x * 100)}%`;
const LENGTHS = [2, 3, 4, 5, 6, 8, 10, 12], LAYOUTS = [1, 2, 3, 4, 5, 6, 7, 8];
/** The rows of the screen of a stage of the driver's own: its surface, its length, its layout (a seed: each is another
 *  road) and its steps (own.ts: Track). */
export function trackRows(c: Choice): Row[] {
  const t = trackIn(c);
  const row = <K extends keyof Track>(label: string, k: K, values: readonly Track[K][], name: (v: Track[K], i: number) => string): Row =>
    ({ label, items: values.map((v, i) => ({ name: name(v, i), choice: { ...c, track: t.surface, [k === 'surface' ? 'track' : k]: v }, current: t[k] === v, off: '' })) });
  const steps = (label: string, k: typeof TRACK_STEP_KEYS[number], first: number, names: string[]): Row => row(label, k, names.map((_, i) => first + i), (_, i) => names[i]!);
  return [
    row('surface', 'surface', SURFACES, s => SURFACE_NAMES[s][0] + SURFACE_NAMES[s].slice(1).toLowerCase()),
    row('length', 'km', LENGTHS, n => `${n} km`),
    row('layout', 'layout', LAYOUTS, String),
    steps('corners', 'corners', -2, ['Fastest', 'Fast', 'Mixed', 'Tight', 'Tightest']),
    steps('width', 'width', -1, ['Narrow', 'Ordinary', 'Wide']),
    steps('hills', 'hills', -1, ['Flat', 'Rolling', 'Hilly']),
    steps('crests', 'crests', -1, ['None', 'Some', 'Many']),
    steps('in the road', 'extras', 0, ['Nothing more', 'Some', 'Much']),
    steps('trees', 'trees', 0, ['Forest', 'Sparse', 'Open land']),
    steps('villages', 'villages', 0, ['None', 'Some']),
  ];
}
/** What each of those rows does, for the line under them. */
export const trackWhy = (): string[] => [
  'What the road is made of, or what this world has in its place. The car gets the tyres for it.',
  'From the start line to the finish.',
  'Each number is another road made from the same settings.',
  'The share of fast bends and of hairpins, and how long the straights are.',
  'How wide the road is: narrow is about 5.2 m, ordinary 6.2 m, wide 7.6 m. It varies along the stage.',
  'How much the land and the road rise and fall; a hilly stage climbs a little all the way.',
  'Crests on the straights. Fast enough, or in low gravity, a crest is a jump.',
  'Dips, bumps, narrow places, bridges, junctions and corners to cut; on a hilly stage, drops beside the road.',
  'Trees stop a car that leaves the road. Where nothing grows there are none.',
  'Villages, with fields and open moor between the woods. Houses and stone walls stop a car. On Earth only.',
];

const GRAVITIES = [1, 2, 3.5, 5, 7.5, 9.81, 12.5, 15, 20, 25];
const AIRS: readonly [string, number][] = [['None', 0], ['\u00d7\u00bc', 0.25], ['\u00d7\u00bd', 0.5], ['As it is', 1], ['\u00d72', 2], ['\u00d74', 4]];
// By day, K: −223 °C to 127 °C, with Titan's, Mars's and the dome's among them, and what the battery's pack is held at.
const TEMPERATURES = [50, 94, 150, 200, 250, 263, 273, 293, 313, 350, 400];
/** "15 °C" of a temperature in K. */
/** "a", "a and b", "a, b and c". */
export const andList = (xs: readonly string[]): string => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
/** A car's name in running text: "electric", "fan car", "Moon rover" (a world's name keeps its capital); and as a
 *  car: "electric car". */
export const nameInText = (v: Vehicle): string => WORLDS.some(w => v.name.startsWith(w.name)) ? v.name : v.name[0]!.toLowerCase() + v.name.slice(1);
export const carInText = (v: Vehicle): string => nameInText(v) + (/\b(car|rover)$/i.test(v.name) ? '' : ' car');
export const celsius = (k: number): string => { const r = Math.round(k - 273.15); return `${r < 0 ? '\u2212' : ''}${Math.abs(r)} \u00b0C`; };
/** The rows of the screen of a world of the driver's own: its gravity, in m/s², its air, as a multiple of the
 *  world's, and its temperature by day. A world with no air has none to make thinner or thicker. */
export function planetRows(c: Choice): Row[] {
  const home = resolve(c).home, none = home.airDensity > 0 ? '' : `${home.name} has no air to make thinner or thicker.`;
  return [
    { label: 'gravity', items: [{ name: 'As it is', choice: { ...c, gravity: 0 }, current: !c.gravity, off: '' }, ...GRAVITIES.map(g => ({ name: String(g), choice: { ...c, gravity: g }, current: c.gravity === g, off: '' }))] },
    { label: 'air', items: AIRS.map(([name, x]) => ({ name, choice: { ...c, air: x }, current: none ? x === 1 : c.air === x, off: x === 1 ? '' : none })) },
    { label: 'temperature', items: [{ name: 'As it is', choice: { ...c, temperature: 0 }, current: !c.temperature, off: '' }, ...TEMPERATURES.map(t => ({ name: celsius(t), choice: { ...c, temperature: t }, current: c.temperature === t, off: '' }))] },
  ];
}
export function planetWhy(c: Choice): string[] {
  const r = resolve(c), n = (x: number): number => +x.toPrecision(3);
  return [
    `${WORLDS.map(w => `${w.name} ${n(w.gravity)}`).join(' \u00b7 ')} m/s\u00b2. ${c.setUp ? 'The car is set up for it.' : 'The car stays as it is on Earth.'}`,
    `This world's own air, thinner or thicker: ${n(r.home.airDensity * c.air)} kg/m\u00b3. It changes the drag, what a wing does, the sound and the sky, and whether an engine runs.${r.home.land.plants && !r.def.dome ? ' With none, nothing grows.' : ''}${r.def.dome ? ' Under a dome the air is Earth\'s, whatever is outside.' : ''}`,
    `By day: ${WORLDS.map(w => `${w.name} ${celsius(w.temperature)}`).join(' \u00b7 ')}. Now ${celsius(r.env.temperature)}${r.conditions.hour === 'day' || r.def.dome ? '' : ' at this hour'}. Brakes, motors and tyres cool against it, and the electric car's battery gives less in the cold.${r.def.dome ? ' Under a dome the air is kept at 20 \u00b0C.' : ''}`,
  ];
}

const BUILDS: Record<keyof Build, number[]> = { mass: [0.6, 0.8, 1, 1.2, 1.4, 1.6], power: [0.5, 0.75, 1, 1.25, 1.5, 2], grip: [0.7, 0.85, 1, 1.15, 1.3] };
/** The rows of the screen of a car of the driver's own build: each of the build's numbers as a share of the car as it
 *  is (vehicle.ts: withBuild). */
export function buildRows(c: Choice): Row[] {
  return BUILD_KEYS.map(k => ({ label: k === 'grip' ? 'tyres\' grip' : k, items: BUILDS[k].map(x => ({ name: x === 1 ? 'Standard' : signedPc(x), choice: { ...c, [k]: x }, current: c[k] === x, off: '' })) }));
}
export function buildWhy(c: Choice): string[] {
  const r = resolve(c), v = r.vehicle;
  return [
    `${Math.round(v.mass)} kg now. The springs, the dampers, the brakes and the tyres are sized for the weight; ${v.powertrain === 'electric' ? 'the motors are' : 'the engine is'} not.`,
    'The engine\'s torque at every speed, or the motors\' torque and power. The rivals drive the same build.',
    'How much the tyres hold on every ground: more is faster through every corner and under the brakes.',
  ];
}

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
