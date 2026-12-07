// Other worlds: the list of them, a car set up for a world's gravity, and that a stage can be driven there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/game/stepper.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { EARTH, MARS, MOON, TITAN, WORLDS, type Environment } from '../src/sim/environment.ts';
import { autoDrive, type Input, type Options } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { makePad, padCar, step } from './pad.ts';

const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const RAW: Options = { aids: false, auto: false };

test('the worlds are Earth and three more, each with its own gravity and air', () => {
  assert.equal(WORLDS[0], EARTH);
  assert.deepEqual(WORLDS.map(w => w.id), ['earth', 'moon', 'mars', 'titan']);
  for (const w of WORLDS) {
    assert.ok(w.gravity > 0 && w.airDensity >= 0 && Object.isFrozen(w), w.id);
    assert.ok(w === EARTH || w.gravity < EARTH.gravity, w.id + ': lighter than Earth');
  }
  assert.ok(MOON.airDensity === 0 && MARS.airDensity < EARTH.airDensity / 50 && TITAN.airDensity > 4 * EARTH.airDensity);
});

test('a car set up for another gravity rests as high, with as much travel left, as it does on the gravity it was made for', () => {
  assert.equal(setUpFor(RALLY_CAR, RALLY_CAR.setupGravity), RALLY_CAR, 'for its own gravity it is itself');
  const before = JSON.stringify(RALLY_CAR), pad = makePad('gravel'), su = RALLY_CAR.setups.gravel;
  for (const env of [MOON, MARS, { id: 'heavy', gravity: 19.62, airDensity: 0 }]) {
    const car = setUpFor(RALLY_CAR, env.gravity), r = env.gravity / EARTH.gravity, own = car.setups.gravel;
    assert.equal(car.setupGravity, env.gravity);
    assert.deepEqual([own.kf / su.kf, own.kr / su.kr, own.arbF / su.arbF, own.arbR / su.arbR].map(x => +x.toFixed(12)), [r, r, r, r].map(x => +x.toFixed(12)), 'springs and bars by the gravity');
    assert.deepEqual([own.cb / su.cb, own.cr / su.cr].map(x => +x.toFixed(12)), [Math.sqrt(r), Math.sqrt(r)].map(x => +x.toFixed(12)), 'dampers by its square root');
    assert.deepEqual([own.cgH, own.bump], [su.cgH, su.bump]);
    const c = padCar(pad, car, env), earth = padCar(pad, RALLY_CAR, EARTH);
    assert.equal(c.rideH, su.cgH, env.id + ': it rests at the height of the setup');
    c.wheel.forEach((w, i) => assert.ok(Math.abs(w.rest - earth.wheel[i]!.rest) < 1e-12 && Math.abs(w.cmax - earth.wheel[i]!.cmax) < 1e-12, env.id + ': the springs are pressed in as far as on Earth'));
    c.hold = true;
    for (let i = 0; i < 4 * 240; i++) step(c, NOTHING, RAW, 1 / 240);
    assert.ok(Math.abs(c.pos[1] - su.cgH) < 0.002 && c.onGround === 4, env.id + ': and there it stays, at ' + c.pos[1]);
  }
  assert.equal(JSON.stringify(RALLY_CAR), before, 'the vehicle it was made from is as it was');
});

test('set up for the Moon, a car answers a push as it does on Earth, in the Moon\'s own time', () => {
  // The same car does the same thing under another gravity when every speed is smaller by the square root of the
  // gravity ratio and every time longer by it. So: a push down that is as hard for the Moon, steps that are as
  // long for the Moon, and the car must move through the same heights.
  const pad = makePad('gravel'), k = Math.sqrt(MOON.gravity / EARTH.gravity), h = 1 / 480;
  const heights = (env: Environment, scale: number): number[] => {
    const c = padCar(pad, setUpFor(RALLY_CAR, env.gravity), env), out: number[] = [];
    c.hold = true;
    for (let i = 0; i < 2400; i++) step(c, NOTHING, RAW, h / scale);
    const y0 = c.pos[1];
    c.vel[1] = -0.6 * scale;
    for (let i = 0; i < 480; i++) { step(c, NOTHING, RAW, h / scale); out.push(c.pos[1] - y0); }
    return out;
  };
  const earth = heights(EARTH, 1), moon = heights(MOON, k);
  assert.ok(Math.min(...earth) < -0.02 && Math.max(...earth) > 0.001, 'the push moves the car, and it comes back up past its rest');
  // to a hundredth of a millimetre: the tyres of a standing car are a little softer than this scaling knows (their slip is measured against 2.5 m/s at least)
  earth.forEach((y, i) => assert.ok(Math.abs(moon[i]! - y) < 1e-5, `step ${i}: ${moon[i]} on the Moon, ${y} on Earth`));
  // and with the springs it has on Earth, the Moon's car does not: it barely gives
  const stock = padCar(pad, RALLY_CAR, MOON);
  stock.hold = true;
  for (let i = 0; i < 2400; i++) step(stock, NOTHING, RAW, h / k);
  const y0 = stock.pos[1]; let low = 0;
  stock.vel[1] = -0.6 * k;
  for (let i = 0; i < 480; i++) { step(stock, NOTHING, RAW, h / k); low = Math.min(low, stock.pos[1] - y0); }
  assert.ok(low > Math.min(...earth) * 0.6, 'with Earth\'s springs it sinks ' + -low + ' m, not ' + -Math.min(...earth));
});

/** A whole race by the autopilot. */
function drive(race: Race): { ticks: number; resets: number } {
  const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  let ticks = 0, resets = 0;
  while (race.phase !== 'done' && ticks < 120000) {
    raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 0.9) : IDLE, STEP); ticks++;
    for (const e of race.events) if (e.type === 'reset') resets++;
    race.events.length = 0;
  }
  return { ticks, resets };
}

// One stage on each world, and each surface once. (All nine have been driven by hand of the same function: see AGENTS.md.)
for (const [env, stage] of [[MOON, 0], [MARS, 1], [TITAN, 2]] as const) test(`on ${env.id} the autopilot drives ${STAGES[stage]!.id} to the finish, in the time that the gravity gives`, () => {
  const st = generateStage(STAGES[stage]!), race = createRace(st, setUpFor(RALLY_CAR, env.gravity), env, { aids: true, auto: true });
  const { resets } = drive(race), result = race.result;
  assert.ok(result && race.phase === 'done', 'it finishes');
  assert.equal(resets, 0, 'it stays on the road');
  assert.equal(race.car.damage, 0, 'and hits nothing hard');
  const place = result.standings.findIndex(s => s.you) + 1;
  assert.ok(place >= 2 && place <= 4, 'among the rivals as on Earth: place ' + place);
  // the pace is slower by the square root of the gravity ratio at most, and the autopilot keeps to it as on Earth
  const earth = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }).pace.refTime, slower = Math.sqrt(EARTH.gravity / env.gravity);
  assert.ok(race.pace.refTime > earth * slower * 0.9 && race.pace.refTime < earth * slower * 1.001, `the pace: ${race.pace.refTime} s, and ${earth} s on Earth`);
  assert.ok(result.time > race.pace.refTime * 1.1 && result.time < race.pace.refTime * 1.22, `${result.time} s against a pace of ${race.pace.refTime} s`);
});
