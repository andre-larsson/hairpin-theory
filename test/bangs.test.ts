// Anti-lag's bangs (src/game/bangs.ts): when they come, against the schedule written out again, and that the race says
// them in a run with anti-lag on and never with it off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import { makeCar } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';
import { CLASSIC, ELECTRIC, RALLY_CAR, type Vehicle } from '../src/sim/vehicle.ts';
import { BANGS, bangStep, createBangs } from '../src/game/bangs.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';

const ST = generateStage(STAGES[0]!);

test('off the throttle with the boost held, a bang now and then; not with the boost gone, on the throttle, in a car with no turbo or no engine', () => {
  /** The bangs in three seconds of a car at this throttle and boost. */
  const bangs = (vehicle: Vehicle, throttle: number, boost: number) => {
    const b = createBangs(), car = { spec: makeCar(ST, vehicle, EARTH).spec, throttle, boost }, got: { at: number; strength: number }[] = [];
    for (let k = 0; k < 180; k++) { const s = bangStep(b, car, 1 / 60); if (s) got.push({ at: (k + 1) / 60, strength: s }); }
    return got;
  };
  const held = bangs(RALLY_CAR, 0, 0.85);
  // none before the boost has been held for longer than a lift without anti-lag would hold it; then one every 0.09 to 0.26 s
  assert.ok(held[0]!.at > BANGS.after && held[0]!.at < BANGS.after + 0.05, `the first at ${held[0]!.at} s`);
  assert.ok(held.length >= (3 - BANGS.after) / (BANGS.every[1] + 1 / 60) - 1 && held.length <= (3 - BANGS.after) / BANGS.every[0] + 1, `${held.length} bangs`);
  for (let k = 1; k < held.length; k++) { const gap = held[k]!.at - held[k - 1]!.at; assert.ok(gap >= BANGS.every[0] - 1e-9 && gap <= BANGS.every[1] + 2 / 60, `a gap of ${gap} s`); }
  assert.ok(new Set(held.map(b => b.strength.toFixed(3))).size > 3, 'not all alike');
  assert.ok(held.every(b => b.strength >= 0.35 && b.strength <= 0.85));
  assert.equal(bangs(RALLY_CAR, 0, 0.3).length, 0, 'the boost gone');
  assert.equal(bangs(RALLY_CAR, 1, 1).length, 0, 'on the throttle');
  assert.equal(bangs(CLASSIC, 0, 0.85).length, 0, 'no turbo');
  assert.equal(bangs(ELECTRIC, 0, 0.85).length, 0, 'no engine');
  // the same in every run
  assert.deepEqual(bangs(RALLY_CAR, 0, 0.85), held);
});

test('the race says the bangs: flat out and then off the throttle, with anti-lag on; none with it off', () => {
  const count = (antilag: boolean): number => {
    const r = createRace(ST, RALLY_CAR, EARTH, { aids: true, auto: true, antilag });
    let n = 0;
    for (let k = 0; k < 900; k++) {
      // flat out for a second, then off for a second, over and over, once the count is done
      const on = r.phase !== 'run' || Math.floor(r.time) % 2 === 0;
      raceStep(r, { steer: 0, throttle: on ? 1 : 0, brake: 0 }, STEP);
      for (const e of r.events) if (e.type === 'bang') { n++; assert.ok(e.strength >= 0.35 && e.strength <= 0.85); }
      r.events.length = 0;
    }
    return n;
  };
  assert.ok(count(true) > 5, `${count(true)} bangs with anti-lag`);
  assert.equal(count(false), 0);
});

test('the flame at the pipe: from the pipe\'s end out along the back, gone after FLAME.for, as big as the bang', async () => {
  const { FLAME, buildFlame, flameSize } = await import('../src/render/models.ts');
  const d = buildFlame(), f = new Float32Array(d.verts.buffer, d.verts.byteOffset, d.verts.byteLength / 4);
  let zMin = Infinity, zMax = -Infinity, across = 0;
  for (let i = 0; i < d.nv; i++) { const x = f[i * 8]!, y = f[i * 8 + 1]!, z = f[i * 8 + 2]!; zMin = Math.min(zMin, z); zMax = Math.max(zMax, z); across = Math.max(across, Math.hypot(x, y)); }
  assert.deepEqual([zMin, zMax], [0, 1]); assert.ok(Math.abs(across - 0.08) < 1e-6, `${across}`);
  assert.equal(flameSize(0, 0.6), 0.6); assert.equal(flameSize(FLAME.for / 2, 0.6), 0.3);
  assert.equal(flameSize(FLAME.for, 0.6), 0); assert.equal(flameSize(-0.01, 0.6), 0);
  const { bangOf } = await import('../src/game/bangs.ts');
  assert.equal(bangOf([{ type: 'go' }, { type: 'bang', strength: 0.4 }, { type: 'bang', strength: 0.7 }]), 0.7); assert.equal(bangOf([]), 0);
});
