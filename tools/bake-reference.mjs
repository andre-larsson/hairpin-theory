// Bakes the reference that the port of the simulation must reproduce: Loose Gravel's three stages, driven by its
// own autopilot, on Earth. It runs Loose Gravel's headless sources as they are and writes one JSON file.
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

const FILES = ['01-util.js', '02-mesh.js', '03-stage.js', '04-world.js', '05-physics.js'];
// The same drive as Loose Gravel's tools/sim.mjs.
const RUN = { startOffset: -6, holdTicks: 60, ticksPerSecond: 60, skill: 0.9, aids: true, auto: true, maxTicks: 54000, checkpointEvery: 60 };

const args = process.argv.slice(2), from = args.find(a => !a.startsWith('--'));
const check = args.includes('--check'), tapeAt = args.includes('--tape') ? args[args.indexOf('--tape') + 1] : '';
if (!from || (args.includes('--tape') && (!tapeAt || tapeAt === from))) {
  console.error('usage: node tools/bake-reference.mjs <loose-gravel folder> [--check] [--tape <file>]');
  process.exit(2);
}
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'loose-gravel-earth.json');

const sha = data => createHash('sha256').update(data).digest('hex');
const sources = FILES.map(f => readFileSync(join(from, 'src', f), 'utf8'));
const literal = (re, what) => { const m = sources.join('\n').match(re); if (!m) throw new Error('Loose Gravel has no ' + what); return +m[1]; };

const baked = new Function('RUN', 'sha', sources.join('\n') + `
  const bytes = a => ArrayBuffer.isView(a) ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : new Uint8Array(Float64Array.from(a).buffer);
  const stages = [], tape = {};
  for (const def of STAGES) {
    const st = generateStage(def);
    const road = [];
    for (let k = 0; k <= 8; k++) { const i = Math.round((st.n - 1) * k / 8); road.push([i, st.px[i], st.py[i], st.pz[i], st.hw[i], st.vref[i]]); }
    const c = makeCar(st); placeCar(c, st.startS + RUN.startOffset, 0);
    const opt = { aids: RUN.aids, auto: RUN.auto }, dt = 1 / RUN.ticksPerSecond;
    for (let i = 0; i < RUN.holdTicks; i++) { c.hold = true; carStep(c, { steer: 0, throttle: 0, brake: 0 }, dt, opt); }
    c.hold = false;
    const state = tick => [tick, c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], c.s, c.rpm, c.gear];
    const checkpoints = [state(0)], inputs = [];
    let tick = 0, finishTick = null;
    while (tick < RUN.maxTicks) {
      const inp = autoDrive(c, RUN.skill);
      inputs.push(inp.steer, inp.throttle, inp.brake);
      carStep(c, inp, dt, opt); c.events.length = 0; tick++;
      if (tick % RUN.checkpointEvery === 0) checkpoints.push(state(tick));
      if (c.s >= st.finishS) { finishTick = tick; break; }
    }
    tape[def.id] = inputs;
    stages.push({
      id: def.id, surface: def.surface, seed: def.seed,
      stage: {
        samples: st.n, startS: st.startS, finishS: st.finishS, refTime: st.refTime,
        digest: sha(Buffer.concat([st.px, st.py, st.pz, st.hw, st.vref].map(a => Buffer.from(bytes(a))))),
        road,
      },
      notes: st.notes.map(n => [n.s, n.spoken]),
      drive: { finishTick, end: state(tick), checkpoints },
    });
  }
  return { stages, tape };`)(RUN, sha);

const reference = {
  about: 'Loose Gravel on Earth, driven by its own autopilot. Written by tools/bake-reference.mjs; do not edit by hand.',
  source: { files: Object.fromEntries(FILES.map((f, i) => [f, sha(sources[i])])), node: process.version, v8: process.versions.v8 },
  environment: { gravity: literal(/const GRAV = ([\d.]+)/, 'GRAV'), airDensity: literal(/0\.5 \* ([\d.]+) \* CAR\.cdA/, 'air density') },
  run: RUN,
  columns: {
    road: ['sample', 'x', 'y', 'z', 'halfWidth', 'referenceSpeed'],
    notes: ['s', 'spoken'],
    checkpoints: ['tick', 'x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 's', 'rpm', 'gear'],
  },
  stages: baked.stages,
};

// Two-space JSON, with each row of plain values on one line.
const plain = /\[\n\s+((?:(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false),\n\s+)*(?:-?[\d.e+-]+|"(?:[^"\\]|\\.)*"|null|true|false))\n\s+\]/g;
const text = JSON.stringify(reference, null, 2).replace(plain, (_, row) => '[' + row.replace(/,\n\s+/g, ', ') + ']') + '\n';

for (const s of reference.stages) console.log(s.id.padEnd(11), 'finish tick', s.drive.finishTick, ' checkpoints', s.drive.checkpoints.length, ' notes', s.notes.length, ' stage', s.stage.digest.slice(0, 12));
if (tapeAt) { mkdirSync(dirname(tapeAt), { recursive: true }); writeFileSync(tapeAt, JSON.stringify({ columns: ['steer', 'throttle', 'brake'], run: RUN, stages: baked.tape })); console.log('tape  ', tapeAt); }
if (check) {
  let old = ''; try { old = readFileSync(out, 'utf8'); } catch (e) { /* no file yet */ }
  if (old !== text) { console.error('the reference would change: ' + (old ? 'the bake differs from the file' : 'there is no file')); process.exit(1); }
  console.log('the reference is unchanged');
} else { writeFileSync(out, text); console.log('wrote  test/fixtures/loose-gravel-earth.json', (text.length / 1024).toFixed(0) + ' KB'); }
