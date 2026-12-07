// What the tests share: the whole state of a car as bytes, to hash or to compare.
import type { Car } from '../src/sim/physics.ts';

/** How many numbers fullState writes. The reference names them in columns.digestState. */
export const STATE_SIZE = 86;
const buf = new Float64Array(STATE_SIZE), raw = new Uint8Array(buf.buffer);

/** Every number of the car and its wheels. The bytes are of one shared buffer: use them before the next call. */
export function fullState(c: Car): Uint8Array {
  let k = 0;
  buf[k++] = c.pos[0]; buf[k++] = c.pos[1]; buf[k++] = c.pos[2]; buf[k++] = c.q[0]; buf[k++] = c.q[1]; buf[k++] = c.q[2]; buf[k++] = c.q[3];
  buf[k++] = c.vel[0]; buf[k++] = c.vel[1]; buf[k++] = c.vel[2]; buf[k++] = c.w[0]; buf[k++] = c.w[1]; buf[k++] = c.w[2];
  buf[k++] = c.steer; buf[k++] = c.steerAngle; buf[k++] = c.throttle; buf[k++] = c.brake; buf[k++] = c.handbrake ? 1 : 0; buf[k++] = c.gear; buf[k++] = c.shiftT; buf[k++] = c.rpm; buf[k++] = c.boost; buf[k++] = c.hold ? 1 : 0; buf[k++] = c.damage; buf[k++] = c.pull;
  buf[k++] = c.s; buf[k++] = c.d; buf[k++] = c.hint; buf[k++] = c.speed; buf[k++] = c.speedF; buf[k++] = c.slide; buf[k++] = c.spin; buf[k++] = c.air; buf[k++] = c.onGround;
  for (const w of c.wheel) { buf[k++] = w.omega; buf[k++] = w.angle; buf[k++] = w.comp; buf[k++] = w.load; buf[k++] = w.contact ? 1 : 0; buf[k++] = w.hint; buf[k++] = w.zone; buf[k++] = w.slip; buf[k++] = w.slipX; buf[k++] = w.slipY; buf[k++] = w.cpx; buf[k++] = w.cpy; buf[k++] = w.cpz; }
  if (k !== STATE_SIZE) throw new Error('fullState wrote ' + k + ' numbers, not ' + STATE_SIZE);
  return raw;
}
