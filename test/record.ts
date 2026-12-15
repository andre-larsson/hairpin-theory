// The reference: the three stages on Earth with the four-wheel-drive car, as this simulation and these race rules
// drove them. For each stage: the road, the pacenotes, the land and the scenery, the meshes, a drive by the
// autopilot, a few short runs that do what the drive does not, and whole races. tools/record.ts writes it with these
// functions, and the tests run the same functions again and compare, tick for tick and to the last bit.
import { createHash } from 'node:crypto';
import { EARTH } from '../src/sim/environment.ts';
import { STEP } from '../src/game/stepper.ts';
import { RESET_PENALTY, createRace, raceReset, raceShift, raceStep, type Race, type RaceEvent } from '../src/game/race.ts';
import { clamp, qFromHeading } from '../src/sim/util.ts';
import { STAGES, buildStage, gridH, roadAt, type Road, type Stage, type StageDef } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { buildPace, type Pace } from '../src/sim/pace.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { autoDrive, carShift, carStep, makeCar, placeCar, steerLock, type CarEvent, type Input } from '../src/sim/physics.ts';
import type { MeshData } from '../src/render/mesh.ts';
import { buildGateMesh, buildRoadMesh, buildTerrainMesh, type Chunk } from '../src/render/stage-mesh.ts';
import { fullState } from './support.ts';

export type Row = (number | string | null)[];
type InputRow = [steer: number, throttle: number, brake: number, analog: number, handbrake: number, shift: number];
type ScriptRow = [from: number, to: number, steer: number, throttle: number, brake: number, analog: number, handbrake: number];
export interface RefRun {
  name: string; start: { back: number; holdTicks: number; roof?: boolean; lift?: number }; options: { aids: boolean; auto: boolean };
  ticks: number; checkpointEvery: number;
  inputs?: InputRow[]; script?: ScriptRow[]; shifts?: [tick: number, dir: number][];
  events: Row[]; checkpoints: Row[]; digest: string;
}
export interface RefRace {
  name: string; options: { aids: boolean; auto: boolean }; skill: number; ticks: number; checkpointEvery: number;
  actions: Row[]; goTick: number; finishTick: number; doneTick: number;
  /** A rival who retired has no time (null; Infinity in the race). */
  time: number; penalty: number; splits: number[]; standings: [name: string, time: number | null][];
  events: Row[]; checkpoints: Row[]; digest: string;
}
export interface RefDrive { finishTick: number | null; end: Row; checkpoints: Row[]; events: Row[]; digest: string }
export interface RefStage {
  id: string; surface: string; seed: number;
  stage: { samples: number; startS: number; finishS: number; refTime: number; jumps: number[]; digest: string; road: Row[] };
  notes: Row[];
  drive: RefDrive;
  world: ReturnType<typeof worldOf>;
  meshes: ReturnType<typeof meshesOf>;
  runs: RefRun[];
  races: RefRace[];
}
export interface Reference {
  about: string;
  source: { node: string; v8: string };
  environment: { gravity: number; airDensity: number };
  run: typeof RUN;
  columns: Record<string, string[]>;
  stages: RefStage[];
  retry: ReturnType<typeof retryOf>;
}

export const FILE = new URL('./fixtures/reference-earth.json', import.meta.url);

// The drive: from 6 m before the start line, held for a second, then the autopilot at 0.9 of the pace.
export const RUN = { startOffset: -6, holdTicks: 60, ticksPerSecond: 60, skill: 0.9, aids: true, auto: true, maxTicks: 54000, checkpointEvery: 60 };

// The short runs. `back` is how far before the start line the car is placed. A script row is
// [from tick, to tick, steer, throttle, brake, analog, handbrake]; a shift is [tick, +1 or -1], as a key would give it.
interface RunDef { name: string; stages: 'all' | string[]; back: number; holdTicks: number; roof?: boolean; lift?: number; aids: boolean; auto: boolean; ticks: number; checkpointEvery: number; aim?: 'post'; script?: ScriptRow[]; shifts?: [number, number][] }
const KEYS: ScriptRow[] = [[1, 240, 0, 1, 0, 0, 0], [241, 270, -1, 1, 0, 0, 0], [271, 310, -1, 0, 0, 0, 1], [311, 350, 1, 1, 0, 0, 0], [351, 460, 0, 0, 1, 0, 0]];
export const RUNS: RunDef[] = [
  // steers at the left post of the start gate at full throttle, then brakes: the only run that hits an obstacle (from
  // 25 m before it since 2026-12-14, when frost-line's verge stopped holding a car by its speed: from 30 m the car came
  // through the snow too fast to turn onto the post, and passed it 1.4 m off)
  { name: 'post', stages: 'all', back: 25, holdTicks: 60, aids: true, auto: true, ticks: 300, checkpointEvery: 30, aim: 'post' },
  // keys, not a stick: full throttle, full left, the handbrake at speed, full right, full brake
  { name: 'keys', stages: 'all', back: 6, holdTicks: 60, aids: true, auto: true, ticks: 460, checkpointEvery: 30, script: KEYS, shifts: [] },
  { name: 'keys-no-aids', stages: 'all', back: 6, holdTicks: 60, aids: false, auto: true, ticks: 460, checkpointEvery: 30, script: KEYS, shifts: [] },
  // the manual gearbox: up twice (and once too soon, which the gearbox refuses), down to neutral and to reverse, back up
  { name: 'manual', stages: ['north-cut'], back: 6, holdTicks: 60, aids: true, auto: false, ticks: 520, checkpointEvery: 30,
    script: [[1, 200, 0, 1, 0, 1, 0], [201, 330, 0, 0, 1, 1, 0], [331, 450, 0.5, 1, 0, 1, 0], [451, 520, 0, 0, 1, 1, 0]],
    shifts: [[90, 1], [95, 1], [150, 1], [240, -1], [262, -1], [300, -1], [330, -1], [470, 1], [500, 1]] },
  // dropped on its roof from 5 m: the body meets the ground hard, with no wheel under it
  { name: 'roof', stages: ['north-cut'], back: -20, holdTicks: 0, roof: true, lift: 5, aids: true, auto: true, ticks: 300, checkpointEvery: 30, script: [], shifts: [] },
];

// The races. An action is [tick, what, ...]: it is done before that tick (ticks count from 1).
//   keys, up, down, left, right, space    the keys that are held from now on
//   key, code                             a key press: KeyR (reset), KeyE and KeyQ (shift)
//   place, s, d                           the car is put on the road at s, d metres to the right, standing
//   roof                                  the car is turned on its roof
//   turn, angle                           the car is turned to that angle from the way the road runs, in radians to the right
// A place may be given as { at, by }: a share of the stage (or, with no `at`, where the car is) and metres from it,
// and to the side as { beside }: metres beyond the edge of the road. The reference holds them in metres.
type Place = { at?: number; by: number } | { beside: number };
type ActionDef = [tick: number, what: string, ...rest: (number | string | Place)[]];
interface RaceDef { name: string; stages: 'all' | string[]; aids: boolean; auto: boolean; skill: number; maxTicks: number; after: number; checkpointEvery: number; actions: ActionDef[] }
const THIRD = 1 / 3;
export const RACES: RaceDef[] = [
  // the autopilot drives the whole stage
  { name: 'autopilot', stages: 'all', aids: true, auto: true, skill: 0.9, maxTicks: 60000, after: 120, checkpointEvery: 600, actions: [] },
  // everything that can go wrong, and the gearbox by hand
  { name: 'trouble', stages: ['north-cut'], aids: true, auto: false, skill: 0, maxTicks: 6000, after: 120, checkpointEvery: 60, actions: [
    [40, 'key', 'KeyR'],                               // no reset before the race runs
    [60, 'key', 'KeyE'], [90, 'key', 'KeyQ'],          // but the gearbox works in the countdown
    [100, 'keys', 1, 1, 1, 0, 0],                      // throttle, brake and steering through the countdown: the car is held, and only the throttle is taken
    [284, 'keys', 1, 0, 0, 0, 0],
    [363, 'key', 'KeyE'],                              // GO is at tick 283
    [484, 'key', 'KeyR'],                              // back on the road, 5 s
    [544, 'keys', 0, 0, 0, 0, 0],
    [545, 'place', { by: 0 }, 39],                     // 39 m to the side: off the road, 5 s
    [575, 'roof'],                                     // on the roof: rolled after 2.2 s, 5 s
    [775, 'turn', Math.PI], [775, 'keys', 1, 0, 0, 0, 0],      // the wrong way
    [1015, 'keys', 0, 1, 0, 0, 0],
    [1135, 'keys', 0, 0, 0, 0, 0],
    [1136, 'place', { by: 0 }, { beside: 2 }],         // standing beside the road: stuck after 3.5 s
    [1400, 'place', { at: 0, by: 60 }, -2], [1400, 'turn', 1.911], [1400, 'keys', 1, 0, 0, 0, 0],      // across the road, turned a little less than counts as the wrong way
    [1490, 'keys', 0, 1, 0, 0, 0],
    [1560, 'keys', 0, 0, 0, 0, 0],
    [1600, 'place', { at: THIRD, by: -40 }, 0], [1600, 'keys', 1, 0, 0, 0, 0],      // through the first split
    [1900, 'place', { at: 2 * THIRD, by: -40 }, 0],    // through the second
    [2200, 'place', { at: 1, by: -40 }, 0],            // and over the finish line
  ] },
];

// A seed for which the first layout crosses itself, so that the stage is built from a second try.
const RETRY = { stage: 'north-cut', seed: 28 };

// ---- hashing ----

/** The bytes of the arrays, hashed. A plain array counts as 64-bit floats. */
export function digest(...arrays: (ArrayBufferView | number[])[]): string {
  const h = createHash('sha256');
  for (const a of arrays) h.update(ArrayBuffer.isView(a) ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : new Uint8Array(Float64Array.from(a).buffer));
  return h.digest('hex');
}
export const textDigest = (v: unknown): string => createHash('sha256').update(JSON.stringify(v)).digest('hex');
/** As the value comes back from a JSON file: -0 is 0 and NaN is null. The digests have no such loss: they are of the bytes. */
export const filed = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ---- the stages ----

const built = new Map<string, Stage>(), paces = new Map<string, Pace>();
export function stageOf(id: string): Stage {
  let st = built.get(id);
  if (!st) { st = generateStage(STAGES.find(d => d.id === id)!); built.set(id, st); }
  return st;
}
export function paceOf(id: string): Pace {
  let p = paces.get(id);
  if (!p) { p = buildPace(stageOf(id), RALLY_CAR, EARTH); paces.set(id, p); }
  return p;
}
/** Nine samples along the road. */
const sampled = (st: Road): number[] => Array.from({ length: 9 }, (_, k) => Math.round((st.n - 1) * k / 8));
const noteRows = (st: Road): unknown[][] => st.notes.map(n => [n.s, n.s1, n.kind, n.dir, n.sev ?? null, n.text, n.sub, n.dist, n.link ?? null, n.icon, n.spoken]);

export function roadOf(st: Stage, pc: Pace): RefStage['stage'] {
  return {
    samples: st.n, startS: st.startS, finishS: st.finishS, refTime: pc.refTime, jumps: pc.jumps.map(j => j ? 1 : 0),
    digest: digest(st.px, st.py, st.pz, st.hw, pc.vref),
    road: sampled(st).map(i => [i, st.px[i]!, st.py[i]!, st.pz[i]!, st.hw[i]!, pc.vref[i]!]),
  };
}
export const notesOf = (st: Stage): Row[] => st.notes.map(n => [n.s, n.spoken]);

export function worldOf(st: Stage) {
  const g = st.grid;
  const segs = st.segs.map(s => s.type === 'c'
    ? [1, s.len, s.s0, s.s1, s.sev, s.dir, s.ang, s.rad, s.k0, s.k1, s.shape === 't' ? 1 : s.shape === 'o' ? 2 : 0, s.crest ? 1 : 0]
    : [0, s.len, s.s0, s.s1, -1, 0, 0, 0, 0, 0, 0, 0]);
  return {
    layoutSeed: st.seed, length: st.length, sizeX: st.sizeX, sizeZ: st.sizeZ, heading0: st.heading0,
    shape: digest(st.tx, st.tz, st.kap, st.bank, st.dl, st.dr),
    segments: { count: segs.length, digest: digest(segs.flat()) },
    crests: st.crests.map((c): Row => [c.s, c.h, c.w, c.corner ? 1 : 0]),
    notes: textDigest(noteRows(st)),
    // the ground 30 m right of the road
    grid: { nx: g.nx, nz: g.nz, digest: digest(g.h, g.dm), ground: sampled(st).map((i): Row => { const x = st.px[i]! - st.tz[i]! * 30, z = st.pz[i]! + st.tx[i]! * 30; return [i, x, z, gridH(st, x, z)]; }) },
    obstacles: { count: st.obst.list.length / 3, digest: digest(st.obst.list), cells: digest([...st.obst.map].flatMap(([key, l]) => [key, l.length, ...l])) },
    gates: st.gates.map((gt): Row => [gt.s, gt.w, gt.yl, gt.yr]),
    instances: Object.fromEntries(Object.entries(st.inst).map(([kind, t]) => [kind, { count: t.count, data: digest(t.data), ranges: digest([...t.ranges].flatMap(([key, x]) => [key, x[0], x[1]])) }])),
  };
}

export function meshesOf(st: Stage) {
  const mesh = (m: MeshData, chunks?: Chunk[]) => ({ vertices: m.nv, indices: m.ni, verts: digest(m.verts), idx: digest(m.idx), ...(chunks ? { chunks: digest(chunks.flatMap(c => [c.key ?? -1, c.x, c.y, c.z, c.r, c.off, c.count])) } : {}) });
  const land = buildTerrainMesh(st), road = buildRoadMesh(st);
  return { terrain: mesh(land.mesh, land.chunks), road: mesh(road.mesh, road.chunks), gates: mesh(buildGateMesh(st)) };
}

export function retryOf() {
  const road = buildStage({ ...STAGES.find(d => d.id === RETRY.stage)!, seed: RETRY.seed });
  return {
    stage: RETRY.stage, seed: RETRY.seed, layoutSeed: road.seed, samples: road.n,
    digest: digest(road.px, road.py, road.pz, road.hw, buildPace(road, RALLY_CAR, EARTH).vref),
    shape: digest(road.tx, road.tz, road.kap, road.bank, road.dl, road.dr),
    notes: textDigest(noteRows(road)),
  };
}

// ---- the drive and the runs ----

const eventRow = (t: number, e: CarEvent): Row => e.type === 'broke' ? [t, e.type, e.v, e.at] : [t, e.type, e.type === 'hit' ? e.v : null, e.type === 'hit' && e.ground ? 1 : 0];

/** The autopilot drives the stage from before the start line to the finish. */
export function driveOf(st: Stage, pc: Pace): RefDrive {
  const run = RUN, dt = 1 / run.ticksPerSecond, opt = { aids: run.aids, auto: run.auto };
  const c = makeCar(st, RALLY_CAR, EARTH); placeCar(c, st.startS + run.startOffset, 0);
  for (let i = 0; i < run.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
  c.hold = false; c.events.length = 0;
  const state = (tick: number): Row => [tick, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.s, c.rpm, c.gear];
  const h = createHash('sha256'); h.update(fullState(c));
  const checkpoints = [state(0)], events: Row[] = [];
  let tick = 0, finishTick: number | null = null;
  while (tick < run.maxTicks) {
    carStep(c, autoDrive(c, pc, run.skill), dt, opt); tick++;
    for (const e of c.events) events.push(eventRow(tick, e));
    c.events.length = 0;
    h.update(fullState(c));
    if (tick % run.checkpointEvery === 0) checkpoints.push(state(tick));
    if (c.s >= st.finishS) { finishTick = tick; break; }
  }
  return { finishTick, end: state(tick), checkpoints, events, digest: h.digest('hex') };
}

/** A short run. One of the reference's is run again from its inputs or its script; a new one aims at the post
 *  as it goes, and its inputs are kept. */
export function runOf(st: Stage, sc: RunDef | RefRun, seen: { handbrakeSpeed: number } = { handbrakeSpeed: 0 }): RefRun {
  const opt = 'options' in sc ? sc.options : { aids: sc.aids, auto: sc.auto }, start = 'start' in sc ? sc.start : { back: sc.back, holdTicks: sc.holdTicks, ...(sc.roof ? { roof: true, lift: sc.lift! } : {}) };
  const dt = STEP, at = st.startS - start.back, aim = 'aim' in sc && sc.aim === 'post';
  const c = makeCar(st, RALLY_CAR, EARTH); placeCar(c, at, 0);
  if (start.roof) { const q = roadAt(st, at); c.q = qFromHeading(Math.atan2(q.tx, -q.tz), [0, -1, 0]); c.pos[1] += start.lift!; }
  for (let i = 0; i < start.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
  c.hold = false; c.events.length = 0;
  let rows = 'inputs' in sc ? sc.inputs : undefined;
  if (!rows && !aim) {      // a script, as rows
    rows = Array.from({ length: sc.ticks }, (): InputRow => [0, 0, 0, 1, 0, 0]);
    for (const g of sc.script!) for (let t = g[0]; t <= g[1]; t++) rows[t - 1] = [g[2], g[3], g[4], g[5], g[6], 0];
    for (const s of sc.shifts!) rows[s[0] - 1]![5] = s[1];
  }
  const gate = st.gates[0]!, postX = gate.q.x + gate.q.tz * gate.w, postZ = gate.q.z - gate.q.tx * gate.w;
  const body = (t: number): Row => [t, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.vel[0], c.vel[1], c.vel[2], c.w[0], c.w[1], c.w[2], c.damage, c.pull, c.gear, c.rpm, c.steerAngle];
  const h = createHash('sha256'); h.update(fullState(c));
  const inputs: InputRow[] = [], events: Row[] = [], checkpoints = [body(0)];
  for (let t = 1; t <= sc.ticks; t++) {
    let row: InputRow;
    if (aim && !rows) {
      const dx = postX - c.pos[0], dz = postZ - c.pos[2], a = Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz);
      row = c.s < gate.s - 1 ? [clamp(a / steerLock(c, Math.max(0, c.speedF)) * 1.3, -1, 1), 1, 0, 1, 0, 0] : [0, 0, 1, 1, 0, 0];
      inputs.push(row);
    } else row = rows![t - 1]!;
    if (row[4] && !seen.handbrakeSpeed) seen.handbrakeSpeed = c.speed;
    if (row[5]) carShift(c, row[5]);
    carStep(c, { steer: row[0], throttle: row[1], brake: row[2], analog: !!row[3], handbrake: !!row[4] }, dt, opt);
    for (const e of c.events) events.push(eventRow(t, e));
    c.events.length = 0;
    h.update(fullState(c));
    if (t % sc.checkpointEvery === 0) checkpoints.push(body(t));
  }
  const how = 'inputs' in sc ? { inputs: sc.inputs! } : aim ? { inputs } : { script: sc.script!, shifts: sc.shifts! };
  return { name: sc.name, start, options: opt, ticks: sc.ticks, checkpointEvery: sc.checkpointEvery, ...how, events, checkpoints, digest: h.digest('hex') };
}

// ---- the races ----

const PHASE = { countdown: 0, run: 1, finish: 2, done: 3 };
/** The numbers of the race, in the order of columns.raceState. */
const raceState = (r: Race): number[] => [PHASE[r.phase], r.count, r.time, r.penalty, r.noteI, r.splits.length, r.flipT, r.idleT, r.wrongT, r.finishT, ...r.called.map(n => r.notes.indexOf(n))];
const raceEventRow = (t: number, e: RaceEvent): Row =>
  e.type === 'count' ? [t, 'count', e.n] : e.type === 'note' ? [t, 'note', e.note.spoken] : e.type === 'hit' ? [t, 'hit', e.v] : e.type === 'broke' ? [t, 'broke', e.at, e.v] : e.type === 'reset' ? [t, 'reset', e.why]
    : e.type === 'split' ? [t, 'split', e.index, e.time] : e.type === 'finish' ? [t, 'finish', e.time] : [t, e.type];

/** What a race was, and what it saw on the way: how often it warned, and for how many ticks the car was across
 *  the road, fast, just short of the wrong way. */
export interface Raced { race: Race; ref: RefRace; seen: { wrongWay: number; stuck: number; across: number } }

/** A race. One of the reference's is run again for as many ticks as it has; a new one runs until 2 s after the
 *  result, and its places are put in metres. */
export function raceOf(st: Stage, def: RaceDef | RefRace): Raced {
  const race = createRace(st, RALLY_CAR, EARTH, 'options' in def ? def.options : { aids: def.aids, auto: def.auto }), car = race.car, len = st.finishS - st.startS;
  let keys = [0, 0, 0, 0, 0];      // up, down, left, right, space
  const fromKeys = (): Input => ({ steer: keys[3]! - keys[2]!, throttle: keys[0]!, brake: keys[1]!, handbrake: !!keys[4], analog: false });
  const heading = (): number => { const q = roadAt(st, car.s); return Math.atan2(q.tx, -q.tz); };
  const act = (a: Row): void => {
    if (a[1] === 'keys') keys = a.slice(2) as number[];
    else if (a[1] === 'key') { if (a[2] === 'KeyR') raceReset(race); else raceShift(race, a[2] === 'KeyE' ? 1 : -1); }
    else if (a[1] === 'place') placeCar(car, a[2] as number, a[3] as number);
    else if (a[1] === 'roof') { car.q = qFromHeading(heading(), [0, -1, 0]); car.pos[1] += 1.2; }
    else if (a[1] === 'turn') car.q = qFromHeading(heading() + (a[2] as number), [0, 1, 0]);
    else throw new Error('no such action: ' + a[1]);
  };
  const metres = (a: ActionDef | Row): Row => {
    const b = a.slice() as unknown[];
    if (b[1] === 'place') {
      if (typeof b[2] === 'object') { const p = b[2] as { at?: number; by: number }; b[2] = (p.at == null ? car.s : st.startS + len * p.at) + p.by; }
      if (typeof b[3] === 'object') b[3] = roadAt(st, b[2] as number).hw + (b[3] as { beside: number }).beside;
    }
    return b as Row;
  };
  const h = createHash('sha256'), update = (): void => { h.update(fullState(car)); h.update(new Uint8Array(Float64Array.from(raceState(race)).buffer)); };
  const row = (t: number): Row => [t, ...raceState(race).slice(0, 10), car.s, car.d, car.speed, car.gear];
  update();
  const events: Row[] = [], checkpoints = [row(0)], todo = def.actions.slice(), actions: Row[] = [], seen = { wrongWay: 0, stuck: 0, across: 0 };
  const replay = 'ticks' in def, most = replay ? def.ticks : def.maxTicks, after = replay ? 0 : def.after;
  let t = 0, wrong = false, stuck = false, goTick = 0, finishTick = 0, doneTick = 0;
  while (t < most && !(!replay && doneTick && t >= doneTick + after)) {
    t++;
    while (todo.length && todo[0]![0] === t) { const a = metres(todo.shift()!); actions.push(a); act(a); }
    // the autopilot drives the race itself; before GO, and with no autopilot, the keys do
    raceStep(race, def.skill && race.phase === 'run' ? autoDrive(car, race.pace, def.skill) : fromKeys(), STEP);
    for (const e of race.events) {
      events.push(raceEventRow(t, e));
      if (e.type === 'go') goTick = t; else if (e.type === 'finish') finishTick = t; else if (e.type === 'done') doneTick = t;
    }
    race.events.length = 0;
    if (race.phase === 'run') { const q = roadAt(st, car.s), along = car.fwd[0] * q.tx + car.fwd[2] * q.tz; if (along > -0.35 && along < -0.3 && car.speedF > 3) seen.across++; }
    if (race.wrongWay !== wrong) { wrong = race.wrongWay; events.push([t, 'wrong-way', wrong ? 1 : 0]); if (wrong) seen.wrongWay++; }
    if (race.stuck !== stuck) { stuck = race.stuck; events.push([t, 'stuck', stuck ? 1 : 0]); if (stuck) seen.stuck++; }
    update();
    if (t % def.checkpointEvery === 0) checkpoints.push(row(t));
  }
  if (todo.length) throw new Error(`${st.def.id}, race ${def.name}: actions left over, from tick ${todo[0]![0]}`);
  const result = race.result;
  return {
    race, seen,
    ref: {
      name: def.name, options: 'options' in def ? def.options : { aids: def.aids, auto: def.auto }, skill: def.skill, ticks: t, checkpointEvery: def.checkpointEvery,
      actions, goTick, finishTick, doneTick, time: race.time, penalty: race.penalty, splits: race.splits.slice(),
      standings: result ? standingRows(result.standings) : [],
      events, checkpoints, digest: h.digest('hex'),
    },
  };
}

/** The standings as the reference keeps them: a rival who retired, with an infinite time, has null. */
export const standingRows = (st: readonly { name: string; time: number }[]): [string, number | null][] => st.map(s => [s.name, Number.isFinite(s.time) ? s.time : null]);

// ---- the whole reference ----

const forStage = (id: string) => (x: { stages: 'all' | string[] }): boolean => x.stages === 'all' || x.stages.includes(id);

/** Each run and race must do what it is there for; the recording stops if one does not. */
function purpose(id: string, run: RefRun, seen: { handbrakeSpeed: number }): void {
  const fail = (why: string): never => { throw new Error(`${id}, run ${run.name}: ${why}`); };
  const hits = run.events.filter(e => e[1] === 'hit'), shifts = run.events.filter(e => e[1] === 'shift').length, last = run.checkpoints.at(-1)!;
  if (run.name === 'post' && !(hits.some(e => !e[3]) && (last[14] as number) > 0)) fail('it did not hit the post');
  if (run.name.startsWith('keys') && !(seen.handbrakeSpeed > 10)) fail(`the handbrake came at ${seen.handbrakeSpeed.toFixed(1)} m/s, not at speed`);
  if (run.name === 'manual' && !(shifts === run.shifts!.length - 1 && run.checkpoints.some(r => r[16] === -1))) fail(shifts + ' shifts: it should refuse one and reach reverse');
  if (run.name === 'roof' && !(hits.some(e => e[3]) && (last[14] as number) > 0)) fail('the roof did not hit the ground hard');
}
function racePurpose(id: string, { race, ref, seen }: Raced): void {
  const fail = (why: string): never => { throw new Error(`${id}, race ${ref.name}: ${why}`); };
  if (!ref.doneTick || !race.result) fail('it did not come to a result');
  if (race.result!.time !== ref.time + ref.penalty) fail('the result is not the time and the penalties');
  if (ref.splits.length !== 2) fail('it has ' + ref.splits.length + ' splits');
  if (ref.name === 'autopilot' && (ref.penalty !== 0 || !ref.events.some(e => e[1] === 'note'))) fail('it took a penalty, or no pacenote was called');
  if (ref.name === 'trouble') {
    const resets = ref.events.filter(e => e[1] === 'reset').map(e => e[2]).join(' ');
    if (resets !== 'driver off-road rolled') fail('the resets were: ' + resets);
    if (ref.penalty !== 3 * RESET_PENALTY) fail('the penalty is ' + ref.penalty + ', not three resets\' worth');
    if (seen.wrongWay !== 1 || seen.stuck !== 1) fail(`wrong way ${seen.wrongWay} times, stuck ${seen.stuck} times`);
    if (seen.across < 30) fail('the car was across the road, fast, and just short of the wrong way for ' + seen.across + ' ticks only');
    if (ref.events.filter(e => e[1] === 'shift').length < 3) fail('the gearbox was not shifted by hand');
  }
}

/** Everything the reference holds about one stage, as this code does it now. */
export function recordStage(def: StageDef): RefStage {
  const st = stageOf(def.id), pc = paceOf(def.id);
  const runs = RUNS.filter(forStage(def.id)).map(sc => { const seen = { handbrakeSpeed: 0 }, run = runOf(st, sc, seen); purpose(def.id, run, seen); return run; });
  const races = RACES.filter(forStage(def.id)).map(r => raceOf(st, r));
  races.forEach(r => racePurpose(def.id, r));
  return {
    id: def.id, surface: def.surface, seed: def.seed,
    stage: roadOf(st, pc), notes: notesOf(st), drive: driveOf(st, pc), world: worldOf(st), meshes: meshesOf(st),
    runs, races: races.map(r => r.ref),
  };
}

export function record(): Reference {
  return {
    about: 'The three stages on Earth with the four-wheel-drive car, as this simulation and these race rules drove them: the roads, the land, the meshes, a drive by the autopilot, a few scripted runs, and races. Written by tools/record.ts; do not edit by hand.',
    source: { node: process.version, v8: process.versions.v8 },
    environment: { gravity: EARTH.gravity, airDensity: EARTH.airDensity },
    run: RUN,
    columns: {
      road: ['sample', 'x', 'y', 'z', 'halfWidth', 'referenceSpeed'],
      notes: ['s', 'spoken'],
      checkpoints: ['tick', 'x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 's', 'rpm', 'gear'],
      events: ['tick', 'type', 'speed', 'ground'],
      ground: ['sample', 'x', 'z', 'height'],
      crests: ['s', 'height', 'halfLength', 'onCorner'],
      gates: ['s', 'halfWidth', 'groundLeft', 'groundRight'],
      runScript: ['fromTick', 'toTick', 'steer', 'throttle', 'brake', 'analog', 'handbrake'],
      runShifts: ['tick', 'direction'],
      runInputs: ['steer', 'throttle', 'brake', 'analog', 'handbrake', 'shift'],
      runCheckpoints: ['tick', 'x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'damage', 'pull', 'gear', 'rpm', 'steerAngle'],
      digestState: STATE_NAMES,
      raceState: ['phase', 'count', 'time', 'penalty', 'nextNote', 'splits', 'flipT', 'idleT', 'wrongT', 'finishT', '...the notes that are called, by their place in the list'],
      raceCheckpoints: ['tick', 'phase', 'count', 'time', 'penalty', 'nextNote', 'splits', 'flipT', 'idleT', 'wrongT', 'finishT', 's', 'd', 'speed', 'gear'],
      raceActions: ['tick', 'what', '...'],
      raceEvents: ['tick', 'type', '...'],
      standings: ['name', 'time'],
    },
    stages: STAGES.map(recordStage),
    retry: retryOf(),
  };
}

/** What fullState hashes after every tick, by name. */
export const STATE_NAMES = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz',
  'steer', 'steerAngle', 'throttle', 'brake', 'handbrake', 'gear', 'shiftT', 'rpm', 'boost', 'hold', 'damage', 'pull',
  's', 'd', 'hint', 'speed', 'speedF', 'slide', 'spin', 'air', 'onGround',
  ...[0, 1, 2, 3].flatMap(i => ['omega', 'angle', 'comp', 'load', 'contact', 'hint', 'zone', 'slip', 'slipX', 'slipY', 'lagY', 'heap', 'cpx', 'cpy', 'cpz'].map(n => 'wheel' + i + '.' + n)),
  ...[0, 1, 2, 3].map(i => 'parts.flat' + i), ...[0, 1, 2, 3].map(i => 'parts.damper' + i), 'parts.rearToe0', 'parts.rearToe1',
  'parts.radiator', 'parts.coolant', 'parts.gearbox', 'parts.lost'];

/** Two-space JSON, with each row of plain values on one line. */
export function serialize(reference: Reference): string {
  const plain = /\[\n\s+((?:(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false),\n\s+)*(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false))\n\s+\]/g;
  return JSON.stringify(reference, null, 2).replace(plain, (_, row: string) => '[' + row.replace(/,\n\s+/g, ', ') + ']') + '\n';
}
