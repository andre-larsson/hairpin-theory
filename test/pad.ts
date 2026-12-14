// A flat test pad, for the tests that hold the simulation to answers that physics gives without it: level ground at
// height 0, forty kilometres square, with no bumps, no drag of its own and nothing to hit.
//
// It is a Stage like any other, so the car is the simulation's own. The trick is in where the car stands: more than
// 9 m from a road, the ground of a stage is its height grid, and the pad's grid is one cell of zeros (and the mean
// of zeros is exactly zero). Its road is three samples at the west edge that nothing drives on.

import type { Environment } from '../src/sim/environment.ts';
import { EARTH_LAND } from '../src/sim/land.ts';
import { carStep, makeCar, placeCar, type Car, type Input, type Options } from '../src/sim/physics.ts';
import { DS, STAGES, type GroundZone, type Stage, type Surface } from '../src/sim/stage.ts';
import type { Tyre, TyreGrip, Vehicle } from '../src/sim/vehicle.ts';

export const PAD = 40000;
const NO_ONE = { data: new Float32Array(0), ranges: new Map<number, [number, number]>(), count: 0 };
/** Ground with no bumps and no drag. The pad's cars stand on it whatever the zone. */
const LEVEL: GroundZone = { kind: 'tarmac', rough: 0, drag: 0, heap: 0 };

export function makePad(surface: Surface): Stage {
  const n = 3, f = (v: number[]): Float32Array => new Float32Array(v), zeros = (): Float32Array => new Float32Array(n);
  return {
    def: { ...STAGES[0]!, id: 'pad', name: 'PAD', surface, label: 'PAD' }, seed: 0, n, length: (n - 1) * DS, startS: 0, finishS: (n - 1) * DS, segs: [],
    sizeX: PAD, sizeZ: PAD, land: EARTH_LAND, roadside: [], crowds: [], people: { stand: NO_ONE, sit: NO_ONE },
    buildings: { house: NO_ONE, barn: NO_ONE, shed: NO_ONE }, farms: [],
    base: { habitat: NO_ONE, lander: NO_ONE, buggy: NO_ONE, rover: NO_ONE, rotorcraft: NO_ONE, array: NO_ONE, mast: NO_ONE }, camps: [], life: { mat: NO_ONE, cushion: NO_ONE, frond: NO_ONE }, walls: { list: [], cell: 8, w: 1, map: new Map() },
    px: zeros(), py: zeros(), pz: f([PAD / 2, PAD / 2 - DS, PAD / 2 - 2 * DS]), tx: zeros(), tz: f([-1, -1, -1]),      // the road runs north
    kap: zeros(), bank: zeros(), hw: f([3, 3, 3]), dl: zeros(), dr: zeros(),
    crests: [], heading0: 0, hcell: 20, hw_: 1, hash: new Map(), notes: [],
    grid: { nx: 2, nz: 2, cell: PAD, h: new Float32Array(4), dm: new Float32Array(4).fill(1e6), steep: 0 },
    gates: [], obst: { list: [], cell: 8, w: 1, map: new Map() }, chunkSize: 80, chunkW: 1,
    inst: { spruce: none(), birch: none(), rock: none(), fern: none(), tuft: none() },
  };
}
const none = (): Stage['inst']['spruce'] => ({ data: new Float32Array(0), ranges: new Map(), count: 0 });

/** The vehicle with one grip under its tyre for the pad's surface, wherever it stands; `tyre` changes that tyre. */
export function padVehicle<V extends Vehicle>(vehicle: V, surface: Surface, tyre: Partial<Tyre> & { road?: Partial<TyreGrip> } = {}): V {
  const v = structuredClone(vehicle), t = v.tyres[surface], { road, ...rest } = tyre;
  Object.assign(t, rest);
  const grip: TyreGrip = { ...t.grip[0], ...road };
  t.grip = [grip, grip, grip];
  return v;
}

/** A car at rest in the middle of the pad, its nose to the north (-Z). */
export function padCar(pad: Stage, vehicle: Vehicle, env: Environment): Car {
  const c = makeCar(pad, vehicle, env);
  c.tyreWindow = undefined;      // the tyres grip as their law says, as warm tyres do (test/tyre-heat.test.ts holds the rest)
  c.ground = [LEVEL, LEVEL, LEVEL];
  placeCar(c, 0, PAD / 2);
  return c;
}

/** Sets the car moving straight ahead at v m/s, its wheels turning with the ground. */
export function launch(c: Car, v: number): void {
  c.vel = [c.fwd[0] * v, c.fwd[1] * v, c.fwd[2] * v];
  for (const w of c.wheel) w.omega = v / c.spec.R;
  c.speed = v; c.speedF = v;
}

/** One step of the simulation of h seconds. At 1/240 s and below, a step is one substep of the physics. */
export function step(c: Car, input: Input, opt: Options, h: number): void {
  carStep(c, input, h, opt);
  c.events.length = 0;
}

/** The steering that holds a car on the pad's road, which runs north: what a driver does to keep it straight. A car
 *  whose wheels spin or lock does not come back from a turn by itself, and what spins in it (the crankshaft of an
 *  engine that lies along the car) turns it a little as it pitches. */
export function straight(c: Car): number {
  const heading = Math.atan2(c.fwd[0], -c.fwd[2]), yaw = c.w[0] * c.up[0] + c.w[1] * c.up[1] + c.w[2] * c.up[2];
  return Math.max(-1, Math.min(1, -2 * heading + 0.3 * yaw));
}
