// Heat: the brakes and the electric motors warm with the work they do, and the air and radiation cool them. Each
// answer here is worked out from the numbers of the part and of the world, on the flat pad (pad.ts), and each run is
// made with the substep of the game and with half of it.
//
// The laws are written out again here, not imported: a change to the model must change them on purpose.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRace } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { DOME_TEMPERATURE, EARTH, MARS, MOON, TITAN, WORLDS, inConditions, underDome, type Environment } from '../src/sim/environment.ts';
import { makeCar, type Car, type Input, type Options } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { CARS, ELECTRIC, RALLY_CAR, VEHICLES, setUpFor, withSkyPanel, type Thermal, type Vehicle } from '../src/sim/vehicle.ts';
import { DEG } from '../src/sim/util.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';
import { autopilot, fullState, runRace } from './support.ts';

const STEPS = [STEP / 4, STEP / 8] as const;      // the substep of the game, and half of it
const PAD = makePad('tarmac');
const RAW: Options = { aids: false, auto: false }, AIDED: Options = { aids: true, auto: false };
const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}% (it is ${((actual / expected - 1) * 100).toFixed(3)}% off)`);

// ---- the model's laws ----
const SIGMA = 5.670374419e-8;
/** Forced convection, as a share of what it is in air of 1.2 kg/m³ at 30 m/s. */
const flow = (rho: number, v: number): number => (rho * v / 36) ** 0.8;
/** Natural convection, as a share of what it is in air of 1.2 kg/m³ under 9.81 m/s². */
const rise = (rho: number, g: number): number => Math.sqrt(rho / 1.2) * (g / 9.81) ** 0.25;
const REDUCTION = 0.97;

/** The vehicle with parts that heat goes into as `brake` and `motor` say, and a tyre that grips as it is told. */
function heated<V extends Vehicle>(vehicle: V, brake: Partial<Thermal>, motor: Partial<Thermal> = {}, road: { kp?: number; rr?: number } = {}): V {
  const v = padVehicle(vehicle, 'tarmac', { road });
  Object.assign(v.brakeHeatF, brake); Object.assign(v.brakeHeatR, brake);
  if (v.powertrain === 'electric') for (const m of [v.front, v.rear]) if (m) Object.assign(m.heat, motor);
  return v;
}
/** In neutral, so that no engine brakes or drives the wheels. */
function neutral(c: Car): Car { c.gear = 0; return c; }

test('every part starts at the temperature of the world, and a dome keeps its air at 20 °C', () => {
  const st = generateStage(STAGES[0]!);
  for (const env of [...WORLDS, ...WORLDS.map(underDome)]) for (const v of VEHICLES) {
    const c = makeCar(st, v, env);
    assert.ok(c.wheel.every(w => w.brakeTemp === env.temperature) && c.motorTemp.every(t => t === env.temperature), `${v.id} on ${env.id}`);
  }
  assert.equal(underDome(EARTH), EARTH);
  for (const w of WORLDS.slice(1)) assert.equal(underDome(w).temperature, DOME_TEMPERATURE);
  assert.ok(WORLDS.every(w => w.temperature > 0) && TITAN.temperature < 100 && MOON.temperature > EARTH.temperature);
});

// ---- cooling ----

for (const env of [EARTH, { ...EARTH, id: 'Titan\'s air and gravity', airDensity: TITAN.airDensity, gravity: TITAN.gravity }]) test(`a hot brake on a car that stands cools in still air (${env.id}) as Newton's law says, by natural convection`, () => {
  const T0 = 700, seconds = 60;
  for (const h of STEPS) {
    const v = heated(RALLY_CAR, { eA: 0 }), c = padCar(PAD, v, env);
    c.hold = true;
    for (let i = 0; i < 1 / h; i++) step(c, NOTHING, RAW, h);      // at rest first
    for (const w of c.wheel) w.brakeTemp = T0;
    for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
    for (const w of c.wheel) {
      const th = w.front ? v.brakeHeatF : v.brakeHeatR, k = th.still * rise(env.airDensity, env.gravity) / th.cap;
      within(w.brakeTemp - env.temperature, (T0 - env.temperature) * Math.exp(-k * seconds), 1e-4, `${w.front ? 'front' : 'rear'}, step ${h}`);
    }
  }
});

test('the air that a moving car blows over a brake cools it in proportion to (density × speed) to the power 0.8', () => {
  const T0 = 700, seconds = 20;
  for (const h of STEPS) for (const speed of [10, 30]) for (const rho of [0.6, 1.2]) {
    const env: Environment = { ...EARTH, id: 'air of ' + rho, airDensity: rho };
    const v = heated({ ...RALLY_CAR, cdA: 0, clA: 0 }, { eA: 0 }, {}, { rr: 0 }), c = neutral(padCar(PAD, v, env));
    launch(c, speed);
    for (const w of c.wheel) w.brakeTemp = T0;
    for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
    within(c.speed, speed, 1e-3, 'the car rolls on at its speed');
    for (const w of c.wheel) {
      const th = w.front ? v.brakeHeatF : v.brakeHeatR, k = (th.hA * flow(rho, speed) + th.still * rise(rho, env.gravity)) / th.cap;
      within(w.brakeTemp - env.temperature, (T0 - env.temperature) * Math.exp(-k * seconds), 2e-4, `${speed} m/s in air of ${rho} kg/m³, step ${h}`);
    }
  }
});

test('in no air a hot brake cools by radiation alone: 1/T³ grows in proportion to the time', () => {
  // with surroundings at 3 K, as in the shade under a black sky
  const env: Environment = { name: 'a test', id: 'vacuum, 3 K', gravity: MOON.gravity, airDensity: 0, oxygen: 0, temperature: 3, land: EARTH.land }, T0 = 900, seconds = 300;
  for (const h of STEPS) {
    const v = heated(RALLY_CAR, {}), c = padCar(PAD, v, env);
    c.hold = true;
    for (const w of c.wheel) w.brakeTemp = T0;
    for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
    for (const w of c.wheel) {
      const th = w.front ? v.brakeHeatF : v.brakeHeatR;
      within(w.brakeTemp, (T0 ** -3 + 3 * th.eA * SIGMA * seconds / th.cap) ** (-1 / 3), 1e-4, `${w.front ? 'front' : 'rear'}, step ${h}`);
    }
  }
  // and in the Moon's own surroundings it comes to their temperature, and no lower
  const c = padCar(PAD, RALLY_CAR, MOON);
  c.hold = true;
  for (const w of c.wheel) w.brakeTemp = 200;
  for (let i = 0; i < 600 / STEP; i++) step(c, NOTHING, RAW, STEP);
  for (const w of c.wheel) assert.ok(w.brakeTemp > 200 && w.brakeTemp < MOON.temperature, 'a cold brake warms toward the Moon\'s surroundings: ' + w.brakeTemp);
});

// The motors' radiator: the air comes through it at the car's speed or, while a motor is warmer than RADIATOR_FAN_ON, at
// least at RADIATOR_FAN_AIR, which its fan blows; a holed one passes the share of it that is left. Their housings' still air
// and radiation are not the radiator's.
const RADIATOR_FAN_AIR = 10, RADIATOR_FAN_ON = 333;

/** The electric car on the pad in `env`, its radiator holed to `radiator`, its motors at T0 (the front's and the
 *  rear's, or both), after `seconds` at `speed` m/s (standing, held, at 0; rolling in neutral else, with nothing that
 *  slows it), with a substep of h. */
function motorsAfter(env: Environment, radiator: number, T0: number | [number, number], speed: number, seconds: number, h: number, motor: Partial<Thermal> = { eA: 0 }, panel = true, base: typeof ELECTRIC = ELECTRIC): { v: typeof ELECTRIC; c: Car } {
  const bare = heated({ ...base, cdA: 0, clA: 0 }, {}, motor, { rr: 0 }), v = panel ? withSkyPanel(bare, env) : bare, c = padCar(PAD, v, env);
  if (speed) { neutral(c); launch(c, speed); } else c.hold = true;
  c.parts.radiator = radiator; c.motorTemp = typeof T0 === 'number' ? [T0, T0] : [...T0];
  for (let i = 0; i < seconds / h; i++) step(c, NOTHING, RAW, h);
  if (speed) within(c.speed, speed, 1e-3, 'the car rolls on at its speed');
  return { v, c };
}

for (const env of [EARTH, { ...EARTH, id: 'Titan\'s air and gravity', airDensity: TITAN.airDensity, gravity: TITAN.gravity }]) test(`warm motors on a car that stands cool through the radiator by the air its fan blows, and a holed one passes its share of it (${env.id})`, () => {
  const T0 = 440, seconds = 60;
  for (const h of STEPS) for (const radiator of [0, 0.5, 0.98]) {
    const { v, c } = motorsAfter(env, radiator, T0, 0, seconds, h);
    [v.front!, v.rear!].forEach((m, i) => {
      const k = (m.heat.hA * flow(env.airDensity, RADIATOR_FAN_AIR) * (1 - radiator) + m.heat.still * rise(env.airDensity, env.gravity)) / m.heat.cap;
      assert.ok(c.motorTemp[i]! > RADIATOR_FAN_ON, 'the fan ran throughout');
      within(c.motorTemp[i]! - env.temperature, (T0 - env.temperature) * Math.exp(-k * seconds), 1e-4, `motor ${i}, radiator holed to ${radiator}, step ${h}`);
    });
  }
  // below RADIATOR_FAN_ON the fan stands, and the radiator passes no air: still air alone cools the motors, holed or not
  const still = (m: Thermal): number => m.still * rise(env.airDensity, env.gravity) / m.cap, fanned = (m: Thermal, radiator: number): number => (m.hA * flow(env.airDensity, RADIATOR_FAN_AIR) * (1 - radiator) + m.still * rise(env.airDensity, env.gravity)) / m.cap;
  for (const radiator of [0, 0.98]) {
    const T1 = RADIATOR_FAN_ON - 2, { v, c } = motorsAfter(env, radiator, T1, 0, seconds, STEPS[0]);
    [v.front!, v.rear!].forEach((m, i) => within(c.motorTemp[i]! - env.temperature, (T1 - env.temperature) * Math.exp(-still(m.heat) * seconds), 1e-4, `motor ${i} below the fan's temperature, radiator holed to ${radiator}`));
  }
  // just above it the fan runs, for 2 s
  {
    const T1 = RADIATOR_FAN_ON + 3, { v, c } = motorsAfter(env, 0, T1, 0, 2, STEPS[0]);
    [v.front!, v.rear!].forEach((m, i) => {
      assert.ok(c.motorTemp[i]! > RADIATOR_FAN_ON, 'still above it');
      within(c.motorTemp[i]! - env.temperature, (T1 - env.temperature) * Math.exp(-fanned(m.heat, 0) * 2), 1e-6, `motor ${i} just above the fan's temperature`);
    });
  }
  // one fan for both: either motor warm enough runs it, and it cools the other too
  for (const hot of [0, 1]) {
    const T: [number, number] = hot ? [300, T0] : [T0, 300], { v, c } = motorsAfter(env, 0.5, T, 0, 10, STEPS[0]);
    [v.front!, v.rear!].forEach((m, i) => within(c.motorTemp[i]! - env.temperature, (T[i]! - env.temperature) * Math.exp(-fanned(m.heat, 0.5) * 10), 1e-5, `motor ${i} with the ${hot ? 'rear' : 'front'} motor hot`));
  }
});

test('warm motors on a car that moves cool by the air of its speed through the radiator, or the fan\'s where that is more', () => {
  const T0 = 440, seconds = 20;
  for (const speed of [5, 20]) for (const rho of [0.6, 1.2]) for (const radiator of [0, 0.5]) {
    const env: Environment = { ...EARTH, id: 'air of ' + rho, airDensity: rho }, { v, c } = motorsAfter(env, radiator, T0, speed, seconds, STEPS[0]);
    [v.front!, v.rear!].forEach((m, i) => {
      const k = (m.heat.hA * flow(rho, Math.max(speed, RADIATOR_FAN_AIR)) * (1 - radiator) + m.heat.still * rise(rho, env.gravity)) / m.heat.cap;
      within(c.motorTemp[i]! - env.temperature, (T0 - env.temperature) * Math.exp(-k * seconds), 2e-4, `motor ${i} at ${speed} m/s in air of ${rho} kg/m³, radiator holed to ${radiator}`);
    });
  }
});

test('in no air the fan blows nothing: with the panel taken off, hot motors cool by their housings\' radiation alone, the radiator whole or holed', () => {
  const env: Environment = { name: 'a test', id: 'vacuum, 3 K', gravity: MOON.gravity, airDensity: 0, oxygen: 0, temperature: 3, land: EARTH.land }, T0 = 450, seconds = 300;
  for (const radiator of [0, 0.98]) {
    const { v, c } = motorsAfter(env, radiator, T0, 0, seconds, STEPS[0], {}, false);
    [v.front!, v.rear!].forEach((m, i) => within(c.motorTemp[i]!, (T0 ** -3 + 3 * m.heat.eA * SIGMA * seconds / m.heat.cap) ** (-1 / 3), 1e-4, `motor ${i}, radiator holed to ${radiator}`));
  }
});

// The panel that faces the sky (vehicle.ts: SKY_PANEL), written out again: an optical solar reflector's emittance and
// absorptance, sized to give off what a motor loses at half its power at 393 K by day on Mars (its sky at its air's
// 250 K, its star's 590 W/m² 51° up), fitted where the air is thinner than 0.12 kg/m³.
const PANEL_E = 0.8, PANEL_A = 0.08, MARS_DAY_GIVES = PANEL_E * SIGMA * (393 ** 4 - 250 ** 4) - PANEL_A * 590 * Math.sin(51 * DEG);
const panelArea = (m: { power: number; efficiency: number }): number => 0.5 * m.power * (1 / m.efficiency - 1) / MARS_DAY_GIVES;
/** The electric car with motors of a fifth of its power, about as it is set up for Mars, their heat as large: its panel
 *  is all that it asks. */
const fifth = (m: NonNullable<typeof ELECTRIC.front>): typeof m => ({ ...m, power: m.power / 5, heat: { ...m.heat, cap: m.heat.cap / 5, hA: m.heat.hA / 5, still: m.heat.still / 5, eA: m.heat.eA / 5 } });
const FIFTH: typeof ELECTRIC = { ...ELECTRIC, front: fifth(ELECTRIC.front!), rear: fifth(ELECTRIC.rear!) };

// It stands over the roof: 6 kg a square metre, 0.95 m over the centre of mass, at most 2.5 m² and 1.5 m wide.
const PANEL_KG = 6, PANEL_UP = 0.95, PANEL_MOST = 2.5, PANEL_WIDE = 1.5;

test('an electric car on a world whose air cannot carry its motors\' heat has a panel that faces the sky, as large as each motor\'s power asks, with its mass', () => {
  const st = generateStage(STAGES[0]!);
  for (const env of [...WORLDS, ...WORLDS.map(underDome), ...WORLDS.flatMap(w => (['low', 'night'] as const).map(hour => inConditions(w, { weather: 'clear', hour })))]) {
    const thin = env.airDensity < 0.12, v = withSkyPanel(FIFTH, env), c = makeCar(st, v, env);
    assert.equal(thin, env.id.startsWith('moon') && !env.id.endsWith('dome') || env.id.startsWith('mars') && !env.id.endsWith('dome'), env.id);
    assert.equal(withSkyPanel(RALLY_CAR, env), RALLY_CAR, 'a car with an engine has none');
    assert.deepEqual(makeCar(st, FIFTH, env).panel, [0, 0], 'nor a car that is not fitted with one');
    if (!thin) { assert.equal(v, FIFTH, env.id); assert.deepEqual(c.panel, [0, 0], env.id); continue; }
    const asked = [panelArea(FIFTH.front!), panelArea(FIFTH.rear!)], all = asked[0]! + asked[1]!;
    assert.ok(all < PANEL_MOST && all > 1, 'the panel is all that it asks: ' + all);
    asked.forEach((a, i) => within(c.panel[i]!, a, 1e-12, `${env.id}, motor ${i}`));
    // a square while it is narrower than the roof: its mass a plate's, above the centre of mass
    const w = Math.sqrt(all), m = PANEL_KG * all, I = FIFTH.I;
    within(v.skyPanel!.width, w, 1e-12, 'width'); within(v.skyPanel!.length, w, 1e-12, 'length');
    within(v.mass, FIFTH.mass + m, 1e-9, 'mass');
    within(v.I[0], I[0] + m * (w * w / 12 + PANEL_UP ** 2), 1e-9, 'pitch'); within(v.I[1], I[1] + m * w * w / 6, 1e-9, 'yaw'); within(v.I[2], I[2] + m * (w * w / 12 + PANEL_UP ** 2), 1e-9, 'roll');
    assert.equal(withSkyPanel(v, env), v, 'a car with a panel gets no second one');
  }
  // the electric car's whole power, as on Earth, asks for more than the roof carries: as much as it does, 1.5 m wide,
  // shared as asked, and the car cools by that
  const big = ELECTRIC, v = withSkyPanel(big, MARS), p = v.skyPanel!;
  const asked = [panelArea(big.front!), panelArea(big.rear!)], all = asked[0]! + asked[1]!;
  assert.ok(all > 3 * PANEL_MOST, 'asked ' + all);
  assert.deepEqual(makeCar(st, v, MARS).panel, [p.front, p.rear]);
  within(p.front + p.rear, PANEL_MOST, 1e-12, 'all of the roof'); within(p.front / p.rear, asked[0]! / asked[1]!, 1e-12, 'in the shares asked');
  within(p.width, PANEL_WIDE, 1e-12, 'as wide as the roof carries'); within(p.length, PANEL_MOST / PANEL_WIDE, 1e-12, 'and as long as that leaves');
  within(v.mass, big.mass + PANEL_KG * PANEL_MOST, 1e-9, 'its mass');
  within(v.I[1], big.I[1] + PANEL_KG * PANEL_MOST * (p.length ** 2 + PANEL_WIDE ** 2) / 12, 1e-9, 'yaw');
});

test('every electric car offered on the Moon and on Mars, set up for it or not, has a panel that faces the sky, and its rivals\' car too; under the domes and on the other worlds none', async () => {
  const { FIRST_CHOICE, resolve } = await import('../src/game/choice.ts');
  const { COURSES } = await import('../src/sim/stage.ts');
  const dome = COURSES.findIndex(d => d.dome && !d.world);
  assert.ok(dome >= 0, 'a course under a dome');
  let fitted = 0;
  for (const w of WORLDS) for (const stage of [0, dome]) for (const setUp of [true, false]) {
    for (const car of resolve({ ...FIRST_CHOICE, world: w.id, stage, setUp }).cars) {
      const r = resolve({ ...FIRST_CHOICE, world: w.id, stage, setUp, car: car.id }), wants = r.base.powertrain === 'electric' && r.env.airDensity < 0.12;
      if (r.base.id !== car.id) continue;
      for (const v of [r.vehicle, r.rivalCar]) assert.equal(v.powertrain === 'electric' && !!v.skyPanel, wants, `${car.id} on ${r.env.id}, ${setUp ? 'set up' : 'not set up'}`);
      if (wants) fitted++;
    }
  }
  assert.ok(fitted >= 8, 'the electric car, the fan car and the rover on each of the two worlds, set up or not: ' + fitted);
});

/** ∫ dT / (T⁴ − b⁴), for T > b: what falls by k t as a part at T gives off k (T⁴ − b⁴) / cap of its heat. */
const radiated = (T: number, b: number): number => Math.log((T - b) / (T + b)) / (4 * b ** 3) - Math.atan(T / b) / (2 * b ** 3);

for (const [world, hour] of [[MOON, 'day'], [MOON, 'low'], [MARS, 'day'], [MARS, 'night']] as const) test(`on ${world.name}${hour === 'day' ? ' by day' : hour === 'low' ? ' with the sun low' : ' at night'}, the panel gives off to the sky what it does not take in of the sky's and the star's light`, () => {
  // the motors' housings and radiator take nothing away here: the panel alone does
  const env = inConditions(world, { weather: 'clear', hour }), T0 = 440, seconds = 60, up = { day: Math.sin(51 * DEG), low: Math.sin(7 * DEG), night: 0 }[hour];
  const sky = world.airDensity > 0 ? env.temperature : 0, takes = PANEL_E * SIGMA * sky ** 4 + PANEL_A * world.star! * up, b = (takes / (PANEL_E * SIGMA)) ** 0.25;
  for (const h of STEPS) for (const radiator of [0, 0.98]) {
    const { v, c } = motorsAfter(env, radiator, T0, 0, seconds, h, { hA: 0, still: 0, eA: 0 }, true, FIFTH);
    [v.front!, v.rear!].forEach((m, i) => {
      const k = panelArea(m) * PANEL_E * SIGMA / m.heat.cap, T = c.motorTemp[i]!;
      assert.ok(T > RADIATOR_FAN_ON && T < T0 - 5, `it cooled and stayed above the loop's temperature: ${T}`);
      within(radiated(T, b) - radiated(T0, b), -k * seconds, 1e-4, `motor ${i}, the radiator holed to ${radiator}, step ${h}`);
    });
  }
  // the loop shuts below the temperature where the fan stops: the panel takes nothing more
  const { c } = motorsAfter(env, 0, RADIATOR_FAN_ON - 1, 0, seconds, STEPS[0], { hA: 0, still: 0, eA: 0 }, true, FIFTH);
  assert.deepEqual(c.motorTemp, [RADIATOR_FAN_ON - 1, RADIATOR_FAN_ON - 1]);
});

test('on the Moon and on Mars, standing, the electric car as it is set up for each gives half its current again within a minute and a half, and all of it within three', async () => {
  const { FIRST_CHOICE, resolve } = await import('../src/game/choice.ts');
  for (const world of ['moon', 'mars']) {
    const q = resolve({ ...FIRST_CHOICE, world, car: 'electric' }), v = q.vehicle as typeof ELECTRIC, c = padCar(PAD, v, q.env);
    c.hold = true; c.parts.radiator = 0.98; c.motorTemp = [v.front!.heat.limit, v.rear!.heat.limit];
    let t = 0, half = 0;
    const share = (): number => Math.min(...[v.front!, v.rear!].map((m, i) => 1 - (c.motorTemp[i]! - m.heat.hot) / (m.heat.limit - m.heat.hot)));
    while (share() < 1 && t < 600) { step(c, NOTHING, RAW, STEP); t += STEP; if (!half && share() >= 0.5) half = t; }
    assert.ok(half > 20 && half < 90 && t > half && t < 180, `${world}: half the current after ${half.toFixed(0)} s, all after ${t.toFixed(0)} s`);
  }
});

test('the cars made for one world have motors whose heat goes by their power, as the electric car\'s does on every world', () => {
  for (const v of CARS) {
    if (v.powertrain !== 'electric' || !v.home) continue;
    const pairs = [[v.front, ELECTRIC.front], [v.rear, ELECTRIC.rear]] as const;
    for (const [m, e] of pairs) {
      if (!m || !e) continue;
      const k = m.power / e.power;
      for (const key of ['cap', 'hA', 'still', 'eA'] as const) within(m.heat[key], e.heat[key] * k, 1e-12, `${v.id}: ${key}`);
      assert.deepEqual([m.heat.hot, m.heat.limit, m.heat.least], [e.heat.hot, e.heat.limit, e.heat.least]);
    }
  }
  assert.ok(CARS.filter(v => v.powertrain === 'electric' && v.home).length === 4);
});

test('motors too hot to drive come back to all their current on a car that stands on Earth within two minutes, and to half of it within one', () => {
  // as built, radiation and all: from the temperature at which they give nothing
  const th = ELECTRIC.rear!.heat, back = (share: number): number => {
    const { v, c } = motorsAfter(EARTH, 0, th.limit, 0, 0, STEP, {});
    let t = 0;
    while (Math.max(...[v.front!, v.rear!].map((m, i) => (c.motorTemp[i]! - m.heat.hot) / (m.heat.limit - m.heat.hot))) > 1 - share && t < 600) { step(c, NOTHING, RAW, STEP); t += STEP; }
    return t;
  };
  const half = back(0.5), all = back(1);
  assert.ok(half > 10 && half < 60 && all > half && all < 120, `half the current after ${half.toFixed(1)} s, all after ${all.toFixed(1)} s`);
});

// ---- the energy that goes into the parts ----

/** A car high in the air, where nothing touches its wheels, with no couplings between them, so that each wheel turns
 *  by itself: what turns a wheel and what brakes it is all there is. */
function flying<V extends Vehicle>(vehicle: V): { v: V; c: Car } {
  const env: Environment = { ...EARTH, id: 'no air', airDensity: 0, oxygen: 0 };
  const v = heated({ ...vehicle, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 0, diffRMax: 0 }, { hA: 0, still: 0, eA: 0 }, { hA: 0, still: 0, eA: 0 });
  const c = padCar(PAD, v, env);
  c.pos[1] += 200;
  return { v, c };
}

test('a wheel that spins in the air and is braked to a stop puts all its energy of turning into its brake', () => {
  for (const h of STEPS) {
    const { v, c } = flying(RALLY_CAR);
    neutral(c);
    c.wheel.forEach((w, i) => { w.omega = 40 + 10 * i; });
    const T = c.wheel.map(w => w.brakeTemp), turning = c.wheel.map(w => 0.5 * v.wheelI * w.omega * w.omega);
    for (let i = 0; i < 1 / h; i++) step(c, { steer: 0, throttle: 0, brake: 0.5, analog: true }, RAW, h);
    assert.ok(c.onGround === 0 && c.wheel.every(w => w.omega === 0), 'the wheels stopped in the air');
    c.wheel.forEach((w, i) => within((w.front ? v.brakeHeatF : v.brakeHeatR).cap * (w.brakeTemp - T[i]!), turning[i]!, 1e-9, `wheel ${i}, step ${h}`));
  }
});

/** The energy of motion of the car: the body's, and that of the wheels. */
function energy(c: Car): number {
  const v = c.vel, w = c.w, sp = c.spec, I = sp.I;
  const wr = w[0] * c.right[0] + w[1] * c.right[1] + w[2] * c.right[2], wu = w[0] * c.up[0] + w[1] * c.up[1] + w[2] * c.up[2], wb = -(w[0] * c.fwd[0] + w[1] * c.fwd[1] + w[2] * c.fwd[2]);
  return 0.5 * sp.mass * (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) + 0.5 * (I[0] * wr * wr + I[1] * wu * wu + I[2] * wb * wb)
    + c.wheel.reduce((sum, wh) => sum + 0.5 * sp.wheelI * wh.omega * wh.omega, 0);
}

test('what the brakes take from a car that stops on its wheels is heat in the brakes: its energy of motion, less what the air and the rolling took', () => {
  // A stiff tyre, whose slip takes less than 1% of the energy, and no couplings between the wheels, which would take some too.
  const brakeHeat = (c: Car, T: number[]): number => c.wheel.reduce((sum, w, i) => sum + (w.front ? c.spec.brakeHeatF : c.spec.brakeHeatR).cap * (w.brakeTemp - T[i]!), 0);
  for (const [rho, rr] of [[0, 0], [1.2, 0.013]] as const) for (const h of STEPS) {
    const env: Environment = { ...EARTH, id: 'air of ' + rho, airDensity: rho, oxygen: 0 }, pedal: Input = { steer: 0, throttle: 0, brake: 0.3, analog: true };
    const v = heated({ ...RALLY_CAR, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 0, diffRMax: 0 }, { hA: 0, still: 0, eA: 0 }, {}, { kp: 0.05, rr });
    const c = neutral(padCar(PAD, v, env));
    launch(c, 25);
    for (let i = 0; i < 0.5 / h; i++) step(c, NOTHING, RAW, h);
    const T = c.wheel.map(w => w.brakeTemp), e0 = energy(c);
    let lost = 0;      // to the air's drag and to the tyres' rolling resistance
    for (let i = 0; i < 12 / h && c.speed > 0.05; i++) {
      const a = c.speed, roll = c.wheel.reduce((sum, w) => sum + w.load, 0) * rr * Math.min(a, 1);
      step(c, pedal, RAW, h);
      const b = c.speed;
      lost += h * (0.5 * rho * v.cdA * (a * a * a + b * b * b) / 2 + roll * (a + b) / 2);
    }
    for (let i = 0; i < 2 / h; i++) step(c, pedal, RAW, h);      // stopped, and settled
    within(brakeHeat(c, T), e0 - energy(c) - lost, 0.01, `in air of ${rho} kg/m³ with rolling resistance ${rr}, step ${h}`);
  }
});

test('a motor turns the share of its power that its efficiency does not pass on into heat, driving and braking', () => {
  // in the air, the motors' work goes into the wheels and the rotors, which turn with them
  for (const h of STEPS) {
    const { v, c } = flying(ELECTRIC), m = v.front!, n = v.rear!;
    const motors = (): number => m.heat.cap * c.motorTemp[0] + n.heat.cap * c.motorTemp[1];
    const turning = (): number => c.wheel.reduce((sum, w) => { const r = w.front ? m : n; return sum + 0.5 * (v.wheelI + r.inertia * r.ratio * r.ratio / 2) * w.omega * w.omega; }, 0);
    // driving: the wheels get REDUCTION of what the shafts give, and the motors lose (1/efficiency - 1) of what they give
    let q0 = motors(), e0 = turning();
    for (let i = 0; i < 0.6 / h; i++) step(c, { steer: 0, throttle: 0.5, brake: 0, analog: true }, RAW, h);
    const gained = turning() - e0;
    assert.ok(c.onGround === 0 && gained > 1000, 'the wheels spun up in the air: ' + gained);
    within(motors() - q0, gained / REDUCTION * (1 / m.efficiency - 1), 2e-3, `driving, step ${h}`);
    // braking with the motors alone, once the pedal is up: they take REDUCTION of what the wheels give, and lose (1 - efficiency) of it
    for (let i = 0; i < 0.05 / h; i++) step(c, NOTHING, RAW, h);
    q0 = motors(); e0 = turning();
    for (let i = 0; i < 0.6 / h; i++) step(c, NOTHING, RAW, h);
    const given = e0 - turning();
    assert.ok(c.onGround === 0 && given > 0.1 * gained, 'the motors took back some of it: ' + given);
    within(motors() - q0, given / REDUCTION * (1 - m.efficiency), 2e-3, `braking, step ${h}`);
  }
});

// ---- what is not a part of the driving ----

test('the parts that heat goes into are what they are on any world: setUpFor leaves them as they are', () => {
  for (const v of VEHICLES) for (const env of WORLDS) {
    const s = setUpFor(v, env.gravity);
    assert.deepEqual([s.brakeHeatF, s.brakeHeatR], [v.brakeHeatF, v.brakeHeatR], `${v.id} on ${env.id}`);
    if (s.powertrain === 'electric' && v.powertrain === 'electric') for (const k of ['front', 'rear'] as const) assert.deepEqual([s[k]!.heat, s[k]!.efficiency], [v[k]!.heat, v[k]!.efficiency], `${v.id} on ${env.id}: ${k} motor`);
  }
});

/** The parts of a vehicle that heat goes into, by name, as records of numbers; and the motors, for their efficiency. */
const parts = (v: Vehicle): [string, Record<string, number>][] => {
  const list: [string, object][] = [['brakeHeatF', v.brakeHeatF], ['brakeHeatR', v.brakeHeatR]];
  if (v.powertrain === 'electric') list.push(['front', v.front!], ['front.heat', v.front!.heat], ['rear', v.rear!], ['rear.heat', v.rear!.heat]);
  return list.map(([name, o]) => [name, o as Record<string, number>]);
};
const LIMITS = ['hot', 'limit', 'least'];
const counted = (name: string, key: string): boolean => !((name === 'front' || name === 'rear') && key !== 'efficiency');
/** On the pad in Earth's air: full throttle, then hard on the brakes, then on again. What comes out: the temperatures
 *  at the end, or a digest of the whole car after every tick. */
function pull(vehicle: Vehicle, out: 'temperatures' | 'driving'): string {
  const c = padCar(PAD, vehicle, EARTH), h = createHash('sha256');
  const go = (n: number, input: Input): void => { for (let i = 0; i < n; i++) { step(c, input, AIDED, STEP); h.update(fullState(c)); } };
  go(360, { steer: 0, throttle: 1, brake: 0, analog: true }); go(90, { steer: 0, throttle: 0, brake: 1, analog: true }); go(240, { steer: 0, throttle: 1, brake: 0, analog: true });
  return out === 'driving' ? h.digest('hex') : JSON.stringify([...c.wheel.map(w => w.brakeTemp), ...c.motorTemp]);
}
/** The numbers of the parts that change nothing in `run` when each is changed alone: by 7%, and the efficiency by 1%. */
function unchanged(vehicle: Vehicle, run: (v: Vehicle) => string, which: (key: string) => boolean): string[] {
  const base = run(vehicle), dead: string[] = [];
  parts(vehicle).forEach(([name, part], p) => {
    for (const key of Object.keys(part)) {
      if (!counted(name, key) || !which(key)) continue;
      const v = structuredClone(vehicle), o = parts(v)[p]![1];
      o[key] = o[key]! * (key === 'efficiency' ? 0.99 : 1.07);
      if (run(v) === base) dead.push(name + '.' + key);
    }
  });
  return dead;
}
const allNames = (v: Vehicle): string[] => parts(v).flatMap(([name, part]) => Object.keys(part).filter(k => counted(name, k)).map(k => name + '.' + k));

test('below their limits the parts change the temperatures, and nothing else', () => {
  for (const vehicle of [RALLY_CAR, ELECTRIC]) {
    const warmth = (v: Vehicle): string => pull(v, 'temperatures'), temps: number[] = JSON.parse(warmth(vehicle));
    assert.ok(temps.slice(0, 4).every(t => t > EARTH.temperature + 1), vehicle.id + ': the brakes warmed: ' + temps.join(', '));
    assert.deepEqual(unchanged(vehicle, warmth, k => !LIMITS.includes(k)), [], vehicle.id + ': numbers that changed no temperature');
    assert.deepEqual(unchanged(vehicle, v => pull(v, 'driving'), () => true), allNames(vehicle), vehicle.id + ': every one of them leaves the driving as it was');
  }
});

test('once a part is hot, every number of it changes how the car drives', () => {
  // parts that do less from just above the air's temperature, and half as much 100 K (a motor 20 K) above it: they
  // are in that range for the whole run (a least of nothing would stay nothing when it is changed by 7%)
  for (const vehicle of [RALLY_CAR, ELECTRIC]) {
    const v = structuredClone(vehicle);
    for (const [name, part] of parts(v)) if (name !== 'front' && name !== 'rear') Object.assign(part, { hot: EARTH.temperature + 1, limit: EARTH.temperature + (name.startsWith('brake') ? 100 : 20), least: 0.5 });
    assert.notEqual(pull(v, 'driving'), pull(vehicle, 'driving'));
    assert.deepEqual(unchanged(v, x => pull(x, 'driving'), () => true), [], vehicle.id + ': numbers that changed nothing');
  }
});

// ---- what a hot part does ----

/** What a part does at temperature t, as a share of what it does cold. */
const share = (t: number, th: Thermal): number => t <= th.hot ? 1 : t >= th.limit ? th.least : 1 + (th.least - 1) * (t - th.hot) / (th.limit - th.hot);

test('hot pads fade: a car slows by the share of its brakes\' torque that their temperature leaves them', () => {
  // the gentle stop of the accuracy test, with brakes held at one temperature by a heat capacity too great to warm
  const stop = (t: number): { a: number; digest: string } => {
    const v = heated({ ...RALLY_CAR, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 0, diffRMax: 0 }, { cap: 1e12 }, {}, { rr: 0 });
    const c = neutral(padCar(PAD, v, { ...EARTH, airDensity: 0, oxygen: 0 })), h = createHash('sha256');
    for (const w of c.wheel) w.brakeTemp = t;
    launch(c, 20);
    let time = 0, t0 = NaN;
    for (let n = 0; n < 60 / STEP && c.speed > 8; n++) {
      const v0 = c.speed;
      step(c, { steer: 0, throttle: 0, brake: 0.3, analog: true }, RAW, STEP); time += STEP; h.update(fullState(c));
      if (v0 > 18 && c.speed <= 18) t0 = time - STEP * (18 - c.speed) / (v0 - c.speed);
      if (c.speed <= 8) time -= STEP * (8 - c.speed) / (v0 - c.speed);
    }
    return { a: 10 / (time - t0), digest: h.digest('hex') };
  };
  const th = RALLY_CAR.brakeHeatF, cold = stop(EARTH.temperature);
  assert.ok(th.hot > 900 && th.hot < th.limit && th.least > 0 && th.least < 1, 'the pads fade from ' + th.hot + ' K');
  assert.equal(stop(th.hot - 1).digest, cold.digest, 'below the temperature where they fade, they brake exactly as cold ones');
  for (const t of [th.hot + 40, (th.hot + th.limit) / 2, th.limit + 100]) {
    const expected = 2 * 0.3 * (RALLY_CAR.brakeF + RALLY_CAR.brakeR) * share(t, th) / (RALLY_CAR.R * (RALLY_CAR.mass + 4 * RALLY_CAR.wheelI / RALLY_CAR.R ** 2));
    within(stop(t).a, expected, 0.005, `at ${t} K`);
  }
  // the handbrake works the rear pads on the same discs: in the air it slows the rear wheels by the same share
  const pulled = (t: number): number[] => {
    const { v, c } = flying(RALLY_CAR);
    neutral(c);
    v.brakeHeatR.cap = 1e12;
    for (const w of c.wheel) { w.brakeTemp = t; w.omega = 200; }
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true, handbrake: true }, RAW, STEP);
    return c.wheel.slice(2).map(w => 200 - w.omega);
  };
  const thR = RALLY_CAR.brakeHeatR, held = pulled(EARTH.temperature);
  assert.ok(held.every(d => d > 1 && d < 200), 'cold, the handbrake slowed the rear wheels: ' + held.join(', '));
  for (const t of [thR.hot + 40, thR.limit + 100]) pulled(t).forEach((d, i) => within(d, held[i]! * share(t, thR), 1e-9, `the handbrake at ${t} K, rear wheel ${i}`));
});

test('a hot motor gets less current: in the air its wheels spin up by the share that its temperature leaves it', () => {
  const spin = (t: number): number[] => {
    const { v, c } = flying(ELECTRIC);
    for (const m of [v.front!, v.rear!]) m.heat.cap = 1e12;
    c.motorTemp[0] = c.motorTemp[1] = t;
    c.throttle = 1;      // fully open from the start: no regeneration, which fades with the speed and would not scale
    for (let i = 0; i < 0.1 / STEP; i++) step(c, { steer: 0, throttle: 1, brake: 0, analog: true }, RAW, STEP);
    return c.wheel.map(w => w.omega);
  };
  const th = ELECTRIC.front!.heat, cold = spin(EARTH.temperature);
  assert.ok(th.hot > 400 && th.limit <= 453 && th.least === 0, 'the windings are insulated to 180 °C');
  assert.ok(cold.every(w => w > 5), 'cold, the wheels spun up: ' + cold.join(', '));
  assert.deepEqual(spin(th.hot - 1), cold, 'below the temperature where it is held back, exactly as cold');
  for (const t of [th.hot + 10, th.hot + 20, th.limit, th.limit + 30]) spin(t).forEach((w, i) => within(w, cold[i]! * share(t, th), 1e-9, `at ${t} K, wheel ${i}`));
  // and it takes back less: wheels that spin at 30 rad/s slow by regeneration alone, by that share
  const slowed = (t: number): number[] => {
    const { v, c } = flying(ELECTRIC);
    for (const m of [v.front!, v.rear!]) m.heat.cap = 1e12;
    c.motorTemp[0] = c.motorTemp[1] = t;
    for (const w of c.wheel) w.omega = 30;
    for (let i = 0; i < 0.05 / STEP; i++) step(c, NOTHING, RAW, STEP);
    return c.wheel.map(w => 30 - w.omega);
  };
  const taken = slowed(EARTH.temperature);
  assert.ok(taken.every(d => d > 0.5), 'cold, regeneration slowed the wheels: ' + taken.join(', '));
  assert.deepEqual(slowed(th.hot - 1), taken);
  for (const t of [th.hot + 10, th.limit]) slowed(t).forEach((d, i) => within(d, taken[i]! * share(t, th), 1e-6, `regeneration at ${t} K, wheel ${i}`));
});

test('on Earth the autopilot\'s brakes stay far below where they fade, on the stage that heats them most', () => {
  const st = generateStage(STAGES[2]!), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true });
  let hottest = 0;
  const drive = autopilot(0.9);
  runRace(race, r => { hottest = Math.max(hottest, ...r.car.wheel.map(w => w.brakeTemp)); return drive(r); });
  assert.ok(race.result && hottest > EARTH.temperature + 150 && hottest < RALLY_CAR.brakeHeatF.hot - 250, `ridge-road: the brakes peaked at ${(hottest - 273.15).toFixed(0)} °C`);
});

test('the page reads the heat: the hottest brake and motor in °C, and a warning only when heat takes from them', async () => {
  const { heatOf, heatWarning } = await import('../src/ui/heat.ts');
  const { makeCar } = await import('../src/sim/physics.ts');
  const { STAGES } = await import('../src/sim/stage.ts');
  const { generateStage } = await import('../src/sim/world.ts');
  const { EARTH } = await import('../src/sim/environment.ts');
  const { RALLY_CAR, ELECTRIC } = await import('../src/sim/vehicle.ts');
  const st = generateStage(STAGES[0]!);
  const gas = makeCar(st, RALLY_CAR, EARTH), ev = makeCar(st, ELECTRIC, EARTH);
  assert.equal(heatOf(gas).motor, null);
  assert.ok(Math.abs(heatOf(ev).brake - 14.85) < 1e-9 && Math.abs(heatOf(ev).motor! - 14.85) < 1e-9);
  assert.equal(heatWarning(ev), '');
  ev.wheel[2].brakeTemp = RALLY_CAR.brakeHeatR.hot - 1; assert.equal(heatWarning(ev), '');
  ev.wheel[2].brakeTemp = ELECTRIC.brakeHeatR.hot + 1; assert.match(heatWarning(ev), /brakes are fading/);
  ev.wheel[2].brakeTemp = 300; ev.motorTemp[1] = ELECTRIC.rear!.heat.hot + 1; assert.match(heatWarning(ev), /motors are held back/);
  // the tyres: the reference's car has no tyre heat; the others' start cold, at the air's temperature
  assert.equal(heatOf(gas).tyres, null);
  ev.motorTemp[1] = 300;
  assert.deepEqual(heatOf(ev).tyres!.map(t => +t.toFixed(2)), [14.85, 14.85]); assert.ok(heatOf(ev).tyreCold && !heatOf(ev).tyreHot);
  assert.equal(heatWarning(ev), '', 'cold tyres are shown, not warned of');
  for (const w of ev.wheel) w.tyreTemp = ev.tyreBase + ev.tyreWindow!.warm;
  assert.ok(!heatOf(ev).tyreCold);
  ev.wheel[0].tyreTemp = ev.tyreBase + ev.tyreWindow!.hot + 1; assert.ok(heatOf(ev).tyreHot); assert.match(heatWarning(ev), /tyres are too hot/);
  // the battery: its share, and a warning when it is low
  assert.equal(heatOf(gas).charge, null);
  assert.equal(heatOf(ev).charge, ELECTRIC.battery!.start);
  ev.charge = ELECTRIC.battery!.capacity * ELECTRIC.battery!.low / 2; assert.match(heatWarning(ev), /battery is low/);
});
