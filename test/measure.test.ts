// The figures of a run (src/game/measure.ts), against closed forms: a car that gains or loses speed evenly, and one
// that flies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, createMeter, measureText, type Measure, type Measured } from '../src/game/measure.ts';
import { EARTH } from '../src/sim/environment.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { testStage } from '../src/game/proving.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';

const DT = 1 / 60, KMH = 1 / 3.6;
const car = (o: Partial<Measured> = {}): Measured => ({ pos: [0, 0, 0], speed: 0, speedF: 0, brake: 0, onGround: 4, ...o });
/** A car that stands for half a second, gains `a` m/s² to `top` m/s, holds it for a second and brakes at `b` m/s² to rest;
 *  its meter measures a stop from `from` km/h where one is given. */
function drive(a: number, top: number, b: number, from?: number): Measure[] {
  const m = createMeter(), got: Measure[] = [];
  if (from !== undefined) m.stopsFrom(from);
  let v = 0, x = 0;
  const tick = (brake: number): void => { x += v * DT; got.push(...m.step(car({ pos: [x, 0, 0], speed: v, speedF: v, brake }), DT)); };
  for (let i = 0; i < 30; i++) tick(0);
  while (v < top) { v = Math.min(top, v + a * DT); tick(0); }
  for (let i = 0; i < 60; i++) tick(0);
  while (v > 0) { v = Math.max(0, v - b * DT); tick(1); }
  tick(1);
  return got;
}

test('a car that gains 5 m/s² reaches 100 km/h in v / a and 400 m in √(2 d / a); braking at 9 m/s² it stops from 100 km/h in v² / 2a', () => {
  const got = drive(5, 70, 9), of = <T extends Measure['type']>(type: T) => got.filter((g): g is Extract<Measure, { type: T }> => g.type === type);
  assert.deepEqual(got.map(g => g.type), ['sprint', 'sprint', 'distance', 'stop']);
  const [s100, s200] = of('sprint');
  assert.equal(s100!.to, 100); assert.ok(Math.abs(s100!.time - 100 * KMH / 5) < 1.5 * DT, `${s100!.time} s`);
  assert.equal(s200!.to, 200); assert.ok(Math.abs(s200!.time - 200 * KMH / 5) < 1.5 * DT, `${s200!.time} s`);
  const run = of('distance')[0]!, t400 = Math.sqrt(2 * 400 / 5);
  assert.ok(Math.abs(run.time - t400) < 2 * DT && Math.abs(run.speed - 5 * t400 / KMH) < 1, `${run.time} s at ${run.speed} km/h`);
  const stop = of('stop')[0]!, v = 100 * KMH;
  assert.ok(Math.abs(stop.distance - v * v / 18) < 0.6 && Math.abs(stop.time - v / 9) < 2 * DT, `${stop.distance} m in ${stop.time} s`);
  assert.equal(measureText(s100!), '0–100 km/h in 5.6 s'); assert.equal(measureText(stop), '100–0 km/h in 43 m');
  assert.match(measureText(run), /^400 m in 12\.6 s at 22\d km\/h$/);
});

test('told another speed, the meter measures the stop from it: from 40 km/h at 1.4 m/s², v² / 2a; and none from 100 km/h then', () => {
  // (the driving school's chapter on braking measures from 40 km/h, which the car reaches on every world: school.ts, QUIZ_FROM)
  const got = drive(1.4, 60 * KMH, 1.4, 40), stops = got.filter((g): g is Extract<Measure, { type: 'stop' }> => g.type === 'stop');
  assert.equal(stops.length, 1); assert.equal(stops[0]!.from, 40);
  const v = 40 * KMH;
  assert.ok(Math.abs(stops[0]!.distance - v * v / 2.8) < 0.3 && Math.abs(stops[0]!.time - v / 1.4) < 2 * DT, `${stops[0]!.distance} m in ${stops[0]!.time} s`);
  assert.equal(measureText(stops[0]!), '40–0 km/h in 44 m');
  assert.deepEqual(drive(5, 120 * KMH, 9, 40).filter(g => g.type === 'stop').map(g => g.type === 'stop' && g.from), [40], 'from 120 km/h, the stop from 40');
});

test('a brake let go is no stop, a brake before 100 km/h ends the run from rest, and a car that never stood is not timed', () => {
  // let go at 50 km/h
  const m = createMeter(), got: Measure[] = [], none: Measure[] = [];
  for (let v = 40; v > 0; v = Math.max(0, v - 9 * DT)) got.push(...m.step(car({ speed: v, speedF: v, brake: v > 14 ? 1 : 0 }), DT));
  assert.deepEqual(got, none);
  // from rest, a dab of the brake at 20 m/s, then on to 30
  const n = createMeter();
  for (let i = 0; i < 10; i++) n.step(car(), DT);
  for (let v = 0; v < 30; v += 5 * DT) got.push(...n.step(car({ speed: v, speedF: v, brake: v > 20 && v < 20.5 ? 1 : 0 }), DT));
  assert.deepEqual(got, none);
  // a flying start
  const f = createMeter();
  for (let v = 10; v < 40; v += 5 * DT) got.push(...f.step(car({ speed: v, speedF: v }), DT));
  assert.deepEqual(got, none);
  // after a reset the same run is timed again
  f.reset(); for (let i = 0; i < 5; i++) f.step(car(), DT);
  for (let v = 0; v < 30; v += 5 * DT) got.push(...f.step(car({ speed: v, speedF: v }), DT));
  assert.deepEqual(got.map(g => g.type), ['sprint']);
});

test('a jump is said when the car lands, by how far it flew along the ground; a hop shorter than a quarter of a second is not', () => {
  const m = createMeter(), got: Measure[] = [];
  let x = 0;
  const fly = (ticks: number, v: number): void => {
    for (let i = 0; i < 20; i++) { x += v * DT; got.push(...m.step(car({ pos: [x, 0, 0], speed: v, speedF: v }), DT)); }
    for (let i = 0; i < ticks; i++) { x += v * DT; got.push(...m.step(car({ pos: [x, 1, 0], speed: v, speedF: v, onGround: 0 }), DT)); }
    x += v * DT; got.push(...m.step(car({ pos: [x, 0, 0], speed: v, speedF: v }), DT));
  };
  fly(Math.ceil(AIR / DT) - 2, 30);
  assert.equal(got.length, 0);
  fly(60, 30);
  assert.equal(got.length, 1);
  const j = got[0]! as Extract<Measure, { type: 'jump' }>;
  assert.ok(Math.abs(j.air - 1) < 1e-9 && Math.abs(j.distance - 30) < 30 * DT + 1e-9, `${j.distance} m, ${j.air} s`);
  assert.equal(measureText(j), 'Jump 30 m · 1.0 s in the air');
});

test('on the straight, the four-wheel-drive car on tarmac is timed as the validation times it, and stops from 100 km/h in a real car\'s distance', () => {
  const race = createRace(generateStage(testStage('strip', 'tarmac')), RALLY_CAR, EARTH, { aids: true, auto: true }), m = createMeter(), got: Measure[] = [];
  let braking = false;
  for (let i = 0; i < 60 * 40 && race.phase !== 'finish'; i++) {
    if (race.car.speedF > 110 * KMH) braking = true;
    raceStep(race, { steer: 0, throttle: race.phase === 'run' && !braking ? 1 : 0, brake: braking ? 1 : 0, handbrake: false, analog: true }, DT);
    if (race.phase === 'run') got.push(...m.step(race.car, DT));
    race.events.length = 0;
    if (braking && race.car.speed < 0.2) break;
  }
  const sprint = got.find(g => g.type === 'sprint'), stop = got.find(g => g.type === 'stop');
  // test/validation.test.ts: 5.013 s
  assert.ok(sprint && sprint.type === 'sprint' && Math.abs(sprint.time - 5.013) < 0.06, JSON.stringify(sprint));
  // a car that brakes at 0.9 to 1.2 g stops from 100 km/h in 33 to 44 m
  assert.ok(stop && stop.type === 'stop' && stop.distance > 30 && stop.distance < 46, JSON.stringify(stop));
});
