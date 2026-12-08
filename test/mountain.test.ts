// The mountain stage (MOUNTAIN_STAGES in src/sim/stage.ts): a long descent down a valley, modelled on the Col de
// Turini, there to ask the brakes for what a real stage asks of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH } from '../src/sim/environment.ts';
import { COURSES, DOME_STAGES, DS, MOUNTAIN_STAGES, STAGES, gridH, roadAt, type Stage } from '../src/sim/stage.ts';
import { VEHICLES } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { buildFarLand } from '../src/render/far-land.ts';
import { autopilot } from './support.ts';

const def = MOUNTAIN_STAGES[0]!, st: Stage = generateStage(def);
const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

test('the mountain stage is its own: the reference\'s stages and the domes keep their numbers in the address', () => {
  assert.deepEqual(STAGES.map(s => s.id), ['north-cut', 'frost-line', 'ridge-road']);
  assert.deepEqual(COURSES.slice(0, 6), [...STAGES, ...DOME_STAGES, ...MOUNTAIN_STAGES]);
  assert.equal(COURSES.indexOf(def), 5);
});

test('it falls 7.2% on average, as the Col de Turini does, and never more than 10% over 50 m, nor climbs', () => {
  const i0 = Math.round(st.startS / DS), i1 = Math.round(st.finishS / DS), w = Math.round(50 / DS);
  const drop = st.py[i0]! - st.py[i1]!, grade = drop / (st.finishS - st.startS);
  assert.ok(grade > 0.07 && grade < 0.074, `on average ${(grade * 100).toFixed(2)}%`);
  for (let i = i0 + w; i <= i1; i++) {
    const g = (st.py[i]! - st.py[i - w]!) / 50;
    assert.ok(g > -0.1 && g < 0.01, `${(g * 100).toFixed(1)}% at ${(i * DS).toFixed(0)} m`);
  }
});

test('its valley\'s walls rise beside the road, and the valley goes on past both ends of it', () => {
  // 150 m to either side of the road, the land stands well above it
  let high = 0, n = 0;
  for (let s = st.startS + 200; s < st.finishS - 200; s += 500) {
    const q = roadAt(st, s);
    for (const side of [-1, 1]) {
      const y = gridH(st, q.x - q.tz * 150 * side, q.z + q.tx * 150 * side);
      if (y === y) { n++; if (y > q.y + 20) high++; }
    }
  }
  // (not all: where the road comes back on itself in hairpins, another leg of it runs 150 m off)
  assert.ok(n > 20 && high >= 0.75 * n, `${high} of ${n} points 150 m off the road stand 20 m above it`);
  // the far land past the finish is lower than the finish, and past the start higher than the start
  const far = buildFarLand(st)!, nv = far.mesh.nv, f = new Float32Array(far.mesh.verts.buffer, far.mesh.verts.byteOffset, nv * 8);
  const heightNear = (x: number, z: number): number => {
    let best = Infinity, y = NaN;
    for (let k = 0; k < nv; k++) { const d = (f[k * 8]! - x) ** 2 + (f[k * 8 + 2]! - z) ** 2; if (d < best) { best = d; y = f[k * 8 + 1]!; } }
    return y;
  };
  const a = roadAt(st, st.startS), b = roadAt(st, st.finishS), l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
  assert.ok(heightNear(b.x + ux * 2000, b.z + uz * 2000) < b.y - 100, 'the valley falls on past the finish');
  assert.ok(heightNear(a.x - ux * 2000, a.z - uz * 2000) > a.y + 100, 'and rises on past the start');
});

test('the autopilot drives it in every car with no reset and no damage, with the brakes hotter than on any flat stage', () => {
  // the descent itself, without its ice and its damp (test/patches.test.ts drives it with them): over the ice the pace
  // is slower, and the brakes of the rear-wheel-drive car stay at 297 °C
  const bare: Stage = { ...st, patch: undefined };
  for (const vehicle of VEHICLES) {
    const r = createRace(bare, vehicle, EARTH, { aids: true, auto: true }), drive = autopilot(0.9);
    let t = 0, resets = 0, hot = 0;
    while (r.phase !== 'done' && t < 60000) {
      raceStep(r, r.phase === 'run' ? drive(r) : IDLE, STEP); t++;
      for (const e of r.events) if (e.type === 'reset') resets++;
      r.events.length = 0;
      for (const w of r.car.wheel) hot = Math.max(hot, w.brakeTemp);
    }
    assert.ok(r.result, vehicle.id + ': finished');
    assert.equal(resets, 0, vehicle.id); assert.equal(r.car.damage, 0, vehicle.id);
    const k = r.result.time / r.pace.refTime;
    assert.ok(k > 1.08 && k < 1.15, `${vehicle.id}: ${k.toFixed(3)} times the pace`);
    // on the flat stages on Earth no brake passes 330 °C; here they do, and none fades (650 °C) at this pace
    assert.ok(hot > 273.15 + 300 && hot < 273.15 + 600, `${vehicle.id}: the hottest brake ${(hot - 273.15).toFixed(0)} °C`);
    // after the result the car is brought to a stop on the slope, and held there
    for (let i = 0; i < 300; i++) { raceStep(r, IDLE, STEP); r.events.length = 0; }
    const s = r.car.s;
    for (let i = 0; i < 600; i++) { raceStep(r, IDLE, STEP); r.events.length = 0; }
    assert.ok(Math.abs(r.car.s - s) < 0.5 && r.car.s > bare.finishS && r.car.s < bare.length, `${vehicle.id}: parked at ${(r.car.s - bare.finishS).toFixed(1)} m past the finish, and moved ${(r.car.s - s).toFixed(2)} m in 10 s`);
  }
});
