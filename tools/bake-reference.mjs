// Bakes the reference that the simulation and the race rules must reproduce: Loose Gravel's three stages on Earth.
// For each stage: the road, the pacenotes, the land and the scenery, the drive by its own autopilot, a few short
// scripted runs that do what the drive does not (hit a post, steer with keys, pull the handbrake, shift by hand,
// land on the roof), digests of the three meshes, and whole races under Loose Gravel's own rules (bake-race.mjs).
// It runs Loose Gravel's sources as they are and writes one file.
//
//   node tools/bake-reference.mjs <loose-gravel folder>            write test/fixtures/loose-gravel-earth.json
//   node tools/bake-reference.mjs <loose-gravel folder> --check    bake again and fail if the file would change
//   node tools/bake-reference.mjs <loose-gravel folder> --tape out/tape.json
//                                                                  also write every input the autopilot gave
//
// The numbers hold for the JavaScript engine that baked them (the file records it). The same inputs give a
// different drive on another engine, so bake and test on the Node version in .nvmrc.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RACE_FILE, bakeRaces } from './bake-race.mjs';

const FILES = ['01-util.js', '02-mesh.js', '03-stage.js', '04-world.js', '05-physics.js'];
// The same drive as Loose Gravel's tools/sim.mjs.
const RUN = { startOffset: -6, holdTicks: 60, ticksPerSecond: 60, skill: 0.9, aids: true, auto: true, maxTicks: 54000, checkpointEvery: 60 };

// The scripted runs. `back` is how far before the start line the car is placed. A script row is
// [from tick, to tick, steer, throttle, brake, analog, handbrake]; a shift is [tick, +1 or -1], as a key would give it.
const KEYS = [[1, 240, 0, 1, 0, 0, 0], [241, 270, -1, 1, 0, 0, 0], [271, 310, -1, 0, 0, 0, 1], [311, 350, 1, 1, 0, 0, 0], [351, 460, 0, 0, 1, 0, 0]];
const SCRIPTS = [
  // steers at the left post of the start gate at full throttle, then brakes: the only run that hits an obstacle
  { name: 'post', stages: 'all', back: 30, holdTicks: 60, aids: true, auto: true, ticks: 300, checkpointEvery: 30, aim: 'post' },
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
// A seed for which the first layout crosses itself, so that the stage is built from a second try.
const RETRY = { stage: 'north-cut', seed: 28 };

// What is hashed after every tick, so that a run is compared tick for tick and to the last bit, signed zeros too.
const STATE = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz',
  'steer', 'steerAngle', 'throttle', 'brake', 'handbrake', 'gear', 'shiftT', 'rpm', 'boost', 'hold', 'damage', 'pull',
  's', 'd', 'hint', 'speed', 'speedF', 'slide', 'spin', 'air', 'onGround',
  ...[0, 1, 2, 3].flatMap(i => ['omega', 'angle', 'comp', 'load', 'contact', 'hint', 'zone', 'slip', 'slipX', 'slipY', 'cpx', 'cpy', 'cpz'].map(n => 'wheel' + i + '.' + n))];

const args = process.argv.slice(2), from = args.find(a => !a.startsWith('--'));
const check = args.includes('--check'), tapeAt = args.includes('--tape') ? args[args.indexOf('--tape') + 1] : '';
if (!from || (args.includes('--tape') && (!tapeAt || tapeAt === from))) {
  console.error('usage: node tools/bake-reference.mjs <loose-gravel folder> [--check] [--tape <file>]');
  process.exit(2);
}
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'loose-gravel-earth.json');

const sha = data => createHash('sha256').update(data).digest('hex');
const sources = FILES.map(f => readFileSync(join(from, 'src', f), 'utf8')), raceSource = readFileSync(join(from, 'src', RACE_FILE), 'utf8');
const literal = (re, what) => { const m = sources.join('\n').match(re); if (!m) throw new Error('Loose Gravel has no ' + what); return +m[1]; };

const baked = new Function('RUN', 'SCRIPTS', 'RETRY', 'N_STATE', 'sha', 'createHash', sources.join('\n') + `
  const bytes = a => ArrayBuffer.isView(a) ? Buffer.from(a.buffer, a.byteOffset, a.byteLength) : Buffer.from(Float64Array.from(a).buffer);
  const digest = (...arrays) => sha(Buffer.concat(arrays.map(bytes)));
  const dt = 1 / RUN.ticksPerSecond;
  const noteRows = st => st.notes.map(n => [n.s, n.s1, n.kind, n.dir, n.sev ?? null, n.text, n.sub, n.dist, n.link ?? null, n.icon, n.spoken]);
  const eventRow = (t, e) => [t, e.type, e.v ?? null, e.ground ? 1 : 0];

  // every number of the car and its wheels, in the order of STATE
  const buf = new Float64Array(N_STATE), raw = new Uint8Array(buf.buffer);
  function fullState(c) {
    let k = 0;
    buf[k++] = c.pos[0]; buf[k++] = c.pos[1]; buf[k++] = c.pos[2]; buf[k++] = c.q[0]; buf[k++] = c.q[1]; buf[k++] = c.q[2]; buf[k++] = c.q[3];
    buf[k++] = c.vel[0]; buf[k++] = c.vel[1]; buf[k++] = c.vel[2]; buf[k++] = c.w[0]; buf[k++] = c.w[1]; buf[k++] = c.w[2];
    buf[k++] = c.steer; buf[k++] = c.steerAngle; buf[k++] = c.throttle; buf[k++] = c.brake; buf[k++] = c.handbrake ? 1 : 0; buf[k++] = c.gear; buf[k++] = c.shiftT; buf[k++] = c.rpm; buf[k++] = c.boost; buf[k++] = c.hold ? 1 : 0; buf[k++] = c.damage; buf[k++] = c.pull;
    buf[k++] = c.s; buf[k++] = c.d; buf[k++] = c.hint; buf[k++] = c.speed; buf[k++] = c.speedF; buf[k++] = c.slide; buf[k++] = c.spin; buf[k++] = c.air; buf[k++] = c.onGround;
    for (const w of c.wheel) { buf[k++] = w.omega; buf[k++] = w.angle; buf[k++] = w.comp; buf[k++] = w.load; buf[k++] = w.contact ? 1 : 0; buf[k++] = w.hint; buf[k++] = w.zone; buf[k++] = w.slip; buf[k++] = w.slipX; buf[k++] = w.slipY; buf[k++] = w.cpx; buf[k++] = w.cpy; buf[k++] = w.cpz; }
    if (k !== N_STATE) throw new Error('the state has ' + k + ' numbers, not ' + N_STATE);
    return raw;
  }

  // one scripted run on one stage
  function scripted(st, sc) {
    const opt = { aids: sc.aids, auto: sc.auto }, at = st.startS - sc.back;
    const c = makeCar(st); placeCar(c, at, 0);
    if (sc.roof) { const q = roadAt(st, at); c.q = qFromHeading(Math.atan2(q.tx, -q.tz), [0, -1, 0]); c.pos[1] += sc.lift; }
    for (let i = 0; i < sc.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
    c.hold = false; c.events.length = 0;
    let rows = null;
    if (!sc.aim) {
      rows = Array.from({ length: sc.ticks }, () => [0, 0, 0, 1, 0, 0]);
      for (const g of sc.script) for (let t = g[0]; t <= g[1]; t++) rows[t - 1] = [g[2], g[3], g[4], g[5], g[6], 0];
      for (const s of sc.shifts) rows[s[0] - 1][5] = s[1];
    }
    const gate = st.gates[0], postX = gate.q.x + gate.q.tz * gate.w, postZ = gate.q.z - gate.q.tx * gate.w;
    const body = t => [t, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.vel[0], c.vel[1], c.vel[2], c.w[0], c.w[1], c.w[2], c.damage, c.pull, c.gear, c.rpm, c.steerAngle];
    const h = createHash('sha256'); h.update(fullState(c));
    const inputs = [], events = [], checkpoints = [body(0)], seen = { minGear: c.gear, handbrakeSpeed: 0, upsideDown: c.up[1] < 0 || !!sc.roof };
    for (let t = 1; t <= sc.ticks; t++) {
      let row;
      if (sc.aim) {
        const dx = postX - c.pos[0], dz = postZ - c.pos[2], aim = Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz);
        row = c.s < gate.s - 1 ? [clamp(aim / steerLock(c, Math.max(0, c.speedF)) * 1.3, -1, 1), 1, 0, 1, 0, 0] : [0, 0, 1, 1, 0, 0];
        inputs.push(row);
      } else row = rows[t - 1];
      if (row[4] && !seen.handbrakeSpeed) seen.handbrakeSpeed = c.speed;
      if (row[5]) carShift(c, row[5]);
      carStep(c, { steer: row[0], throttle: row[1], brake: row[2], analog: !!row[3], handbrake: !!row[4] }, dt, opt);
      for (const e of c.events) events.push(eventRow(t, e));
      c.events.length = 0;
      h.update(fullState(c));
      seen.minGear = Math.min(seen.minGear, c.gear);
      if (t % sc.checkpointEvery === 0) checkpoints.push(body(t));
    }
    // each run must do what it is there for
    const hits = events.filter(e => e[1] === 'hit'), shifts = events.filter(e => e[1] === 'shift').length;
    const fail = why => { throw new Error(st.def.id + ', run ' + sc.name + ': ' + why); };
    if (sc.name === 'post' && !(hits.some(e => !e[3]) && c.damage > 0)) fail('it did not hit the post');
    if (sc.name.startsWith('keys') && !(seen.handbrakeSpeed > 10)) fail('the handbrake came at ' + seen.handbrakeSpeed.toFixed(1) + ' m/s, not at speed');
    if (sc.name === 'manual' && !(shifts === sc.shifts.length - 1 && seen.minGear === -1)) fail(shifts + ' shifts and lowest gear ' + seen.minGear + ': it should refuse one shift and reach reverse');
    if (sc.name === 'roof' && !(hits.some(e => e[3]) && c.damage > 0)) fail('the roof did not hit the ground hard');
    const start = { back: sc.back, holdTicks: sc.holdTicks, ...(sc.roof ? { roof: true, lift: sc.lift } : {}) };
    return { name: sc.name, start, options: opt, ticks: sc.ticks, checkpointEvery: sc.checkpointEvery, ...(sc.aim ? { inputs } : { script: sc.script, shifts: sc.shifts }), events, checkpoints, digest: h.digest('hex') };
  }

  const stages = [], tape = {};
  for (const def of STAGES) {
    const st = generateStage(def), g = st.grid, opt = { aids: RUN.aids, auto: RUN.auto };
    const road = [], ground = [];
    for (let k = 0; k <= 8; k++) {
      const i = Math.round((st.n - 1) * k / 8); road.push([i, st.px[i], st.py[i], st.pz[i], st.hw[i], st.vref[i]]);
      const x = st.px[i] - st.tz[i] * 30, z = st.pz[i] + st.tx[i] * 30; ground.push([i, x, z, gridH(st, x, z)]);      // 30 m right of the road
    }
    const segRows = st.segs.map(s => [s.type === 'c' ? 1 : 0, s.len, s.s0, s.s1, s.sev ?? -1, s.dir ?? 0, s.ang ?? 0, s.rad ?? 0, s.k0 ?? 0, s.k1 ?? 0, s.shape === 't' ? 1 : s.shape === 'o' ? 2 : 0, s.crest ? 1 : 0]);
    const instances = {};
    for (const type in st.inst) { const t = st.inst[type]; instances[type] = { count: t.count, data: digest(t.data), ranges: digest([...t.ranges].flatMap(([key, r]) => [key, r[0], r[1]])) }; }
    const world = {
      layoutSeed: st.seed, length: st.length, sizeX: st.sizeX, sizeZ: st.sizeZ, heading0: st.heading0,
      shape: digest(st.tx, st.tz, st.kap, st.bank, st.dl, st.dr),
      segments: { count: st.segs.length, digest: digest(segRows.flat()) },
      crests: st.crests.map(c => [c.s, c.h, c.w, c.jump ? 1 : 0, c.corner ? 1 : 0]),
      notes: sha(JSON.stringify(noteRows(st))),
      grid: { nx: g.nx, nz: g.nz, digest: digest(g.h, g.dm), ground },
      obstacles: { count: st.obst.list.length / 3, digest: digest(st.obst.list), cells: digest([...st.obst.map].flatMap(([key, l]) => [key, l.length, ...l])) },
      gates: st.gates.map(gt => [gt.s, gt.w, gt.yl, gt.yr]),
      instances,
    };
    // the meshes are not ported with the simulation; their digests are here for the day they are
    const mesh = (m, chunks) => ({ vertices: m.nv, indices: m.ni, verts: digest(m.verts), idx: digest(m.idx), ...(chunks ? { chunks: digest(chunks.flatMap(c => [c.key ?? -1, c.x, c.y, c.z, c.r, c.off, c.count])) } : {}) });
    const tm = buildTerrainMesh(st), rm = buildRoadMesh(st);
    const meshes = { terrain: mesh(tm.mesh, tm.chunks), road: mesh(rm.mesh, rm.chunks), gates: mesh(buildGateMesh(st)) };

    // the drive
    const c = makeCar(st); placeCar(c, st.startS + RUN.startOffset, 0);
    for (let i = 0; i < RUN.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
    c.hold = false; c.events.length = 0;
    const state = tick => [tick, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.s, c.rpm, c.gear];
    const h = createHash('sha256'); h.update(fullState(c));
    const checkpoints = [state(0)], inputs = [], events = [];
    let tick = 0, finishTick = null;
    while (tick < RUN.maxTicks) {
      const inp = autoDrive(c, RUN.skill);
      inputs.push(inp.steer, inp.throttle, inp.brake);
      carStep(c, inp, dt, opt); tick++;
      for (const e of c.events) events.push(eventRow(tick, e));
      c.events.length = 0;
      h.update(fullState(c));
      if (tick % RUN.checkpointEvery === 0) checkpoints.push(state(tick));
      if (c.s >= st.finishS) { finishTick = tick; break; }
    }
    tape[def.id] = inputs;

    stages.push({
      id: def.id, surface: def.surface, seed: def.seed,
      stage: {
        samples: st.n, startS: st.startS, finishS: st.finishS, refTime: st.refTime,
        digest: digest(st.px, st.py, st.pz, st.hw, st.vref),
        road,
      },
      notes: st.notes.map(n => [n.s, n.spoken]),
      drive: { finishTick, end: state(tick), checkpoints, events, digest: h.digest('hex') },
      world, meshes,
      runs: SCRIPTS.filter(sc => sc.stages === 'all' || sc.stages.includes(def.id)).map(sc => scripted(st, sc)),
    });
  }

  // a road that needs a second try
  const rdef = Object.assign({}, STAGES.find(d => d.id === RETRY.stage), { seed: RETRY.seed }), rs = buildStage(rdef);
  if (rs.seed === rdef.seed * 1000) throw new Error('seed ' + RETRY.seed + ' needed no second try');
  const retry = { stage: RETRY.stage, seed: RETRY.seed, layoutSeed: rs.seed, samples: rs.n, digest: digest(rs.px, rs.py, rs.pz, rs.hw, rs.vref), shape: digest(rs.tx, rs.tz, rs.kap, rs.bank, rs.dl, rs.dr), notes: sha(JSON.stringify(noteRows(rs))) };
  return { stages, tape, retry };`)(RUN, SCRIPTS, RETRY, STATE.length, sha, createHash);

const reference = {
  about: 'Loose Gravel on Earth: its stages, a drive by its own autopilot, a few scripted runs, and races under its own rules. Written by tools/bake-reference.mjs; do not edit by hand.',
  source: { files: Object.fromEntries([...FILES.map((f, i) => [f, sha(sources[i])]), [RACE_FILE, sha(raceSource)]]), node: process.version, v8: process.versions.v8 },
  environment: { gravity: literal(/const GRAV = ([\d.]+)/, 'GRAV'), airDensity: literal(/0\.5 \* ([\d.]+) \* CAR\.cdA/, 'air density') },
  run: RUN,
  columns: {
    road: ['sample', 'x', 'y', 'z', 'halfWidth', 'referenceSpeed'],
    notes: ['s', 'spoken'],
    checkpoints: ['tick', 'x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 's', 'rpm', 'gear'],
    events: ['tick', 'type', 'speed', 'ground'],
    ground: ['sample', 'x', 'z', 'height'],
    crests: ['s', 'height', 'halfLength', 'jump', 'onCorner'],
    gates: ['s', 'halfWidth', 'groundLeft', 'groundRight'],
    runScript: ['fromTick', 'toTick', 'steer', 'throttle', 'brake', 'analog', 'handbrake'],
    runShifts: ['tick', 'direction'],
    runInputs: ['steer', 'throttle', 'brake', 'analog', 'handbrake', 'shift'],
    runCheckpoints: ['tick', 'x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'damage', 'pull', 'gear', 'rpm', 'steerAngle'],
    digestState: STATE,
    raceState: ['phase', 'count', 'time', 'penalty', 'nextNote', 'splits', 'flipT', 'idleT', 'wrongT', 'finishT', '...the notes that are called, by their place in the list'],
    raceCheckpoints: ['tick', 'phase', 'count', 'time', 'penalty', 'nextNote', 'splits', 'flipT', 'idleT', 'wrongT', 'finishT', 's', 'd', 'speed', 'gear'],
    raceActions: ['tick', 'what', '...'],
    raceEvents: ['tick', 'type', '...'],
    standings: ['name', 'time'],
  },
  stages: baked.stages.map(s => ({ ...s, races: bakeRaces(s.id, [...sources, raceSource], STATE.length) })),
  retry: baked.retry,
};

// Two-space JSON, with each row of plain values on one line.
const plain = /\[\n\s+((?:(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false),\n\s+)*(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false))\n\s+\]/g;
const text = JSON.stringify(reference, null, 2).replace(plain, (_, row) => '[' + row.replace(/,\n\s+/g, ', ') + ']') + '\n';

for (const s of reference.stages) {
  console.log(s.id.padEnd(11), 'finish tick', s.drive.finishTick, ' events in the drive', s.drive.events.length, ' obstacles', s.world.obstacles.count);
  for (const r of s.races) console.log('  race ' + r.name.padEnd(10), 'GO at tick', r.goTick + ', finish at', r.finishTick + ', result at', r.doneTick + ', time', r.time.toFixed(3), '+', r.penalty, 's, splits', r.splits.map(x => x.toFixed(2)).join(' '), ' events', r.events.length);
  for (const r of s.runs) console.log('  ' + r.name.padEnd(13), r.ticks + ' ticks,', r.events.filter(e => e[1] === 'hit' && !e[3]).length, 'obstacle hits,', r.events.filter(e => e[1] === 'hit' && e[3]).length, 'ground hits,', r.events.filter(e => e[1] === 'shift').length, 'shifts, damage', r.checkpoints.at(-1)[14].toFixed(3));
}
console.log('retry      ', reference.retry.stage, 'with seed', reference.retry.seed, 'is built from layout', reference.retry.layoutSeed);
if (tapeAt) { mkdirSync(dirname(tapeAt), { recursive: true }); writeFileSync(tapeAt, JSON.stringify({ columns: ['steer', 'throttle', 'brake'], run: RUN, stages: baked.tape })); console.log('tape  ', tapeAt); }
if (check) {
  let old = ''; try { old = readFileSync(out, 'utf8'); } catch (e) { /* no file yet */ }
  if (old !== text) { console.error('the reference would change: ' + (old ? 'the bake differs from the file' : 'there is no file')); process.exit(1); }
  console.log('the reference is unchanged');
} else { writeFileSync(out, text); console.log('wrote  test/fixtures/loose-gravel-earth.json', (text.length / 1024).toFixed(0) + ' KB'); }
