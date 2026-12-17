// The fan car (src/sim/vehicle.ts: FAN_CAR, Fan): fans that press it down whatever its speed, wherever there is air.
// Held to the Spéirling's figure, to a fan's laws written out again, to the loads on the flat pad (test/pad.ts), to the
// battery, and to the pace through a corner of one radius.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, MARS, MOON, TITAN, underDome, type Environment } from '../src/sim/environment.ts';
import { brakeTo, buildPace, kitAir } from '../src/sim/pace.ts';
import { carFans, carryCar, makeCar, setFans, type Car } from '../src/sim/physics.ts';
import { COURSES, DOME_STAGES, DS, type Road } from '../src/sim/stage.ts';
import { ELECTRIC, FAN, FAN_CAR, FAN_FORCES, FAN_MASS, LOAD_MASS, FAN_LEVELS, FAN_SPOOL, fanFlow, fanJet, fanPower, fanPress, fanReach, fanSpinOf, setUpFor, withFans } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { FIRST_CHOICE, choiceOf, fansIn, fansMost, paramsOf, resolve } from '../src/game/choice.ts';
import { createRace, raceFans, raceStep } from '../src/game/race.ts';
import { configOf } from '../src/game/figures.ts';
import { createRecording, createReplay, record } from '../src/game/replay.ts';
import { STEP } from '../src/game/stepper.ts';
import { airOf } from '../src/audio/air.ts';
import { voicesOf } from '../src/audio/mix.ts';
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

test('the fan car weighs what the electric car does with the fans, their motors and the skirts, and its brakes and springs made stronger for that weight with the fans\' force', () => {
  // the parts written out again (vehicle.ts: FAN_PARTS): the fans' motors, 25 kW at 3 kW/kg with inverters at 10 kW/kg;
  // two rotors of 2 kg; the ducts 6 kg; 7 m of skirt at 1 kg a metre. The motors, the rotors and the ducts at the two
  // fans' middles (each half), 0.375 m either side, 0.15 m above the centre of mass and 1.95 m behind it; the skirts as
  // two rods 3.5 m long, 0.79 m either side and 0.3 m below it, summed over 2000 points each
  const motors = 25000 / 3000 + 25000 / 10000, tail = motors + 2 * 2 + 6, skirts = 7 * 1;
  within(FAN_MASS, tail + skirts, 1e-12, 'the fans\' parts');
  // the electric car's calipers (2.5 kg in front, the rear by the rear brake's share), its four springs of 2.5 kg and
  // its bars of 4 and 3 kg (vehicle.ts: LOAD_PARTS), at the wheels' middles, 0.31 − 0.4875 m below the centre of mass,
  // 0.76 m either side, 1.24 m ahead and 1.26 m behind; each bar over 2000 points across
  const front = 2 * 2.5 + 2 * 2.5, rear = 2 * 2.5 * 1200 / 2100 + 2 * 2.5, parts = front + 4 + rear + 3;
  within(LOAD_MASS, parts, 1e-12, 'the electric car\'s brakes and springs');
  // the fan car's are made for its load, its weight with them and the fans' force, and weigh in proportion: the load's
  // ratio r to the electric car's weight holds with the mass it gives
  const g = 9.81, r = (FAN_CAR.mass * g + FAN.most) / (ELECTRIC.mass * g);
  within(FAN_CAR.mass, 1350 + tail + skirts + parts * (r - 1), 1e-12, 'the car');
  within(FAN_CAR.mass, 1415.9, 1e-4, 'about 1416 kg');
  const pts: [number, number, number, number][] = [[tail / 2, -0.375, 0.15, 1.95], [tail / 2, 0.375, 0.15, 1.95]], n = 2000, y = 0.31 - 0.4875;
  for (const x of [-0.79, 0.79]) for (let i = 0; i < n; i++) pts.push([skirts / 2 / n, x, -0.3, ((i + 0.5) / n - 0.5) * 3.5]);
  for (const [z, sides, bar] of [[-1.24, front, 4], [1.26, rear, 3]] as const) {
    for (const x of [-0.76, 0.76]) pts.push([sides / 2 * (r - 1), x, y, z]);
    for (let i = 0; i < n; i++) pts.push([bar / n * (r - 1), ((i + 0.5) / n - 0.5) * 2 * 0.76, y, z]);
  }
  let pitch = 0, yaw = 0, roll = 0;
  for (const [m, x, y, z] of pts) { pitch += m * (y * y + z * z); yaw += m * (x * x + z * z); roll += m * (x * x + y * y); }
  [pitch, yaw, roll].forEach((add, k) => within(FAN_CAR.I[k]! - ELECTRIC.I[k]!, add, 1e-5, `moment ${k}`));
  // built for its weight and the fans' force: the brakes and the springs as much stronger than the electric car's as the
  // load is greater, and the dampers so that a bounce dies as it does in the electric car, c / √(k m) as the electric's
  within(FAN_CAR.brakeF / ELECTRIC.brakeF, r, 1e-12, 'the front brakes');
  for (const surface of ['gravel', 'snow', 'tarmac'] as const) {
    const f = FAN_CAR.setups[surface], e = ELECTRIC.setups[surface];
    within(f.kf / e.kf, r, 1e-12, surface + ': the springs');
    within(f.arbR / e.arbR, r, 1e-12, surface + ': the rear bar');
    within(f.cb / Math.sqrt(f.kf * FAN_CAR.mass), e.cb / Math.sqrt(e.kf * ELECTRIC.mass), 1e-12, surface + ': the dampers');
  }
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

// ---- the air the fans move (2026-12-16, as the user asked) ----

// written out again from the numbers the fans were chosen by: 3 m² of floor, a gap of 5 mm along 7 m of skirt with a
// discharge coefficient of 0.6, and two ducts of 0.275 m round hubs of 0.08 m
const FLOOR = 3, GAP = 0.6 * 0.005 * 7, DUCTS = 2 * Math.PI * (0.275 ** 2 - 0.08 ** 2);
/** The air the fans move, kg/s, pressing with `press` N in air of `rho`: the leak under the skirts at Δp = press / floor. */
const leak = (rho: number, press: number): number => rho * GAP * Math.sqrt(2 * (press / FLOOR) / rho);

test('the air the fans move is what leaks in under the skirts at the pressure under the floor, and leaves the ducts behind', () => {
  // on Earth at full speed: 2.6 kg/s, out of the ducts at 5 m/s, and Q Δp / 0.6 is about the 25 kW the fans draw
  within(fanFlow(FAN, 1.2, 1), leak(1.2, FAN.most), 1e-12, 'on Earth');
  within(fanFlow(FAN, 1.2, 1), 2.63, 0.01, 'about 2.6 kg/s');
  within(fanJet(FAN, 1), leak(1.2, FAN.most) / 1.2 / DUCTS, 1e-12, 'the jet');
  within(fanJet(FAN, 1), 5.04, 0.01, 'about 5 m/s');
  within(leak(1.2, FAN.most) / 1.2 * (FAN.most / FLOOR) / 0.6, FAN.power, 0.05, 'the power the leak takes');
  // at a speed in other air: the pressure Δp ∝ ρ n² (fanSpinOf), and the leak at it
  for (const [rho, spin] of [[0.02, 1], [1.2, 0.5], [5.4, Math.cbrt(1.2 / 5.4)], [5.4, 0.2]] as const) {
    const press = FAN.most * spin * spin * rho / 1.2;
    within(fanFlow(FAN, rho, spin), leak(rho, press), 1e-12, `at ${rho} kg/m³ and ${spin}`);
    within(fanJet(FAN, spin), leak(rho, press) / rho / DUCTS, 1e-12, `its jet at ${rho} kg/m³ and ${spin}`);
  }
  assert.equal(fanFlow(FAN, 0, 1), 0, 'no air'); assert.equal(fanFlow(FAN, 1.2, 0), 0, 'stopped'); assert.equal(fanJet(FAN, 0), 0);
});

test('the air the fans move drags the car by the speed it is given, less the jet\'s push: m Δv = ṁ (v − v_jet) t', () => {
  // two fan cars flying side by side with no gravity, the one with no gap under its skirts and so no air through it:
  // off the ground the body's speed is the body's alone (on it the wheels and the motors slow with it); both without
  // the body's own drag, which would drag the faster of them more (in Titan's air by 2%)
  for (const [env, setUp] of [[EARTH, false], [underDome(MOON), true], [TITAN, true]] as const) {
    const built = setUp ? setUpFor(FAN_CAR, env.gravity) : FAN_CAR, v = { ...built, cdA: 0, clA: 0 }, sealed = { ...v, fan: { ...v.fan!, leak: 0 } };
    const world: Environment = { ...env, gravity: 0 }, fan = padCar(PAD, v, world), shut = padCar(PAD, sealed, world), at = env.id;
    for (const c of [fan, shut]) { c.pos[1] += 30; launch(c, 30); }
    const T = 0.5, n = Math.round(T / H), press = fanPress(v.fan!, env.airDensity);
    let mean = 0;
    for (let i = 0; i < n; i++) { for (const c of [fan, shut]) step(c, IDLE, { aids: true, auto: true }, H); mean += fan.speed / n; }
    assert.equal(fan.onGround, 0, at);
    const flow = leak(env.airDensity, press), jet = flow / env.airDensity / DUCTS;
    within(v.mass * (shut.speed - fan.speed) / T, flow * (mean - jet), 0.01, at + ': the drag of the air taken in');
    within(fan.airDrag - shut.airDrag, flow * (fan.speed - jet), 0.02, at + ': in the drag the testing mode shows');
  }
});

test('the pace knows the air the fans move: braking, ṁ (v − v_jet) / m more', () => {
  const n = Math.round(1500 / DS), st = { n, kap: new Float32Array(n), crests: [], startS: 0, finishS: (n - 1) * DS, def: { surface: 'tarmac' } } as unknown as Road;
  const v = FAN_CAR, press = fanPress(v.fan!, EARTH.airDensity), kit = kitAir(v, EARTH) ?? { kD: 0, kX: 0 }, mu = v.tyres.tarmac.pace;
  const flow = leak(EARTH.airDensity, press), jet = flow / EARTH.airDensity / DUCTS;
  const out = brakeTo(st, v, EARTH, 1200, 10);
  for (const i of [550, 580, 595]) {
    const u = out[i + 1]!, a = (out[i]! ** 2 - u ** 2) / (2 * DS);
    within(a, 0.72 * mu * (EARTH.gravity + press / v.mass + kit.kD * u * u) + kit.kX * u * u + flow * (u - jet) / v.mass, 1e-4, `at ${u.toFixed(1)} m/s`);
  }
});

// ---- the driver's button and the setup's force (2026-12-15, as the user asked) ----

test('the button: all of the fans\' force, off, half, and all again; and only in the countdown and the race', () => {
  const c = padCar(PAD, FAN_CAR, EARTH), seen: number[] = [c.fanSet];
  for (let i = 0; i < 3; i++) { assert.ok(carFans(c)); seen.push(c.fanSet); }
  assert.deepEqual(seen, [1, 0, 0.5, 1]); assert.deepEqual([...FAN_LEVELS], [0, 0.5, 1]);
  assert.equal(carFans(padCar(PAD, ELECTRIC, EARTH)), false, 'a car with no fans has no button');
  const race = createRace(generateStage(DOME_STAGES[0]!), FAN_CAR, underDome(EARTH), { aids: true, auto: true });
  assert.ok(raceFans(race)); assert.equal(race.car.fanSet, 0);
  race.phase = 'done'; assert.equal(raceFans(race), false); assert.equal(race.car.fanSet, 0);
});

test('at a setting the fans press with its share of their force, at the speed a fan\'s law gives, and draw the power the leak gives', () => {
  // the fans' speed: Δp ∝ ρ n², so n ∝ √(Δp / ρ); full speed in Earth's air at their most
  within(fanSpinOf(FAN, 1.2, FAN.most), 1, 1e-12, 'full speed');
  within(fanSpinOf(FAN, 1.2, FAN.most / 2), Math.SQRT1_2, 1e-12, 'half the force');
  within(fanSpinOf(FAN, 0.3, fanPress(FAN, 0.3)), 1, 1e-12, 'in thin air, all they can at full speed');
  within(fanSpinOf(FAN, 5.4, fanReach(FAN, 5.4)), Math.cbrt(1.2 / 5.4), 1e-12, 'in thick air, at their power, slower');
  assert.equal(fanSpinOf(FAN, 0, 0), 0);
  for (const level of [0.5, 0]) {
    const v = FAN_CAR, fan = padCar(PAD, v, EARTH), plain = padCar(PAD, ELECTRIC, EARTH), F = fanPress(v.fan!, EARTH.airDensity);
    setFans(fan, level);
    const q0 = fan.charge, p0 = plain.charge;
    for (const c of [fan, plain]) { c.hold = true; for (let i = 0; i < 4 / H; i++) step(c, IDLE, { aids: true, auto: true }, H); }
    const spent = (q0 - fan.charge) - (p0 - plain.charge), all = fan.wheel.reduce((n, w) => n + w.load, 0), at = `at ${level}`;
    within(fan.fanSpin, Math.sqrt(level), 1e-12, at + ': their speed');
    if (level) within(fan.fanDown, level * F, 1e-9, at + ': the force'); else assert.equal(fan.fanDown, 0, at);
    within(all, v.mass * EARTH.gravity + level * F, 1e-3, at + ': the wheels carry the weight and the fans');
    // the power goes as Δp^1.5 (the leak): half the force for 35% of the power
    if (level) within(spent, FAN.power * level ** 1.5 * 4, 0.01, at + ': the energy drawn'); else assert.ok(Math.abs(spent) < 1e-6, at + ': nothing drawn');
    // the springs carry less, and the car stands higher: by the fans' force not pressing, over the springs
    const L = v.a + v.b, su = v.setups.tarmac, up = (1 - level) * F / 2 * ((v.b / L) ** 2 / su.kf + (v.a / L) ** 2 / su.kr);
    within(fan.pos[1] - su.cgH, up, 0.02, at + ': higher by what the fans no longer press');
    within(fan.rideH - su.cgH, up, 1e-9, at + ': its ride height, where a reset puts it');
  }
});

test('what the fans press with goes into the speeds the car goes by, as they change; at full force it is makeCar\'s own', () => {
  for (const env of [EARTH, underDome(TITAN), TITAN]) {
    const v = setUpFor(FAN_CAR, env.gravity), c = padCar(PAD, v, env), made = { s: c.speedScale, l: c.lockAcc, b: c.brakeRelease, h: c.rideH, r: c.wheel.map(w => w.rest) };
    setFans(c, 1);
    assert.deepEqual({ s: c.speedScale, l: c.lockAcc, b: c.brakeRelease, h: c.rideH, r: c.wheel.map(w => w.rest) }, made, env.id + ': exactly as made');
    // off, the car goes by its gravity alone, as the electric car set up for it does
    setFans(c, 0);
    const plain = padCar(PAD, setUpFor(ELECTRIC, env.gravity), env);
    assert.equal(c.speedScale, plain.speedScale, env.id); assert.equal(c.lockAcc, plain.lockAcc, env.id);
    within(c.brakeRelease, plain.brakeRelease * env.gravity / (env.gravity + v.fan!.force / v.mass), 1e-12, env.id + ': the brakes\' release');
  }
});

test('the fans come to a new setting\'s speed as a lag of FAN_SPOOL: from full speed to off, 1/e of the way left after it', () => {
  const c = padCar(PAD, FAN_CAR, EARTH), F = c.fanPress;
  c.hold = true; carFans(c);
  for (let i = 0; i < FAN_SPOOL / H; i++) step(c, IDLE, { aids: true, auto: true }, H);
  within(c.fanSpin, Math.exp(-1), 0.01, 'their speed after FAN_SPOOL');
  within(c.fanPress, F * Math.exp(-2), 0.02, 'what they press with, as its square');
  const q = c.charge; step(c, IDLE, { aids: true, auto: true }, H);
  assert.ok(q - c.charge < FAN.power * H * 0.01, 'slowing, they draw nothing');
});

test('carried into another car or world, the fans keep their setting and their share of their speed', () => {
  const st = generateStage(DOME_STAGES[0]!), a = makeCar(st, FAN_CAR, underDome(EARTH)), b = makeCar(st, setUpFor(FAN_CAR, TITAN.gravity), underDome(TITAN));
  setFans(a, 0.5);
  carryCar(a, b, { parts: true, heat: true });
  assert.equal(b.fanSet, 0.5); within(b.fanSpin / fanSpinOf(b.spec.fan!, b.env.airDensity, fanPress(b.spec.fan!, b.env.airDensity)), Math.SQRT1_2, 1e-12, 'the share of its speed');
});

test('the setup\'s fan force: the force, and the car built for that load as setUpFor builds one for a gravity; the motors stay', () => {
  assert.equal(withFans(FAN_CAR, 1), FAN_CAR); assert.equal(withFans(ELECTRIC, 2), ELECTRIC);
  for (const k of FAN_FORCES) {
    const v = withFans(FAN_CAR, k), W = FAN_CAR.mass * FAN_CAR.setupGravity, r = (W + k * FAN.force) / (W + FAN.force), at = `at ${k}`;
    within(v.fan!.force, k * FAN.force, 1e-12, at);
    within(v.setups.gravel.kf / FAN_CAR.setups.gravel.kf, r, 1e-12, at + ': the springs'); within(v.setups.gravel.cb / FAN_CAR.setups.gravel.cb, Math.sqrt(r), 1e-12, at + ': the dampers');
    within(v.brakeF / FAN_CAR.brakeF, r, 1e-12, at + ': the brakes'); within(v.tyres.snow.load / FAN_CAR.tyres.snow.load, r, 1e-12, at + ': the tyres\' rating');
    assert.equal(v.rear, FAN_CAR.rear, at); assert.equal(v.pacePower, FAN_CAR.pacePower, at);
  }
  // set up for Titan, the load is its weight there and the fans' force set up for it
  const up = setUpFor(FAN_CAR, TITAN.gravity), Wt = up.mass * TITAN.gravity;
  within(withFans(up, 4).setups.tarmac.kr / up.setups.tarmac.kr, (Wt + 4 * up.fan!.force) / (Wt + up.fan!.force), 1e-12, 'on Titan: the springs');
  // built for four times the force under Titan's dome, it rests at its ride height, its wheels carrying it all
  const env = underDome(TITAN), v = withFans(up, 4), c = padCar(PAD, v, env);
  c.hold = true; for (let i = 0; i < 4 / H; i++) step(c, IDLE, { aids: true, auto: true }, H);
  within(c.wheel.reduce((n, w) => n + w.load, 0), v.mass * TITAN.gravity + v.fan!.force, 1e-3, 'the wheels');
  within(c.pos[1], v.setups.tarmac.cgH, 0.005, 'at its ride height');
});

test('a choice\'s fan force is held to what the fans can press with in the air of its run, and the address keeps it', () => {
  const earth = setUpFor(FAN_CAR, EARTH.gravity), titan = setUpFor(FAN_CAR, TITAN.gravity);
  assert.equal(fansMost(earth, EARTH.airDensity), 1, 'on Earth they press with all they can');
  within(fansMost(titan, underDome(TITAN).airDensity), FAN.most / titan.fan!.force, 1e-12, 'under Titan\'s dome');
  assert.equal(fansIn(4, earth, EARTH.airDensity), 1); assert.equal(fansIn(0.5, earth, EARTH.airDensity), 0.5); assert.equal(fansIn(4, titan, underDome(TITAN).airDensity), 4);
  const dome = COURSES.findIndex(d => !!d.dome), c = { ...FIRST_CHOICE, car: 'fan', world: 'titan', stage: dome, fans: 2 }, r = resolve(c), stock = resolve({ ...c, fans: 1 });
  within(r.vehicle.fan!.force, 2 * stock.vehicle.fan!.force, 1e-12, 'the car run');
  within(r.rivalCar.fan!.force, 2 * stock.vehicle.fan!.force, 1e-12, 'the rivals\' car, as the aero kit is theirs too');
  assert.notEqual(r.key, stock.key, 'a best time of its own');
  assert.equal(resolve({ ...c, world: 'earth', fans: 3 }).vehicle.fan!.force, resolve({ ...c, world: 'earth', fans: 1 }).vehicle.fan!.force, 'on Earth, held to all they can');
  assert.equal(resolve({ ...c, world: 'earth', fans: 3 }).key, resolve({ ...c, world: 'earth', fans: 1 }).key, 'and its best time is the stock car\'s');
  assert.match(configOf(c), /fan force 200%/); assert.doesNotMatch(configOf({ ...c, fans: 1 }), /fan force/);
  assert.deepEqual(paramsOf(c).find(([k]) => k === 'fans'), ['fans', '2']);
  assert.equal(choiceOf(new URLSearchParams(paramsOf(c))).fans, 2);
  assert.equal(choiceOf(new URLSearchParams('fans=9')).fans, 4); assert.equal(choiceOf(new URLSearchParams('')).fans, 1);
});

test('the replay keeps the fans\' speed, which the picture and the sound read', () => {
  const race = createRace(generateStage(DOME_STAGES[0]!), FAN_CAR, underDome(EARTH), { aids: true, auto: true }), rec = createRecording(race.car);
  const IDLE_IN = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  for (let i = 0; i < 120; i++) { if (i === 30) raceFans(race); raceStep(race, IDLE_IN, STEP); record(rec, race); race.events.length = 0; }
  const spin = race.car.fanSpin, replay = createReplay(rec);
  assert.ok(spin < 0.2, 'slowing');
  replay.seek(119); within(replay.car.fanSpin, spin, 1e-6, 'at the end');
  replay.seek(10); assert.equal(replay.car.fanSpin, 1, 'before the button');
});

test('the fans are heard: their blades pass at rpm / 60 · blades, louder as the cube of their speed and as ρ / c, and in no air not at all', () => {
  const c = padCar(PAD, FAN_CAR, EARTH), earth = airOf(EARTH);
  const full = voicesOf(c, EARTH);
  within(full.fanBlades.freq, FAN.rpm / 60 * FAN.blades, 1e-12, 'blade pass');
  assert.ok(full.fanBlades.air > 0 && full.fanRush.air > 0 && full.fanBlades.body > 0);
  c.fanSpin = 0.5;
  const half = voicesOf(c, EARTH);
  within(half.fanBlades.freq, full.fanBlades.freq / 2, 1e-12, 'half the speed, half the tone');
  within(half.fanBlades.air, full.fanBlades.air / 8, 1e-12, 'the cube'); within(half.fanRush.air, full.fanRush.air / 8, 1e-12, 'the cube');
  const titan = airOf(TITAN), t = padCar(PAD, FAN_CAR, TITAN); t.fanSpin = 1;
  within(voicesOf(t, TITAN).fanRush.air, full.fanRush.air * titan.density / earth.density * earth.speed / titan.speed, 1e-12, 'ρ / c');
  const m = padCar(PAD, FAN_CAR, MOON); m.fanSpin = 1;
  assert.equal(voicesOf(m, MOON).fanBlades.air, 0); assert.equal(voicesOf(m, MOON).fanRush.air, 0);
  c.fanSpin = 0; assert.deepEqual([voicesOf(c, EARTH).fanBlades.air, voicesOf(c, EARTH).fanBlades.body], [0, 0], 'standing still, silent');
  assert.equal(voicesOf(padCar(PAD, ELECTRIC, EARTH), EARTH).fanRush.air, 0, 'a car with no fans');
});
