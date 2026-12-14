// The weather and the hour (sim/environment.ts: inConditions, notOffered; stage.ts: WET, wetShares): in the rain a
// tyre grips its wet share of what it grips dry, the pace counts on that, and a clear day is the world as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, HOURS, LHS_1140_B, MARS, MOON, TITAN, WEATHERS, WORLDS, inConditions, notOffered, offered, ownWorld, underDome, type Environment } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { makeCar, type Car } from '../src/sim/physics.ts';
import { DS, GROUND, MOUNTAIN_STAGES, STAGES, WET, underfoot, type PatchMap, type Underfoot } from '../src/sim/stage.ts';
import { RALLY_CAR, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
const RAIN = { weather: 'rain', hour: 'day' } as const;

test('a world in some weather and at some hour has its own id; a clear day is the world itself', () => {
  assert.equal(inConditions(EARTH, { weather: 'clear', hour: 'day' }), EARTH);
  assert.equal(inConditions(EARTH, RAIN).id, 'earth-rain');
  assert.equal(inConditions(EARTH, { weather: 'fog', hour: 'night' }).id, 'earth-fog-night');
  assert.equal(inConditions(EARTH, { weather: 'clear', hour: 'low' }).id, 'earth-low');
  const wet = inConditions(EARTH, RAIN);
  assert.equal(wet.gravity, EARTH.gravity); assert.equal(wet.temperature, EARTH.temperature); assert.deepEqual(wet.conditions, RAIN);
  // the weather on Earth's open courses only, and no rain on snow
  assert.equal(notOffered(EARTH, 'gravel', false, 'rain', 'night'), '');
  assert.match(notOffered(EARTH, 'snow', false, 'rain', 'day'), /snow stages/);
  assert.equal(notOffered(EARTH, 'snow', false, 'fog', 'low'), '');
  assert.match(notOffered(MOON, 'gravel', false, 'rain', 'day'), /Earth's alone/); assert.match(notOffered(MARS, 'gravel', false, 'fog', 'night'), /Earth's alone/);
  assert.match(notOffered(EARTH, 'tarmac', true, 'fog', 'day'), /dome/);
  // a storm of dust on Mars, on every surface and at every hour; nowhere else, and not under a dome
  assert.match(notOffered(TITAN, 'gravel', false, 'dust', 'day'), /thin/);
  for (const w of [MARS]) for (const surface of ['gravel', 'snow', 'tarmac']) for (const h of HOURS) assert.equal(notOffered(w, surface, false, 'dust', h), '', `${w.id} ${surface} ${h}`);
  assert.equal(inConditions(MARS, { weather: 'dust', hour: 'low' }).id, 'mars-dust-low');
  assert.match(notOffered(MOON, 'gravel', false, 'dust', 'day'), /no|none/); assert.match(notOffered(EARTH, 'gravel', false, 'dust', 'day'), /deserts/);
  assert.match(notOffered(LHS_1140_B, 'gravel', false, 'dust', 'day'), /snow and ice/); assert.match(notOffered(MARS, 'tarmac', true, 'dust', 'day'), /dome/);
  assert.equal(notOffered(ownWorld(MARS, 5, MARS.airDensity), 'gravel', false, 'dust', 'day'), 'A world of your own has clear weather.');
  assert.equal(notOffered(ownWorld(EARTH, 5, EARTH.airDensity), 'gravel', false, 'dust', 'day'), notOffered(ownWorld(EARTH, 5, EARTH.airDensity), 'gravel', false, 'rain', 'day'));
  assert.equal(notOffered(MOON, 'gravel', true, 'clear', 'day'), '');
  assert.equal(underDome(MOON).conditions, undefined);
});

test('the hours are every world\'s that turns under its star, each with its temperature; not under a dome', () => {
  for (const w of [EARTH, MOON, MARS, TITAN]) for (const surface of ['gravel', 'snow', 'tarmac']) for (const h of HOURS) {
    assert.equal(notOffered(w, surface, false, 'clear', h), '', `${w.id} ${h}`);
    assert.match(notOffered(w, surface, true, 'clear', h), h === 'day' ? /^$/ : /dome/);
  }
  // LHS 1140 b keeps one face to its star
  assert.equal(LHS_1140_B.hours, undefined);
  assert.match(notOffered(LHS_1140_B, 'gravel', false, 'clear', 'night'), /one hour/); assert.match(notOffered(LHS_1140_B, 'gravel', false, 'clear', 'low'), /one hour/);
  assert.match(notOffered(LHS_1140_B, 'gravel', false, 'rain', 'day'), /Earth's alone/); assert.equal(notOffered(LHS_1140_B, 'gravel', false, 'clear', 'day'), '');
  // the temperature is the hour's: the day's is the world's, no hour is warmer than it, and a night is no warmer than a morning
  for (const w of WORLDS) {
    assert.equal(inConditions(w, { weather: 'clear', hour: 'day' }).temperature, w.temperature);
    if (!w.hours) continue;
    const low = inConditions(w, { weather: 'clear', hour: 'low' }), night = inConditions(w, { weather: 'clear', hour: 'night' });
    assert.equal(low.id, w.id + '-low'); assert.equal(night.id, w.id + '-night');
    assert.equal(low.temperature, w.hours.low); assert.equal(night.temperature, w.hours.night);
    assert.ok(w.temperature >= low.temperature && low.temperature >= night.temperature && night.temperature > 50, w.id);
    assert.equal(night.gravity, w.gravity); assert.equal(night.airDensity, w.airDensity); assert.equal(night.land, w.land);
  }
  assert.deepEqual([EARTH.hours, MOON.hours, MARS.hours, TITAN.hours], [{ low: 283, night: 278 }, { low: 194, night: 80 }, { low: 210, night: 203 }, { low: 94, night: 94 }]);
  // the Moon's: what a part sees, half the ground and half the sky, with the ground at 95 K at night and where the low sun holds it
  assert.ok(Math.abs(MOON.hours!.night - 95 * 0.5 ** 0.25) < 0.5); assert.ok(Math.abs(MOON.hours!.low - 390 * Math.sin(7 * Math.PI / 180) ** 0.25 * 0.5 ** 0.25) < 0.5);
  // rain and fog leave the temperature
  for (const weather of WEATHERS) assert.equal(inConditions(EARTH, { weather, hour: 'night' }).temperature, 278);
  assert.equal(inConditions(EARTH, { weather: 'fog', hour: 'day' }).temperature, 288);
  assert.equal(underDome(inConditions(MOON, { weather: 'clear', hour: 'night' })).temperature, 293);
});

test('of what is asked for, a course offers each by itself: a night stays a night where it cannot rain', () => {
  const ask = { weather: 'rain', hour: 'night' } as const;
  assert.deepEqual(offered(EARTH, 'gravel', false, ask), ask);
  assert.deepEqual(offered(EARTH, 'snow', false, ask), { weather: 'clear', hour: 'night' });
  assert.deepEqual(offered(MOON, 'gravel', false, ask), { weather: 'clear', hour: 'night' });
  assert.deepEqual(offered(LHS_1140_B, 'gravel', false, ask), { weather: 'clear', hour: 'day' });
  assert.deepEqual(offered(EARTH, 'gravel', true, ask), { weather: 'clear', hour: 'day' });
  assert.deepEqual(offered(MARS, 'tarmac', false, { weather: 'fog', hour: 'low' }), { weather: 'clear', hour: 'low' });
  assert.deepEqual(offered(MARS, 'gravel', false, { weather: 'dust', hour: 'night' }), { weather: 'dust', hour: 'night' });
  assert.deepEqual(offered(MOON, 'gravel', false, { weather: 'dust', hour: 'night' }), { weather: 'clear', hour: 'night' });
});

test('dry, the car\'s tyres are the vehicle\'s own and every zone keeps all of its grip', () => {
  // (NORTH CUT as it was, forest all along: since 2026-12-15 its fields and moor add zones of their own, AX)
  const st = generateStage({ ...STAGES[0]!, zones: [{ at: 0, kind: 'forest' }] }), c = makeCar(st, RALLY_CAR, EARTH);
  assert.equal(c.tyre, RALLY_CAR.tyres.gravel); assert.deepEqual(c.wet, [1, 1, 1]);
  const f = makeCar(st, RALLY_CAR, inConditions(EARTH, { weather: 'fog', hour: 'night' }));
  assert.equal(f.tyre, RALLY_CAR.tyres.gravel, 'fog leaves the road dry');
  // a storm of dust is the light only: the car and the pace are a clear day's
  const dusty = inConditions(MARS, { weather: 'dust', hour: 'day' }), d = makeCar(st, RALLY_CAR, dusty), m = makeCar(st, RALLY_CAR, MARS);
  assert.equal(d.tyre, m.tyre); assert.deepEqual(d.wet, [1, 1, 1]); assert.equal(dusty.temperature, MARS.temperature);
  assert.deepEqual(buildPace(st, RALLY_CAR, dusty), buildPace(st, RALLY_CAR, MARS));
  const r = makeCar(st, RALLY_CAR, inConditions(EARTH, RAIN));
  assert.deepEqual(r.wet, [WET.gravel, WET.gravel, WET.grass]);
  r.tyre.grip.forEach((g, i) => assert.equal(g!.mu, RALLY_CAR.tyres.gravel.grip[i]!.mu * r.wet[i]!));
  // on a sealed road the road's zone is tarmac's, the wettest share
  const t = makeCar(generateStage(STAGES[2]!), RALLY_CAR, inConditions(EARTH, RAIN));
  assert.equal(t.wet[0], WET.tarmac);
  assert.equal(t.tyre.grip[0].mu, RALLY_CAR.tyres.tarmac.grip[0].mu * 0.65);
});

/** How much speed a car on locked wheels loses in a second on the pad, m/s, and the wet share of the zone it stands in
 *  (the pad's car stands off its road, far from it: on its land, grass, with the road's tyre grip; test/pad.ts). */
function lockedStop(surface: 'tarmac' | 'gravel', env: Environment): [number, number] {
  const v: Vehicle = padVehicle({ ...RALLY_CAR, spinAxis: [-1, 0, 0] }, surface, { road: { rr: 0 } });
  const c: Car = padCar(makePad(surface), v, env);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  c.hold = false; launch(c, 20); c.gear = 0;
  for (const w of c.wheel) w.omega = 0;
  for (let i = 0; i < 0.3 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  const v0 = c.speed;
  for (let i = 0; i < 1 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  assert.ok(c.speed > 1, 'still sliding');
  assert.ok(c.wheel.every(w => w.zone === c.wheel[0].zone && w.slip > 4), 'every wheel on one ground, sliding');
  return [v0 - c.speed, c.wet[c.wheel[0].zone]!];
}

test('in the rain a car on locked wheels slows by the wet share of its dry grip', () => {
  const airless: Environment = { ...EARTH, id: 'no air', airDensity: 0 };
  for (const surface of ['tarmac', 'gravel'] as const) {
    const [dry] = lockedStop(surface, airless), [wet, share] = lockedStop(surface, inConditions(airless, RAIN));
    assert.equal(share, WET.grass);
    assert.ok(Math.abs(wet / dry / share - 1) < 0.01, `${surface}: ${(wet / dry).toFixed(4)} against ${share}`);
  }
});

test('the pace in the rain takes each corner slower by the square root of the wet share', () => {
  for (const def of [STAGES[0]!, STAGES[2]!]) {
    const st = generateStage(def), dry = buildPace(st, RALLY_CAR, EARTH), wet = buildPace(st, RALLY_CAR, inConditions(EARTH, RAIN));
    // the slowest corner, away from the start, where the pace starts from rest
    const from = Math.round(st.startS / DS) + 100;
    let i = from;
    for (let k = from; k < st.n; k++) if (dry.vref[k]! < dry.vref[i]!) i = k;
    const share = WET[GROUND[def.surface][0].kind];
    assert.ok(Math.abs(wet.vref[i]! / dry.vref[i]! / Math.sqrt(share) - 1) < 1e-5, `${def.id}: the slowest corner ${(wet.vref[i]! / dry.vref[i]!).toFixed(5)} against ${Math.sqrt(share).toFixed(5)}`);
    assert.ok(wet.refTime > dry.refTime * 1.05, `${def.id}: the pace ${wet.refTime.toFixed(1)} s against ${dry.refTime.toFixed(1)} s`);
  }
});

test('in the rain a damp shade takes no more grip than the rain has taken already', () => {
  const n = 4, zero = new Float32Array(n), shade = new Float32Array(n).fill(1);
  const p: PatchMap = { line: zero, ice: zero, mud: zero, shade, loose: 0, damp: 0.15, ruts: 0 }, out = {} as Underfoot;
  assert.equal(underfoot(p, 1, 0, 0, 0, 1, 1, out).grip, 0.85);
  assert.equal(underfoot(p, 1, 0, 0, 0, 0.65, 1, out, 0.65).grip, 1, 'wet tarmac: the shade adds nothing');
  assert.ok(Math.abs(underfoot(p, 1, 0, 0, 0, 0.9, 1, out, 0.9).grip - 0.85 / 0.9) < 1e-12, 'a light wet share: the shade takes the rest');
});

test('the autopilot drives the mountain stage in the rain, over its ice, with no reset and no damage, slower than dry', () => {
  const st = generateStage(MOUNTAIN_STAGES[0]!);
  const run = (env: Environment): number => {
    const race = createRace(st, RALLY_CAR, env, { aids: true, auto: true }), drive = autopilot(0.9);
    let resets = 0;
    for (let t = 0; t < 100000 && race.phase !== 'done'; t++) {
      raceStep(race, race.phase === 'run' ? drive(race) : IDLE, STEP);
      for (const e of race.events) if (e.type === 'reset') resets++;
      race.events.length = 0;
    }
    assert.ok(race.result && resets === 0 && race.car.damage === 0, `${env.id}: ${resets} resets, damage ${race.car.damage}`);
    return race.result.time;
  };
  const dry = run(EARTH), wet = run(inConditions(EARTH, RAIN));
  assert.ok(wet > dry * 1.05, `${wet.toFixed(1)} s in the rain against ${dry.toFixed(1)} s dry`);
});
