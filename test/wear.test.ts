// The tyres' wear (Vehicle.wear): a tread wears by the work of its sliding, and grips less as it wears.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, type Environment } from '../src/sim/environment.ts';
import { ELECTRIC, RALLY_CAR, TYRE_WEAR, type Vehicle } from '../src/sim/vehicle.ts';
import { statusOf, WORN_SHOWN } from '../src/ui/hud.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
// no air and no rolling resistance: the car's motion goes into the sliding of its tyres alone
const AIRLESS: Environment = { ...EARTH, id: 'no air', airDensity: 0 };

/** A car on the pad launched at v m/s with its wheels locked, its treads worn `tread` of the way; braked to a stop.
 *  Returns the car and the speed it lost in its first second of sliding after 0.3 s. */
function slide(vehicle: Vehicle, surface: 'tarmac' | 'gravel', tread: number, v: number) {
  const c = padCar(makePad(surface), padVehicle({ ...vehicle, spinAxis: [-1, 0, 0] }, surface, { road: { rr: 0 } }), AIRLESS);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  c.parts.tread = [tread, tread, tread, tread];
  c.hold = false; launch(c, v); c.gear = 0;
  for (const w of c.wheel) w.omega = 0;
  for (let i = 0; i < 0.3 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  const v0 = c.speed;
  for (let i = 0; i < 1 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  const lost = v0 - c.speed;
  for (let i = 0; i < 20 / H && c.speed > 0.01; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  return { c, lost };
}

test('a tread wears by the work of its sliding: a car stopped on locked wheels, with no air and no rolling resistance, wears its four treads by its motion\'s energy over their life', () => {
  const v = 20, { c } = slide(ELECTRIC, 'tarmac', 0, v);
  assert.ok(c.speed < 0.05, `stopped: ${c.speed}`);
  const worn = c.parts.tread.reduce((a, t) => a + t, 0) * TYRE_WEAR.life, energy = 0.5 * ELECTRIC.mass * v * v;
  assert.ok(Math.abs(worn / energy - 1) < 0.02, `${(worn / 1e3).toFixed(1)} kJ of sliding against ${(energy / 1e3).toFixed(1)} kJ`);
  // the four-wheel-drive car that the reference holds does not wear
  const ref = slide(RALLY_CAR, 'tarmac', 0, v).c;
  assert.deepEqual(ref.parts.tread, [0, 0, 0, 0]); assert.equal(ref.wearLost, 0);
});

test('a tread worn to its bars grips the share of its grip that its surface\'s tyre loses: a car on locked wheels slows by that share less', () => {
  for (const surface of ['tarmac', 'gravel'] as const) {
    const fresh = slide(ELECTRIC, surface, 0, 20).lost, worn = slide(ELECTRIC, surface, 1, 20).lost, half = slide(ELECTRIC, surface, 0.5, 20).lost;
    const share = 1 - TYRE_WEAR.lost[surface];
    assert.ok(Math.abs(worn / fresh / share - 1) < 0.005, `${surface}: ${(worn / fresh).toFixed(4)} against ${share}`);
    // half worn: a quarter of that share, as the square of the wear
    assert.ok(Math.abs(half / fresh / (1 - TYRE_WEAR.lost[surface] / 4) - 1) < 0.005, `${surface}, half worn: ${(half / fresh).toFixed(4)}`);
  }
});

test('the HUD shows the most worn tread from a quarter of the way to its bars, and not where the tyres do not wear', () => {
  const c = padCar(makePad('gravel'), ELECTRIC, EARTH), line = () => statusOf(c).find(x => x.label === 'Tread');
  c.parts.tread = [0.1, WORN_SHOWN - 0.01, 0, 0];
  assert.equal(line(), undefined);
  c.parts.tread = [0.1, 0.4, 0, 0];
  assert.deepEqual(line(), { label: 'Tread', value: '40 % worn', tone: '' });
  const r = padCar(makePad('gravel'), RALLY_CAR, EARTH);
  r.parts.tread = [0.9, 0.9, 0.9, 0.9];
  assert.equal(statusOf(r).find(x => x.label === 'Tread'), undefined);
});
