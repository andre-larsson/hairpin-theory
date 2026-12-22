// A run as a table, for testing the handling (docs/PLAN.md, step 16): a row for each tick, a column for each number,
// written as CSV. Two traces, from before and after a change, drawn together, show what the change did. A trace holds
// the car's states and never the driver's inputs: inputs played again on another engine end kilometres away (AGENTS.md,
// Determinism).
//
// Two kinds, with the same names for the columns they share, so that they can be drawn together: a race as it is
// driven (tools/drive.ts --trace), which has every number of the car, and the record of a run (src/game/replay.ts),
// which the page keeps and saves as a file in the testing mode, and which has the numbers that a replay shows, kept as
// 32-bit floats (to about seven digits).

import type { Car, Seen } from '../sim/physics.ts';
import { vdot } from '../sim/util.ts';
import type { Race, RacePhase } from './race.ts';
import { clockAt, createReplay, type Recording } from './replay.ts';

const CORNERS = ['fl', 'fr', 'rl', 'rr'];
/** The columns that a race and a record both give, in this order; each wheel's are named with its corner first. */
const COMMON = ['tick', 'clock', 'phase', 'x', 'y', 'z', 's', 'speed', 'speedF', 'yaw', 'steerAngle', 'throttle', 'brake', 'handbrake', 'gear', 'rpm', 'damage', 'onGround'];
const WHEEL = ['contact', 'comp', 'load', 'slip', 'slipX', 'slipY'];
/** What only a race that is driven has: the steering before the aid and the aid, the air's forces, and of each wheel
 *  its spin, its tyre's forces and the most it can grip with, and its tyre's and its brake's heat. */
const LIVE = ['steer', 'aid', 'airDown', 'wingDown', 'floorDown', 'fanDown', 'airDrag', 'airSide'];
const LIVE_WHEEL = ['omega', 'fLong', 'fSide', 'fMax', 'tyreTemp', 'brakeTemp'];

const wheelColumns = (names: readonly string[]): string[] => CORNERS.flatMap(c => names.map(n => `${c}_${n}`));
/** The header of a race's trace, and of a record's. */
export const TRACE_COLUMNS = [...COMMON, ...wheelColumns(WHEEL), ...LIVE, ...wheelColumns(LIVE_WHEEL)];
export const RECORD_COLUMNS = [...COMMON, ...wheelColumns(WHEEL)];

/** A number as the table has it: whole numbers as they are, else to seven digits, which a record's float holds. */
const cell = (x: number): string => Number.isInteger(x) ? String(x) : String(+x.toPrecision(7));

/** The cells that a race and a record share, from a car as the picture sees it. */
function common(tick: number, clock: number, phase: RacePhase, car: Seen, yaw: number): string[] {
  const out = [String(tick), cell(clock), phase, ...[car.pos[0], car.pos[1], car.pos[2], car.s, car.speed, car.speedF, yaw, car.steerAngle, car.throttle, car.brake].map(cell),
    car.handbrake ? '1' : '0', String(car.gear), cell(car.rpm), cell(car.damage), String(car.onGround)];
  for (const w of car.wheel) out.push(w.contact ? '1' : '0', cell(w.comp), cell(w.load), cell(w.slip), cell(w.slipX), cell(w.slipY));
  return out;
}

/** The clock as a record keeps it: before GO the seconds to it, below zero; from the finish line, the result. */
const raceClock = (r: Race): number => r.phase === 'countdown' ? -r.count : r.result ? r.result.time : r.time + r.penalty;

/** A row of a race's trace, as it is after its tick `tick` (from 0). */
export function traceRow(race: Race, tick: number): string {
  const c: Car = race.car, out = common(tick, raceClock(race), race.phase, c, vdot(c.w, c.up));
  out.push(...[c.steer, c.aid, c.airDown, c.wingDown, c.floorDown, c.fanDown, c.airDrag, c.airSide].map(cell));
  for (const w of c.wheel) out.push(...[w.omega, w.fLong, w.fSide, w.fMax, w.tyreTemp, w.brakeTemp].map(cell));
  return out.join(',');
}

/** The record of a run as a table: a row for each tick that it keeps, as its replay shows it. */
export function recordTable(rec: Recording): string {
  const lines = [RECORD_COLUMNS.join(',')];
  if (!rec.ticks) return lines[0]! + '\n';
  const replay = createReplay(rec);
  for (let t = 0; t < rec.ticks; t++) {
    const m = replay.seek(t);
    lines.push(common(t, clockAt(rec, t), m.phase, replay.car, replay.yaw).join(','));
  }
  return lines.join('\n') + '\n';
}
