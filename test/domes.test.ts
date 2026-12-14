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
import { DOME_FOOT, DOME_GLASS, DOME_RISE, buildDomeMesh } from '../src/render/stage-mesh.ts';
import { buildFarLand } from '../src/render/far-land.ts';
import { LAND_THEMES } from '../src/render/theme.ts';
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

test('the shell of a dome: a footing on its rim at the wall and into the land, clear glass to its top on a frame, every face facing in', () => {
  assert.equal(buildDomeMesh(generateStage(STAGES[0]!)), null, 'an open stage has none');
  for (const def of DOME_STAGES) {
    const st = course(def.id), d = st.dome!, shell = buildDomeMesh(st)!;
    let lowLand = Infinity, highRoad = -Infinity;
    for (let a = 0; a < 360; a++) lowLand = Math.min(lowLand, gridH(st, d.x + Math.cos(a * Math.PI / 180) * d.r, d.z + Math.sin(a * Math.PI / 180) * d.r));
    for (let i = 0; i < st.n; i++) highRoad = Math.max(highRoad, st.py[i]!);
    // the sphere it is a cap of, written out again: through the rim, 2 m under the lowest ground at the wall, d.r out, and the top rise above it
    const rise = d.r * DOME_RISE, R = (d.r * d.r + rise * rise) / (2 * rise), cy = lowLand - 2 + rise - R;
    const parts = { frame: shell.frame, glass: shell.glass };
    const seen: Record<string, { lowest: number; highest: number; widest: number }> = {};
    for (const [name, m] of Object.entries(parts)) {
      const f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8), pos = (v: number): number[] => [f[v * 8]!, f[v * 8 + 1]!, f[v * 8 + 2]!];
      let lowest = Infinity, highest = -Infinity, widest = 0;
      for (let i = 0; i < m.nv; i++) { const [x, y, z] = pos(i); lowest = Math.min(lowest, y!); highest = Math.max(highest, y!); widest = Math.max(widest, Math.hypot(x! - d.x, z! - d.z)); }
      seen[name] = { lowest, highest, widest };
      assert.ok(m.ni > 0 && m.ni % 3 === 0, name);
      // every triangle that has an area faces the sphere's middle, that is in
      let facing = 0;
      for (let i = 0; i < m.ni; i += 3) {
        const a = pos(m.idx[i]!), b = pos(m.idx[i + 1]!), c = pos(m.idx[i + 2]!), u = [0, 1, 2].map(j => b[j]! - a[j]!), w = [0, 1, 2].map(j => c[j]! - a[j]!);
        const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
        if (Math.hypot(n[0]!, n[1]!, n[2]!) < 1e-6) continue;
        const toMid = [d.x - a[0]!, cy - a[1]!, d.z - a[2]!];
        assert.ok(n[0]! * toMid[0]! + n[1]! * toMid[1]! + n[2]! * toMid[2]! > 0, `${def.id}: a triangle of the ${name} faces out`);
        facing++;
      }
      assert.ok(facing > 100, `${def.id}: ${facing} triangles of the ${name}`);
    }
    const fr = seen.frame!, gl = seen.glass!;
    assert.ok(Math.abs(fr.widest - d.r) < 0.01, def.id + ': the footing as wide as the dome');
    assert.ok(fr.lowest < lowLand - 30, def.id + ': the footing goes into the land');
    // the glass from the footing's top, DOME_FOOT over the lowest ground at the wall, to the top
    assert.ok(Math.abs(gl.lowest - (lowLand + DOME_FOOT)) < 0.01, `${def.id}: the glass from ${gl.lowest - lowLand} m over the ground`);
    assert.ok(Math.abs(gl.highest - (lowLand - 2 + rise)) < 0.01 && gl.highest > highRoad + 100, `${def.id}: its top is ${gl.highest - highRoad} m over the highest road`);
    assert.ok(fr.highest < gl.highest, def.id + ': the frame under the top');
    // the glass is clear: its alpha, read from the vertices, is DOME_GLASS
    const g = shell.glass;
    for (let i = 0; i < g.nv; i++) assert.equal(g.verts[i * 32 + 27], Math.trunc(DOME_GLASS * 255), def.id + ': the glass\'s alpha');
  }
});

test('through a dome\'s glass the world\'s land outside: the far land in its look, none of it over the floor inside', () => {
  for (const def of DOME_STAGES) for (const world of [MOON, EARTH]) {
    const st = generateStage(def, world.land), d = st.dome!;
    assert.equal(buildFarLand(st), null, 'with no land outside given, none, as before');
    const far = buildFarLand(st, world.land)!, m = far.mesh, f = new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8);
    const th = LAND_THEMES[world.land.id][def.surface];
    for (let i = 0; i < m.nv; i++) assert.equal(m.verts[i * 32 + 28], th.ground, `${def.id} on ${world.id}: the land's own ground`);
    let nearest = Infinity;
    for (let i = 0; i < m.ni; i += 3) {
      const c = [0, 2].map(j => (f[m.idx[i]! * 8 + j]! + f[m.idx[i + 1]! * 8 + j]! + f[m.idx[i + 2]! * 8 + j]!) / 3);
      nearest = Math.min(nearest, Math.hypot(c[0]! - d.x, c[1]! - d.z));
    }
    assert.ok(nearest > d.r - 60, `${def.id} on ${world.id}: far land ${nearest.toFixed(0)} m from the middle, the wall at ${d.r} m`);
  }
});
