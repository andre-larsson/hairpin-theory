// The dust and the stones that the wheels throw (src/render/dust.ts), against the closed forms they are made of: a
// thrown stone's parabola where there is no air, Stokes's settling speed with Cunningham's correction where there is,
// and AP-42's emission.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, MARS, MOON, TITAN, inConditions } from '../src/sim/environment.ts';
import { STAGES } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import {
  EDDY, PUFF_SIZE, STONE, createDust, cunningham, dragTime, dustAir, dustOf, dustPerMetre, moveGrain, puffDepth, puffSize, raiseDust, settlingSpeed, type Grain,
} from '../src/render/dust.ts';
import { autopilot } from './support.ts';

const close = (a: number, b: number, rel: number, what: string): void => assert.ok(Math.abs(a / b - 1) < rel, `${what}: ${a}, not ${b}`);
const FINE: Grain = { d: 10e-6, rho: 2650, albedo: [0.4, 0.4, 0.4] };

test('where there is no air a grain flies as a thrown stone: a parabola under the world\'s gravity', () => {
  const a = dustAir(MOON), p = new Float32Array([1, 2, 3, 4, 5, -6]), dt = 1 / 60, n = 120, t = n * dt;
  assert.equal(dragTime(FINE, a, 10), Infinity);
  for (let i = 0; i < n; i++) moveGrain(p, 0, FINE, a, [0, 0, 0], dt);
  close(p[0]!, 1 + 4 * t, 1e-5, 'x'); close(p[2]!, 3 - 6 * t, 1e-5, 'z');
  close(p[1]!, 2 + 5 * t - 0.5 * MOON.gravity * t * t, 1e-5, 'y'); close(p[4]!, 5 - MOON.gravity * t, 1e-5, 'its fall');
  // the fine dust and the stones alike
  const q = new Float32Array([1, 2, 3, 4, 5, -6]);
  for (let i = 0; i < n; i++) moveGrain(q, 0, STONE, a, [0, 0, 0], dt);
  assert.deepEqual([...q], [...p]);
});

test('in air a fine grain stops within milliseconds and falls at its settling speed (Stokes, with Cunningham)', () => {
  for (const env of [EARTH, MARS, TITAN]) {
    const a = dustAir(env), g = env === MARS ? { ...FINE, d: 3e-6 } : FINE, p = new Float32Array([0, 0, 0, 20, 5, 0]);
    assert.ok(dragTime(g, a, 20) < 0.01, `${env.id}: it stops within ${(dragTime(g, a, 20) * 1000).toFixed(2)} ms`);
    for (let i = 0; i < 60; i++) moveGrain(p, 0, g, a, [0, 0, 0], 1 / 60);
    // Stokes's speed, less by Schiller and Naumann's 1 + 0.15 Re^0.687 at the speed it falls (1% in Titan's thick air)
    const v = settlingSpeed(g, a);
    let fall = v;
    for (let i = 0; i < 20; i++) fall = v / (1 + 0.15 * (a.density * fall * g.d / a.viscosity) ** 0.687);
    close(-p[4]!, fall, 1e-4, `${env.id}: its settling speed`);
    assert.ok(Math.abs(p[3]!) < 1e-6, 'it has stopped');
    close(v, (g.rho - a.density) * env.gravity * g.d * g.d * cunningham(g.d, a.path) / (18 * a.viscosity), 1e-12, 'Stokes');
  }
  // a grain moves with the air it is in
  const p = new Float32Array([0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < 30; i++) moveGrain(p, 0, FINE, dustAir(EARTH), [3, 0, 0], 1 / 60);
  close(p[3]!, 3, 1e-3, 'with the wind');
});

test('the mean free path of Earth\'s air and Cunningham\'s correction, which Mars\'s thin air makes large', () => {
  const earth = dustAir(EARTH), mars = dustAir(MARS);
  // about 0.066 µm at 20 °C and 1 atm (Hinds, Aerosol Technology, as quoted from memory); here 288 K and 1.2 kg/m³
  close(earth.path, 0.066e-6, 0.05, 'Earth\'s mean free path');
  close(cunningham(10e-6, earth.path), 1.017, 0.003, 'a 10 µm grain on Earth');
  // on Mars a grain of its dust, 3 µm, is about its gas's mean free path across, and falls four and a half times as
  // fast as Stokes alone would have it
  assert.ok(mars.path > 3e-6 && mars.path < 4e-6, `Mars's mean free path ${(mars.path * 1e6).toFixed(2)} µm`);
  const c = cunningham(3e-6, mars.path);
  assert.ok(c > 4 && c < 5, `Cunningham's correction on Mars: ${c.toFixed(2)}`);
  assert.equal(dustAir(MOON).density, 0);
  assert.equal(dustAir(inConditions(EARTH, { weather: 'fog', hour: 'night' })).viscosity, earth.viscosity);
});

test('AP-42: a car raises PM-30 by its speed to the power 0.3, and a puff spreads by the eddies of the wake', () => {
  // at 30 mph, k (s/12): 6.0 × 20/12 lb per mile
  close(dustPerMetre(30 * 0.44704), 6.0 * 20 / 12 * 0.4535924 / 1609.344, 1e-12, 'at 30 mph');
  close(dustPerMetre(60 * 0.44704) / dustPerMetre(30 * 0.44704), 2 ** 0.3, 1e-12, 'twice as fast');
  const air = dustAir(EARTH);
  close(puffSize(air, 10, 0) ** 2, PUFF_SIZE ** 2 + 2 * EDDY * 10, 1e-6, 'σ² grows by 2Kt');
  close(puffSize(dustAir(MOON), 2, 5), PUFF_SIZE + 0.15 * 5 * 2, 1e-12, 'in vacuum, by its grains\' speeds');
  close(puffDepth(FINE, 1e-3, 1), 3e-3 / (2650 * 10e-6 * 2 * Math.PI), 1e-12, 'its optical depth');
});

test('the wheels raise dust on dry loose ground, and none on tarmac or in the rain', () => {
  const run = (def: typeof STAGES[number], wet: boolean): number => {
    const st = generateStage(def), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), drive = autopilot(0.9), d = createDust();
    let raised = 0;
    for (let t = 0; t < 20 / STEP; t++) {
      raceStep(race, race.phase === 'run' ? drive(race) : { steer: 0, throttle: 0, brake: 0, analog: false }, STEP); race.events.length = 0;
      const before = d.puffs;
      raiseDust(d, race.car, wet, STEP);
      for (let k = before; k < d.puffs; k++) raised += d.mass[k]!;
    }
    return raised;
  };
  const gravel = run(STAGES[0]!, false);
  assert.ok(gravel > 0.005, `north-cut: ${(gravel * 1000).toFixed(1)} g in 20 s`);
  assert.equal(run(STAGES[0]!, true), 0, 'in the rain');
  assert.equal(run(STAGES[2]!, false), 0, 'on tarmac, on the road');
  assert.equal(dustOf(generateStage(STAGES[1]!), EARTH).rho, 917, 'snow throws ice');
  // frost-line on the Moon is laid on its regolith, and on Mars on frost of carbon dioxide
  assert.equal(dustOf(generateStage(STAGES[1]!, MOON.land), MOON).rho, 3100, 'the Moon\'s frost-line throws regolith');
  assert.equal(dustOf(generateStage(STAGES[1]!, MARS.land), MARS).rho, 1560, 'Mars\'s frost-line throws frost');
});
