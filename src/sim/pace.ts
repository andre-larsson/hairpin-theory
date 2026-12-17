// The reference speeds: a fast, tidy speed for every road sample. The autopilot drives to them, and the rivals'
// times come from the time they give. They depend on the stage, the vehicle and the environment together.

import { CALIBRATION_GRAVITY, type Environment } from './environment.ts';
import { DIP_LOAD, DS, GROUND, WET, liftSpeed, lineGrip, type Road } from './stage.ts';
import { OTHER_SURFACE, WING_E, breath, fanFlow, fanJet, fanPress, fanSpinOf, packPace, type Vehicle } from './vehicle.ts';

export interface Pace {
  /** The reference speed at each road sample, m/s. */
  vref: Float32Array;
  /** The time from the start line to the finish line at those speeds, s. */
  refTime: number;
  /** For each crest of the road (Road.crests), whether the car leaves the ground over it at these speeds: a jump. */
  jumps: boolean[];
}

// Shares of the grip that the reference speeds use in a corner and on the brakes. The share under power is the vehicle's.
const LATERAL = 0.86, BRAKING = 0.72;
// The speed over a jump, and the most over a crest, under CALIBRATION_GRAVITY (chosen there).
export const JUMP_SPEED = 30, CREST_SPEED = 36;

/** The aero kit's air, for the pace (vehicle.ts: withKit): the downforce of its wing and its floor over the car's mass,
 *  and their drag over it, each per (m/s)²; null for a car with no kit, or in no air, whose pace knows no air. Only the
 *  kit's: the pace's shares of the grip were set with the body's own air left out. */
export function kitAir(vehicle: Vehicle, env: Environment): { kD: number; kX: number } | null {
  const fl = vehicle.floor, w = vehicle.wing, rho = env.airDensity;
  if (!fl || !(rho > 0)) return null;
  const q = 0.5 * rho / vehicle.mass;
  return {
    kD: q * (fl.clA + (w ? w.area * w.cl : 0)),
    kX: q * (fl.cdA + (w ? w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) : 0)),
  };
}

/** The time from the start line to `s` at the pace's speeds: at the finish line, its refTime to the last bit. */
export function paceTime(pace: Pace, st: Road, s: number): number {
  const v = pace.vref;
  let t = 0;
  for (let i = Math.round(st.startS / DS); i < Math.round(Math.min(s, st.finishS) / DS); i++) t += DS / Math.max(1, (v[i]! + v[i + 1]!) / 2);
  return t;
}

/** How a car comes onto a stage and leaves it where that is at speed (game/portals.ts): the speed it comes in with at
 *  the start line, where else it starts from rest, and the most it may cross the finish line with, m/s. */
export interface Through { entry?: number; exit?: number }

/** What the pace's speeds are made of, for a car on a road in a world: the grip of the tyres on the road (in the rain,
 *  wet), the share of it left at each sample where it changes along the road (null where it does not), the gravity, and
 *  what the air and the fans add to the grip and the drag. */
interface Grip { mu: number; f: Float32Array | null; g: number; aLat: number; aBrake: number; kD: number; kX: number; airy: boolean; G: number; fan: number; kF: number; kJ: number }
function gripOf(st: Road, vehicle: Vehicle, env: Environment): Grip {
  // in the rain, the grip that the road keeps wet (stage.ts: WET; rain falls on Earth's land, whose road is GROUND's)
  const wet = env.conditions?.weather === 'rain' ? WET[GROUND[st.def.surface][0].kind] : 1;
  // tyres made for another surface than the road's grip it less by a tenth (Vehicle.fitted; physics.ts: tyreOn)
  const fitted = vehicle.fitted ?? st.def.surface, own = fitted === st.def.surface ? vehicle.tyres[st.def.surface].pace : vehicle.tyres[st.def.surface].pace * OTHER_SURFACE;
  const n = st.n, mu = wet === 1 ? own : own * wet, g = env.gravity;
  const aLat = mu * g * LATERAL, aBrake = mu * g * BRAKING;
  // On a road with a surface map, the grip that is left on the swept line at each sample (stage.ts: lineGrip).
  const p = st.patch;
  let f = p ? Float32Array.from({ length: n }, (_, i) => lineGrip(p, i, mu, wet)) : null;
  // past a change of surface, the grip of the tyre on the other road (physics.ts: tyreOn), as a share of this one's
  const change = st.parts?.change;
  if (change) {
    const share = change.surface === fitted ? 1 : OTHER_SURFACE;
    const other = vehicle.tyres[change.surface].pace * share * (env.conditions?.weather === 'rain' ? WET[GROUND[change.surface][0].kind] : 1) / mu;
    f ??= new Float32Array(n).fill(1);
    for (let i = Math.ceil(change.s / DS); i < n; i++) f[i] = f[i]! * other;
  }
  // With the aero kit, its downforce adds to the weight the tyres grip with: in a corner v² κ = μ 0.86 (G + kD v²); under
  // the brakes it adds grip and its drag slows the car; under power it adds traction and its drag takes from the push.
  // A fan car's fans add to it whatever the speed: G is the gravity and their force over the mass (vehicle.ts: Fan).
  // The air they move drags the car as kF v and their jet pushes it with kJ, over its mass (physics.ts; vehicle.ts:
  // fanFlow): on the brakes the one helps and the other takes, under power the other way round.
  // With neither, the loops are as they were, to the last bit.
  const kit = kitAir(vehicle, env), kD = kit ? kit.kD : 0, kX = kit ? kit.kX : 0;
  const fan = vehicle.fan ? fanPress(vehicle.fan, env.airDensity) / vehicle.mass : 0, airy = kit !== null || fan > 0, G = g + fan;
  const spin = vehicle.fan ? fanSpinOf(vehicle.fan, env.airDensity, fan * vehicle.mass) : 0, flow = vehicle.fan ? fanFlow(vehicle.fan, env.airDensity, spin) : 0;
  const kF = flow / vehicle.mass, kJ = vehicle.fan ? kF * fanJet(vehicle.fan, spin) : 0;
  return { mu, f, g, aLat, aBrake, kD, kX, airy, G, fan, kF, kJ };
}

/** The most a car can go at each sample of a road and still be down to `v` m/s at `s`, braking as the pace does before a
 *  corner (buildPace's pass back), on the road's grip and with nothing else on the way; from `s` on, `v`. A fan car's
 *  fans press with `fans` of their force (physics.ts: FAN_LEVELS), and so turn at √fans of their speed: the air they
 *  move goes with it, and their jet's push with its square. For the speed called at a portal (game/portals.ts), which
 *  the road past it sets. */
export function brakeTo(st: Road, vehicle: Vehicle, env: Environment, s: number, v: number, fans = 1): Float32Array {
  const grip = gripOf(st, vehicle, env), { mu, f, aBrake, kD, kX, airy } = grip, G = fans === 1 ? grip.G : grip.g + grip.fan * fans;
  const kF = fans === 1 ? grip.kF : grip.kF * Math.sqrt(fans), kJ = fans === 1 ? grip.kJ : grip.kJ * fans;
  const n = st.n, out = new Float32Array(n), end = Math.min(n - 1, Math.round(s / DS));
  out.fill(v, end);
  if (airy) for (let i = end - 1; i >= 0; i--) { const u = out[i + 1]!, a = BRAKING * mu * (f ? Math.min(f[i]!, f[i + 1]!) : 1) * (G + kD * u * u) + kX * u * u + (kF * u - kJ); out[i] = Math.sqrt(u * u + 2 * a * DS); }
  else for (let i = end - 1; i >= 0; i--) out[i] = Math.sqrt(out[i + 1]! * out[i + 1]! + 2 * (f ? aBrake * Math.min(f[i]!, f[i + 1]!) : aBrake) * DS);
  return out;
}

export function buildPace(st: Road, vehicle: Vehicle, env: Environment, through: Through = {}): Pace {
  const { mu, f, g, aLat, aBrake, kD, kX, airy, G, kF, kJ } = gripOf(st, vehicle, env);
  const n = st.n, v = new Float32Array(n), power = vehicle.pacePower * breath(vehicle, env.oxygen) * packPace(vehicle, env.temperature), vmax = vehicle.paceTop;
  // A car that takes a crest slower by the square root of the gravity ratio flies the same path over it.
  // (a road laid for the gravity, stage.ts: Laying, has longer crests, which are taken faster)
  const crest = Math.sqrt(g / CALIBRATION_GRAVITY), over = crest * (st.def.laying?.over ?? 1);
  if (airy) for (let i = 0; i < n; i++) { const a = mu * LATERAL * (f ? f[i]! : 1), den = Math.max(Math.abs(st.kap[i]!), 1e-4) - a * kD; v[i] = den > 0 ? Math.min(vmax, Math.sqrt(a * G / den)) : vmax; }
  else for (let i = 0; i < n; i++) v[i] = Math.min(vmax, Math.sqrt((f ? aLat * f[i]! : aLat) / Math.max(Math.abs(st.kap[i]!), 1e-4)));
  // A crest is a jump where the car leaves the ground at the speed the pace takes jumps, as the corner there allows:
  // where v²κ > g at its top (stage.ts: liftSpeed). The pace takes a jump at that speed, and any other crest no faster
  // than the crest speed, nor than the speed at which it would leave the ground: so a crest that is not called a jump
  // does not throw the car at the pace. The speed at which a car leaves the ground goes with the square root of the
  // gravity, as the pace's speeds over a crest do, so a crest is a jump on every world, but where a corner, or the
  // car's braking or its power (below), sets the speed, which the car and the world do. A crest that the braking
  // before a corner, or the getting up to speed out of one, keeps below the speed at which the car would leave the
  // ground is no jump at the pace: it is called as a crest, and its speed stays as the passes left it, below that.
  const jumps = st.crests.map(c => Math.min(v[Math.round(c.s / DS)]!, JUMP_SPEED * over) > liftSpeed(c, g));
  st.crests.forEach((c, k) => {
    const i = Math.round(c.s / DS), most = jumps[k] ? JUMP_SPEED * over : Math.min(CREST_SPEED * over, liftSpeed(c, g));
    for (let j = i - 12; j <= i + 4; j++) if (j >= 0 && j < n) v[j] = Math.min(v[j]!, most);
  });
  // a dip, whose bottom bends the road up by κ = h π² / 2w²: no faster than adds DIP_LOAD times the gravity to the load
  if (st.parts) for (const d of st.parts.dips) {
    const i = Math.round(d.s / DS), most = Math.sqrt(DIP_LOAD * g * 2 * d.w * d.w / (d.h * Math.PI * Math.PI));
    for (let j = i - 4; j <= i + 4; j++) if (j >= 0 && j < n) v[j] = Math.min(v[j]!, most);
  }
  if (through.exit !== undefined) { const i = Math.round(st.finishS / DS); v[i] = Math.min(v[i]!, through.exit); }
  if (airy) for (let i = n - 2; i >= 0; i--) { const u = v[i + 1]!, a = BRAKING * mu * (f ? Math.min(f[i]!, f[i + 1]!) : 1) * (G + kD * u * u) + kX * u * u + (kF * u - kJ); v[i] = Math.min(v[i]!, Math.sqrt(u * u + 2 * a * DS)); }
  else for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! * v[i + 1]! + 2 * (f ? aBrake * Math.min(f[i]!, f[i + 1]!) : aBrake) * DS));
  if (through.entry === undefined) v[0] = Math.min(v[0]!, 3 * crest);
  else for (let i = 0; i <= Math.round(st.startS / DS); i++) v[i] = Math.min(v[i]!, through.entry);
  if (airy) for (let i = 1; i < n; i++) {
    const u = v[i - 1]!, a = Math.min((f ? mu * f[i - 1]! : mu) * (G + kD * u * u) * vehicle.paceTraction, power > 0 ? power / (vehicle.mass * Math.max(u, 6 * crest)) : 0) - kX * u * u - (kF * u - kJ);
    v[i] = Math.min(v[i]!, Math.sqrt(Math.max(0, u * u + 2 * a * DS)));
  }
  else for (let i = 1; i < n; i++) { const a = Math.min((f ? mu * f[i - 1]! : mu) * g * vehicle.paceTraction, (power > 0 ? power / (vehicle.mass * Math.max(v[i - 1]!, 6 * crest)) : 0)); v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! * v[i - 1]! + 2 * a * DS)); }
  let t = 0;
  for (let i = Math.round(st.startS / DS); i < Math.round(st.finishS / DS); i++) t += DS / Math.max(1, (v[i]! + v[i + 1]!) / 2);
  st.crests.forEach((c, k) => { if (jumps[k] && v[Math.round(c.s / DS)]! <= liftSpeed(c, g)) jumps[k] = false; });
  return { vref: v, refTime: t, jumps };
}
