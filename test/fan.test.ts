// The fan car (src/sim/vehicle.ts: FAN_CAR, Fan): fans that press it down whatever its speed, wherever there is air.
// Held to the Spéirling's figure, to a fan's laws written out again, to the loads on the flat pad (test/pad.ts), to the
// battery, and to the pace through a corner of one radius.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MARS, MOON, TITAN, underDome, type Environment } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import type { Car } from '../src/sim/physics.ts';
import { DS, type Road } from '../src/sim/stage.ts';
import { ELECTRIC, FAN, FAN_CAR, fanPower, fanPress, setUpFor } from '../src/sim/vehicle.ts';
import { launch, makePad, padCar, step } from './pad.ts';

const H = 1 / 240, PAD = makePad('tarmac');
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}%`);
const IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };

test('the fans: the Spéirling\'s 2,000 kg in Earth\'s air; in thinner air a fan at full speed presses as the density, in thicker it is held to its power', () => {
  assert.equal(FAN.most, 2000 * 9.81); assert.equal(FAN_CAR.fan, FAN);
  within(fanPress(FAN, 1.2), 2000 * 9.81, 1e-12, 'in the air it is rated in');
  // a fan at a speed: Δp ∝ ρ, its power ∝ ρ (a fan's law)
  for (const rho of [0.02, 0.3, 0.6]) {
    within(fanPress(FAN, rho), FAN.most * rho / 1.2, 1e-12, `at ${rho} kg/m³`);
    within(fanPower(FAN, rho, fanPress(FAN, rho)), FAN.power * rho / 1.2, 1e-9, `its power at ${rho} kg/m³`);
  }
  // in thicker air, with nothing to hold it but its power: the air leaks in under the skirts at √(2 Δp / ρ), so the
  // power Q Δp goes as Δp^1.5 / √ρ, and at the fans' power Δp goes as ρ^⅓
  const free = { ...FAN, force: Infinity };
  for (const rho of [2.4, 5.4]) {
    within(fanPress(free, rho), FAN.most * Math.cbrt(rho / 1.2), 1e-12, `at ${rho} kg/m³`);
    within(fanPower(free, rho, fanPress(free, rho)), FAN.power, 1e-9, `its power at ${rho} kg/m³`);
  }
  // as built they press with no more than their force, which the car is set up for
  assert.equal(fanPress(FAN, 5.4), FAN.force);
  assert.equal(fanPress(FAN, 0), 0); assert.equal(fanPower(FAN, 0, 0), 0);
  // set up for another gravity, they press with the share of the weight they do on Earth, where the air allows
  const titan = setUpFor(FAN_CAR, TITAN.gravity), mars = setUpFor(FAN_CAR, MARS.gravity);
  within(fanPress(titan.fan!, TITAN.airDensity) / (titan.mass * TITAN.gravity), FAN.most / (FAN_CAR.mass * 9.81), 1e-12, 'on Titan');
  within(fanPress(mars.fan!, MARS.airDensity), FAN.most * MARS.airDensity / 1.2, 1e-12, 'on Mars, at full speed and far less');
  within(fanPress(mars.fan!, underDome(MARS).airDensity) / (mars.mass * MARS.gravity), FAN.most / (FAN_CAR.mass * 9.81), 1e-12, 'under its dome');
});

/** The fan car standing on the pad for four seconds, with the electric car beside it: their wheels' loads and charge. */
function standing(env: Environment, setUp: boolean): { fan: Car; plain: Car; spent: number } {
  const v = setUp ? setUpFor(FAN_CAR, env.gravity) : FAN_CAR, e = setUp ? setUpFor(ELECTRIC, env.gravity) : ELECTRIC;
  const fan = padCar(PAD, v, env), plain = padCar(PAD, e, env);
  const q0 = fan.charge, p0 = plain.charge;
  for (const c of [fan, plain]) { c.hold = true; for (let i = 0; i < 4 / H; i++) step(c, IDLE, { aids: true, auto: true }, H); }
  return { fan, plain, spent: (q0 - fan.charge) - (p0 - plain.charge) };
}

test('standing, the fans press the car onto its wheels at its centre of mass, at its ride height, and draw on the battery', () => {
  for (const [env, setUp] of [[EARTH, false], [TITAN, true], [MARS, true], [MOON, true]] as const) {
    const { fan, spent } = standing(env, setUp), v = fan.spec, press = fanPress(v.fan!, env.airDensity), at = env.id;
    const front = fan.wheel[0].load + fan.wheel[1].load, all = front + fan.wheel[2].load + fan.wheel[3].load;
    if (press === 0) assert.equal(fan.fanDown, 0, at); else within(fan.fanDown, press, 1e-9, at + ': the fans\' force');
    within(all, v.mass * env.gravity + press, 1e-3, at + ': the wheels carry the weight and the fans');
    within(front / all, v.b / (v.a + v.b), 1e-3, at + ': each axle its share');
    // with the fans as they are set, it rests at the setup's height; in thin air it stands higher
    if (press >= v.fan!.force) within(fan.pos[1], v.setups.tarmac.cgH, 0.005, at + ': at its ride height');
    else assert.ok(fan.pos[1] > v.setups.tarmac.cgH, at + ': higher, the fans pressing less');
    if (press === 0) assert.ok(Math.abs(spent) < 1e-6, at + ': no air, nothing drawn');
    else within(spent, fanPower(v.fan!, env.airDensity, press) * 4, 0.01, at + ': the energy the fans drew, beside the electric car standing');
  }
});

test('in the air the fans press nothing', () => {
  const world: Environment = { ...EARTH, id: 'no gravity', gravity: 0 }, c = padCar(PAD, FAN_CAR, world);
  c.pos[1] += 30; launch(c, 20);
  step(c, IDLE, { aids: false, auto: true }, H);
  assert.equal(c.onGround, 0); assert.equal(c.fanDown, 0);
});

test('the pace takes a long corner as fast as the fans let the tyres: v² κ = μ 0.86 (g + F / m), on Earth and on a Moon with Earth\'s air', () => {
  const road = (radius: number): Road => {
    const n = Math.round(3000 / DS);
    return { n, kap: new Float32Array(n).fill(1 / radius), crests: [], startS: 0, finishS: (n - 1) * DS, def: { surface: 'tarmac' } } as unknown as Road;
  };
  for (const [env, radius] of [[EARTH, 100], [underDome(MOON), 40]] as const) {
    const v = setUpFor(FAN_CAR, env.gravity), e = setUpFor(ELECTRIC, env.gravity), st = road(radius), mu = v.tyres.tarmac.pace * 0.86;
    const fast = buildPace(st, v, env).vref, plain = buildPace(st, e, env).vref, end = st.n - 10;
    within(fast[end]!, Math.sqrt(mu * (env.gravity + fanPress(v.fan!, env.airDensity) / v.mass) * radius), 1e-5, env.id + ': the fan car');
    within(plain[end]!, Math.sqrt(mu * env.gravity * radius), 1e-5, env.id + ': the electric car');
  }
  // with no air, the fan car's pace is the electric car's
  const moon = road(40);
  assert.deepEqual(buildPace(moon, setUpFor(FAN_CAR, MOON.gravity), MOON).vref, buildPace(moon, setUpFor(ELECTRIC, MOON.gravity), MOON).vref);
});

test('the speeds the aids and the drivers go by, the lock and the brakes\' release go by the gravity and the fans together', () => {
  for (const env of [EARTH, TITAN, MARS, MOON]) {
    const v = setUpFor(FAN_CAR, env.gravity), e = setUpFor(ELECTRIC, env.gravity), fan = padCar(PAD, v, env), plain = padCar(PAD, e, env);
    const felt = env.gravity + fanPress(v.fan!, env.airDensity) / v.mass;
    within(fan.speedScale, Math.max(Math.sqrt(felt / 9.81), plain.speedScale), 1e-12, env.id + ': the speed scale');
    within(fan.lockAcc / plain.lockAcc, felt / env.gravity, 1e-12, env.id + ': the lock');
    // the brakes are made for the weight and the fans at their force: where the fans press less, the aid lets go sooner
    within(fan.brakeRelease, Math.min(1, plain.brakeRelease * felt / (env.gravity + v.fan!.force / v.mass)), 1e-12, env.id + ': the brakes\' release');
  }
  // with no air, the fan car is the electric car in all three
  const moon = padCar(PAD, setUpFor(FAN_CAR, MOON.gravity), MOON), plain = padCar(PAD, setUpFor(ELECTRIC, MOON.gravity), MOON);
  assert.deepEqual([moon.speedScale, moon.lockAcc], [plain.speedScale, plain.lockAcc]);
});
