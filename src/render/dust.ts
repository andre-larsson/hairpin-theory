// Dust and stones that the wheels throw, for the picture only: nothing of it goes back into the simulation, it draws
// from a random stream of its own, and it stands still while the race is paused. Numbers only, so that the tests can
// hold it to the closed forms; view.ts draws it (gl.ts: dustMaterial).
//
// How much: a car on an unpaved road raises PM-30 (particles of 30 µm and less: "total suspended particulate") by
// AP-42's equation for publicly accessible unpaved roads (US EPA, AP-42 section 13.2.2, November 2006, equation 1b,
// with its constants for PM-30 from table 13.2.2-2, k 6.0 lb per vehicle mile, a 1, c 0.3, d 0.3, and its default
// moisture, 0.5%): E = k (s/12)^a (S/30)^d / (M/0.5)^c, with S the speed in mph. Its term for the exhaust and the
// brakes and tyres of the fleet of the 1980s (0.00047 lb per mile) is left out, and the silt of the road, s, is taken
// at 20% (chosen, within the 1.8 to 35% that the equation was made on, for a dry gravel road in summer; its own table
// of silt is for industrial roads; at 10% a puff by the wheel took out an eighth of the light, and the dust was hard to
// see against the road). The equation's form is the one that AP-42's text names the variables of: the equation itself is an image in
// the PDF. It was made from 16 to 88 km/h; above that it is carried on as it is. A tyre that slides throws more: the
// mass goes with the distance that the tread moves over the ground, rolling or sliding (chosen). The same mass is
// thrown on every world, by the ground's own grains: an assumption.
//
// How it moves: each grain falls under the world's gravity, less the air's buoyancy, and the air drags it by Stokes's
// law with Cunningham's correction for a thin gas (where the grain is not much larger than the gas's mean free path, as
// on Mars) and Schiller and Naumann's for a grain that moves fast against the air. The step is exact for a drag that
// goes with the speed (the drag's time is taken at the step's start): with no air it is the parabola of a thrown
// stone, and in air a fine grain stops within milliseconds and falls at its settling speed, which is how dust hangs
// where there is air. The air itself moves behind a car: its wake carries the dust after it and lifts it (a share of the
// car's speed and a rise, each fading: chosen), and its eddies spread a cloud (an eddy diffusivity: chosen); and the
// wind carries all of it (sim/wind.ts), less near the ground.
// A cloud of dust is a puff: its grains all of one size, spread as a Gaussian, whose optical depth through its middle is
// 3 m / (ρ d 2π σ²) (grains far larger than the light's wavelength take out twice their cross-section). In vacuum a
// puff's grains spread by their own velocities and land as stones do.
//
// How it looks (gl.ts: DUST_VS, DUST_FS, and since 2026-12-22 all of this): ragged, by a noise; faded out toward the
// ground under it; in the shade where the sun's map has shade; and bright toward the sun, as it scatters forward
// (dustGlow). A puff that the eye comes into is no longer a square before it but a haze round it (dustAround). The
// coarse sand that the wheels throw is sand.ts's.

import type { Environment } from '../sim/environment.ts';
import { COOLANT_TIME, coolantShare, type Seen, type SeenWheel } from '../sim/physics.ts';
import { groundAt, type Ground, type GroundZone, type Stage } from '../sim/stage.ts';
import { rng, smooth, type Vec3 } from '../sim/util.ts';
import { fanFlow, fanJet } from '../sim/vehicle.ts';
import { windAt, type Wind } from '../sim/wind.ts';
import { FANS } from './car-body.ts';
import { CG } from './models.ts';

/** A gas as dust moves through it: its viscosity, Pa s, and its molar mass, kg/mol. The viscosities are those of
 *  src/audio/air.ts (the layers keep them apart): Earth's air at 20 °C, the carbon dioxide of Mars at 240 K, the
 *  nitrogen of Titan at 94 K and of LHS 1140 b at 267 K (NIST Chemistry WebBook). */
export const DUST_GASES: Readonly<Record<string, { viscosity: number; molar: number }>> = {
  earth: { viscosity: 1.81e-5, molar: 0.028965 }, mars: { viscosity: 1.209e-5, molar: 0.04401 },
  titan: { viscosity: 6.59e-6, molar: 0.028014 }, lhs1140b: { viscosity: 1.63324e-5, molar: 0.028014 },
};
const R_GAS = 8.314462618;

/** The air where the dust is: its density, kg/m³, viscosity, Pa s, the gas's mean free path, m, and the gravity. */
export interface DustAir { density: number; viscosity: number; path: number; gravity: number }
/** The air of an environment, as dust moves through it. Earth's air wherever there is Earth's oxygen (a dome), and
 *  none in vacuum. */
export function dustAir(env: Environment): DustAir {
  if (!(env.airDensity > 0)) return { density: 0, viscosity: 0, path: Infinity, gravity: env.gravity };
  const earthLike = env.oxygen > 0.5 * env.airDensity * 0.231;
  const gas = earthLike ? DUST_GASES.earth! : DUST_GASES[env.id.split('-')[0]!] ?? DUST_GASES.earth!;
  // λ = μ / p · √(π R T / 2M), with p = ρ R T / M
  const path = gas.viscosity / env.airDensity * Math.sqrt(Math.PI * gas.molar / (2 * R_GAS * env.temperature));
  return { density: env.airDensity, viscosity: gas.viscosity, path, gravity: env.gravity };
}

/** Grains of one kind: their diameter, m, and density, kg/m³, and the colour they reflect. */
export interface Grain { d: number; rho: number; albedo: Vec3 }
/** The stones that a tyre throws: grit of 4 mm (chosen). */
export const STONE: Grain = { d: 0.004, rho: 2650, albedo: [0.25, 0.23, 0.2] };
/** Half of what a stone is drawn across, m, from the least to the most: larger than the grit, as a tyre throws larger
 *  stones too, and small enough to be one (chosen; until 2026-12-22 every stone was a disc of 6 cm). */
export const STONE_SEEN: readonly [number, number] = [0.004, 0.013];
/** The stones' colour, by the world, as its rocks are drawn (chosen); how they fly is STONE's on every world. */
export function stoneColour(st: Stage, env: Environment): Vec3 {
  if (st.dome) return [0.14, 0.135, 0.13];
  if (st.def.surface === 'snow' || !!st.land.looseSnow) return [0.7, 0.74, 0.8];      // lumps of ice
  switch (env.id.split('-')[0]) {
    case 'moon': return [0.13, 0.12, 0.11];
    case 'mars': return [0.22, 0.12, 0.07];
    case 'titan': return [0.19, 0.16, 0.12];
    default: return STONE.albedo;
  }
}
/** The dust of Mars, which its dust devils raise too, over its frost as well (devils.ts). */
export const MARS_DUST: Grain = Object.freeze<Grain>({ d: 10e-6, rho: 2650, albedo: [0.4, 0.24, 0.13] });
/** The fine dust of a ground (all chosen within what is known): a road's silt of 10 µm of quartz, pale; snow's crystals
 *  of 100 µm of ice; the Moon's regolith at 3100 kg/m³ (its grains' density, Lunar Sourcebook); the dust of Mars, 10 µm
 *  (what hangs in its sky is about 3 µm across, but wheels raise it in clumps; at 3 µm, six times AP-42's mass hid the
 *  car from the camera behind it), and its frost of carbon dioxide (1560 kg/m³); Titan's organic sand at 1200 kg/m³;
 *  a dome's basalt dust. */
export function dustOf(st: Stage, env: Environment): Grain {
  const snow = st.def.surface === 'snow' || !!st.land.looseSnow;
  if (st.dome) return { d: 10e-6, rho: 2900, albedo: [0.22, 0.21, 0.2] };
  // the world, whatever the weather and whatever gravity and air the driver gave it: the first part of the id
  const world = env.id.split('-')[0];
  if (snow) return world === 'mars' ? { d: 100e-6, rho: 1560, albedo: [0.8, 0.78, 0.76] } : { d: 100e-6, rho: 917, albedo: [0.85, 0.87, 0.9] };
  switch (world) {
    case 'moon': return { d: 10e-6, rho: 3100, albedo: [0.16, 0.15, 0.14] };
    case 'mars': return MARS_DUST;
    case 'titan': return { d: 30e-6, rho: 1200, albedo: [0.2, 0.17, 0.13] };
    default: return { d: 10e-6, rho: 2650, albedo: [0.52, 0.46, 0.37] };
  }
}

/** Cunningham's correction for a grain of diameter d in a gas whose mean free path is λ (Davies 1945's constants, 1.257,
 *  0.400 and 1.10, as aerosol textbooks give them: quoted from memory, not read in the paper). */
export function cunningham(d: number, path: number): number {
  const kn = 2 * path / d;
  return 1 + kn * (1.257 + 0.4 * Math.exp(-1.1 / kn));
}
/** The time over which the air takes a grain's speed against it, s, at that speed u (Stokes's drag with Cunningham's
 *  correction, and Schiller and Naumann's for its Reynolds number); Infinity in vacuum. */
export function dragTime(g: Grain, a: DustAir, u: number): number {
  if (!(a.density > 0)) return Infinity;
  const re = a.density * u * g.d / a.viscosity;
  return g.rho * g.d * g.d * cunningham(g.d, a.path) / (18 * a.viscosity * (1 + 0.15 * re ** 0.687));
}
/** How fast a grain falls through still air in Stokes's regime: (ρ − ρ_air) g d² C / 18μ. */
export function settlingSpeed(g: Grain, a: DustAir): number {
  return (g.rho - a.density) * a.gravity * g.d * g.d * cunningham(g.d, a.path) / (18 * a.viscosity);
}
/** The mass of PM-30 that a car raises over a metre at `speed`, kg (AP-42; see above). */
export function dustPerMetre(speed: number): number {
  const mph = Math.max(speed, 0.5) / 0.44704;
  return 6.0 * (SILT / 12) * (mph / 30) ** 0.3 * 0.4535924 / 1609.344;
}
const SILT = 20;
/** How many times AP-42's dust a rally car raises. The equation was made behind everyday traffic, whose tyres roll over
 *  a road; a rally tyre's blocks tear it up, on a road that dries between the cars, and the next car is held back by
 *  minutes to see through what is left. Chosen so that the trail behind the car hides the road through it: with AP-42
 *  alone a puff took out 1 to 7% of the light, and nobody saw it (2026-12-22). */
export const RALLY = 6;

/** In the rain the wheels throw water, not dust, from any road. A tyre's tread meets a film of water `film` m deep over
 *  `tread` m of its width; of what it meets, the share `fine` at `full` m/s and over is thrown as a fine spray that
 *  hangs behind the car, as the square of the speed under it (the larger drops fall at once and are not drawn). All
 *  chosen, for a heavy rain: so that the spray is seen behind the car at speed (at 0.3 mm and 0.05 it was as faint as
 *  the dust of a dry gravel road, and not seen at 80 km/h on 2026-12-12). */
export const SPRAY = { film: 0.001, tread: 0.2, fine: 0.1, full: 25 } as const;
/** The mass of fine spray that a wheel throws over a metre at `speed`, kg. */
export const sprayPerMetre = (speed: number): number => SPRAY.film * SPRAY.tread * 1000 * SPRAY.fine * Math.min(1, (speed / SPRAY.full) ** 2);
/** The spray's drops: 100 µm of water (chosen), which falls at about 0.3 m/s in Earth's air: pale, as drops scatter
 *  nearly all the light they meet, and on a gravel road a little muddy (chosen colours). */
export const sprayOf = (st: Stage): Grain => ({ d: 100e-6, rho: 1000, albedo: st.def.surface === 'gravel' ? [0.72, 0.69, 0.63] : [0.86, 0.88, 0.9] });

/** Moves a grain at `p` (position and velocity, six numbers from `o`) by dt, in air that moves at `u`. */
export function moveGrain(p: Float32Array, o: number, g: Grain, a: DustAir, u: Vec3, dt: number): void {
  const gy = -a.gravity * (1 - a.density / g.rho);
  const rx = p[o + 3]! - u[0], ry = p[o + 4]! - u[1], rz = p[o + 5]! - u[2], t = dragTime(g, a, Math.hypot(rx, ry, rz));
  if (t === Infinity) {
    p[o] = p[o]! + p[o + 3]! * dt; p[o + 1] = p[o + 1]! + p[o + 4]! * dt + 0.5 * gy * dt * dt; p[o + 2] = p[o + 2]! + p[o + 5]! * dt;
    p[o + 4] = p[o + 4]! + gy * dt;
    return;
  }
  // dv/dt = (u − v) / t + g: v goes to u + g t, as e^(−dt/t)
  const e = Math.exp(-dt / t), f = t * (1 - e);
  for (let k = 0; k < 3; k++) {
    const end = u[k]! + (k === 1 ? gy * t : 0), v = p[o + 3 + k]!;
    p[o + k] = p[o + k]! + end * dt + (v - end) * f;
    p[o + 3 + k] = end + (v - end) * e;
  }
}

/** The wake: the air behind a car moves with WAKE of its speed, fading over WAKE_TIME, and rises at RISE m/s, fading
 *  over RISE_TIME; its eddies spread a cloud with EDDY m²/s (all chosen). A puff starts PUFF_SIZE across (σ, m). */
export const WAKE = 0.3, WAKE_TIME = 0.6, RISE = 0.8, RISE_TIME = 1.5, EDDY = 0.3, PUFF_SIZE = 0.6;
/** In vacuum a puff's grains spread at this share of the speed they were thrown at (chosen). */
const SPREAD = 0.15;
/** A wheel gives off a puff every PUFF_EVERY metres that its tread moves over the ground. */
const PUFF_EVERY = 2;
const MAX_PUFFS = 3000, MAX_STONES = 400, PUFF_LIFE = 40, STONE_LIFE = 6;
/** A puff is let go when the light it takes out at its middle is less than this. */
const FAINT = 0.001;

/** What gl.ts draws of a cloud (dustGeometry): for each puff its middle and size (3σ), its optical depth at its middle
 *  (−1: a stone), and `more`: the ground's height under it, m, how that rises along x and z, and its turn, a number that
 *  picks its own piece of the noise. */
export interface Cloud { draw: Float32Array; tau: Float32Array; more: Float32Array; drawn: number }
/** The ground's height for a puff that has none under it to fade out toward. */
export const NO_FLOOR = -1e9;

export interface Dust extends Cloud {
  /** Each puff: position and velocity (six numbers), and its wake (three), its mass, kg, its age, s, its first
   *  speed, m/s, and its size as it starts, σ, m (PUFF_SIZE, or a fan's duct's: FAN_PUFF_SIZE). `ground`: the ground
   *  under it, its height, m, how it rises along x and z (as the car stood on it), and the puff's turn (Cloud.more). */
  puff: Float32Array; wake: Float32Array; mass: Float32Array; age: Float32Array; thrown: Float32Array; start: Float32Array; ground: Float32Array; puffs: number;
  /** Each stone: position and velocity, its age, and its turn, from 0 to 16, which its size goes by too. */
  stone: Float32Array; stoneAge: Float32Array; stoneTurn: Float32Array; stones: number;
  steps: number;
  /** What each wheel has raised since its last puff, kg, and how far its tread has moved, m. */
  raised: Float64Array; moved: Float64Array;
  /** What a fan car's fans have drawn in since their last puff, kg, the time since it, s, and the duct the next puff
   *  comes out of (raiseFanDust). */
  fanRaised: number; fanWait: number; fanNext: number;
  /** What a hurt engine has let out since its last puff, kg, and the time since it, s (raiseFumes). */
  fume: number; fumeWait: number;
  next: () => number;
}

export function createDust(seed = 1): Dust {
  return {
    puff: new Float32Array(MAX_PUFFS * 6), wake: new Float32Array(MAX_PUFFS * 3), mass: new Float32Array(MAX_PUFFS), age: new Float32Array(MAX_PUFFS), thrown: new Float32Array(MAX_PUFFS), start: new Float32Array(MAX_PUFFS), ground: new Float32Array(MAX_PUFFS * 4), puffs: 0,
    stone: new Float32Array(MAX_STONES * 6), stoneAge: new Float32Array(MAX_STONES), stoneTurn: new Float32Array(MAX_STONES), stones: 0, steps: 0,
    draw: new Float32Array((MAX_PUFFS + MAX_STONES) * 4), tau: new Float32Array(MAX_PUFFS + MAX_STONES), more: new Float32Array((MAX_PUFFS + MAX_STONES) * 4), drawn: 0,
    raised: new Float64Array(4), moved: new Float64Array(4), fanRaised: 0, fanWait: 0, fanNext: 0, fume: 0, fumeWait: 0, next: rng(seed),
  };
}
export function clearDust(d: Dust): void { d.puffs = 0; d.stones = 0; d.drawn = 0; d.raised.fill(0); d.moved.fill(0); d.fanRaised = 0; d.fanWait = 0; d.fanNext = 0; d.fume = 0; d.fumeWait = 0; }

/** A puff's size, σ (m), at an age, from `start` across (σ). */
export function puffSize(a: DustAir, age: number, thrown: number, start = PUFF_SIZE): number {
  return a.density > 0 ? Math.sqrt(start * start + 2 * EDDY * age) : start + SPREAD * thrown * age;
}
/** The optical depth through a puff's middle: 3 m / (ρ d 2π σ²). */
export const puffDepth = (g: Grain, mass: number, sigma: number): number => 3 * mass / (g.rho * g.d * 2 * Math.PI * sigma * sigma);

/** Whether a ground is loose, so that the wheels raise dust and sand from it. */
export const isLoose = (zone: GroundZone): boolean => zone.kind === 'gravel' || zone.kind === 'snow' || zone.kind === 'deepsnow' || !!zone.soil;
/** How a wheel's tread moves over the ground, m/s, into `out`, and how fast: back under a wheel that spins, on ahead
 *  under one that locks, and to the side of one that slides (the slips as physics.ts gives them; a rear wheel's bent
 *  arm is left out). */
export function treadSlide(car: Seen, w: SeenWheel, out: Vec3): number {
  const grip = car.tyre.grip[w.zone] ?? car.tyre.grip[0], vden = Math.max(Math.abs(car.speedF), 2.5);
  const along = -vden * w.slipX * grip.kp, side = vden * w.slipY * grip.tanAp, a = w.front ? car.steerAngle : 0, ca = Math.cos(a), sa = Math.sin(a), F = car.fwd, R = car.right;
  for (let c = 0; c < 3; c++) out[c] = (F[c]! * ca + R[c]! * sa) * along + (R[c]! * ca - F[c]! * sa) * side;
  return Math.hypot(along, side);
}
/** Gives the puff `k` the ground as the car stands on it (its height is looked up as the puff is first moved) and a
 *  turn of its own. */
function lay(d: Dust, k: number, car: Seen): void {
  const U = car.up, level = U[1] > 0.5;      // (a car on its side says nothing of the ground)
  d.ground[k * 4] = NO_FLOOR; d.ground[k * 4 + 1] = level ? -U[0] / U[1] : 0; d.ground[k * 4 + 2] = level ? -U[2] / U[1] : 0; d.ground[k * 4 + 3] = d.next() * 16;
}

const _g = {} as Ground;
/** What the wheels raise in dt, in contact: dry, dust from loose ground (gravel, snow, a soil); in the rain, spray
 *  from any ground (sprayOf is then the grain), and no stones. */
export function raiseDust(d: Dust, car: Seen, wet: boolean, dt: number): void {
  if (dt <= 0) return;
  const v = car.speed, vden = Math.max(Math.abs(car.speedF), 2.5), V = car.vel, U = car.up;
  car.wheel.forEach((w, i) => {
    const zone = car.ground[w.zone] ?? car.ground[0];
    if (!w.contact || !(isLoose(zone) || wet)) { d.raised[i] = 0; d.moved[i] = 0; return; }
    const grip = car.tyre.grip[w.zone] ?? car.tyre.grip[0];
    const slide = vden * Math.hypot(w.slipX * grip.kp, w.slipY * grip.tanAp), tread = (v + slide) * dt;
    d.raised[i]! += (wet ? sprayPerMetre(v) : RALLY * dustPerMetre(v) / 4) * tread; d.moved[i]! += tread;
    const r = d.next;
    if (d.moved[i]! >= PUFF_EVERY && d.puffs < MAX_PUFFS) {
      // thrown up and after the car: a share of its speed, up, and spread (chosen)
      const k = d.puffs++, o = k * 6, lift = 0.25 * v + 1, along = 0.3 + 0.2 * r();
      d.puff[o] = w.cpx + U[0] * 0.15; d.puff[o + 1] = w.cpy + U[1] * 0.15; d.puff[o + 2] = w.cpz + U[2] * 0.15;
      for (let c = 0; c < 3; c++) d.puff[o + 3 + c] = V[c]! * along + U[c]! * lift * (0.6 + 0.8 * r()) + (r() - 0.5) * 0.3 * v;
      d.wake[k * 3] = V[0]; d.wake[k * 3 + 1] = V[1]; d.wake[k * 3 + 2] = V[2];
      d.mass[k] = d.raised[i]!; d.age[k] = 0; d.thrown[k] = Math.hypot(d.puff[o + 3]!, d.puff[o + 4]!, d.puff[o + 5]!); d.start[k] = PUFF_SIZE; lay(d, k, car);
      d.raised[i] = 0; d.moved[i] = 0;
    }
    // stones, from a tread that slides on dry loose ground: four a second for each m/s it slides (chosen)
    const many = slide > 1 && !wet ? slide * 4 * dt : 0;
    for (let m = Math.floor(many) + (r() < many % 1 ? 1 : 0); m > 0 && d.stones < MAX_STONES; m--) {
      const k = d.stones++, o = k * 6;
      d.stone[o] = w.cpx; d.stone[o + 1] = w.cpy + 0.05; d.stone[o + 2] = w.cpz;
      for (let c = 0; c < 3; c++) d.stone[o + 3 + c] = V[c]! * 0.3 + U[c]! * (1 + 4 * r()) + (r() - 0.5) * 0.6 * slide;
      d.stoneAge[k] = 0; d.stoneTurn[k] = r() * 16;
    }
  });
}

/** A fan car's fans (sim/vehicle.ts: fanFlow): the air they draw in under the skirts, through the gap at √(2 Δp / ρ),
 *  some 100 m/s on Earth, takes the fine dust of loose ground with it, and they blow it out of their ducts behind:
 *  FAN_DUST kg of it in each kg of air (chosen, as a guess: 12 g/m³ in Earth's air; the gap's jet could carry far more,
 *  and nothing was found to measure it by; at full speed the ducts raise as much as AP-42 gives a car at 35 km/h, before RALLY),
 *  from the share of the wheels that stand on loose ground; in the rain, spray from any ground, at the same share
 *  (chosen). Only while new
 *  ground comes under the skirts: standing, they soon sweep the ground under them clean, so it goes as the car's speed
 *  up to FAN_SWEEP m/s (chosen). No grit: the air leaves the ducts at 5 m/s on Earth at full speed (fanJet), and a
 *  stone of 4 mm (STONE) falls through still air at 22 m/s by dragTime (in Titan's at 4.4, where the fans set up for
 *  its gravity blow at 0.9), so it falls out of the air under the floor. Rival teams said
 *  the Brabham BT46B threw stones and dust behind it, which Gordon Murray denied (Top Gear and others, as a search
 *  summarised them on 2026-12-16). A puff every FAN_PUFF s, of what the fans have drawn since the last, out of each
 *  duct in turn (so that the ducts take no more of the puffs than the wheels leave: with a puff out of each, the trail
 *  behind the autopilot on north-cut came to all 3000 of them), which starts as wide as the duct: σ FAN_PUFF_SIZE, of
 *  a duct 0.55 m across (chosen), and spreads as every puff. With no puff free, what was drawn waits for the next. */
export const FAN_DUST = 0.01, FAN_SWEEP = 2, FAN_PUFF = 0.1, FAN_PUFF_SIZE = 0.2;
export function raiseFanDust(d: Dust, car: Seen, a: DustAir, wet: boolean, dt: number): void {
  const fan = car.spec.fan;
  if (!fan || dt <= 0) return;
  let on = 0;
  for (const w of car.wheel) {
    const zone = car.ground[w.zone] ?? car.ground[0];
    if (w.contact && (wet || isLoose(zone))) on++;
  }
  const flow = fanFlow(fan, a.density, car.fanSpin);
  d.fanRaised += FAN_DUST * flow * on / 4 * Math.min(1, car.speed / FAN_SWEEP) * dt;
  // (by the time, keeping what is over, so that as many come whatever the frames; a frame's rounding is no frame)
  d.fanWait += dt;
  if (d.fanWait < FAN_PUFF * (1 - 1e-9)) return;
  d.fanWait = Math.min(FAN_PUFF, Math.max(0, d.fanWait - FAN_PUFF));
  if (!(d.fanRaised > 0) || d.puffs >= MAX_PUFFS) return;
  // out of the next duct, behind the car at the jet's speed and spread by its eddies (chosen), into the car's wake
  const P = car.pos, R = car.right, U = car.up, F = car.fwd, V = car.vel, jet = fanJet(fan, car.fanSpin), r = d.next;
  const at = FANS[d.fanNext % FANS.length]!, k = d.puffs++, o = k * 6;
  for (let c = 0; c < 3; c++) {
    d.puff[o + c] = P[c]! + R[c]! * at[0] + U[c]! * (at[1] - CG) - F[c]! * at[2];
    d.puff[o + 3 + c] = V[c]! - F[c]! * jet * (0.8 + 0.4 * r()) + (r() - 0.5) * 0.5 * jet;
  }
  d.wake[k * 3] = V[0]; d.wake[k * 3 + 1] = V[1]; d.wake[k * 3 + 2] = V[2];
  d.mass[k] = d.fanRaised; d.age[k] = 0; d.thrown[k] = Math.hypot(d.puff[o + 3]!, d.puff[o + 4]!, d.puff[o + 5]!); d.start[k] = FAN_PUFF_SIZE; lay(d, k, car);
  d.fanRaised = 0; d.fanNext = (d.fanNext + 1) % FANS.length;
}

/** How many steps go between two looks at the ground under a puff (they take turns), and how fast its noise drifts, of a
 *  tile of the noise a second (chosen). */
const LOOK_EVERY = 16, CHURN = 0.04;
/** Moves the dust and the stones on by dt, lets go of what has faded or landed, and fills `draw` and `tau`. `fade`, s:
 *  a puff's grains go, as steam's droplets evaporate, by e every so many seconds (none if not given). `wind`: what
 *  carries it (still air if not given), as it blows at the height of the puff's upper half, which rides on it. */
export function stepDust(d: Dust, st: Stage, grain: Grain, a: DustAir, dt: number, fade = Infinity, wind?: Wind): void {
  const u: Vec3 = [0, 0, 0], air: Vec3 = [0, 0, 0], blows = !!wind && wind.speed > 0 && a.density > 0;
  let n = 0;
  d.steps++;
  for (let k = 0; k < d.puffs; k++) {
    const age = d.age[k]! + dt, o = k * 6;
    if (a.density > 0) {
      const w = WAKE * Math.exp(-age / WAKE_TIME);
      u[0] = d.wake[k * 3]! * w; u[1] = d.wake[k * 3 + 1]! * w + RISE * Math.exp(-age / RISE_TIME); u[2] = d.wake[k * 3 + 2]! * w;
      if (blows) {
        const foot = d.ground[k * 4]!, over = foot === Math.fround(NO_FLOOR) ? 0 : Math.max(0, d.puff[o + 1]! - foot);
        windAt(wind, d.puff[o]!, d.puff[o + 2]!, over + 0.5 * puffSize(a, age, d.thrown[k]!, d.start[k]!), air); u[0] += air[0]; u[2] += air[2];
      }
    }
    if (dt > 0) moveGrain(d.puff, o, grain, a, u, dt);
    if (fade < Infinity && dt > 0) d.mass[k] = d.mass[k]! * Math.exp(-dt / fade);
    const sigma = puffSize(a, age, d.thrown[k]!, d.start[k]!), tau = puffDepth(grain, d.mass[k]!, sigma);
    if (d.ground[k * 4] === Math.fround(NO_FLOOR) || (k + d.steps) % LOOK_EVERY === 0) d.ground[k * 4] = groundAt(st, d.puff[o]!, d.puff[o + 2]!, -1, _g).h;
    const landed = !(a.density > 0) && d.puff[o + 4]! < 0 && d.puff[o + 1]! < groundAt(st, d.puff[o]!, d.puff[o + 2]!, -1, _g).h;
    if (age > PUFF_LIFE || tau < FAINT || landed) {
      // let it go: the last puff takes its place
      const l = --d.puffs;
      d.puff.copyWithin(o, l * 6, l * 6 + 6); d.wake.copyWithin(k * 3, l * 3, l * 3 + 3);
      d.mass[k] = d.mass[l]!; d.age[k] = d.age[l]!; d.thrown[k] = d.thrown[l]!; d.start[k] = d.start[l]!; d.ground.copyWithin(k * 4, l * 4, l * 4 + 4);
      k--;
      continue;
    }
    d.age[k] = age;
    d.draw[n * 4] = d.puff[o]!; d.draw[n * 4 + 1] = d.puff[o + 1]!; d.draw[n * 4 + 2] = d.puff[o + 2]!; d.draw[n * 4 + 3] = 3 * sigma; d.tau[n] = tau;
    // (the noise in it drifts as it ages, so that it churns)
    d.more[n * 4] = d.ground[k * 4]!; d.more[n * 4 + 1] = d.ground[k * 4 + 1]!; d.more[n * 4 + 2] = d.ground[k * 4 + 2]!; d.more[n * 4 + 3] = d.ground[k * 4 + 3]! + CHURN * age; n++;
  }
  const still: Vec3 = [0, 0, 0];
  for (let k = 0; k < d.stones; k++) {
    const o = k * 6, age = d.stoneAge[k]! + dt;
    if (dt > 0) moveGrain(d.stone, o, STONE, a, still, dt);
    if (age > STONE_LIFE || (d.stone[o + 4]! < 0 && d.stone[o + 1]! < groundAt(st, d.stone[o]!, d.stone[o + 2]!, -1, _g).h)) {
      const l = --d.stones;
      d.stone.copyWithin(o, l * 6, l * 6 + 6); d.stoneAge[k] = d.stoneAge[l]!; d.stoneTurn[k] = d.stoneTurn[l]!;
      k--;
      continue;
    }
    d.stoneAge[k] = age;
    d.draw[n * 4] = d.stone[o]!; d.draw[n * 4 + 1] = d.stone[o + 1]!; d.draw[n * 4 + 2] = d.stone[o + 2]!; d.draw[n * 4 + 3] = STONE_SEEN[0] + (STONE_SEEN[1] - STONE_SEEN[0]) * (d.stoneTurn[k]! % 1); d.tau[n] = -1;
    d.more[n * 4] = NO_FLOOR; d.more[n * 4 + 1] = 0; d.more[n * 4 + 2] = 0; d.more[n * 4 + 3] = d.stoneTurn[k]!; n++;
  }
  d.drawn = n;
}

// ---- the light in the dust, and the dust round the eye ----

/** Dust scatters light on ahead more than back: the asymmetry of Henyey and Greenstein's phase function for it (chosen,
 *  near the 0.67 of Mars's airborne dust, light.ts). */
export const DUST_G = 0.6;
/** What a cloud sends back of the sun's light, as a share of what level ground square on to the sun would: a cloud has
 *  sides, so it does not go with the sun's height (chosen; until 2026-12-22 half, times the sine of its height, which
 *  made the dust as dark as the road behind it). */
export const SUN_ON_CLOUD = 0.6;
/** Of that, what a puff in the shade still has, from the lit dust about it; and how much lighter the side of a puff
 *  toward the sun is than its middle (both chosen: with none, sand in the shade of a tree was black smoke). */
export const SHADE_KEEPS = 0.5, PUFF_ROUND = 0.4;
/** Over how many metres a puff fades out toward the car's body, which else cuts its flat square along a line (chosen). */
export const CAR_SOFT = 0.5;
/** The share of the light that a grain scatters into a steradian, at the cosine of the angle it is turned by (Henyey
 *  and Greenstein 1941): 1 over the whole sphere. */
export const dustPhase = (cos: number, g = DUST_G): number => (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * cos) ** 1.5);
/** How bright the sun makes thin dust, over what it would were it to scatter alike to every side, in the picture's units
 *  (a radiance L is drawn as π L: brdf.ts), at the cosine of the angle between the look and the way to the sun: bright
 *  toward the sun, nothing more away from it. The shader adds it to the light of a thick cloud, by the share of the
 *  light that gets through the puff (gl.ts: DUST_FS), and works it out again. */
export const dustGlow = (cos: number): number => Math.max(0, Math.PI * dustPhase(cos) - 0.25);

/** A puff's square is not drawn from within it: it fades out as the eye comes from NEAR_WHOLE to NEAR_GONE of its σ
 *  from its middle, and what it no longer shows is the haze round the eye (dustAround). Chosen. */
export const NEAR_WHOLE = 2.5, NEAR_GONE = 1.2;
export const squareShare = (dist: number, sigma: number): number => smooth(NEAR_GONE * sigma, NEAR_WHOLE * sigma, dist);
/** The error function, by Abramowitz and Stegun's 7.1.26 (to 1.5e-7; the constants from memory, held by a test). */
export function erf(x: number): number {
  const z = Math.abs(x), t = 1 / (1 + 0.3275911 * z);
  const y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
  return x < 0 ? -y : y;
}
/** The optical depth of a puff along a look from a place in or by it: `tau` through its middle, σ wide, its middle
 *  `dist` m from the eye and `along` m along the look. Of the Gaussian ball, what lies ahead of the eye. */
export const columnFrom = (tau: number, sigma: number, along: number, dist: number): number =>
  tau * Math.exp(-Math.max(0, dist * dist - along * along) / (2 * sigma * sigma)) * 0.5 * (1 + erf(along / (Math.SQRT2 * sigma)));
/** Adds to `out`, for each of the looks in `looks` (unit vectors, three numbers each), the optical depth of the puffs of
 *  a cloud that the eye is in, as far as their squares are not drawn (squareShare). */
export function dustAround(c: Cloud, eye: readonly [number, number, number], looks: Float32Array, out: Float32Array): void {
  for (let k = 0; k < c.drawn; k++) {
    if (c.tau[k]! < 0) continue;
    const x = c.draw[k * 4]! - eye[0], y = c.draw[k * 4 + 1]! - eye[1], z = c.draw[k * 4 + 2]! - eye[2], sigma = c.draw[k * 4 + 3]! / 3, d2 = x * x + y * y + z * z;
    if (d2 >= NEAR_WHOLE * NEAR_WHOLE * sigma * sigma) continue;
    const dist = Math.sqrt(d2), share = 1 - squareShare(dist, sigma);
    for (let i = 0; i < out.length; i++) out[i] = out[i]! + share * columnFrom(c.tau[k]!, sigma, x * looks[i * 3]! + y * looks[i * 3 + 1]! + z * looks[i * 3 + 2]!, dist);
  }
}
/** The most light that the haze round the eye takes out, so that the road can always be seen (chosen: a driver in a
 *  real cloud of dust sees less), and what it takes at an optical depth: as 1 − e^(−τ) while it is thin. */
export const AROUND_MOST = 0.4;
export const aroundTakes = (tau: number): number => AROUND_MOST * (1 - Math.exp(-tau / AROUND_MOST));

// ---- steam and smoke from a hurt engine ----
// What a car shows of a holed radiator (physics.ts: Parts.radiator), for the picture only, as the dust is: a
// combustion engine's coolant leaks out through it (all of it in COOLANT_TIME s at 1), and as it comes out, hot and
// under pressure, a share of it boils and its vapour condenses in the air into a white plume. An electric car's
// coolant is not followed out of it (it cools the motors less), so it lets none out. Once the coolant is so low that
// the engine is held back (coolantShare under 1), it runs hot and burns its oil: blue-grey smoke, more as the power
// goes. Both go out of the engine bay, behind the nose and up through the bonnet's gaps, into the car's wake.
//
// How much steam: COOLANT_MASS kg of coolant (chosen: 7 litres, a two-litre engine's, from memory), of which FLASH
// shows as steam. Water that falls from 110 °C to 100 °C boils off c ΔT / L of itself, 4.19 kJ/kg K × 10 K / 2257
// kJ/kg = 1.9% (worked out, from the textbook figures as remembered), and more of it boils on the hot engine: FLASH is
// chosen. Fog's droplets (STEAM: 10 µm, chosen), which evaporate as the plume mixes with air that is not saturated:
// a puff fades by e every STEAM_FADE s (chosen). How much smoke: SMOKE_RATE kg/s with no coolant left (chosen), oil's
// droplets of 1 µm (SMOKE, chosen). A puff every FUME_PUFF s, starting FUME_SIZE across (σ). All chosen; nothing here
// was measured.
export const STEAM: Grain = { d: 10e-6, rho: 1000, albedo: [0.9, 0.91, 0.93] };
export const SMOKE: Grain = { d: 1e-6, rho: 900, albedo: [0.3, 0.32, 0.36] };
export const COOLANT_MASS = 7, FLASH = 0.1, STEAM_FADE = 1.2, SMOKE_RATE = 0.003, FUME_PUFF = 0.06, FUME_SIZE = 0.15;

/** The steam that a car lets out, kg/s: while a combustion engine's radiator is holed and it has coolant left. */
export const steamRate = (car: Pick<Seen, 'spec' | 'parts'>): number =>
  car.spec.powertrain === 'combustion' && car.parts.radiator > 0 && car.parts.coolant > 0 ? COOLANT_MASS * car.parts.radiator / COOLANT_TIME * FLASH : 0;
/** The smoke that a car lets out, kg/s: as a combustion engine is held back for want of coolant, to SMOKE_RATE with
 *  none (coolantShare: power from half the coolant down to half the power with none). */
export const smokeRate = (car: Pick<Seen, 'spec' | 'parts'>): number =>
  car.spec.powertrain === 'combustion' ? SMOKE_RATE * (1 - coolantShare(car.parts.coolant)) * 2 : 0;

/** Lets `rate` kg/s out of the car's engine bay into `d`, `back` m behind its nose: a puff every FUME_PUFF s of what
 *  came out since the last, over the bonnet, into the car's wake. Nothing in no air (no engine burns there). */
export function raiseFumes(d: Dust, car: Seen, rate: number, back: number, a: DustAir, dt: number): void {
  if (dt <= 0 || !(a.density > 0)) return;
  d.fume += rate * dt; d.fumeWait += dt;
  if (d.fumeWait < FUME_PUFF * (1 - 1e-9)) return;
  d.fumeWait = Math.min(FUME_PUFF, Math.max(0, d.fumeWait - FUME_PUFF));
  if (!(d.fume > 0) || d.puffs >= MAX_PUFFS) return;
  // the nose and the bonnet: the hull's foremost points, and the highest of those
  let nose = Infinity, top = -Infinity;
  for (const p of car.spec.hull) nose = Math.min(nose, p[2]);
  for (const p of car.spec.hull) if (p[2] < nose + 0.3) top = Math.max(top, p[1]);
  const P = car.pos, R = car.right, U = car.up, F = car.fwd, V = car.vel, r = d.next, k = d.puffs++, o = k * 6, x = (r() - 0.5) * 0.6;
  for (let c = 0; c < 3; c++) {
    d.puff[o + c] = P[c]! + R[c]! * x + U[c]! * (top + 0.05) + F[c]! * (-nose - back);
    d.puff[o + 3 + c] = V[c]! * (0.6 + 0.2 * r()) + U[c]! * (0.6 + 0.6 * r()) + (r() - 0.5) * 0.4;
  }
  d.wake[k * 3] = V[0]; d.wake[k * 3 + 1] = V[1]; d.wake[k * 3 + 2] = V[2];
  d.mass[k] = d.fume; d.age[k] = 0; d.thrown[k] = Math.hypot(d.puff[o + 3]!, d.puff[o + 4]!, d.puff[o + 5]!); d.start[k] = FUME_SIZE; lay(d, k, car);
  d.fume = 0;
}

