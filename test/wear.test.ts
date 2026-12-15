// The tyres' wear (Vehicle.wear): a tread wears by the work of its sliding, and grips less as it wears.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MARS, TITAN, WORLDS, inConditions, ownWorld, underDome, type Environment } from '../src/sim/environment.ts';
import { makeCar, placeCar } from '../src/sim/physics.ts';
import { COURSES } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, RUBBER_MARGIN, TYRE_MATERIALS, TYRE_WEAR, setUpFor, tyreMaterialOf, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import type { MeshData } from '../src/render/mesh.ts';
import { buildWheel } from '../src/render/car-body.ts';
import { L } from '../src/render/theme.ts';
import { statusOf, WORN_SHOWN } from '../src/ui/hud.ts';
import { PAD, launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
// no air and no rolling resistance: the car's motion goes into the sliding of its tyres alone
const AIRLESS: Environment = { ...EARTH, id: 'no air', airDensity: 0 };

/** A car on the pad launched at v m/s with its wheels locked, its treads worn `tread` of the way; braked to a stop.
 *  Returns the car and the speed it lost in its first second of sliding after 0.3 s. */
function slide(vehicle: Vehicle, surface: 'tarmac' | 'gravel', tread: number, v: number, env: Environment = AIRLESS) {
  const c = padCar(makePad(surface), padVehicle({ ...vehicle, spinAxis: [-1, 0, 0] }, surface, { road: { rr: 0 } }), env);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  c.parts.tread = [tread, tread, tread, tread];
  c.hold = false; launch(c, v); c.gear = 0;
  for (const w of c.wheel) w.omega = 0;
  for (let i = 0; i < 0.3 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  const v0 = c.speed;
  for (let i = 0; i < 1 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  const lost = v0 - c.speed;
  for (let i = 0; i < 20 / H && c.speed > 0.01; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
  return { c, lost };
}

test('a tread wears by the work of its sliding: a car stopped on locked wheels, with no air and no rolling resistance, wears its four treads by its motion\'s energy over their life', () => {
  const v = 20, { c } = slide(ELECTRIC, 'tarmac', 0, v);
  assert.ok(c.speed < 0.05, `stopped: ${c.speed}`);
  const worn = c.parts.tread.reduce((a, t) => a + t, 0) * TYRE_WEAR.life, energy = 0.5 * ELECTRIC.mass * v * v;
  assert.ok(Math.abs(worn / energy - 1) < 0.02, `${(worn / 1e3).toFixed(1)} kJ of sliding against ${(energy / 1e3).toFixed(1)} kJ`);
  // a reset puts the car back with its treads as they were, as it keeps a flat
  const was = [...c.parts.tread];
  placeCar(c, 0, PAD / 2);
  assert.deepEqual(c.parts.tread, was);
  // the four-wheel-drive car that the reference holds does not wear
  const ref = slide(RALLY_CAR, 'tarmac', 0, v).c;
  assert.deepEqual(ref.parts.tread, [0, 0, 0, 0]); assert.equal(ref.wearLost, 0);
});

test('a tread worn to its bars grips the share of its grip that its surface\'s tyre loses: a car on locked wheels slows by that share less', () => {
  for (const surface of ['tarmac', 'gravel'] as const) {
    const fresh = slide(ELECTRIC, surface, 0, 20).lost, worn = slide(ELECTRIC, surface, 1, 20).lost, half = slide(ELECTRIC, surface, 0.5, 20).lost;
    const share = 1 - TYRE_WEAR.lost[surface];
    assert.ok(Math.abs(worn / fresh / share - 1) < 0.005, `${surface}: ${(worn / fresh).toFixed(4)} against ${share}`);
    // half worn: a quarter of that share, as the square of the wear
    assert.ok(Math.abs(half / fresh / (1 - TYRE_WEAR.lost[surface] / 4) - 1) < 0.005, `${surface}, half worn: ${(half / fresh).toFixed(4)}`);
  }
});

test('the HUD shows the most worn tread from a quarter of the way to its bars, and not where the tyres do not wear', () => {
  const c = padCar(makePad('gravel'), ELECTRIC, EARTH), line = () => statusOf(c).find(x => x.label === 'Tread');
  c.parts.tread = [0.1, WORN_SHOWN - 0.01, 0, 0];
  assert.equal(line(), undefined);
  c.parts.tread = [0.1, 0.4, 0, 0];
  assert.deepEqual(line(), { label: 'Tread', value: '40 % worn', tone: '' });
  const r = padCar(makePad('gravel'), RALLY_CAR, EARTH);
  r.parts.tread = [0.9, 0.9, 0.9, 0.9];
  assert.equal(statusOf(r).find(x => x.label === 'Tread'), undefined);
});

test('a world\'s tyres are made for its coldest hour: rubber, rubber for the cold below natural rubber\'s glass transition, and springs below polybutadiene\'s', () => {
  // natural rubber's glass transition about 208 K, polybutadiene's about 168 K, and the margin above it that a tread
  // needs: the law written again here
  const law = (coldest: number): string => coldest >= 208 + RUBBER_MARGIN ? 'rubber' : coldest >= 168 + RUBBER_MARGIN ? 'cold-rubber' : 'spring';
  for (const w of WORLDS) {
    const coldest = Math.min(w.temperature, w.hours?.low ?? Infinity, w.hours?.night ?? Infinity);
    assert.equal(tyreMaterialOf(w).id, law(coldest), w.id);
    // at every hour of the world, the same tyres
    for (const hour of ['day', 'low', 'night'] as const) if (w.hours || hour === 'day') assert.equal(tyreMaterialOf(inConditions(w, { weather: 'clear', hour })).id, law(coldest), `${w.id} at ${hour}`);
  }
  assert.deepEqual(WORLDS.map(w => tyreMaterialOf(w).id), ['rubber', 'spring', 'cold-rubber', 'spring', 'rubber']);
  // under a dome the dome's air at every hour: rubber, on the Moon too
  for (const w of WORLDS) assert.equal(tyreMaterialOf(underDome(w)).id, 'rubber', `${w.id} under a dome`);
  // a world of the driver's own at 50 K
  assert.equal(tyreMaterialOf(ownWorld(EARTH, EARTH.gravity, EARTH.airDensity, 50)).id, 'spring');
});

test('a spring tyre grips as well cold, as rubber does not, and its titanium treads wear a tenth as fast', () => {
  const titan = makeCar(generateStage(COURSES[0]!, TITAN.land), setUpFor(ELECTRIC, TITAN.gravity), TITAN);
  assert.equal(titan.tyreWindow, undefined, 'no window: its grip does not go by its temperature');
  assert.equal(titan.wearLife, TYRE_WEAR.life * TYRE_MATERIALS.spring.life);
  const mars = makeCar(generateStage(COURSES[0]!, MARS.land), setUpFor(ELECTRIC, MARS.gravity), MARS);
  assert.ok(mars.tyreWindow, 'rubber for the cold goes by its temperature'); assert.equal(mars.wearLife, TYRE_WEAR.life);
  // a stop on locked wheels on an airless world as cold as the Moon's night wears the treads by a tenth of its energy
  const v = 20, { c } = slide(ELECTRIC, 'tarmac', 0, v, { ...AIRLESS, hours: { low: 194, night: 80 } });
  const worn = c.parts.tread.reduce((a, t) => a + t, 0) * TYRE_WEAR.life, energy = 0.5 * ELECTRIC.mass * v * v;
  assert.ok(Math.abs(worn * TYRE_MATERIALS.spring.life / energy - 1) < 0.02, `${(worn / 1e3).toFixed(1)} kJ of rubber's wear against ${(energy / 1e3).toFixed(1)} kJ`);
});

test('a spring tyre is drawn with its own tread, woven wire and chevrons, and rubber with rubber\'s', () => {
  const layers = (m: MeshData): Set<number> => { const s = new Set<number>(); for (let i = 0; i < m.nv; i++) s.add(m.verts[i * 32 + 28]!); return s; };
  const rubber = layers(buildWheel(ELECTRIC)), spring = layers(buildWheel(ELECTRIC, 'spring'));
  assert.ok(rubber.has(L.TREAD) && !rubber.has(L.SPRING)); assert.ok(spring.has(L.SPRING) && !spring.has(L.TREAD));
});
