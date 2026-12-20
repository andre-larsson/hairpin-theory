// One run of a stage against the clock: the countdown, the clock, the pacenote calls, the splits, the resets and
// their penalties, the finish and the result. It has no display and no sound: the race says what happened as events,
// and whoever shows the race reads them.
//
// The page and the tests step the same race: raceStep once per tick of the fixed step.

import type { Environment } from '../sim/environment.ts';
import { buildPace, type Pace, type Through } from '../sim/pace.ts';
import { autoDrive, carFans, carShift, carStep, carryCar, engineRuns, makeCar, placeCar, type Car, type CarEvent, type Input, type Kept, type Options } from '../sim/physics.ts';
import { DS, roadAt, splitShares, type Note, type Stage } from '../sim/stage.ts';
import { clamp } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import { rivalRuns, type RivalRun } from './rivals.ts';
import { bangStep, createBangs, type Bangs } from './bangs.ts';

export const COUNTDOWN = 4.7;            // seconds from the start of a race to GO
export const START_BACK = 4.5;           // metres before the start line where the car waits
export const RESET_PENALTY = 10;         // seconds for being put back on the road: 5 until the user asked for 10 on 2026-12-14
export const RUN_OFF = 3;                // seconds from the finish line to the result
export const OFF_ROAD = 38;              // metres from the road where a car is put back on it
/** How far ahead the co-driver calls a note, as a factor of the lead (race.ts: run), for the driver's setting of
 *  when the calls come (game/prefs.ts: calls), from late to early. Normal is exactly as before. Chosen. */
export const CALL_TIMING: Readonly<Record<-1 | 0 | 1, number>> = { [-1]: 0.7, 0: 1, 1: 1.4 };
const ROLLED_AFTER = 2.2, WRONG_WAY_AFTER = 1.2, STUCK_AFTER = 3.5, FALLEN = 40;
/** How far past the road's edge, m, a car that stands is off the road, and stuck there whatever the driver does. */
export const STUCK_EDGE = 0.8;

export type RacePhase = 'countdown' | 'run' | 'finish' | 'done';
export type ResetReason = 'driver' | 'rolled' | 'off-road' | 'spectator';
/** What being put back on the road costs, s, by why: for coming at the spectators 15 s (the user's choice,
 *  2026-12-14), and for the rest RESET_PENALTY. */
export const PENALTY: Readonly<Record<ResetReason, number>> = { driver: RESET_PENALTY, rolled: RESET_PENALTY, 'off-road': RESET_PENALTY, spectator: 15 };
export type RaceEvent =
  | { type: 'count'; n: number }                          // 3, 2, 1
  | { type: 'go' }
  | { type: 'note'; note: Note }                          // the co-driver calls it
  | { type: 'split'; index: number; time: number }        // index from 1; the time has the penalties in it
  | { type: 'reset'; why: ResetReason }
  | { type: 'finish'; time: number }
  /** Through a portal (portals.ts): the time there, and whether the car went past it and not through it. */
  | { type: 'portal'; time: number; missed: boolean }
  | { type: 'done' }                                      // the car has run off and the result can be shown
  | { type: 'bang'; strength: number }                    // anti-lag bangs in the exhaust (bangs.ts), 0.35 to 0.85
  | CarEvent;
/** A place: a rival who retired has an infinite time, and is last. */
export interface Standing { name: string; time: number; you: boolean }
export interface RaceResult { time: number; penalty: number; splits: number[]; standings: Standing[] }
/** A stage that is one of several driven without a stop (portals.ts): which it is, from 0, of how many, and the speeds at
 *  its ends (pace.ts: Through). At its finish line there is a portal to the next, but on the last. */
export interface Leg extends Through {
  at: number; of: number;
  /** The world past the portal at the finish line, its name and its gravity, m/s²; none on the last stage. */
  next?: { name: string; gravity: number };
  /** Where the road past the portal lets a car come in with less than this road lets it leave with (`exit`): the speed
   *  called for the portal, km/h (portalSpeed), and the most the car can go at each sample of this road and still be
   *  down to it at the line, braking as the pace does (pace.ts: brakeTo), with a fan car's fans at all of their force;
   *  for a fan car the same with its fans at each lower setting (physics.ts: FAN_LEVELS), by their share of it, least
   *  first; and the pace of this stage as if no portal were past it, m/s at each sample: where a car may speed up. */
  slow?: { kmh: number; most: Float32Array; fans?: readonly { share: number; most: Float32Array }[]; free: Float32Array };
}
export interface Race {
  st: Stage; car: Car; pace: Pace; opt: Options;
  phase: RacePhase;
  /** Seconds to GO. At or below 0 once the race runs. */
  count: number;
  /** Seconds driven since GO, without the penalties, and the penalties. */
  time: number; penalty: number;
  /** The pacenotes as this car is called them (callsOf), the next one to call, and the notes that are called and not yet
   *  passed, in the order of the road. */
  notes: Note[]; noteI: number; called: Note[];
  /** The rivals' times at each split and at the finish (rivals.ts), worked out when the race is made. */
  rivals: RivalRun[];
  /** How far ahead the co-driver calls, as a factor of the lead: 1 as made (CALL_TIMING). The page sets it from the
   *  driver's setting; it changes no other number of the race. */
  callAt: number;
  /** The time, penalties included, at one third and at two thirds of the stage. */
  splits: number[];
  /** For how long the car has been on its side or roof, standing where it should not, and going the wrong way. */
  flipT: number; idleT: number; wrongT: number;
  /** True while the car has gone the wrong way, or has stood stuck, for long enough to tell the driver. */
  wrongWay: boolean; stuck: boolean;
  finishT: number;
  /** What happened, oldest first. Whoever shows the race reads them and empties the list. */
  events: RaceEvent[];
  /** When anti-lag's bangs come (bangs.ts). */
  bangs: Bangs;
  /** Set at the finish line. */
  result: RaceResult | null;
  /** On a portal track, the stage of it that this is; else null. Its splits are the times at the portals. */
  leg: Leg | null;
  /** The car has reached the portal, or gone past it, and the run goes on in the next stage's race (portals.ts:
   *  goThrough); '' until then. */
  out: '' | 'through' | 'missed';
}

/** A race on the stage, with the car waiting before the start line and the countdown about to run. There is none for
 *  a car whose engine cannot run in the world's air: see `engineRuns`. The rivals drive `rivalCar`: the driver's
 *  car, or in a rally that car without the tyres and the spare wheels the driver fitted, which do not slow them. */
export function createRace(st: Stage, vehicle: Vehicle, env: Environment, opt: Options, rivalCar: Vehicle = vehicle, leg: Leg | null = null): Race {
  if (!engineRuns(vehicle, env)) throw new RangeError(`the engine of the ${vehicle.name.toLowerCase()} car cannot run in the air of ${env.id}`);
  const car = makeCar(st, vehicle, env), pace = leg ? buildPace(st, vehicle, env, leg) : buildPace(st, vehicle, env);
  placeCar(car, st.startS - START_BACK, 0); car.hold = true;
  return {
    st, car, pace, opt, notes: leg ? portalCalls(callsOf(st.notes, pace), st, leg) : callsOf(st.notes, pace), rivals: leg ? [] : rivalRuns(st, rivalCar === vehicle ? pace : buildPace(st, rivalCar, env), env, car.speedScale),
    phase: 'countdown', count: COUNTDOWN, time: 0, penalty: 0, noteI: 0, called: [], splits: [], callAt: 1,
    flipT: 0, idleT: 0, wrongT: 0, wrongWay: false, stuck: false, finishT: 0, events: [], bangs: createBangs(), result: null, leg, out: '',
  };
}

/** Carries a race into `to`, one made for another car, setup or world on the same road (the lab as a game mode, AM of
 *  docs/PLAN.md): its car, keeping `keep` (physics.ts: carryCar), its phase and countdown, its clock, penalties, splits
 *  and result, the next note to call and those called and not yet passed, its rivals, its anti-lag's bangs, and how
 *  long its car has been upside down, standing or going the wrong way. `to` keeps its own pace, calls and options, as
 *  they are its car's. A race carried into one of its own car and world, keeping all, steps on as it would have, to the
 *  last bit (test/carry.test.ts). */
export function carryRace(from: Race, to: Race, keep: Kept): void {
  carryCar(from.car, to.car, keep);
  to.phase = from.phase; to.count = from.count; to.time = from.time; to.penalty = from.penalty; to.splits = [...from.splits]; to.result = from.result;
  to.flipT = from.flipT; to.idleT = from.idleT; to.wrongT = from.wrongT; to.wrongWay = from.wrongWay; to.stuck = from.stuck; to.finishT = from.finishT;
  to.callAt = from.callAt; to.rivals = from.rivals; to.bangs = from.bangs; to.events = [];
  // the calls: where they are the same notes, the same places in them; else the next is the first of the new calls not
  // before the old next one, and those called are the new calls at the places of the old
  const same = to.notes.length === from.notes.length && to.notes.every((n, i) => n.s === from.notes[i]!.s && n.kind === from.notes[i]!.kind && n.text === from.notes[i]!.text);
  if (same) { to.noteI = from.noteI; to.called = from.called.map(n => to.notes[from.notes.indexOf(n)] ?? n); return; }
  const next = from.notes[from.noteI], at = next ? to.notes.findIndex(n => n.s >= next.s) : -1;
  to.noteI = at < 0 ? to.notes.length : at;
  to.called = from.called.map(n => to.notes.find(m => m.s === n.s && m.kind === n.kind) ?? n);
}

/** The stage's pacenotes as the co-driver calls them for a car at its pace: a crest that throws it at that pace is a
 *  jump (pace.ts: Pace.jumps), and a corner over such a crest is over a jump. */
export function callsOf(notes: readonly Note[], pace: Pace): Note[] {
  return notes.map(n => {
    if (n.crest === undefined || !pace.jumps[n.crest]) return n;
    return n.kind === 'crest' ? { ...n, text: 'JUMP', spoken: 'jump' } : { ...n, sub: n.sub.replace('OVER CREST', 'OVER JUMP'), spoken: n.spoken.replace('over crest', 'over jump') };
  });
}

/** Whether a portal stands at the stage's finish line: on every stage of a portal track but the last. */
export const toPortal = (leg: Leg | null): boolean => !!leg && leg.at + 1 < leg.of;
/** How far before a portal its call has its place, m: called in time to brake for it, and shown until the car is there. */
const PORTAL_CALL = 60;
/** A portal's speed as it is called: the most the road past it allows, to the nearest 10 km/h below it. */
export const portalSpeed = (exit: number): number => Math.max(10, Math.floor(exit * 3.6 / 10) * 10);
/** The calls of a stage that ends in a portal: at its line the portal, in place of the finish, and the speed to be down
 *  to there where the road past it asks for less than the road here would let a car come with (Leg.slow). */
function portalCalls(notes: Note[], st: Stage, leg: Leg): Note[] {
  if (!toPortal(leg)) return notes;
  const v = leg.slow?.kmh ?? 0;
  return notes.map(n => n.kind !== 'finish' ? n : { ...n, s: st.finishS - PORTAL_CALL, s1: st.finishS + PORTAL_CALL, text: 'PORTAL', sub: v ? `${v} KM/H` : '', spoken: v ? `portal, ${v}` : 'portal' }).sort((a, b) => a.s - b.s);
}

/** The clock as the driver sees it: the time driven and the penalties. */
export const raceTime = (r: Race): number => r.result ? r.result.time : r.time + r.penalty;
/** How far along the stage the car is, 0 at the start line and 1 at the finish line. */
export const raceProgress = (r: Race): number => (r.car.s - r.st.startS) / (r.st.finishS - r.st.startS);

/** A run whose car was placed along the stage before GO (`?at`, practice's new setup): the splits behind it are not
 *  crossed in this run, so none is said; their times are NaN. A portal track's stage has none on its way. */
export function passSplits(r: Race): void {
  if (r.leg) return;
  const at = splitShares(r.st.def);
  while (r.splits.length < at.length && raceProgress(r) >= at[r.splits.length]!) r.splits.push(NaN);
}

/** What the car said in the tick just stepped, and a bang in its exhaust. */
function carEvents(r: Race, dt: number): void {
  for (const e of r.car.events) r.events.push(e);
  r.car.events.length = 0;
  const bang = bangStep(r.bangs, r.car, dt);
  if (bang) r.events.push({ type: 'bang', strength: bang });
}

function reset(r: Race, why: ResetReason): void {
  const st = r.st, car = r.car, ice = st.patch?.ice;
  let s = clamp(car.s - 2, st.startS - 4, st.finishS + 100);
  // on a road with patches of ice, back to where the ice begins: a car put back on ice at a standstill, up a slope,
  // may never get going again (the rear-wheel-drive car up col-descent the other way), and a driver would take a run
  if (ice) while (s > st.startS && ice[Math.round(s / DS)]! > 0) s -= DS;
  placeCar(car, s, 0);
  car.hold = false; r.penalty += PENALTY[why]; r.flipT = 0; r.idleT = 0;
  r.events.push({ type: 'reset', why });
}

/** The driver asks to be put back on the road. It costs the penalty. Only while the race runs. */
export function raceReset(r: Race): boolean {
  if (r.phase !== 'run') return false;
  reset(r, 'driver');
  return true;
}

/** The driver shifts by hand, up (1) or down (-1). Only with the manual gearbox, in the countdown and in the race. */
export function raceShift(r: Race, dir: number): boolean {
  if (r.opt.auto || (r.phase !== 'run' && r.phase !== 'countdown')) return false;
  return carShift(r.car, dir);
}

/** The driver's button for a fan car's fans: all of their force, off, half, and all again (physics.ts: carFans). In the
 *  countdown and in the race; nothing for a car with no fans. */
export function raceFans(r: Race): boolean {
  if (r.phase !== 'run' && r.phase !== 'countdown') return false;
  return carFans(r.car);
}

/** The rivals' times and the driver's, fastest first, at split `at` (from 1) or, past the last of them, at the finish. */
export function standings(rivals: readonly RivalRun[], time: number, at = Infinity): Standing[] {
  return rivals.map((x): Standing => ({ name: x.name, time: x.splits[at - 1] ?? x.time, you: false })).concat([{ name: 'YOU', time, you: true }]).sort((a, b) => a.time - b.time);
}

/** One tick of the race. `input` is what the driver does; in the countdown only the throttle is taken, and after
 *  the finish line the car brakes by itself. */
export function raceStep(r: Race, input: Input, dt: number): void {
  if (r.phase === 'countdown') countdown(r, input, dt);
  else if (r.phase === 'run') run(r, input, dt);
  else if (r.phase === 'finish') runOff(r, dt);
  else {
    // parked: braking to a stop, and then held as at the start line, which takes neither the throttle nor the
    // gearbox: a brake held at a standstill puts an automatic gearbox into reverse, and the car backed off up the road
    if (r.car.speedF < 1.2 && r.car.speed < 1.5) r.car.hold = true;      // where carStep would put it into reverse
    carStep(r.car, { steer: 0, throttle: 0, brake: 1 }, dt, r.opt); r.car.events.length = 0;
  }
}

function countdown(r: Race, input: Input, dt: number): void {
  const car = r.car, before = Math.ceil(r.count);
  r.count -= dt;
  carStep(car, { ...input, brake: 0, steer: 0 }, dt, r.opt); carEvents(r, dt);
  const now = Math.ceil(r.count);
  if (r.count <= 3 && r.count > 0 && now !== before) r.events.push({ type: 'count', n: now });
  if (r.count <= 0) { r.phase = 'run'; car.hold = false; r.events.push({ type: 'go' }); }
}

/** How long before the pace brakes for a corner it is called at the latest, s (chosen): at the car's speed as it is then
 *  and the driver's call timing as it comes (callAt 1), so a car that speeds up has less. */
const BEFORE_BRAKES = 1.5;
/** Where along the road the pace begins to brake for what is at `s`: as far back from it as its speeds only fall. */
function brakesFrom(vref: Float32Array, s: number): number {
  let i = clamp(Math.round(s / DS), 0, vref.length - 1);
  while (i > 0 && vref[i - 1]! > vref[i]!) i--;
  return i * DS;
}
function run(r: Race, input: Input, dt: number): void {
  const st = r.st, car = r.car;
  carStep(car, input, dt, r.opt); carEvents(r, dt);
  r.time += dt;
  if (st.open !== undefined) { roam(r, st.open, dt); return; }
  // pacenotes: called earlier the faster the car goes, and as early as the driver asks
  // (under a low gravity a car is nearly as fast as on Earth and brakes much longer, so the lead grows as its speed does
  // against the speeds that the gravity allows: without it the Moon's corners were called 0.3 to 1 s before the braking
  // for them, where Earth's are from 1.3 s before it. And what is called comes BEFORE_BRAKES s, at the car's speed, before
  // the pace brakes for it, or sooner: from 113 km/h to 47 on Mars that takes 200 m. Both were for the roads laid for a
  // world's gravity alone (stage.ts: Laying) until 2026-12-17, when the user asked for them on every road: on the Moon
  // and Titan, on the courses made for Earth, 3 to 12 corners a stage were called less than a second before the pace
  // began to brake for them, some as it began)
  const notes = r.notes, lead = clamp(car.speed / Math.min(1, car.speedScale) * 3.3 + 28, 45, 175) * r.callAt;
  while (r.noteI < notes.length && (notes[r.noteI]!.s - car.s < lead || brakesFrom(r.pace.vref, notes[r.noteI]!.s) - car.s < BEFORE_BRAKES * car.speed * r.callAt)) { const n = notes[r.noteI++]!; if (n.s1 > car.s) { r.called.push(n); r.events.push({ type: 'note', note: n }); } }
  while (r.called.length && (r.called[0]!.s + r.called[0]!.s1) / 2 < car.s) r.called.shift();
  // splits
  const len = st.finishS - st.startS, frac = (car.s - st.startS) / len, next = r.splits.length, count = st.def.splits ?? 2;
  if (!r.leg && next < count && frac >= (next + 1) / (count + 1)) {
    const t = r.time + r.penalty;
    r.splits.push(t); r.events.push({ type: 'split', index: r.splits.length, time: t });
  }
  // trouble
  const q = roadAt(st, car.s), along = car.fwd[0] * q.tx + car.fwd[2] * q.tz;
  if (along < -0.35 && car.speedF > 3) r.wrongT += dt; else r.wrongT = 0;
  r.flipT = car.up[1] < 0.2 ? r.flipT + dt : 0;
  r.idleT = car.speed < 0.7 && (Math.abs(car.d) > q.hw + STUCK_EDGE || car.throttle > 0.5) ? r.idleT + dt : 0;      // off the road, or pushing against something
  // a car upside down is put back once it lies on the ground: under a low gravity it can fly upside down for longer
  const rolled = r.flipT > ROLLED_AFTER && car.bodyOnGround > 0;
  // past an end of the road its nearest point is that end, and car.d is only the part of the way to it that lies across
  // the road: there a car is put back by its distance from the end. Until 2026-12-14 a car that drove straight back
  // from the start was never put back, and on LHS 1140 b it went past the shore that the picture lowers (stage-mesh.ts)
  const end = car.s <= 0 ? 0 : car.s >= (st.n - 1) * DS ? st.n - 1 : -1;
  const away = end < 0 ? Math.abs(car.d) : Math.hypot(car.pos[0] - st.px[end]!, car.pos[2] - st.pz[end]!);
  if (towardCrowd(st, car, dt)) reset(r, 'spectator');
  else if (rolled || away > OFF_ROAD || !(car.pos[1] > q.y - FALLEN)) reset(r, rolled ? 'rolled' : 'off-road');
  r.wrongWay = r.wrongT > WRONG_WAY_AFTER; r.stuck = r.idleT > STUCK_AFTER;
  if (car.s >= st.finishS) { if (toPortal(r.leg)) portal(r); else finish(r); }
}

/** Whether the car, where it will be a tick on at the velocity it has, is inside a crowd's ring (world.ts:
 *  spectators): any of the three circles that it meets obstacles with (physics.ts: collideObstacles). The ring is
 *  wider than the group by more than a car goes in a tick, so a car is put back before it reaches anyone. */
export function towardCrowd(st: Stage, car: Car, dt: number): boolean {
  const sp = car.spec, x = car.pos[0] + car.vel[0] * dt, z = car.pos[2] + car.vel[2] * dt, reach = sp.bumperR + sp.bumperStep;
  for (const c of st.crowds) {
    const dx = x - c.x, dz = z - c.z, far = c.ring + reach;
    if (dx * dx + dz * dz >= far * far) continue;
    for (let k = -1; k <= 1; k++) if (Math.hypot(dx + car.fwd[0] * k * sp.bumperStep, dz + car.fwd[2] * k * sp.bumperStep) < c.ring + sp.bumperR) return true;
  }
  return false;
}

/** How near the edge of an open ground a car is put back on its road, m: the land rises from 15 m past the edge. */
export const ROAM_EDGE = 3;
/** On a test track's open ground (StageDef.test.open) there is nothing to call, no split, no wrong way and no finish:
 *  the clock runs until the driver leaves. A car is put back on the road when it has rolled over, or left the open
 *  ground by its sides or past the ends of its road. */
function roam(r: Race, open: number, dt: number): void {
  const st = r.st, car = r.car, q = roadAt(st, car.s);
  r.flipT = car.up[1] < 0.2 ? r.flipT + dt : 0;
  const rolled = r.flipT > ROLLED_AFTER && car.bodyOnGround > 0;
  // past an end of the road, the nearest point of it is that end, and the car is some way along the road from it
  const past = Math.abs((car.pos[0] - q.x) * q.tx + (car.pos[2] - q.z) * q.tz);
  if (rolled || Math.abs(car.d) > open - ROAM_EDGE || past > open - ROAM_EDGE || !(car.pos[1] > q.y - FALLEN)) reset(r, rolled ? 'rolled' : 'off-road');
}

/** The car is at the portal's line: the time there is a split. Past the portal's posts it has missed it, which costs what
 *  a car off the road costs: it comes out standing on the road (portals.ts: goThrough). */
function portal(r: Race): void {
  if (r.out) return;
  const missed = Math.abs(r.car.d) > r.st.gates.find(g => g.kind === 'finish')!.w;
  if (missed) r.penalty += PENALTY['off-road'];
  const time = r.time + r.penalty;
  r.splits.push(time); r.out = missed ? 'missed' : 'through';
  r.events.push({ type: 'portal', time, missed });
}

function finish(r: Race): void {
  const time = r.time + r.penalty;
  r.result = { time, penalty: r.penalty, splits: r.splits.slice(), standings: standings(r.rivals, time) };
  r.phase = 'finish'; r.finishT = 0; r.wrongWay = false; r.stuck = false;
  r.events.push({ type: 'finish', time });
}

function runOff(r: Race, dt: number): void {
  const car = r.car, a = autoDrive(car, r.pace, 0.5);
  a.throttle = 0; a.brake = car.speedF > 1 ? 0.55 : 1;
  // stopped within the run-off (crossing the line slowly, or on strong brakes), it is held as when parked, or the
  // brake held at a standstill would put the automatic gearbox into reverse and back it off up the road
  if (car.speedF < 1.2 && car.speed < 1.5) car.hold = true;
  carStep(car, a, dt, r.opt); carEvents(r, dt);
  if ((r.finishT += dt) > RUN_OFF) { r.phase = 'done'; r.events.push({ type: 'done' }); }
}
