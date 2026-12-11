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
/** A car that stands for half a second, gains `a` m/s² to `top` m/s, holds it for a second and brakes at `b` m/s² to rest. */
function drive(a: number, top: number, b: number): Measure[] {
  const m = createMeter(), got: Measure[] = [];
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
