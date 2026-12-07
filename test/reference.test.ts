// The simulation against the reference: Loose Gravel's three stages on Earth, as tools/bake-reference.mjs wrote
// them. Every number must be the same, to the last bit. The numbers hold on the Node version that baked the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { qFromHeading } from '../src/sim/util.ts';
import { STAGES, buildStage, gridH, roadAt, type Road, type Stage } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { autoDrive, carShift, carStep, makeCar, placeCar, type Car, type CarEvent } from '../src/sim/physics.ts';

type Row = (number | string | null)[];
type InputRow = [steer: number, throttle: number, brake: number, analog: number, handbrake: number, shift: number];
interface RefRun {
  name: string; start: { back: number; holdTicks: number; roof?: boolean; lift?: number }; options: { aids: boolean; auto: boolean };
  ticks: number; checkpointEvery: number;
  inputs?: InputRow[]; script?: [from: number, to: number, steer: number, throttle: number, brake: number, analog: number, handbrake: number][]; shifts?: [tick: number, dir: number][];
  events: Row[]; checkpoints: Row[]; digest: string;
}
interface RefStage {
  id: string;
  stage: { samples: number; startS: number; finishS: number; refTime: number; digest: string; road: Row[] };
  notes: Row[];
  drive: { finishTick: number; end: Row; checkpoints: Row[]; events: Row[]; digest: string };
  world: {
    layoutSeed: number; length: number; sizeX: number; sizeZ: number; heading0: number; shape: string;
    segments: { count: number; digest: string }; crests: Row[]; notes: string;
    grid: { nx: number; nz: number; digest: string; ground: Row[] };
    obstacles: { count: number; digest: string; cells: string };
    gates: Row[];
    instances: Record<string, { count: number; data: string; ranges: string }>;
  };
  meshes: Record<string, { vertices: number; indices: number }>;
  runs: RefRun[];
}
interface Reference {
  source: { node: string };
  environment: { gravity: number; airDensity: number };
  run: { startOffset: number; holdTicks: number; ticksPerSecond: number; skill: number; aids: boolean; auto: boolean; maxTicks: number; checkpointEvery: number };
  columns: { checkpoints: string[]; digestState: string[] };
  stages: RefStage[];
  retry: { stage: string; seed: number; layoutSeed: number; samples: number; digest: string; shape: string; notes: string };
}
const ref: Reference = JSON.parse(readFileSync(new URL('./fixtures/loose-gravel-earth.json', import.meta.url), 'utf8'));

// ---- the file itself ----

test('the reference holds the three stages and the ticks on which the autopilot finished them', () => {
  assert.deepEqual(ref.stages.map(s => [s.id, s.drive.finishTick]), [['north-cut', 17830], ['frost-line', 16852], ['ridge-road', 21280]]);
});

test('Earth here is Earth in the reference, and a tick is as long', () => {
  assert.equal(EARTH.gravity, ref.environment.gravity);
  assert.equal(EARTH.airDensity, ref.environment.airDensity);
  assert.equal(STEP, 1 / ref.run.ticksPerSecond);
});

test('every stage has a state for each second of the drive, and a run that hits a post', () => {
  for (const s of ref.stages) {
    const cp = s.drive.checkpoints;
    assert.equal(cp.length, Math.floor(s.drive.finishTick / ref.run.checkpointEvery) + 1, s.id);
    cp.forEach((row, i) => {
      assert.equal(row[0], i * ref.run.checkpointEvery, s.id);
      assert.equal(row.length, ref.columns.checkpoints.length, s.id);
      assert.ok(row.every(Number.isFinite), s.id);
    });
    assert.equal(s.drive.end[0], s.drive.finishTick, s.id);
    assert.equal(s.notes.at(-1)![1], 'finish', s.id);
    assert.ok(s.runs.find(r => r.name === 'post')!.events.some(e => e[1] === 'hit' && !e[3]), s.id);
  }
});

test('this Node is the major version that baked the reference', () => {
  assert.equal(process.version.split('.')[0], ref.source.node.split('.')[0]);
});

// ---- the simulation ----

/** The bytes of the arrays, hashed as the bake tool hashes them. A plain array counts as 64-bit floats. */
function digest(...arrays: (ArrayBufferView | number[])[]): string {
  const h = createHash('sha256');
  for (const a of arrays) h.update(ArrayBuffer.isView(a) ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : new Uint8Array(Float64Array.from(a).buffer));
  return h.digest('hex');
}
/** As the value comes back from a JSON file: -0 is 0 and NaN is null. The digests have no such loss: they are of the bytes. */
const filed = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** Compares row by row, so that a failure names the first row that differs. */
function sameRows(actual: Row[], expected: Row[], what: string): void {
  const got = filed(actual);
  for (let i = 0; i < expected.length; i++) assert.deepEqual(got[i], expected[i], `${what}, row ${i} (it starts with ${expected[i]![0]})`);
  assert.equal(got.length, expected.length, what + ': the number of rows');
}

/** Every number of the car and its wheels, in the order of columns.digestState: what a run's digest is made of, tick by tick. */
const buf = new Float64Array(ref.columns.digestState.length), raw = new Uint8Array(buf.buffer);
function fullState(c: Car): Uint8Array {
  let k = 0;
  buf[k++] = c.pos[0]; buf[k++] = c.pos[1]; buf[k++] = c.pos[2]; buf[k++] = c.q[0]; buf[k++] = c.q[1]; buf[k++] = c.q[2]; buf[k++] = c.q[3];
  buf[k++] = c.vel[0]; buf[k++] = c.vel[1]; buf[k++] = c.vel[2]; buf[k++] = c.w[0]; buf[k++] = c.w[1]; buf[k++] = c.w[2];
  buf[k++] = c.steer; buf[k++] = c.steerAngle; buf[k++] = c.throttle; buf[k++] = c.brake; buf[k++] = c.handbrake ? 1 : 0; buf[k++] = c.gear; buf[k++] = c.shiftT; buf[k++] = c.rpm; buf[k++] = c.boost; buf[k++] = c.hold ? 1 : 0; buf[k++] = c.damage; buf[k++] = c.pull;
  buf[k++] = c.s; buf[k++] = c.d; buf[k++] = c.hint; buf[k++] = c.speed; buf[k++] = c.speedF; buf[k++] = c.slide; buf[k++] = c.spin; buf[k++] = c.air; buf[k++] = c.onGround;
  for (const w of c.wheel) { buf[k++] = w.omega; buf[k++] = w.angle; buf[k++] = w.comp; buf[k++] = w.load; buf[k++] = w.contact ? 1 : 0; buf[k++] = w.hint; buf[k++] = w.zone; buf[k++] = w.slip; buf[k++] = w.slipX; buf[k++] = w.slipY; buf[k++] = w.cpx; buf[k++] = w.cpy; buf[k++] = w.cpz; }
  assert.equal(k, buf.length, 'the state has as many numbers as columns.digestState');
  return raw;
}
const eventRow = (t: number, e: CarEvent): Row => [t, e.type, e.type === 'hit' ? e.v : null, e.type === 'hit' && e.ground ? 1 : 0];
const noteRows = (st: Road): unknown[][] => st.notes.map(n => [n.s, n.s1, n.kind, n.dir, n.sev ?? null, n.text, n.sub, n.dist, n.link ?? null, n.icon, n.spoken]);
const textDigest = (v: unknown): string => createHash('sha256').update(JSON.stringify(v)).digest('hex');

const built = new Map<string, Stage>();
function stage(id: string): Stage {
  let st = built.get(id);
  if (!st) { st = generateStage(STAGES.find(d => d.id === id)!); built.set(id, st); }
  return st;
}
/** Nine samples along the road, as the bake tool takes them. */
const sampled = (st: Stage): number[] => Array.from({ length: 9 }, (_, k) => Math.round((st.n - 1) * k / 8));

for (const r of ref.stages) {
  test(`${r.id}: the road is the same`, () => {
    const st = stage(r.id);
    assert.deepEqual({ samples: st.n, startS: st.startS, finishS: st.finishS, layoutSeed: st.seed, length: st.length, sizeX: st.sizeX, sizeZ: st.sizeZ, heading0: st.heading0 },
      { samples: r.stage.samples, startS: r.stage.startS, finishS: r.stage.finishS, layoutSeed: r.world.layoutSeed, length: r.world.length, sizeX: r.world.sizeX, sizeZ: r.world.sizeZ, heading0: r.world.heading0 });
    const segs = st.segs.map(s => s.type === 'c'
      ? [1, s.len, s.s0, s.s1, s.sev, s.dir, s.ang, s.rad, s.k0, s.k1, s.shape === 't' ? 1 : s.shape === 'o' ? 2 : 0, s.crest ? 1 : 0]
      : [0, s.len, s.s0, s.s1, -1, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual({ count: segs.length, digest: digest(segs.flat()) }, r.world.segments, 'the straights and the corners');
    sameRows(st.crests.map(c => [c.s, c.h, c.w, c.jump ? 1 : 0, c.corner ? 1 : 0]), r.world.crests, 'crests');
    sameRows(sampled(st).map(i => [i, st.px[i]!, st.py[i]!, st.pz[i]!, st.hw[i]!, st.vref[i]!]), r.stage.road, 'road samples');
    assert.equal(digest(st.tx, st.tz, st.kap, st.bank, st.dl, st.dr), r.world.shape, 'direction, curvature, banking and ditches');
    assert.equal(st.refTime, r.stage.refTime, 'the reference time');
    assert.equal(digest(st.px, st.py, st.pz, st.hw, st.vref), r.stage.digest, 'position, width and reference speed');
  });

  test(`${r.id}: the pacenotes are the same`, () => {
    const st = stage(r.id);
    sameRows(st.notes.map(n => [n.s, n.spoken]), r.notes, 'pacenotes');
    assert.equal(textDigest(noteRows(st)), r.world.notes, 'every field of every note');
  });

  test(`${r.id}: the land and the scenery are the same`, () => {
    const st = stage(r.id), g = st.grid;
    assert.deepEqual([g.nx, g.nz], [r.world.grid.nx, r.world.grid.nz]);
    sameRows(sampled(st).map(i => { const x = st.px[i]! - st.tz[i]! * 30, z = st.pz[i]! + st.tx[i]! * 30; return [i, x, z, gridH(st, x, z)]; }), r.world.grid.ground, 'the ground 30 m right of the road');
    assert.equal(digest(g.h, g.dm), r.world.grid.digest, 'the height grid');
    assert.deepEqual({ count: st.obst.list.length / 3, digest: digest(st.obst.list), cells: digest([...st.obst.map].flatMap(([key, l]) => [key, l.length, ...l])) }, r.world.obstacles, 'obstacles');
    sameRows(st.gates.map(gt => [gt.s, gt.w, gt.yl, gt.yr]), r.world.gates, 'gates');
    const instances = Object.fromEntries(Object.entries(st.inst).map(([kind, t]) => [kind, { count: t.count, data: digest(t.data), ranges: digest([...t.ranges].flatMap(([key, x]) => [key, x[0], x[1]])) }]));
    assert.deepEqual(instances, r.world.instances, 'trees, rocks, ferns and grass');
  });

  test(`${r.id}: the autopilot's drive is the same, tick for tick`, () => {
    const st = stage(r.id), run = ref.run, dt = 1 / run.ticksPerSecond, opt = { aids: run.aids, auto: run.auto };
    const c = makeCar(st); placeCar(c, st.startS + run.startOffset, 0);
    for (let i = 0; i < run.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
    c.hold = false; c.events.length = 0;
    const state = (tick: number): Row => [tick, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.s, c.rpm, c.gear];
    const h = createHash('sha256'); h.update(fullState(c));
    const checkpoints = [state(0)], events: Row[] = [];
    let tick = 0, finishTick: number | null = null;
    while (tick < run.maxTicks) {
      carStep(c, autoDrive(c, run.skill), dt, opt); tick++;
      for (const e of c.events) events.push(eventRow(tick, e));
      c.events.length = 0;
      h.update(fullState(c));
      if (tick % run.checkpointEvery === 0) checkpoints.push(state(tick));
      if (c.s >= st.finishS) { finishTick = tick; break; }
    }
    sameRows(checkpoints, r.drive.checkpoints, 'the car each second');      // first, because it says where a difference starts
    sameRows(events, r.drive.events, 'shifts and hits');
    assert.equal(finishTick, r.drive.finishTick, 'the finish tick');
    assert.deepEqual(filed(state(tick)), r.drive.end, 'the car at the finish');
    assert.equal(h.digest('hex'), r.drive.digest, 'the whole state of the car and its wheels after every tick');
  });

  for (const run of r.runs) test(`${r.id}: the run "${run.name}" is the same, tick for tick`, () => {
    const st = stage(r.id), opt = run.options, dt = 1 / ref.run.ticksPerSecond, at = st.startS - run.start.back;
    const c = makeCar(st); placeCar(c, at, 0);
    if (run.start.roof) { const q = roadAt(st, at); c.q = qFromHeading(Math.atan2(q.tx, -q.tz), [0, -1, 0]); c.pos[1] += run.start.lift!; }
    for (let i = 0; i < run.start.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
    c.hold = false; c.events.length = 0;
    let rows = run.inputs;
    if (!rows) {      // a script: the same rows the bake tool made from it
      rows = Array.from({ length: run.ticks }, (): InputRow => [0, 0, 0, 1, 0, 0]);
      for (const g of run.script!) for (let t = g[0]; t <= g[1]; t++) rows[t - 1] = [g[2], g[3], g[4], g[5], g[6], 0];
      for (const sh of run.shifts!) rows[sh[0] - 1]![5] = sh[1];
    }
    const body = (t: number): Row => [t, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.vel[0], c.vel[1], c.vel[2], c.w[0], c.w[1], c.w[2], c.damage, c.pull, c.gear, c.rpm, c.steerAngle];
    const h = createHash('sha256'); h.update(fullState(c));
    const events: Row[] = [], checkpoints = [body(0)];
    for (let t = 1; t <= run.ticks; t++) {
      const row = rows[t - 1]!;
      if (row[5]) carShift(c, row[5]);
      carStep(c, { steer: row[0], throttle: row[1], brake: row[2], analog: !!row[3], handbrake: !!row[4] }, dt, opt);
      for (const e of c.events) events.push(eventRow(t, e));
      c.events.length = 0;
      h.update(fullState(c));
      if (t % run.checkpointEvery === 0) checkpoints.push(body(t));
    }
    sameRows(checkpoints, run.checkpoints, 'the car every ' + run.checkpointEvery + ' ticks');
    sameRows(events, run.events, 'shifts and hits');
    assert.equal(h.digest('hex'), run.digest, 'the whole state of the car and its wheels after every tick');
  });
}

test('a seed whose first layout crosses itself gives the road of the second try', () => {
  const r = ref.retry, road = buildStage({ ...STAGES.find(d => d.id === r.stage)!, seed: r.seed });
  assert.notEqual(r.layoutSeed, r.seed * 1000, 'the reference did need a second try');
  assert.deepEqual({ layoutSeed: road.seed, samples: road.n }, { layoutSeed: r.layoutSeed, samples: r.samples });
  assert.equal(digest(road.px, road.py, road.pz, road.hw, road.vref), r.digest, 'position, width and reference speed');
  assert.equal(digest(road.tx, road.tz, road.kap, road.bank, road.dl, road.dr), r.shape, 'direction, curvature, banking and ditches');
  assert.equal(textDigest(noteRows(road)), r.notes, 'every field of every note');
});

test.todo('the meshes of the land, the road and the gates have the digests in the reference: they come with the renderer');
