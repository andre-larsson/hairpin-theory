// What the driver hears, as numbers: from the car, the world and what happened, the frequencies of each source and
// how loud it comes through the car and through the air outside. src/audio/sound.ts plays it with WebAudio. Plain
// TypeScript with no browser, so that the tests can run it.
//
// The listener is the driver in the seat (see air.ts), with the cameras in the car; with a camera outside it, the
// chase camera or one beside the road in a replay, it is a microphone there (heardOutside, since 2026-12-15): on an
// airless world it hears nothing at all. Every source has two gains, `body` for the way through the car and `air` for
// the way through the air outside. Only `air` knows the air: in vacuum it is 0 for every source. The co-driver is on
// the intercom, so the calls are heard everywhere.
//
// The world is heard too, where the page says what blows there (Outdoors, since 2026-12-22): the wind on the car by the air's
// speed past it, gusts and all, the wind in the trees (trees.ts), and the snow or the sand that streams over the ground.
//
// A gain is the amplitude of a source, where 1 is about the loudest that the mix expects of it. How each source
// grows with the revs, the load and the speed is chosen to sound right on Earth, and says so where it is; how the
// air changes it is physics.

import type { RaceEvent } from '../game/race.ts';
import { EARTH, type Environment } from '../sim/environment.ts';
import { POST_HURT, batteryGive, batteryTake, packGive, packTake, coolantShare, engineRuns, hotShare, type Seen } from '../sim/physics.ts';
import { TAU, clamp, smooth, type Vec3 } from '../sim/util.ts';
import { breath, type Motor, type Vehicle } from '../sim/vehicle.ts';
import type { Stage } from '../sim/stage.ts';
import { streaming, windAt, type Wind } from '../sim/wind.ts';
import { TOP, airFilter, airOf, type Air, type AirFilter } from './air.ts';
import type { EngineVoice } from './engine-model.ts';
import { treesHeard } from './trees.ts';
import { cylindersOf, groundSound, engineVoiceOf, motorSoundOf, type MotorSound } from './voices.ts';

/** What blows where the listener is: the wind at the picture's clock (sim/wind.ts: windTime), the stage, and the ear's place,
 *  the car's or the camera's. */
export interface Outdoors { wind: Wind; st: Stage; ear: Readonly<Vec3> }
/** How loud a source comes to the driver: through the car, and through the air outside. */
export interface Paths { body: number; air: number }
/** A tone, Hz. */
export interface Tone extends Paths { freq: number }
/** A band of noise: its centre, Hz, and its sharpness (centre over width). */
export interface Band extends Paths { freq: number; q: number }
/** A band whose level comes in sprays, as stones and snow are thrown: `spray` is the share of its level, 0 to 1,
 *  that wanders as SPRAY says; the rest is steady. */
export interface Sprayed extends Band { spray: number }

/** The rolling noise of one axle. The texture plays at its recorded rate at ROAR_SPEED. */
export interface Rolling extends Band { rate: number }

export interface EngineSound extends Paths {
  /** 0 for an electric car. */
  cylinders: number;
  /** One cycle of a four-stroke engine is two turns of the crank: rpm/120, Hz. 0 when no engine runs. */
  cycle: number;
  /** The firing frequency, rpm/60 · cylinders/2, Hz: `cycle` times the cylinders. 0 when no engine runs. */
  fire: number;
  /** How hard it works, 0 to 1: the throttle, as much as the air lets it burn, and nothing on the rev limiter. */
  load: number;
  /** The engine's sound is darker with the throttle closed: a low-pass at this frequency, Hz. */
  tone: number;
  /** The noise of the combustion, a band about `grainHz` as sharp as GRAIN_Q, which comes in a burst with each
   *  firing: its level as a share of the engine's tones. 0 with the throttle closed. */
  grain: number; grainHz: number;
  /** For the engine model (engine-model.ts), where the browser can run it; the fields above are for the synth that
   *  plays where it cannot. The engine's voice (voices.ts), null for none; its revs; the charge, the pressure in the
   *  intake as a share of the air's outside; and how much of it burns, 0 to 1. */
  voice: EngineVoice | null; rpm: number; charge: number; burn: number;
  /** How loud the model's exhaust comes through the air, and its firing through the car. Its output carries the revs
   *  and the load already, so these do not change with them. */
  model: Paths;
}
export interface MotorVoice extends Paths {
  /** The electrical frequency, rpm/60 · pole pairs, Hz. 0 for an axle with no motor. */
  whine: number;
  /** The torque the motor gives, and the torque it takes back as a generator, as shares of its most torque. */
  drive: number; regen: number;
}
export interface Inverter extends Paths {
  /** Its switching frequency, Hz, and how far its sidebands are from it: twice the electrical frequency. */
  carrier: number; spread: number;
}
export type ImpactKind = 'hit' | 'scrape' | 'land' | 'shift' | 'click' | 'pop';
/** Something that strikes once: the body against a tree or a rock (hit) or the ground (scrape), the car landing
 *  from a jump, a gear going in (shift), or an electric car's drive selector (click). Strength is 0 to 1. */
export interface Impact extends Paths { kind: ImpactKind; strength: number }

export interface Mix {
  /** What the air outside does to everything that comes through it; and the frequency, Hz, of a low-pass that the motors
   *  and the inverter go through before it (motorTop). */
  air: AirFilter & { motorTop: number };
  engine: EngineSound;
  /** The whistle of the turbocharger's compressor, its blade-pass tone, which rises with the shaft's speed: within
   *  hearing only while the shaft spins up, and then so weak that it is in effect silent (see TURBO_BLADE_PASS).
   *  Through the air: it is the intake. */
  turbo: Tone;
  /** The electric car's motors, on the front axle and on the rear. */
  motors: [front: MotorVoice, rear: MotorVoice];
  inverter: Inverter;
  /** Tyres sliding on a hard surface: the squeal through the air, the judder up the suspension (scrub). */
  squeal: Band; scrub: Band;
  /** A narrow band per wheel, sharing the squeal's power on tarmac. */
  tread: Band[];
  /** Stones or snow, thrown at the arches and the floor, and crushed under the tyres. */
  grit: Sprayed;
  /** The tyres on the road's texture: the roar through the air, the rumble up the suspension. */
  texture: [front: Rolling, rear: Rolling];
  roar: Sprayed; rumble: Band;
  wind: Band;
  /** The wind in the trees round the listener, and what it blows along the ground there: snow or sand. */
  leaves: Band; drift: Sprayed;
  /** A fan car's fans (vehicle.ts: Fan): the tone of their blades passing, and the rush of the air through them. */
  fanBlades: Tone; fanRush: Band;
  /** What struck since the last mix, strongest first. */
  impacts: Impact[];
  /** What the co-driver calls since the last mix, in order. */
  calls: string[];
}

// ---- how loud each source is at its loudest, through the car (BODY) and through the air on Earth (AIR) ----
const ENGINE_BODY = 0.3, ENGINE_AIR = 0.5, TURBO_AIR = 0.05;
const MOTOR_BODY = 0.25, MOTOR_AIR = 0.3, INVERTER_BODY = 0.01, INVERTER_AIR = 0.04;
/** In air denser than Earth's the motors are made softer than they would be, as the user asked on 2026-12-17 ("a
 *  piercing highfrequency sound from electric car ... reduce it even if its due to realism"): not real, and chosen. On
 *  Titan the air carries them 1.6 times as loud as on Earth (air.ts: Air.level), the gearing made for its low speeds
 *  makes them whine higher, with the orders at 3 to 14 kHz, and at those speeds the road and the wind hide less of
 *  it. So through the air they are no louder than on Earth, and go through a low-pass, which comes down from TOP
 *  to MOTOR_SOFT as the air gets from 1.05 times as loud to Titan's, and no lower. In air no louder than that, none: MOTOR_OPEN, past half of any sample rate. */
export const MOTOR_SOFT = 1200, MOTOR_OPEN = 1e6;
export const motorTop = (level: number): number => level <= 1.05 ? MOTOR_OPEN : Math.max(MOTOR_SOFT, TOP * (1.05 / level) ** 7);
const SQUEAL_AIR = 0.3, SCRUB_BODY = 0.2, RUMBLE_BODY = 0.12;
/** Cabin B. The first fit to Solberg on gravel gave 0.13 for the grit through the floor, 0.052 for both airborne
 *  grit and roar, and 0.0564 for wind. With ROAD_TOP softening the roar and wind, bring only airborne grit up to
 *  0.062 to keep the gravel sprays. These gains are choices by ear and spectrum, not measured source levels. */
const GRIT_BODY = 0.13, GRIT_AIR = 0.062, WIND_AIR = 0.0564;
/** The wind in a forest all round on a day of LEAVES_SPEED, m/s, heard outside; and what streams along the ground at its
 *  fullest. Chosen against the rest here, low (docs/notes/picture-and-sound.md, The gusts, heard). */
export const LEAVES_AIR = 0.03, LEAVES_SPEED = 8, LEAVES_MOST = 1.3, HISS_AIR = 0.05;
/** A gust sounds by the cube of its wind (trees.ts), but a windy day is louder than a calm one by only this, dB for each m/s:
 *  1.5, as measured on oaks, birches and hawthorns from 1 to 6 m/s (Institute of Acoustics, Reading; read in a search's
 *  summary, 2026-12-22). And leaves begin to rustle between these winds, m/s (Beaufort's 2, from memory). */
export const LEAVES_DB = 1.5, RUSTLE: readonly [number, number] = [1.2, 3];
/** How much of what sounds outside comes into the closed car, by its pressure (chosen: 6 dB less, a bare rally car).
 *  What the car makes itself is set for the driver as it is. */
export const INDOORS = 0.5;
/** The height over the ground at which the wind meets the car's body, m (chosen). */
export const BODY_HIGH = 1;
// Listening trial C. Reduce both axle textures and the loose-ground roar by 6 dB from version 8.
const ROAR_AIR = 0.052 * 10 ** (-6 / 20);
const IMPACT: Record<ImpactKind, Paths> = {
  hit: { body: 0.8, air: 0.7 }, scrape: { body: 0.7, air: 0.3 }, land: { body: 0.7, air: 0.2 },
  shift: { body: 0.6, air: 0.06 }, click: { body: 0.1, air: 0 }, pop: { body: 0.12, air: 0.5 },
};

/** The sound through the car comes up through the mounts, the suspension and the floor, which pass the low
 *  frequencies and hold back the high: a low-pass at this frequency, Hz. In a road car, the sound through the
 *  structure gives way to the sound through the air at a few hundred hertz. */
export const BODY_CUTOFF = 700;
/** The tyres and the wind lose their top on the way into the cabin: one pole at this frequency, Hz, fitted with
 *  their levels to the same recording (above 10 kHz the recording falls faster still). The engine is not behind it:
 *  its sound was set by ear as it is. */
export const CABIN_TOP = 6000;
/** Extra roll-off for the airborne tyre roar and wind. Chosen against the slope of a tarmac onboard, Hz. */
export const ROAD_TOP = 2700;
/** A filter of one pole at a frequency, for a sample rate: y = (1 − a) x + a y′ with a = exp(−2π f / rate), as the
 *  coefficients WebAudio's IIR filter takes. */
export function onePole(freq: number, rate: number): { feedforward: [number]; feedback: [number, number] } {
  const a = Math.exp(-TAU * freq / rate);
  return { feedforward: [1 - a], feedback: [1, -a] };
}
/** Sprays: on gravel the level of the tyres' noise is not steady. In two recordings made inside cars at speed, the
 *  level above 2 kHz moves 10 to 13 dB more than a steady noise's at 2 to 16 times a second, 8 dB more at 32 Hz, 4 dB
 *  at 64 Hz, and hardly more above 250 Hz (see the notes). So the band's gain wanders: exp(sigma·n − sigma²), with n
 *  a noise of unit variance through one pole at `hz`, which keeps the band's power what it was on average (the mean
 *  of exp(2·sigma·n) is exp(2·sigma²)). Both numbers are fitted to the recording; `seconds` is the length of the
 *  loop that sound.ts plays. */
export const SPRAY = { sigma: 0.37, hz: 27, seconds: 12 } as const;
/** The wandering gain of SPRAY, `length` samples of it at a sample rate. */
export function sprayGains(length: number, rate: number, random: () => number = Math.random): Float32Array {
  const out = new Float32Array(length), a = Math.exp(-TAU * SPRAY.hz / rate);
  let y = 0, power = 0;
  // the sum of three draws is near enough to a bell; the first pass only brings the filter to its steady state
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < length; i++) {
    y = a * y + (1 - a) * (random() + random() + random() - 1.5);
    if (pass) { out[i] = y; power += y * y; }
  }
  const k = power > 0 ? 1 / Math.sqrt(power / length) : 0;
  for (let i = 0; i < length; i++) out[i] = Math.exp(SPRAY.sigma * out[i]! * k - SPRAY.sigma * SPRAY.sigma);
  return out;
}

/** The engine's level rises 25 dB for ten times the revs, and 8 dB from a closed throttle to an open one: about
 *  30 dB from idle to full power at the redline, as in a rally car's cabin. A choice, not a measurement. */
const REV_EXPONENT = 1.25, CLOSED_THROTTLE = 0.4;
/** The engine's low-pass, as orders of the firing: this many with the throttle closed, and this many more at full
 *  load. Chosen: the sound in the cabin is the firing and its first few orders, with the rest held back. */
const TONE_CLOSED = 2.5, TONE_LOAD = 4.5;
/** The engine model's output is NORMAL_RMS at full throttle at 6000 rpm (engine-model.ts): these are its gains,
 *  through the car and through the air on Earth. Chosen so that the model is about as loud as the synth was at the
 *  same revs and load (measured in offline renders; see the notes). */
const MODEL_BODY = 0.19, MODEL_AIR = 0.32;
/** The charge with the throttle closed: an engine at idle draws its intake down to some 30 kPa, a third of the air's
 *  pressure (chosen, as remembered). With the throttle open it is the air's, and boost adds to it. */
const CHARGE_CLOSED = 0.3;
/** With the throttle closed, the fuel is cut on the overrun, as engines cut it to save it: all of it above CUT_FROM
 *  times the idle, none below CUT_TO times it, and a share between, as the revs fall (chosen; an engine's unit cuts
 *  and restores it with a step between such revs, which the model's smoothing of the burn would round anyway). */
const CUT_FROM = 1.6, CUT_TO = 1.3;
/** The noise of the combustion at full load, as a share of the engine's tones, its centre as orders of the firing,
 *  and its sharpness. Chosen: well under the tones, so that the engine is heard as a note with a rasp and not as a
 *  rush of air. Each firing gives a burst of it (firingPulses, below), so it carries the engine's rhythm. */
const GRAIN = 0.12, GRAIN_ORDER = 3;
export const GRAIN_Q = 1;
/** The bursts of the grain (firingPulses): their σ as a share of the time between two firings, how much lower the
 *  weakest cylinder's is, and how many orders of the firing the wave keeps. Chosen. */
const PULSE_WIDTH = 0.15, PULSE_SPREAD = 0.25, PULSE_ORDERS = 4;
/** The compressor's whistle is its blade-pass tone: the shaft's turns a second times its blades. A passenger car's
 *  turbocharger turns at 100,000 to 150,000 rpm, and its blade-pass frequency is at most about 30 kHz (as a web
 *  search's summary of patents gave them, from among US 6623239, US 8205503 and US 9121862; the patents were not
 *  read, nor which number is whose): here 150,000 rpm at full boost and 12 blades (6 and 6 splitters, chosen),
 *  30 kHz. So at full boost the whistle is above hearing. It is within hearing only as the shaft spins up from
 *  TURBO_IDLE of its speed, while the boost, and so the tone, is weak: in effect it is silent. The boost goes with
 *  the pressure that the compressor makes, which goes with the square of the shaft's speed; so the shaft's share is
 *  √boost above TURBO_IDLE (chosen). */
const TURBO_SHAFT = 150000 / 60, TURBO_BLADES = 12, TURBO_IDLE = 0.15;
export const TURBO_BLADE_PASS = TURBO_SHAFT * TURBO_BLADES;
/** An adult hears less and less above about 12 kHz, and the cabin passes less of it: the whistle fades out between
 *  these frequencies, Hz (chosen), and is not played above them. */
const WHISTLE_FADE: readonly [number, number] = [11000, 15000];
/** The speed, m/s, at which the wind is 1 on Earth. Its pressure goes as ρU³/c (see `windLevel`). */
const WIND_SPEED = 30, WIND_MOST = 10;
/** Tyre and road noise rises 30 to 40 dB for ten times the speed (Sandberg and Ejsmont, Tyre/Road Noise Reference
 *  Book, 2002): here 35, at 25 m/s 1. */
const ROAR_EXPONENT = 1.75, ROAR_SPEED = 25;
/** A sliding tyre is taken to make sound in proportion to the power its friction turns into heat, μ N v; so its
 *  amplitude goes with the square root of the load times the speed of the slide. At the tyre's own load, sliding at
 *  this speed, m/s, it is 1. */
const SLIDE_SPEED = 5;
/** Below this many revs a motor takes back less, and at rest nothing (as REGEN_FADE in physics.ts). */
const REGEN_FADE = 300;

/** A fan car's fans at full speed in Earth's air: their blades' tone and their rush through the air, and their motors'
 *  hum through the car. Chosen by ear, as loud as a fan of some 25 kW sounds in a recording of a large ducted fan
 *  heard from beside it, against the engines here; nobody has listened to a fan car's fans in this game yet. */
const FAN_TONE_AIR = 0.05, FAN_RUSH_AIR = 0.08, FAN_BODY = 0.03;
/** The rush of a fan's air is a broad band centred at a few times its blades' tone (chosen). */
const FAN_RUSH_ORDER = 2.5;
/** Earth's air on Earth, which the wind's level is measured against. */
const EARTH_OPEN = airOf(EARTH);
const STILL_AIR: Pick<Mix, 'leaves' | 'drift'> = { leaves: { freq: 1000, q: 0.5, body: 0, air: 0 }, drift: { freq: 3000, q: 0.6, body: 0, air: 0, spray: 0.5 } };
const SILENT_TONE: Tone = { freq: 0, body: 0, air: 0 };
const SILENT_ENGINE: EngineSound = { cylinders: 0, cycle: 0, fire: 0, load: 0, tone: 0, grain: 0, grainHz: 0, body: 0, air: 0, voice: null, rpm: 0, charge: 0, burn: 0, model: { body: 0, air: 0 } };
const SILENT_MOTOR: MotorVoice = { whine: 0, drive: 0, regen: 0, body: 0, air: 0 };
const SILENT_FAN: Pick<Mix, 'fanBlades' | 'fanRush'> = { fanBlades: { freq: 0, body: 0, air: 0 }, fanRush: { freq: 1000, q: 0.7, body: 0, air: 0 } };

/** The pressure of the wind's noise in an air, as a share of Earth's at WIND_SPEED, before WIND_AIR and the cap.
 *  The wind on the body makes sound as a dipole, a fluctuating force on the body (Curle 1955, "The influence of solid
 *  boundaries upon aerodynamic sound", Proc. R. Soc. A 231, 505-514): its power goes as ρU⁶L²/c³, so its pressure,
 *  √(power · ρc), as ρU³/c. Measured car wind noise rises with the 4th to the 6th power of the speed in power, a mix
 *  of monopole and dipole sources (NATO STO-EN-AVT-287-11, an educational note on automotive aeroacoustics), and a
 *  Chalmers doctoral thesis (2008, "Predictions of aerodynamically induced wind noise around ground vehicles") found
 *  the noise inside a production car to be of a dipole's kind. */
export function windLevel(air: Air, speed: number): number {
  if (!air.gas) return 0;
  return air.density / EARTH_OPEN.density * (EARTH_OPEN.speed / air.speed) * (speed / WIND_SPEED) ** 3;
}

/** About how far the chase camera is from the car, m (render/camera.ts: 5.3 m, and more with the speed): a listener
 *  outside the car hears the way through the air as loud as the driver does at this distance (chosen). */
export const OUTSIDE_AT = 6;
/** What a microphone outside the car hears, `distance` m from it (BB of docs/PLAN.md, as the user chose on
 *  2026-12-14): nothing through the car, which it does not touch, and the way through the air by spherical spreading,
 *  a pressure that falls as 1 / r, as loud as the driver hears it at OUTSIDE_AT and no louder nearer. So in vacuum,
 *  nothing at all. What blows sounds where the camera is, and with no car round it. The calls are on the intercom
 *  and stay. The way into the cabin (CABIN_TOP) is left as it is. */
export function heardOutside(mix: Mix, distance: number): Mix {
  const k = Math.min(1, OUTSIDE_AT / Math.max(distance, 1e-3));
  const out = <P extends Paths>(p: P): P => ({ ...p, body: 0, air: p.air * k }), open = <P extends Paths>(p: P): P => ({ ...p, body: 0, air: p.air / INDOORS });
  return {
    ...mix, engine: { ...out(mix.engine), model: out(mix.engine.model) }, turbo: out(mix.turbo), motors: [out(mix.motors[0]), out(mix.motors[1])],
    inverter: out(mix.inverter), squeal: out(mix.squeal), scrub: out(mix.scrub), tread: mix.tread.map(out), grit: out(mix.grit),
    texture: [out(mix.texture[0]), out(mix.texture[1])], roar: out(mix.roar), rumble: out(mix.rumble), wind: out(mix.wind), leaves: open(mix.leaves), drift: open(mix.drift),
    fanBlades: out(mix.fanBlades), fanRush: out(mix.fanRush), impacts: mix.impacts.map(out),
  };
}

/** The continuous sources of a car in an environment: everything but the impacts and the calls. `out`: what blows there;
 *  none, still air. */
export function voicesOf(car: Seen, env: Environment, out?: Outdoors): Omit<Mix, 'impacts' | 'calls'> {
  const air = airOf(env), filter = airFilter(air), level = air.level;
  const { engine, turbo } = engineSound(car, env, level);
  const { motors, inverter } = motorSound(car, Math.min(1, level));
  return { air: { ...filter, motorTop: motorTop(level) }, engine, turbo, motors, inverter, ...tyreSound(car, level, env.temperature), wind: windSound(air, airPast(car, out)), ...blowSound(air, out), ...fanSound(car, air) };
}

const runsCache = new WeakMap<Vehicle, WeakMap<Environment, boolean>>();
/** engineRuns, once for each vehicle and environment. */
function runs(sp: Vehicle, env: Environment): boolean {
  let byEnv = runsCache.get(sp);
  if (!byEnv) { byEnv = new WeakMap(); runsCache.set(sp, byEnv); }
  let on = byEnv.get(env);
  if (on === undefined) { on = engineRuns(sp, env); byEnv.set(env, on); }
  return on;
}

function engineSound(car: Seen, env: Environment, level: number): { engine: EngineSound; turbo: Tone } {
  const sp = car.spec, cylinders = cylindersOf(sp);
  // an engine that cannot burn its fuel in this air does not turn, and makes no sound
  if (sp.powertrain !== 'combustion' || !runs(sp, env)) return { engine: { ...SILENT_ENGINE, cylinders }, turbo: SILENT_TONE };
  const rpm = Math.max(0, car.rpm), cycle = rpm / 120;
  // the fuel is cut above the redline; below it, every stroke burns what the throttle and the air let in
  const load = rpm > sp.redline ? 0 : clamp(car.throttle, 0, 1) * breath(sp, env.oxygen) * coolantShare(car.parts.coolant);
  const a = (rpm / sp.redline) ** REV_EXPONENT * (CLOSED_THROTTLE + (1 - CLOSED_THROTTLE) * load), fire = cycle * cylinders;
  // for the model: the throttle opens the intake to the air outside and the turbo adds its boost, as much more as the
  // torque it gives; the fuel is cut above the redline and on the overrun, and the air's oxygen and a hot engine burn
  // less of the charge, as they give less torque
  const thr = clamp(car.throttle, 0, 1);
  const turbo = clamp(sp.turbo, 0, 0.8), charge = (CHARGE_CLOSED + (1 - CHARGE_CLOSED) * thr) * (1 + turbo / (1 - turbo) * clamp(car.boost, 0, 1));
  const cut = (1 - smooth(0, 0.05, thr)) * smooth(CUT_TO * sp.idle, CUT_FROM * sp.idle, rpm);
  const burn = rpm > sp.redline ? 0 : (1 - cut) * breath(sp, env.oxygen) * coolantShare(car.parts.coolant);
  return {
    engine: {
      cylinders, cycle, fire, load, tone: clamp(fire * (TONE_CLOSED + TONE_LOAD * load), 150, 4000),
      grain: GRAIN * load, grainHz: GRAIN_ORDER * fire, body: ENGINE_BODY * a, air: ENGINE_AIR * a * level,
      voice: engineVoiceOf(sp), rpm, charge, burn, model: { body: MODEL_BODY, air: MODEL_AIR * level },
    },
    turbo: sp.turbo > 0 ? turboWhistle(sp.turbo, car.boost, level) : SILENT_TONE,
  };
}

/** The bursts of the combustion's noise in one cycle of a four-stroke engine with n cylinders: a pulse at each
 *  firing, a bell (a Gaussian) with σ PULSE_WIDTH of the time between two firings, a little lower in some cylinders
 *  than in others as they are not quite alike (by up to PULSE_SPREAD, chosen). As the harmonics of the cycle,
 *  `real` the cosines and `imag` the sines, for WebAudio's PeriodicWave, which scales a wave to a peak of 1 and drops
 *  its mean. `depth` is how far to swing a gain with it so that the gain falls to nothing between the firings: a gain
 *  of g plus this wave times g · depth is g on average, 0 at its least and more at each firing. */
export function firingPulses(n: number): { real: Float32Array; imag: Float32Array; depth: number } {
  const K = n * PULSE_ORDERS, real = new Float32Array(K + 1), imag = new Float32Array(K + 1), sigma = PULSE_WIDTH / n;
  for (let i = 0; i < n; i++) {
    const t = i / n, h = 1 - PULSE_SPREAD * ((i * 0.618034) % 1);      // the golden ratio: heights that do not repeat
    for (let k = 1; k <= K; k++) {
      const a = h * Math.exp(-0.5 * (TAU * k * sigma) ** 2);
      real[k] = real[k]! + a * Math.cos(TAU * k * t); imag[k] = imag[k]! + a * Math.sin(TAU * k * t);
    }
  }
  let most = 0, least = 0;
  for (let j = 0; j < 1024; j++) {
    let x = 0;
    for (let k = 1; k <= K; k++) x += real[k]! * Math.cos(TAU * k * j / 1024) + imag[k]! * Math.sin(TAU * k * j / 1024);
    most = Math.max(most, Math.abs(x)); least = Math.min(least, x);
  }
  return { real, imag, depth: least < 0 ? most / -least : 0 };
}

/** The compressor's blade-pass tone (TURBO_BLADE_PASS) at a boost, 0 to 1, for a turbo that gives `share` of the
 *  engine's torque. Its level rises with the square of the boost (a choice), and fades out above WHISTLE_FADE. */
export function turboWhistle(share: number, boost: number, level: number): Tone {
  const b = clamp(boost, 0, 1), freq = TURBO_BLADE_PASS * Math.sqrt(TURBO_IDLE * TURBO_IDLE + (1 - TURBO_IDLE * TURBO_IDLE) * b);
  return { freq, body: 0, air: TURBO_AIR * share / 0.4 * b * b * (1 - smooth(WHISTLE_FADE[0], WHISTLE_FADE[1], freq)) * level };
}

/** One motor, as physics.ts's motorTorque drives it (without the inverter's hold on wheelspin and without damage):
 *  its revs, and the torque it gives or takes back, which is its current; a hot motor, a low battery and a full one
 *  hold it back as they do there.
 *  The whine is there with no current too, from the magnets, and grows with the current. */
function motorVoice(m: Motor | null, w: number, on: boolean, throttle: number, temperature: number, give: number, take: number, ms: MotorSound, level: number): MotorVoice {
  if (!m) return SILENT_MOTOR;
  const wm = Math.abs(w * m.ratio), rpm = wm * 60 / TAU, hot = hotShare(temperature, m.heat);
  const drive = on ? throttle * Math.min(m.torque, m.power / Math.max(wm, 1)) * clamp((m.maxRpm - rpm) / (0.02 * m.maxRpm), 0, 1) * hot * give : 0;
  const regen = on ? (1 - throttle) * Math.min(m.regenTorque, m.regenPower / Math.max(wm, 1)) * Math.min(1, rpm / REGEN_FADE) * hot * take : 0;
  const current = Math.min(1, Math.abs(drive - regen) / m.torque), a = (Math.min(rpm, m.maxRpm) / m.maxRpm) ** 0.75 * (0.25 + 0.75 * current);
  return { whine: rpm / 60 * ms.polePairs, drive: drive / m.torque, regen: regen / m.torque, body: MOTOR_BODY * a, air: MOTOR_AIR * a * level };
}

function motorSound(car: Seen, level: number): { motors: [MotorVoice, MotorVoice]; inverter: Inverter } {
  const sp = car.spec;
  if (sp.powertrain !== 'electric') return { motors: [SILENT_MOTOR, SILENT_MOTOR], inverter: { carrier: 0, spread: 0, body: 0, air: 0 } };
  const ms = motorSoundOf(sp), wh = car.wheel, thr = clamp(car.throttle, 0, 1);
  // neutral, a change of direction and the hold leave the motors idle, and the handbrake the rear one
  const on = car.gear !== 0 && car.shiftT <= 0 && !car.hold;
  const give = batteryGive(car) * packGive(car), take = batteryTake(car) * packTake(car);
  const front = motorVoice(sp.front, (wh[0].omega + wh[1].omega) / 2, on, thr, car.motorTemp[0], give, take, ms, level);
  const rear = motorVoice(sp.rear, (wh[2].omega + wh[3].omega) / 2, on && !car.handbrake, thr, car.motorTemp[1], give, take, ms, level);
  // an inverter switches while its motor carries a current, and the tone grows with the current
  const switching = (v: MotorVoice): number => v.drive > 0 || v.regen > 0 ? 0.3 + 0.7 * Math.min(1, Math.abs(v.drive - v.regen)) : 0;
  const e = Math.hypot(switching(front), switching(rear)) / Math.SQRT2, spread = 2 * (sp.rear ? rear.whine : front.whine);
  return { motors: [front, rear], inverter: { carrier: ms.carrier, spread, body: INVERTER_BODY * e, air: INVERTER_AIR * e * level } };
}

/** One strip of road noise per axle. At 25 m/s the 13 seconds cover 325 m. The envelope changes at
 *  17 Hz through one pole, with a gentler variation than gravel sprays. Choices from listening test 8. */
export const STRIP_SECONDS = 13;
export function fillStrip(data: Float32Array, sampleRate: number, axle: number): void {
  let seed = 9847 + 34 * axle;
  const draw = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
  const a = Math.exp(-TAU * 17 / sampleRate);
  // A uniform draw in [-1, 1] has variance 1/3. Restore unit variance after filtering it.
  const scale = Math.sqrt(3 * (1 + a) / (1 - a));
  let n = 0;
  for (let i = 0; i < data.length; i++) {
    n = a * n + (1 - a) * draw();
    data[i] = draw() * Math.exp(clamp(0.31 * n * scale, -1, 1) - 0.096);
  }
}

// Chosen by ear in Ridge Road renders (cabin B, tyre sound 6). Half the squeal amplitude and less
// scrub on tarmac. At high slip move up to 52% of that squeal power into the four wheel bands.
const PAVED_SQUEAL = 0.5, PAVED_SCRUB = 0.64, TREAD_SHARE = 0.52;
const TREAD_OFFSET = [-9, 6, 12, -5] as const;

function tyreSound(car: Seen, level: number, kelvin: number): Pick<Mix, 'squeal' | 'tread' | 'scrub' | 'grit' | 'texture' | 'roar' | 'rumble'> {
  const v = car.speed, vden = Math.max(Math.abs(car.speedF), 2.5);      // vden: as the tyre model measures the slip
  let squeal = 0, scrub = 0, grit = 0, gritF = 0, gritS = 0, roar = 0, roarF = 0, roarS = 0, rumble = 0, rumbleL = 0, loadSum = 0;
  let pavedSq = 0, pavedSc = 0, frontLoad = 0, rearLoad = 0;
  const tread: Band[] = [];
  for (let i = 0; i < car.wheel.length; i++) {
    const w = car.wheel[i]!;
    const zone = car.ground[w.zone] ?? car.ground[0], gs = groundSound(zone, kelvin), grip = car.tyre.grip[w.zone] ?? car.tyre.grip[0];
    const load = Math.max(0, w.load) / car.tyre.load;
    // how fast the tread slides over the ground, m/s: the slips are measured against the peak of the tyre's grip
    const x = w.slipX * grip.kp, y = w.slipY * grip.tanAp;
    const slide = vden * Math.hypot(x, y);
    // Keep the filters following the tyres even while quiet. A lower pitch for sideways slip, a rising
    // one as braking slows the car. These curves and the small differences between wheels are chosen.
    const lateral = y * y / (x * x + y * y + 0.0004);
    const note = 915 - 155 * clamp(v / 30, 0, 1) - 115 * lateral;
    const freq = clamp(note + TREAD_OFFSET[i]! + 32 * (load - 1) - 6 * Math.min(6, slide), 540, 1040);
    const band = { freq, q: 24, body: 0, air: 0 };
    tread.push(band);
    if (!w.contact) continue;
    if (w.front) frontLoad += load;
    else rearLoad += load;
    const friction = Math.sqrt(Math.min(4, load * slide / SLIDE_SPEED));
    const sq = gs.squeal * smooth(0.6, 1.1, w.slip) * friction;
    const sc = smooth(0.8, 1.5, w.slip) * friction;
    if (zone.kind === 'tarmac') {
      pavedSq += sq * sq;
      pavedSc += sc * sc;
      band.air = sq * sq * TREAD_SHARE * smooth(1.05, 1.75, w.slip);  // power until the sum below
    }
    const gr = gs.grit * (0.5 * Math.min(1.5, v / 25) + 0.8 * smooth(0.4, 1.2, w.slip) * friction);
    const ro = gs.roar * Math.min(2.5, (v / ROAR_SPEED) ** ROAR_EXPONENT);
    // the bumps of the ground move the wheel up and down at a speed that goes with their height and the car's speed
    const ru = zone.rough / 0.01 * Math.min(2, v / 20);
    squeal += sq * sq; scrub += sc * sc; loadSum += load * sq * sq;
    grit += gr * gr; gritF += gr * gr * gs.gritHz; gritS += gr * gr * gs.spray;
    roar += ro * ro; roarF += ro * ro * gs.roarHz; roarS += ro * ro * gs.spray;
    rumble += ru * ru; rumbleL += ru * ru * gs.wavelength;
  }
  // four wheels alike sum to what one of them is alone
  const sum = (x: number): number => Math.sqrt(x) / 2;
  const sq = sum(squeal), sc = sum(scrub), gr = sum(grit), ro = sum(roar), ru = sum(rumble);
  const wavelength = rumble > 0 ? rumbleL / rumble : 0.1, squealLoad = squeal > 0 ? loadSum / squeal : 1;
  // Split the capped power, so crossing the verge changes only the share due to wheels on tarmac.
  const air = SQUEAL_AIR * Math.min(1.5, sq) * level;
  const body = SCRUB_BODY * Math.min(1.5, sc);
  let moved = 0;
  for (const band of tread) {
    const share = squeal > 0 ? band.air / squeal : 0;
    moved += share;
    band.air = air * PAVED_SQUEAL * Math.sqrt(share);
  }
  const roadSq = squeal > 0 ? pavedSq / squeal : 0, roadSc = scrub > 0 ? pavedSc / scrub : 0;
  // Version 8. Each axle reads the road at the car's speed. The load is the mean over the two
  // wheels, zero for a wheel off the ground. Keep a little of the original roar on loose ground.
  const rate = clamp(v / ROAR_SPEED, 0.32, 1.9);
  const roadHz = roar > 0 ? roarF / roar : 1000;
  const roll = ROAR_AIR * Math.min(2.5, ro) * level;
  const spray = roar > 0 ? roarS / roar : 0;
  const axle = (load: number, centre: number, q: number, gain: number): Rolling => ({
    rate, freq: centre * (roadHz / 1000) * rate, q, body: 0, air: roll * Math.min(load / 2, 1.65) * gain,
  });
  return {
    texture: [axle(frontLoad, 770, 1.16, 0.34), axle(rearLoad, 465, 0.95, 0.46)],
    tread,
    squeal: { freq: clamp(800 + 150 * squealLoad, 700, 1200), q: 12, body: 0, air: air * Math.sqrt(1 - roadSq + PAVED_SQUEAL ** 2 * (roadSq - moved)) },
    scrub: { freq: 140, q: 1.2, body: body * Math.sqrt(1 - roadSc + PAVED_SCRUB ** 2 * roadSc), air: 0 },
    grit: { freq: grit > 0 ? gritF / grit : 2000, q: 0.9, body: GRIT_BODY * Math.min(1.5, gr), air: GRIT_AIR * Math.min(1.5, gr) * level, spray: grit > 0 ? gritS / grit : 0 },
    roar: { freq: roadHz * (0.8 + 0.4 * Math.min(1, v / 40)), q: 0.8, body: 0, air: roll * 0.26 * spray, spray },
    rumble: { freq: clamp(v / wavelength, 30, 300), q: 0.8, body: RUMBLE_BODY * Math.min(2, ru) * (1 + car.damage), air: 0 },
  };
}

const _w: Vec3 = [0, 0, 0];
/** How fast the air goes past the car, m/s: the car's own speed in still air, and with a wind the speed against it. */
function airPast(car: Seen, out?: Outdoors): number {
  if (!out || !(out.wind.speed > 0)) return car.speed;
  windAt(out.wind, car.pos[0], car.pos[2], BODY_HIGH, _w);
  return Math.hypot(car.vel[0] - _w[0], car.vel[1], car.vel[2] - _w[2]);
}
/** What the wind sounds in where the listener is: the trees, and the snow or the sand that streams over the ground, by how
 *  much of it the picture shows (wind.ts: streaming). */
function blowSound(air: Air, out?: Outdoors): Pick<Mix, 'leaves' | 'drift'> {
  if (!out || !(out.wind.speed > 0) || !air.gas) return STILL_AIR;
  const { wind, st, ear } = out, trees = treesHeard(st, wind, ear[0], ear[2]), snow = st.def.surface === 'snow' || !!st.land.looseSnow;
  const day = 10 ** (LEAVES_DB * (wind.speed - LEAVES_SPEED) / 20) * smooth(RUSTLE[0], RUSTLE[1], wind.speed) * windLevel(air, 1) / windLevel(EARTH_OPEN, 1);
  return {
    leaves: { freq: clamp(trees.pitch, 200, 2500), q: 0.5, body: 0, air: INDOORS * LEAVES_AIR * day * Math.min(LEAVES_MOST, trees.amount) * trees.swell ** 3 },
    drift: { freq: snow ? 2600 : 4200, q: 0.6, body: 0, air: INDOORS * HISS_AIR * streaming(wind, ear[0], ear[2]) * air.level, spray: 0.5 },
  };
}

function windSound(air: Air, u: number): Band {
  // low: in a cabin the wind's noise is level from 160 to 315 Hz and falls above (a saloon in a wind tunnel, Oettle
  // 2013; see the notes), so its band is centred at 12 times the speed, 300 Hz at 25 m/s, where it was 40 times
  return { freq: clamp(12 * u, 80, 1800), q: 0.6, body: 0, air: WIND_AIR * Math.min(WIND_MOST, windLevel(air, u)) };
}

/** A fan car's fans (vehicle.ts: Fan), at the speed they turn (physics.ts: fanSpin). Their blades pass at n · blades / 60
 *  Hz, 750 Hz at full speed, a tone with its orders; the air through them rushes in a broad band above it. Both are
 *  sound of the air on the blades, as the wind's is on the body: a dipole's, whose pressure goes as ρ U³ / c of the
 *  blades' speed (windLevel), so as the cube of the fans' speed, and as the density and the speed of sound of the air
 *  they turn in: in thin air they turn at full speed and are faint, and in none they stand still. Their motors hum
 *  through the car as the square of their speed (chosen). */
function fanSound(car: Seen, air: Air): Pick<Mix, 'fanBlades' | 'fanRush'> {
  const fan = car.spec.fan, n = car.fanSpin;
  if (!fan || !(n > 0)) return SILENT_FAN;
  const freq = fan.rpm / 60 * fan.blades * n, a = air.gas ? air.density / EARTH_OPEN.density * (EARTH_OPEN.speed / air.speed) * n * n * n : 0;
  return { fanBlades: { freq, body: FAN_BODY * n * n, air: FAN_TONE_AIR * a }, fanRush: { freq: FAN_RUSH_ORDER * freq, q: 0.7, body: 0, air: FAN_RUSH_AIR * a } };
}

/** Between two impacts of a kind, at least this long, s: one blow of the body can come as many events, one for each
 *  point of the hull in each substep. */
export const REFRACTORY = 0.08;
/** A car that was in the air for longer than this, s, lands with a thump. */
const LAND_AFTER = 0.2;

export interface Mixer {
  /** The mix for this frame: the car, the environment it is in, the seconds since the last frame, and the race's
   *  events since then, which the page hands in (the mixer never empties a list); and what blows there. */
  step(car: Seen, env: Environment, dt: number, events: readonly RaceEvent[], out?: Outdoors): Mix;
  /** Forgets the last car: for a new race. */
  reset(): void;
}

export function createMixer(): Mixer {
  let time = 0, wasAir = 0, fall = 0;
  const last: Record<ImpactKind, number> = { hit: -1e9, scrape: -1e9, land: -1e9, shift: -1e9, click: -1e9, pop: -1e9 };
  return {
    step(car, env, dt, events, out) {
      time += Math.max(0, dt);
      const voices = voicesOf(car, env, out), level = voices.air.level, calls: string[] = [], impacts: Impact[] = [];
      let hit = 0, scrape = 0, shift = false, bang = 0;
      for (const e of events) {
        if (e.type === 'hit') { if (e.ground) scrape = Math.max(scrape, e.v); else hit = Math.max(hit, e.v); }
        // a fence's post that breaks is heard as the hit it is to the car (physics.ts: breaks), however slow
        else if (e.type === 'broke') hit = Math.max(hit, e.v * POST_HURT);
        else if (e.type === 'shift') shift = true;
        else if (e.type === 'note') calls.push(e.note.spoken);
        else if (e.type === 'reset') { wasAir = 0; fall = 0; }
        else if (e.type === 'bang') bang = Math.max(bang, e.strength);
      }
      const strike = (kind: ImpactKind, strength: number): void => {
        if (!(strength > 0.02) || time - last[kind] < REFRACTORY) return;
        last[kind] = time;
        const s = Math.min(1, strength), p = IMPACT[kind];
        impacts.push({ kind, strength: s, body: p.body * s, air: p.air * s * level });
      };
      strike('hit', hit / 10);
      strike('scrape', scrape / 8);
      // a landing: on the ground again after a while in the air, at the speed at which it was falling
      if (car.onGround > 0 && wasAir > LAND_AFTER) strike('land', (fall - 1) / 7);
      if (car.onGround === 0) fall = Math.max(0, -car.vel[1]);
      wasAir = car.air;
      if (shift) { if (car.spec.powertrain === 'combustion') strike('shift', 0.5); else strike('click', 0.3); }
      // anti-lag: the charge that burns in the exhaust bangs (game/bangs.ts says when)
      strike('pop', bang);
      impacts.sort((a, b) => b.strength - a.strength);
      return { ...voices, impacts, calls };
    },
    reset() {
      time = 0; wasAir = 0; fall = 0;
      for (const k of Object.keys(last) as ImpactKind[]) last[k] = -1e9;
    },
  };
}
