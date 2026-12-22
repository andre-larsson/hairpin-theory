// The dust and the stones that the wheels throw (src/render/dust.ts), against the closed forms they are made of: a
// thrown stone's parabola where there is no air, Stokes's settling speed with Cunningham's correction where there is,
// and AP-42's emission; and the dust a fan car's fans blow out, against the air they move.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, MARS, MOON, TITAN, inConditions, type Environment } from '../src/sim/environment.ts';
import type { Car } from '../src/sim/physics.ts';
import { GROUND, STAGES, groundAt, type Ground, type GroundZone } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { ELECTRIC, FAN, FAN_CAR, RALLY_CAR, fanFlow, fanJet, fanPress, fanSpinOf, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { FANS } from '../src/render/car-body.ts';
import { CG } from '../src/render/models.ts';
import { generateStage } from '../src/sim/world.ts';
import {
  AROUND_MOST, DUST_G, EDDY, FAN_DUST, FAN_PUFF, FAN_PUFF_SIZE, FAN_SWEEP, NEAR_WHOLE, PUFF_SIZE, RALLY, STONE, STONE_SEEN, aroundTakes, columnFrom, createDust, dustAround, dustGlow, dustPhase, erf, squareShare, stepDust, stoneColour, treadSlide, cunningham, dragTime, dustAir, dustOf, dustPerMetre, moveGrain, puffDepth, puffSize, raiseDust, raiseFanDust, settlingSpeed, SPRAY, sprayOf, sprayPerMetre, type Dust, type Grain,
} from '../src/render/dust.ts';
import { autopilot } from './support.ts';
import { launch, makePad, padCar, step } from './pad.ts';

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
  close(puffSize(air, 10, 0, 0.2) ** 2, 0.2 ** 2 + 2 * EDDY * 10, 1e-6, 'from another size');
  close(puffDepth(FINE, 1e-3, 1), 3e-3 / (2650 * 10e-6 * 2 * Math.PI), 1e-12, 'its optical depth');
});

test('the spray: the film\'s water at the full share from its speed on, as the square of the speed under it; at 90 km/h some times as thick as a gravel road\'s dust', () => {
  const full = SPRAY.film * SPRAY.tread * 1000 * SPRAY.fine;
  close(sprayPerMetre(SPRAY.full), full, 1e-15, 'at full'); close(sprayPerMetre(40), full, 1e-15, 'and over');
  close(sprayPerMetre(SPRAY.full / 2), full / 4, 1e-15, 'at half the speed');
  // a wheel's puff over the same metres: the dust's mass is the car's, a quarter of it each wheel
  const spray = sprayOf(generateStage(STAGES[2]!)), dust = dustOf(generateStage(STAGES[0]!), EARTH);
  const ratio = puffDepth(spray, sprayPerMetre(25), 1) / puffDepth(dust, dustPerMetre(25) / 4, 1);
  // chosen to be seen (dust.ts: SPRAY): about seven times the dust's puff
  assert.ok(ratio > 3 && ratio < 15, `${ratio}`);
  // its drops fall out of the air in seconds; the dust hangs
  assert.ok(settlingSpeed(spray, dustAir(EARTH)) > 0.15 && settlingSpeed(spray, dustAir(EARTH)) < 0.5, `${settlingSpeed(spray, dustAir(EARTH))}`);
});

test('the wheels raise dust on dry loose ground, and none on tarmac; in the rain spray from both, and no stones', () => {
  let stones = 0, metres = 0;
  const run = (def: typeof STAGES[number], wet: boolean): number => {
    const st = generateStage(def), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), drive = autopilot(0.9), d = createDust();
    let raised = 0;
    for (let t = 0; t < 20 / STEP; t++) {
      raceStep(race, race.phase === 'run' ? drive(race) : { steer: 0, throttle: 0, brake: 0, analog: false }, STEP); race.events.length = 0;
      const before = d.puffs;
      raiseDust(d, race.car, wet, STEP);
      for (let k = before; k < d.puffs; k++) raised += d.mass[k]!;
      if (wet) { stones += d.stones; metres += race.car.speed * STEP; }
    }
    return raised;
  };
  const gravel = run(STAGES[0]!, false);
  assert.ok(gravel > 0.005, `north-cut: ${(gravel * 1000).toFixed(1)} g in 20 s`);
  assert.equal(run(STAGES[2]!, false), 0, 'on tarmac, on the road');
  // in the rain: no more than four wheels' film at the full share over the way driven (and the slides), and not nothing
  for (const def of [STAGES[0]!, STAGES[2]!]) {
    metres = 0;
    const wet = run(def, true), most = 4 * SPRAY.film * SPRAY.tread * 1000 * SPRAY.fine * metres;
    assert.ok(wet > 0.1 * most && wet < 1.5 * most, `${def.id} in the rain: ${(wet * 1000).toFixed(0)} g of spray, at most ${(most * 1000).toFixed(0)}`);
  }
  assert.equal(stones, 0, 'no stones in the rain');
  assert.equal(dustOf(generateStage(STAGES[1]!), EARTH).rho, 917, 'snow throws ice');
  // frost-line on the Moon is laid on its regolith, and on Mars on frost of carbon dioxide
  assert.equal(dustOf(generateStage(STAGES[1]!, MOON.land), MOON).rho, 3100, 'the Moon\'s frost-line throws regolith');
  assert.equal(dustOf(generateStage(STAGES[1]!, MARS.land), MARS).rho, 1560, 'Mars\'s frost-line throws frost');
});

const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}%`);

test('a fan car\'s fans blow out of their ducts the dust their air draws in under the skirts: FAN_DUST of the air, behind the car, and no grit', () => {
  const gravel = GROUND.gravel[0], H = 1 / 240, T = 1, dt = 1 / 60;
  /** A car on the pad at `speed`, its wheels on gravel (or `zone`), and what its fans blow out in T: the mass, the puffs. */
  const blow = (v: Vehicle, env: Environment, speed: number, o: { zone?: GroundZone; wet?: boolean; spin?: number; up?: number } = {}): { mass: number; d: Dust; c: Car } => {
    const c = padCar(makePad('gravel'), v, env), d = createDust(), zone = o.zone ?? gravel;
    c.ground = [zone, zone, zone]; c.pos[1] += o.up ?? 0; c.hold = !speed;
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: true }, H);
    launch(c, speed); if (o.spin !== undefined) c.fanSpin = o.spin;
    for (let t = 0; t < T / dt - 1e-9; t++) raiseFanDust(d, c, dustAir(env), !!o.wet, dt);
    let mass = d.fanRaised;
    for (let k = 0; k < d.puffs; k++) mass += d.mass[k]!;
    return { mass, d, c };
  };
  const full = blow(FAN_CAR, EARTH, 20), flow = fanFlow(FAN, 1.2, 1);
  within(full.mass, FAN_DUST * flow * T, 1e-6, 'at speed on gravel');
  assert.equal(full.d.stones, 0, 'no grit');
  // a puff every FAN_PUFF s out of each duct in turn, which starts in it, and goes out behind the car at the jet's speed
  assert.equal(full.d.puffs, Math.round(T / FAN_PUFF));
  for (let k = 0; k < full.d.puffs; k++) assert.equal(full.d.start[k], Math.fround(FAN_PUFF_SIZE), 'as wide as the duct');
  const { c } = full, jet = fanJet(FAN, 1);
  for (let k = 0; k < 2; k++) {
    const p = [0, 1, 2].map(i => full.d.puff[k * 6 + i]! - c.pos[i]!), v = [0, 1, 2].map(i => full.d.puff[k * 6 + 3 + i]! - c.vel[i]!);
    const along = (u: number[], w: readonly number[]): number => u[0]! * w[0]! + u[1]! * w[1]! + u[2]! * w[2]!;
    within(along(p, c.fwd), -FANS[k]![2], 1e-3, 'behind'); within(along(p, c.up), FANS[k]![1] - CG, 0.02, 'as high as the duct');
    within(Math.abs(along(p, c.right)), Math.abs(FANS[k]![0]), 0.01, 'beside the middle');
    assert.ok(along(v, c.fwd) < -0.55 * jet && along(v, c.fwd) > -1.45 * jet, `out behind at the jet's speed: ${along(v, c.fwd)}`);
  }
  // slower than FAN_SWEEP as its speed, and standing nothing: the ground under the skirts is swept
  within(blow(FAN_CAR, EARTH, FAN_SWEEP / 2).mass, FAN_DUST * flow * T / 2, 1e-6, 'at half FAN_SWEEP');
  assert.equal(blow(FAN_CAR, EARTH, 0).mass, 0, 'standing');
  // as the fans turn: at half their speed, half the air
  within(blow(FAN_CAR, EARTH, 20, { spin: 0.5 }).mass, FAN_DUST * flow * T / 2, 1e-6, 'at half their speed');
  assert.equal(blow(FAN_CAR, EARTH, 20, { spin: 0 }).mass, 0, 'stopped');
  // none from tarmac, but spray in the rain; none in no air, none in the air, and none from a car with no fans
  assert.equal(blow(FAN_CAR, EARTH, 20, { zone: GROUND.tarmac[0] }).mass, 0, 'tarmac');
  within(blow(FAN_CAR, EARTH, 20, { zone: GROUND.tarmac[0], wet: true }).mass, FAN_DUST * flow * T, 1e-6, 'tarmac in the rain');
  assert.equal(blow(setUpFor(FAN_CAR, MOON.gravity), MOON, 20).mass, 0, 'no air');
  assert.equal(blow(FAN_CAR, EARTH, 20, { up: 5 }).mass, 0, 'in the air');
  assert.equal(blow(ELECTRIC, EARTH, 20).d.puffs, 0, 'no fans');
  // with no puff free, what the fans drew waits for the next, and none of it is lost
  const d = createDust(), car = blow(FAN_CAR, EARTH, 20).c, air = dustAir(EARTH);
  d.puffs = 3000;
  for (let t = 0; t < T / dt - 1e-9; t++) raiseFanDust(d, car, air, false, dt);
  within(d.fanRaised, FAN_DUST * flow * T, 1e-9, 'kept while the puffs are all taken');
  d.puffs = 0; d.fanWait = FAN_PUFF; raiseFanDust(d, car, air, false, dt);
  within(d.mass[0]!, FAN_DUST * flow * (T + dt), 1e-6, 'and given off with the next');
  // grit would not go with the air out of the ducts: it falls through still air faster than the jet blows
  for (const env of [EARTH, TITAN]) {
    const a = dustAir(env), f = setUpFor(FAN_CAR, env.gravity).fan!, spin = fanSpinOf(f, env.airDensity, fanPress(f, env.airDensity));
    let fall = 1;
    for (let i = 0; i < 100; i++) fall = env.gravity * (1 - a.density / STONE.rho) * dragTime(STONE, a, fall);
    assert.ok(fall > 4 * fanJet(f, spin), `${env.id}: grit falls at ${fall.toFixed(1)} m/s, the jet ${fanJet(f, spin).toFixed(2)}`);
  }
});

test('a rally car raises RALLY times AP-42\'s dust, by the way its treads move over the ground', () => {
  const c = padCar(makePad('gravel'), RALLY_CAR, EARTH), d = createDust(), gravel = GROUND.gravel[0], dt = 1 / 60, t: Vec3 = [0, 0, 0];
  c.hold = false; step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: true, auto: true }, 1 / 240); launch(c, 20);
  c.ground = [gravel, gravel, gravel];
  let way = 0;
  for (const w of c.wheel) way += c.speed + treadSlide(c, w, t);
  for (let i = 0; i < 60; i++) raiseDust(d, c, false, dt);
  let mass = d.raised.reduce((a, b) => a + b, 0);
  for (let k = 0; k < d.puffs; k++) mass += d.mass[k]!;
  within(mass, RALLY * 6.0 * 20 / 12 * (20 / 0.44704 / 30) ** 0.3 * 0.4535924 / 1609.344 / 4 * way, 1e-4, 'in a second');
});

test('each puff knows the height of the ground under it, and each stone is a small one in its world\'s colour', () => {
  const st = generateStage(STAGES[0]!), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), drive = autopilot(0.9), d = createDust(), a = dustAir(EARTH), g = dustOf(st, EARTH), under = {} as Ground;
  let stones = 0;
  for (let t = 0; t < 12 / STEP; t++) {
    raceStep(race, race.phase === 'run' ? drive(race) : { steer: 0, throttle: 0, brake: 0, analog: false }, STEP); race.events.length = 0;
    raiseDust(d, race.car, false, STEP); stepDust(d, st, g, a, STEP);
    for (let k = 0; k < d.drawn; k++) if (d.tau[k]! < 0) { stones++; assert.ok(d.draw[k * 4 + 3]! >= STONE_SEEN[0] - 1e-6 && d.draw[k * 4 + 3]! <= STONE_SEEN[1] + 1e-6, 'its size'); }
  }
  assert.ok(d.puffs > 50 && stones > 50, `${d.puffs} puffs, ${stones} stones drawn`);
  // (a puff's ground is looked up every sixteenth step, and it hardly moves in that time)
  for (let k = 0; k < d.puffs; k++) {
    const h = groundAt(st, d.draw[k * 4]!, d.draw[k * 4 + 2]!, -1, under).h;
    assert.ok(Math.abs(d.more[k * 4]! - h) < 0.25, `puff ${k}: ${d.more[k * 4]}, the ground ${h}`);
  }
  const [r, , b] = stoneColour(generateStage(STAGES[0]!, MARS.land), MARS);
  assert.ok(r > 2 * b, 'Mars\'s stones are red-brown, not grey');
  assert.equal(stoneColour(st, EARTH), STONE.albedo);
});

test('the dust scatters all of the light it takes, more on ahead than back, by Henyey and Greenstein; so it glows toward the sun alone', () => {
  let all = 0, mean = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) { const cos = -1 + 2 * (i + 0.5) / n, p = dustPhase(cos) * 2 * Math.PI * 2 / n; all += p; mean += p * cos; }
  close(all, 1, 1e-6, 'over the sphere'); close(mean, DUST_G, 1e-6, 'its mean cosine is g');
  close(dustPhase(0.3, 0), 1 / (4 * Math.PI), 1e-12, 'with g 0 alike to every side');
  // (1 − g²) / (4 (1 − g)³) − 1/4 straight at the sun
  close(dustGlow(1), (1 - DUST_G ** 2) / (4 * (1 - DUST_G) ** 3) - 0.25, 1e-12, 'toward the sun');
  assert.equal(dustGlow(-1), 0); assert.equal(dustGlow(0), 0);
});

test('the haze round an eye in a puff is the puff\'s dust ahead of the eye, and with its square there is always one whole of it', () => {
  close(erf(0.5), 0.5204998778, 1e-6, 'erf(0.5)'); close(erf(1), 0.8427007929, 1e-6, 'erf(1)'); close(erf(-1), -0.8427007929, 1e-6, 'erf(−1)');
  // a Gaussian ball at c, σ wide, summed along a look from an eye at the origin
  const tau = 0.7, sigma = 1.3, c = [0.6, -0.4, 0.9], dist = Math.hypot(...c);
  for (const look of [[0, 0, 1], [0, 0, -1], [0.6, 0.8, 0], [-0.48, 0.6, 0.64]]) {
    let sum = 0;
    const ds = 0.002;
    for (let s = ds / 2; s < 15; s += ds) sum += Math.exp(-((look[0]! * s - c[0]!) ** 2 + (look[1]! * s - c[1]!) ** 2 + (look[2]! * s - c[2]!) ** 2) / (2 * sigma * sigma)) * ds;
    const along = look[0]! * c[0]! + look[1]! * c[1]! + look[2]! * c[2]!;
    close(columnFrom(tau, sigma, along, dist), tau * sum / (sigma * Math.sqrt(2 * Math.PI)), 1e-5, `along ${look}`);
  }
  const cloud = (at: number[], depth: number) => ({ draw: new Float32Array([...at, 3 * sigma]), tau: new Float32Array([depth]), more: new Float32Array(4), drawn: 1 });
  const haze = (at: number[], depth = tau): number => { const out = new Float32Array(1); dustAround(cloud(at, depth), [0, 0, 0], new Float32Array([0, 0, 1]), out); return out[0]!; };
  close(haze([0, 0, 0]), tau / 2, 1e-5, 'in its middle, half of it');
  assert.equal(haze([0, 0, NEAR_WHOLE * sigma + 0.01]), 0, 'none from one that is drawn whole');
  assert.equal(haze([0, 0, 0], -1), 0, 'none from a stone');
  for (const z of [1.8, 2.2, 2.8]) close(haze([0, 0, z]) + squareShare(z, sigma) * columnFrom(tau, sigma, z, z), columnFrom(tau, sigma, z, z), 1e-5, `coming in, at ${z} m`);
  // it never takes more than AROUND_MOST, and thin as it is what it should
  close(aroundTakes(0.001), 0.001, 2e-3, 'thin'); assert.ok(aroundTakes(50) <= AROUND_MOST && aroundTakes(50) > 0.99 * AROUND_MOST, 'thick');
});
