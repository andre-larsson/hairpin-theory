// The engine as the driver hears it, worked out sample by sample at the audio's rate. Two outputs:
//  - the exhaust (heard through the air): the gas that each cylinder blows into its pipe when its exhaust valve opens,
//    and then pushes out with the piston, down the pipes to the open end of the tail, where it radiates;
//  - the firing (heard through the car): the pressure of the gas in each cylinder on its piston, which turns the crank
//    in pulses and shakes the engine on its mounts.
// For the sound only: the physics (src/sim/) knows nothing of it. It reads the revs, how full each cylinder is (the
// charge: the throttle and the boost) and how much of it burns, which mix.ts works out from what `Seen` carries.
//
// What comes from the laws of gases: how much gas a cylinder blows down (the isentropic expansion from its pressure
// as the valve opens to the pressure in the pipe), how long that takes (choked flow through the valve), what the
// piston pushes out (the slider-crank), how long the pulses take down the pipes (the speed of sound in the hot gas),
// and that an open pipe end radiates as the rate of change of the flow out of it (a monopole). What is chosen, and
// said so where it is: the engines' sizes and their pipes (voices.ts), the valve timing, how the fuel's heat raises
// the pressure, the shape of a pulse's rise, the temperatures, the turbine's and the silencer's filters, and how
// much the cylinders and the cycles differ.
//
// Pressures are in units of the pressure in the exhaust, taken as the air's outside. Plain TypeScript with no
// browser: engine-worklet.ts runs it in an AudioWorklet, and the tests run it in Node.

import { clamp } from '../sim/util.ts';

/** What the model needs to know of an engine and its exhaust. Each car's is in voices.ts. */
export interface EngineVoice {
  /** The bore and the stroke, m, and the compression ratio. */
  bore: number; stroke: number; compression: number;
  /** For each cylinder, where in the 720° of a four-stroke cycle it fires (its top dead centre), degrees. */
  firing: readonly number[];
  /** For each cylinder, the length of its primary pipe, m, and the collector it goes into; for each collector, the
   *  length of its pipe to where the collectors meet, m. */
  primary: readonly number[]; group: readonly number[]; groupPipe: readonly number[];
  /** The tail pipe, from the silencer to the open end: its length and its diameter, m. */
  tail: number; tailDiameter: number;
  /** A turbocharger's turbine takes the energy of the pulses and smooths them: a low-pass at this frequency, Hz.
   *  0 for an engine with no turbo. */
  turbine: number;
  /** The silencer, as a low-pass of the second order at this frequency, Hz. */
  silencer: number;
}

/** What drives the model from moment to moment. */
export interface EngineInput {
  rpm: number;
  /** The pressure in the intake as the cylinder closes, in units of the pressure outside: about 0.3 with the throttle
   *  closed, 1 with it open, more with boost. */
  charge: number;
  /** How much of the charge burns, 0 to 1: 0 with the fuel cut (on the overrun and above the redline), less in air
   *  with less oxygen than the engine is tuned for. */
  burn: number;
}

export interface EngineModel {
  /** Writes the samples [from, to) of the exhaust (`air`) and of the firing (`body`). */
  render(air: Float32Array, body: Float32Array, from: number, to: number, input: EngineInput): void;
}

export interface ModelOptions {
  /** The cycles differ at random (COV, below), and the cylinders a little from each other (SPREAD). Both are on by
   *  default; a test turns them off to see what the pipes alone do. */
  jitter?: boolean; spread?: boolean;
  /** Scale the outputs so that each is NORMAL_RMS at the reference (REFERENCE). On by default. */
  normalise?: boolean;
  /** The scales, where they were measured already (normalGains): measuring takes some milliseconds. */
  gains?: Gains;
  /** For the tests: called at each sample with the flow that reaches the point where the pipes meet, m³/s, and the
   *  torque of the gas on the crank, in units of the pipe's pressure times the piston's area times a metre. */
  tap?: (merged: number, torque: number) => void;
  seed?: number;
}

// ---- the gas ----
/** The ratio of the heats of the burned gas, in the cylinder and in the pipes, and its gas constant, J/(kg K): about
 *  air's (chosen: burned gas is 1.3 to 1.35 and 286 to 290 J/(kg K), as remembered). */
export const GAMMA = 1.3, GAMMA_PIPE = 1.33, R_GAS = 287;
/** Choked flow from a volume through an opening of area A empties it at the rate A c Φ / V, where c is the speed of
 *  sound in the gas inside and Φ = (2/(γ+1))^((γ+1)/(2(γ−1))). */
export const CHOKE = (2 / (GAMMA + 1)) ** ((GAMMA + 1) / (2 * (GAMMA - 1)));
/** The charge's temperature as the intake valve closes, K (chosen). */
export const T_INTAKE = 330;
/** The fuel's heat. Of the heat of a stoichiometric charge, about 3 MJ for each kg of air, some 40% is still in the
 *  gas when the exhaust valve opens (the rest became work or went into the walls; chosen), which heats it by some
 *  1300 K: so as the valve opens the gas is HEAT + 1 times as hot as it would be without the fuel, and as pressed. A
 *  full charge then opens at 5 times the pressure in the pipe, as spark-ignition engines do at full load (4 to 6, as
 *  remembered from Heywood's Internal Combustion Engine Fundamentals). */
export const HEAT = 4;
/** Compression and expansion as a polytrope, pV^n constant (chosen, as engines measure 1.25 to 1.35). */
const POLY = 1.3;

// ---- the valves and the combustion, degrees from the cylinder's firing (chosen, as engines are timed) ----
/** The exhaust valve opens 50° before the bottom and closes 20° after the top; the intake valve closes 50° after the
 *  bottom. As IVC and EVO lie as far from the firing on either side, the cylinder's volume is the same at both, so
 *  without the fuel the gas would leave at the pressure it came in at. */
export const EVO = 130, EVC = 380, IVC = -130;
/** The exhaust valve lifts over this many degrees (its lift curve, the cam's, a smoothstep), and closes over this many
 *  before EVC. */
const RISE = 60, CLOSE = 40;
/** The fuel burns from this many degrees before the top to this many after. */
const BURN_FROM = -10, BURN_TO = 40;
/** The exhaust valves: two to a cylinder, each 0.34 of the bore across and lifting 0.31 of its own diameter, with a
 *  coefficient of discharge of 0.6 (chosen, as a four-valve head has them). */
const VALVES = 2, VALVE_D = 0.34, VALVE_LIFT = 0.31, DISCHARGE = 0.6;
/** The connecting rod is this many times the crank's radius long (chosen). */
const ROD = 3.3;

// ---- the pipes (chosen) ----
/** The gas in the pipes: PIPE_COLD K with the fuel cut, PIPE_HOT more with a full charge burning; it warms and cools
 *  over PIPE_TAU s. Spark-ignition exhaust is some 400 °C at idle and up to 900 °C at full load (as remembered). */
const PIPE_COLD = 600, PIPE_HOT = 550, PIPE_TAU = 0.5;
/** A wave going back up the tail meets the silencer's box, a sudden widening that sends it back inverted, and its
 *  packing, which takes some: the share that comes back (an open end would send back −1). */
const BOX_REFLECTION = -0.6;
/** The open end sends back all of a long wave, inverted, and less as ka grows: taken as a low-pass whose corner is at
 *  ka = 0.8, where an unflanged pipe sends back about 0.6 of it (Levine and Schwinger 1948, as remembered). */
const OPEN_KA = 0.8;
/** What is too low to be heard as sound is taken out: a high-pass at this frequency, Hz. */
const DC_HZ = 15;
/** The charge and the burn change over this time, s, so that a step makes no click. */
const INPUT_TAU = 0.008;

// ---- the cylinders and the cycles differ (chosen) ----
/** The fuel is not shared quite evenly: each cylinder burns up to SPREAD more or less than the mean. */
const SPREAD = 0.03;
/** Each cycle burns a little more or less than the last, at random: the coefficient of variation is about 2% at full
 *  load and 8% at idle (as remembered of the COV of the indicated mean effective pressure). */
const COV_FULL = 0.02, COV_IDLE = 0.08;

// ---- the level ----
/** The name under which engine-worklet.ts registers the model's processor. */
export const ENGINE_PROCESSOR = 'hairpin-engine';
/** Each output is scaled so that its RMS is NORMAL_RMS at REFERENCE. */
export const NORMAL_RMS = 0.35;
export const REFERENCE: EngineInput = { rpm: 6000, charge: 1, burn: 1 };

const DEG = Math.PI / 180;
const smoothstep = (x: number): number => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

/** The speed of sound in the gas in the pipes at a temperature, m/s. */
export const pipeSpeed = (t: number): number => Math.sqrt(GAMMA_PIPE * R_GAS * t);
/** The temperature of the gas in the pipes for a charge and a burn, K, once it has settled. */
export const pipeTemperature = (charge: number, burn: number): number => PIPE_COLD + PIPE_HOT * clamp(burn, 0, 1) * Math.min(1, Math.max(0, charge));

/** The geometry of one cylinder. */
export interface Cylinder {
  /** The piston's area, m², the crank's radius and the rod's length, m, and the volume at the top, m³. */
  area: number; r: number; l: number; clearance: number;
}
export function cylinderOf(v: EngineVoice): Cylinder {
  const area = Math.PI / 4 * v.bore * v.bore, r = v.stroke / 2;
  return { area, r, l: ROD * r, clearance: area * v.stroke / (v.compression - 1) };
}
/** How far the piston is from the top at a crank angle from the top, m (the slider-crank), and how fast that grows
 *  with the angle, m/rad. */
export function pistonAt(c: Cylinder, deg: number): { x: number; dx: number } {
  const s = Math.sin(deg * DEG), co = Math.cos(deg * DEG), root = Math.sqrt(c.l * c.l - c.r * c.r * s * s);
  return { x: c.r * (1 - co) + c.l - root, dx: c.r * s + c.r * c.r * s * co / root };
}
/** The cylinder's volume at a crank angle from its firing, m³. */
export const volumeAt = (c: Cylinder, deg: number): number => c.clearance + c.area * pistonAt(c, deg).x;
/** The area through which the gas blows down with the valves at full lift, m²: their curtain times the discharge. */
export const valveArea = (v: EngineVoice): number => DISCHARGE * VALVES * Math.PI * VALVE_D * v.bore * VALVE_LIFT * VALVE_D * v.bore;

/** What a cylinder blows down as its valve opens at a pressure P (in units of the pipe's): the volume of gas that
 *  goes into the pipe, at the pipe's pressure, m³ (negative where P < 1: the pipe's gas flows in), and the time in
 *  which it would empty with the valve at full lift, s. The gas left in the cylinder expands isentropically to the
 *  pipe's pressure, so the volume of V at P becomes V P^(1/γ); the time is V / (A c Φ) with c the speed of sound in
 *  the gas that flows. */
export function blowdown(v: EngineVoice, c: Cylinder, pressure: number, hot: number, pipeC: number): { volume: number; tau: number } {
  const V = volumeAt(c, EVO), flows = pressure >= 1 ? Math.sqrt(GAMMA * R_GAS * hot) : pipeC;
  return { volume: V * (Math.max(0, pressure) ** (1 / GAMMA) - 1), tau: V / (valveArea(v) * flows * CHOKE) };
}

/** How far the blowdown has gone t s after the valve began to open, as ∫k dt, where k = lift(t)/τ is the rate at which
 *  choked flow empties the cylinder through the valve as it lifts over `rise` s: what is left of the difference of
 *  pressure is e^(−∫k dt). The lift is a smoothstep, whose integral is x³ − x⁴/2. */
export function emptied(t: number, rise: number, tau: number): number {
  const x = t / rise;
  return x <= 0 ? 0 : x < 1 ? rise * x * x * x * (1 - x / 2) / tau : (rise / 2 + t - rise) / tau;
}

/** A one-pole low-pass: y += a (x − y), with a for a corner at f Hz. */
const onePole = (f: number, rate: number): number => 1 - Math.exp(-2 * Math.PI * Math.min(f, rate / 4) / rate);

/** Reads a ring of samples `delay` samples back from `at`, between samples by a straight line. */
function readRing(ring: Float32Array, at: number, delay: number): number {
  const n = ring.length, d = clamp(delay, 0, n - 2), i = Math.floor(d), f = d - i;
  const a = ring[(at - i + n) % n]!, b = ring[(at - i - 1 + n) % n]!;
  return a + (b - a) * f;
}

/** Whether going from `a` to `b`, degrees in [−130, 590), passed `x`: forward, and around the end of the cycle. */
function passed(a: number, b: number, x: number): boolean {
  return b >= a ? a < x && x <= b : x > a || x <= b;
}

interface CylinderState {
  /** Where it is in its cycle, degrees in [IVC, IVC + 720). */
  phase: number;
  /** The charge that it closed on, and how much of it burns this cycle. */
  charge: number; burn: number;
  /** Its blowdown: the pressure it opened at, the volume that blows down over ∫ of the shape below, m³, its time since
   *  EVO, s, the valve's lift time and the time to empty at full lift, and when it closes, s; `decay` is what is left
   *  of the difference of pressure, e^(−∫k dt). */
  pressure: number; height: number; t: number; rise: number; tau: number; decay: number; closeFrom: number; closeTo: number;
  ring: Float32Array;
}

const RING = 4096;

/** The tail pipe, from the silencer to the open end. A wave comes in at the silencer's end; at the open end the long
 *  waves go back inverted and the short ones out (OPEN_KA), and what goes back is sent on again by the box
 *  (BOX_REFLECTION). Each sample takes the wave in and the speed of sound, m/s, and gives the flow out of the open
 *  end, in the units of the wave: the wave arriving and the wave it sends back. */
export interface Tail { step(wave: number, c: number): number }
export function createTail(length: number, diameter: number, rate: number): Tail {
  const ring = new Float32Array(RING);
  let at = 0, back = 0, end = 0;
  return {
    step(x, c) {
      const a = onePole(OPEN_KA * c / (Math.PI * diameter), rate);
      // ring[at] is the wave of the last sample: what went in a round trip ago is coming back now
      back += (readRing(ring, at, 2 * length / c * rate - 1) - back) * a;
      const wave = x + BOX_REFLECTION * -back;
      at = (at + 1) % RING; ring[at] = wave;
      end += (wave - end) * a;
      return wave + end;
    },
  };
}

/** What scales an engine's outputs: the exhaust's and the firing's. */
export interface Gains { air: number; body: number }
/** The scales that make each output NORMAL_RMS at REFERENCE: a model with neither the cycles' nor the cylinders'
 *  differences runs there until it settles, and is measured. */
export function normalGains(voice: EngineVoice, rate: number): Gains {
  const probe = makeModel(voice, rate, { jitter: false, spread: false }), n = Math.round(rate * 0.2);
  const air = new Float32Array(n), body = new Float32Array(n);
  for (let k = 0; k < 3; k++) probe.render(air, body, 0, n, REFERENCE);
  const rms = (x: Float32Array): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  return { air: NORMAL_RMS / Math.max(1e-12, rms(air)), body: NORMAL_RMS / Math.max(1e-12, rms(body)) };
}

/** The engine model for an engine, at a sample rate. */
export function createEngineModel(voice: EngineVoice, rate: number, options: ModelOptions = {}): EngineModel {
  const raw = makeModel(voice, rate, options);
  if (options.normalise === false) return raw;
  const { air: ka, body: kb } = options.gains ?? normalGains(voice, rate);
  return {
    render(a, b, from, to, input) {
      raw.render(a, b, from, to, input);
      for (let i = from; i < to; i++) { a[i] = a[i]! * ka; b[i] = b[i]! * kb; }
    },
  };
}

function makeModel(voice: EngineVoice, rate: number, options: ModelOptions): EngineModel {
  const cyl = cylinderOf(voice), n = voice.firing.length, dt = 1 / rate, jitter = options.jitter !== false, spread = options.spread !== false;
  const vIvc = volumeAt(cyl, IVC), tail = createTail(voice.tail, voice.tailDiameter, rate), tap = options.tap;
  let seed = (options.seed ?? 0x2545f491) >>> 0;
  /** A number from the normal distribution (Box and Muller), from a linear congruential generator. */
  const normal = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const u = (seed + 1) / 4294967297;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const w = seed / 4294967296;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w);
  };
  const share = voice.firing.map((_, i) => spread ? 1 + SPREAD * (2 * ((i * 0.618034) % 1) - 1) : 1);
  const cyls: CylinderState[] = voice.firing.map(f => ({
    phase: ((((-f - IVC) % 720) + 720) % 720) + IVC, charge: 1, burn: 0,
    pressure: 1, height: 0, t: 1e9, rise: 1, tau: 1, decay: 0, closeFrom: 0, closeTo: 0, ring: new Float32Array(RING),
  }));
  const paths = voice.firing.map((_, i) => (voice.primary[i] ?? 0) + (voice.groupPipe[voice.group[i] ?? 0] ?? 0));
  let at = 0, charge = 1, burn = 0, pipeT = PIPE_COLD, started = false;
  // the turbine, the silencer (two poles), the radiation, the DC
  let turb = 0, sil1 = 0, sil2 = 0, lastOut = 0, airDc = 0, bodyDc = 0;
  const aIn = 1 - Math.exp(-dt / INPUT_TAU), aPipe = 1 - Math.exp(-dt / PIPE_TAU), aDc = onePole(DC_HZ, rate);
  const aTurb = voice.turbine > 0 ? onePole(voice.turbine, rate) : 1, aSil = onePole(voice.silencer, rate);

  /** The flow of a blowdown at a time, as a share of the volume that blows down, 1/s: the rate at which it empties,
   *  times what is left to empty, and nothing once the valve has closed. */
  const shape = (s: CylinderState, t: number): number =>
    smoothstep(t / s.rise) / s.tau * Math.exp(-emptied(t, s.rise, s.tau)) * (1 - smoothstep((t - s.closeFrom) / (s.closeTo - s.closeFrom)));
  /** A cylinder's blowdown starts: at a pressure, with this much burnt. */
  const open = (s: CylinderState, degPerS: number): void => {
    const pressure = s.charge * (1 + HEAT * s.burn), hot = T_INTAKE * (1 + HEAT * s.burn);
    const b = blowdown(voice, cyl, pressure, hot, pipeSpeed(pipeT));
    s.pressure = pressure; s.t = 0; s.rise = RISE / degPerS; s.tau = b.tau; s.decay = 1;
    s.closeTo = (EVC - EVO) / degPerS; s.closeFrom = s.closeTo - CLOSE / degPerS;
    // the shape's integral is 1 − e^(−∫k dt) but for the valve's closing: so that the pulse carries the volume that
    // blows down, it is taken by Simpson's rule
    const steps = 96, h = s.closeTo / steps;
    let integral = 0;
    for (let k = 0; k <= steps; k++) integral += (k === 0 || k === steps ? 1 : k % 2 ? 4 : 2) * shape(s, k * h);
    integral *= h / 3;
    s.height = integral > 0 ? b.volume / integral : 0;
  };

  return {
    render(air, body, from, to, input) {
      const rpm = Math.max(0, Number.isFinite(input.rpm) ? input.rpm : 0), degPerS = rpm * 6, step = degPerS * dt;
      const wantCharge = clamp(Number.isFinite(input.charge) ? input.charge : 1, 0, 4), wantBurn = clamp(Number.isFinite(input.burn) ? input.burn : 0, 0, 1.5);
      if (!started) { charge = wantCharge; burn = wantBurn; pipeT = pipeTemperature(charge, burn); for (const s of cyls) { s.charge = charge; s.burn = burn; } started = true; }
      const omega = degPerS * DEG, cov = COV_FULL + (COV_IDLE - COV_FULL) * clamp((1 - charge) / 0.7, 0, 1);
      for (let i = from; i < to; i++) {
        charge += (wantCharge - charge) * aIn; burn += (wantBurn - burn) * aIn;
        pipeT += (pipeTemperature(charge, burn) - pipeT) * aPipe;
        const c = pipeSpeed(pipeT);
        at = (at + 1) % RING;
        let torque = 0, merged = 0;
        for (let k = 0; k < n; k++) {
          const s = cyls[k]!, was = s.phase;
          let phase = was + step;
          if (phase >= IVC + 720) phase -= 720;
          s.phase = phase;
          if (step > 0) {
            if (phase < was) s.charge = charge;      // round to IVC again: the intake valve closes on the charge
            if (passed(was, phase, BURN_FROM)) s.burn = burn * share[k]! * (jitter ? Math.max(0, 1 + cov * normal()) : 1);
            if (passed(was, phase, EVO)) open(s, degPerS);
          }
          // the gas into the pipe: the blowdown, and what the piston pushes out on its way up
          const p = pistonAt(cyl, phase);
          let q = 0;
          if (s.t < s.closeTo) {
            s.decay = Math.exp(-emptied(s.t, s.rise, s.tau));
            q = s.height * shape(s, s.t);
            s.t += dt;
          }
          if (phase > 180 && phase < 360) q -= cyl.area * p.dx * omega;
          s.ring[at] = q;
          merged += readRing(s.ring, at, paths[k]! / c * rate);
          // the pressure on the piston, in units of the pipe's
          let pressure: number;
          if (phase < EVO) {
            const x = smoothstep((phase - BURN_FROM) / (BURN_TO - BURN_FROM));
            pressure = s.charge * (vIvc / (cyl.clearance + cyl.area * p.x)) ** POLY * (1 + HEAT * s.burn * x);
          } else {
            pressure = 1 + (s.pressure - 1) * (s.t < s.closeTo ? s.decay : 0);
            if (phase > 360) { const w = smoothstep((phase - 360) / 40); pressure = pressure * (1 - w) + charge * w; }
          }
          torque += (pressure - 1) * p.dx;
        }
        tap?.(merged, torque);
        // the turbine, the silencer and the tail; the flow out of the open end radiates as its rate of change
        turb += (merged - turb) * aTurb;
        sil1 += (turb - sil1) * aSil; sil2 += (sil1 - sil2) * aSil;
        const out = tail.step(sil2, c), radiated = (out - lastOut) * rate;
        lastOut = out;
        airDc += (radiated - airDc) * aDc; bodyDc += (torque - bodyDc) * aDc;
        air[i] = radiated - airDc; body[i] = torque - bodyDc;
      }
    },
  };
}
