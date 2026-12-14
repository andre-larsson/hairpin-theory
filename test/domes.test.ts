// Courses under a dome: short roads in a domed crater, with Earth's air under the world's gravity. The road stays
// inside the dome, far enough from its wall that a car is put back on the road before it gets there, and every car
// can drive it on every world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OFF_ROAD, createRace } from '../src/game/race.ts';
import { EARTH, MARS, MOON, TITAN, underDome, type Environment } from '../src/sim/environment.ts';
import { engineRuns } from '../src/sim/physics.ts';
import { DOME_STAGES, DOME_WALL, STAGES, gridH, type Stage } from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, FRONT_DRIVE, RALLY_CAR, VEHICLES, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { DOME_RISE, buildDomeMesh } from '../src/render/stage-mesh.ts';
import { autopilot, keysDriver, runRace, type Driver } from './support.ts';

const built = new Map<string, Stage>();
const course = (id: string): Stage => {
  let st = built.get(id);
  if (!st) { st = generateStage(DOME_STAGES.find(d => d.id === id)!); built.set(id, st); }
  return st;
};
const toMiddle = (st: Stage, x: number, z: number): number => Math.hypot(x - st.dome!.x, z - st.dome!.z);

test('the courses under a dome are their own, and the stages of the reference are the three', () => {
  assert.deepEqual(STAGES.map(d => d.id), ['north-cut', 'frost-line', 'ridge-road']);
  assert.ok(STAGES.every(d => d.dome === undefined) && DOME_STAGES.length >= 2 && DOME_STAGES.every(d => d.dome! > 0));
  assert.equal(new Set([...STAGES, ...DOME_STAGES].map(d => d.id)).size, STAGES.length + DOME_STAGES.length);
  for (const d of DOME_STAGES) assert.ok(d.trees === 0 && d.birch === 0 && d.surface !== 'snow', d.id + ': a crater floor, no forest and no snow');
});

test('a course under a dome stays inside it, so far from the wall that a car is put back on the road before it gets there', () => {
  assert.ok(DOME_WALL > OFF_ROAD + 20, 'a car 38 m off the road, and as long as it is, is still well inside');
  for (const def of DOME_STAGES) {
    const st = course(def.id), d = st.dome!;
    assert.equal(d.r, def.dome);
    for (let i = 0; i < st.n; i++) assert.ok(toMiddle(st, st.px[i]!, st.pz[i]!) <= d.r - DOME_WALL + 1e-6, `${def.id}: sample ${i} is ${toMiddle(st, st.px[i]!, st.pz[i]!)} m from the middle`);
    assert.ok(Math.abs(st.finishS - st.startS - def.km * 1000) < 1e-9, def.id + ': as long as it says');
    // the road keeps apart from itself where it comes back
    for (let i = 0; i < st.n; i += 4) for (let j = 0; j < i - 60; j += 2) assert.ok(Math.hypot(st.px[i]! - st.px[j]!, st.pz[i]! - st.pz[j]!) > 22, `${def.id}: samples ${i} and ${j}`);
    // land under the whole dome, and the frame of the stage holds it
    assert.ok(d.x - d.r >= 0 && d.z - d.r >= 0 && d.x + d.r <= st.sizeX && d.z + d.r <= st.sizeZ, def.id + ': the dome is inside the stage');
    for (let a = 0; a < 64; a++) for (const f of [0.2, 0.5, 0.8, 0.97]) {
      const x = d.x + Math.cos(a / 64 * 2 * Math.PI) * d.r * f, z = d.z + Math.sin(a / 64 * 2 * Math.PI) * d.r * f;
      assert.ok(Number.isFinite(gridH(st, x, z)), `${def.id}: land at ${x}, ${z}`);
    }
    assert.ok(st.notes.filter(n => n.kind === 'turn').length > 10 && st.notes.at(-1)!.kind === 'finish', def.id + ': pacenotes');
  }
});

test('a course under a dome is the same road every time', () => {
  for (const def of DOME_STAGES) {
    const a = course(def.id), b = generateStage(def);
    assert.equal(a.seed, b.seed);
    assert.deepEqual([a.px, a.pz, a.py, a.grid.h, a.obst.list], [b.px, b.pz, b.py, b.grid.h, b.obst.list], def.id);
  }
});

const race = (id: string, vehicle: Vehicle, world: Environment, driver: Driver) => {
  const env = underDome(world), r = createRace(course(id), setUpFor(vehicle, env.gravity), env, { aids: true, auto: true });
  return { race: r, ...runRace(r, driver) };
};

test('under a dome on the Moon, Mars and Titan, the autopilot drives every combustion car to the finish, among its rivals', () => {
  for (const [id, car, world] of [['crater-ring', RALLY_CAR, MOON], ['basalt-yard', CLASSIC, MARS], ['crater-ring', FRONT_DRIVE, TITAN], ['basalt-yard', ELECTRIC, MOON]] as const) {
    assert.ok(!engineRuns(setUpFor(car, world.gravity), world) || car.powertrain === 'electric', `${car.id} does not run in the open air of ${world.id}`);
    const { race: r, resets } = race(id, car, world, autopilot(0.9)), res = r.result!;
    assert.ok(res, `${car.id} under a dome on ${world.id}, ${id}: finished`);
    assert.equal(resets, 0); assert.equal(r.car.damage, 0);
    assert.equal(res.splits.length, 2);
    const k = res.time / r.pace.refTime, place = res.standings.findIndex(s => s.you) + 1;
    assert.ok(k > 1.08 && k < 1.2 && place >= 1 && place <= 4, `${car.id} under a dome on ${world.id}, ${id}: ${k.toFixed(3)} times the pace, ${place} of ${res.standings.length}`);
  }
});

test('under a dome the pace is Earth\'s pace, slower by the square root of the gravity ratio, as in the open', () => {
  for (const world of [MOON, MARS, TITAN]) {
    const st = course('crater-ring'), env = underDome(world);
    const here = createRace(st, setUpFor(RALLY_CAR, env.gravity), env, { aids: true, auto: true }).pace, earth = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }).pace;
    assert.ok(Math.abs(here.refTime / earth.refTime / Math.sqrt(EARTH.gravity / world.gravity) - 1) < 0.01, `${world.id}: ${here.refTime} s, Earth ${earth.refTime} s`);
  }
});

test('with keys, under a dome on the Moon, every car gets to the finish', () => {
  for (const car of VEHICLES) {
    const { race: r, resets } = race('basalt-yard', car, MOON, keysDriver(0.85));
    assert.ok(r.result && resets <= 1, `${car.id}: ${r.result ? 'finished' : 'did not finish'}, ${resets} resets`);
  }
});

test('the shell of a dome stands on its rim at the wall, rises over the course, and goes down into the land', () => {
  assert.equal(buildDomeMesh(generateStage(STAGES[0]!)), null, 'an open stage has none');
  for (const def of DOME_STAGES) {
    const st = course(def.id), d = st.dome!, m = buildDomeMesh(st)!, f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8);
    let lowest = Infinity, highest = -Infinity, widest = 0, lowLand = Infinity, highRoad = -Infinity;
    for (let i = 0; i < m.nv; i++) { const y = f[i * 8 + 1]!; lowest = Math.min(lowest, y); highest = Math.max(highest, y); widest = Math.max(widest, Math.hypot(f[i * 8]! - d.x, f[i * 8 + 2]! - d.z)); }
    for (let a = 0; a < 360; a++) lowLand = Math.min(lowLand, gridH(st, d.x + Math.cos(a * Math.PI / 180) * d.r, d.z + Math.sin(a * Math.PI / 180) * d.r));
    for (let i = 0; i < st.n; i++) highRoad = Math.max(highRoad, st.py[i]!);
    assert.ok(Math.abs(widest - d.r) < 0.01, def.id + ': as wide as the dome');
    assert.ok(lowest < lowLand - 30, def.id + ': the skirt goes into the land');
    assert.ok(Math.abs(highest - (lowLand - 2 + d.r * DOME_RISE)) < 0.01 && highest > highRoad + 100, `${def.id}: its top is ${highest - highRoad} m over the highest road`);
    assert.ok(m.ni > 0 && m.ni % 3 === 0);
  }
});
