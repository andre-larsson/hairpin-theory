// Other worlds: the list of them, a car set up for a world's gravity, and that a stage can be driven there, by the
// autopilot and with keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS, underDome, type Environment } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { engineRuns, type Input, type Options } from '../src/sim/physics.ts';
import { STAGES, roadAt } from '../src/sim/stage.ts';
import { qFromHeading } from '../src/sim/util.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';
import { autopilot, keysDriver, runRace } from './support.ts';

const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const RAW: Options = { aids: false, auto: false };

test('the worlds are Earth and four more, each with its own gravity and air', () => {
  assert.equal(WORLDS[0], EARTH);
  assert.deepEqual(WORLDS.map(w => w.id), ['earth', 'moon', 'mars', 'titan', 'lhs1140b']);
  for (const w of WORLDS) {
    assert.ok(w.gravity > 0 && w.airDensity >= 0 && Object.isFrozen(w) && w.name, w.id);
    // the super-Earth is the one heavier than Earth
    assert.ok(w === EARTH || (w === LHS_1140_B) === (w.gravity > EARTH.gravity), w.id + ': lighter than Earth, but for the super-Earth');
  }
  assert.ok(MOON.airDensity === 0 && MARS.airDensity < EARTH.airDensity / 50 && TITAN.airDensity > 4 * EARTH.airDensity);
  // oxygen is a part of the air: 23% of Earth's by mass, and almost none of the others'
  for (const w of WORLDS) assert.ok(w.oxygen >= 0 && w.oxygen <= w.airDensity, w.id + ': the oxygen is a part of the air');
  assert.ok(Math.abs(EARTH.oxygen / EARTH.airDensity - 0.231) < 0.002 && MARS.oxygen < EARTH.oxygen / 1000 && MOON.oxygen === 0 && TITAN.oxygen === 0);
});

test('a dome holds Earth\'s air under the world\'s gravity, and on Earth it is Earth', () => {
  assert.equal(underDome(EARTH), EARTH);
  for (const w of WORLDS.slice(1)) {
    const d = underDome(w);
    assert.deepEqual([d.id, d.gravity, d.airDensity, d.oxygen], [w.id + '-dome', w.gravity, EARTH.airDensity, EARTH.oxygen]);
    assert.ok(Object.isFrozen(d) && !WORLDS.includes(d), d.id);
  }
});


test('an engine that burns its fuel in the air runs only where the air has the oxygen for it; an electric car runs anywhere', () => {
  const st = generateStage(STAGES[0]!);
  for (const car of VEHICLES) for (const env of WORLDS) {
    const runs = car.powertrain === 'electric' || env === EARTH;
    assert.equal(engineRuns(setUpFor(car, env.gravity), env), runs, `${car.id} on ${env.id}`);
    if (runs) createRace(st, setUpFor(car, env.gravity), env, { aids: true, auto: true });
    else assert.throws(() => createRace(st, setUpFor(car, env.gravity), env, { aids: true, auto: true }), RangeError, `${car.id} on ${env.id}: there is no race`);
  }
  // under a dome of Earth's air every engine runs, in the world's gravity
  for (const car of VEHICLES) for (const env of WORLDS) assert.ok(engineRuns(setUpFor(car, env.gravity), underDome(env)), `${car.id} under a dome on ${env.id}`);
  // the engine gives less torque in thinner air, until it cannot turn itself: for this car below (15 + 0.0052 × 1000)
  // / (0.9 × 150) of Earth's oxygen, its friction at idle over its torque there, about a seventh
  assert.ok(engineRuns(RALLY_CAR, { ...EARTH, oxygen: EARTH.oxygen * 0.151 }) && !engineRuns(RALLY_CAR, { ...EARTH, oxygen: EARTH.oxygen * 0.149 }));
});

test('a car set up for another gravity rests as high, with as much travel left, as it does on the gravity it was made for', () => {
  assert.equal(setUpFor(RALLY_CAR, RALLY_CAR.setupGravity), RALLY_CAR, 'for its own gravity it is itself');
  const before = JSON.stringify(RALLY_CAR), pad = makePad('gravel'), su = RALLY_CAR.setups.gravel;
  for (const env of [MOON, MARS, { name: 'a test', id: 'heavy', gravity: 19.62, airDensity: 0, oxygen: 0, temperature: EARTH.temperature, land: EARTH.land }]) {
    const car = setUpFor(RALLY_CAR, env.gravity), r = env.gravity / EARTH.gravity, own = car.setups.gravel;
    assert.equal(car.setupGravity, env.gravity);
    assert.deepEqual([own.kf / su.kf, own.kr / su.kr, own.arbF / su.arbF, own.arbR / su.arbR].map(x => +x.toFixed(12)), [r, r, r, r].map(x => +x.toFixed(12)), 'springs and bars by the gravity');
    assert.deepEqual([own.cb / su.cb, own.cr / su.cr].map(x => +x.toFixed(12)), [Math.sqrt(r), Math.sqrt(r)].map(x => +x.toFixed(12)), 'dampers by its square root');
    assert.deepEqual([own.cgH, own.bump], [su.cgH, su.bump]);
    // the driveline: as much of what the tyres hold as before, in the same gears at the same revs
    const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a / b - 1) < 1e-12, `${env.id}: ${what}: ${a}, not ${b}`);
    car.torque.forEach(([rpm, nm], i) => { assert.equal(rpm, RALLY_CAR.torque[i]![0]); near(nm, RALLY_CAR.torque[i]![1] * r ** 1.5, 'torque'); });
    near(car.final, RALLY_CAR.final / Math.sqrt(r), 'final drive'); near(car.engineI, RALLY_CAR.engineI * r, 'engine inertia');
    near(car.brakeF, RALLY_CAR.brakeF * r, 'brakes'); near(car.brakeR, RALLY_CAR.brakeR * r, 'brakes'); near(car.handbrake, RALLY_CAR.handbrake * r, 'handbrake');
    near(car.diffC, RALLY_CAR.diffC * Math.sqrt(r), 'coupling'); near(car.diffCMax, RALLY_CAR.diffCMax * r, 'coupling limit'); near(car.diffR, RALLY_CAR.diffR * Math.sqrt(r), 'coupling'); near(car.diffFMax, RALLY_CAR.diffFMax * r, 'coupling limit');
    near(car.pacePower, RALLY_CAR.pacePower * r ** 1.5, 'the pace\'s power'); near(car.paceTop, RALLY_CAR.paceTop * Math.sqrt(r), 'the pace\'s top speed');
    // the tyres rated for the load there, and their grip on it as it was
    for (const [surface, t] of Object.entries(car.tyres) as [keyof typeof car.tyres, typeof car.tyres.gravel][]) {
      near(t.load, RALLY_CAR.tyres[surface].load * r, surface + ': the tyre\'s rated load');
      assert.deepEqual([t.grip, t.pace], [RALLY_CAR.tyres[surface].grip, RALLY_CAR.tyres[surface].pace], surface + ': its grip');
    }
    // what is what it is
    assert.deepEqual([car.mass, car.I, car.hull, car.gears, car.bumpStop, car.wheelI, car.redline, car.shiftUp, car.cdA], [RALLY_CAR.mass, RALLY_CAR.I, RALLY_CAR.hull, RALLY_CAR.gears, RALLY_CAR.bumpStop, RALLY_CAR.wheelI, RALLY_CAR.redline, RALLY_CAR.shiftUp, RALLY_CAR.cdA]);
    const c = padCar(pad, car, env), earth = padCar(pad, RALLY_CAR, EARTH);
    assert.equal(c.rideH, su.cgH, env.id + ': it rests at the height of the setup');
    c.wheel.forEach((w, i) => assert.ok(Math.abs(w.rest - earth.wheel[i]!.rest) < 1e-12 && Math.abs(w.cmax - earth.wheel[i]!.cmax) < 1e-12, env.id + ': the springs are pressed in as far as on Earth'));
    assert.equal(c.brakeRelease, earth.brakeRelease, env.id + ': its brakes are for this gravity, so the brake aid lets go as on Earth');
    c.hold = true;
    for (let i = 0; i < 4 * 240; i++) step(c, NOTHING, RAW, 1 / 240);
    assert.ok(Math.abs(c.pos[1] - su.cgH) < 0.002 && c.onGround === 4, env.id + ': and there it stays, at ' + c.pos[1]);
  }
  assert.equal(JSON.stringify(RALLY_CAR), before, 'the vehicle it was made from is as it was');
  // an electric car: each motor's torque, power and regeneration by the gravity to the power of 1.5, its reduction shorter by the square root
  const r = MOON.gravity / EARTH.gravity, ev = setUpFor(ELECTRIC, MOON.gravity);
  for (const [m, e] of [[ev.front!, ELECTRIC.front!], [ev.rear!, ELECTRIC.rear!]] as const) {
    for (const key of ['torque', 'power', 'regenTorque', 'regenPower'] as const) assert.ok(Math.abs(m[key] / (e[key] * r ** 1.5) - 1) < 1e-12, key);
    assert.ok(Math.abs(m.ratio / (e.ratio / Math.sqrt(r)) - 1) < 1e-12 && Math.abs(m.inertia / (e.inertia * r) - 1) < 1e-12 && m.maxRpm === e.maxRpm, 'reduction, rotor and top speed');
  }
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

test('set up for the Moon, a car that is let go in gear slows as it does on Earth, in the Moon\'s own time', () => {
  // What the engine holds back with the throttle closed is a torque like the one it gives, and the setup must scale
  // it alike: left as it is on Earth, it would stop the Moon's car like a brake, and on two driven wheels spin it.
  const pad = makePad('gravel'), k = Math.sqrt(MOON.gravity / EARTH.gravity), h = 1 / 480, noAir: Environment = { ...EARTH, id: 'earth with no air', airDensity: 0, oxygen: 0 };
  const speeds = (vehicle: Vehicle, env: Environment, scale: number, gear: number): number[] => {
    const c = padCar(pad, padVehicle(vehicle, 'gravel'), env), out: number[] = [];
    c.hold = true;
    for (let i = 0; i < 2400; i++) step(c, NOTHING, RAW, h / scale);
    c.hold = false;
    launch(c, 25 * scale); c.gear = gear;
    for (let i = 0; i < 1440; i++) { step(c, NOTHING, RAW, h / scale); out.push(c.speedF / scale); }      // three seconds of Earth's
    return out;
  };
  for (const car of VEHICLES) {
    const earth = speeds(car, noAir, 1, 3), moon = speeds(setUpFor(car, MOON.gravity), MOON, k, 3), coast = speeds(car, noAir, 1, 0), stock = speeds(car, MOON, k, 3);
    const lost = 25 - earth.at(-1)!;
    assert.ok(lost > 1.5 * (25 - coast.at(-1)!), `${car.id}: in gear it loses ${lost} m/s in three seconds, out of gear ${25 - coast.at(-1)!}`);
    earth.forEach((v, i) => assert.ok(Math.abs(moon[i]! - v) < 0.005 * lost, `${car.id}, step ${i}: ${moon[i]} on the Moon, ${v} on Earth`));
    assert.ok(25 - stock.at(-1)! > 2 * lost, `${car.id}: as it is on Earth, the engine or the motors stop it on the Moon like a brake`);
  }
});

test('the pace of a car set up for a world is its pace on Earth, slower by the square root of the gravity ratio', () => {
  // At every sample of the road, and for a car with so little power that the power sets its pace from the start.
  const st = generateStage(STAGES[0]!), weak: Vehicle = { ...RALLY_CAR, pacePower: 20000 };
  for (const car of [...VEHICLES, weak]) {
    const earth = buildPace(st, car, EARTH).vref;
    assert.ok(car !== weak || earth[3]! < buildPace(st, RALLY_CAR, EARTH).vref[3]! * 0.9, 'the weak car is slower away');
    // an engine that breathes needs a dome of Earth's air there, and so do fans, which press as the air lets them (they
    // are set up to press with the same share of the weight: vehicle.ts, Fan); and the electric car's pack is at
    // Earth's temperature: a cold one gives the motors less (test/pack.test.ts), which is not the gravity's doing
    for (const world of [MOON, MARS, TITAN]) {
      const dome = { ...world, id: world.id + ' under a dome', airDensity: EARTH.airDensity, oxygen: EARTH.oxygen };
      const env = car.powertrain === 'electric' ? car.fan ? { ...dome, temperature: EARTH.temperature } : { ...world, temperature: EARTH.temperature } : dome;
      const k = Math.sqrt(env.gravity / EARTH.gravity), there = buildPace(st, setUpFor(car, env.gravity), env).vref;
      earth.forEach((v, i) => assert.ok(Math.abs(there[i]! - v * k) < 1e-5 * v * k, `${car.id} on ${env.id}, sample ${i}: ${there[i]} m/s, and ${v} m/s on Earth`));
    }
  }
});

// One stage on each world, each surface once, in the electric car, the one car that runs there. (Every stage on every
// world has been driven by the same function: see AGENTS.md.)
for (const [env, stage, car] of [[MOON, 0, ELECTRIC], [MARS, 1, ELECTRIC], [TITAN, 2, ELECTRIC]] as const) test(`on ${env.id} the autopilot drives ${STAGES[stage]!.id} to the finish in the ${car.id}, in the time that the gravity gives`, () => {
  const st = generateStage(STAGES[stage]!), race = createRace(st, setUpFor(car, env.gravity), env, { aids: true, auto: true });
  const { resets } = runRace(race, autopilot(0.9)), result = race.result;
  assert.ok(result && race.phase === 'done', 'it finishes');
  assert.equal(resets, 0, 'it stays on the road');
  assert.equal(race.car.damage, 0, 'and hits nothing hard');
  const place = result.standings.findIndex(s => s.you) + 1;
  // first where the rival who is faster made a mistake (src/game/rivals.ts)
  assert.ok(place >= 1 && place <= 4, 'among the rivals as on Earth: place ' + place);
  // the pace is slower by the square root of the gravity ratio (with the pack at Earth's temperature: a cold one gives
  // the motors less, and the pace is slower for it), and the autopilot keeps to it as on Earth
  const earth = createRace(st, car, EARTH, { aids: true, auto: true }).pace.refTime, slower = Math.sqrt(EARTH.gravity / env.gravity);
  const warm = buildPace(st, setUpFor(car, env.gravity), { ...env, temperature: EARTH.temperature }).refTime;
  assert.ok(warm > earth * slower * 0.995 && warm < earth * slower * 1.005, `the pace: ${warm} s, and ${earth} s on Earth`);
  assert.ok(race.pace.refTime >= warm && race.pace.refTime < warm * 1.03, `the pace with the pack as cold as it is there: ${race.pace.refTime} s, and ${warm} s`);
  assert.ok(result.time > race.pace.refTime * 1.1 && result.time < race.pace.refTime * 1.18, `${result.time} s against a pace of ${race.pace.refTime} s`);
});

test('with keys, where every input is all or nothing, a car set up for the Moon is driven to the finish there', () => {
  // The motors of a car set up for the Moon give what the Moon's grip can use, and its tyres' compound is made for the
  // heat that the Moon's gravity puts into them (setUpFor): from cold, as every race starts. With Earth's compound
  // they took the whole stage to warm (they reached the window at about 630 s of a 635 s pace), and the driver left
  // the road and was held by the grass of Earth's land, on which this stage is built (1.68 of the pace). The keys at
  // 0.85 of the pace leave the road here and there, and where they leave it is chance: since a wheel meets the ground
  // where its line does (2026-12-10) they took 1.43 of the pace with one reset (1.28 at 0.8, 1.88 at 0.9); before, 1.26
  // (1.31 at 0.8, 2.66 at 0.9). Since grass has no drag (2026-12-12), a car off the road goes on further, to the trees:
  // 1.30 with two resets (1.25 with none at 0.8; 2.55 with 27 at 0.9). Since fences stand along the fields (docs/PLAN.md,
  // V, 2026-12-14), a car that leaves the road onto a field is stopped by a post where it ran on over the grass: at
  // 0.85, 1.23 with no reset before and 1.64 with seven after; at 0.8, 1.26 with none, before and after. So at 0.8.
  const st = generateStage(STAGES[0]!), race = createRace(st, setUpFor(ELECTRIC, MOON.gravity), MOON, { aids: true, auto: true });
  const { resets } = runRace(race, keysDriver(0.8)), result = race.result;
  assert.ok(result && race.phase === 'done', 'it finishes');
  assert.ok(resets <= 2, 'with at most two resets: ' + resets);
  assert.ok(result.time < race.pace.refTime * 1.5, `${result.time} s against a pace of ${race.pace.refTime} s`);
});

test('on the Moon, a car that flies upside down is put back on the road when it lands, not in the air', () => {
  const st = generateStage(STAGES[0]!), race = createRace(st, setUpFor(ELECTRIC, MOON.gravity), MOON, { aids: true, auto: true }), car = race.car;
  while (race.phase === 'countdown') raceStep(race, NOTHING, STEP);
  const q = roadAt(st, car.s);
  car.q = qFromHeading(Math.atan2(q.tx, -q.tz), [0, -1, 0]); car.pos[1] += 6;      // 6 m up, upside down: on the Moon it falls for 2.7 s
  race.events.length = 0;
  let ticks = 0, landed = 0;
  while (!race.events.some(e => e.type === 'reset') && ticks < 900) {
    raceStep(race, NOTHING, STEP); ticks++;
    if (!landed && car.bodyOnGround > 0) landed = ticks;
  }
  assert.ok(landed * STEP > 2.4, `it falls for ${landed * STEP} s, longer than a rolled car waits`);
  assert.deepEqual(race.events.filter(e => e.type === 'reset'), [{ type: 'reset', why: 'rolled' }], 'it is put back because it rolled');
  assert.ok(ticks >= landed, `not before it lands (tick ${ticks}, landed on tick ${landed})`);
});
