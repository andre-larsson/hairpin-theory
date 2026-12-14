// What the tests share: the whole state of a car as bytes, to hash or to compare, and drivers for a whole race.
import { raceReset, raceStep, type Race } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { autoDrive, steerLock, type Car, type Input } from '../src/sim/physics.ts';
import { DS, roadAt } from '../src/sim/stage.ts';
import { clamp } from '../src/sim/util.ts';

/** How many numbers fullState writes. The reference names them in columns.digestState. */
export const STATE_SIZE = 108;
const buf = new Float64Array(STATE_SIZE), raw = new Uint8Array(buf.buffer);

/** Every number of the car and its wheels. The bytes are of one shared buffer: use them before the next call. */
export function fullState(c: Car): Uint8Array {
  let k = 0;
  buf[k++] = c.pos[0]; buf[k++] = c.pos[1]; buf[k++] = c.pos[2]; buf[k++] = c.q[0]; buf[k++] = c.q[1]; buf[k++] = c.q[2]; buf[k++] = c.q[3];
  buf[k++] = c.vel[0]; buf[k++] = c.vel[1]; buf[k++] = c.vel[2]; buf[k++] = c.w[0]; buf[k++] = c.w[1]; buf[k++] = c.w[2];
  buf[k++] = c.steer; buf[k++] = c.steerAngle; buf[k++] = c.throttle; buf[k++] = c.brake; buf[k++] = c.handbrake ? 1 : 0; buf[k++] = c.gear; buf[k++] = c.shiftT; buf[k++] = c.rpm; buf[k++] = c.boost; buf[k++] = c.hold ? 1 : 0; buf[k++] = c.damage; buf[k++] = c.pull;
  buf[k++] = c.s; buf[k++] = c.d; buf[k++] = c.hint; buf[k++] = c.speed; buf[k++] = c.speedF; buf[k++] = c.slide; buf[k++] = c.spin; buf[k++] = c.air; buf[k++] = c.onGround;
  // (w.sink is left out: it was 0 on all the land that the reference drives on until deep snow had a rut, on
  // 2026-12-14, and where it is not, it shows in the contact points and the springs from the next tick)
  for (const w of c.wheel) { buf[k++] = w.omega; buf[k++] = w.angle; buf[k++] = w.comp; buf[k++] = w.load; buf[k++] = w.contact ? 1 : 0; buf[k++] = w.hint; buf[k++] = w.zone; buf[k++] = w.slip; buf[k++] = w.slipX; buf[k++] = w.slipY; buf[k++] = w.lagY; buf[k++] = w.heap; buf[k++] = w.cpx; buf[k++] = w.cpy; buf[k++] = w.cpz; }
  const pa = c.parts;
  for (const x of [...pa.flat, ...pa.damper, ...pa.rearToe, pa.radiator, pa.coolant, pa.gearbox, pa.lost]) buf[k++] = x;
  if (k !== STATE_SIZE) throw new Error('fullState wrote ' + k + ' numbers, not ' + STATE_SIZE);
  return raw;
}

/** What a driver does in one tick of a race that runs. It may also ask to be put back on the road. */
export type Driver = (race: Race) => Input;
/** The autopilot, at a share of the reference speeds. Like the driver with keys, it presses R when the car has gone
 *  nowhere for four seconds: off the road, at a standstill, it would not drive on of itself. */
export function autopilot(skill: number): Driver {
  let nowhere = 0;
  return race => {
    nowhere = race.car.speed < race.car.speedScale ? nowhere + 1 : 0;
    if (nowhere > 240) { raceReset(race); nowhere = 0; }
    return autoDrive(race.car, race.pace, skill);
  };
}
/** A driver with keys: the steering, the throttle and the brake are each all or nothing. It aims where the
 *  autopilot aims, and it presses R when the car has gone nowhere for four seconds, as a player would. */
export function keysDriver(skill: number): Driver {
  let nowhere = 0;
  return race => {
    const c = race.car, st = c.st, k = c.speedScale, v = Math.max(0, c.speedF), q = roadAt(st, c.s + 7 + v * (0.42 / k));
    const dx = q.x - c.pos[0], dz = q.z - c.pos[2], want = clamp(Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz) / steerLock(c, v) * 1.3, -1, 1);
    const vt = race.pace.vref[clamp(Math.round((c.s + 3 + v * (0.2 / k)) / DS), 0, st.n - 1)]! * skill;
    nowhere = c.speed < k ? nowhere + 1 : 0;
    if (nowhere > 240) { raceReset(race); nowhere = 0; }
    return { steer: want > c.steer + 0.12 ? 1 : want < c.steer - 0.12 ? -1 : 0, throttle: v < vt - 0.3 * k ? 1 : 0, brake: v > vt + 1.2 * k ? 1 : 0, handbrake: false, analog: false };
  };
}
/** Runs a race to its result, or for `most` ticks. Counts the times the car was put back on the road. */
export function runRace(race: Race, driver: Driver, most = 150000): { ticks: number; resets: number } {
  const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  let ticks = 0, resets = 0;
  while (race.phase !== 'done' && ticks < most) {
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP); ticks++;
    for (const e of race.events) if (e.type === 'reset') resets++;
    race.events.length = 0;
  }
  return { ticks, resets };
}
