// The vehicles: Loose Gravel's car, which the reference holds, and a rear-wheel-drive car, which nothing held before
// this file. Here is what the second one must do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import { EARTH } from '../src/sim/environment.ts';
import type { Car, Options } from '../src/sim/physics.ts';
import { STAGES, type Surface } from '../src/sim/stage.ts';
import { TAU } from '../src/sim/util.ts';
import { CLASSIC, RALLY_CAR, VEHICLES, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { makePad, padCar, padVehicle, step } from './pad.ts';
import { autopilot, runRace } from './support.ts';

const SURFACES: Surface[] = ['gravel', 'snow', 'tarmac'], H = 1 / 240;
const pad = makePad('gravel');
/** A car at rest on the pad, then driven for `seconds` with the throttle wide open. */
function pullAway(vehicle: Vehicle, opt: Options, seconds: number, each?: (c: Car) => void): Car {
  const c = padCar(pad, padVehicle(vehicle, 'gravel'), EARTH);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H);
  c.hold = false;
  for (let i = 0; i < seconds / H; i++) { step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, opt, H); each?.(c); }
  return c;
}

test('there are two vehicles, and each has every number that a vehicle has', () => {
  assert.deepEqual(VEHICLES.map(v => v.id), ['rally-car', 'classic']);
  assert.equal(new Set(VEHICLES.map(v => v.name)).size, VEHICLES.length, 'the driver can tell them apart');
  const shape = (o: unknown): unknown => Array.isArray(o) ? o.map(shape) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).sort().map(([k, x]) => [k, shape(x)])) : typeof o;
  const numbers = (o: unknown): number[] => typeof o === 'number' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(numbers) : [];
  for (const v of VEHICLES) {
    assert.deepEqual(Object.keys(v).sort(), Object.keys(RALLY_CAR).sort(), v.id + ': the same fields as Loose Gravel\'s car');
    assert.deepEqual(shape({ ...v, torque: 0, hull: 0 }), shape({ ...RALLY_CAR, torque: 0, hull: 0 }), v.id + ': and in them, the same');
    assert.ok(numbers(v).every(Number.isFinite), v.id + ': every number is a number');
    assert.ok(v.torque.every(([rpm, nm], i) => nm > 0 && (i === 0 || rpm > v.torque[i - 1]![0])) && v.torque[0]![0] <= v.idle && v.torque.at(-1)![0] > v.redline, v.id + ': the torque curve runs from idle past the limiter');
    assert.ok(v.driveFront >= 0 && v.driveFront <= 1 && v.turbo >= 0 && v.turbo < 1 && v.shiftDown < v.shiftDownTo && v.shiftDownTo < v.shiftUp && v.shiftUp < v.redline, v.id);
  }
});

test('each vehicle rests on its wheels at the height of its setup, on every surface', () => {
  for (const v of VEHICLES) for (const surface of SURFACES) {
    const c = padCar(makePad(surface), v, EARTH), su = v.setups[surface];
    c.hold = true;
    for (let i = 0; i < 960; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: true }, H);
    assert.ok(Math.abs(c.pos[1] - su.cgH) < 0.002 && c.onGround === 4, `${v.id} on ${surface}: it rests at ${c.pos[1]} m`);
    const front = c.wheel[0].load + c.wheel[1].load, all = front + c.wheel[2].load + c.wheel[3].load;
    assert.ok(Math.abs(all / (v.mass * EARTH.gravity) - 1) < 1e-3 && Math.abs(front / all - v.b / (v.a + v.b)) < 1e-3, `${v.id} on ${surface}: the wheels carry the weight, each axle its share`);
  }
});

test('the rear-wheel-drive car drives its rear wheels only, and its engine turns with them', () => {
  // by hand in first gear, so that nothing shifts: the rear wheels spin on the gravel, the front wheels roll
  let spun = 0, most = 0;
  const c = pullAway(CLASSIC, { aids: true, auto: false }, 3, car => {
    const [fl, fr, rl, rr] = car.wheel.map(w => w.omega * CLASSIC.R - car.speedF) as [number, number, number, number];
    most = Math.max(most, Math.abs(fl), Math.abs(fr));
    if (rl > 1 && rr > 1) spun++;
  });
  assert.ok(most < 0.05, 'the front wheels roll with the road: at most ' + most + ' m/s off it');
  assert.ok(spun > 100, 'the rear wheels spin');
  // the revs are those of the rear axle; of all four wheels they would be far lower
  const ratio = CLASSIC.gears[0]! * CLASSIC.final, rear = (c.wheel[2].omega + c.wheel[3].omega) / 2 * ratio * 60 / TAU, all = c.wheel.reduce((s, w) => s + w.omega, 0) / 4 * ratio * 60 / TAU;
  assert.equal(c.gear, 1);
  assert.ok(Math.abs(c.rpm / rear - 1) < 0.02 && rear > all * 1.1, `${c.rpm} rpm; the rear axle turns at ${rear}, the four wheels at ${all}`);
  // and Loose Gravel's car drives all four: none of its wheels rolls
  let rolling = 0;
  pullAway(RALLY_CAR, { aids: true, auto: false }, 1.5, car => { if (car.wheel.some(w => Math.abs(w.omega * RALLY_CAR.R - car.speedF) < 0.02) && car.speedF > 1) rolling++; });
  assert.equal(rolling, 0, 'with four-wheel drive every wheel pulls');
});

test('with two driven wheels on gravel the car pulls away slower, and it is the lighter car on the brakes', () => {
  const far = (v: Vehicle): number => { const c = pullAway(v, { aids: true, auto: true }, 5), z = c.pos[2]; return padCar(pad, padVehicle(v, 'gravel'), EARTH).pos[2] - z; };
  const classic = far(CLASSIC), rally = far(RALLY_CAR);
  assert.ok(classic > 25 && classic < rally * 0.7, `in 5 s: ${classic} m with rear-wheel drive, ${rally} m with four-wheel drive`);
  assert.ok(CLASSIC.mass < RALLY_CAR.mass && CLASSIC.paceTraction < RALLY_CAR.paceTraction && CLASSIC.pacePower / CLASSIC.mass < RALLY_CAR.pacePower / RALLY_CAR.mass);
});

for (const def of STAGES) test(`the autopilot drives the rear-wheel-drive car to the finish of ${def.id}, a little behind the four-wheel-drive car`, () => {
  const st = generateStage(def), race = createRace(st, CLASSIC, EARTH, { aids: true, auto: true });
  const { resets } = runRace(race, autopilot(0.9)), result = race.result;
  assert.ok(result && race.phase === 'done', 'it finishes');
  assert.equal(resets, 0, 'it stays on the road');
  assert.equal(race.car.damage, 0, 'and hits nothing hard');
  const place = result.standings.findIndex(s => s.you) + 1, pace = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }).pace.refTime;
  assert.ok(place >= 2 && place <= 4, 'among its rivals as the other car is among its own: place ' + place);
  assert.ok(race.pace.refTime > pace * 1.03 && race.pace.refTime < pace * 1.1, `its pace is ${race.pace.refTime} s, the other car's ${pace} s`);
  assert.ok(result.time > race.pace.refTime * 1.1 && result.time < race.pace.refTime * 1.2, `${result.time} s against a pace of ${race.pace.refTime} s`);
});
