// A vehicle: every number that describes the car and not the world it drives in. The simulation takes it as an
// input, next to the environment. Axes: +X right, +Y up, +Z back. Lengths in metres from the centre of mass.

import { DEG, type Vec3 } from './util.ts';
import type { Surface } from './stage.ts';

/** How one tyre grips one kind of ground.
 *  mu: peak grip.  tanAp: tangent of the slip angle at the peak.  kp: slip ratio at the peak.
 *  fall: grip left when sliding hard.  rr: rolling resistance. */
export interface TyreGrip { mu: number; tanAp: number; kp: number; fall: number; rr: number }
/** The tyre fitted for one surface. */
export interface Tyre {
  /** Grip on the three zones of a stage: road, verge, off the road. */
  grip: [road: TyreGrip, verge: TyreGrip, off: TyreGrip];
  /** The wheel load, in N, at which the grip is 1.0 times mu. More load gives less, less load gives more. */
  load: number;
  /** The grip that the reference speeds count on, for the road. */
  pace: number;
}
/** Springs, dampers and anti-roll bars for one surface.
 *  cgH: height of the centre of mass at rest, under the gravity the setup was made for.  kf, kr: spring rates, N/m.
 *  cb, cr: damping in bump and in rebound, N per m/s.  bump: travel from rest to the bump stop.  arbF, arbR: anti-roll bars, N/m. */
export interface Setup { cgH: number; kf: number; kr: number; cb: number; cr: number; bump: number; arbF: number; arbR: number }

export interface Vehicle {
  /** `id` is for the address and the code, `name` for the driver. */
  id: string; name: string;
  // ---- body ----
  mass: number;
  /** Moments of inertia about right (pitch), up (yaw) and back (roll), kg m². */
  I: Vec3;
  /** Centre of mass to the front axle, and to the rear axle. */
  a: number; b: number;
  /** Half the distance between the wheels of an axle. */
  track: number;
  /** Wheel radius. */
  R: number;
  /** Height of the top of the suspension above the centre of mass. */
  top: number;
  /** Body points that can touch the ground. */
  hull: Vec3[];
  /** The body against the ground: stiffness N/m, damping N per m/s, friction. */
  hullK: number; hullC: number; hullMu: number;
  /** The body against trees, rocks and posts, seen from above: three circles of radius bumperR, bumperStep apart
   *  along the car, touching at height bumperY. */
  bumperR: number; bumperStep: number; bumperY: number;
  // ---- engine and gearbox ----
  wheelI: number; engineI: number;
  /** What the engine holds back with the throttle closed, and above the redline: N m, and N m more per rpm. */
  engineBrake: number; engineBrakeRpm: number;
  /** Torque at full throttle, as points to draw a line through. */
  torque: [rpm: number, nm: number][];
  /** Of that torque, the share that waits for the turbo to spin up. Nothing for an engine with no turbo. */
  turbo: number;
  idle: number; redline: number;
  /** The automatic gearbox shifts up above shiftUp, and down below shiftDown if the lower gear then turns slower than shiftDownTo. */
  shiftUp: number; shiftDown: number; shiftDownTo: number;
  gears: number[]; reverse: number; final: number;
  /** Of the torque, the share that goes to the front axle: a half for four-wheel drive, nothing for rear-wheel drive. */
  driveFront: number;
  /** The differentials, each with a viscous coupling across it: between the axles (C), between the front wheels (F)
   *  and between the rear wheels (R). N m per rad/s of difference in speed, and the most that the coupling passes,
   *  N m. Nothing for an open differential, and for one that the car does not have. */
  diffC: number; diffCMax: number; diffF: number; diffFMax: number; diffR: number; diffRMax: number;
  // ---- steering, air, brakes ----
  maxLock: number;
  /** Drag area and lift area (pointing down), m². */
  cdA: number; clA: number;
  /** Brake torque per wheel at full pedal, N m. The handbrake adds to the rear. */
  brakeF: number; brakeR: number; handbrake: number;
  // ---- suspension and tyres ----
  /** Stiffness of the bump stops, N/m. */
  bumpStop: number;
  /** The gravity the setups were made for. Under it the car rests at cgH. The springs keep their length in any
   *  other gravity, so the car rests higher or lower there. */
  setupGravity: number;
  setups: Record<Surface, Setup>;
  tyres: Record<Surface, Tyre>;
  // ---- for the reference speeds ----
  /** The power, in W, and the top speed, in m/s, that the reference speeds count on, and the share of the tyres'
   *  pace grip that they count on under power: less for a car that drives one axle. */
  pacePower: number; paceTop: number; paceTraction: number;
}

const grip = (mu: number, apDeg: number, kp: number, fall: number, rr: number): TyreGrip => ({ mu, tanAp: Math.tan(apDeg * DEG), kp, fall, rr });

/** Loose Gravel's car: a four-wheel-drive rally car with a turbo. `test/reference.test.ts` holds it to the reference. */
export const RALLY_CAR: Vehicle = {
  id: 'rally-car', name: 'Four-wheel drive',
  mass: 1180, I: [1650, 1800, 480],
  a: 1.13, b: 1.33, track: 0.73, R: 0.31, top: 0.15,
  hull: [[-0.8, -0.2, -1.95], [0.8, -0.2, -1.95], [-0.8, -0.2, 1.95], [0.8, -0.2, 1.95], [-0.82, 0.3, -1.9], [0.82, 0.3, -1.9], [-0.82, 0.32, 1.9], [0.82, 0.32, 1.9],
    [-0.62, 0.84, -0.35], [0.62, 0.84, -0.35], [-0.62, 0.82, 1.05], [0.62, 0.82, 1.05]],
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.3, engineI: 0.16, engineBrake: 25, engineBrakeRpm: 0.011,
  torque: [[1000, 150], [2000, 215], [3000, 285], [4000, 325], [5000, 330], [6000, 310], [7000, 265], [7600, 215], [9000, 120]], turbo: 0.4,
  idle: 1000, redline: 7400,
  shiftUp: 6900, shiftDown: 3700, shiftDownTo: 6500,
  gears: [3.3, 2.1, 1.5, 1.15, 0.92], reverse: 3.2, final: 4.3,
  driveFront: 0.5, diffC: 140, diffCMax: 700, diffF: 60, diffFMax: 400, diffR: 90, diffRMax: 500,
  maxLock: 33 * DEG, cdA: 0.72, clA: 0.3,
  brakeF: 1900, brakeR: 1050, handbrake: 2800,
  bumpStop: 160000,
  setupGravity: 9.81,
  setups: {
    gravel: { cgH: 0.5, kf: 32000, kr: 28000, cb: 2600, cr: 3700, bump: 0.13, arbF: 12000, arbR: 7000 },
    snow: { cgH: 0.5, kf: 30000, kr: 26000, cb: 2500, cr: 3500, bump: 0.13, arbF: 11000, arbR: 6500 },
    tarmac: { cgH: 0.46, kf: 52000, kr: 46000, cb: 3700, cr: 5000, bump: 0.09, arbF: 22000, arbR: 14000 },
  },
  tyres: {
    gravel: { grip: [grip(0.80, 13, 0.20, 0.88, 0.022), grip(0.70, 14, 0.22, 0.90, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 3000, pace: 0.78 },
    snow: { grip: [grip(0.60, 11, 0.18, 0.86, 0.03), grip(0.42, 12, 0.2, 0.88, 0.06), grip(0.32, 14, 0.25, 0.9, 0.12)], load: 3000, pace: 0.58 },
    tarmac: { grip: [grip(1.05, 7.5, 0.11, 0.80, 0.013), grip(0.70, 13, 0.2, 0.88, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 3000, pace: 1.05 },
  },
  pacePower: 200000, paceTop: 47, paceTraction: 0.62,
};

/** A rear-wheel-drive rally car of an older kind: lighter, with less grip to put its power down, an engine with no
 *  turbo that wants its revs, and a limited-slip differential at the back. It is not from Loose Gravel, and no
 *  reference holds it: `test/vehicles.test.ts` says what it must do. */
export const CLASSIC: Vehicle = {
  id: 'classic', name: 'Rear-wheel drive',
  mass: 980, I: [1250, 1380, 360],
  a: 1.13, b: 1.27, track: 0.69, R: 0.3, top: 0.15,
  hull: RALLY_CAR.hull.map((p): Vec3 => [p[0], p[1], p[2]]),
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.1, engineI: 0.12, engineBrake: 20, engineBrakeRpm: 0.009,
  torque: [[1000, 105], [2000, 140], [3000, 168], [4000, 188], [5000, 203], [6000, 214], [7000, 218], [8000, 208], [8600, 192], [10000, 110]], turbo: 0,
  idle: 1100, redline: 8900,
  shiftUp: 8400, shiftDown: 4600, shiftDownTo: 8000,
  gears: [2.95, 2.05, 1.55, 1.22, 1], reverse: 3.1, final: 4.7,
  driveFront: 0, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 150, diffRMax: 600,
  maxLock: 36 * DEG, cdA: 0.68, clA: 0.12,
  brakeF: 1650, brakeR: 800, handbrake: 2400,
  bumpStop: 150000,
  setupGravity: 9.81,
  setups: {
    gravel: { cgH: 0.5, kf: 27000, kr: 23000, cb: 2200, cr: 3200, bump: 0.13, arbF: 11000, arbR: 4000 },
    snow: { cgH: 0.5, kf: 25000, kr: 21500, cb: 2100, cr: 3000, bump: 0.13, arbF: 10000, arbR: 3500 },
    tarmac: { cgH: 0.46, kf: 44000, kr: 38000, cb: 3200, cr: 4400, bump: 0.09, arbF: 20000, arbR: 9000 },
  },
  tyres: {
    gravel: { grip: [grip(0.80, 13, 0.20, 0.88, 0.022), grip(0.70, 14, 0.22, 0.90, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 2600, pace: 0.76 },
    snow: { grip: [grip(0.60, 11, 0.18, 0.86, 0.03), grip(0.42, 12, 0.2, 0.88, 0.06), grip(0.32, 14, 0.25, 0.9, 0.12)], load: 2600, pace: 0.56 },
    tarmac: { grip: [grip(1.05, 7.5, 0.11, 0.80, 0.013), grip(0.70, 13, 0.2, 0.88, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 2600, pace: 1.02 },
  },
  pacePower: 150000, paceTop: 45, paceTraction: 0.36,
};
export const VEHICLES: readonly Vehicle[] = [RALLY_CAR, CLASSIC];

/** The vehicle set up for another gravity, so that it does there what it does under its own, with every speed
 *  smaller by the square root of the gravity ratio and every time longer by it:
 *  - springs and anti-roll bars in proportion to the gravity, so that the car rests at the same height with the
 *    same travel left, and dampers by its square root, so that a bounce dies as quickly for its length;
 *  - the engine's torque by the gravity to the power of 1.5 and the final drive shorter by its square root, so that
 *    the tyres get as much of what they can hold as before, in the same gears at the same revs, and what the
 *    engine holds back with the throttle closed alike; the engine's
 *    inertia with the gravity, so that the wheels spin up as they did; the couplings of the differentials so that
 *    they bind the wheels as much as before; the brakes with the gravity, so that the pedal does as much; and the
 *    pace's power and top speed alike.
 *  The parts that are what they are stay: the body, the tyres, the bump stops. For the gravity the
 *  vehicle is set up for already, it is the vehicle itself. */
export function setUpFor(vehicle: Vehicle, gravity: number): Vehicle {
  if (gravity === vehicle.setupGravity) return vehicle;
  if (!(gravity > 0)) throw new RangeError(`no car can be set up for a gravity of ${gravity} m/s²`);
  const r = gravity / vehicle.setupGravity, d = Math.sqrt(r), setups = {} as Record<Surface, Setup>;
  for (const surface of Object.keys(vehicle.setups) as Surface[]) {
    const su = vehicle.setups[surface];
    setups[surface] = { ...su, kf: su.kf * r, kr: su.kr * r, arbF: su.arbF * r, arbR: su.arbR * r, cb: su.cb * d, cr: su.cr * d };
  }
  return {
    ...vehicle, setupGravity: gravity, setups,
    torque: vehicle.torque.map(([rpm, nm]): [number, number] => [rpm, nm * r * d]), final: vehicle.final / d, engineI: vehicle.engineI * r,
    engineBrake: vehicle.engineBrake * r * d, engineBrakeRpm: vehicle.engineBrakeRpm * r * d,
    brakeF: vehicle.brakeF * r, brakeR: vehicle.brakeR * r, handbrake: vehicle.handbrake * r,
    diffC: vehicle.diffC * d, diffCMax: vehicle.diffCMax * r, diffF: vehicle.diffF * d, diffFMax: vehicle.diffFMax * r, diffR: vehicle.diffR * d, diffRMax: vehicle.diffRMax * r,
    pacePower: vehicle.pacePower * r * d, paceTop: vehicle.paceTop * d,
  };
}
