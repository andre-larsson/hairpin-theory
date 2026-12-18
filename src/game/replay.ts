// The record of a run, and the run shown again from it. A recorder keeps, after every tick, where the car is and
// what of it can be seen and heard, and the race's events with their ticks. The replay does not drive the car again:
// the same inputs give another run in another browser, and even in this one after a change to the driving (see
// AGENTS.md, Determinism). It shows what was kept: a car as the picture and the sound read one (physics.ts: Seen),
// each of whose fields comes from the record, or from the car that drove where a run does not change it.
//
// A record is in ticks, the simulation's own clock. The race's clock is kept beside it, since a penalty moves that
// clock and not the ticks. The ghost (ghost.ts) is made from a record, by the race's clock.

import type { Car, Dent, Seen, SeenWheel } from '../sim/physics.ts';
import { vdot, type Quat, type Vec3 } from '../sim/util.ts';
import type { Race, RaceEvent, RacePhase } from './race.ts';
import { STEP } from './stepper.ts';

// One tick's row of numbers (the race's clock is kept beside it, exactly).
const POS = 0, Q = 3, VEL = 7, STEER = 10, THROTTLE = 11, BRAKE = 12, RPM = 13, BOOST = 14, GEAR = 15, SHIFT = 16, DAMAGE = 17, COOLANT = 18, CHARGE = 19, PACK = 20,
  MOTOR = 21, TOE = 23, AIR = 25, ON_GROUND = 26, HINT = 27, S = 28, FLAGS = 29, YAW = 30, HANDS = 31, FAN = 32, RADIATOR = 33, WHEELS = 34;
// for each wheel
const COMP = 0, ANGLE = 1, LOAD = 2, SLIP = 3, SLIP_X = 4, SLIP_Y = 5, SINK = 6, ZONE = 7, PER_WHEEL = 8;
const ROW = WHEELS + 4 * PER_WHEEL;
// The flags: a bit for each wheel on the ground (from 0) and for each flat tyre (from 4), the start line's hold, the
// handbrake, a cut (the car was put somewhere since the tick before), and two bits for the race's phase. (The zone
// under each wheel is a number of its own: there are six, ZONE_ROAD to ZONE_MOOR in stage.ts.)
const F_CONTACT = 0, F_FLAT = 4, F_HOLD = 8, F_HANDBRAKE = 9, F_CUT = 10, F_PHASE = 11;
const PHASES: readonly RacePhase[] = ['countdown', 'run', 'finish', 'done'];
/** The ticks in one block of the record, and the most a record holds: twenty minutes (20 MB). A longer run's replay
 *  ends there. */
const BLOCK = 3600, MOST = 72000;

export interface Recording {
  /** The car that drove: the replay takes from it what a run does not change (its stage, its vehicle, its tyres, the
   *  grounds, where its wheels hang). */
  car: Car;
  blocks: Float32Array[];
  /** The race's clock at each tick, as the race has it: a float of half the size turns 64.1 s into 64.09999, which
   *  the readout would show as a tenth less than the split beside it. */
  clocks: Float64Array[];
  /** How many ticks are kept. */
  ticks: number;
  /** The race's events, each with the tick whose row was kept when it was read. */
  events: { tick: number; event: RaceEvent }[];
  /** The tick of GO and of the finish line: -1 until then. */
  goTick: number; finishTick: number;
  /** The record is full: the run went on, and the record did not. */
  full: boolean;
  /** The car's blows on the bodywork (Parts.dents) each time they changed, with the tick from which it had them: the
   *  first, from before the first tick, those it began with (a rally's earlier stages). The list itself, which the car
   *  replaces and never changes, so the record keeps it as it is; and the car's own, so that what mends it (a lab
   *  with damage off, physics.ts: Options.whole) is kept as well as what bends it. */
  dents: { tick: number; dents: readonly Dent[] }[];
}

export const createRecording = (car: Car): Recording => ({ car, blocks: [], clocks: [], ticks: 0, events: [], goTick: -1, finishTick: -1, full: false, dents: [{ tick: -1, dents: car.parts.dents }] });

/** Keeps the tick that the race has just stepped. Call it after `raceStep` and before the race's events are emptied:
 *  it reads them and leaves them. A reset that the driver asked for between two ticks is among them. */
export function record(rec: Recording, race: Race): void {
  if (rec.ticks >= MOST) { rec.full = true; return; }
  const tick = rec.ticks++, at = tick % BLOCK;
  if (!at) { rec.blocks.push(new Float32Array(BLOCK * ROW)); rec.clocks.push(new Float64Array(BLOCK)); }
  const r = rec.blocks[rec.blocks.length - 1]!, o = at * ROW, c = race.car;
  if (c.parts.dents !== rec.dents[rec.dents.length - 1]!.dents) rec.dents.push({ tick, dents: c.parts.dents });
  let flags = PHASES.indexOf(race.phase) << F_PHASE | (c.hold ? 1 << F_HOLD : 0) | (c.handbrake ? 1 << F_HANDBRAKE : 0);
  for (const e of race.events) {
    rec.events.push({ tick, event: e });
    if (e.type === 'reset') flags |= 1 << F_CUT;
    else if (e.type === 'go') rec.goTick = tick;
    else if (e.type === 'finish') rec.finishTick = tick;
  }
  for (let k = 0; k < 3; k++) { r[o + POS + k] = c.pos[k]!; r[o + VEL + k] = c.vel[k]!; }
  for (let k = 0; k < 4; k++) r[o + Q + k] = c.q[k]!;
  r[o + STEER] = c.steerAngle; r[o + THROTTLE] = c.throttle; r[o + BRAKE] = c.brake; r[o + RPM] = c.rpm; r[o + BOOST] = c.boost; r[o + GEAR] = c.gear; r[o + SHIFT] = c.shiftT;
  r[o + DAMAGE] = c.damage; r[o + COOLANT] = c.parts.coolant; r[o + RADIATOR] = c.parts.radiator; r[o + CHARGE] = c.charge; r[o + PACK] = c.packTemp;
  r[o + MOTOR] = c.motorTemp[0]; r[o + MOTOR + 1] = c.motorTemp[1]; r[o + TOE] = c.parts.rearToe[0]; r[o + TOE + 1] = c.parts.rearToe[1];
  r[o + AIR] = c.air; r[o + ON_GROUND] = c.onGround; r[o + HINT] = c.hint; r[o + S] = c.s; r[o + YAW] = vdot(c.w, c.up); r[o + HANDS] = c.steer; r[o + FAN] = c.fanSpin;
  // the clock as the driver sees it: before GO the seconds to it, below zero; from the finish line on, the result
  rec.clocks[rec.clocks.length - 1]![at] = race.phase === 'countdown' ? -race.count : race.result ? race.result.time : race.time + race.penalty;
  c.wheel.forEach((w, i) => {
    const p = o + WHEELS + i * PER_WHEEL;
    r[p + COMP] = w.comp; r[p + ANGLE] = w.angle; r[p + LOAD] = w.load; r[p + SLIP] = w.slip; r[p + SLIP_X] = w.slipX; r[p + SLIP_Y] = w.slipY; r[p + SINK] = w.sink; r[p + ZONE] = w.zone;
    flags |= (w.contact ? 1 : 0) << (F_CONTACT + i) | (c.parts.flat[i]! > 0 ? 1 : 0) << (F_FLAT + i);
  });
  r[o + FLAGS] = flags;
}

/** One number of one tick's row. */
const num = (rec: Recording, tick: number, k: number): number => rec.blocks[Math.floor(tick / BLOCK)]![(tick % BLOCK) * ROW + k]!;
const flag = (rec: Recording, tick: number, bit: number, bits = 1): number => num(rec, tick, FLAGS) >> bit & ((1 << bits) - 1);
/** Whether the car was put somewhere between the tick before and this one, so that nothing joins the two. */
export const cutAt = (rec: Recording, tick: number): boolean => tick > 0 && tick < rec.ticks && flag(rec, tick, F_CUT) === 1;
/** The race's clock at a tick, s: below zero before GO, and the result from the finish line on. */
export const clockAt = (rec: Recording, tick: number): number => rec.clocks[Math.floor(tick / BLOCK)]![tick % BLOCK]!;
/** How far along the road the car was at a tick, m (its `s`), and how fast it went, m/s. */
export const alongAt = (rec: Recording, tick: number): number => num(rec, tick, S);
export const speedAt = (rec: Recording, tick: number): number => Math.hypot(num(rec, tick, VEL), num(rec, tick, VEL + 1), num(rec, tick, VEL + 2));
/** Where the car was at a tick: its place and the way it stood. */
export function placeAt(rec: Recording, tick: number): { pos: Vec3; q: Quat } {
  return { pos: [num(rec, tick, POS), num(rec, tick, POS + 1), num(rec, tick, POS + 2)], q: [num(rec, tick, Q), num(rec, tick, Q + 1), num(rec, tick, Q + 2), num(rec, tick, Q + 3)] };
}

/** A place between two: `f` of the way from a to b, the way it stands the short way round. */
export function between(a: { pos: Vec3; q: Quat }, b: { pos: Vec3; q: Quat }, f: number, out: { pos: Vec3; q: Quat }): void {
  const dot = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3], sign = dot < 0 ? -1 : 1;
  for (let k = 0; k < 3; k++) out.pos[k] = a.pos[k]! + (b.pos[k]! - a.pos[k]!) * f;
  let l = 0;
  for (let k = 0; k < 4; k++) { const v = a.q[k]! + (b.q[k]! * sign - a.q[k]!) * f; out.q[k] = v; l += v * v; }
  l = Math.sqrt(l) || 1;
  for (let k = 0; k < 4; k++) out.q[k]! /= l;
}

/** What the replay shows besides the car, at one moment of it. */
export interface Moment {
  phase: RacePhase;
  /** Before GO, the seconds to it; then the race's clock, with its penalties, which stands at the result from the
   *  finish line on. */
  count: number; clock: number;
  /** How far along the stage the car is, 0 at the start line and 1 at the finish line. */
  progress: number;
  /** The splits passed by now, and the result's time once the car is over the line. */
  splits: number[]; result: number | null;
  /** What happened since the moment before, when the replay ran on from it (none after a jump). */
  events: RaceEvent[];
  /** The car is somewhere else than a moment ago: put back on the road, or the replay jumped. */
  snap: boolean;
  /** The fences' posts broken by now (their places in Obstacles.list: sim/physics.ts, breaks), as the events say. */
  broken: Set<number>;
}

export interface Replay {
  rec: Recording;
  /** The car as the record has it now. Hand it to the picture and the sound. */
  car: Seen;
  /** Where the replay is, in ticks, with a fraction; and the tick it ends at. */
  tick: number; last: number;
  /** How fast the car turned about its up at the moment, rad/s, to its left: for the testing mode
   *  (src/ui/telemetry.ts). The picture and the sound do not read it, so it is not the car's (Seen). */
  yaw: number;
  /** Goes to a tick. */
  seek(tick: number): Moment;
  /** Goes on by so many seconds of the run. */
  play(seconds: number): Moment;
}

/** A replay of a record, at its start: a second before GO, or where the record begins. */
export function createReplay(rec: Recording): Replay {
  const from = rec.car, last = Math.max(0, rec.ticks - 1), first = Math.max(0, Math.min(last, rec.goTick < 0 ? 0 : rec.goTick - Math.round(1 / STEP)));
  const wheel = (w: Car['wheel'][number]): SeenWheel => ({
    lx: w.lx, lz: w.lz, front: w.front, free: w.free, rest: w.rest, comp: w.rest, angle: 0, omega: 0, load: 0, contact: false, zone: 0, slip: 0, slipX: 0, slipY: 0, cpx: 0, cpy: 0, cpz: 0, sink: 0,
  });
  const car: Seen = {
    st: from.st, spec: from.spec, tyre: from.tyre, ground: from.ground, rideH: from.rideH,
    pos: [0, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1],
    steer: 0, steerAngle: 0, throttle: 0, brake: 0, handbrake: false, gear: 1, shiftT: 0, rpm: 0, boost: 0, hold: false, damage: 0, hint: 0, s: 0, speed: 0, speedF: 0, air: 0, onGround: 0,
    motorTemp: [0, 0], charge: 0, packTemp: 0, fanSpin: 0,
    wheel: [wheel(from.wheel[0]), wheel(from.wheel[1]), wheel(from.wheel[2]), wheel(from.wheel[3])],
    parts: { flat: [0, 0, 0, 0], rearToe: [0, 0], coolant: 1, radiator: 0, dents: rec.dents[0]!.dents },
  };
  // the blows on the bodywork that the car had at a tick: the last list that the record kept by then
  const dentsBy = (i: number): readonly Dent[] => {
    const all = rec.dents;
    let lo = 0, hi = all.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m]!.tick <= i) lo = m; else hi = m - 1; }
    return all[lo]!.dents;
  };
  const len = from.st.finishS - from.st.startS, a = { pos: [0, 0, 0] as Vec3, q: [0, 0, 0, 1] as Quat };
  /** Writes the car as it was at `t`: between two ticks, part of the way from one to the next. */
  const show = (t: number): void => {
    const i = Math.floor(t), j = i + 1 <= last && !cutAt(rec, i + 1) ? i + 1 : i, f = j === i ? 0 : t - i;
    const n = (k: number): number => { const x = num(rec, i, k); return f ? x + (num(rec, j, k) - x) * f : x; };
    between(placeAt(rec, i), placeAt(rec, j), f, a);
    const q = a.q, x = q[0], y = q[1], z = q[2], w = q[3];
    car.pos = a.pos; car.q = q;
    car.right = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)];
    car.up = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];
    car.fwd = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
    car.vel = [n(VEL), n(VEL + 1), n(VEL + 2)];
    car.speed = Math.hypot(car.vel[0], car.vel[1], car.vel[2]); car.speedF = car.vel[0] * car.fwd[0] + car.vel[1] * car.fwd[1] + car.vel[2] * car.fwd[2];
    car.steer = n(HANDS); car.steerAngle = n(STEER); car.throttle = n(THROTTLE); car.brake = n(BRAKE); car.rpm = n(RPM); car.boost = n(BOOST); car.shiftT = n(SHIFT);
    car.damage = n(DAMAGE); car.charge = n(CHARGE); car.packTemp = n(PACK); car.motorTemp = [n(MOTOR), n(MOTOR + 1)]; car.air = n(AIR); car.s = n(S); car.fanSpin = n(FAN);
    replay.yaw = n(YAW);
    // what is one thing or another is the earlier tick's
    car.gear = num(rec, i, GEAR); car.onGround = num(rec, i, ON_GROUND); car.hint = num(rec, i, HINT);
    car.hold = flag(rec, i, F_HOLD) === 1; car.handbrake = flag(rec, i, F_HANDBRAKE) === 1;
    car.parts = { flat: [0, 1, 2, 3].map(k => flag(rec, i, F_FLAT + k)) as [number, number, number, number], rearToe: [num(rec, i, TOE), num(rec, i, TOE + 1)], coolant: num(rec, i, COOLANT), radiator: num(rec, i, RADIATOR), dents: dentsBy(i) };
    // a wheel turns as fast as its angle changes from this tick to the next (at the record's end, from the one before)
    const w0 = j > i ? i : Math.max(0, i - 1), w1 = j > i ? j : i, R = car.spec.R;
    car.wheel.forEach((wh, k) => {
      const p = WHEELS + k * PER_WHEEL;
      wh.comp = n(p + COMP); wh.angle = n(p + ANGLE); wh.load = n(p + LOAD); wh.slip = n(p + SLIP); wh.slipX = n(p + SLIP_X); wh.slipY = n(p + SLIP_Y); wh.sink = n(p + SINK);
      wh.omega = w1 > w0 && !cutAt(rec, w1) ? (num(rec, w1, p + ANGLE) - num(rec, w0, p + ANGLE)) / STEP : 0;
      wh.contact = flag(rec, i, F_CONTACT + k) === 1; wh.zone = num(rec, i, p + ZONE);
      // where it meets the ground: under its hub by its radius, which is near enough for the dust it throws
      const up = car.spec.top - (wh.free - wh.comp) - R;
      wh.cpx = car.pos[0] + car.right[0] * wh.lx + car.up[0] * up - car.fwd[0] * wh.lz;
      wh.cpy = car.pos[1] + car.right[1] * wh.lx + car.up[1] * up - car.fwd[1] * wh.lz;
      wh.cpz = car.pos[2] + car.right[2] * wh.lx + car.up[2] * up - car.fwd[2] * wh.lz;
    });
  };
  const moment = (t: number, events: RaceEvent[], snap: boolean): Moment => {
    const i = Math.floor(t), clock = clockAt(rec, i), splits: number[] = [], broken = new Set<number>();
    let result: number | null = null;
    for (const e of rec.events) {
      if (e.tick > i) break;
      if (e.event.type === 'broke') broken.add(e.event.at);
      // a split behind where the car was placed was not crossed (race.ts: passSplits): NaN in its place, so that the
      // next one keeps its number
      if (e.event.type === 'split') { while (splits.length < e.event.index - 1) splits.push(NaN); splits.push(e.event.time); }
      else if (e.event.type === 'finish') result = e.event.time;
    }
    return { phase: PHASES[flag(rec, i, F_PHASE, 2)]!, count: Math.max(0, -clock), clock: Math.max(0, clock), progress: (car.s - from.st.startS) / len, splits, result, events, snap, broken };
  };
  const replay: Replay = {
    rec, car, tick: first, last, yaw: 0,
    seek(tick) {
      replay.tick = Math.max(0, Math.min(last, tick));
      show(replay.tick);
      return moment(replay.tick, [], true);
    },
    play(seconds) {
      const was = replay.tick, now = Math.max(0, Math.min(last, was + seconds / STEP)), a0 = Math.floor(was), a1 = Math.floor(now), events: RaceEvent[] = [];
      let snap = false;
      // the ticks that the replay came to since: their events, and whether the car was put somewhere in one of them
      for (const e of rec.events) { if (e.tick > a1) break; if (e.tick > a0) events.push(e.event); }
      for (let i = a0 + 1; i <= a1 && !snap; i++) snap = cutAt(rec, i);
      replay.tick = now;
      show(now);
      return moment(now, events, snap);
    },
  };
  if (rec.ticks) show(first);
  return replay;
}
