// The gusts in the sound (src/audio/mix.ts, src/audio/trees.ts): the wind on the car by the air's speed past it, against
// the cube written out again; the wind in the trees, against trees set out by hand and a sum over every tree of a stage;
// what streams over the ground, where the picture shows it; and where each is heard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMixer, heardOutside, voicesOf, BODY_HIGH, INDOORS, LEAVES_AIR, type Mix, type Outdoors } from '../src/audio/mix.ts';
import { FOREST, NEEDLE, STROUHAL, TREE_CELL, TREE_NEAR, TREE_REACH, treesHeard } from '../src/audio/trees.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, inConditions, type Environment } from '../src/sim/environment.ts';
import { makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { STAGES, type Stage } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { ELECTRIC } from '../src/sim/vehicle.ts';
import { GUST, gustAt, share, streaming, windOf, windTime, type Wind } from '../src/sim/wind.ts';
import { generateStage } from '../src/sim/world.ts';

const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const close = (a: number, b: number, rel: number, what: string): void => assert.ok(Math.abs(a / b - 1) < rel, `${what}: ${a}, not ${b}`);
const dB = (x: number): number => 20 * Math.log10(x);
const cut = generateStage(STAGES[0]!), frost = generateStage(STAGES[1]!), RAIN = inConditions(EARTH, { weather: 'rain', hour: 'day' }), FOG = inConditions(EARTH, { weather: 'fog', hour: 'day' });
function carAt(st: Stage, env: Environment, s: number, vel: Vec3 = [0, 0, 0]): Car {
  const c = makeCar(st, ELECTRIC, env); placeCar(c, st.startS + s, 0);
  c.vel = [...vel]; c.speed = Math.hypot(...vel); return c;
}
const blow = (st: Stage, w: Wind, car: Car): Outdoors => ({ wind: w, st, ear: car.pos });
/** A stage with nothing but the trees given. */
const grove = (trees: [x: number, z: number, scale?: number][]): Stage => ({ sizeX: 1000, sizeZ: 1000, def: { surface: 'gravel' }, land: {},
  inst: { spruce: { count: trees.length, data: new Float32Array(trees.flatMap(([x, z, k]) => [x, 0, z, k ?? 1, 0, 0, 0, 0])) }, birch: { count: 0, data: new Float32Array(0) } } }) as unknown as Stage;

test('the wind on the car goes by the cube of the air\'s speed past it: a head wind is louder, a tail wind quieter, a side wind a little louder', () => {
  const w = windOf(cut, RAIN), v = 25, at = 700; windTime(w, 12);
  const p = carAt(cut, RAIN, at).pos, u = w.speed * share(w, BODY_HIGH) * (1 + GUST * gustAt(w, p[0], p[2]));
  assert.ok(u > 2, 'a wind to speak of: ' + u);
  const loud = (dx: number, dz: number): number => { const c = carAt(cut, RAIN, at, [dx * v, 0, dz * v]); return voicesOf(c, RAIN, blow(cut, w, c)).wind.air / voicesOf(c, RAIN).wind.air; };
  let most = 0, least = Infinity, head = 0;
  for (let k = 0; k < 720; k++) { const a = k * Math.PI / 360, r = loud(Math.cos(a), Math.sin(a)); if (r > most) { most = r; head = a; } least = Math.min(least, r); }
  const up = v * Math.cbrt(most) - v, down = v - v * Math.cbrt(least);
  near(up, down, 0.01, 'as much faster against the wind as slower with it, m/s');
  near(up, u, 0.03 * u + 0.05, 'by the wind at the car\'s height, m/s');
  assert.ok(Math.cos(head) * w.to[0] + Math.sin(head) * w.to[1] < -Math.cos(0.25), 'loudest straight into the wind, but for the turn of its gusts');
  for (const side of [head + Math.PI / 2, head - Math.PI / 2]) near(loud(Math.cos(side), Math.sin(side)), Math.hypot(v, up) ** 3 / v ** 3, 0.01, 'from the side');
  // at rest it is the wind alone, and with no wind given the car's own speed, as before
  const rest = carAt(cut, RAIN, at), still = carAt(cut, RAIN, at, [0, 0, -up]);
  close(voicesOf(rest, RAIN, blow(cut, w, rest)).wind.air, voicesOf(still, RAIN).wind.air, 0.01, 'a parked car in the wind, as one that drives as fast in still air');
});

test('the trees: each by one over its distance squared, their powers added, by the sixth power of the wind that is at the tree', () => {
  const c = TREE_CELL, mid = (k: number): number => (k + 0.5) * c, x = mid(50), z = mid(50), w = windOf(cut, RAIN); windTime(w, 5);
  const trees: [number, number][] = [[mid(52), mid(50)], [mid(50), mid(47)], [mid(50), mid(47)], [mid(48), mid(51)]], st = grove([...trees, [mid(50), mid(50), 0.3], [mid(50 + TREE_REACH + 1), mid(50)]]);
  let steady = 0, now = 0;
  for (const [a, b] of trees) { const p = 1 / ((a - x) ** 2 + (b - z) ** 2 + TREE_NEAR ** 2); steady += p; now += p * (1 + GUST * gustAt(w, a, b)) ** 6; }
  const h = treesHeard(st, w, x, z);
  near(h.amount, Math.sqrt(steady / FOREST), 1e-9, 'how many there are (a sapling and one too far away are not heard)');
  near(h.swell, (now / steady) ** (1 / 6), 1e-9, 'the gust in them');
  // one tree: the pitch is Strouhal's, by the wind at that tree
  const one = treesHeard(grove([[mid(51), mid(50)]]), w, x, z);
  close(one.pitch, STROUHAL * w.speed * (1 + GUST * gustAt(w, mid(51), mid(50))) / NEEDLE, 1e-9, 'the pitch, Hz');
  assert.deepEqual(treesHeard(grove([]), w, x, z), { amount: 0, swell: 0, pitch: 0 });
  assert.deepEqual(treesHeard(st, windOf(cut, MOON), x, z), { amount: 0, swell: 0, pitch: 0 }, 'no wind');
});

test('along a stage the cells give what every tree by itself would, and a gust is heard to come and go', () => {
  const w = windOf(cut, RAIN), trees: [number, number][] = [];
  for (const kind of ['spruce', 'birch'] as const) { const { data, count } = cut.inst[kind]; for (let i = 0; i < count; i++) if (data[i * 8 + 3]! >= 0.5) trees.push([data[i * 8]!, data[i * 8 + 2]!]); }
  const reach = (TREE_REACH + 0.5) * TREE_CELL; let places = 0;
  for (let i = 200; i < cut.n - 200; i += 50) {
    const x = cut.px[i]!, z = cut.pz[i]!; let sum = 0;
    for (const [a, b] of trees) if (Math.abs(a - x) < reach && Math.abs(b - z) < reach) sum += 1 / ((a - x) ** 2 + (b - z) ** 2 + TREE_NEAR ** 2);
    const h = treesHeard(cut, w, x, z);
    if (sum > 0.02) { places++; near(dB(h.amount), 10 * Math.log10(sum / FOREST), 2, `the trees at ${i}, dB`); }
  }
  assert.ok(places > 10, 'places among trees: ' + places);
  const c = carAt(cut, RAIN, 600), L: number[] = [];
  for (let t = 0; t < 90; t++) { windTime(w, t); L.push(dB(voicesOf(c, RAIN, blow(cut, w, c)).leaves.air)); }
  L.sort((a, b) => a - b);
  assert.ok(L[80]! - L[9]! > 6 && L[80]! - L[9]! < 14, `from a lull to a gust: ${(L[80]! - L[9]!).toFixed(1)} dB`);
});

test('a windy day is louder than a calm one by 1.5 dB for each m/s, and in a breath the leaves hang still', () => {
  const mean = (env: Environment): number => { const w = windOf(cut, env), c = carAt(cut, env, 600); w.time = 0;
    let sum = 0; for (let t = 0; t < 400; t++) { windTime(w, t); const l = voicesOf(c, env, blow(cut, w, c)).leaves.air, s = treesHeard(cut, w, c.pos[0], c.pos[2]).swell; sum += dB(l / s ** 3); } return sum / 400; };
  near(mean(RAIN) - mean(EARTH), 1.5 * (windOf(cut, RAIN).speed - windOf(cut, EARTH).speed), 0.1, 'rain against a clear day, dB');
  const c = carAt(cut, FOG, 600);
  assert.equal(voicesOf(c, FOG, blow(cut, windOf(cut, FOG), c)).leaves.air, 0, 'in fog');
});

test('what streams over the ground hisses where and when the picture shows it: on the snow and in a storm on Mars, not on gravel, on a clear Mars or on Titan', () => {
  const over = (st: Stage, env: Environment): { heard: number; agree: boolean } => { const w = windOf(st, env), c = carAt(st, env, 600); let heard = 0, agree = true;
    for (let t = 0; t < 120; t++) { windTime(w, t); const d = voicesOf(c, env, blow(st, w, c)).drift.air; if (d > 0) heard++; if (d > 0 !== streaming(w, c.pos[0], c.pos[2]) > 0) agree = false; } return { heard, agree }; };
  const mars = generateStage(STAGES[0]!, MARS.land), storm = inConditions(MARS, { weather: 'dust', hour: 'day' });
  for (const [st, env, some] of [[frost, EARTH, true], [mars, storm, true], [generateStage(STAGES[0]!, LHS_1140_B.land), LHS_1140_B, true], [cut, EARTH, false], [cut, RAIN, false], [mars, MARS, false], [generateStage(STAGES[0]!, TITAN.land), TITAN, false]] as const) {
    const o = over(st, env); assert.ok(o.agree, env.id + ': with the picture'); assert.equal(o.heard > 0, some, `${env.id}: heard ${o.heard} s of 120`);
  }
  // it streams from 0.9 of the wind that lifts it, and at its fullest from 1.4 (as the streaks are drawn)
  const w: Wind = { ...windOf(frost, EARTH), speed: 10 }; const g = 10 * (1 + GUST * gustAt(w, 500, 500));
  assert.equal(streaming({ ...w, lift: g / 0.89 }, 500, 500), 0);
  assert.equal(streaming({ ...w, lift: g / 1.41 }, 500, 500), 1);
  near(streaming({ ...w, lift: g / 1.15 }, 500, 500), 0.5, 1e-9, 'half way');
});

test('a camera outside hears the wind where it is, however far the car; the driver hears it through the car; in vacuum there is none', () => {
  const w = windOf(cut, RAIN), c = carAt(cut, RAIN, 600), mixer = createMixer(); windTime(w, 9);
  const mix: Mix = mixer.step(c, RAIN, 1 / 60, [], blow(cut, w, c));
  assert.ok(mix.leaves.air > 0 && mix.leaves.body === 0);
  const close6 = heardOutside(mix, 6), far = heardOutside(mix, 60);
  assert.equal(far.leaves.air, close6.leaves.air);
  near(far.leaves.air * INDOORS, mix.leaves.air, 1e-12, 'the driver\'s share');
  close(far.wind.air, close6.wind.air / 10, 1e-9, 'the wind on the car falls off with the distance');
  assert.ok(far.leaves.air < 3 * LEAVES_AIR, 'low: ' + far.leaves.air);
  // the ear is the camera's: away from the trees they are not heard
  const away = voicesOf(c, RAIN, { wind: w, st: cut, ear: [-900, 0, -900] });
  assert.equal(away.leaves.air, 0);
  // still air is what it was, and an airless world has nothing outside
  const none = voicesOf(c, RAIN); assert.equal(none.leaves.air + none.drift.air, 0);
  const moon = generateStage(STAGES[0]!, MOON.land), m = carAt(moon, MOON, 600, [0, 0, -20]);
  assert.deepEqual(voicesOf(m, MOON, blow(moon, windOf(moon, MOON), m)), voicesOf(m, MOON));
});
