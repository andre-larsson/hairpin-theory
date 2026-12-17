// The sound: what the driver hears of the car, by the air of the world it drives in (src/audio/mix.ts and air.ts),
// and that src/audio/sound.ts makes no sound and no error where the browser has no WebAudio or speech.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep, type RaceEvent } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { AIR_PATH, DB_PER_NEPER, EARTH_AIR, MARS_AIR, TITAN_AIR, absorption, airFilter, airOf, classical, lossDb, speedIn } from '../src/audio/air.ts';
import { CABIN_TOP, MOTOR_OPEN, MOTOR_SOFT, OUTSIDE_AT, ROAD_TOP, REFRACTORY, SPRAY, TURBO_BLADE_PASS, createMixer, firingPulses, heardOutside, motorTop, onePole, sprayGains, turboWhistle, voicesOf, windLevel, type Mix, type Paths } from '../src/audio/mix.ts';
import { CYLINDERS, DEFAULT_CYLINDERS, ENGINE_VOICES, GROUND_SOUNDS, MOTOR_SOUNDS, SOIL_KINDS, SOIL_SOUNDS, SQUEAK, groundSound } from '../src/audio/voices.ts';
import * as land from '../src/sim/land.ts';
import type { Soil } from '../src/sim/soil.ts';
import { DOME_TEMPERATURE, EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS, underDome, type Environment } from '../src/sim/environment.ts';
import { autoDrive, carStep, engineRuns, makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { FIELD_GROUND, GROUND, MOOR_GROUND, STAGES, type GroundZone, type Note, type Surface } from '../src/sim/stage.ts';
import { TAU } from '../src/sim/util.ts';
import { CLASSIC, ELECTRIC, FRONT_DRIVE, RALLY_CAR, VEHICLES, breath, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { launch, makePad, padCar } from './pad.ts';

const ST = generateStage(STAGES[0]!);      // north-cut: gravel
const ALL_AIRS: Environment[] = [...WORLDS, ...WORLDS.slice(1).map(underDome)];

/** A car standing on the stage, made to be in the state given: every wheel on the ground in the zone given (0 road,
 *  1 verge, 2 off), at the share of its tyre's load given, sliding as much as `slip` says (1: the peak of the grip). */
function carIn(vehicle: Vehicle, env: Environment, o: { surface?: Surface; v?: number; rpm?: number; throttle?: number; slip?: number; zone?: number; load?: number } = {}): Car {
  const c = makeCar(ST, vehicle, env), surface = o.surface ?? 'gravel', v = o.v ?? 20, slip = o.slip ?? 0.2;
  placeCar(c, ST.startS + 50, 0);
  c.ground = GROUND[surface]; c.tyre = vehicle.tyres[surface];
  c.speed = v; c.speedF = v; c.vel = [0, 0, -v]; c.rpm = o.rpm ?? 5000; c.throttle = o.throttle ?? 1;
  c.gear = 3; c.hold = false; c.shiftT = 0; c.onGround = 4; c.air = 0;
  for (const w of c.wheel) {
    w.contact = true; w.zone = o.zone ?? 0; w.load = (o.load ?? 1) * c.tyre.load; w.omega = v / vehicle.R;
    w.slip = slip; w.slipX = slip * 0.6; w.slipY = slip * 0.8;
  }
  return c;
}

/** Every source of a mix with its two ways, by name: the continuous ones and the impacts. */
function sources(mix: Mix): [string, Paths][] {
  const out: [string, Paths][] = [];
  for (const [name, value] of Object.entries(mix)) {
    if (name === 'air' || name === 'calls') continue;
    const list = Array.isArray(value) ? value : [value];
    list.forEach((p: Paths, i) => out.push([list.length > 1 || name === 'impacts' ? `${name}[${i}]` : name, p]));
  }
  for (const [name, p] of out) assert.ok(typeof p.body === 'number' && typeof p.air === 'number', name + ' has two ways');
  return out;
}

/** Every number in a mix, with where it is. */
function numbers(x: unknown, at = 'mix'): [string, number][] {
  if (typeof x === 'number') return [[at, x]];
  if (x && typeof x === 'object') return Object.entries(x).flatMap(([k, v]) => numbers(v, at + '.' + k));
  return [];
}

const note = (spoken: string): RaceEvent => ({ type: 'note', note: { spoken } as Note });
/** What happens in a hard frame: a tree, the floor on the ground (one event for each point of the hull), a shift and a call. */
const ROUGH: RaceEvent[] = [
  ...Array.from({ length: 12 }, (_, i): RaceEvent => ({ type: 'hit', v: 4 + i * 0.5 })),
  ...Array.from({ length: 20 }, (): RaceEvent => ({ type: 'hit', v: 5, ground: true })),
  { type: 'shift' }, note('six left'),
];

test('the air: Earth\'s with sound at 343 m/s, the carbon dioxide of Mars at 240, the nitrogen of Titan at 194, none on the Moon; under a dome, Earth\'s', () => {
  assert.equal(airOf(EARTH).gas, EARTH_AIR);
  assert.equal(airOf(MARS).gas, MARS_AIR);
  assert.equal(airOf(TITAN).gas, TITAN_AIR);
  // as measured, at the temperatures they were measured at; at another, with its square root, as in an ideal gas
  assert.deepEqual([EARTH_AIR.speed, EARTH_AIR.temperature, MARS_AIR.speed, MARS_AIR.temperature, TITAN_AIR.speed, TITAN_AIR.temperature], [343, 293.15, 240, 235, 194, 94]);
  const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 0.05, `${what}: ${a} m/s`);
  near(airOf(EARTH).speed, 340.0, 'Earth at 15 °C'); near(airOf(MARS).speed, 247.5, 'Mars at 250 K'); near(airOf(TITAN).speed, 194, 'Titan at 94 K');
  assert.ok(Math.abs(airOf({ ...EARTH, temperature: 4 * EARTH.temperature }).speed / airOf(EARTH).speed - 2) < 1e-12);
  assert.deepEqual(airOf(MOON), { gas: null, density: 0, speed: 0, impedance: 0, level: 0 });
  for (const w of WORLDS.slice(1)) {
    const dome = airOf(underDome(w));
    assert.deepEqual([dome.gas, dome.density, dome.speed], [EARTH_AIR, EARTH.airDensity, speedIn(EARTH_AIR, DOME_TEMPERATURE)], w.id + ' under a dome');
    assert.ok(Math.abs(20 * Math.log10(dome.level)) < 0.05, w.id + ' under a dome: as loud as on Earth, the dome\'s air being 5 K warmer');
  }
  // the gas is known by its oxygen, not by the name of the place
  assert.equal(airOf({ ...MOON, id: 'moon under a dome', airDensity: EARTH.airDensity, oxygen: EARTH.oxygen }).gas, EARTH_AIR);
  assert.equal(airOf({ ...EARTH, id: 'thin', airDensity: 0.6, oxygen: EARTH.oxygen / 2 }).gas, EARTH_AIR);
  assert.equal(airOf({ ...MARS, id: 'mars-low', airDensity: 0.01 }).gas, MARS_AIR);
  assert.equal(airOf({ ...EARTH, id: 'elsewhere', gravity: 5, airDensity: 2, oxygen: 0 }).gas, EARTH_AIR, 'air of a gas that is not known is taken as Earth\'s gas');
});

test('through the air a source is as loud as the square root of ρc: about 20 dB weaker on Mars, as Perseverance heard, and 4 dB louder on Titan', () => {
  const db = (env: Environment): number => 20 * Math.log10(airOf(env).level);
  const c = (env: Environment): number => airOf(env).speed;
  assert.ok(Math.abs(airOf(MARS).level - Math.sqrt(0.02 * c(MARS) / (1.2 * c(EARTH)))) < 1e-12);
  assert.ok(Math.abs(airOf(TITAN).level - Math.sqrt(5.4 * c(TITAN) / (1.2 * c(EARTH)))) < 1e-12);
  assert.ok(Math.abs(db(MARS) + 19.2) < 0.05 && Math.abs(db(MARS) + 20) < 1.5, 'Mars: ' + db(MARS));      // Maurice et al. 2022: "approximately 20 dB weaker"
  assert.ok(Math.abs(db(TITAN) - 4.1) < 0.05, 'Titan: ' + db(TITAN));
  // the electric car, which runs everywhere, driving hard and sliding on tarmac: every source but the wind
  const earth = voicesOf(carIn(ELECTRIC, EARTH, { surface: 'tarmac', slip: 1.3, rpm: 0, throttle: 0.7 }), EARTH);
  for (const env of [MARS, TITAN, underDome(MARS)]) {
    const here = voicesOf(carIn(ELECTRIC, EARTH, { surface: 'tarmac', slip: 1.3, rpm: 0, throttle: 0.7 }), env), level = airOf(env).level;
    const a = new Map(sources({ ...earth, impacts: [], calls: [] })), b = new Map(sources({ ...here, impacts: [], calls: [] }));
    for (const [name, p] of a) {
      const q = b.get(name)!;
      assert.equal(q.body, p.body, `${name} on ${env.id}: the way through the car does not know the air`);
      if (name === 'wind') continue;
      // (the motors are kept down in denser air than Earth's: the test of motorTop)
      const k = /^motors|^inverter/.test(name) ? Math.min(1, level) : level;
      assert.ok(Math.abs(q.air - p.air * k) <= 1e-12 * Math.max(1, p.air), `${name} on ${env.id}: ${q.air} against ${p.air} · ${k}`);
    }
    assert.ok(here.motors[1].air > 0 && here.squeal.air > 0 && here.texture.every(b => b.air > 0));
  }
  // an engine in air twice as thick as Earth's, with its oxygen: √2 as loud through the air, as loud through the car
  const deep: Environment = { ...EARTH, id: 'deep', airDensity: 2.4, oxygen: 2 * EARTH.oxygen };
  const e1 = voicesOf(carIn(RALLY_CAR, EARTH), EARTH).engine, e2 = voicesOf(carIn(RALLY_CAR, EARTH), deep).engine;
  assert.ok(Math.abs(e2.air / e1.air - Math.SQRT2) < 1e-12 && e2.body === e1.body && e1.air > 0);
});

test('in vacuum nothing comes through the air, and what comes through the car is heard as on Earth; so is the co-driver', () => {
  for (const vehicle of [ELECTRIC, setUpFor(ELECTRIC, MOON.gravity)]) {
    for (const zone of [0, 1, 2]) {
      const mixer = createMixer(), earthMixer = createMixer();
      const moon = mixer.step(carIn(vehicle, MOON, { slip: 1.4, zone, throttle: 0.5 }), MOON, 1 / 60, ROUGH);
      const earth = earthMixer.step(carIn(vehicle, EARTH, { slip: 1.4, zone, throttle: 0.5 }), EARTH, 1 / 60, ROUGH);
      const all = sources(moon);
      assert.ok(all.length >= 14 && moon.impacts.length >= 3, 'every source is there: ' + all.map(s => s[0]).join(' '));
      for (const [name, p] of all) assert.equal(p.air, 0, name + ' through the air of the Moon');
      const onEarth = new Map(sources(earth));
      for (const [name, p] of all) assert.equal(p.body, onEarth.get(name)!.body, name + ' through the car');
      for (const name of ['motors[1]', 'scrub', 'grit', 'rumble', 'impacts[0]', 'impacts[1]', 'impacts[2]']) assert.ok(onEarth.get(name)!.body > 0 && new Map(all).get(name)!.body > 0, name + ' comes through the car');
      for (const name of ['roar', 'wind', 'grit', 'motors[1]', 'impacts[0]']) assert.ok(onEarth.get(name)!.air > 0, name + ' comes through the air on Earth');
      assert.deepEqual(moon.calls, ['six left'], 'the co-driver is on the intercom');
      assert.equal(moon.air.level, 0);
    }
  }
  // a car whose engine cannot run in vacuum makes no sound of its own; its wheels still rumble
  const dead = voicesOf(carIn(RALLY_CAR, MOON), MOON);
  assert.ok(!engineRuns(RALLY_CAR, MOON));
  assert.deepEqual([dead.engine.fire, dead.engine.body, dead.engine.air, dead.turbo.air], [0, 0, 0, 0]);
  assert.ok(dead.rumble.body > 0);
  // under a dome on the Moon it runs, and is heard through the air as on Earth (the dome's air is 5 K warmer)
  const domed = voicesOf(carIn(RALLY_CAR, MOON), underDome(MOON)), earth = voicesOf(carIn(RALLY_CAR, EARTH), EARTH);
  assert.ok(domed.engine.air > 0 && Math.abs(domed.engine.air / earth.engine.air - airOf(underDome(MOON)).level) < 1e-12 && domed.engine.body === earth.engine.body);
});

test('a four-stroke engine fires at rpm/60 · cylinders/2, and its revs and its load make it louder', () => {
  assert.deepEqual([CYLINDERS[RALLY_CAR.id], CYLINDERS[CLASSIC.id], CYLINDERS[FRONT_DRIVE.id]], [4, 6, 4]);
  for (const vehicle of [RALLY_CAR, CLASSIC, FRONT_DRIVE, { ...RALLY_CAR, id: 'unknown' }]) {
    const n = CYLINDERS[vehicle.id] ?? DEFAULT_CYLINDERS;
    for (const rpm of [vehicle.idle, 2500, 4321, 7000]) {
      for (const env of [EARTH, underDome(MARS)]) {
        const e = voicesOf(carIn(vehicle, env, { rpm }), env).engine;
        assert.equal(e.cylinders, n);
        assert.ok(Math.abs(e.fire - rpm / 60 * n / 2) < 1e-9 && Math.abs(e.cycle - rpm / 120) < 1e-12, `${vehicle.id} at ${rpm}: ${e.fire} Hz`);
      }
    }
  }
  assert.equal(voicesOf(carIn(RALLY_CAR, EARTH, { rpm: 3000 }), EARTH).engine.fire, 100, '3000 rpm: 50 turns a second, two firings a turn');
  assert.equal(voicesOf(carIn(CLASSIC, EARTH, { rpm: 6000 }), EARTH).engine.fire, 300, 'a six: three firings a turn');
  // louder with the revs and with the throttle; darker with the throttle closed; the fuel is cut above the redline
  const at = (rpm: number, throttle: number) => voicesOf(carIn(RALLY_CAR, EARTH, { rpm, throttle }), EARTH).engine;
  assert.ok(at(6000, 1).air > at(3000, 1).air && at(3000, 1).air > at(3000, 0).air && at(3000, 0).air > at(RALLY_CAR.idle, 0).air);
  assert.ok(at(3000, 1).tone > at(3000, 0).tone);
  assert.equal(at(RALLY_CAR.redline + 10, 1).load, 0);
  const range = 20 * Math.log10(at(RALLY_CAR.redline, 1).air / at(RALLY_CAR.idle, 0).air);
  assert.ok(range > 25 && range < 35, 'from idle to full power at the redline: ' + range + ' dB');
  // the noise of the combustion: none with the throttle closed, more with the load, about the third order of the firing
  assert.equal(at(4000, 0).grain, 0);
  assert.ok(at(4000, 1).grain > at(4000, 0.5).grain && at(4000, 0.5).grain > 0);
  assert.ok(Math.abs(at(4000, 1).grainHz - 3 * 4000 / 60 * 4 / 2) < 1e-9);
});

test('the engine model is told the charge (a third of the air\'s pressure with the throttle closed, the air\'s with it open, and the boost on top, as much more as the torque the turbo gives) and the burn (none with the fuel cut, on the overrun and above the redline)', () => {
  const at = (vehicle: Vehicle, rpm: number, throttle: number, boost = 0, env: Environment = EARTH) => {
    const c = carIn(vehicle, env, { rpm, throttle });
    c.boost = boost;
    return voicesOf(c, env).engine;
  };
  const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-12, `${what}: ${a} against ${b}`);
  near(at(FRONT_DRIVE, 4000, 0).charge, 0.3, 'closed');
  near(at(FRONT_DRIVE, 4000, 1).charge, 1, 'open');
  near(at(FRONT_DRIVE, 4000, 0.5).charge, 0.65, 'half open');
  near(at(RALLY_CAR, 5000, 1, 0).charge, 1, 'the turbo not yet spun up');
  near(at(RALLY_CAR, 5000, 1, 1).charge, 1 / (1 - RALLY_CAR.turbo), 'full boost: 0.4 of the torque waits for it');
  assert.equal(at(RALLY_CAR, RALLY_CAR.idle, 0).burn, 1, 'idling, it burns its fuel');
  assert.equal(at(RALLY_CAR, 1.6 * RALLY_CAR.idle + 1, 0).burn, 0, 'on the overrun the fuel is cut');
  assert.equal(at(RALLY_CAR, 5000, 0.5).burn, 1);
  assert.equal(at(RALLY_CAR, RALLY_CAR.redline + 10, 1).burn, 0, 'and above the redline');
  const thin = { ...EARTH, oxygen: EARTH.oxygen / 2 };
  near(at(RALLY_CAR, 5000, 1, 0, thin).burn, breath(RALLY_CAR, thin.oxygen), 'in air with half the oxygen, as much less as the torque');
  // each car its voice; none for the electric car, nor where the engine does not run
  for (const v of [RALLY_CAR, CLASSIC, FRONT_DRIVE]) assert.equal(at(v, 3000, 1).voice, ENGINE_VOICES[v.id]);
  assert.equal(voicesOf(carIn(ELECTRIC, EARTH), EARTH).engine.voice, null);
  const moon = at(RALLY_CAR, 3000, 1, 0, MOON);
  assert.ok(moon.voice === null && moon.model.air === 0 && moon.model.body === 0);
  // the model makes its own level from the revs and the charge: its gains go only with the air
  assert.deepEqual(at(RALLY_CAR, RALLY_CAR.idle, 0).model, at(RALLY_CAR, 7000, 1, 1).model);
  near(at(RALLY_CAR, 3000, 1, 0, underDome(MARS)).model.air / at(RALLY_CAR, 3000, 1).model.air, airOf(underDome(MARS)).level / airOf(EARTH).level, 'a dome');
});

test('the noise of the combustion comes in a burst at each firing, and between the firings there is none', () => {
  for (const n of [4, 6]) {
    const { real, imag, depth } = firingPulses(n), M = 2048;
    // the wave as WebAudio plays it: the harmonics summed, scaled to a peak of 1; and the gain that it swings
    const x = Array.from({ length: M }, (_, j) => real.reduce((s, r, k) => s + r * Math.cos(TAU * k * j / M) + imag[k]! * Math.sin(TAU * k * j / M), 0));
    const peak = Math.max(...x.map(Math.abs)), g = x.map(v => 1 + depth * v / peak);
    assert.ok(Math.abs(Math.min(...g)) < 1e-6, `${n} cylinders: the gain falls to nothing, ${Math.min(...g)}`);
    assert.ok(Math.abs(g.reduce((s, v) => s + v, 0) / M - 1) < 1e-6, 'and is 1 on average');
    // a burst at each firing, at i/n of the cycle, and nowhere else
    const tops = g.flatMap((v, j) => v > g[(j + M - 1) % M]! && v >= g[(j + 1) % M]! && v > 1 ? [j / M] : []);
    assert.equal(tops.length, n);
    tops.forEach((t, i) => assert.ok(Math.abs(t - i / n) < 2 / M, `firing ${i} at ${t}`));
  }
});

test('the turbo whistles at its blade-pass frequency: within hearing only as it spins up, and above hearing at full boost', () => {
  // 150,000 rpm and 12 blades at full boost: 30 kHz; the shaft at 0.15 of that with no boost; its speed as √boost
  assert.equal(TURBO_BLADE_PASS, 30000);
  assert.ok(Math.abs(turboWhistle(0.4, 0, 1).freq - 4500) < 1e-9 && Math.abs(turboWhistle(0.4, 1, 1).freq - 30000) < 1e-9);
  assert.ok(Math.abs(turboWhistle(0.4, 0.25, 1).freq - 30000 * Math.sqrt(0.0225 + 0.9775 * 0.25)) < 1e-9);
  assert.equal(turboWhistle(0.4, 1, 1).air, 0, 'not heard at full boost');
  assert.equal(turboWhistle(0.4, 0, 1).air, 0, 'nor with no boost');
  const spinning = turboWhistle(0.4, 0.08, 1);
  assert.ok(spinning.air > 0 && spinning.freq < 11000 && spinning.body === 0, `as it spins up, within hearing: ${spinning.freq} Hz`);
  assert.equal(turboWhistle(0.4, 0.08, 0).air, 0, 'in vacuum: nothing');
  // the car with the turbo, at full boost: silent
  const car = carIn(RALLY_CAR, EARTH, { rpm: 6000 }); car.boost = 1;
  assert.equal(voicesOf(car, EARTH).turbo.air, 0);
});

test('an electric car has no firing frequency: its motors whine at rpm/60 · pole pairs, and take power back with the throttle closed', () => {
  const pad = makePad('tarmac'), car = padCar(pad, ELECTRIC, EARTH), pp = MOTOR_SOUNDS[ELECTRIC.id]!.polePairs;
  launch(car, 20);
  for (let i = 0; i < 60; i++) carStep(car, { steer: 0, throttle: 1, brake: 0, analog: true }, 1 / 120, { aids: true, auto: true });
  let v = voicesOf(car, EARTH);
  assert.deepEqual([v.engine.cylinders, v.engine.fire, v.engine.cycle, v.engine.body, v.engine.air, v.turbo.air], [0, 0, 0, 0, 0, 0], 'no engine');
  assert.ok(car.rpm > 5000, 'the rear motor turns: ' + car.rpm);
  // the revs of each motor, from its axle as the wheels turn now (car.rpm is the rear motor's at the start of the last substep)
  const revs = (a: number, b: number, ratio: number): number => Math.abs((car.wheel[a]!.omega + car.wheel[b]!.omega) / 2 * ratio) * 60 / TAU;
  assert.ok(Math.abs(v.motors[1].whine - revs(2, 3, ELECTRIC.rear!.ratio) / 60 * pp) < 1e-9, 'the rear motor');
  assert.ok(Math.abs(v.motors[0].whine - revs(0, 1, ELECTRIC.front!.ratio) / 60 * pp) < 1e-9, 'the front motor');
  assert.ok(Math.abs(v.motors[1].whine / (car.rpm / 60 * pp) - 1) < 0.005, `the rear whine at ${v.motors[1].whine} Hz, at ${car.rpm} rpm`);
  assert.ok(v.motors[1].drive > 0.3 && v.motors[1].regen === 0 && v.motors[1].air > 0 && v.motors[1].body > 0);
  assert.ok(v.inverter.carrier === 8000 && Math.abs(v.inverter.spread - 2 * v.motors[1].whine) < 1e-9 && v.inverter.air > 0);
  // the throttle closed: the motors take power back, and still whine
  for (let i = 0; i < 60; i++) carStep(car, { steer: 0, throttle: 0, brake: 0, analog: true }, 1 / 120, { aids: true, auto: true });
  v = voicesOf(car, EARTH);
  assert.ok(v.motors[1].regen > 0 && v.motors[1].drive === 0 && v.motors[1].whine > 0 && v.inverter.air > 0, 'regeneration');
  // a motor too hot is held back as physics.ts holds it, and its current with it
  const cool = voicesOf(car, EARTH).motors[1], th = ELECTRIC.rear!.heat;
  car.motorTemp[1] = th.limit;
  assert.ok(Math.abs(voicesOf(car, EARTH).motors[1].regen - cool.regen * th.least) < 1e-12 && cool.regen > 0);
  // standing still, the motors are silent
  const still = voicesOf(carIn(ELECTRIC, EARTH, { v: 0, throttle: 0 }), EARTH);
  assert.deepEqual([still.motors[0].air, still.motors[1].air, still.inverter.air], [0, 0, 0]);
});

test('in air denser than Earth\'s the motors outside the car are no louder than on Earth, through a low-pass, down to MOTOR_SOFT; in no other', () => {
  const at = (env: Environment) => voicesOf(carIn(ELECTRIC, EARTH, { rpm: 0, throttle: 0.7 }), env), earth = at(EARTH), titan = at(TITAN);
  assert.ok(earth.motors[1].air > 0 && earth.motors[1].whine > 0); assert.ok(airOf(TITAN).level > 1.5, 'the air itself carries more');
  for (const i of [0, 1] as const) { assert.equal(titan.motors[i].air, earth.motors[i].air); assert.equal(titan.motors[i].body, earth.motors[i].body); assert.equal(titan.motors[i].whine, earth.motors[i].whine); }
  assert.equal(titan.inverter.air, earth.inverter.air); assert.equal(titan.air.motorTop, MOTOR_SOFT);
  for (const env of [EARTH, MARS, MOON, LHS_1140_B, underDome(TITAN)]) assert.equal(at(env).air.motorTop, MOTOR_OPEN, env.id);
  // a world of the driver's own with four times Titan's air is no softer than Titan: its motors are still heard
  const deep = at({ ...TITAN, airDensity: 4 * TITAN.airDensity }); assert.equal(deep.air.motorTop, MOTOR_SOFT); assert.equal(deep.motors[1].air, earth.motors[1].air);
  // in between it comes down, and never rises
  let last = MOTOR_OPEN; for (let l = 1; l < 2; l += 0.01) { const f = motorTop(l); assert.ok(f <= last && f >= MOTOR_SOFT); last = f; }
  // and what is heard outside the car is as soft
  assert.equal(heardOutside({ ...titan, impacts: [], calls: [] }, 6).air.motorTop, MOTOR_SOFT);
});

test('Mars takes the high frequencies: the absorption that Perseverance measured, over the two metres to the driver', () => {
  const mars = airOf(MARS), earth = airOf(EARTH), mid = (a: number, b: number): number => Math.sqrt(a * b);
  // Maurice et al. 2022: 0.21 ± 0.04, 0.34 ± 0.05 and 0.43 ± 0.05 Np/m in three bands; on Earth 0.01 at 8 kHz
  for (const [lo, hi, alpha, ci] of [[3e3, 6e3, 0.21, 0.04], [6e3, 11e3, 0.34, 0.05], [11e3, 15e3, 0.43, 0.05]] as const) {
    const a = absorption(mars, mid(lo, hi));
    assert.ok(Math.abs(a - alpha) <= ci, `${lo}-${hi} Hz: ${a} Np/m against ${alpha} ± ${ci}`);
  }
  assert.ok(Math.abs(absorption(earth, 8000) - 0.01) < 0.005, 'Earth at 8 kHz: ' + absorption(earth, 8000));
  assert.ok(Math.abs(classical(EARTH_AIR, EARTH.airDensity) / 1.84e-11 - 1) < 0.01, 'ISO 9613-1\'s classical absorption');
  // the relaxation of CO₂: half its plateau at 240 Hz
  assert.ok(Math.abs(absorption(mars, 240) - 0.1) < 0.002);
  // over the way to the driver
  assert.equal(AIR_PATH, 2);
  assert.ok(lossDb(mars, 8000, AIR_PATH) > 5 && lossDb(mars, 8000, AIR_PATH) - lossDb(mars, 1000, AIR_PATH) > 1.5, 'Mars: more of the highs');
  for (const env of [EARTH, TITAN, underDome(MARS)]) assert.ok(lossDb(airOf(env), 8000, AIR_PATH) < 0.3, env.id);
  const m = airFilter(mars);
  assert.ok(Math.abs(m.shelfDb + 0.2 * AIR_PATH * DB_PER_NEPER) < 1e-9 && Math.abs(m.shelfHz - 240) < 1e-9, 'the shelf: ' + m.shelfDb + ' dB at ' + m.shelfHz);
  assert.ok(m.cutoff > 9000 && m.cutoff < 12000, 'the low-pass: ' + m.cutoff);
  assert.ok(Math.abs(lossDb(mars, m.cutoff, AIR_PATH) + m.shelfDb - 3) < 0.01, 'the low-pass takes 3 dB more at its frequency');
  for (const env of [EARTH, TITAN, ...WORLDS.slice(1).map(underDome)]) {
    const f = airFilter(airOf(env));
    assert.ok(f.cutoff === 20000 && f.shelfDb > -0.05, `${env.id}: ${f.shelfDb} dB, ${f.cutoff} Hz`);
  }
  // and the mix carries it
  assert.deepEqual(voicesOf(carIn(ELECTRIC, MARS), MARS).air, { ...m, motorTop: MOTOR_OPEN });
});

test('the wind grows with the cube of the speed and with the density of the air, and goes against its speed of sound', () => {
  const earth = airOf(EARTH), titan = airOf(TITAN);
  assert.ok(Math.abs(windLevel(earth, 30) / windLevel(earth, 20) - 1.5 ** 3) < 1e-12);
  assert.ok(Math.abs(windLevel(airOf({ ...EARTH, airDensity: 2.4, oxygen: 2 * EARTH.oxygen }), 20) / windLevel(earth, 20) - 2) < 1e-12);
  assert.ok(Math.abs(windLevel(titan, 15) / windLevel(earth, 15) - 5.4 / 1.2 * earth.speed / titan.speed) < 1e-12, 'Titan: thicker, and sound slower');
  assert.ok(windLevel(airOf(MARS), 20) < windLevel(earth, 20) / 30 && windLevel(airOf(MOON), 50) === 0);
  // in the mix: through the air only, louder with the speed and the air
  const wind = (env: Environment, v: number) => voicesOf(carIn(ELECTRIC, env, { v }), env).wind;
  assert.ok(wind(EARTH, 10).air < wind(EARTH, 20).air && wind(EARTH, 20).air < wind(EARTH, 30).air && wind(TITAN, 20).air > wind(EARTH, 20).air);
  assert.ok(Math.abs(wind(EARTH, 30).air / wind(EARTH, 20).air - 1.5 ** 3) < 1e-12);
  assert.ok(wind(MARS, 20).air < wind(EARTH, 20).air / 30 && wind(MOON, 40).air === 0);
  for (const env of WORLDS) assert.equal(wind(env, 30).body, 0);
});

test('the wind is low, as in a cabin: its band is centred at 12 times the speed, between 80 and 1800 Hz', () => {
  const wind = (v: number) => voicesOf(carIn(ELECTRIC, EARTH, { v }), EARTH).wind;
  assert.equal(wind(25).freq, 300);
  assert.equal(wind(40).freq, 480);
  assert.equal(wind(2).freq, 80);
  assert.equal(wind(400).freq, 1800);
});

test('the tyres\' noise comes in sprays on gravel and not on tarmac; the wandering gain keeps the power, and moves as one pole at its frequency does', () => {
  const tyres = (surface: Surface, zone = 0) => voicesOf(carIn(RALLY_CAR, EARTH, { surface, zone, v: 25, slip: 1 }), EARTH);
  assert.equal(tyres('gravel').roar.spray, 1);
  assert.equal(tyres('gravel').grit.spray, 1);
  assert.equal(tyres('tarmac').roar.spray, 0);
  for (const surface of ['gravel', 'snow', 'tarmac'] as const) for (const zone of [0, 1, 2]) {
    const t = tyres(surface, zone);
    for (const b of [t.roar, t.grit]) assert.ok(b.spray >= 0 && b.spray <= 1, `${surface}, zone ${zone}: ${b.spray}`);
  }
  // a car off the ground makes no tyre noise, and its sprays are a number all the same
  const flying = carIn(RALLY_CAR, EARTH); for (const w of flying.wheel) w.contact = false;
  assert.equal(voicesOf(flying, EARTH).roar.spray, 0);
  // the gain, by a count that is the same in every run
  let seed = 12345;
  const random = (): number => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const rate = 8000, g = sprayGains(rate * 240, rate, random);
  let power = 0, sum = 0, sq = 0;
  const ln = Array.from(g, x => Math.log(x));
  for (let i = 0; i < g.length; i++) { power += g[i]! * g[i]!; sum += ln[i]!; sq += ln[i]! * ln[i]!; }
  const mean = sum / g.length, sd = Math.sqrt(sq / g.length - mean * mean);
  // the mean of exp(2σn − 2σ²) over a bell of unit variance is 1: the band is as loud on average as without sprays
  assert.ok(Math.abs(power / g.length - 1) < 0.05, 'mean square ' + power / g.length);
  // the level's spread is σ nepers, 20σ/ln 10 dB: 3.2 dB
  assert.ok(Math.abs(sd - SPRAY.sigma) < 0.01 && Math.abs(20 * sd / Math.LN10 - 3.2) < 0.1, 'spread ' + sd);
  assert.ok(Math.abs(mean + SPRAY.sigma * SPRAY.sigma) < 0.02, 'mean of the logarithm ' + mean);
  // a noise through one pole at f is like itself after a time t by exp(−2πft): by 1/e after 1/(2πf)
  const lag = Math.round(rate / (TAU * SPRAY.hz));
  let c = 0; for (let i = lag; i < ln.length; i++) c += (ln[i]! - mean) * (ln[i - lag]! - mean);
  assert.ok(Math.abs(c / (ln.length - lag) / (sd * sd) - Math.exp(-TAU * SPRAY.hz * lag / rate)) < 0.03, 'after ' + lag + ' samples: ' + c / (ln.length - lag) / (sd * sd));
});

test('cabin B keeps the rolling rumble low and the grit above the roll-off of wind and roar', () => {
  const at = (surface: Surface) => voicesOf(carIn(RALLY_CAR, EARTH, { surface, v: 21, slip: 0 }), EARTH);
  assert.ok(Math.abs(at('gravel').rumble.freq - 70) < 1e-10);
  assert.ok(Math.abs(at('tarmac').rumble.freq - 75) < 1e-10);
  assert.ok(Math.abs(at('gravel').grit.air - 0.062 * 0.5 * 21 / 25) < 1e-10);
  assert.equal(at('tarmac').grit.air, 0);
  for (const rate of [44100, 48000]) {
    const { feedforward: [b], feedback: [, a] } = onePole(ROAD_TOP, rate);
    const db = (hz: number) => 10 * Math.log10(b * b / (1 + 2 * a * Math.cos(TAU * hz / rate) + a * a));
    assert.ok(db(300) > -0.1);
    assert.ok(db(5400) < -6.5 && db(5400) > -7);
  }
});

test('rolling noise follows road speed and the load on each axle, with a spray only on loose ground', () => {
  const car = carIn(RALLY_CAR, EARTH, { surface: 'tarmac', v: 25 });
  const full = voicesOf(car, EARTH);
  assert.equal(full.roar.air, 0);
  assert.deepEqual(full.texture.map(b => [b.rate, b.freq]), [[1, 770], [1, 465]]);
  const changeDb = (gain: number, before: number) => 20 * Math.log10(gain / before);
  assert.ok(Math.abs(changeDb(full.texture[0].air, 0.052 * 0.34) + 6) < 1e-10);
  assert.ok(Math.abs(changeDb(full.texture[1].air, 0.052 * 0.46) + 6) < 1e-10);
  car.wheel[0].contact = false;
  car.wheel[2].load = car.wheel[3].load = 0;
  const [front, rear] = voicesOf(car, EARTH).texture;
  // Three contacts supply 3/4 of the rolling power, then the front axle has half its load.
  assert.ok(Math.abs(front.air - full.texture[0].air * Math.sqrt(3 / 4) / 2) < 1e-12);
  assert.equal(rear.air, 0);
  const slow = voicesOf(carIn(RALLY_CAR, EARTH, { surface: 'tarmac', v: 12.5 }), EARTH);
  assert.deepEqual(slow.texture.map(b => [b.rate, b.freq]), [[0.5, 385], [0.5, 232.5]]);
  const gravel = voicesOf(carIn(RALLY_CAR, EARTH, { v: 25 }), EARTH);
  assert.ok(Math.abs(changeDb(gravel.roar.air, 0.052 * 0.8 * 0.26) + 6) < 1e-10);
  assert.ok(voicesOf(car, MOON).texture.every(b => b.air === 0 && b.body === 0));
  assert.ok(voicesOf(carIn(RALLY_CAR, EARTH, { v: 0 }), EARTH).texture.every(b => b.air === 0));
});

test('a sliding tyre on tarmac shares its squeal with a narrow band, up to 52% of its power', () => {
  const car = carIn(RALLY_CAR, EARTH, { surface: 'tarmac', slip: 2, v: 25 });
  const w = car.wheel[0];
  const grip = car.tyre.grip[0];
  const slide = 25 * Math.hypot(1.2 * grip.kp, 1.6 * grip.tanAp);
  const amplitude = Math.min(1.5, Math.sqrt(slide / 5));
  const mix = voicesOf(car, EARTH);
  const power = mix.tread.reduce((sum, b) => sum + b.air ** 2, 0);
  assert.ok(Math.abs(power - 0.52 * (0.15 * amplitude) ** 2) < 1e-12);
  assert.ok(Math.abs(mix.squeal.air ** 2 - 0.48 * (0.15 * amplitude) ** 2) < 1e-12);
  assert.ok(Math.abs(mix.scrub.body - 0.128 * amplitude) < 1e-12);
  assert.ok(mix.tread.every(b => b.air > 0 && b.body === 0 && b.q === 24));
  assert.ok(voicesOf(car, MOON).tread.every(b => b.air === 0));
  const mild = carIn(RALLY_CAR, EARTH, { surface: 'tarmac', slip: 1 });
  assert.ok(voicesOf(mild, EARTH).tread.every(b => b.air === 0));
  w.contact = false;
  car.wheel[1].zone = 1;   // gravel verge
  const mixed = voicesOf(car, EARTH);
  assert.deepEqual(mixed.tread.map(b => b.air > 0), [false, false, true, true]);
  assert.ok(voicesOf(carIn(RALLY_CAR, EARTH, { slip: 2 }), EARTH).tread.every(b => b.air === 0));
});

test('the tyres and the wind lose their top in the cabin: a filter of one pole, all of the sound far below its frequency and half its power there', () => {
  const rate = 48000, { feedforward: [b], feedback: [one, a] } = onePole(CABIN_TOP, rate);
  assert.equal(one, 1);
  // the response of y = b x − a y′ at a frequency: |b / (1 + a e^(−iw))|²
  const power = (f: number): number => { const w = TAU * f / rate; return b * b / (1 + 2 * a * Math.cos(w) + a * a); };
  assert.ok(Math.abs(power(0) - 1) < 1e-12, 'at rest ' + power(0));
  assert.ok(Math.abs(10 * Math.log10(power(CABIN_TOP)) + 3) < 0.5, 'at its frequency ' + 10 * Math.log10(power(CABIN_TOP)) + ' dB');
  assert.ok(Math.abs(10 * Math.log10(power(200))) < 0.02 && power(12000) < power(CABIN_TOP));
});

test('one blow of the body is one impact however many events it comes as; a landing and a shift are heard', () => {
  const mixer = createMixer(), car = carIn(RALLY_CAR, EARTH);
  let mix = mixer.step(car, EARTH, 1 / 60, ROUGH);
  assert.deepEqual(mix.impacts.map(i => i.kind).sort(), ['hit', 'scrape', 'shift']);
  const hit = mix.impacts.find(i => i.kind === 'hit')!;
  assert.ok(Math.abs(hit.strength - 9.5 / 10) < 1e-12, 'the hardest of the hits: ' + hit.strength);
  assert.deepEqual(mixer.step(car, EARTH, REFRACTORY / 2, ROUGH).impacts, [], 'none again so soon');
  assert.equal(mixer.step(car, EARTH, REFRACTORY, ROUGH).impacts.length, 3, 'and again after a while');
  // a landing: in the air for half a second, falling at 6 m/s
  car.onGround = 0; car.air = 0.5; car.vel = [0, -6, -20];
  assert.deepEqual(mixer.step(car, EARTH, 1 / 60, []).impacts, [], 'still in the air');
  car.onGround = 4; car.air = 0; car.vel = [0, 0, -20];
  mix = mixer.step(car, EARTH, 1 / 60, []);
  assert.equal(mix.impacts.length, 1);
  assert.ok(mix.impacts[0]!.kind === 'land' && Math.abs(mix.impacts[0]!.strength - 5 / 7) < 1e-12 && mix.impacts[0]!.air > 0);
  // a hop of the wheels is not a landing
  car.onGround = 0; car.air = 0.1; car.vel = [0, -3, -20]; mixer.step(car, EARTH, 1 / 60, []);
  car.onGround = 4; car.air = 0;
  assert.deepEqual(mixer.step(car, EARTH, 1 / 60, []).impacts, []);
  // an electric car's drive selector clicks, quietly and only through the car
  const click = createMixer().step(carIn(ELECTRIC, EARTH), EARTH, 1 / 60, [{ type: 'shift' }]).impacts;
  assert.ok(click.length === 1 && click[0]!.kind === 'click' && click[0]!.air === 0 && click[0]!.body > 0);
  // a fence's post that breaks at 3.5 m/s, too slow to hurt the car or to be a hit, is heard as a hit at a quarter of
  // that (physics.ts: POST_HURT), a hit's strength being its speed over 10 m/s
  const post = createMixer().step(carIn(RALLY_CAR, EARTH), EARTH, 1 / 60, [{ type: 'broke', at: 0, v: 3.5 }]).impacts;
  assert.ok(post.length === 1 && post[0]!.kind === 'hit' && Math.abs(post[0]!.strength - 3.5 * 0.25 / 10) < 1e-12, JSON.stringify(post));
});

test('the co-driver\'s calls come in order, on every world', () => {
  for (const env of ALL_AIRS) {
    const mix = createMixer().step(carIn(ELECTRIC, env), env, 1 / 60, [note('three right'), { type: 'go' }, note('into hairpin left'), { type: 'split', index: 1, time: 30 }]);
    assert.deepEqual(mix.calls, ['three right', 'into hairpin left'], env.id);
  }
});

test('through races on every world, in every car that runs there, the mix is made of numbers, and nothing comes through no air', () => {
  const runs: [Vehicle, Environment][] = [...VEHICLES.map((v): [Vehicle, Environment] => [v, EARTH]), ...WORLDS.slice(1).map((w): [Vehicle, Environment] => [ELECTRIC, w]), [CLASSIC, underDome(MOON)]];
  for (const [base, env] of runs) {
    const race = createRace(ST, setUpFor(base, env.gravity), env, { aids: true, auto: true }), mixer = createMixer(), heard = new Set<string>();
    let calls = 0;
    for (let i = 0; i < 25 / STEP; i++) {
      raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, 1) : { steer: 0, throttle: 0.4, brake: 0 }, STEP);
      const mix = mixer.step(race.car, env, STEP, race.events);
      race.events.length = 0;
      for (const [at, x] of numbers(mix)) if (!Number.isFinite(x)) assert.fail(`${base.id} on ${env.id}, tick ${i}: ${at} is ${x}`);
      for (const [name, p] of sources(mix)) {
        assert.ok(p.body >= 0 && p.air >= 0, name);
        if (env.airDensity === 0) assert.equal(p.air, 0, `${name} on ${env.id}`);
        if (p.body + p.air > 0) heard.add(name.replace(/\[.*/, ''));
      }
      calls += mix.calls.length;
    }
    assert.ok(calls >= 1, `${base.id} on ${env.id}: the co-driver calls`);
    const own = base.powertrain === 'electric' ? 'motors' : 'engine';
    for (const name of [own, 'rumble', 'grit']) assert.ok(heard.has(name), `${base.id} on ${env.id}: ${name} is heard (${[...heard].join(' ')})`);
    if (env.airDensity > 0) assert.ok(heard.has('wind') && heard.has('roar'), `${base.id} on ${env.id}: the wind and the roar`);
  }
});

test('where the browser has no WebAudio and no speech, or they throw, there is no sound and no error', async () => {
  // sound.ts is the browser's side: it is loaded by its name, so that the Node typecheck does not follow it
  const { createSound } = await import(new URL('../src/audio/sound.ts', import.meta.url).href) as { createSound: (o?: object) => SoundLike };
  const errors: unknown[] = [], error = console.error;
  console.error = (...a: unknown[]) => { errors.push(a); };
  try {
    const car = carIn(RALLY_CAR, EARTH), throwing = () => { throw new Error('no audio here'); };
    const fakes: object[] = [{}, { context: null, speech: null }, { context: throwing }, { context: () => fakeContext(true) }, { speech: { speak: throwing, cancel: throwing, getVoices: throwing } }];
    for (const options of fakes) {
      const sound = createSound(options);
      sound.update(car, EARTH, 1 / 60, ROUGH);      // before start: nothing
      sound.start(); sound.start();
      for (let i = 0; i < 5; i++) sound.update(car, i % 2 ? MOON : EARTH, 1 / 60, ROUGH);
      sound.pause(true); sound.update(car, EARTH, 0, []); sound.pause(false);
      sound.mute(true); sound.mute(false); sound.reset();
      sound.update(car, EARTH, 1 / 60, ROUGH);
    }
  } finally { console.error = error; }
  assert.deepEqual(errors, []);
});

test('with WebAudio, every parameter it is given is a number, and pausing and muting reach the browser', async () => {
  const { createSound } = await import(new URL('../src/audio/sound.ts', import.meta.url).href) as { createSound: (o?: object) => SoundLike };
  const ctx = fakeContext(false), spoken: string[] = [];
  const speech = { speak: (u: { text: string }) => { spoken.push(u.text); }, cancel: () => { spoken.push('(cancel)'); }, getVoices: () => [] };
  const g = globalThis as { SpeechSynthesisUtterance?: unknown };
  g.SpeechSynthesisUtterance = class { text: string; constructor(text: string) { this.text = text; } };
  try {
    const sound = createSound({ context: () => ctx, speech });
    sound.start();
    for (const env of ALL_AIRS) for (const vehicle of VEHICLES) {
      sound.update(carIn(vehicle, env, { slip: 1.3 }), env, 1 / 60, [...ROUGH, note('four left'), note('over crest')]);
      ctx.time += 0.2;
    }
    assert.ok(ctx.log.length > 300, 'it plays: ' + ctx.log.length);
    // a browser with no filter of one pole plays all the same
    const plain = fakeContext(false) as { createIIRFilter?: unknown; log: unknown[] }, other = createSound({ context: () => plain, speech: null });
    delete plain.createIIRFilter;
    other.start(); other.update(carIn(RALLY_CAR, EARTH, { slip: 1.3 }), EARTH, 1 / 60, ROUGH);
    assert.ok(plain.log.length > 50, 'without it: ' + plain.log.length);
    for (const [what, value] of ctx.log) assert.ok(Number.isFinite(value), what + ' is ' + value);
    assert.ok(spoken.includes('six left, four left, over crest'), 'the calls of a frame are one breath: ' + spoken.join(' | '));
    sound.pause(true); sound.pause(false); sound.mute(true);
    assert.deepEqual(ctx.calls.filter(c => c === 'suspend' || c === 'resume'), ['resume', 'suspend', 'resume', 'resume']);
    assert.equal(ctx.master()?.at(-1), 0, 'muted');
    const before = spoken.length;
    sound.update(carIn(RALLY_CAR, EARTH), EARTH, 1 / 60, [note('six right')]);
    assert.equal(spoken.slice(before).filter(s => s !== '(cancel)').length, 0, 'muted, the co-driver says nothing');
  } finally { delete g.SpeechSynthesisUtterance; }
});

test('where the page gives the engine model\'s module and the browser runs worklets, a node of the model plays each engine; a new car gets a new node, and if the model fails the synth plays again', async () => {
  const { createSound } = await import(new URL('../src/audio/sound.ts', import.meta.url).href) as { createSound: (o?: object) => SoundLike & { ready(): Promise<boolean> } };
  const modules: string[] = [], nodes: FakeWorklet[] = [], outs: { exhaust?: { gain: { value: number } }; mounts?: { gain: { value: number } } } = {};
  class FakeWorklet {
    messages: unknown[] = []; disconnected = false; onprocessorerror: (() => void) | null = null;
    port = { postMessage: (m: unknown) => { this.messages.push(m); } };
    // `from`: the value a parameter had when it was first moved, which the node starts at
    parameters = new Map(['rpm', 'charge', 'burn'].map(n => [n, { value: 0, from: undefined as number | undefined, setTargetAtTime(v: number) { this.from ??= this.value; this.value = v; } }]));
    name: string; options: { numberOfInputs: number; outputChannelCount: number[]; processorOptions: { voice: unknown; gains: { air: number; body: number } } };
    constructor(_ctx: unknown, name: string, options: FakeWorklet['options']) { this.name = name; this.options = options; nodes.push(this); }
    connect(to: unknown) { return to; }
    disconnect() { this.disconnected = true; }
  }
  const base = fakeContext(false), ctx = Object.assign(base, {
    audioWorklet: { addModule: (url: string) => { modules.push(url); return Promise.resolve(); } },
    createChannelSplitter: () => ({ connect: (to: { gain: { value: number } }, channel: number) => { if (channel === 0) outs.exhaust = to; else outs.mounts = to; return to; }, disconnect: () => {} }),
  });
  const g = globalThis as { AudioWorkletNode?: unknown };
  g.AudioWorkletNode = FakeWorklet;
  try {
    const sound = createSound({ context: () => ctx, speech: null, engine: 'engine-worklet.js' });
    sound.start();
    assert.equal(await sound.ready(), true);
    assert.deepEqual(modules, ['engine-worklet.js']);
    sound.update(carIn(RALLY_CAR, EARTH, { rpm: 5000, throttle: 1 }), EARTH, 1 / 60, []);
    assert.equal(nodes.length, 1);
    const [first] = nodes, o = first!.options;
    assert.ok(o.numberOfInputs === 0 && o.outputChannelCount[0] === 2, 'no inputs, and the exhaust and the firing out');
    assert.equal(o.processorOptions.voice, ENGINE_VOICES['rally-car']);
    assert.ok(o.processorOptions.gains.air > 0 && o.processorOptions.gains.body > 0 && Number.isFinite(o.processorOptions.gains.air), 'the gains measured');
    assert.deepEqual(['rpm', 'charge', 'burn'].map(n => first!.parameters.get(n)!.value), [5000, 1, 1]);
    assert.deepEqual(['rpm', 'charge', 'burn'].map(n => first!.parameters.get(n)!.from), [5000, 1, 1], 'the node starts where the engine is');
    assert.ok(outs.exhaust!.gain.value > 0 && outs.mounts!.gain.value > 0, 'heard through the air and through the car');
    // the same car keeps its node; another car gets its own, and the first stops
    sound.update(carIn(RALLY_CAR, EARTH, { rpm: 6000 }), EARTH, 1 / 60, []);
    assert.equal(nodes.length, 1);
    const late = first!.onprocessorerror;
    sound.update(carIn(CLASSIC, EARTH, { rpm: 6000 }), EARTH, 1 / 60, []);
    assert.equal(nodes.length, 2);
    assert.ok(first!.disconnected && first!.messages.length === 1, 'the first node stops');
    // an error that the first node raises after it was retired leaves the second as it is
    assert.equal(first!.onprocessorerror, null);
    late?.();
    sound.update(carIn(CLASSIC, EARTH, { rpm: 6000 }), EARTH, 1 / 60, []);
    assert.ok(!nodes[1]!.disconnected && nodes.length === 2, 'the second node plays on');
    // the electric car has no engine: no node
    sound.update(carIn(ELECTRIC, EARTH), EARTH, 1 / 60, []);
    assert.ok(nodes[1]!.disconnected && nodes.length === 2);
    // a model that fails is dropped, and none is made again: the synth plays
    sound.update(carIn(FRONT_DRIVE, EARTH), EARTH, 1 / 60, []);
    assert.equal(nodes.length, 3);
    nodes[2]!.onprocessorerror?.();
    assert.ok(nodes[2]!.disconnected);
    sound.update(carIn(RALLY_CAR, EARTH), EARTH, 1 / 60, []);
    assert.equal(nodes.length, 3);
    for (const [what, value] of ctx.log) assert.ok(Number.isFinite(value), what + ' is ' + value);
    // once the model has failed, every gain of the synth is where it is in a sound that never had the model
    const failing = fakeContext(false), never = fakeContext(false);
    const a = createSound({ context: () => Object.assign(failing, { audioWorklet: ctx.audioWorklet, createChannelSplitter: ctx.createChannelSplitter }), speech: null, engine: 'engine-worklet.js' });
    const b = createSound({ context: () => never, speech: null, engine: null });
    a.start(); b.start();
    assert.equal(await a.ready(), true);
    const front = carIn(FRONT_DRIVE, EARTH, { rpm: 4000, throttle: 1 });
    a.update(front, EARTH, 1 / 60, []); b.update(front, EARTH, 1 / 60, []);
    const synth = never.gainValues(), silenced = failing.gainValues().slice(0, synth.length);
    assert.ok(synth.some((v, i) => v > 0 && silenced[i] === 0), 'while the model plays, the synth\'s engine is silent');
    nodes.at(-1)!.onprocessorerror?.();
    for (let i = 0; i < 3; i++) { a.update(front, EARTH, 1 / 60, []); b.update(front, EARTH, 1 / 60, []); }
    assert.deepEqual(failing.gainValues().slice(0, never.gainValues().length), never.gainValues());
    // a node that cannot be made: the synth plays, and the rest of the sound goes on
    const throwing = createSound({ context: () => Object.assign(fakeContext(false), { audioWorklet: ctx.audioWorklet, createChannelSplitter: ctx.createChannelSplitter }), speech: null, engine: 'engine-worklet.js' });
    g.AudioWorkletNode = class { constructor() { throw new Error('no processor of that name'); } };
    throwing.start();
    assert.equal(await throwing.ready(), true);
    const errors: unknown[] = [], error = console.error;
    console.error = (...a: unknown[]) => { errors.push(a); };
    try { for (let i = 0; i < 3; i++) throwing.update(carIn(RALLY_CAR, EARTH), EARTH, 1 / 60, ROUGH); } finally { console.error = error; }
    assert.deepEqual(errors, []);
    // where the page gives no module, or the browser has no worklets, the synth plays
    for (const [options, worklet] of [[{ engine: null }, FakeWorklet], [{ engine: 'engine-worklet.js' }, undefined]] as const) {
      g.AudioWorkletNode = worklet;
      const other = createSound({ context: () => Object.assign(fakeContext(false), { audioWorklet: ctx.audioWorklet }), speech: null, ...options });
      other.start();
      assert.equal(await other.ready(), false);
    }
  } finally { delete g.AudioWorkletNode; }
});

test('the co-driver keeps up: a call that waits behind another when a new one comes is dropped, with the one being said', async () => {
  const { createSound } = await import(new URL('../src/audio/sound.ts', import.meta.url).href) as { createSound: (o?: object) => SoundLike };
  // a voice that says one call at a time, and keeps the others waiting, as the browser's does
  const queue: string[] = [], said: string[] = [];
  const speech = {
    get pending() { return queue.length > 1; },
    speak: (u: { text: string }) => { queue.push(u.text); said.push(u.text); },
    cancel: () => { queue.length = 0; said.push('(cancel)'); },
    getVoices: () => [],
  };
  const done = (): void => { queue.shift(); };      // the call being said is over
  const g = globalThis as { SpeechSynthesisUtterance?: unknown };
  g.SpeechSynthesisUtterance = class { text: string; constructor(text: string) { this.text = text; } };
  try {
    const sound = createSound({ context: null, speech }), car = carIn(RALLY_CAR, EARTH);
    sound.start();
    const call = (text: string): void => sound.update(car, EARTH, 1 / 60, [note(text)]);
    // in time: each call is over before the next
    call('one'); done(); call('two'); done(); call('three');
    assert.deepEqual(said, ['one', 'two', 'three']);
    // behind: 'four' waits while 'three' is said, and 'five' comes
    call('four'); call('five');
    assert.deepEqual(said.slice(3), ['four', '(cancel)', 'five']);
    assert.deepEqual(queue, ['five']);
    // a voice that never finishes a call (no engine) still says every call, cancelling the ones before it
    call('six'); call('seven');
    assert.deepEqual(said.slice(6), ['six', '(cancel)', 'seven']);
  } finally { delete g.SpeechSynthesisUtterance; }
});

test('the co-driver at the driver\'s level, and the other sounds at theirs, lowered while a call is said and back when it ends', async () => {
  const { createSound, VOLUME } = await import(new URL('../src/audio/sound.ts', import.meta.url).href) as { createSound: (o?: object) => SoundLike; VOLUME: number };
  // a voice that starts each call at once and ends it when told; a call cancelled for a newer one ends after that starts
  type U = { text: string; volume: number; onstart?: () => void; onend?: () => void; onerror?: () => void };
  const said: U[] = [];
  const speech = { speak: (u: U) => { said.push(u); u.onstart?.(); }, cancel: () => {}, getVoices: () => [] };
  const g = globalThis as { SpeechSynthesisUtterance?: unknown };
  g.SpeechSynthesisUtterance = class { text: string; volume = 1; constructor(text: string) { this.text = text; } };
  try {
    const ctx = fakeContext(false), sound = createSound({ context: () => ctx, speech }), car = carIn(RALLY_CAR, EARTH);
    const level = (): number => ctx.master()!.at(-1)!;
    sound.start();
    sound.levels({ voice: 0.5, rest: 0.75, duck: 0.5 });
    assert.ok(Math.abs(level() - VOLUME * 0.75) < 1e-12, 'the rest at its level: ' + level());
    sound.update(car, EARTH, 1 / 60, [note('four left')]);
    assert.equal(said.at(-1)!.volume, 0.5, 'the co-driver at its level');
    assert.ok(Math.abs(level() - VOLUME * 0.75 * 0.5) < 1e-12, 'lowered by half while the call is said: ' + level());
    // a newer call: the older one's end, which comes after the newer one's start, does not raise the rest
    const older = said.at(-1)!;
    sound.update(car, EARTH, 1 / 60, [note('six right')]);
    older.onend?.();
    assert.ok(Math.abs(level() - VOLUME * 0.375) < 1e-12, 'still lowered for the newer call');
    said.at(-1)!.onend?.();
    assert.ok(Math.abs(level() - VOLUME * 0.75) < 1e-12, 'back when it ends');
    // a call whose end never comes lets the rest back up after LONGEST_CALL
    sound.update(car, EARTH, 1 / 60, [note('three left')]);
    for (let i = 0; i < 60 * 9; i++) sound.update(car, EARTH, 1 / 60, []);
    assert.ok(Math.abs(level() - VOLUME * 0.75) < 1e-12, 'back after the longest call');
    // the co-driver off: nothing is said, and the rest stays up
    const before = said.length;
    sound.levels({ voice: 0, rest: 1, duck: 0.75 });
    sound.update(car, EARTH, 1 / 60, [note('two right')]);
    assert.equal(said.length, before); assert.ok(Math.abs(level() - VOLUME) < 1e-12);
  } finally { delete g.SpeechSynthesisUtterance; }
});

interface SoundLike {
  start(): void; pause(on: boolean): void; mute(on: boolean): void; reset(): void;
  levels(l: { voice: number; rest: number; duck: number }): void;
  update(car: Car, env: Environment, dt: number, events: readonly RaceEvent[]): void;
}

/** A make-believe AudioContext that keeps what it is told: every value given to a parameter, and the calls to
 *  suspend and resume. With `broken`, it throws as soon as it is asked for a node. */
function fakeContext(broken: boolean) {
  const log: [string, number][] = [], calls: string[] = [], gains: number[][] = [];
  const param = (name: string, value = 0) => {
    const p = {
      value, name,
      setTargetAtTime: (v: number) => { log.push([name, v]); p.value = v; },
      setValueAtTime: (v: number) => { log.push([name, v]); },
      linearRampToValueAtTime: (v: number) => { log.push([name, v]); },
      exponentialRampToValueAtTime: (v: number) => { log.push([name, v]); if (!(v > 0)) throw new RangeError('an exponential ramp to ' + v); },
    };
    return p;
  };
  const node = (kind: string): Record<string, unknown> => {
    if (broken) throw new Error('no nodes');
    const n: Record<string, unknown> = {
      connect: (to: unknown) => to, disconnect: () => {}, start: () => {}, stop: () => {}, setPeriodicWave: () => {},
      playbackRate: param(kind + '.playbackRate', 1), gain: param(kind + '.gain'), frequency: param(kind + '.frequency'), Q: param(kind + '.Q'), threshold: param('threshold'),
      knee: param('knee'), ratio: param('ratio'), attack: param('attack'), release: param('release'), type: '', buffer: null, loop: false,
    };
    if (kind === 'gain') { const g: number[] = [], p = n.gain as { value: number; setTargetAtTime: (v: number) => void }; gains.push(g); p.setTargetAtTime = (v: number) => { log.push(['gain', v]); g.push(v); p.value = v; }; }
    return n;
  };
  return {
    log, calls, time: 0,
    get currentTime() { return this.time; },
    sampleRate: 48000, destination: {},
    /** The values given to the first gain made, which is the master's. */
    master: () => gains[0],
    /** The last value given to each gain, in the order they were made (0 for one never moved). */
    gainValues: () => gains.map(g => g.at(-1) ?? 0),
    createGain: () => node('gain'), createBiquadFilter: () => node('filter'), createOscillator: () => node('oscillator'),
    createIIRFilter: () => node('iir'),
    createBufferSource: () => node('source'), createDynamicsCompressor: () => node('compressor'),
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createPeriodicWave: () => ({}),
    suspend: () => { calls.push('suspend'); return Promise.resolve(); },
    resume: () => { calls.push('resume'); return Promise.resolve(); },
    close: () => { calls.push('close'); return Promise.resolve(); },
  };
}

test('anti-lag bangs: each bang the race says is heard at its strength, through the air but not in vacuum', () => {
  const pops = (env: Environment, strength: number) => {
    const m = createMixer(), c = carIn(RALLY_CAR, env, { throttle: 0 });
    return m.step(c, env, 1 / 60, [{ type: 'bang', strength }]).impacts.filter(i => i.kind === 'pop');
  };
  const one = pops(EARTH, 0.6);
  assert.equal(one.length, 1); assert.equal(one[0]!.strength, 0.6); assert.ok(one[0]!.air > 0 && one[0]!.body > 0);
  assert.ok(pops(MOON, 0.6).every(b => b.air === 0), 'in vacuum, nothing through the air');
  // none without a bang
  const m = createMixer(), c = carIn(RALLY_CAR, EARTH, { throttle: 0 });
  c.boost = 0.9;
  for (let k = 0; k < 60; k++) assert.ok(m.step(c, EARTH, 1 / 60, []).impacts.every(i => i.kind !== 'pop'));
});

test('a camera outside the car hears as a microphone there would: nothing through the car, the air by 1 / r, and in vacuum nothing', () => {
  /** Every pair of ways in a mix, wherever it is (the engine's model too), by where it is. */
  const ways = (x: unknown, at = 'mix'): [string, Paths][] => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>, here: [string, Paths][] = typeof o.body === 'number' && typeof o.air === 'number' ? [[at, o as unknown as Paths]] : [];
    return [...here, ...Object.entries(o).flatMap(([k, v]) => ways(v, at + '.' + k))];
  };
  for (const vehicle of [RALLY_CAR, ELECTRIC]) {
    const earth = createMixer().step(carIn(vehicle, EARTH, { slip: 1.4, throttle: 0.6 }), EARTH, 1 / 60, ROUGH);
    const driver = new Map(ways(earth));
    assert.ok(driver.size >= 18 && driver.has('mix.engine.model'), [...driver.keys()].join(' '));
    for (const [r, k] of [[OUTSIDE_AT, 1], [2, 1], [4 * OUTSIDE_AT, 0.25], [60, 0.1]] as const) {
      const out = heardOutside(earth, r), heard = ways(out);
      assert.equal(heard.length, driver.size, 'every source is there');
      for (const [at, p] of heard) {
        assert.equal(p.body, 0, at + ' through the car, which the camera does not touch');
        assert.ok(Math.abs(p.air - driver.get(at)!.air * k) <= 1e-15, `${at} at ${r} m: ${p.air}, the driver's ${driver.get(at)!.air} × ${k}`);
      }
      assert.deepEqual(out.calls, earth.calls, 'the co-driver is on the intercom');
      assert.deepEqual(out.air, earth.air);
    }
    assert.ok(ways(earth).some(([, p]) => p.body > 0) && ways(earth).some(([, p]) => p.air > 0), 'the driver hears both ways');
    // on the Moon a camera outside hears nothing at all, where the driver hears the car through it
    const moon = createMixer().step(carIn(vehicle, MOON, { slip: 1.4, throttle: 0.6 }), MOON, 1 / 60, ROUGH);
    assert.ok(ways(moon).some(([, p]) => p.body > 0), 'the driver on the Moon');
    for (const [at, p] of ways(heardOutside(moon, OUTSIDE_AT))) assert.ok(p.body === 0 && p.air === 0, at + ' on the Moon, outside');
  }
});

test('soft ground is heard by its soil, and snow colder than −10 °C squeaks (BC of docs/PLAN.md)', () => {
  const field = (soil: Soil, kind: GroundZone['kind'] = 'gravel'): GroundZone => ({ kind, rough: 0.05, heap: 0, soil });
  // every soil of land.ts has a sound of its own (a new soil fails here until it is given one)
  const soils = Object.values(land).filter((x): x is Soil => !!x && typeof x === 'object' && 'kphi' in x && 'phi' in x);
  assert.ok(soils.length >= 7, 'the soils: ' + soils.length);
  for (const s of soils) assert.ok(SOIL_KINDS.has(s), 'a soil with no sound');
  // a field is clods, not gravel's stones, though it is drawn as gravel; the moor and mud are mud; the Moon's is sand
  assert.equal(groundSound(FIELD_GROUND, 288), SOIL_SOUNDS.clods); assert.equal(groundSound(MOOR_GROUND, 288), SOIL_SOUNDS.mud);
  assert.equal(groundSound(field(land.MUD_SOIL), 288), SOIL_SOUNDS.mud); assert.equal(groundSound(field(land.LUNAR_SOIL), 330), SOIL_SOUNDS.sand);
  // ground with no soil as before, and snow over a soil is snow
  for (const z of [...GROUND.gravel, ...GROUND.tarmac]) assert.equal(groundSound(z, 288), GROUND_SOUNDS[z.kind]);
  assert.equal(groundSound(field(land.MARS_SOIL, 'snow'), 280), GROUND_SOUNDS.snow);
  // in the mix: on a field the grit is the clods' low thud, where on gravel it is the stones' 2.6 kHz
  const on = (zone: GroundZone): Mix['grit'] => { const c = carIn(RALLY_CAR, EARTH, { slip: 1.2 }); c.ground = [zone, zone, zone]; return voicesOf(c, EARTH).grit; };
  assert.ok(Math.abs(on(FIELD_GROUND).freq - SOIL_SOUNDS.clods.gritHz) < 1e-9 && Math.abs(on(GROUND.gravel[0]).freq - GROUND_SOUNDS.gravel.gritHz) < 1e-9);
  assert.ok(Math.abs(on(FIELD_GROUND).body / on(GROUND.gravel[0]).body - SOIL_SOUNDS.clods.grit / GROUND_SOUNDS.gravel.grit) < 1e-9, 'the grit by its share');
  // snow: as before at −10 °C and warmer (Earth's, at 15 °C of air, is at 0 °C), the squeak's at −20 °C and colder,
  // and half way between at −15 °C, by the smoothstep
  const snow = GROUND.snow[0];
  for (const k of [288, 273.15, 263.15]) assert.deepEqual(groundSound(snow, k), GROUND_SOUNDS.snow, k + ' K');
  for (const k of [253.15, 200, 94]) assert.ok(Math.abs(groundSound(snow, k).grit - SQUEAK.grit) < 1e-12 && Math.abs(groundSound(snow, k).gritHz - SQUEAK.gritHz) < 1e-9, k + ' K');
  const mid = groundSound(snow, 258.15);
  assert.ok(Math.abs(mid.grit - (GROUND_SOUNDS.snow.grit + SQUEAK.grit) / 2) < 1e-12 && Math.abs(mid.gritHz - (GROUND_SOUNDS.snow.gritHz + SQUEAK.gritHz) / 2) < 1e-9);
  assert.equal(mid.roar, GROUND_SOUNDS.snow.roar, 'only the crunch changes');
});
