// The vehicles: Loose Gravel's four-wheel-drive car, which the reference holds, and three that nothing held before
// this file: a rear-wheel-drive car, a front-wheel-drive car and an electric car. Here is what they must do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import { EARTH, LHS_1140_B, MOON, type Environment } from '../src/sim/environment.ts';
import { carStep, type Car, type Input, type Options } from '../src/sim/physics.ts';
import { DEEP_SNOW, STAGES, type GroundZone, type Surface } from '../src/sim/stage.ts';
import { TAU } from '../src/sim/util.ts';
import { CLASSIC, ELECTRIC, FRONT_DRIVE, RALLY_CAR, VEHICLES, fanPress, setUpFor, type CombustionVehicle, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { launch, makePad, padCar, padVehicle, step, straight } from './pad.ts';
import { autopilot, runRace } from './support.ts';

const SURFACES: Surface[] = ['gravel', 'snow', 'tarmac'], H = 1 / 240;
const pad = makePad('gravel');
/** A car at rest on the pad, then driven for `seconds` with the throttle wide open. */
function pullAway(vehicle: Vehicle, opt: Options, seconds: number, each?: (c: Car) => void): Car {
  const c = padCar(pad, padVehicle(vehicle, 'gravel'), EARTH);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H);
  c.hold = false;
  for (let i = 0; i < seconds / H; i++) { step(c, { steer: straight(c), throttle: 1, brake: 0, analog: true }, opt, H); each?.(c); }
  return c;
}

test('there are five vehicles, and each has every number that a vehicle with its powertrain has', () => {
  assert.deepEqual(VEHICLES.map(v => v.id), ['rally-car', 'classic', 'front', 'electric', 'fan']);
  assert.equal(new Set(VEHICLES.map(v => v.name)).size, VEHICLES.length, 'the driver can tell them apart');
  const shape = (o: unknown): unknown => Array.isArray(o) ? o.map(shape) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).sort().map(([k, x]) => [k, shape(x)])) : typeof o;
  const numbers = (o: unknown): number[] => typeof o === 'number' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(numbers) : [];
  // where the air pushes on the body and a wing are a vehicle's own: with none, the air acts at the centre of mass; the
  // tyres' heat and wear are followed for every car but the four-wheel-drive car that the reference holds
  const core = ({ aero: _a, wing: _w, tyreHeat: _t, wear: _r, fan: _f, ...rest }: Vehicle): object => rest;
  for (const v of VEHICLES) {
    const like = v.powertrain === 'combustion' ? RALLY_CAR : ELECTRIC;
    assert.deepEqual(Object.keys(core(v)).sort(), Object.keys(core(like)).sort(), `${v.id}: the same fields as the ${like.id}`);
    assert.deepEqual(shape({ ...core(v), torque: 0, hull: 0 }), shape({ ...core(like), torque: 0, hull: 0 }), v.id + ': and in them, the same');
    if (v.aero) assert.ok(v.aero.downFront >= 0 && v.aero.downFront <= 1 && Math.abs(v.aero.dragY) < 1, v.id + ': its air acts on the body');
    assert.equal(v.wing, undefined, v.id + ': a wing is fitted by the driver');
    assert.ok(numbers(v).every(Number.isFinite), v.id + ': every number is a number');
    if (v.powertrain === 'combustion') {
      assert.ok(v.torque.every(([rpm, nm], i) => nm > 0 && (i === 0 || rpm > v.torque[i - 1]![0])) && v.torque[0]![0] <= v.idle && v.torque.at(-1)![0] > v.redline, v.id + ': the torque curve runs from idle past the limiter');
      assert.ok(v.driveFront >= 0 && v.driveFront <= 1 && v.turbo >= 0 && v.turbo < 1 && v.shiftDown < v.shiftDownTo && v.shiftDownTo < v.shiftUp && v.shiftUp < v.redline, v.id);
      assert.equal(v.oxygen, EARTH.oxygen, v.id + ': its engine is tuned for the air of Earth');
    } else {
      for (const m of [v.front, v.rear]) assert.ok(m && m.power / m.torque < m.maxRpm * TAU / 60 && m.regenTorque < m.torque && m.regenPower < m.power, v.id + ': its base speed is below its top speed, and it takes back less than it gives');
    }
  }
});

test('each vehicle rests on its wheels at the height of its setup, on every surface', () => {
  for (const v of VEHICLES) for (const surface of SURFACES) {
    const c = padCar(makePad(surface), v, EARTH), su = v.setups[surface];
    c.hold = true;
    for (let i = 0; i < 960; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: true }, H);
    assert.ok(Math.abs(c.pos[1] - su.cgH) < 0.002 && c.onGround === 4, `${v.id} on ${surface}: it rests at ${c.pos[1]} m`);
    // a fan car's fans press it down at its centre of mass as it stands (vehicle.ts: Fan)
    const front = c.wheel[0].load + c.wheel[1].load, all = front + c.wheel[2].load + c.wheel[3].load, fans = v.fan ? fanPress(v.fan, EARTH.airDensity) : 0;
    assert.ok(Math.abs(all / (v.mass * EARTH.gravity + fans) - 1) < 1e-3 && Math.abs(front / all - v.b / (v.a + v.b)) < 1e-3, `${v.id} on ${surface}: the wheels carry the weight, each axle its share`);
  }
});

test('the rear-wheel-drive car drives its rear wheels only, and its engine turns with them', () => {
  // by hand in first gear, so that nothing shifts, and with no traction control: the rear wheels spin on the gravel, the front wheels roll
  let spun = 0, most = 0;
  const c = pullAway(CLASSIC, { aids: false, auto: false }, 3, car => {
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

test('with two driven wheels on gravel a car pulls away slower, and it is a lighter car on the brakes', () => {
  const far = (v: Vehicle): number => { const c = pullAway(v, { aids: true, auto: true }, 5), z = c.pos[2]; return padCar(pad, padVehicle(v, 'gravel'), EARTH).pos[2] - z; };
  const rally = far(RALLY_CAR);
  for (const car of [CLASSIC, FRONT_DRIVE]) {
    const two = far(car);
    assert.ok(two > 25 && two < rally * 0.8, `in 5 s: ${two} m in the ${car.id}, ${rally} m with four-wheel drive`);
    assert.ok(car.mass < RALLY_CAR.mass && car.paceTraction < RALLY_CAR.paceTraction && car.pacePower / car.mass < RALLY_CAR.pacePower / RALLY_CAR.mass, car.id);
  }
});

// The pace of each car, against the four-wheel-drive car's.
const PACE: [car: Vehicle, from: number, to: number][] = [[CLASSIC, 1.03, 1.1], [FRONT_DRIVE, 1.02, 1.1], [ELECTRIC, 0.97, 1.03]];
for (const def of STAGES) for (const [car, from, to] of PACE) test(`the autopilot drives the ${car.id} car to the finish of ${def.id}, among its rivals as the four-wheel-drive car is`, () => {
  const st = generateStage(def), race = createRace(st, car, EARTH, { aids: true, auto: true });
  const { resets } = runRace(race, autopilot(0.9)), result = race.result;
  assert.ok(result && race.phase === 'done', 'it finishes');
  assert.equal(resets, 0, 'it stays on the road');
  assert.equal(race.car.damage, 0, 'and hits nothing hard');
  const place = result.standings.findIndex(s => s.you) + 1, pace = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }).pace.refTime;
  // first where the rival who is faster made a mistake (src/game/rivals.ts)
  assert.ok(place >= 1 && place <= 4, 'among its rivals as the other car is among its own: place ' + place);
  assert.ok(race.pace.refTime > pace * from && race.pace.refTime < pace * to, `its pace is ${race.pace.refTime} s, the four-wheel-drive car's ${pace} s`);
  assert.ok(result.time > race.pace.refTime * 1.1 && result.time < race.pace.refTime * 1.2, `${result.time} s against a pace of ${race.pace.refTime} s`);
});

test('the front-wheel-drive car drives its front wheels only, and its handbrake leaves them driving', () => {
  let rolling = 0, most = 0;
  const c = pullAway(FRONT_DRIVE, { aids: false, auto: false }, 2, car => {
    const [fl, fr, rl, rr] = car.wheel.map(w => w.omega * FRONT_DRIVE.R - car.speedF) as [number, number, number, number];
    most = Math.max(most, Math.abs(rl), Math.abs(rr));
    if (fl > 0.5 && fr > 0.5) rolling++;
  });
  assert.ok(most < 0.05, 'the rear wheels roll with the road: at most ' + most + ' m/s off it');
  assert.ok(rolling > 50, 'the front wheels spin');
  const ratio = FRONT_DRIVE.gears[0]! * FRONT_DRIVE.final, front = (c.wheel[0].omega + c.wheel[1].omega) / 2 * ratio * 60 / TAU;
  assert.ok(Math.abs(c.rpm / front - 1) < 0.02, `${c.rpm} rpm; the front axle turns at ${front}`);
  // with the handbrake pulled the rear wheels lock and the front wheels still pull
  const speed = c.speedF;
  for (let i = 0; i < 240; i++) step(c, { steer: 0, throttle: 1, brake: 0, handbrake: true, analog: true }, { aids: true, auto: false }, H);
  assert.ok(c.wheel[2].omega === 0 && c.wheel[3].omega === 0, 'the handbrake holds the rear wheels');
  assert.ok(c.speedF > speed, `and the car still gathers speed: ${speed} to ${c.speedF} m/s`);
});

/** On the pad, at speed and in the electric car's one gear. */
function electricAt(v: number, opt: Options): Car {
  const c = padCar(pad, padVehicle(ELECTRIC, 'gravel'), EARTH);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H);
  c.hold = false;
  if (v) { for (const w of c.wheel) w.omega = v / ELECTRIC.R; c.vel = [c.fwd[0] * v, c.fwd[1] * v, c.fwd[2] * v]; c.speed = c.speedF = v; }
  return c;
}

test('the electric car has one gear: its motors turn with their axles, and with the throttle closed they slow it as an engine does', () => {
  // pulling away the speed of each motor is that of its own axle, and nothing shifts
  let shifts = 0, apart = 0;
  const c = electricAt(0, { aids: true, auto: true });
  for (let i = 0; i < 6 / H; i++) {
    step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, { aids: true, auto: true }, H);
    if (c.gear !== 1) shifts++;
    apart = Math.max(apart, Math.abs((c.wheel[0].omega + c.wheel[1].omega) - (c.wheel[2].omega + c.wheel[3].omega)) / 2);
  }
  assert.equal(shifts, 0, 'it stays in its gear');
  const rear = (c.wheel[2].omega + c.wheel[3].omega) / 2 * ELECTRIC.rear!.ratio * 60 / TAU;
  assert.ok(Math.abs(c.rpm / rear - 1) < 0.01 && c.speedF > 25, `${c.rpm} rpm, the rear motor's; ${c.speedF} m/s after 6 s`);
  // let go at 30 m/s: the motors take back about a sixth of g, more than rolling does, and at the end the car stands
  // (in all 2.0003 m/s in the second with the springs on gravel of 2026-12-10, 1.9993 with those before)
  const slow = (opt: Options, gear: number): number => { const e = electricAt(30, opt); e.gear = gear; for (let i = 0; i < 1 / H; i++) step(e, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H); return 30 - e.speedF; };
  const regen = slow({ aids: true, auto: false }, 1), coast = slow({ aids: true, auto: false }, 0);
  assert.ok(regen > 0.8 && regen < 2.1 && regen > 2 * coast, `in a second it loses ${regen} m/s in gear and ${coast} m/s in neutral`);
  const e = electricAt(3, { aids: true, auto: false });
  for (let i = 0; i < 8 / H; i++) step(e, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: false }, H);
  assert.ok(Math.abs(e.speedF) < 0.05, 'from 3 m/s it rolls to a stop, and the motors do not drive it backward: ' + e.speedF);
});

test('the electric car\'s inverters hold the wheelspin to what the tyres grip best at; without aids the wheels spin', () => {
  const spin = (aids: boolean): number => {
    const c = electricAt(0, { aids, auto: true });
    let most = 0;
    for (let i = 0; i < 3 / H; i++) {
      step(c, { steer: 0, throttle: 1, brake: 0, analog: false }, { aids, auto: true }, H);
      if (c.speedF > 5) most = Math.max(most, ...c.wheel.map(w => (w.omega * ELECTRIC.R - c.speedF) / c.speedF));
    }
    return most;
  };
  const kp = ELECTRIC.tyres.gravel.grip[0].kp, held = spin(true), free = spin(false);
  assert.ok(held < 2 * kp, `with aids the slip stays under twice the tyre's best: ${held}`);
  assert.ok(free > held * 1.5, `without, it is ${free}`);
});

test('the electric car\'s handbrake stops the rear motor and leaves the front one driving', () => {
  const c = electricAt(15, { aids: true, auto: true });
  for (let i = 0; i < 1 / H; i++) step(c, { steer: 0, throttle: 1, brake: 0, handbrake: true, analog: true }, { aids: true, auto: true }, H);
  assert.ok(c.wheel[2].omega === 0 && c.wheel[3].omega === 0, 'the rear wheels are held');
  assert.ok(c.wheel[0].omega * ELECTRIC.R > c.speedF, 'the front wheels pull');
});

test('the electric car backs up: the brake at a standstill puts it in reverse, and the motors turn the other way', () => {
  const c = electricAt(0, { aids: true, auto: true });
  const input = (brake: number, throttle: number): Input => ({ steer: 0, throttle, brake, analog: true });
  for (let i = 0; i < 0.5 / H; i++) carStep(c, input(1, 0), H, { aids: true, auto: true });
  assert.equal(c.gear, -1, 'reverse');
  for (let i = 0; i < 2 / H; i++) carStep(c, input(1, 0), H, { aids: true, auto: true });      // in reverse, the brake pedal drives
  assert.ok(c.speedF < -2, 'it backs up: ' + c.speedF);
});

test('a combustion car gives less torque in thinner air, in proportion to its oxygen', () => {
  // in third gear from 20 m/s on tarmac, where the tyres hold all of it: the speed it gains in two seconds, more than
  // with no oxygen at all, where the engine neither pulls nor, with the throttle open, holds back
  const gain = (oxygen: number, throttle: number): number => {
    const c = padCar(makePad('tarmac'), padVehicle(CLASSIC, 'tarmac'), { ...EARTH, oxygen });
    c.hold = true;
    for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: false }, H);
    c.hold = false; launch(c, 20); c.gear = 3; c.throttle = throttle;
    for (let i = 0; i < 2 / H; i++) step(c, { steer: 0, throttle, brake: 0, analog: true }, { aids: true, auto: false }, H);
    return c.speedF - 20;
  };
  const none = gain(0, 1), earth = gain(EARTH.oxygen, 1) - none, thin = gain(EARTH.oxygen * 0.6, 1) - none;
  assert.ok(Math.abs(thin / earth - 0.6) < 0.02, `with 60% of Earth's oxygen it gains ${thin} m/s, with all of it ${earth} m/s`);
  assert.equal(gain(EARTH.oxygen * 1.5, 1) - none, earth, 'and no more where there is more oxygen than it is tuned for: its fuel system gives no more');
});

// ---- the automatic gearbox and traction control, for the cars with an engine ----

const ENGINES = VEHICLES.filter((v): v is CombustionVehicle => v.powertrain === 'combustion');
/** The Moon under a dome of Earth's air, where an engine runs, and the car set up for it. */
const DOME: Environment = { ...MOON, id: 'moon under a dome', airDensity: EARTH.airDensity, oxygen: EARTH.oxygen };
/** Snow four times as strong as the deep snow off a snow course's road: here every car is stuck. */
const DEEP: GroundZone = { kind: 'deepsnow', rough: 0, heap: 0, layer: { ...DEEP_SNOW, strength: 4 * DEEP_SNOW.strength } };

/** Full throttle from a standstill: every shift, as [gear, speed over the ground]. */
function shifts(vehicle: CombustionVehicle, surface: Surface, env: Environment, aids: boolean, seconds: number, deep = false): [gear: number, v: number][] {
  const c = padCar(makePad(surface), padVehicle(vehicle, surface), env), opt = { aids, auto: true }, out: [number, number][] = [];
  if (deep) c.ground = [DEEP, DEEP, DEEP];
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H);
  c.hold = false;
  for (let i = 0, gear = c.gear; i < seconds / H; i++) {
    step(c, { steer: straight(c), throttle: 1, brake: 0, analog: false }, opt, H);
    if (c.gear !== gear) { gear = c.gear; out.push([gear, c.speedF]); }
  }
  return out;
}

test('with the throttle held open the automatic gearbox only shifts up: wheelspin does not make it hunt', () => {
  // On Loose Gravel's rule, which shifted up on the revs of spinning wheels, every one of these cars went back and
  // forth between first and second, the rear-wheel-drive car on snow 15 times in 12 s.
  for (const car of ENGINES) for (const env of [EARTH, DOME]) for (const surface of ['gravel', 'snow', 'tarmac'] as const) for (const aids of [true, false]) {
    const seen = shifts(setUpFor(car, env.gravity), surface, env, aids, 12), gears = seen.map(s => s[0]);
    assert.ok(gears.every((g, i) => g === (i ? gears[i - 1]! : 1) + 1), `${car.id} on ${surface}, ${env.id}, ${aids ? 'with' : 'without'} aids: ${gears.join(' ')}`);
    if (env === EARTH && surface !== 'snow') assert.ok(gears.length >= 2, `${car.id} on ${surface}: it does shift up`);
  }
});

test('a car stuck in deep ground stays in first gear, however fast its wheels spin', () => {
  // Without traction control, so that they spin. On the old rule they shifted up and down between first and second
  // 10 to 12 times in 10 s.
  for (const car of ENGINES) for (const env of [EARTH, DOME]) {
    const seen = shifts(setUpFor(car, env.gravity), 'snow', env, false, 10, true);
    assert.deepEqual(seen, [], `${car.id}, ${env.id}`);
  }
});

test('braking hard on locked wheels, the gearbox shifts down only as the speed allows, never past the limiter', () => {
  // On the old rule the locked wheels walked it down to first at 34 m/s, at twice the revs of the limiter.
  for (const car of ENGINES) for (const aids of [true, false]) {
    const c = padCar(makePad('gravel'), padVehicle(car, 'gravel'), EARTH), opt = { aids, auto: true };
    c.hold = true;
    for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H);
    c.hold = false;
    launch(c, 38); c.gear = car.gears.length - 1; c.rpm = 38 / car.R * car.gears[c.gear - 1]! * car.final * 60 / TAU;
    let downs = 0;
    for (let i = 0, gear = c.gear; i < 6 / H && c.speedF > 2; i++) {
      step(c, { steer: 0, throttle: 0, brake: 1, analog: false }, opt, H);
      if (c.gear === gear) continue;
      gear = c.gear; downs++;
      const rpm = c.speedF / car.R * car.gears[gear - 1]! * car.final * 60 / TAU;
      assert.ok(rpm <= car.shiftDownTo, `${car.id}, ${aids ? 'with' : 'without'} aids: into gear ${gear} at ${c.speedF.toFixed(1)} m/s, which is ${rpm.toFixed(0)} rpm`);
    }
    assert.equal(downs, car.gears.length - 2, `${car.id}: down through every gear to first`);
  }
});

test('with aids, traction control holds the driven wheels to the spin at which the tyres grip best', () => {
  for (const car of ENGINES) {
    const spin = (aids: boolean): [most: number, far: number] => {
      const c = padCar(makePad('snow'), padVehicle(car, 'snow'), EARTH), opt = { aids, auto: true }, z = c.pos[2];
      c.hold = true;
      for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, opt, H);
      c.hold = false;
      let most = 0;
      for (let i = 0; i < 4 / H; i++) {
        step(c, { steer: 0, throttle: 1, brake: 0, analog: false }, opt, H);
        if (c.speedF > 5 && c.shiftT <= 0) most = Math.max(most, ...c.wheel.map(w => (w.omega * car.R - c.speedF) / c.speedF));
      }
      return [most, z - c.pos[2]];
    };
    const kp = car.tyres.snow.grip[0].kp, [held, far] = spin(true), [free, near] = spin(false);
    assert.ok(held < 2 * kp && free > 2 * kp, `${car.id} on snow: the slip is at most ${held} with aids, ${free} without; the tyre grips best at ${kp}`);
    assert.ok(far > near, `${car.id}: in 4 s it goes ${far} m with aids, ${near} m without`);
  }
});

test('the electric car backs no faster than 24 km/h on Earth, and that times the square root of the gravity elsewhere; forward it is not held', () => {
  // the pedal held down in reverse on the flat pad, with the aids and with none: the speed backwards over its last
  // five seconds of twenty
  for (const env of [EARTH, LHS_1140_B, MOON]) for (const aids of [true, false]) {
    const top = 24 / 3.6 * Math.sqrt(env.gravity / 9.81), c = padCar(makePad('tarmac'), padVehicle(setUpFor(ELECTRIC, env.gravity), 'tarmac'), env), opt = { aids, auto: false };
    c.gear = -1;
    let least = Infinity, most = 0;
    for (let i = 0; i < 20 / H; i++) {
      step(c, { steer: straight(c), throttle: 1, brake: 0, analog: true }, opt, H);
      const back = -(c.vel[0] * c.fwd[0] + c.vel[1] * c.fwd[1] + c.vel[2] * c.fwd[2]);
      if (i * H > 15) { least = Math.min(least, back); most = Math.max(most, back); }
    }
    assert.ok(most < top * 1.005 && least > top * 0.95, `${env.id}, ${aids ? 'aids' : 'none'}: backs at ${(least * 3.6).toFixed(2)} to ${(most * 3.6).toFixed(2)} km/h, held to ${(top * 3.6).toFixed(2)}`);
  }
  const c = padCar(makePad('tarmac'), padVehicle(ELECTRIC, 'tarmac'), EARTH);
  for (let i = 0; i < 20 / H; i++) step(c, { steer: straight(c), throttle: 1, brake: 0, analog: true }, { aids: true, auto: true }, H);
  assert.ok(c.speed > 150 / 3.6, `forward it reaches ${(c.speed * 3.6).toFixed(0)} km/h in 20 s`);
});
