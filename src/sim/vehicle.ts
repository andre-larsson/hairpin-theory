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
  id: string;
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
  /** Torque at full throttle, as points to draw a line through. */
  torque: [rpm: number, nm: number][];
  idle: number; redline: number;
  /** The automatic gearbox shifts up above shiftUp, and down below shiftDown if the lower gear then turns slower than shiftDownTo. */
  shiftUp: number; shiftDown: number; shiftDownTo: number;
  gears: number[]; reverse: number; final: number;
  /** The three differentials split the torque evenly, each with a viscous coupling across it: between the axles (C),
   *  between the front wheels (F) and between the rear wheels (R). N m per rad/s of difference in speed, and the
   *  most that the coupling passes, N m. Nothing for an open differential. */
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
  /** The power, in W, and the top speed, in m/s, that the reference speeds count on. */
  pacePower: number; paceTop: number;
}

const grip = (mu: number, apDeg: number, kp: number, fall: number, rr: number): TyreGrip => ({ mu, tanAp: Math.tan(apDeg * DEG), kp, fall, rr });

/** Loose Gravel's car: a four-wheel-drive rally car with a turbo. `test/reference.test.ts` holds it to the reference. */
export const RALLY_CAR: Vehicle = {
  id: 'rally-car',
  mass: 1180, I: [1650, 1800, 480],
  a: 1.13, b: 1.33, track: 0.73, R: 0.31, top: 0.15,
  hull: [[-0.8, -0.2, -1.95], [0.8, -0.2, -1.95], [-0.8, -0.2, 1.95], [0.8, -0.2, 1.95], [-0.82, 0.3, -1.9], [0.82, 0.3, -1.9], [-0.82, 0.32, 1.9], [0.82, 0.32, 1.9],
    [-0.62, 0.84, -0.35], [0.62, 0.84, -0.35], [-0.62, 0.82, 1.05], [0.62, 0.82, 1.05]],
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.3, engineI: 0.16,
  torque: [[1000, 150], [2000, 215], [3000, 285], [4000, 325], [5000, 330], [6000, 310], [7000, 265], [7600, 215], [9000, 120]],
  idle: 1000, redline: 7400,
  shiftUp: 6900, shiftDown: 3700, shiftDownTo: 6500,
  gears: [3.3, 2.1, 1.5, 1.15, 0.92], reverse: 3.2, final: 4.3,
  diffC: 140, diffCMax: 700, diffF: 60, diffFMax: 400, diffR: 90, diffRMax: 500,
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
  pacePower: 200000, paceTop: 47,
};

/** The vehicle set up for another gravity: springs and anti-roll bars in proportion to it, so that the car rests
 *  at the same height with the same travel left, and dampers by its square root, so that a bounce dies as quickly
 *  for its length. The parts that are what they are stay: the bump stops, the tyres. For the gravity the vehicle
 *  is set up for already, it is the vehicle itself. */
export function setUpFor(vehicle: Vehicle, gravity: number): Vehicle {
  if (gravity === vehicle.setupGravity) return vehicle;
  const r = gravity / vehicle.setupGravity, d = Math.sqrt(r), setups = {} as Record<Surface, Setup>;
  for (const surface of Object.keys(vehicle.setups) as Surface[]) {
    const su = vehicle.setups[surface];
    setups[surface] = { ...su, kf: su.kf * r, kr: su.kr * r, arbF: su.arbF * r, arbR: su.arbR * r, cb: su.cb * d, cr: su.cr * d };
  }
  return { ...vehicle, setupGravity: gravity, setups };
}
