// A rally as an event: loops of stages with one time; a set of tyres chosen for each loop, and the spare wheels to
// carry; the damage that a stage leaves on the car staying for the next; and between the loops a service, with a
// budget of time for the repairs that the driver chooses, past which the lateness is a penalty. Nothing here needs a
// browser: the page shows the rally and asks for its choices; the tests drive one.

import { type Car, type Parts } from '../sim/physics.ts';
import { EARTH, type Hour, type Weather } from '../sim/environment.ts';
import { COURSES, LAND_STAGES, type StageDef, type Surface } from '../sim/stage.ts';
import { packStart, withSpares, type Vehicle } from '../sim/vehicle.ts';
import { SCHOOL_TRACKS, TEST_GROUNDS, TEST_KINDS, testStage } from './proving.ts';
import type { Race, Standing } from './race.ts';
import { totalStandings } from './rivals.ts';

/** A stage of a rally: a course (of COURSES, or a course on a world's land), the world it is on (as that world is),
 *  its weather, its hour, whether it is driven the other way, and whether its sprint is driven. What is left out is
 *  Earth, clear, by day, forward and whole (legOf): none of it is the choice's. */
export interface LegDef { course: string; world?: string; weather?: Weather; hour?: Hour; reverse?: boolean; short?: boolean; /** On a portal track: the share of the course that is driven, from its start (stage.ts: sprintOf). */ share?: number }
/** A stage by its course's id alone is that course as the choice has it. */
export type Leg = string | LegDef;
/** A stage as it is driven: with its world, its weather and its hour. What a rally's definition leaves out is Earth, a
 *  clear sky and the day. Until 2026-12-14 it was the choice's, so a rally could be driven on another world or in
 *  another weather from the menu; the user chose that every rally fixes them, so that the menu has nothing to ask. */
export type FixedLeg = LegDef & { world: string; weather: Weather; hour: Hour };
export const legOf = (l: Leg): FixedLeg => ({ world: EARTH.id, weather: 'clear', hour: 'day', ...(typeof l === 'string' ? { course: l } : l) });
/** The worlds a rally is driven on, each once, in the order they come. */
export const worldsOf = (x: RallyDef): string[] => [...new Set(legsOf(x).map(l => l.world))];

export interface RallyDef {
  id: string; name: string;
  /** In a line, what the rally is, for the menu. */
  about: string;
  /** The stages of each loop, in the order they are driven. */
  loops: readonly (readonly Leg[])[];
  /** The service between two loops, min (chosen: 30, as a service in the middle of a rally's day is, quoted from
   *  memory). */
  service: number;
  /** The stages are driven as one run, through a portal from each to the next (portals.ts): no tyres to choose, no
   *  service and no rivals. */
  portals?: boolean;
  /** Raised each time its stages change, or the car that runs them, so that a best time over the old is not shown as
   *  one over the new (choice.ts: rallyKeyOf); none for the first. The id stays, so that an address that names it still
   *  does. The portal tracks' were raised on 2026-12-21, when their car became one car through every world (until then
   *  it was set up for each world as it came through a portal). */
  revision?: number;
}

/** Each rally is driven with the car chosen in the menu, on the worlds and in the weather it names. Its first loop and its second need
 *  different tyres, and one loop has both surfaces in it.
 *  Since 2026-12-17 four, each with one idea, where there were eight (six of them on Earth alone), as the user asked
 *  ("fewer rallies but make them more varied, themed and fun"): ROUND THE CLOCK takes in FOREST AND HILLS, ALL WEATHERS
 *  and TARMAC NIGHTS; SNOW AND ICE, THERE AND BACK and SPRINT CUP; FIVE WORLDS has each world's own road. The stages,
 *  their order, weather and hours are chosen (docs/notes/game.md: Four rallies). */
export const RALLIES: readonly RallyDef[] = [
  // a day on Earth: gravel in the morning's rain and fog, then tarmac, the hairpins under a low sun (their road turning to
  // gravel past them) and the col by night
  { id: 'round-the-clock', name: 'ROUND THE CLOCK', about: 'A day on Earth, from gravel in the morning\'s rain and fog to the hairpins at sunset and the col by night.', service: 30, loops: [
    [{ course: 'north-cut', weather: 'rain' }, { course: 'mill-race', weather: 'fog' }],
    [{ course: 'switchbacks', hour: 'low' }, { course: 'col-descent', hour: 'night' }],
  ] },
  // winter: the snow stage there and back, then two sprints on tarmac, the col's with its ice and the ridge's the other way in the dark
  { id: 'snow-and-ice', name: 'SNOW AND ICE', revision: 2, about: 'Winter on Earth: the snow stage there and back, then sprints down the icy col and along the ridge at night.', service: 30, loops: [
    [{ course: 'frost-line', weather: 'fog' }, { course: 'frost-line', reverse: true, hour: 'night' }],
    [{ course: 'col-descent', short: true, hour: 'low' }, { course: 'ridge-road', short: true, reverse: true, hour: 'night' }],
  ] },
  // each world's own road, laid for its gravity: only a car that needs no oxygen runs them all
  // (the Moon's and Titan's are their sprints: at those worlds' speeds the whole stages take near 7 minutes)
  { id: 'five-worlds', name: 'FIVE WORLDS', revision: 2, about: 'Each world\'s own road, from Earth\'s forest to the ice of a world of another star. Only a car that needs no air runs them all.', service: 30, loops: [
    [{ course: 'north-cut', world: 'earth' }, { course: 'crater-rim', world: 'moon', short: true }, { course: 'nanedi-canyon', world: 'mars', weather: 'dust' }],
    [{ course: 'dune-corridor', world: 'titan', short: true }, { course: 'ice-coast', world: 'lhs1140b' }],
  ] },
  // the domes: Earth's air under each world's gravity, so that every car runs, on four short courses
  { id: 'under-glass', name: 'UNDER GLASS', about: 'The domes of four worlds: Earth\'s air under each world\'s gravity, so every car runs.', service: 20, loops: [
    [{ course: 'crater-ring', world: 'moon' }, { course: 'basalt-yard', world: 'mars' }],
    [{ course: 'crater-ring', world: 'titan' }, { course: 'basalt-yard', world: 'lhs1140b' }],
  ] },
];
/** The portal tracks (portals.ts): one run and one clock over stages on different worlds, at speed from each to the
 *  next. They are chosen where a rally is (Choice.rally, ?rally=world-line) and fix their stages as one does. The courses,
 *  their order and how much of each is driven are chosen. On WORLD LINE each world's part takes about a minute and three
 *  quarters to two and a quarter at the electric car's pace there, and the roads differ in their surface; Earth's share
 *  also sets where its portal stands: at the end of a straight, so that a car has the room to slow down for the Moon
 *  once the sign says so (docs/notes/portals.md). On WORLD HOPS each takes well under a minute. */
export const PORTAL_TRACKS: readonly RallyDef[] = [
  { id: 'world-line', name: 'WORLD LINE', revision: 3, about: 'One run through five worlds, from each to the next through a portal, at speed. The gravity, the air and the grip change as you pass.', portals: true, service: 0, loops: [[
    { course: 'north-cut', world: 'earth', share: 0.52 }, { course: 'crater-rim', world: 'moon', share: 0.35 }, { course: 'nanedi-canyon', world: 'mars', share: 0.38 },
    { course: 'dune-corridor', world: 'titan', share: 0.3 }, { course: 'ice-coast', world: 'lhs1140b', share: 0.54 },
  ]] },
  // shorter stretches between the portals, as the user asked on 2026-12-20: about 35 to 50 s on each world at the
  // electric car's pace where WORLD LINE's take 122 to 154, and the worlds in another order, so that each portal is
  // one that WORLD LINE has not (from twice Earth's gravity onto the Moon). Earth's part is RIDGE ROAD's tarmac, which
  // WORLD LINE does not drive. A share's finish goes to the nearest straight: on the road the parts are 0.97, 1.07,
  // 0.60, 0.50 and 0.52 km (docs/notes/portals.md: WORLD HOPS)
  { id: 'world-hops', name: 'WORLD HOPS', revision: 2, about: 'Five worlds in under four minutes, a portal every forty seconds or so: from twice Earth\'s gravity straight onto the Moon.', portals: true, service: 0, loops: [[
    { course: 'ridge-road', world: 'earth', share: 0.14 }, { course: 'ice-coast', world: 'lhs1140b', share: 0.2 }, { course: 'crater-rim', world: 'moon', share: 0.12 },
    { course: 'dune-corridor', world: 'titan', share: 0.11 }, { course: 'nanedi-canyon', world: 'mars', share: 0.1 },
  ]] },
];
/** Everything that a choice's `rally` can name. */
export const EVENTS: readonly RallyDef[] = [...RALLIES, ...PORTAL_TRACKS];
/** Every stage of a rally, in the order they are driven. */
export const legsOf = (x: RallyDef): FixedLeg[] => x.loops.flat().map(legOf);
/** A course by its id: one of COURSES, or one on a world's land. */
export const courseById = (id: string): StageDef | undefined => {
  // (a test track's id names its kind and its ground: "test-jumps-gravel")
  const [, kind, ground] = /^test-([a-z]+)-([a-z]+)$/.exec(id) ?? [], k = TEST_KINDS.find(x => x === kind), g = TEST_GROUNDS.find(x => x === ground);
  return k && g ? testStage(k, g) : COURSES.find(c => c.id === id) ?? LAND_STAGES.find(c => c.id === id) ?? SCHOOL_TRACKS.find(c => c.id === id);
};

/** Changing a wheel on a stage, with the clock running, s (chosen: about two minutes for a crew, quoted from memory). */
export const SPARE_TIME = 120;
/** The most spare wheels a car may carry (chosen, as the rules of the world championship allow two, quoted from memory). */
export const MOST_SPARES = 2;
/** Lateness at service: this many seconds for each minute or part of one past the budget (as the rules of the world
 *  championship have it, quoted from memory). */
export const LATE_PER_MINUTE = 10;
/** A charger at service, W (chosen: a fast charger of 50 kW). */
export const CHARGER = 50e3;

/** What a stage leaves on the car for the next: the bodywork, the steering's pull, the broken parts and the battery's
 *  charge, with its pack's temperature (the pack is heavy and in a case: it keeps what a stage left it, within what it
 *  is held at while the car stands). The brakes and the tyres cool on the road between stages, to the air's temperature.
 *  `full`: what the pack that holds `charge` holds when full, J (0 with none): a stage on another world has the car
 *  set up for it, with a pack of another size (vehicle.ts: withDrive), which starts as full as this one was. */
export interface Carried { damage: number; pull: number; parts: Parts; charge: number; full: number; pack: number }
/** The charge that a car with vehicle `v` starts with after `k`: as full as the pack it came from (the same, in a
 *  pack of the same size). */
export const chargeIn = (k: Pick<Carried, 'charge' | 'full'>, v: Vehicle): number => {
  const b = v.powertrain === 'electric' ? v.battery : undefined;
  return !b ? 0 : k.full > 0 && k.full !== b.capacity ? k.charge / k.full * b.capacity : k.charge;
};

const copyParts = (p: Parts): Parts => ({ ...p, flat: [...p.flat], damper: [...p.damper], rearToe: [...p.rearToe], tread: [...p.tread], faces: [...p.faces] });
export const carriedOf = (c: Car): Carried => ({ damage: c.damage, pull: c.pull, parts: copyParts(c.parts), charge: c.charge, full: c.spec.powertrain === 'electric' ? c.spec.battery?.capacity ?? 0 : 0, pack: c.packTemp });
/** Puts what a stage left on the car into a car that is about to start the next. */
export function carryInto(c: Car, k: Carried): void { c.damage = k.damage; c.pull = k.pull; c.parts = copyParts(k.parts); c.charge = chargeIn(k, c.spec);
  const h = c.spec.powertrain === 'electric' ? c.spec.battery?.heat : undefined;
  if (h) c.packTemp = packStart(h, k.pack);
}

/** A stage's time with its penalties, and each rival's (Infinity for one who retired). */
export interface StageTime { course: string; /** The stage as it was driven: "NORTH CUT SPRINT". */ name: string; time: number; penalty: number; rivals: (readonly [name: string, time: number])[] }
export type RallyPhase = 'tyres' | 'stage' | 'service' | 'done';

export interface Rally {
  def: RallyDef;
  /** Choosing the tyres for a loop; driving a stage; at service; or done. */
  phase: RallyPhase;
  /** The loop and its stage that run next, or run now. */
  loop: number; leg: number;
  /** The tyres fitted for the loop, and the spare wheels carried. */
  tyres: Surface; spares: number;
  /** The car as the last stage left it: null before the first. */
  carried: Carried | null;
  /** Each stage's time, with its penalties. */
  times: StageTime[];
  /** The penalties for lateness at service, s. */
  late: number;
  /** The minutes of the repairs at each service. */
  served: number[];
}

export function createRally(def: RallyDef, tyres: Surface): Rally {
  return { def, phase: 'tyres', loop: 0, leg: 0, tyres, spares: 1, carried: null, times: [], late: 0, served: [] };
}

/** The course that runs next. */
export const courseOf = (r: Rally): StageDef => {
  return courseById(legNow(r).course)!;
};
/** The stage that runs next, with what it fixes. */
export const legNow = (r: Rally): LegDef => legOf(r.def.loops[Math.min(r.loop, r.def.loops.length - 1)]![r.leg]!);
/** The vehicle as the rally fits it: the loop's tyres, and the spares it carries. */
export const rallyVehicle = <V extends Vehicle>(r: Rally, v: V): V => withSpares({ ...v, fitted: r.tyres }, r.spares);
/** The time of the rally: the stages' with their penalties, and the lateness at service. */
export const rallyTime = (r: Rally): number => r.times.reduce((t, s) => t + s.time, 0) + r.late;
export const stagesOf = (r: Rally): number => r.def.loops.reduce((n, l) => n + l.length, 0);
/** The rally's standings after the stages driven: a rival who retired from a stage is out of the rally. */
export const rallyStandings = (r: Rally): Standing[] => totalStandings(r.times.map(t => t.rivals), rallyTime(r));

/** A rally as a path: each stage in order, a service between the loops, and the finish; what is behind, where the
 *  rally is now and what is ahead, with the time of each stage driven. With no rally under way (`r` null), all of
 *  it is ahead. Choosing a loop's tyres, the rally is at the loop's first stage. */
export interface PathStep { kind: 'stage' | 'service' | 'finish'; label: string; state: 'done' | 'now' | 'next'; time: number | null }
export function rallyPath(def: RallyDef, r: Rally | null): PathStep[] {
  const out: PathStep[] = [], driven = r?.times.length ?? 0;
  let i = 0;
  def.loops.forEach((loop, l) => {
    for (const leg of loop.map(legOf)) {
      const t = r?.times[i], name = (courseById(leg.course)?.name ?? leg.course) + (leg.short ? ' SPRINT' : '');
      out.push({ kind: 'stage', label: t?.name ?? name, state: i < driven ? 'done' : r && i === driven && (r.phase === 'tyres' || r.phase === 'stage') ? 'now' : 'next', time: t?.time ?? null });
      i++;
    }
    if (l + 1 < def.loops.length) out.push({ kind: 'service', label: 'Service', state: r && r.served.length > l ? 'done' : r && r.phase === 'service' && r.loop === l + 1 ? 'now' : 'next', time: null });
  });
  out.push({ kind: 'finish', label: 'Finish', state: r?.phase === 'done' ? 'now' : 'next', time: null });
  return out;
}

/** How far the most worn tread of the set that the last stage left is worn, 0 to 1; 0 before the first stage. */
export const wornOf = (r: Rally): number => r.carried ? Math.max(...r.carried.parts.tread) : 0;

/** Fits the tyres and the spares for the loop that comes, and goes on to its first stage. A new set has no flat and
 *  its treads are new. */
export function startLoop(r: Rally, tyres: Surface, spares: number): void {
  if (r.phase !== 'tyres') throw new Error('the rally is not choosing tyres');
  r.tyres = tyres; r.spares = Math.max(0, Math.min(MOST_SPARES, Math.round(spares)));
  if (r.carried) { r.carried.parts.flat = [0, 0, 0, 0]; r.carried.parts.tread = [0, 0, 0, 0]; }
  r.phase = 'stage';
}

/** A stage's race has begun: its car takes on what the last stage left. */
export function startStage(r: Rally, race: Race): void {
  if (r.phase !== 'stage') throw new Error('the rally is not at a stage');
  if (r.carried) carryInto(race.car, r.carried);
}

/** A stage's race has its result: the rally keeps the time and the car, and goes on to the next stage, the service
 *  or its end. */
export function endStage(r: Rally, race: Race): void {
  if (r.phase !== 'stage' || !race.result) throw new Error('the stage has no result');
  r.times.push({ course: courseOf(r).id, name: race.st.def.name, time: race.result.time, penalty: race.result.penalty, rivals: race.rivals.map(x => [x.name, x.time] as const) });
  r.carried = carriedOf(race.car);
  if (++r.leg < r.def.loops[r.loop]!.length) return;
  r.loop++; r.leg = 0;
  r.phase = r.loop < r.def.loops.length ? 'service' : 'done';
}

/** With the car standing, on a stage or at its start: the spare, new, goes on in place of the flat tyre that is worst, and
 *  the time that takes goes on the stage's clock (at the start, a flat that the last stage left: the time is counted
 *  as the crew's lateness at the start would be). False where there is no spare, no flat or the car is moving. */
export function fitSpare(r: Rally, race: Race): boolean {
  const c = race.car, flat = c.parts.flat, worst = flat.indexOf(Math.max(...flat));
  if (r.phase !== 'stage' || (race.phase !== 'run' && race.phase !== 'countdown') || r.spares < 1 || !(flat[worst]! > 0) || c.speed > 0.5) return false;
  flat[worst] = 0; c.parts.tread[worst] = 0; r.spares--; race.time += SPARE_TIME;
  return true;
}

/** A repair that service can make, and how long it takes, min (each chosen: a damper about 8 minutes, an arm 12, a
 *  radiator 10, a gearbox 20 and the bodywork and steering 15, as a team's mechanics would, quoted from memory; the
 *  battery by the charger's power). */
export interface Repair { id: string; name: string; minutes: number }
const WHEELS = ['front left', 'front right', 'rear left', 'rear right'];

export function repairsOf(k: Carried, v: Vehicle): Repair[] {
  const out: Repair[] = [], p = k.parts;
  p.damper.forEach((x, i) => { if (x > 0) out.push({ id: 'damper' + i, name: `${WHEELS[i]} damper`, minutes: 8 }); });
  p.rearToe.forEach((x, i) => { if (x !== 0) out.push({ id: 'arm' + i, name: `${WHEELS[i + 2]} arm`, minutes: 12 }); });
  if (p.radiator > 0 || p.coolant < 1) out.push({ id: 'radiator', name: 'radiator', minutes: 10 });
  if (p.gearbox > 0 || p.lost) out.push({ id: 'gearbox', name: 'gearbox', minutes: 20 });
  if (k.damage > 0 || k.pull !== 0) out.push({ id: 'body', name: 'bodywork and steering', minutes: 15 });
  if (v.powertrain === 'electric' && v.battery && chargeIn(k, v) < v.battery.capacity * v.battery.start) {
    out.push({ id: 'charge', name: 'battery', minutes: Math.ceil((v.battery.capacity * v.battery.start - chargeIn(k, v)) / CHARGER / 60) });
  }
  return out;
}

function repair(k: Carried, id: string, v: Vehicle): void {
  const p = k.parts;
  if (id.startsWith('damper')) p.damper[+id.slice(6)] = 0;
  else if (id.startsWith('arm')) p.rearToe[+id.slice(3)] = 0;
  else if (id === 'radiator') { p.radiator = 0; p.coolant = 1; }
  else if (id === 'gearbox') { p.gearbox = 0; p.lost = 0; }
  else if (id === 'body') { k.damage = 0; k.pull = 0; k.parts.dents = []; k.parts.faces = [0, 0, 0, 0, 0]; }      // the panels beaten out or new
  else if (id === 'charge' && v.powertrain === 'electric' && v.battery) { k.charge = v.battery.capacity * v.battery.start; k.full = v.battery.capacity; }
}

/** The service: the repairs chosen are made, and the minutes past the budget are a penalty. The rally then chooses
 *  the tyres for the next loop. Returns the minutes the repairs took. */
export function serve(r: Rally, chosen: readonly string[], v: Vehicle): number {
  if (r.phase !== 'service' || !r.carried) throw new Error('the rally is not at service');
  const all = repairsOf(r.carried, v), done = all.filter(x => chosen.includes(x.id)), minutes = done.reduce((m, x) => m + x.minutes, 0);
  for (const x of done) repair(r.carried, x.id, v);
  r.late += LATE_PER_MINUTE * Math.ceil(Math.max(0, minutes - r.def.service));
  r.served.push(minutes);
  r.phase = 'tyres';
  return minutes;
}
