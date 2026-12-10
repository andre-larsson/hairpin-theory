// DRAFT. The simulation against measurements of real cars, where test/accuracy.test.ts holds it to its own model.
// Accuracy asks whether the code solves the model; this asks whether the model, and the cars' numbers in it, are like
// the real thing. Three groups:
//
//   1. A real car, built here from its published numbers, against instrumented tests of it.
//   2. The game's four cars against what real rally cars of their kind do, on each surface.
//   3. The coefficients of the model against the literature: the grip of each surface, the rolling resistance, the
//      engine's braking.
//
// Every band names its source and how it was read (docs/notes/reference.md, "Validation"). A band is never widened so
// that a test passes: a result outside its band is a test marked `todo`, with what was measured, so that `npm test`
// still passes and the gap stays in sight. A band must be narrow enough to mean something. Of these, the GR Yaris's
// times were checked so: with 20% more or less torque each moves by more than its band is wide, and with 20% less
// grip the start leaves its band.
// The braking ratios hardly move with the grip (they test how a stop grows with the speed); the bands of the rolling
// resistance catch 20% less of it and not 20% more; the bands of groups 2 and 3 were not checked so (see the note).
//
// Every run is on a flat pad (pad.ts) on Earth, with the ground of the surface's road under every wheel: its bumps,
// and on gravel and snow the heap that a locked wheel pushes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH } from '../src/sim/environment.ts';
import type { Car, Options } from '../src/sim/physics.ts';
import { GROUND, type Stage, type Surface } from '../src/sim/stage.ts';
import { DEG } from '../src/sim/util.ts';
import { CLASSIC, FRONT_DRIVE, RALLY_CAR, VEHICLES, type CombustionVehicle, type Tyre, type TyreGrip, type Vehicle } from '../src/sim/vehicle.ts';
import { launch, makePad, padCar, padVehicle, step, straight } from './pad.ts';

const H = 1 / 240, KMH = 1 / 3.6, MPH = 0.44704, G = 9.81;
/** A value worked out the first time it is asked for, so that several checks can share one run. */
function once<T>(f: () => T): () => T { let v: { x: T } | undefined; return () => (v ??= { x: f() }).x; }
/** The GR Yaris's torque off its plateau, rpm and N m. Toyota publishes no curve for the European engine of 2024: only
 *  390 N m from 3250 to 4600 rpm and 206 kW at 6500 rpm, which is 302.6 N m. The rest is the shape of Toyota's chart of
 *  the Japanese engine of 2024 (304 PS, 400 N m; the press release of 12 January 2024,
 *  global.toyota/jp/newsroom/toyota/40287915.html, its picture "エンジントルク図", read off the picture to about ±2 N m):
 *  below the plateau scaled by 390 / 401, its reading of the plateau; above it by a share that goes in a straight line
 *  from that to 302.6 / 331 at 6500 rpm and stays there (chosen). A chassis dynamometer's sweep of a European car of
 *  2020 in 4th gear (DTE-Systems, 11 December 2020, printed on diesel-performance.co.uk) reads much less below 3000 rpm,
 *  161 N m at 2000 where this has 244 (in a sweep the turbo is still spooling up), and 279 PS where that engine is rated
 *  at 261. */
const YARIS_LOW: [number, number][] = [[1200, 146], [1600, 196], [2000, 244], [2400, 299], [2800, 341], [3000, 362]];
const YARIS_HIGH: [number, number][] = [[4800, 383], [5200, 367], [5600, 348], [6000, 328], [6500, 302.6], [7000, 261.5], [7200, 245]];

/** The pad rising to the north by `grade` (rise over run), so that a car put down on it faces uphill; a negative grade
 *  falls to the north. */
function hill(surface: Surface, grade: number): Stage {
  const pad = makePad(surface), S = pad.grid.cell;
  pad.grid.h.set([0, 0, -grade * S, -grade * S]);
  pad.grid.steep = Math.abs(grade);
  return pad;
}

/** The vehicle on the pad, on the ground of the surface's road, settled on its springs. */
function onRoad(surface: Surface, vehicle: Vehicle, pad: Stage = makePad(surface)): Car {
  const c = padCar(pad, padVehicle(vehicle, surface), EARTH), road = GROUND[surface][0];
  c.ground = [road, road, road];
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, { aids: false, auto: false }, H);
  c.hold = false;
  return c;
}

/** From a standstill with the throttle wide open and the automatic gearbox: the time to each speed, s, and to a
 *  distance, s. `rollout` starts the clock once the car has gone that far, as American magazines do (one foot). */
function accelerate(surface: Surface, vehicle: Vehicle, aids: boolean, speeds: readonly number[], distance = 402.336, rollout = 0): { at: number[]; over: number } {
  const c = onRoad(surface, vehicle), opt: Options = { aids, auto: true }, at = speeds.map(() => NaN), z0 = c.pos[2];
  let over = NaN, start = NaN;
  for (let n = 1; n < 90 / H; n++) {
    step(c, { steer: straight(c), throttle: 1, brake: 0, analog: true }, opt, H);
    const gone = z0 - c.pos[2];
    if (Number.isNaN(start) && gone >= rollout) start = n * H;
    speeds.forEach((v, i) => { if (Number.isNaN(at[i]!) && c.speedF >= v) at[i] = n * H - (rollout ? start : 0); });
    if (Number.isNaN(over) && gone >= distance) over = n * H - (rollout ? start : 0);
    if (!at.some(Number.isNaN) && !Number.isNaN(over)) break;
  }
  return { at, over };
}

/** In a gear with the throttle wide open from v0: the time to v1, s. Nothing shifts, and the clutch is not touched. */
function inGear(surface: Surface, vehicle: CombustionVehicle, gear: number, v0: number, v1: number): number {
  const c = onRoad(surface, vehicle);
  launch(c, v0); c.gear = gear; c.rpm = v0 / vehicle.R * vehicle.gears[gear - 1]! * vehicle.final * 60 / (2 * Math.PI);
  for (let n = 1; n < 60 / H; n++) {
    step(c, { steer: straight(c), throttle: 1, brake: 0, analog: true }, { aids: false, auto: false }, H);
    if (c.speedF >= v1) return n * H;
  }
  return NaN;
}

/** From v0 with the brake full on: the distance to a stop, m. With aids the brake aid holds the wheels from locking. */
function stoppingDistance(surface: Surface, vehicle: Vehicle, aids: boolean, v0: number): number {
  const c = onRoad(surface, vehicle), z0 = c.pos[2];
  launch(c, v0); c.gear = 0;
  for (let n = 1; n < 60 / H; n++) {
    step(c, { steer: straight(c), throttle: 0, brake: 1, analog: true }, { aids, auto: false }, H);
    if (c.speedF <= 0.05) return z0 - c.pos[2];
  }
  return NaN;
}

/** The mean deceleration from v0 to v1 with the throttle closed and no brake, m/s²: in neutral (gear 0), or in a gear
 *  with the engine turning with the wheels. */
function coastDown(surface: Surface, vehicle: Vehicle, gear: number, v0: number, v1: number): number {
  const c = onRoad(surface, vehicle);
  launch(c, v0); c.gear = gear;
  if (vehicle.powertrain === 'combustion' && gear > 0) c.rpm = v0 / vehicle.R * vehicle.gears[gear - 1]! * vehicle.final * 60 / (2 * Math.PI);
  for (let n = 1; n < 600 / H; n++) {
    step(c, { steer: straight(c), throttle: 0, brake: 0, analog: true }, { aids: false, auto: false }, H);
    if (c.speedF <= v1) return (v0 - v1) / (n * H);
  }
  return NaN;
}

/** The grade, rise over run, down which the car rolls on at a steady speed in neutral: at a walking pace, where the
 *  air does next to nothing, it is the coefficient of the resistance to rolling (tan θ = Crr). */
function rollingGrade(surface: Surface, vehicle: Vehicle): number {
  const speedsUp = (grade: number): boolean => {
    const c = onRoad(surface, vehicle, hill(surface, -grade));
    launch(c, 2); c.gear = 0;
    for (let n = 0; n < 20 / H; n++) step(c, { steer: straight(c), throttle: 0, brake: 0, analog: true }, { aids: false, auto: false }, H);
    return c.speedF > 2;
  };
  let lo = 0, hi = 0.1;
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (speedsUp(m)) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

/** The steepest grade up which the car starts from a standstill, with the throttle wide open: it has gone 3 m up the
 *  hill within 10 s and faces up it still (a car that slides back can turn round and drive down). */
function steepestStart(surface: Surface, vehicle: Vehicle, aids: boolean): number {
  const climbs = (grade: number): boolean => {
    const c = onRoad(surface, vehicle, hill(surface, grade)), z0 = c.pos[2];
    for (let n = 0; n < 10 / H; n++) step(c, { steer: straight(c), throttle: 1, brake: 0, analog: true }, { aids, auto: true }, H);
    return c.fwd[1] > 0 && z0 - c.pos[2] > 3;
  };
  let lo = 0, hi = 1.2;
  for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (climbs(m)) lo = m; else hi = m; }
  return lo;
}

/** The torque that the engine holds the car back with, at the crankshaft, N m: the difference between coasting in a
 *  gear and in neutral, at the speeds that put the engine within 150 rpm of `rpm`, taken back through the gearing as
 *  if the driveline lost nothing. The masses that the step speeds up or slows: the car, its wheels, and in gear the
 *  engine's crankshaft. */
function engineBraking(vehicle: CombustionVehicle, gear: number, rpm: number): number {
  const ratio = vehicle.gears[gear - 1]! * vehicle.final, at = (r: number): number => r * 2 * Math.PI / 60 / ratio * vehicle.R;
  const wheels = 4 * vehicle.wheelI / vehicle.R ** 2, crank = vehicle.engineI * ratio ** 2 / vehicle.R ** 2;
  const inGear = (vehicle.mass + wheels + crank) * coastDown('tarmac', vehicle, gear, at(rpm + 150), at(rpm - 150));
  const neutral = (vehicle.mass + wheels) * coastDown('tarmac', vehicle, 0, at(rpm + 150), at(rpm - 150));
  return (inGear - neutral) * vehicle.R / ratio;
}

/** A check of one number against a band from a source. `todo` says what was measured while it is outside. */
interface Check { what: string; measure: () => number; band: readonly [low: number, high: number]; unit: string; source: string; todo?: string }
function check(k: Check): void {
  const b = (x: number): string => String(+x.toPrecision(3));
  const band = k.band[1] === Infinity ? `at least ${b(k.band[0])}` : `${b(k.band[0])}–${b(k.band[1])}`;
  test(`${k.what}: ${band}${k.unit ? ' ' + k.unit : ''} (${k.source})`, k.todo ? { todo: k.todo } : {}, t => {
    const x = k.measure();
    t.diagnostic(`measured ${x.toFixed(4)}${k.unit ? ' ' + k.unit : ''}`);      // printed whether it passes or not
    assert.ok(x >= k.band[0] && x <= k.band[1], `${k.what}: ${x.toFixed(3)} ${k.unit}, outside ${band}`);
  });
}

// ---- 1. a real car ----
//
// The Toyota GR Yaris of 2024, as sold in Europe with the six-speed manual gearbox, on Michelin Pilot Sport 4 S tyres
// 225/40 R18. Its numbers are Toyota's (the specification sheets of Toyota Motor Europe, 19 June 2024, and of Toyota GB,
// 4 July 2024, and Toyota GB's press pack of June 2024, read as PDFs), and the tests are AutoBild's of the same car
// (9 February 2025) and AUTO ZEITUNG's of the car with the automatic gearbox (24/2025), read through a web fetch that
// returns a summary of the page, with the tables quoted. Where a number is not published it is chosen, and says so.
// What it checks is the model with numbers that are not the game's: the engine and the gearbox, the 0.9 × 0.9 that
// the driveline passes on, the clutch that slips at a start, the time a shift takes, the air, and the tyre's law.

const YARIS_L = 2.56;                // m between the axles (Toyota)
const YARIS_FRONT = 0.6;             // of the weight, on the front axle: AutoBild weighed 60/40
const YARIS_FD = 3.941, YARIS_FD56 = 3.350;      // two final drives: one for 1st to 4th, one for 5th and 6th (Toyota)
/** The tyre's grip on dry tarmac. Calibrated, not measured: it is the grip at which the car stops from 100 km/h in
 *  AUTO ZEITUNG's 33.8 m, so that test is no test of it. The shape of its curve (where it peaks, how it falls) is the
 *  game's tarmac tyre's: chosen. */
const YARIS_MU = 1.28;
const yarisGrip: TyreGrip = { mu: YARIS_MU, tanAp: Math.tan(7.5 * DEG), kp: 0.11, fall: 0.8, rr: 0.013 };
const yarisMass = 1310 + 80;          // kg: AutoBild weighed the car empty at 1310 kg; with a driver and the instruments, 80 kg (chosen)
const yarisScale = yarisMass / RALLY_CAR.mass;
const yarisTyre: Tyre = { grip: [yarisGrip, yarisGrip, yarisGrip], load: yarisMass * G / 4, pace: YARIS_MU };
/** The setup on tarmac: the four-wheel-drive car's as it was on 2026-12-10, scaled by the mass (chosen), written out
 *  here so that a change to the game's car does not move this one. */
const yarisTarmac = { cgH: 0.46, kf: 52000, kr: 46000, cb: 3700, cr: 5000, bump: 0.09, arbF: 22000, arbR: 14000 };
export const GR_YARIS: CombustionVehicle = {
  ...RALLY_CAR, id: 'gr-yaris-2024-6mt', name: 'Toyota GR Yaris 2024, 6MT',
  // the body: what is not published is the game's four-wheel-drive car's, scaled by the mass (chosen)
  mass: yarisMass, I: [1650 * yarisScale, 1800 * yarisScale, 480 * yarisScale],
  // the engine's inertia and what it holds back with the throttle shut, the wheels' inertia and the couplings: the
  // four-wheel-drive car's of 2026-12-10, written out (chosen)
  engineI: 0.16, engineBrake: 25, engineBrakeRpm: 0.011, wheelI: 1.3,
  diffC: 140, diffCMax: 700, diffF: 60, diffFMax: 400, diffR: 90, diffRMax: 500,
  a: YARIS_L * (1 - YARIS_FRONT), b: YARIS_L * YARIS_FRONT,
  track: (1.536 + 1.572) / 4,         // half the mean of the tracks, 1536 and 1572 mm (Toyota Motor Europe)
  R: 0.309,                           // m rolling: 829 turns a mile for this tyre (tiresize.com, which names no source)
  spinAxis: [-1, 0, 0],               // the engine lies across the car
  // see YARIS_LOW; the red line at 7200 rpm (press pack), and past it the torque falls (chosen)
  torque: [...YARIS_LOW, [3250, 390], [4600, 390], ...YARIS_HIGH, [8000, 150]], turbo: 0,      // the curve is the engine's at full boost; the turbo's lag is left out
  idle: 900, redline: 7200, shiftUp: 7100, shiftDown: 3000, shiftDownTo: 6500,
  // the gear ratios (Toyota); the 5th and 6th turned to the final drive of 1st to 4th, so that the overall ratios are Toyota's
  gears: [3.538, 2.238, 1.535, 1.162, 1.081 * YARIS_FD56 / YARIS_FD, 0.902 * YARIS_FD56 / YARIS_FD], reverse: 3.831, final: YARIS_FD,
  // GR-Four has no centre differential: a multi-plate coupling sends 60:40 to the front in its normal mode (press
  // pack); Torsen differentials on both axles. Here the game's fixed split and viscous couplings stand for them.
  driveFront: 0.6,
  // Cd 0.346 (Toyota Motor Europe, the 6MT); the frontal area is not published: 2.2 m², about 0.84 of the width times
  // the height, 1.805 × 1.455 m (a rule of thumb, from memory). No lift.
  cdA: 0.346 * 2.2, clA: 0, aero: undefined,
  brakeF: 1900 * yarisScale * 1.2, brakeR: 1050 * yarisScale * 1.2,      // enough to lock the wheels (chosen)
  setups: { gravel: yarisTarmac, snow: yarisTarmac, tarmac: { ...yarisTarmac, kf: yarisTarmac.kf * yarisScale, kr: yarisTarmac.kr * yarisScale, arbF: yarisTarmac.arbF * yarisScale, arbR: yarisTarmac.arbR * yarisScale, cb: yarisTarmac.cb * yarisScale, cr: yarisTarmac.cr * yarisScale } },
  tyres: { gravel: yarisTyre, snow: yarisTyre, tarmac: yarisTyre },
};

// AutoBild, 9 February 2025, the 6MT on Pilot Sport 4 S: 0–50 km/h 1.8 s, 0–100 5.0 s, 0–130 7.5 s, 0–160 11.3 s,
// 0–200 19.3 s, from a standstill (no rollout is said to be taken off). The start, to 50 km/h, is held apart; past it
// each step from one speed to the next, so that a quick start does not hide a slow pull, nor the other way. The band
// ±5% (chosen: the three magazine times of this car to 100 km/h, two of them with the automatic, are 5.0 to 5.4 s), and
// for a step ±0.1 s more, as AutoBild gives its times to a tenth.
const AUTOBILD_6MT: readonly [km_h: number, s: number][] = [[50, 1.8], [100, 5.0], [130, 7.5], [160, 11.3], [200, 19.3]];
const YARIS_RUN = once(() => accelerate('tarmac', GR_YARIS, true, AUTOBILD_6MT.map(([v]) => v * KMH)).at);
check({
  what: 'GR Yaris 6MT, 0–50 km/h', measure: () => YARIS_RUN()[0]!, band: [1.8 * 0.95, 1.8 * 1.05], unit: 's', source: 'AutoBild 2025',
  todo: 'measured 1.68 s, 7% quick. Suspects: the grip, calibrated through the brake aid, which stops longer than the tyre\'s peak would (with 1.17 the car takes 1.76 s); the clutch, which takes up at 4400 rpm with all the torque; the turbo, which has no lag here',
});
const YARIS_STEP_TODO: Record<number, string> = {
  130: 'measured 2.83 s, 13% slow: all in 3rd gear, from 5200 to 6750 rpm. A driveline of 0.85 for the 0.81 brings the other steps within 3% (the car 80 kg lighter, within 5%) and leaves this one 7% slow, so the torque here, where only 6500 rpm is published, is a suspect',
  160: 'measured 4.17 s, 10% slow (see 100–130)',
  200: 'measured 8.93 s, 12% slow (see 100–130); a drag area of 0.66 m² for 0.76 brings it within 3%, and leaves 100–130 11% slow',
};
AUTOBILD_6MT.slice(1).forEach(([v, s], i) => {
  const [v0, s0] = AUTOBILD_6MT[i]!, d = s - s0;
  check({
    what: `GR Yaris 6MT, ${v0}–${v} km/h, flat out from a standstill`, measure: () => YARIS_RUN()[i + 1]! - YARIS_RUN()[i]!, band: [d * 0.95 - 0.1, d * 1.05 + 0.1], unit: 's', source: 'AutoBild 2025', todo: YARIS_STEP_TODO[v],
  });
});

// In a gear, AutoBild's same test: 60–100 km/h in 4th 4.0 s, 80–120 km/h in 6th 7.8 s (Auto Świat measured the same
// two times on the car of 2020, 17 January 2021). These go by the torque below the plateau, with no clutch and no
// shift. (AutoBild's times in 5th, 5.3 s from 60 and 6.5 s from 80, are left out: with these ratios 80–120 km/h in 5th
// is on the plateau and should be the quicker, as Auto Świat's 6.2 and 5.4 s are; the two look swapped.) The band ±5%.
check({ what: 'GR Yaris 6MT, 60–100 km/h in 4th', measure: () => inGear('tarmac', GR_YARIS, 4, 60 * KMH, 100 * KMH), band: [4.0 * 0.95, 4.0 * 1.05], unit: 's', source: 'AutoBild 2025' });
check({ what: 'GR Yaris 6MT, 80–120 km/h in 6th', measure: () => inGear('tarmac', GR_YARIS, 6, 80 * KMH, 120 * KMH), band: [7.8 * 0.95, 7.8 * 1.05], unit: 's', source: 'AutoBild 2025' });

// Braking with anti-lock brakes from 50, 100 and 150 km/h, AUTO ZEITUNG 24/2025 (the 8AT, same tyres, cold brakes):
// 8.9, 33.8 and 75.9 m; and from 100 and 200 km/h, AutoBild's Supertest of 31 May 2025 (the 8AT): 32.5 and 131.8 m.
// The grip is calibrated on the 33.8 m, so what these test is how the distance grows with the speed: the air, the
// load on the tyres, the brake aid. Each as a share of its own test's stop from 100 km/h; the band ±3% (chosen).
const yarisStop = (v: number): number => stoppingDistance('tarmac', GR_YARIS, true, v * KMH);
const YARIS_100 = once(() => yarisStop(100));
check({ what: 'GR Yaris, 50–0 km/h over 100–0 km/h', measure: () => yarisStop(50) / YARIS_100(), band: [8.9 / 33.8 * 0.97, 8.9 / 33.8 * 1.03], unit: '', source: 'AUTO ZEITUNG 24/2025' });
check({ what: 'GR Yaris, 150–0 km/h over 100–0 km/h', measure: () => yarisStop(150) / YARIS_100(), band: [75.9 / 33.8 * 0.97, 75.9 / 33.8 * 1.03], unit: '', source: 'AUTO ZEITUNG 24/2025' });
check({
  what: 'GR Yaris, 200–0 km/h over 100–0 km/h', measure: () => yarisStop(200) / YARIS_100(), band: [131.8 / 32.5 * 0.97, 131.8 / 32.5 * 1.03], unit: '', source: 'AutoBild Supertest 2025',
  todo: 'measured 3.81 against 4.06: from 200 km/h the car stops 6% short. Suspects: the model\'s tyre grips as well at any speed, where a real one grips less as it goes faster; the body has no lift here (chosen); the brakes\' heat',
});
test('GR Yaris: the grip is calibrated so that it stops from 100 km/h as AUTO ZEITUNG measured, 33.8 m', () => {
  assert.ok(Math.abs(YARIS_100() / 33.8 - 1) < 0.01, `${YARIS_100().toFixed(2)} m`);
});

// ---- 2. the game's cars against real rally cars ----
//
// What rally cars do is seldom published. The searches of 2026-12-10 found no acceleration of a rally car on gravel,
// snow or ice, no braking distance and no cornering figure on any surface. What there is: a maker's claim for one
// Rally2 car, one instrumented sprint of a works car of 1975, and one maker's setup sheets. Each is one source, so
// these say where the game's cars stand more than they hold them.

// Volkswagen's claim for the Polo GTI R5 (Rally2: 272 PS, 400 N m, 1230 kg): 0–100 km/h in 4.1 s, the surface not
// said (Volkswagen's newsroom, read through a web fetch and in the page's text). The band ±10%, as it is a claim
// (chosen). Rally2 cars weigh 1230 kg at least (five makers' sheets) and Škoda's give 420 to 432 N m.
check({
  what: 'the four-wheel-drive car, 0–100 km/h on tarmac', measure: () => accelerate('tarmac', RALLY_CAR, true, [100 * KMH]).at[0]!, band: [4.1 * 0.9, 4.1 * 1.1], unit: 's', source: 'Volkswagen, Polo GTI R5, a claim',
  todo: 'measured 5.01 s, 22% slow: the car has 330 N m at its peak, where a Rally2 car has 400 to 432, and is 50 kg lighter',
});

// Motor Sport, January 1976: Mäkinen's works Escort RS1800 in tarmac trim (about 245 bhp, 19 cwt, a 5.3:1 final drive),
// timed with a fifth wheel on Boreham's test track: 0–60 mph "in just over 6 1/2 sec." (read through a web fetch and in
// the page's text). The band 6.5 to 7.0 s (chosen, for "just over"). The rear-wheel-drive car has less power (218 N m
// at 7000 rpm, about 160 kW) at about the same mass, 980 kg; and the Escort ran on the tyres of 1975. No aids, as then.
check({
  what: 'the rear-wheel-drive car, 0–60 mph on tarmac, no aids', measure: () => accelerate('tarmac', CLASSIC, false, [60 * MPH]).at[0]!, band: [6.5, 7.0], unit: 's', source: 'Motor Sport 1976, Escort RS1800, fifth wheel',
  todo: 'measured 6.22 s, 4% quicker than a car with more power. Suspects: the game\'s tarmac tyre, which grips 1.05, against the tyres of 1975; the start',
});

// Citroën Racing's base setups of a Rally2 car (raceandrally.com, PDFs read as text): on gravel, springs of 20 N/mm
// front and rear and ride heights of 168 and 188 mm (24 February 2020); on tarmac 45 N/mm with little grip (25 February
// 2020) to 55 front and 50 rear with good grip (25 March 2021), and ride heights of 107 to 110 and 132 to 134 mm. So a
// tarmac spring is 2.25 to 2.75 times a gravel one, and the car sits 54 to 61 mm higher on gravel. The sheets give the
// rate of the spring, not at the wheel; the ratio of the two setups of one car does not depend on it. Tuned to, since
// 2026-12-10 (vehicle.ts, above RALLY_CAR): the game's cars had 1.63 and 40 mm, and are now set to the middle of these,
// so these hold that every car keeps to them, not that they are right.
for (const car of VEHICLES) {
  check({
    what: `the ${car.name.toLowerCase()} car's front springs, tarmac over gravel`, measure: () => car.setups.tarmac.kf / car.setups.gravel.kf, band: [45 / 20, 55 / 20], unit: '', source: 'Citroën Racing, Rally2 setups',
  });
  check({
    what: `the ${car.name.toLowerCase()} car, how much higher it sits on gravel than on tarmac`, measure: () => 1000 * (car.setups.gravel.cgH - car.setups.tarmac.cgH), band: [54, 61], unit: 'mm', source: 'Citroën Racing, Rally2 setups',
  });
}

// ---- 3. the model's coefficients against the literature ----
//
// J. Y. Wong, Theory of Ground Vehicles, 4th edition (Wiley 2008), read in the publisher's excerpt of its first chapter
// (catalogimages.wiley.com, 9780470170380.excerpt.pdf); the EPA's measurements of a Mazda 2.0 L engine (NVFEL, 2014
// Mazda 2.0L SKYACTIV-G, test data package of 2018, read from its spreadsheet); and winter-tyre tests of magazines and
// of the University of Alaska, as their pages or a reproduction give them. The figures for road tyres are not those of
// a rally car's tyres, and for these no measurement was found. The game's tyres are rally tyres (the user's decision of
// 2026-12-10): they are not held to a road tyre's figure, only to grip at least as well as the best road tyre measured
// on the same ground (chosen: a tyre made for gravel or snow is not worse there than one made for the road).

// The resistance to rolling, rolled down a gentle slope. Wong's table 1.1 (from Bosch's Automotive Handbook, 1996):
// car tyres on concrete or asphalt 0.013; rolled gravel 0.02, tarmacadam 0.025, an unpaved road 0.05. On a sealed
// road, Wong quotes DeRaad (1977): a third more on coarse sealcoat, 12% less on polished concrete: 0.0114 to 0.0173.
check({ what: 'rolling resistance on tarmac, from the grade down which a car rolls on', measure: () => rollingGrade('tarmac', RALLY_CAR), band: [0.013 * 0.88, 0.013 * 1.33], unit: '', source: 'Wong, table 1.1 and p. 11' });
check({ what: 'rolling resistance on a gravel road, the same way', measure: () => rollingGrade('gravel', RALLY_CAR), band: [0.02, 0.05], unit: '', source: 'Wong, table 1.1: rolled gravel to an unpaved road' });

// Engine braking. The EPA motored a warm Mazda 2.0 L SKYACTIV-G with its throttle shut, its fuel cut and only its water
// pump driven: 22.7 N m at 2000 rpm, 27.5 at 3001, 32.2 at 4000. The game's engines have no displacement; the
// four-wheel-drive car's is taken here as 2.0 L (chosen), so that the figures compare as they are. The band ±25%
// (chosen: the correlation of four-cylinder engines' friction that Marwaha and Subramanian give, 2022, puts 2.0 L at
// 23.4 and 37.7 N m at 2000 and 4000 rpm, within 17% of the Mazda). Measured in 3rd gear. Tuned to, since 2026-12-10:
// the game's engines hold back with a line through these points (ENGINE_BRAKE, vehicle.ts), so this is no test of the
// law; what it holds is that the line reaches the wheels through the gearbox as it was drawn. Before, with 25 N m and
// 0.011 N m per rpm (chosen), it measured 42.1, 51.8 and 61.3 N m.
for (const [rpm, nm] of [[2000, 22.7], [3000, 27.5], [4000, 32.2]] as const) check({
  what: `engine braking of the four-wheel-drive car at ${rpm} rpm`, measure: () => engineBraking(RALLY_CAR, 3, rpm), band: [nm * 0.75, nm * 1.25], unit: 'N m', source: 'EPA, Mazda 2.0 L, motoring',
});

// Grip on snow, by braking from 50 km/h with anti-lock brakes, as the mean deceleration in g (worked out from the
// distance): winter tyres in AutoBild's tests of 2019 (24.0 to 31.7 m) and 2025 (22.9 to 26.2 m) and AUTO ZEITUNG's of
// 2025 (25.7 to 27.6 m): 0.31 to 0.43 g. The game's snow tyre (grip 0.6, chosen) gave 0.70 g.
check({
  what: 'the four-wheel-drive car braking on a snow road from 50 km/h, mean deceleration', measure: () => (50 * KMH) ** 2 / (2 * G * stoppingDistance('snow', RALLY_CAR, true, 50 * KMH)), band: [0.43, Infinity], unit: 'g', source: 'the best winter tyre of AutoBild 2019, 2025; AUTO ZEITUNG 2025',
});
// On gravel, with the wheels locked: Wong's table 1.2 of average adhesion (from Taborek, 1957), gravel 0.6 at its
// peak and 0.55 sliding. The game's gravel tyre (grip 0.8, chosen), with the gravel it pushes up, gave 0.91 g.
check({
  what: 'the four-wheel-drive car braking on a gravel road from 100 km/h on locked wheels, mean deceleration', measure: () => (100 * KMH) ** 2 / (2 * G * stoppingDistance('gravel', RALLY_CAR, false, 100 * KMH)), band: [0.55, Infinity], unit: 'g', source: 'Wong, table 1.2: road tyres, sliding',
});
// Starting up a hill on snow: the steepest grade from which road cars with two driven wheels start on packed snow, on
// winter, studded and all-season tyres, 15 to 18% (Lu, Junge and Esch, 1995, as Scheibe, WSDOT WA-RD 551.1, 2002,
// table 8, reproduces it). Worked out from the acceleration of traction tests on the level, not driven up a hill. The
// game's cars with two driven wheels start on 26 and 25% (rear and front), with no aids.
for (const car of [CLASSIC, FRONT_DRIVE]) check({
  what: `the ${car.name.toLowerCase()} car starting up a hill on a snow road, steepest grade`, measure: () => steepestStart('snow', car, false), band: [0.18, Infinity], unit: '', source: 'Lu et al. 1995, via Scheibe 2002; road tyres',
});

