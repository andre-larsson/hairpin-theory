// The car and how it moves. The numbers of the car are in vehicle.ts and those of the world in
// environment.ts: both come in as arguments of makeCar.
//
// The car: a rigid body on four sprung wheels, with a tyre model that knows slip, an engine with a turbo,
// a gearbox, three differentials and brakes.
//
// Car axes: +X right, +Y up, +Z back (the nose points to -Z). Wheels: 0 FL, 1 FR, 2 RL, 3 RR.

import { DEG, SIGMA, TAU, clamp, lerp, noise2, qFromHeading, qMul, qNorm, qTurn, smooth, vdot, vlen, vnorm, type Quat, type Vec3 } from './util.ts';
import { CALIBRATION_GRAVITY, type Environment } from './environment.ts';
import type { Pace } from './pace.ts';
import { DS, MUD_DEPTH, groundAt, groundOf, projectStage, roadAt, softZones, underfoot, wetShares, type Ground, type GroundZone, type Layer, type Stage, type Underfoot, type Zoned } from './stage.ts';
import { BODY_HIGH, windAt, windOf, windTime, type Wind } from './wind.ts';
import { TREAD, compaction, shear, sinkage, type Soil } from './soil.ts';
import { MUD_SOIL } from './land.ts';
import { FAN_LEVELS, FAN_SPOOL, KIT_PARTS, OTHER_SURFACE, SIDE_AIR, SKY_PANEL, WING_E, breath, fanDraw, fanFlowAt, fanPress, fanSealed, fanSpinOf, packGives, packStart, packTakes, skyIn, tyresOf, wingSlope, type CombustionVehicle, type Motor, type Setup, type Thermal, type Tyre, type TyreGrip, type TyreWindow, type Vehicle } from './vehicle.ts';

export interface Wheel {
  lx: number; lz: number; front: boolean;
  k: number; free: number; cmax: number; rest: number;
  omega: number; angle: number; comp: number; load: number; contact: boolean; hint: number; zone: number; slip: number; slipX: number; slipY: number;
  /** The sideways slip that the tyre has built up, as slipY is measured: it follows the slip of the ground under it
   *  over the tyre's relaxation length (see "relaxation"). */
  lagY: number;
  /** How much of a full heap of loose ground the tyre is pushing in front of it, 0 to 1 (see "the heap"). */
  heap: number;
  /** How deep the wheel has sunk into soft ground, m (see "soft ground"); 0 on any other. */
  sink: number;
  nx: number; ny: number; nz: number; rx: number; ry: number; rz: number; fz: number; cpx: number; cpy: number; cpz: number;
  /** The temperature of the wheel's brake, K. */
  brakeTemp: number;
  /** The temperature of the wheel's tyre, its tread, K: the world's, where the vehicle has no tyreHeat. */
  tyreTemp: number;
  /** In the last substep, for the testing mode (src/ui/telemetry.ts): the force of the tyre's grip along the wheel and
   *  across it (to the wheel's right), N, as the tyre's law gives it, before the heap, the rolling resistance and soft
   *  ground take from it; and the most that the tyre could give there (`fmax`). 0 off the ground. The step does not
   *  read them. */
  fLong: number; fSide: number; fMax: number;
  /** In the last step, for the driving school's landing meter (src/ui/look.ts): the fastest that the point of its tyre
   *  that touched came into the ground, along the ground's normal, over the step's substeps, m/s, the car's spin with it,
   *  as the suspension's damper reads it (vn); 0 where it did not touch. The step does not read it (since 2026-12-21). */
  into: number;
}
/** The parts of a car that a hit can break, besides the bodywork and the steering (`damage` and `pull`). */
export interface Parts {
  /** 1 for a wheel whose tyre is punctured: it runs flat. */
  flat: [number, number, number, number];
  /** The share of each wheel's damping that a blown damper has lost. */
  damper: [number, number, number, number];
  /** The toe of each rear wheel, rad, from a bent arm: positive turns its front to the car's right. */
  rearToe: [number, number];
  /** The share of the radiator's cooling that is lost: a combustion engine loses its coolant through it, and the
   *  electric motors' coolant cools them less. */
  radiator: number;
  /** Of the engine's coolant, the share that is left. */
  coolant: number;
  /** The gearbox's wear from hard landings, 0 to 1: as it passes each third, the gear in use loses its teeth. */
  gearbox: number;
  /** The gears that are gone: bit g - 1 for gear g. A gearbox keeps one gear forward, however it is hurt. */
  lost: number;
  /** How far each tyre's tread is worn, from 0, new, to 1, at its wear bars (Vehicle.wear). */
  tread: [number, number, number, number];
  /** The blows that hurt the bodywork, in the order they came (Dent), for the picture to crush the body where they
   *  landed: at most MOST_DENTS. The list is replaced, never changed in place, so a copy of the parts may share it.
   *  The step writes it and reads nothing of it. */
  dents: readonly Dent[];
  /** Of the bodywork, the share that each of its faces took (FACES: the nose, the tail, the left side, the right side
   *  and the underside), each at most 1: a blow's share split between the faces it pushed in (hitFaces). */
  faces: [number, number, number, number, number];
}
/** A blow that hurt the bodywork, in the car's axes (x to its right, y up, z behind, from its centre of mass): where it
 *  landed on the car's outline (the circles that meet things, at the bumper's height, or a point of its hull); the way
 *  it pushed the car (n, a unit vector, into the car); the way up of the world then (a, a unit vector: a tree, a post or
 *  a wall stands along it); how wide the thing was, m (a tree's or a post's radius; Infinity for the ground and a wall,
 *  which are flat); and the share of the bodywork that the blow took, as `damage` takes it before it is held to 1. */
export interface Dent { x: number; y: number; z: number; nx: number; ny: number; nz: number; ax: number; ay: number; az: number; wide: number; share: number }
/** The most blows that the parts keep (chosen): past it a new one takes the place of the least. */
export const MOST_DENTS = 64;
/** A car with nothing broken. */
export const wholeParts = (): Parts => ({ flat: [0, 0, 0, 0], damper: [0, 0, 0, 0], rearToe: [0, 0], radiator: 0, coolant: 1, gearbox: 0, lost: 0, tread: [0, 0, 0, 0], dents: [], faces: [0, 0, 0, 0, 0] });

/** What a hit did, for the testing mode's list of hits (src/ui/telemetry.ts): where it was, how fast, and what each
 *  part took from it. The step writes it beside the damage and reads nothing of it. */
export interface Hurt {
  /** Where along the stage, m (the car's place at the start of the step), and the speed of the hit, m/s: into the
   *  obstacle, or down into the ground. */
  s: number; speed: number;
  /** What the bodywork took (`damage`), of 1. */
  body: number;
  /** For each wheel, whether its tyre went flat (1), and what its damper lost, of its damping. */
  flat: number[]; damper: number[];
  /** What the steering's pull and each rear wheel's toe turned by, rad. */
  pull: number; toe: number[];
  /** What the radiator and the gearbox took, of 1, and the gears that went (bit g - 1 for gear g). */
  radiator: number; gearbox: number; lost: number;
}
/** `v` is how loud a hit is heard; `hurt` what it did, on every hit that the step makes. */
/** broke: a fence's post that the car broke (`at`: its place in Obstacles.list), struck at `v` m/s. */
/** `dent`: the blow that the hit left on the bodywork, if it hurt it (Parts.dents). */
export type CarEvent = { type: 'shift' } | { type: 'hit'; v: number; ground?: boolean; hurt?: Hurt; dent?: Dent } | { type: 'broke'; at: number; v: number };
export interface Car {
  st: Stage; spec: Vehicle; env: Environment;
  /** The setup and the tyre for the stage's surface, and the ground of its three zones. */
  su: Setup; tyre: Tyre; ground: Zoned<GroundZone>;
  /** The sideways acceleration that full steering lock is sized for, and the height of the centre of mass at rest. */
  lockAcc: number; rideH: number;
  /** For what helps the driver: a speed that was chosen on Earth times this is the speed at which the car does the
   *  same thing here, and the brake aid lets a locking wheel keep this share of the brake (less where the gravity is
   *  less than the one that the vehicle's brakes are for). */
  speedScale: number; brakeRelease: number;
  /** Of the torque the engine could give, the share that the oxygen of the air lets it give: 1 for an electric car. */
  breath: number;
  pos: Vec3; q: Quat; vel: Vec3; w: Vec3;
  right: Vec3; up: Vec3; fwd: Vec3;
  wheel: [Wheel, Wheel, Wheel, Wheel]; hullHint: number[];
  steer: number; steerAngle: number; throttle: number; brake: number; handbrake: boolean;
  /** What the steering aid added to the front wheels' angle in the last step, rad: 0 without the aids, or below the
   *  speed at which the aid works. Read by the testing mode (src/ui/telemetry.ts); the step does not read it. */
  aid: number;
  /** The air in the last substep, for the testing mode: the body's downforce, the wing's, and the drag of the air, N
   *  (the body's, the wing's, the floor's and the air that a fan car's fans move, less their jet's push). The step does
   *  not read them. */
  airDown: number; wingDown: number; airDrag: number;
  /** How long the car has been stepped, s: the wind's clock, which the picture and the sound go by too, so that a race has
   *  the same gusts at the same moment each time. With a wind (Options.wind): the stage's, the air's velocity where the car
   *  is, m/s, in the last step, and its push from the side, N, to the car's right, in the last substep. */
  clock: number; wind: Wind | null; gust: Vec3; airSide: number;
  /** The body as the wind meets its side (vehicle.ts: SIDE_AIR): the drag area square on, m² (0 for a body that the lab has
   *  taken the air from), its length, m, and how far its middle is over the centre of mass, m. */
  side: { area: number; length: number; y: number };
  /** The aero kit's floor's downforce, N (vehicle.ts: Floor); a fan car's fans', N (vehicle.ts: Fan). */
  floorDown: number; fanDown: number;
  /** A fan car's fans (vehicle.ts: Fan): the driver's setting, one of FAN_LEVELS (1, all of their force, as the car
   *  starts); how fast they turn, as a share of their full speed (fanSpinOf), which comes to the setting's in FAN_SPOOL;
   *  and what they press with at that speed, N, over level ground. 1, 0 and 0 for a car with no fans. */
  fanSet: number; fanSpin: number; fanPress: number;
  /** A fan car's skirts: how much they leak, as a share of their leak over level ground (skirtLeak; 1 for a car with no
   *  fans); and what a gauge of the pressure under the floor shows of the fans' force, N, behind it by FAN_GAUGE. The
   *  step does not read them. */
  fanLeak: number; fanGauge: number;
  /** For the HUD's lamps: whether in the last step the anti-lock brakes let go of a wheel that was locking, and the
   *  traction control held the drive back. The step does not read them. */
  absOn: boolean; tcOn: boolean;
  gear: number; shiftT: number; rpm: number; boost: number; hold: boolean;
  /** Anti-lag (ANTILAG): how long the throttle has been under `arm`, s, up to `time`, when the boost is no longer
   *  held; `time` too until the throttle has been over `arm`. The step reads it only with anti-lag on. */
  lagT: number;
  /** How battered the car is, 0 to 1: every hard hit adds to it, and the bodywork's drag grows with it. Nothing on
   *  the car is broken while it is 0. */
  damage: number;
  /** The angle that a bent steering arm turns the front wheels by, rad: the car pulls to one side. */
  pull: number;
  /** What else is broken, part by part (see "damage"). It stays through a reset, as the damage does. */
  parts: Parts;
  s: number; d: number; hint: number; zone: number; speed: number; speedF: number; slide: number; spin: number; air: number; onGround: number;
  /** How many points of the body were in the ground in the last substep, and how many ploughed deep snow. */
  bodyOnGround: number; bodyInSnow: number;
  /** The temperature of the front motor and of the rear motor, K: the world's where the car has no such motor. */
  motorTemp: [front: number, rear: number];
  /** The area of the panel that faces the sky, m², that the front motor's coolant and the rear motor's go through
   *  (vehicle.ts: SkyPanel), each 0 where the car has none or no such motor; and what a square metre of it takes in of
   *  the sky's and the star's light here, W (skyIn). */
  panel: [front: number, rear: number]; panelIn: number;
  /** What the battery holds, J: 0 where the vehicle has none. It stays through a reset, as the parts do. */
  charge: number;
  /** The temperature of the battery's pack, K: the world's where the car has none, or one whose heat is not followed.
   *  It stays through a reset. */
  packTemp: number;
  /** How the tyres' compound grips by its temperature (TyreWindow), for the surface they are fitted for, and the air
   *  it is made for, K: the world's (under a dome the dome's), as a team fits tyres for the world's cold or heat as it
   *  sets the car up for its gravity. None where the vehicle's tyres have no tyreHeat. */
  tyreWindow: TyreWindow | undefined; tyreBase: number;
  /** Of the fitted tyres' grip, the share that a tread worn to its bars has lost; 0 where they do not wear; and the
   *  work of sliding that wears a tread to its bars, J: the vehicle's, times its tyres' material's share. */
  wearLost: number; wearLife: number;
  /** Of each zone's dry grip, the share that the weather leaves (wetShares in stage.ts): exactly 1 where it is dry. The
   *  tyre's grip (`tyre`) has it already; the surface map's damp shade needs it apart. */
  wet: Zoned<number>;
  events: CarEvent[];
  /** The fences' posts that this car has broken (their places in Obstacles.list): gone for the rest of its run. */
  broken: Set<number>;
}
/** What the picture and the sound read of a car, and no more: a car that drives is one, and so is a car that a replay
 *  shows from its record (game/replay.ts), which must fill every field here. What draws or sounds a car takes this, so
 *  that a field it starts to read has to be named here, and the replay has to say where it gets it. */
export type SeenWheel = Pick<Wheel, 'lx' | 'lz' | 'front' | 'free' | 'rest' | 'comp' | 'angle' | 'omega' | 'load' | 'contact' | 'zone' | 'slip' | 'slipX' | 'slipY' | 'cpx' | 'cpy' | 'cpz' | 'sink'>;
export type Seen = Pick<Car, 'st' | 'spec' | 'tyre' | 'ground' | 'rideH' | 'pos' | 'q' | 'vel' | 'right' | 'up' | 'fwd' | 'steer' | 'steerAngle' | 'throttle' | 'brake' | 'handbrake'
  | 'gear' | 'shiftT' | 'rpm' | 'boost' | 'hold' | 'damage' | 'hint' | 's' | 'speed' | 'speedF' | 'air' | 'onGround' | 'motorTemp' | 'charge' | 'packTemp' | 'fanSpin'>
  & { wheel: [SeenWheel, SeenWheel, SeenWheel, SeenWheel]; parts: Pick<Parts, 'flat' | 'rearToe' | 'coolant' | 'radiator' | 'dents'> };
/** How fast the brake pedal goes on, its travel a second: a key's in a sixth of a second, a pad's trigger, read as the
 *  driver presses it, in a thirtieth (chosen). The driving school's guide on the road counts the keys' (game/stops.ts). */
export const BRAKE_ON = { keys: 6, pad: 30 } as const;
/** What the driver does in one tick. steer -1..1, throttle and brake 0..1. `analog` is false for keys. */
export interface Input { steer: number; throttle: number; brake: number; analog?: boolean; handbrake?: boolean }
/** `aid`: the steering aid's share with a gamepad, in place of AID_PAD (the driver's setting, or ?aid in the address
 *  for testing), and `aidKeys` with the keys, in place of AID_KEYS. `tc`: of the slip at which the tyres grip best, the
 *  share that the traction control holds the driven wheels to (1 with none given; more lets them spin more; 0 is no
 *  traction control). `abs`: likewise the share of the slip at which the brake lets go of a locking wheel (1 with none
 *  given; more lets it slip further first; 0 is no anti-lock). With none of them given the step does the arithmetic it
 *  did before they were there (game/assists.ts gives none at Standard). */
export interface Options { aids: boolean; auto: boolean; aid?: number; aidKeys?: number; tc?: number; abs?: number; /** The turbo's anti-lag is on (ANTILAG); nothing for an engine with no turbo. */ antilag?: boolean; /** For testing (game/lab.ts): the car is whole again after every step, so nothing on it stays broken. */ whole?: boolean;
  /** Of a hit's speed and a hard landing's, the share that hurts the car (game/assists.ts: DAMAGE_HARM, the damage at
   *  Gentle); left out, all of it. A share of 1 is the same to the last bit: x × 1 is x. The push of the hit is all of
   *  it either way. */ harm?: number;
  /** The stage's wind (wind.ts) pushes the car: its air forces go by the air's speed past it, and it has a side (Car.side).
   *  Left out, the air stands still and pushes along the car's way alone, as the reference has it. */ wind?: boolean }
/** Anti-lag: with the throttle closed, the engine's management holds the throttle a little open and fires late, so
 *  that the charge burns in the exhaust manifold and keeps the turbine turning; the boost is there when the driver
 *  comes back to the throttle. `hold`: the boost it keeps, of the full boost at these revs. `open`: of the engine's
 *  braking, the share that goes at full boost, as the throttle held open takes away the pumping that brakes the car.
 *  Both chosen: no figure was looked up. What it costs a real engine (the heat in the manifold and the turbine, the
 *  fuel) is not followed, as nothing here follows an exhaust's heat or the fuel; but as a real engine's management
 *  does, so that the manifold and the turbine do not burn, it holds the boost for `time` s at most once the throttle
 *  has gone under `arm`, and only after the throttle has been over `arm` (it arms it). `arm` as Haltech's default
 *  (50% of the throttle), `time` within what MaxxECU advises at most (3 to 5 s), both read on their help pages. */
export const ANTILAG = { hold: 0.85, open: 0.5, arm: 0.5, time: 3 } as const;
/** Where one wheel meets the ground, for the length of one substep. */
interface Contact { on: boolean; S: TyreGrip; mud: number; layer: Layer | undefined; heap: number; grip: number; soil: Soil | undefined; nx: number; ny: number; nz: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number; F: number; comp: number }

const SUB = 1 / 240;
export const AID_LOOK = 0.18, AID_KEYS = 0.85, AID_PAD = 0.4, FRONT_GRIP = 0.96;       // seconds the steering aid looks ahead
/** Of the slip angle at which the front tyres grip best, the share that the lock adds to what the corner needs. */
export const LOCK_SLIP = 0.62;
const MIN_SPEED_SCALE = 0.05;      // with next to no gravity nothing drives; the scale of the driver's speeds stops here, so that what divides by it stays finite
const LOCK_ACC = 10;       // m/s² sideways that full lock is sized for, under CALIBRATION_GRAVITY
const BRAKE_RELEASE = 0.2; // of the brake, what the aid leaves on a locking wheel, under the gravity that the vehicle's brakes are for
const AID_STRAIGHT = 0.1;  // of full steering, below which the brake aid lets the front wheels lock on loose ground
// Relaxation: a tyre's side force does not follow its slip at once. The tread in the contact patch is bent sideways as
// the wheel rolls, and builds the force over a rolling distance, the relaxation length, by which it reaches 63% of the
// force at a new slip. Measured lengths are of the order of the wheel's radius (Pacejka, Tyre and Vehicle Dynamics),
// 0.12 to 0.45 m; this takes the radius. In a substep in which the tyre rolls a share x of that length, the slip goes
// the share x / (1 + x/2) of the way to the ground's, which is 1 - e^-x to the third order in x (and needs no exp,
// which is not the same to the last bit in every browser). At low speed the slip is measured against 2.5 m/s and not
// the speed (vden), so that there the side force is a damper on the car's sideways motion, and lagged, it rings: with
// the tread building its force at 2.5 m/s at least, a car shoved sideways below 5 m/s changed the way it slid about
// three times as often as without the lag, and by more than twice as much. So below RELAX_FLOOR m/s (times the speed
// scale: that damper is stiffer under more gravity) the tread builds the force as fast as at that speed, within 0.03 s,
// and the car rocks about as it did.
const RELAX_FLOOR = 10;
/** A wheel that climbs out of a rut in a layer of loose stuff is out of it this near its top, m. */
const SINK_GONE = 1e-4;
/** The width of the body that each of its points stands for as it ploughs a layer of loose stuff, m: half a car's
 *  (chosen). */
const HULL_WIDTH = 0.8;
/** A point of the body that ploughs a layer is held by its strength in full from well over this speed, m/s, and not at
 *  rest, so that the snow or the gravel does not push a car that stands (chosen). */
const HULL_SNOW_SLOW = 0.1;
// The heap: a tyre that slides over loose ground pushes it up in front of itself (GroundZone.heap). The heap builds as
// the tyre's patch slides forward or sideways over the ground, and is left behind as the tread rolls on: of the patch's
// motion over the ground, sliding and rolling, take the share that slides; the heap comes to the fourth power of it,
// over HEAP_BUILD metres of that motion (chosen: a few tenths of a second under hard braking). So a locked wheel pushes
// a whole heap, and one that anti-lock brakes hold at the slip where it grips best (about a third of its motion) rolls
// over what it would push and builds 2% of one: anti-lock brakes keep a wedge from forming to any significant degree,
// which is why they stop longer on gravel. (With the square, they built 14%, and no heap gave the measured 27%.) The
// heap pushes against the slide, and fades in below HEAP_SLIP m/s of it, so that it stops a car smoothly.
const HEAP_BUILD = 1, HEAP_SLIP = 0.5;
// The body's spin: of the square of its angular momentum, the share that a substep along a straight line may add to it
// before the substep is taken at the midpoint (see "integrate"). Chosen: the reference reaches 7.9e-5, on the ground; the
// accuracy test's 0.2% in half a second is about 3e-5 a substep.
const SPIN_GAIN = 1e-4;
// Where a wheel meets the ground: the first point, going down the line along the car's up axis from the wheel's top to
// the end of its reach, where the line comes into the ground as the wheel feels it (feltAt: the ruts, the bumps, and
// how far the wheel has sunk). It is found by the secant from the wheel's top, to MEET_TOL along the line, and between
// a point above the ground and one in it where the ground has a kink or a step (meetGround; docs/notes/driving.md,
// "Where a wheel meets the ground"). It was found from two reads of the ground once, which was off by κ² of the depth,
// κ being the ground's slope along the way the car leans times the tangent of the lean, and far off where κ nears 1.
const MEET_TOL = 1e-6;
// The line comes into the ground once only, where the ground along the way the car leans is less steep than the line
// is upright: where uy > steep · lean (lean being the line's sideways share, hypot(ux, uz)). There the meeting found
// is the first. Where the car leans further, the line is stepped down by no more than the ground can rise to meet it:
// from a point `f` above the ground, the ground is not met within f / (uy + steep · lean). `steep` is the stage's
// steepest: its land grid's (Grid.steep, the steepest cell), but no less than ROAD_STEEP for the road's own ground,
// and BUMPS_STEEP more for the bumps and ruts. ROAD_STEEP is chosen: sampled 1 cm apart within 25 m of the road on
// every course on every world, the road's ground rose at most 2.44 (COL DESCENT); the land grid at most 4.35
// (SWITCHBACKS). BUMPS_STEEP is chosen too: the bumps (noise2, at most 0.065 m high and 3.4 per metre) rise at most
// 0.22, and ruts of 0.04 m 0.25. Where the ground is steeper than that, or steps (where the road's samples meet on the
// inside of a corner, by up to 66 mm), the meeting found can be a later one.
const ROAD_STEEP = 3.5, BUMPS_STEEP = 0.5;
// The steps down a leaning line are no shorter than MIN_STEP, so that where the line goes into the ground and out again
// within a step it can be passed: it went into it by no more than (uy + steep · lean) · MIN_STEP / 2, the most that
// the ground can rise to meet it there (a few millimetres). Chosen: in all the races on Earth, a line went into the
// ground and out again within its reach, at 5 mm apart, once in 19 million wheels' substeps, with the car leant 45
// to 60°.
const MIN_STEP = 0.002;
// No more reads than this for a wheel: the steps down the reach and the halving after them (it has not been reached).
const MEET_READS = 400;

function torqueAt(sp: CombustionVehicle, rpm: number): number {
  const T = sp.torque;
  if (rpm <= T[0]![0]) return T[0]![1];
  for (let i = 1; i < T.length; i++) if (rpm <= T[i]![0]) { const a = T[i - 1]!, b = T[i]!; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]); }
  return 100;
}

export function makeCar(st: Stage, vehicle: Vehicle, env: Environment): Car {
  const sp = vehicle, su = sp.setups[st.def.surface], L = sp.a + sp.b;
  // suspension: the springs are as long as the setup made them, so that the car rests at its ride height under
  // the setup's gravity, and a fan car's with its fans pressing as they are set to (vehicle.ts: Fan). `built` is how
  // far they are pressed in there, `rest` how far they are pressed in here.
  const W0 = sp.mass * sp.setupGravity, W = sp.mass * env.gravity;
  const builtW = sp.fan ? W0 + sp.fan.force : W0, restW = sp.fan ? W + fanPress(sp.fan, env.airDensity) : W;
  const builtF = builtW * (sp.b / L) / 2 / su.kf, builtR = builtW * (sp.a / L) / 2 / su.kr;
  const restF = restW * (sp.b / L) / 2 / su.kf, restR = restW * (sp.a / L) / 2 / su.kr;
  const wet = wetShares(groundOf(st), env.conditions?.weather === 'rain');
  // a fan car's fans press it onto its tyres as a gravity does, whatever its speed (vehicle.ts: Fan): the speeds at
  // which it does what a car does on Earth, its lock and its brakes go by the gravity and the fans together
  const felt = sp.fan ? env.gravity + fanPress(sp.fan, env.airDensity) / sp.mass : env.gravity;
  const c: Car = {
    st, spec: sp, env, su, tyre: tyreOn(sp, st, wet), ground: groundOf(st), wet,
    speedScale: Math.max(Math.sqrt(felt / CALIBRATION_GRAVITY), MIN_SPEED_SCALE),
    brakeRelease: Math.min(1, BRAKE_RELEASE * (sp.fan ? felt / (sp.setupGravity + sp.fan.force / sp.mass) : env.gravity / sp.setupGravity)),
    breath: breath(sp, env.oxygen),
    lockAcc: LOCK_ACC * (felt / CALIBRATION_GRAVITY), rideH: su.cgH + (sp.b * (builtF - restF) + sp.a * (builtR - restR)) / L,
    pos: [0, 0, 0], q: [0, 0, 0, 1], vel: [0, 0, 0], w: [0, 0, 0],
    right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1],
    wheel: [] as unknown as Car['wheel'], hullHint: sp.hull.map(() => -1),
    steer: 0, steerAngle: 0, throttle: 0, brake: 0, handbrake: false, aid: 0, airDown: 0, wingDown: 0, floorDown: 0, fanDown: 0, airDrag: 0, clock: 0, wind: null, gust: [0, 0, 0], airSide: 0, side: { area: 0, length: 0, y: 0 }, absOn: false, tcOn: false,
    fanSet: 1, fanSpin: sp.fan ? fanSpinOf(sp.fan, env.airDensity, fanPress(sp.fan, env.airDensity)) : 0, fanPress: sp.fan ? fanPress(sp.fan, env.airDensity) : 0,
    fanLeak: 1, fanGauge: sp.fan ? fanPress(sp.fan, env.airDensity) : 0,
    gear: 1, shiftT: 0, rpm: idleOf(sp), boost: 0, hold: false, lagT: ANTILAG.time,
    damage: 0, pull: 0, parts: wholeParts(),
    s: 0, d: 0, hint: -1, zone: 0, speed: 0, speedF: 0, slide: 0, spin: 0, air: 0, onGround: 4, bodyOnGround: 0, bodyInSnow: 0,
    motorTemp: [env.temperature, env.temperature],
    panel: sp.powertrain === 'electric' && sp.skyPanel ? [sp.skyPanel.front, sp.skyPanel.rear] : [0, 0], panelIn: skyIn(env),
    charge: sp.powertrain === 'electric' && sp.battery ? sp.battery.start * sp.battery.capacity : 0,
    packTemp: sp.powertrain === 'electric' && sp.battery?.heat ? packStart(sp.battery.heat, env.temperature) : env.temperature,
    tyreWindow: tyresOf(sp, env).warms ? sp.tyreHeat?.window[sp.fitted ?? st.def.surface] : undefined, tyreBase: env.temperature,
    wearLost: sp.wear ? sp.wear.lost[sp.fitted ?? st.def.surface] : 0, wearLife: sp.wear ? sp.wear.life * tyresOf(sp, env).life : Infinity,
    events: [], broken: new Set(),
  };
  for (let i = 0; i < 4; i++) {
    const front = i < 2, cs = front ? builtF : builtR, rest = front ? restF : restR;
    c.wheel.push({
      lx: (i & 1 ? 1 : -1) * sp.track, lz: front ? -sp.a : sp.b, front,
      k: front ? su.kf : su.kr, free: sp.top + su.cgH - sp.R + cs, cmax: cs + su.bump, rest,
      omega: 0, angle: 0, comp: rest, load: 0, contact: false, hint: -1, zone: 0, slip: 0, slipX: 0, slipY: 0, lagY: 0, heap: 0, sink: 0,
      nx: 0, ny: 1, nz: 0, rx: 0, ry: 0, rz: 0, fz: 0, cpx: 0, cpy: 0, cpz: 0,
      brakeTemp: env.temperature, tyreTemp: env.temperature, fLong: 0, fSide: 0, fMax: 0, into: 0,
    });
  }
  if (sp.cdA > 0) {
    const y = sp.hull.map(p => p[1]), z = sp.hull.map(p => p[2]), top = Math.max(...y), length = Math.max(...z) - Math.min(...z);
    c.side = { area: SIDE_AIR.area * length * (top + c.rideH), length, y: (top - c.rideH) / 2 };
  }
  return c;
}

/** The reads of the ground under each of a fan car's skirts, from its front end to its back. Chosen: 0.44 m apart along
 *  3.5 m, three or so to each of the bumps of the ground as a wheel feels it, which are some 1.25 m across (feltAt). */
const SKIRT_READS = 9;
/** The most a skirt's gap is taken to be, m: where the ground under it is not there, or the car is on its side or its
 *  roof and its floor faces no ground. Chosen: on Earth the fans press with some 0.3 N there (vehicle.ts: fanSealed). */
export const SKIRT_OPEN = 10;
/** The time in which the gauge of the pressure under a fan car's floor has 1/e of the way to it left, s: what the HUD
 *  shows of the fans' force (Car: fanGauge), as the Brabham BT46B's drivers had a gauge of its suction (F1 Racing, read
 *  in a search's summary on 2026-12-18). Chosen, so that the figure can be read over rough ground. */
export const FAN_GAUGE = 0.25;
const _bottom = new Float64Array(12);
/** How much a fan car's skirts leak, as a share of their leak over level ground (vehicle.ts: Fan, fanSealed); since
 *  2026-12-18, as the user asked ("simulate the decrease suction force if underside of car leaves the track"). The
 *  skirts are linked to the wheels, as the Chaparral 2J's were (hung from levers and tied to its suspension by cables,
 *  to hold about an inch off the ground whatever the car did: its Wikipedia page and others, read in a search's summary
 *  on 2026-12-18): each side's runs straight along the line through the bottoms of that side's wheels, where they meet
 *  the ground or, off it, at the end of their travel, centred on the centre of mass and the wheels' track (chosen), and
 *  holds its gap over that line. Where the ground as the wheels feel it (feltAt) stands above the line, the skirt rides
 *  over it and seals; since a later change the same day ("add flexible skirts"), its edge gives, and follows the ground
 *  down to `reach` below the line and seals there too (vehicle.ts: SKIRT_REACH); where the ground falls further, the
 *  air comes in through its gap and the rest of the depth: a wheel off the ground by more lifts its end, a deep hollow,
 *  the ground falling away past a crest and a jump open it. It follows at once: how fast a skirt can drop, which its
 *  mass and springs would say, is not known here. As the 2J's, it does not move with the body on its springs. Read at
 *  SKIRT_READS points along each side, the reach taken at each, and summed as a trapezoid; 1 exactly where the ground
 *  is nowhere further below the lines than the reach. Since later that day a skirt is torn away with its side, or with
 *  the underside (Damage by face): along the share of it that is gone, the air comes in under the body's lowest edge. */
function skirtLeak(c: Car, rx: number, ry: number, rz: number, ux: number, uy: number, uz: number, fx: number, fy: number, fz: number): number {
  const sp = c.spec, fan = sp.fan!, P = c.pos, wh = c.wheel;
  if (uy <= 0.25) return SKIRT_OPEN / fan.gap;      // as far over as the wheels meet no ground (carSub's pass 1)
  for (let i = 0; i < 4; i++) {
    const w = wh[i]!, ct = _ct[i]!, b = 3 * i;
    if (ct.on) { _bottom[b] = P[0] + ct.px; _bottom[b + 1] = P[1] + ct.py; _bottom[b + 2] = P[2] + ct.pz; continue; }
    const down = sp.top - (w.free + sp.R - FLAT_DROP * c.parts.flat[i]!);
    _bottom[b] = P[0] + rx * w.lx + ux * down - fx * w.lz; _bottom[b + 1] = P[1] + ry * w.lx + uy * down - fy * w.lz; _bottom[b + 2] = P[2] + rz * w.lx + uz * down - fz * w.lz;
  }
  let deep = 0;
  const pf = c.parts.faces;
  for (let i = 0; i < 2; i++) {
    const j = Math.sign(wh[2]!.lx) === Math.sign(wh[i]!.lx) ? 2 : 3, wf = wh[i]!, wr = wh[j]!, f = 3 * i, r = 3 * j;
    // the share of this side's skirt that is torn away (Damage by face): by a blow on this side or from below; there
    // the air comes in under the body's lowest edge, at its height at rest, or where the ground is further, by that
    const face = pf[wf.lx < 0 ? 2 : 3], torn = face || pf[4] ? 1 - (1 - faceLoss(face)) * (1 - faceLoss(pf[4])) : 0;
    const edge = torn ? Math.min(SKIRT_OPEN, c.rideH + Math.min(...sp.hull.map(p => p[1]))) - fan.gap : 0;
    for (let k = 0; k < SKIRT_READS; k++) {
      // along the line from the front wheel's bottom (at its lz) to the back one's, the body's z growing backwards
      const z = fan.skirt * (k / (SKIRT_READS - 1) - 0.5), t = (z - wf.lz) / (wr.lz - wf.lz);
      const x = _bottom[f]! + t * (_bottom[r]! - _bottom[f]!), y = _bottom[f + 1]! + t * (_bottom[r + 1]! - _bottom[f + 1]!), zz = _bottom[f + 2]! + t * (_bottom[r + 2]! - _bottom[f + 2]!);
      const felt = feltAt(c, x, zz, t < 0.5 ? wf.hint : wr.hint, 0), held = felt === felt ? Math.min(SKIRT_OPEN - fan.gap, Math.max(0, y - felt - fan.reach)) : SKIRT_OPEN - fan.gap;
      const below = torn ? (1 - torn) * held + torn * Math.max(held, edge) : held;
      deep += k === 0 || k === SKIRT_READS - 1 ? below / 2 : below;
    }
  }
  return 1 + deep / (2 * (SKIRT_READS - 1) * fan.gap);
}
/** Where the fans of a fan car aim to turn at their setting, as a share of their full speed (vehicle.ts: fanSpinOf). */
function fanAim(c: Car): number {
  const fan = c.spec.fan!, rho = c.env.airDensity, full = fanPress(fan, rho);
  return fanSpinOf(fan, rho, c.fanSet === 1 ? full : full * c.fanSet);
}
/** How fast a fan car's fans turn at all of their force in its air, as a share of their full speed. */
function fanFull(c: Car): number { const fan = c.spec.fan!, rho = c.env.airDensity; return fanSpinOf(fan, rho, fanPress(fan, rho)); }
/** What a fan car's fans press with at the speed they turn now, N, with every wheel on the ground: at their aim, their
 *  setting's share of what they press with in this air (fanPress), and else as the square of their speed (the
 *  pressure a fan makes goes as ρ n²). */
function fanNow(c: Car): number {
  const fan = c.spec.fan!, rho = c.env.airDensity, full = fanPress(fan, rho), want = c.fanSet === 1 ? full : full * c.fanSet, aim = fanSpinOf(fan, rho, want);
  return aim > 0 ? want * (c.fanSpin / aim) ** 2 : fan.most * c.fanSpin * c.fanSpin * (rho / fan.air);
}
/** A fan car with its fans pressing with `press` N: what makeCar makes of the gravity and the fans together, made
 *  again for that press, as for a car under the gravity g + press / m. The speeds at which it does what a car does on
 *  Earth, its lock and the share of the brake that the anti-lock keeps; and its springs pressed in by its weight and
 *  the fans, so that it rests higher with them off (its ride height, and each wheel's rest, where a reset puts it). At
 *  the fans' full force, makeCar's own numbers (test/fan.test.ts). */
function fanTrim(c: Car, press: number): void {
  const sp = c.spec, fan = sp.fan!, su = c.su, env = c.env, L = sp.a + sp.b;
  const W0 = sp.mass * sp.setupGravity, W = sp.mass * env.gravity;
  const builtW = W0 + fan.force, restW = W + press;
  const builtF = builtW * (sp.b / L) / 2 / su.kf, builtR = builtW * (sp.a / L) / 2 / su.kr;
  const restF = restW * (sp.b / L) / 2 / su.kf, restR = restW * (sp.a / L) / 2 / su.kr;
  const felt = env.gravity + press / sp.mass;
  c.speedScale = Math.max(Math.sqrt(felt / CALIBRATION_GRAVITY), MIN_SPEED_SCALE);
  c.brakeRelease = Math.min(1, BRAKE_RELEASE * (felt / (sp.setupGravity + fan.force / sp.mass)));
  c.lockAcc = LOCK_ACC * (felt / CALIBRATION_GRAVITY);
  c.rideH = su.cgH + (sp.b * (builtF - restF) + sp.a * (builtR - restR)) / L;
  for (const w of c.wheel) w.rest = w.front ? restF : restR;
}
/** The driver's button for a fan car's fans: all of their force, off, half of it, and all again (FAN_LEVELS). The
 *  fans come to the speed of the setting in FAN_SPOOL. Nothing for a car with no fans. */
export function carFans(c: Car): boolean {
  if (!c.spec.fan) return false;
  const all = FAN_LEVELS[FAN_LEVELS.length - 1]!, i = FAN_LEVELS.indexOf(c.fanSet);
  c.fanSet = c.fanSet === all ? FAN_LEVELS[0]! : FAN_LEVELS[i + 1] ?? all;
  return true;
}
/** For the tests: the fans of a fan car set at `level` and turning at its speed already, as makeCar has them at 1. */
export function setFans(c: Car, level: number): void {
  if (!c.spec.fan) return;
  c.fanSet = level; c.fanSpin = fanAim(c); c.fanPress = fanNow(c); fanTrim(c, c.fanPress);
}

const _g = {} as Ground, _g2 = {} as Ground;
const _under = {} as Underfoot;
let _uf: Underfoot | null = null;      // what is underfoot where feltAt read last, on a road with a surface map
let _felt = 0;                         // how far above the ground the line is where meetGround stopped (in it: ≤ 0)
/** The height of the ground as a wheel feels it at (x, z): the ground, less a rut's dip, with the bumps of what lies
 *  there, less how far the wheel has sunk into it. It leaves the ground read there in _g, and what is underfoot in _uf. */
function feltAt(c: Car, x: number, z: number, hint: number, sink: number): number {
  const st = c.st, zone = groundAt(st, x, z, hint, _g).zone, ground = c.ground[zone]!;
  // where the road's surface changes along it and across it, what is underfoot here (stage.ts: underfoot)
  _uf = st.patch && _g.i >= 0 ? underfoot(st.patch, _g.i, _g.t, _g.d, zone, c.tyre.grip[zone]!.mu, c.tyre.grip[1].mu, _under, c.wet[zone]) : null;
  return (_uf ? _g.h - _uf.dip + (ground.rough + _uf.rough) * noise2(x * 0.8, z * 0.8, 9) : _g.h + ground.rough * noise2(x * 0.8, z * 0.8, 9)) - sink;
}
/** How far down the line along the car's up axis (ux, uy, uz) from a wheel's top at (wx, wy, wz) the line first comes
 *  into the ground as the wheel feels it (feltAt, `sink` below the ground), from `from`, where it is `above` over it
 *  (> 0), to `reach`: Infinity if it does not, or if the ground is not there. It leaves the ground read where it
 *  stops (_g, _uf, _felt). `lean` is hypot(ux, uz), and `steep` the steepest the ground gets (see MEET_TOL). */
function meetGround(c: Car, wx: number, wy: number, wz: number, ux: number, uy: number, uz: number, lean: number, steep: number,
  reach: number, hint: number, sink: number, from: number, above: number): number {
  // how fast the line can come down to the ground, per metre along it, at most and (where it meets it once) at least
  const once = uy > steep * lean, rise = uy + steep * lean, fall = uy - steep * lean;
  let a = from, fa = above, b = Infinity, fb = 0, side = 0, p = from, fp = above;
  // the first guess: where the line comes down to the ground as if it were level; leaning, a step it cannot pass
  let t = once ? from + above / uy : from + Math.max(above / rise, MIN_STEP);
  for (let n = 0; n < MEET_READS; n++) {
    if (b === Infinity && t > reach) t = reach;
    const f = wy - uy * t - feltAt(c, wx - ux * t, wz - uz * t, hint, sink);
    if (f !== f) return Infinity;
    _felt = f;
    if (f === 0) return t;      // on it exactly, as a wheel upright over level ground is at the first guess
    // a point in the ground and one above it; where the same one moves twice, the other counts for half (Illinois)
    if (f <= 0) { if (b !== Infinity && side < 0) fa /= 2; b = t; fb = f; side = -1; }
    else { if (b !== Infinity && side > 0) fb /= 2; a = t; fa = f; side = 1; }
    let next: number;
    if (b === Infinity) {
      if (t >= reach) return Infinity;      // the end of the reach is above the ground
      // the secant, but no steeper nor flatter than the ground lets the line come down to it (across a step it would
      // be, and stop short); leaning, a step it cannot pass
      if (once) next = t - f / Math.max(-rise, Math.min((f - fp) / (t - p), -fall));
      else next = t + Math.max(f / rise, MIN_STEP);
    } else {
      if (b - a <= MEET_TOL) break;
      next = (a * fb - b * fa) / (fb - fa);
      if (Math.abs(next - t) <= MEET_TOL) return t;
      if (!(next > a && next < b)) next = (a + b) / 2;
    }
    if (Math.abs(next - t) <= MEET_TOL) return t;
    p = t; fp = f; t = next;
  }
  if (b === Infinity) return Infinity;
  if (t !== b) _felt = wy - uy * b - feltAt(c, wx - ux * b, wz - uz * b, hint, sink);      // where it is in the ground
  return b;
}
function groundNormal(st: Stage, x: number, z: number, hint: number, h0: number): Vec3 {
  const e = 0.4, hx = groundAt(st, x + e, z, hint, _g2).h, hz = groundAt(st, x, z + e, hint, _g2).h;
  if (hx !== hx || hz !== hz) return [0, 1, 0];
  return vnorm([(h0 - hx) / e, 1, (h0 - hz) / e]);
}

// Put the car on the road at station s, d metres right of the centre, standing still. What it has used and suffered
// stays as it was (the heat, the charge, the damage and the parts: a reset costs time, and mends nothing), but a number
// that is not finite is no state of the car's, and one that stayed would make the car wrong again in its first step
// and after every reset (a car whose spin had overflowed was put back 167,580 times in one race). Every such number,
// wherever it is in the car, is put back as the car was made; a finite one is left as it is.
export function placeCar(c: Car, s: number, d: number): void {
  const st = c.st, q = roadAt(st, s), x = q.x - q.tz * (d || 0), z = q.z + q.tx * (d || 0);
  const h = groundAt(st, x, z, q.i, _g).h, n = groundNormal(st, x, z, q.i, h);
  c.pos = [x + n[0] * c.rideH, h + n[1] * c.rideH + 0.02, z + n[2] * c.rideH];
  c.q = qFromHeading(Math.atan2(q.tx, -q.tz), n);
  c.vel = [0, 0, 0]; c.w = [0, 0, 0];
  for (const w of c.wheel) { w.omega = 0; w.hint = q.i; w.comp = w.rest; w.lagY = 0; w.heap = 0; w.sink = 0; }
  c.hullHint.fill(q.i); c.hint = q.i; c.s = s; c.d = d || 0;
  c.gear = 1; c.shiftT = 0; c.rpm = idleOf(c.spec); c.boost = 0; c.lagT = ANTILAG.time; c.steer = 0; c.steerAngle = 0; c.aid = 0; c.air = 0; c.absOn = false; c.tcOn = false;
  carBasis(c);
  mend(c, makeCar(st, c.spec, c.env));
}
/** What a car carried into another (carryCar) keeps of what has happened to it. `parts`: its damage and its broken
 *  parts, its treads' wear and its battery's charge, as the same car does when it is set up again or taken to another
 *  world. `heat`: its brakes', tyres', motors' and pack's heat, as the same car does on the same world. What is not
 *  kept is as `makeCar` made it. */
export interface Kept { parts: boolean; heat: boolean }
/** Carries a moving car into `to`, a car that another vehicle, setup or world was built for on the same road (the lab
 *  as a game mode, AM of docs/PLAN.md): its place and attitude, its velocities, where it is along the road, what the
 *  driver does, the boost and the anti-lag's state between engines, and each wheel turning at the same speed over the ground, its
 *  spring as far from where it rests and its tyre as it slips. Its centre of mass rides at the new car's height: the
 *  car moves along its up by the difference. An engine keeps its gear and revs where the gearbox and the wheels are the
 *  same; else it is in the gear the automatic gearbox would choose at that speed (the lowest whose revs are under its
 *  shift up), at the revs the wheels give it. The fences' posts broken on the road stay broken. A car carried into a
 *  car of its own vehicle and world, keeping all, is the same car to the last bit (test/carry.test.ts). */
export function carryCar(from: Car, to: Car, keep: Kept): void {
  // a fan car's fans keep their setting, and turn at the same share of their speed at full force, which in other air
  // or with another force is another speed; the car is made for what they press with (fanTrim)
  if (from.spec.fan && to.spec.fan) {
    const fullFrom = fanFull(from), fullTo = fanFull(to);
    to.fanSet = from.fanSet; to.fanSpin = fullFrom > 0 ? from.fanSpin / fullFrom * fullTo : 0; to.fanPress = fanNow(to); fanTrim(to, to.fanPress);
  }
  const dh = to.rideH - from.rideH, u = from.up, a = from.spec, b = to.spec;
  to.pos = dh === 0 ? [...from.pos] : [from.pos[0] + u[0] * dh, from.pos[1] + u[1] * dh, from.pos[2] + u[2] * dh];
  to.q = [...from.q]; to.vel = [...from.vel]; to.w = [...from.w]; to.right = [...from.right]; to.up = [...from.up]; to.fwd = [...from.fwd];
  if (b.hull.length === a.hull.length) to.hullHint = [...from.hullHint];
  to.steer = from.steer; to.steerAngle = from.steerAngle; to.throttle = from.throttle; to.brake = from.brake; to.handbrake = from.handbrake; to.aid = from.aid;
  to.clock = from.clock;
  to.airDown = from.airDown; to.wingDown = from.wingDown; to.floorDown = from.floorDown; to.fanDown = from.fanDown; to.airDrag = from.airDrag;
  to.fanLeak = from.fanLeak; to.fanGauge = from.fanGauge; to.absOn = from.absOn; to.tcOn = from.tcOn;
  to.s = from.s; to.d = from.d; to.hint = from.hint; to.zone = from.zone; to.speed = from.speed; to.speedF = from.speedF; to.slide = from.slide; to.spin = from.spin;
  to.air = from.air; to.onGround = from.onGround; to.bodyOnGround = from.bodyOnGround; to.bodyInSnow = from.bodyInSnow;
  to.hold = from.hold; to.lagT = from.lagT; to.boost = a.powertrain === 'combustion' && b.powertrain === 'combustion' ? from.boost : 0;
  const sameBox = a.powertrain === 'combustion' && b.powertrain === 'combustion' && a.R === b.R && a.final === b.final && a.idle === b.idle && a.redline === b.redline
    && a.gears.length === b.gears.length && a.gears.every((x, i) => x === b.gears[i]);
  if (sameBox || (a.powertrain === 'electric' && b.powertrain === 'electric')) { to.gear = from.gear; to.rpm = from.rpm; to.shiftT = from.shiftT; }
  else if (b.powertrain === 'combustion') {
    let g = 1;
    if (from.gear > 0) while (g < b.gears.length && groundRpm(to, b, g) > b.shiftUp) g++;
    to.gear = from.gear > 0 ? g : from.gear; to.rpm = from.gear > 0 ? clamp(groundRpm(to, b, g), b.idle, b.redline) : b.idle; to.shiftT = 0;
  } else { to.gear = clamp(from.gear, -1, 1); to.rpm = 0; to.shiftT = 0; }
  for (let i = 0; i < 4; i++) {
    const w = from.wheel[i]!, x = to.wheel[i]!;
    x.omega = a.R === b.R ? w.omega : w.omega * (a.R / b.R);
    x.comp = w.rest === x.rest ? w.comp : clamp(x.rest + (w.comp - w.rest), 0, x.cmax);
    x.angle = w.angle; x.load = w.load; x.contact = w.contact; x.hint = w.hint; x.zone = w.zone; x.slip = w.slip; x.slipX = w.slipX; x.slipY = w.slipY;
    x.lagY = w.lagY; x.heap = w.heap; x.sink = w.sink; x.nx = w.nx; x.ny = w.ny; x.nz = w.nz; x.rx = w.rx; x.ry = w.ry; x.rz = w.rz; x.fz = w.fz;
    x.cpx = w.cpx; x.cpy = w.cpy; x.cpz = w.cpz; x.fLong = w.fLong; x.fSide = w.fSide; x.fMax = w.fMax; x.into = w.into;
    if (keep.heat) { x.brakeTemp = w.brakeTemp; x.tyreTemp = w.tyreTemp; }
  }
  if (keep.parts) {
    to.damage = from.damage; to.pull = from.pull; to.parts = copyPartsOf(from.parts);
    // (into a pack of another size, as a car set up for another world has: as full as the one it came from)
    const was = a.powertrain === 'electric' ? a.battery : undefined;
    to.charge = b.powertrain !== 'electric' || !b.battery ? 0 : was && was.capacity !== b.battery.capacity ? from.charge / was.capacity * b.battery.capacity : Math.min(from.charge, b.battery.capacity);
  }
  if (keep.heat) { to.motorTemp = [...from.motorTemp]; to.packTemp = from.packTemp; }
  to.broken = new Set(from.broken); to.events = [];
}
/** A car's place on its road as a frame: the ground under it, its normal, and the turn that a car at rest there along
 *  the road has. */
function roadFrame(st: Stage, s: number, d: number): { x: number; z: number; h: number; n: Vec3; q: Quat; i: number } {
  const p = roadAt(st, s), x = p.x - p.tz * d, z = p.z + p.tx * d, h = groundAt(st, x, z, p.i, _g).h, n = groundNormal(st, x, z, p.i, h);
  return { x, z, h, n, q: qFromHeading(Math.atan2(p.tx, -p.tz), n), i: p.i };
}
/** How near the edge of the road past a portal a car comes out, m: its middle, so that it is on the road and between
 *  the portal's posts however wide the road before was. */
export const PORTAL_EDGE = 1;
/** Carries a moving car through a portal (game/portals.ts): from the line at `out` m along its road into `to`, a car made
 *  for another stage and another world, at the line at `into` m along that one. As carryCar does, and then everything
 *  that has a place or a direction is turned from the ground and the road's direction here to those there: it comes out
 *  as far past the line, as far to the side (but on the road), as high over the ground, at the same speed, slide, lean
 *  and spin. Its brakes', motors' and pack's heat come through with it, and its tyres' where both worlds' tyres are of one
 *  material (vehicle.ts: tyresOf); else it has the new world's tyres, at that world's temperature, worn as the old
 *  were. What lay under and in front of its tyres stays behind. */
export function throughPortal(from: Car, to: Car, out: number, into: number): void {
  carryCar(from, to, { parts: true, heat: false });
  const sameTyres = tyresOf(from.spec, from.env).id === tyresOf(to.spec, to.env).id;
  from.wheel.forEach((w, i) => { to.wheel[i]!.brakeTemp = w.brakeTemp; if (sameTyres) to.wheel[i]!.tyreTemp = w.tyreTemp; });
  to.motorTemp = [...from.motorTemp]; to.packTemp = from.packTemp;
  const s = into + (from.s - out), room = Math.max(0, roadAt(to.st, s).hw - PORTAL_EDGE), d = clamp(from.d, -room, room);
  const a = roadFrame(from.st, from.s, from.d), b = roadFrame(to.st, s, d);
  // a direction here as the same one there: turned back by the one frame and on by the other
  const back: Quat = [-a.q[0], -a.q[1], -a.q[2], a.q[3]], turn = qMul(b.q, back), dir = (v: Vec3): Vec3 => qTurn(turn, v);
  const high = (from.pos[1] - a.h) * a.n[1] + to.rideH - from.rideH, was: Vec3 = [...to.pos];
  to.pos = [b.x + b.n[0] * high, b.h + b.n[1] * high, b.z + b.n[2] * high];
  to.q = qNorm(qMul(turn, to.q)); to.vel = dir(to.vel); to.w = dir(to.w); carBasis(to);
  to.s = s; to.d = d; to.hint = b.i; to.zone = 0; to.hullHint.fill(b.i); to.broken = new Set();
  for (const w of to.wheel) {
    [w.nx, w.ny, w.nz] = dir([w.nx, w.ny, w.nz]); [w.rx, w.ry, w.rz] = dir([w.rx, w.ry, w.rz]);
    const cp = dir([w.cpx - was[0], w.cpy - was[1], w.cpz - was[2]]);
    w.cpx = to.pos[0] + cp[0]; w.cpy = to.pos[1] + cp[1]; w.cpz = to.pos[2] + cp[2];
    w.hint = b.i; w.zone = 0; w.heap = 0; w.sink = 0;
  }
}
/** A copy of a car's parts, to keep apart from the car's own. */
const copyPartsOf = (p: Parts): Parts => ({ ...p, flat: [...p.flat], damper: [...p.damper], rearToe: [...p.rearToe], tread: [...p.tread], faces: [...p.faces] });
/** Puts back, from `made`, every number of `o` that is not finite, and in the arrays and objects of `o` the same; those
 *  that `made` shares with it (the stage, the vehicle, the world) are not the car's own, and are left. */
function mend(o: object, made: object): void {
  const to = o as Record<string, unknown>;
  for (const [k, m] of Object.entries(made)) {
    const v = to[k];
    if (typeof m === 'number') { if (typeof v === 'number' && !Number.isFinite(v)) to[k] = m; }
    else if (m !== v && typeof m === 'object' && m !== null && typeof v === 'object' && v !== null) mend(v, m);
  }
}
function carBasis(c: Car): void {
  const q = c.q, x = q[0], y = q[1], z = q[2], w = q[3];
  c.right[0] = 1 - 2 * (y * y + z * z); c.right[1] = 2 * (x * y + w * z); c.right[2] = 2 * (x * z - w * y);
  c.up[0] = 2 * (x * y - w * z); c.up[1] = 1 - 2 * (x * x + z * z); c.up[2] = 2 * (y * z + w * x);
  c.fwd[0] = -2 * (x * z + w * y); c.fwd[1] = -2 * (y * z - w * x); c.fwd[2] = -(1 - 2 * (x * x + y * y));
}

/** The revs of a motor at rest: an engine idles, an electric motor stands. */
const idleOf = (sp: Vehicle): number => sp.powertrain === 'combustion' ? sp.idle : 0;

/** Whether the vehicle's engine runs in this environment: an engine that burns its fuel in the oxygen of the air must
 *  get enough of it to turn itself at idle. An electric car always runs. */
export function engineRuns(vehicle: Vehicle, env: Environment): boolean {
  if (vehicle.powertrain === 'electric') return true;
  return breath(vehicle, env.oxygen) * torqueAt(vehicle, vehicle.idle) * 0.9 > vehicle.engineBrake + vehicle.idle * vehicle.engineBrakeRpm;
}

/** The revs the engine would have in a gear if the wheels turned with the ground, at the car's speed over it. */
const groundRpm = (c: Car, cv: CombustionVehicle, gear: number): number => c.speedF / cv.R * cv.gears[gear - 1]! * cv.final * 60 / TAU;
/** The automatic gearbox goes by the speed over the ground as well as by the revs, as a driver does. It shifts up
 *  only where that speed puts the next gear this far above the revs at which it would shift down, so wheelspin cannot
 *  shift it up and it cannot hunt between two gears; and it shifts down only where that speed keeps the lower gear
 *  below the revs it shifts down to, so locked wheels cannot walk it down to first at speed. */
const UPSHIFT_MARGIN = 1.1;

/** The gear that a shift from `gear` the way `dir` says goes to, past the gears that are lost: `gear` if there is none. */
export function nextGear(c: Car, gear: number, dir: number): number {
  const top = c.spec.powertrain === 'combustion' ? c.spec.gears.length : 1;      // an electric car has one gear forward
  for (let g = gear + dir; g >= -1 && g <= top; g += dir) if (g < 1 || !(c.parts.lost & (1 << (g - 1)))) return g;
  return gear;
}
export function carShift(c: Car, dir: number): boolean {
  if (c.shiftT > 0) return false;
  const g = c.parts.lost ? nextGear(c, c.gear, dir) : clamp(c.gear + dir, -1, c.spec.powertrain === 'combustion' ? c.spec.gears.length : 1);      // an electric car has one gear forward
  if (g === c.gear) return false;
  c.gear = g; c.shiftT = g <= 0 || (g === 1 && dir > 0) ? 0.3 : 0.14;
  c.events.push({ type: 'shift' });
  return true;
}

// How far the wheels turn at full input: what the corner needs at this speed, plus most of the slip angle
// at which the front tyres grip best on the stage's road.
/** The car's tyres on a stage: those for its surface. Off the road the ground, not the tyre, sets the grip (every
 *  tyre grips the same on grass, and on deep snow), so where the land's loose ground is snow, off a sealed road the
 *  tyres grip as on a snow course's verge and ground (groundOf in stage.ts). In the rain each zone grips its wet share
 *  of that (`wet`); dry, the tyre is the vehicle's own. */
function tyreOn(sp: Vehicle, st: Stage, wet: readonly (number | undefined)[]): Tyre {
  // tyres made for another surface than the road's grip it as that surface's own do, less a tenth (Vehicle.fitted)
  const fitted = sp.fitted ?? st.def.surface;
  let t = sp.tyres[st.def.surface];
  if (fitted !== st.def.surface) t = { ...t, grip: [{ ...t.grip[0], mu: t.grip[0].mu * OTHER_SURFACE }, t.grip[1], t.grip[2]] };
  if (st.land.looseSnow && st.def.surface !== 'snow') { const snow = sp.tyres.snow.grip; t = { ...t, grip: [t.grip[0], snow[1], snow[2]] }; }
  const change = st.parts?.change;
  if (change) { const o = sp.tyres[change.surface].grip[0]; t = { ...t, grip: [t.grip[0], t.grip[1], t.grip[2], change.surface === fitted ? o : { ...o, mu: o.mu * OTHER_SURFACE }] }; }
  if (softZones(st)) t = { ...t, grip: [t.grip[0], t.grip[1], t.grip[2], t.grip[3], t.grip[2], t.grip[2]] };
  if (wet.every(x => x === undefined || x === 1)) return t;
  const g = t.grip, m = (k: number, x: TyreGrip): TyreGrip => ({ ...x, mu: x.mu * wet[k]! });
  return { ...t, grip: g.length > 3 ? [m(0, g[0]), m(1, g[1]), m(2, g[2]), ...g.slice(3).map((x, k) => x && m(k + 3, x))] as Zoned<TyreGrip> : [m(0, g[0]), m(1, g[1]), m(2, g[2])] };
}
/** How the tyres grip the road under the car: the stage's own road, or past a change of surface the other road. */
const roadGrip = (c: Car): TyreGrip => { const ch = c.st.parts?.change; return ch && c.s >= ch.s ? c.tyre.grip[3]! : c.tyre.grip[0]; };
export function steerLock(c: Car, v: number): number { const sp = c.spec; return Math.min(sp.maxLock, Math.atan((sp.a + sp.b) * c.lockAcc / Math.max(v * v, 1)) + LOCK_SLIP * Math.atan(roadGrip(c).tanAp)); }

/** Whether any part is not as new (the tyres' tread aside, which wears as they are driven). */
export function hurtParts(p: Parts): boolean {
  return p.radiator !== 0 || p.coolant !== 1 || p.gearbox !== 0 || p.lost !== 0 || p.flat.some(x => x !== 0) || p.damper.some(x => x !== 0) || p.rearToe.some(x => x !== 0);
}

// One frame of driving. inp: steer -1..1, throttle 0..1, brake 0..1, handbrake, analog. opt: aids, auto.
export function carStep(c: Car, inp: Input, dt: number, opt: Options): void {
  let thr = inp.throttle, brk = inp.brake;
  const vf = c.speedF, sp = c.spec, k = c.speedScale;      // k: the speeds below were chosen on Earth
  if (opt.auto && !c.hold) {
    if (c.gear === -1) { const t = thr; thr = brk; brk = t; if (inp.throttle > 0.3 && vf > -1.5) { c.gear = 1; c.shiftT = 0.25; thr = 0; } }
    else if (c.gear === 0) c.gear = 1;
    else if (c.shiftT <= 0) {
      const cv = sp.powertrain === 'combustion' ? sp : null;      // an electric car has one gear forward
      // the next gear up and down, past those that are lost
      const up = cv && c.parts.lost ? nextGear(c, c.gear, 1) : c.gear + 1, down = cv && c.parts.lost ? nextGear(c, c.gear, -1) : c.gear - 1;
      if (cv && c.rpm > cv.shiftUp && c.gear < cv.gears.length && up > c.gear && thr > 0.2 && c.onGround >= 2 && groundRpm(c, cv, up) > cv.shiftDown * UPSHIFT_MARGIN) carShift(c, 1);
      else if (cv && c.gear > 1 && down >= 1 && c.rpm < cv.shiftDown && c.rpm * cv.gears[down - 1]! / cv.gears[c.gear - 1]! < cv.shiftDownTo && groundRpm(c, cv, down) < cv.shiftDownTo) carShift(c, -1);
      else if (vf < 1.2 && c.speed < 1.5 && inp.brake > 0.5 && inp.throttle < 0.1) { c.gear = -1; c.shiftT = 0.25; brk = 0; }
    }
  }
  // pedals: a key is on or off, so the pedal moves over a short time
  const kThr = inp.analog ? 30 : thr > c.throttle ? 7 : 12, kBrk = inp.analog ? BRAKE_ON.pad : brk > c.brake ? BRAKE_ON.keys : 14;
  c.throttle += clamp(thr - c.throttle, -kThr * dt, kThr * dt);
  c.brake += clamp(brk - c.brake, -kBrk * dt, kBrk * dt);
  c.handbrake = !!inp.handbrake;
  c.clock += dt;
  feelWind(c, opt);
  // steering: less lock at speed; with aids, the wheels follow the slide a little, as a real wheel does when released
  const target = clamp(inp.steer, -1, 1), away = Math.abs(target) > Math.abs(c.steer) && target * c.steer >= 0;
  const rate = inp.analog ? 14 : away ? lerp(3.8, 1.8, clamp(c.speed / (40 * k), 0, 1)) : 5.5;
  c.steer += clamp(target - c.steer, -rate * dt, rate * dt);
  const lock = steerLock(c, vf);
  let ang = c.steer * lock;
  c.aid = 0;
  if (opt.aids && vf > 4 * k) {
    // beta: how far the front of the car is sliding sideways. Looking a moment ahead (the yaw rate) lets the
    // wheels come back to centre before the tail has swung through, so a slide does not turn into a tank-slapper.
    const yaw = vdot(c.w, c.up), vlat = vdot(c.vel, c.right) - sp.a * yaw;
    const aid = (inp.analog ? (opt.aid ?? AID_PAD) : (opt.aidKeys ?? AID_KEYS)) * (c.handbrake ? 0.35 : 1) * (Math.atan2(vlat, Math.max(vf, 3 * k)) + yaw * (AID_LOOK / k)) * smooth(4 * k, 11 * k, vf);      // the handbrake is for turning the car: the aid mostly lets it
    ang += aid; c.aid = aid;
  }
  c.steerAngle = clamp(ang + c.pull * smooth(2 * k, 12 * k, c.speed), -sp.maxLock, sp.maxLock);

  const n = Math.max(1, Math.round(dt / SUB)), h = dt / n;
  c.slide = 0; c.spin = 0;
  c.absOn = false; c.tcOn = false;
  for (const w of c.wheel) w.into = 0;
  for (let k = 0; k < n; k++) carSub(c, h, opt);
  c.slide /= n; c.spin /= n;
  if (opt.whole && (c.damage !== 0 || c.pull !== 0 || hurtParts(c.parts))) { c.damage = 0; c.pull = 0; c.parts = wholeParts(); }
  if (c.shiftT > 0) c.shiftT -= dt;

  // where on the stage are we
  projectStage(c.st, c.pos[0], c.pos[2], c.hint, _g);
  if (_g.i >= 0) { c.hint = _g.i; c.s = _g.s; c.d = _g.d; }
  c.speed = vlen(c.vel); c.speedF = vdot(c.vel, c.fwd);
  c.air = c.onGround === 0 ? c.air + dt : 0;
}

/** Sets the air's velocity where the car is, for a step: the stage's wind at the car's clock, at the height of its side over
 *  the ground, which in a jump is higher, where it blows harder. */
function feelWind(c: Car, opt: Options): void {
  if (!opt.wind || !(c.env.airDensity > 0)) { if (c.wind) { c.wind = null; c.gust = [0, 0, 0]; } return; }
  c.wind ??= windOf(c.st, c.env);
  windTime(c.wind, c.clock);
  const over = c.onGround ? 0 : Math.max(0, c.pos[1] - c.rideH - groundAt(c.st, c.pos[0], c.pos[2], c.hint, _g).h);
  windAt(c.wind, c.pos[0], c.pos[2], BODY_HIGH + (over || 0), c.gust);
}

const REDUCTION = 0.97;      // of a motor's torque, the share that its reduction gear passes on
const REGEN_FADE = 300;      // rpm of a motor below which it takes back less, and at rest nothing

/** The torque that a motor gives its axle, which turns at w rad/s: forward (dir 1), backward (-1) or not at all (0).
 *  Its torque up to its base speed, its power above it, nothing at its top speed; with the throttle closed it takes
 *  back what it can as a generator, against the way it turns. A hot motor gets the share `hot` of its current (see
 *  hotShare): a holed radiator makes it hot sooner. A battery low on charge gives it the share `give` of its current,
 *  and one nearly full takes back the share `take` (batteryGive, batteryTake). */
function motorTorque(m: Motor, w: number, dir: number, thr: number, hot: number, give: number, take: number): number {
  _shaft = 0;
  if (dir === 0) return 0;
  const wm = Math.abs(w * m.ratio), rpm = wm * 60 / TAU;
  const drive = thr * Math.min(m.torque, m.power / Math.max(wm, 1)) * clamp((m.maxRpm - rpm) / (0.02 * m.maxRpm), 0, 1) * hot * give;
  const regen = (1 - thr) * Math.min(m.regenTorque, m.regenPower / Math.max(wm, 1)) * Math.min(1, rpm / REGEN_FADE) * hot * take;
  const shaft = dir * drive - Math.sign(w) * regen;
  _shaft = shaft;
  return shaft * m.ratio * REDUCTION;
}
/** Of the throttle, the share that the inverters pass on to a motor whose wheels turn backwards at u m/s at the tread:
 *  all of it up to BACK_BAND short of `top`, none at `top`, as a motor fades at its top revs (motorTorque). With less
 *  throttle the motor brakes the wheels as it gives back, so the car is held to `top`. The band is chosen. */
const BACK_BAND = 0.04;
function backShare(top: number, u: number): number { return clamp((top - u) / (BACK_BAND * top), 0, 1); }
/** The torque on the shaft of the motor that motorTorque was last asked about, N m. */
let _shaft = 0;

/** The heat, J, that a motor turns its work into in dt seconds, as its shaft gives `shaft` N m at w rad/s of the axle:
 *  of the power drawn from the battery when it drives, and of the power taken from the wheels when it brakes, the
 *  share that its efficiency does not pass on. */
function motorLoss(m: Motor, shaft: number, w: number, dt: number): number {
  const p = shaft * w * m.ratio;
  return dt * (p > 0 ? p * (1 / m.efficiency - 1) : -p * (1 - m.efficiency));
}

/** Of its grip, the share that a tyre at temperature t has, for a compound made for air at `base` K (TyreWindow):
 *  exactly 1 between `warm` and `hot` above it. */
export function tyreShare(t: number, base: number, w: TyreWindow): number {
  const r = t - base;
  if (r < w.warm) return r <= 0 ? w.cold : w.cold + (1 - w.cold) * r / w.warm;
  return r <= w.hot ? 1 : r >= w.limit ? w.least : 1 - (1 - w.least) * (r - w.hot) / (w.limit - w.hot);
}

/** Of its current, the share that the battery lets a motor draw: all of it while it holds `low` of its capacity or
 *  more, and less in a straight line to none when it is empty (chosen: a battery's voltage falls as it empties, and its
 *  management keeps it from going flat). Exactly 1 where the car has no battery. */
export function batteryGive(c: Pick<Car, 'spec' | 'charge'>): number {
  const b = c.spec.powertrain === 'electric' ? c.spec.battery : undefined;
  if (!b) return 1;
  const low = b.low * b.capacity;
  return c.charge >= low ? 1 : Math.max(0, c.charge / low);
}
/** Of what the motors would take back, the share that the battery takes: all of it while it holds `high` of its
 *  capacity or less, and less in a straight line to none when it is full. Exactly 1 where the car has no battery. */
export function batteryTake(c: Pick<Car, 'spec' | 'charge'>): number {
  const b = c.spec.powertrain === 'electric' ? c.spec.battery : undefined;
  if (!b) return 1;
  const high = b.high * b.capacity;
  return c.charge <= high ? 1 : Math.max(0, (b.capacity - c.charge) / (b.capacity - high));
}

/** Of its current, the share that the pack gives a motor at the temperature it is at (packGives in vehicle.ts): cold
 *  cells give less, and ones too hot are held back. And of what the motors would take back, the share that it takes
 *  (packTakes). Exactly 1 where the pack's heat is not followed. */
export function packGive(c: Pick<Car, 'spec' | 'packTemp'>): number {
  const h = c.spec.powertrain === 'electric' ? c.spec.battery?.heat : undefined;
  return h ? packGives(h, c.packTemp) : 1;
}
export function packTake(c: Pick<Car, 'spec' | 'packTemp'>): number {
  const h = c.spec.powertrain === 'electric' ? c.spec.battery?.heat : undefined;
  return h ? packTakes(h, c.packTemp) : 1;
}

/** The energy, J, that a motor draws from its battery in dt seconds, as its shaft gives `shaft` N m at w rad/s of the
 *  axle: its work over its efficiency when it drives, and less its work times its efficiency, given back, when it brakes. */
function drawn(m: Motor, shaft: number, w: number, dt: number): number {
  const p = shaft * w * m.ratio;
  return dt * (p > 0 ? p / m.efficiency : p * m.efficiency);
}

/** What a part does at temperature t, as a share of what it does cold: all of it up to `hot`, then less in a straight
 *  line to `least` at `limit`, and that above it. Exactly 1 below `hot`, so that a cool part changes nothing. */
export function hotShare(t: number, th: Thermal): number {
  return t <= th.hot ? 1 : t >= th.limit ? th.least : 1 - (1 - th.least) * (t - th.hot) / (th.limit - th.hot);
}

// The air and the gravity that a part's cooling is given for (Thermal in vehicle.ts): air of 1.2 kg/m³ at 30 m/s, under 9.81 m/s².
const COOL_AIR = 1.2, COOL_SPEED = 30, COOL_GRAVITY = 9.81;
/** The motors' radiator has an electric fan, as a road car's has, and their coolant an electric pump: while a motor is
 *  warmer than RADIATOR_FAN_ON K and the car is slower than RADIATOR_FAN_AIR m/s, the fan blows the air through the
 *  radiator that the car's speed would at RADIATOR_FAN_AIR, so that a car that stands still cools through it, in what
 *  air there is. RADIATOR_FAN_AIR from Verus Engineering's note on radiator fans (read through a search's summary on
 *  2026-12-20): a car needs its fan up to about 20 to 30 mph, where the air of its speed takes over; 10 m/s is 22 mph.
 *  RADIATOR_FAN_ON chosen: 60 °C, about where a loop that cools motors is held. What the fan and the pump draw from the
 *  battery, some hundreds of watts in Earth's air (chosen, not looked up), is left out. */
export const RADIATOR_FAN_AIR = 10, RADIATOR_FAN_ON = 333;

/** The temperature of a part after dt seconds in which `heat` J went into it. `flow` is what the moving air does
 *  here, and `rise` what still air does, each as a share of what they do in the air that the part's numbers are given
 *  for; the rest is radiation to surroundings at the temperature of the world. */
function warm(t: number, heat: number, th: Pick<Thermal, 'cap' | 'hA' | 'still' | 'eA'>, flow: number, rise: number, env: Environment, dt: number): number {
  const ta = env.temperature;
  return t + (heat - dt * ((th.hA * flow + th.still * rise) * (t - ta) + th.eA * SIGMA * (t * t * t * t - ta * ta * ta * ta))) / th.cap;
}
/** What moving air does here, as a share of what it does in Earth's air at 30 m/s: forced convection goes with the
 *  density of the air times its speed, to the power 0.8. */
export const airFlow = (airDensity: number, speed: number): number => Math.pow(airDensity * speed / (COOL_AIR * COOL_SPEED), 0.8);
/** What still air does here, as a share of what it does in Earth's air and gravity: natural convection goes with the
 *  square root of the density and the fourth root of the gravity. */
export const airRise = (airDensity: number, gravity: number): number => Math.sqrt(airDensity / COOL_AIR) * Math.sqrt(Math.sqrt(Math.max(0, gravity) / COOL_GRAVITY));

/** The share of the driver's throttle that an inverter lets through: all of it while the wheels, whose surface moves at
 *  u, slip on the ground at v by no more than kp (the slip at which the tyre grips best), and none at twice that.
 *  Below `floor` m/s the slip is measured against `floor`. With kp 0 there is no such control. */
function spinLimit(u: number, v: number, dir: number, kp: number, floor: number): number {
  if (!kp) return 1;
  const slip = dir * (u - v) / Math.max(Math.abs(v), floor);
  return clamp(2 - slip / kp, 0, 1);
}

const _ct = [{}, {}, {}, {}] as [Contact, Contact, Contact, Contact];
const _braked = new Float64Array(4);      // the heat that each wheel's brake took in this substep, J
const _tyreHeat = new Float64Array(4);    // the heat that went into each tyre in this substep, J
const _om0 = new Float64Array(4);         // each wheel's spin at the start of the substep, rad/s
function carSub(c: Car, dt: number, opt: Options): void {
  const st = c.st, P = c.pos, V = c.vel, W = c.w, su = c.su, sp = c.spec, env = c.env;
  carBasis(c);
  const rx = c.right[0], ry = c.right[1], rz = c.right[2], ux = c.up[0], uy = c.up[1], uz = c.up[2], fx = c.fwd[0], fy = c.fwd[1], fz = c.fwd[2];
  let Fx = 0, Fy = -sp.mass * env.gravity, Fz = 0, Tx = 0, Ty = 0, Tz = 0;
  const addForce = (px: number, py: number, pz: number, ax: number, ay: number, az: number): void => { Fx += ax; Fy += ay; Fz += az; Tx += py * az - pz * ay; Ty += pz * ax - px * az; Tz += px * ay - py * ax; };

  // ---- engine or motors ----
  const wh = c.wheel, wF = (wh[0].omega + wh[1].omega) / 2, wR = (wh[2].omega + wh[3].omega) / 2;
  const rpm0 = c.rpm;      // for the spinning parts, below
  let locked = 0;          // the ratio from the crankshaft to the wheels while the clutch holds, else 0
  for (let i = 0; i < 4; i++) _om0[i] = wh[i]!.omega;
  let Tf = 0, Tr = 0, reflF = 0, reflR = 0;      // the torque that reaches each axle, and the inertia of the engine or a motor as each front and each rear wheel feels it
  let shaftF = 0, shaftR = 0;                     // the torque on the shaft of the front and of the rear motor in this substep, N m
  // with aids, the drive is held to the wheelspin at which the tyres grip best (see spinLimit)
  const v = V[0] * fx + V[1] * fy + V[2] * fz, kp = opt.aids ? opt.tc === undefined ? roadGrip(c).kp : roadGrip(c).kp * opt.tc : 0, floor = 3 * c.speedScale, dir = c.gear > 0 ? 1 : c.gear < 0 ? -1 : 0;
  if (sp.powertrain === 'combustion') {
    // the engine turns with the axles in the shares that they get of its torque
    const front = sp.driveFront, wEng = front * wF + (1 - front) * wR;
    const ratio = c.gear > 0 ? sp.gears[c.gear - 1]! * sp.final : c.gear < 0 ? -sp.reverse * sp.final : 0;
    // a holed radiator lets the coolant out while the engine runs
    if (c.parts.radiator) c.parts.coolant = Math.max(0, c.parts.coolant - dt * c.parts.radiator / COOLANT_TIME);
    // the handbrake takes the clutch, unless the engine drives the front wheels only, which the handbrake does not hold
    const thr = c.throttle, engaged = ratio !== 0 && c.shiftT <= 0 && !(c.handbrake && front < 1) && !c.hold;
    const power = 0.9 * coolantShare(c.parts.coolant) * c.breath;
    // traction control: the engine gives no more than the driven axle that spins the most lets it
    const tc = Math.min(front > 0 ? spinLimit(wF * sp.R, v, dir, kp, floor) : 1, front < 1 ? spinLimit(wR * sp.R, v, dir, kp, floor) : 1);
    if (tc < 1 && thr > 0 && engaged) c.tcOn = true;
    // anti-lag holds the boost from the throttle's lift for ANTILAG.time at most, and only once the throttle has armed it
    if (opt.antilag && sp.turbo > 0) c.lagT = thr > ANTILAG.arm ? 0 : Math.min(ANTILAG.time, c.lagT + dt);
    const lag = !!opt.antilag && sp.turbo > 0 && c.lagT < ANTILAG.time, boostT =lag ? Math.max(thr, ANTILAG.hold) * smooth(2000, 3800, c.rpm) : thr * smooth(2000, 3800, c.rpm);
    const held = lag ? 1 - ANTILAG.open * c.boost : 1;      // of the engine's braking, what anti-lag leaves
    c.boost += (boostT - c.boost) * Math.min(1, dt * (boostT > c.boost ? 3.5 : 8));
    let Te = 0;
    if (engaged) {
      const rpmLock = wEng * ratio * 60 / TAU, slipRpm = sp.idle + thr * (Math.abs(c.gear) === 1 ? 3400 : 1500);
      if (rpmLock >= slipRpm) {
        c.rpm = rpmLock; locked = ratio; reflF = sp.engineI * ratio * ratio * (front / 2); reflR = sp.engineI * ratio * ratio * ((1 - front) / 2);
        Te = c.rpm > sp.redline ? -(sp.engineBrake + c.rpm * sp.engineBrakeRpm) : thr * torqueAt(sp, c.rpm) * (1 - sp.turbo + sp.turbo * c.boost) * power * tc - (1 - thr) * (sp.engineBrake + c.rpm * sp.engineBrakeRpm) * held;
      } else {              // the clutch slips: pulling away, or the wheels are too slow for this gear
        c.rpm += (slipRpm - c.rpm) * Math.min(1, dt * 10);
        Te = thr * torqueAt(sp, c.rpm) * (1 - sp.turbo + sp.turbo * c.boost) * power * tc;
      }
    } else if (c.shiftT > 0 && ratio !== 0 && !c.hold) {      // between gears: the revs go to where the next gear will have them
      c.rpm += (Math.max(sp.idle, wEng * ratio * 60 / TAU) - c.rpm) * Math.min(1, dt * 14);
    } else {
      const free = sp.idle + thr * 6000;
      c.rpm += (free - c.rpm) * Math.min(1, dt * (free > c.rpm ? 6 : 3.5));
    }
    const Tw = Te * ratio * 0.9;
    // a fixed split between the axles, with a viscous coupling across it
    const cc = c.handbrake ? 0 : clamp(sp.diffC * (wF - wR), -sp.diffCMax, sp.diffCMax);
    Tf = Tw * front - cc; Tr = Tw * (1 - front) + cc;
  } else {
    // a motor on each driven axle, turning with it through its reduction gear: no clutch, so nothing slips but the
    // tyres. Neutral, a change of direction and the hold leave the motors idle, and the handbrake the rear one.
    // With aids, the inverters hold each axle's wheelspin to what the tyres grip best at, as an electric car's do.
    const on = dir !== 0 && c.shiftT <= 0 && !c.hold, mF = sp.front, mR = sp.rear, give = batteryGive(c) * packGive(c), take = batteryTake(c) * packTake(c);
    c.boost = 0;
    if (kp && on && c.throttle > 0 && ((mF && spinLimit(wF * sp.R, v, dir, kp, floor) < 1) || (mR && !c.handbrake && spinLimit(wR * sp.R, v, dir, kp, floor) < 1))) c.tcOn = true;
    // backing, the inverters hold the wheels to the car's top speed backwards (ElectricVehicle.reverseTop)
    const backF = dir < 0 ? backShare(sp.reverseTop, -wF * sp.R) : 1, backR = dir < 0 ? backShare(sp.reverseTop, -wR * sp.R) : 1;
    if (mF) { Tf = motorTorque(mF, wF, on ? dir : 0, c.throttle * backF * spinLimit(wF * sp.R, v, dir, kp, floor), hotShare(c.motorTemp[0], mF.heat), give, take); reflF = mF.inertia * mF.ratio * mF.ratio / 2; shaftF = _shaft; }
    if (mR) { Tr = motorTorque(mR, wR, on && !c.handbrake ? dir : 0, c.throttle * backR * spinLimit(wR * sp.R, v, dir, kp, floor), hotShare(c.motorTemp[1], mR.heat), give, take); reflR = mR.inertia * mR.ratio * mR.ratio / 2; shaftR = _shaft; }
    c.rpm = mR ? Math.abs(wR * mR.ratio) * 60 / TAU : mF ? Math.abs(wF * mF.ratio) * 60 / TAU : 0;
  }
  // the differential of each axle shares its torque evenly, with a viscous coupling across it
  const lf = clamp(sp.diffF * (wh[0].omega - wh[1].omega), -sp.diffFMax, sp.diffFMax), lr = clamp(sp.diffR * (wh[2].omega - wh[3].omega), -sp.diffRMax, sp.diffRMax);
  const drive0 = Tf / 2 - lf, drive1 = Tf / 2 + lf, drive2 = Tr / 2 - lr, drive3 = Tr / 2 + lr;

  // ---- pass 1: where each wheel meets the ground (see MEET_TOL) ----
  const lean = Math.hypot(ux, uz), steep = Math.max(st.grid.steep, ROAD_STEEP) + BUMPS_STEEP;
  let grounded = 0;
  for (let i = 0; i < 4; i++) {
    const w = wh[i]!, ct = _ct[i]!;
    const hx = rx * w.lx + ux * sp.top - fx * w.lz, hy = ry * w.lx + uy * sp.top - fy * w.lz, hz = rz * w.lx + uz * sp.top - fz * w.lz;
    ct.on = false; w.contact = false;
    if (uy > 0.25) {
      const wx = P[0] + hx, wy = P[1] + hy, wz = P[2] + hz;
      const reach = w.free + sp.R - FLAT_DROP * c.parts.flat[i]!;      // a flat tyre: the rim sits lower
      // the wheel's top over the ground, and the road's sample nearest it, from which the ground is read down the line;
      // the top is read again from that sample, if it is another, since between two legs of the road the ground that
      // a read finds depends on the sample it starts from (projectStage), and the line must start on the ground it
      // is followed on
      let top = wy - feltAt(c, wx, wz, w.hint, 0), nearZone = _g.zone;
      const near = _g.i;
      if (near !== w.hint) { top = wy - feltAt(c, wx, wz, near, 0); nearZone = _g.zone; }
      // a wheel is pressed in to its top and no further: past that the body is in the ground, and the body's points
      // push it out (as they stop pushing harder at half a metre in)
      let t = top > 0 ? meetGround(c, wx, wy, wz, ux, uy, uz, lean, steep, reach, near, 0, 0, top) : top === top ? 0 : Infinity;
      if (t === 0) _felt = top;
      // soft ground: the wheel sinks by its load (that of the last substep), and sinks in as it rolls over the tyre's
      // radius, as the tread relaxes. A layer of loose stuff (stage.ts: Layer) it presses to its rut's floor whatever its
      // load; mud on the road it sinks into by its load, as into a soil, to the road's bed at most (stage.ts:
      // MUD_DEPTH), and where the mud thins out, as much as there is of it. It sinks into those as it rolls, and on
      // firmer ground climbs out of their rut as it rolls on (the rut's end is not a step that pushes it back), where it
      // leaves a soil's at once. It does not sink into any other. The ground it feels is lower by that, so the line comes
      // into it further down.
      const here = t < reach ? c.ground[_g.zone]! : undefined, soil = here?.soil, layer = here?.layer, mud = here && _uf ? _uf.mud : 0;
      const rolled = dt * Math.max(Math.hypot(V[0], V[1], V[2]), RELAX_FLOOR * c.speedScale) / sp.R;
      if (soil) w.sink += (sinkage(soil, c.env.gravity, w.load, 2 * sp.R, TREAD) - w.sink) * Math.min(1, rolled / (1 + rolled / 2));
      else if (here && (layer || mud || (w.sink > 0 && !c.ground[w.zone]!.soil))) {
        const inMud = mud ? Math.min(MUD_DEPTH, sinkage(MUD_SOIL, c.env.gravity, w.load, 2 * sp.R, TREAD)) : 0;
        const rut = mud * inMud + (1 - mud) * (layer ? layer.rut : 0);
        w.sink += (rut - w.sink) * Math.min(1, rolled / (1 + rolled / 2));
        if (!rut && w.sink < SINK_GONE) w.sink = 0;
      } else w.sink = 0;
      if ((soil || w.sink > 0) && _felt + w.sink > 0) t = meetGround(c, wx, wy, wz, ux, uy, uz, lean, steep, reach, near, w.sink, t, _felt + w.sink);
      if (!(t < reach)) { w.hint = near; w.zone = nearZone; }      // the end of its reach is above the ground
      else {
        const zone = _g.zone, ground = c.ground[zone]!, under = _uf, gx = wx - ux * t, gz = wz - uz * t;
        w.hint = _g.i; w.zone = zone;
        const comp = reach - t;
        const hint = _g.i, e = 0.4, h1 = groundAt(st, gx + e, gz, hint, _g2).h, h2 = groundAt(st, gx, gz + e, hint, _g2).h;
        let nx = (_g.h - h1) / e, ny = 1, nz = (_g.h - h2) / e; if (nx !== nx || nz !== nz) { nx = 0; nz = 0; }
        if (under && under.dipSlope) { nx -= under.dipSlope * st.tz[hint]!; nz += under.dipSlope * st.tx[hint]!; }      // a rut's sides, across the road
        const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        ct.on = true; w.contact = true; grounded++;
        ct.S = c.tyre.grip[zone]!; ct.mud = 0; ct.layer = ground.layer; ct.heap = ground.heap; ct.grip = 1; ct.soil = ground.soil;
        if (under) { ct.grip = under.grip; ct.mud = under.mud; ct.heap = Math.max(ct.heap, under.heap); } ct.nx = nx; ct.ny = ny; ct.nz = nz;
        ct.px = hx - ux * t; ct.py = hy - uy * t; ct.pz = hz - uz * t;         // contact point from the centre of mass
        ct.vx = V[0] + W[1] * ct.pz - W[2] * ct.py; ct.vy = V[1] + W[2] * ct.px - W[0] * ct.pz; ct.vz = V[2] + W[0] * ct.py - W[1] * ct.px;
        const vn = ct.vx * nx + ct.vy * ny + ct.vz * nz;
        if (-vn > w.into) w.into = -vn;
        let F = w.k * comp - (vn < 0 ? su.cb : su.cr) * (1 - c.parts.damper[i]!) * vn;
        if (comp > w.cmax) F += sp.bumpStop * (comp - w.cmax);
        ct.F = F; ct.comp = Math.min(comp, w.cmax + 0.03);
        w.comp = ct.comp;
        w.cpx = P[0] + ct.px; w.cpy = P[1] + ct.py; w.cpz = P[2] + ct.pz;
      }
    }
    if (!ct.on) { w.comp = Math.max(0, w.comp - dt * 1.5); w.load = 0; }
  }
  c.onGround = grounded;
  // anti-roll bars
  for (let a = 0; a < 4; a += 2) {
    const l = _ct[a]!, r = _ct[a + 1]!, k = a ? su.arbR : su.arbF, d = k * (wh[a]!.comp - wh[a + 1]!.comp);
    if (l.on) l.F += d; if (r.on) r.F -= d;
  }

  // ---- pass 2: tyres ----
  const sa = Math.sin(c.steerAngle), ca = Math.cos(c.steerAngle);
  for (let i = 0; i < 4; i++) {
    const w = wh[i]!, ct = _ct[i]!;
    const drive = i === 0 ? drive0 : i === 1 ? drive1 : i === 2 ? drive2 : drive3;
    let brakeT = c.hold ? 4000 : w.front ? c.brake * sp.brakeF : c.brake * sp.brakeR + (c.handbrake ? sp.handbrake : 0);
    brakeT *= hotShare(w.brakeTemp, w.front ? sp.brakeHeatF : sp.brakeHeatR);      // hot pads fade
    const I = sp.wheelI + (w.front ? reflF : reflR);
    if (!ct.on) {            // in the air: the wheel spins freely, its tread springs straight and the heap is left behind
      w.lagY = 0; w.heap = 0; w.sink = 0;
      w.omega += dt * drive / I;
      const spun = w.omega;
      const db = dt * brakeT / I; w.omega = Math.abs(w.omega) <= db ? 0 : w.omega - Math.sign(w.omega) * db;
      _braked[i] = 0.5 * I * (spun * spun - w.omega * w.omega); _tyreHeat[i] = 0;
      w.angle += w.omega * dt; w.slip = 0; w.fLong = 0; w.fSide = 0; w.fMax = 0; continue;
    }
    const S = ct.S, nx = ct.nx, ny = ct.ny, nz = ct.nz, Fn = Math.max(0, ct.F);
    w.load = Fn;
    // wheel heading, laid onto the ground: a front wheel's steered, a rear one's turned by a bent arm
    const toe = w.front ? 0 : c.parts.rearToe[i - 2]!, ts = toe ? Math.sin(toe) : 0, tc = toe ? Math.cos(toe) : 1;
    let dx = w.front ? fx * ca + rx * sa : toe ? fx * tc + rx * ts : fx, dy = w.front ? fy * ca + ry * sa : toe ? fy * tc + ry * ts : fy, dz = w.front ? fz * ca + rz * sa : toe ? fz * tc + rz * ts : fz;
    const dn = dx * nx + dy * ny + dz * nz; dx -= nx * dn; dy -= ny * dn; dz -= nz * dn;
    const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
    const sx = dy * nz - dz * ny, sy = dz * nx - dx * nz, sz = dx * ny - dy * nx;      // to the wheel's right
    const vlong = ct.vx * dx + ct.vy * dy + ct.vz * dz, vlat = ct.vx * sx + ct.vy * sy + ct.vz * sz;
    const vden = Math.max(Math.abs(vlong), 2.5);
    const flat = c.parts.flat[i]!, soil = ct.soil;
    // the tyre's own rolling resistance: on a soil, what the tyre loses on a sealed road, as the soil's give is its
    // compaction (below); elsewhere the zone's, which counts the give of the ground with it
    const rr = soil ? sp.tyres.tarmac.grip[0].rr : S.rr;
    // a little less grip in front: at the limit the nose runs wide before the tail comes round. On soft ground the
    // ground sets the grip, as it shears (soil.ts); the tyre's own law gives the shape of the slip curve.
    const fmax = soil ? (w.front ? FRONT_GRIP : 1) * shear(soil, Fn, w.sink, 2 * sp.R, TREAD) * (1 - FLAT_GRIP * flat)
      : S.mu * (w.front ? FRONT_GRIP : 1) * clamp(1.08 - 0.08 * Fn / c.tyre.load, 0.85, 1.1) * Fn * (1 - FLAT_GRIP * flat) * ct.grip * (c.tyreWindow ? tyreShare(w.tyreTemp, c.tyreBase, c.tyreWindow) : 1) * (c.wearLost ? 1 - c.wearLost * c.parts.tread[i]! * c.parts.tread[i]! : 1);
    // relaxation: the sideways slip that the tread has built, which follows the slip of the ground under it
    const rolled = dt * Math.max(Math.hypot(vlong, vlat), RELAX_FLOOR * c.speedScale) / sp.R;
    w.lagY += (vlat / vden / S.tanAp - w.lagY) * Math.min(1, rolled / (1 + rolled / 2));
    const sY = w.lagY;
    // the heap: against the patch's slide forward (the way the wheel goes) and sideways, up to heapF newtons
    const way = vlong >= 0 ? 1 : -1, heapF = ct.heap * Fn * w.heap;
    const heapLong = (om: number): number => {
      const push = Math.max(0, (vlong - om * sp.R) * way), u = Math.hypot(push, vlat);
      return u > 1e-9 ? -way * heapF * Math.min(1, u / HEAP_SLIP) * push / u : 0;
    };
    const flong = (om: number): number => {
      const sX = (om * sp.R - vlong) / vden / S.kp, rho = Math.hypot(sX, sY), pile = heapF ? heapLong(om) : 0;
      if (rho < 1e-6) return pile;
      const b = 2 * rho / (1 + rho * rho); return fmax * (rho < 1 ? b : S.fall + (1 - S.fall) * b) * sX / rho + pile;
    };
    // wheel spin: the tyre force is stiff in omega, so step it implicitly
    // The brake lets go of a locking wheel. On loose ground, where a locked wheel pushes up a heap and stops the car
    // shorter, it lets the front wheels lock while the driver does not steer, and lets go of them as soon as they do;
    // the rear wheels it keeps rolling, since locked rear wheels let the tail come round.
    if (opt.aids && opt.abs !== 0 && c.brake > 0.05 && vlong > 3 * c.speedScale && w.omega * sp.R < vlong * (opt.abs === undefined ? 1 - 1.7 * S.kp : 1 - 1.7 * opt.abs * S.kp) && !(w.front && ct.heap > 0 && Math.abs(c.steer) < AID_STRAIGHT)) { brakeT *= c.brakeRelease; c.absOn = true; }
    // The tyre answers a change in the wheel's speed within the substep: `stiff` is by how much it resists one. The
    // drive and the brake are both answered so, so that at a steady pull or a steady stop the tyre pushes the car
    // with the torque that the drive or the brake puts on the wheel, and no more.
    const F0 = flong(w.omega), dF = Math.max(0, (flong(w.omega + 0.5) - F0) / 0.5), stiff = 1 + dt * dF * sp.R / I;
    let om = w.omega + dt * (drive - F0 * sp.R) / I / stiff;
    const spun = om;
    const db = dt * brakeT / I / stiff; om = Math.abs(om) <= db ? 0 : om - Math.sign(om) * db;
    // the brake's torque times the speed of its disc: what it took from the wheel, and through the tyre from the car
    _braked[i] = stiff * 0.5 * I * (spun * spun - om * om);
    w.omega = om; w.angle += om * dt;
    const sX = (om * sp.R - vlong) / vden / S.kp, rho = Math.hypot(sX, sY);
    let Fl = 0, Fs = 0;
    if (rho > 1e-6) { const b = 2 * rho / (1 + rho * rho), g = fmax * (rho < 1 ? b : S.fall + (1 - S.fall) * b) / rho; Fl = g * sX; Fs = -g * sY; }
    w.fLong = Fl; w.fSide = Fs; w.fMax = fmax;
    // the tyre's heat: of the work of its sliding over the ground (the tyre's force against the patch's slip), its
    // share; and all of the work of its rolling resistance. On soft ground the sliding is the ground's shearing.
    if (sp.tyreHeat) _tyreHeat[i] = dt * ((soil ? 0 : sp.tyreHeat.slide * Math.max(0, -(Fl * (vlong - om * sp.R) + Fs * vlat))) + (rr + FLAT_RR * flat) * Fn * Math.abs(clamp(vlong, -1, 1) * vlong));
    // the tread's wear: the work of its sliding, as its heat's, over the work that wears it to its bars
    if (sp.wear && !soil) c.parts.tread[i] = Math.min(1, c.parts.tread[i]! + dt * Math.max(0, -(Fl * (vlong - om * sp.R) + Fs * vlat)) / c.wearLife);
    {
      const push = Math.max(0, (vlong - om * sp.R) * way), u = Math.hypot(push, vlat);
      if (heapF && u > 1e-9) { const g = heapF * Math.min(1, u / HEAP_SLIP) / u; Fl -= way * g * push; Fs -= g * vlat; }
      // the heap comes to the share of the patch's motion that slides, over HEAP_BUILD metres
      const moved = u + Math.abs(om * sp.R);
      const share = moved > 1e-9 ? u / moved : 0, s2 = share * share;
      w.heap = ct.heap ? w.heap + (s2 * s2 - w.heap) * Math.min(1, dt * moved / HEAP_BUILD) : 0;
    }
    Fl -= (rr + FLAT_RR * flat) * Fn * clamp(vlong, -1, 1);
    if (soil) Fl -= compaction(soil, c.env.gravity, w.sink, TREAD, 2 * sp.R) * clamp(vlong, -1, 1);      // pressing the rut
    // a layer of loose stuff: a wheel that leads presses it to its rut's floor (stage.ts: Layer), the front wheels
    // going forward and the rear ones backing; one that follows rolls in the rut of the one ahead
    const layer = ct.layer, leads = w.front === (vlong >= 0), mud = ct.mud;
    if (layer && leads) Fl -= (1 - mud) * layer.strength * TREAD * Math.min(w.sink, layer.rut) * clamp(vlong, -1, 1);
    // mud: pressing its rut, as on a soil, by as much as there is of it (stage.ts: MUD_DEPTH)
    if (mud) Fl -= mud * compaction(MUD_SOIL, c.env.gravity, w.sink, TREAD, 2 * sp.R) * clamp(vlong, -1, 1);
    const tvx = ct.vx - nx * (ct.vx * nx + ct.vy * ny + ct.vz * nz), tvy = ct.vy - ny * (ct.vx * nx + ct.vy * ny + ct.vz * nz), tvz = ct.vz - nz * (ct.vx * nx + ct.vy * ny + ct.vz * nz);
    addForce(ct.px, ct.py, ct.pz, dx * Fl + sx * Fs + nx * Fn, dy * Fl + sy * Fs + ny * Fn, dz * Fl + sz * Fs + nz * Fn);
    // the plough: the front of a tyre that leads sets the stuff in its way moving, ρ b z a metre at v z / (2R) on
    // average (stage.ts: Layer), and one that follows meets fresh stuff only as it slides across it. Not by the
    // gravity: what it takes is the stuff's momentum
    if (layer) {
      const k = layer.density * layer.rut * layer.rut * TREAD / (2 * sp.R);
      if (leads) { const u = k * Math.hypot(tvx, tvy, tvz); addForce(ct.px, ct.py, ct.pz, -u * tvx, -u * tvy, -u * tvz); }
      else { const u = k * Math.abs(vlat) * vlat; addForce(ct.px, ct.py, ct.pz, -u * sx, -u * sy, -u * sz); }
    }
    w.slip = rho; w.slipX = sX; w.slipY = sY;
    const sl = Math.min(2, Math.max(0, rho - 0.7)) * Math.min(1, Fn / 2500) * smooth(1.5, 6, Math.abs(vlong) + Math.abs(vlat) + Math.abs(om * sp.R - vlong));
    c.slide += sl * 0.25; c.spin += Math.abs(om * sp.R - vlong) * 0.25;
  }

  // ---- the spinning parts: the wheels, and the engine's crankshaft or the motors' rotors ----
  // The engine, the motors and the brakes are on the body, and the angular momentum of what they spin up or slow down
  // is taken from the body, which turns the other way; the tyres' forces above act on it besides. So in the air,
  // where nothing else acts, throttle that spins the wheels up lifts the nose, and the brake that stops them drops it;
  // on the ground the wheels' spin-up squats the car a little more than its tyres do. A part that spins about an axis
  // of the body as the body turns also pushes on it as a gyroscope does: the body gets -(w x L). Each wheel turns
  // about its axle (a steered wheel's turned with it), toward the car's left when it rolls forward.
  {
    let Lx = 0, Ly = 0, Lz = 0, Jx = 0, Jy = 0, Jz = 0;      // L: their angular momentum; J: what it gained in this substep
    for (let i = 0; i < 4; i++) {
      const w = wh[i]!, toe = w.front ? 0 : c.parts.rearToe[i - 2]!, ts = toe ? Math.sin(toe) : 0, tc = toe ? Math.cos(toe) : 1;
      const ax = w.front ? fx * sa - rx * ca : toe ? fx * ts - rx * tc : -rx, ay = w.front ? fy * sa - ry * ca : toe ? fy * ts - ry * tc : -ry, az = w.front ? fz * sa - rz * ca : toe ? fz * ts - rz * tc : -rz;
      const l = sp.wheelI * w.omega, j = sp.wheelI * (w.omega - _om0[i]!);
      Lx += l * ax; Ly += l * ay; Lz += l * az; Jx += j * ax; Jy += j * ay; Jz += j * az;
    }
    const s = sp.spinAxis, ex = rx * s[0] + ux * s[1] - fx * s[2], ey = ry * s[0] + uy * s[1] - fy * s[2], ez = rz * s[0] + uz * s[1] - fz * s[2];
    let l = 0, j = 0;      // about the engine's or the motors' axis
    if (sp.powertrain === 'combustion') {
      // While the clutch holds, the crankshaft turns with the wheels, as the wheels' step took it to. Where it takes hold
      // the revs are set to the wheels' at once, which is how the model has the clutch take up the difference: that jump
      // is no work of the body's, and is left out. While it slips or is let out, the revs go their own way.
      l = sp.engineI * c.rpm * TAU / 60;
      if (locked) { const f = sp.driveFront; j = sp.engineI * locked * (f * (wh[0].omega + wh[1].omega) / 2 + (1 - f) * (wh[2].omega + wh[3].omega) / 2 - (f * wF + (1 - f) * wR)); }
      else j = sp.engineI * (c.rpm - rpm0) * TAU / 60;
    }
    else {
      const nF = (wh[0].omega + wh[1].omega) / 2, nR = (wh[2].omega + wh[3].omega) / 2;
      if (sp.front) { l += sp.front.inertia * sp.front.ratio * nF; j += sp.front.inertia * sp.front.ratio * (nF - wF); }
      if (sp.rear) { l += sp.rear.inertia * sp.rear.ratio * nR; j += sp.rear.inertia * sp.rear.ratio * (nR - wR); }
    }
    Lx += l * ex; Ly += l * ey; Lz += l * ez; Jx += j * ex; Jy += j * ey; Jz += j * ez;
    Tx -= Jx / dt + (W[1] * Lz - W[2] * Ly); Ty -= Jy / dt + (W[2] * Lx - W[0] * Lz); Tz -= Jz / dt + (W[0] * Ly - W[1] * Lx);
  }

  // ---- heat: the brakes and the motors warm with the work they do, and the air and radiation cool them ----
  // (the air's speed past the car: with no wind the car's own)
  const A = c.gust, past = Math.hypot(V[0] - A[0], V[1] - A[1], V[2] - A[2]);
  const flow = airFlow(env.airDensity, past), rise = airRise(env.airDensity, env.gravity);
  for (let i = 0; i < 4; i++) { const w = wh[i]!; w.brakeTemp = warm(w.brakeTemp, _braked[i]!, w.front ? sp.brakeHeatF : sp.brakeHeatR, flow, rise, env, dt); }
  if (sp.tyreHeat) for (let i = 0; i < 4; i++) { const w = wh[i]!; w.tyreTemp = warm(w.tyreTemp, _tyreHeat[i]!, sp.tyreHeat, flow, rise, env, dt); }
  if (sp.powertrain === 'electric') {
    // the work of each shaft, at the mean of the speeds that its axle turned at in this substep
    // the motors' coolant goes through the radiator, and the air through that at the car's speed or, while a motor is
    // warm and the car slower, at its fan's (RADIATOR_FAN_AIR): a holed one carries less of their heat to the air. Their
    // housings lose heat to still air and radiate as much whatever the radiator. (Until 2026-12-20 a hole took its share
    // of what still air took too, and there was no fan: a car whose motors were too hot to drive took 9 minutes
    // standing on Earth to give all its current again, with the radiator whole, and 28 on LHS 1140 b with it holed to 0.98.)
    const cool = 1 - c.parts.radiator;
    const warmLoop = (!!sp.front && c.motorTemp[0] > RADIATOR_FAN_ON) || (!!sp.rear && c.motorTemp[1] > RADIATOR_FAN_ON), fan = past < RADIATOR_FAN_AIR && warmLoop;
    const through = (fan ? airFlow(env.airDensity, RADIATOR_FAN_AIR) : flow) * cool;
    if (sp.front) c.motorTemp[0] = warm(c.motorTemp[0], motorLoss(sp.front, shaftF, (wF + (wh[0].omega + wh[1].omega) / 2) / 2, dt), sp.front.heat, through, rise, env, dt);
    if (sp.rear) c.motorTemp[1] = warm(c.motorTemp[1], motorLoss(sp.rear, shaftR, (wR + (wh[2].omega + wh[3].omega) / 2) / 2, dt), sp.rear.heat, through, rise, env, dt);
    // on a world whose air cannot carry their heat, the panel that faces the sky (vehicle.ts: SKY_PANEL), on a loop of
    // its own that the pump runs as it runs the fan: each motor's coolant gives off through its share of the panel what
    // that does not take in of the sky's and the star's light, and the loop shuts where the panel would take in more
    if (warmLoop && (c.panel[0] || c.panel[1])) {
      const k = SKY_PANEL.e * SIGMA, gives = (t: number): number => Math.max(0, k * t * t * t * t - c.panelIn);
      if (sp.front && c.panel[0]) c.motorTemp[0] -= dt * c.panel[0] * gives(c.motorTemp[0]) / sp.front.heat.cap;
      if (sp.rear && c.panel[1]) c.motorTemp[1] -= dt * c.panel[1] * gives(c.motorTemp[1]) / sp.rear.heat.cap;
    }
    // the battery: it gives what a driving motor draws, its work over its efficiency, and takes back what a braking one
    // gives, its work times its efficiency, at the same speeds as its heat
    if (sp.battery) {
      const eF = sp.front ? drawn(sp.front, shaftF, (wF + (wh[0].omega + wh[1].omega) / 2) / 2, dt) : 0;
      const eR = sp.rear ? drawn(sp.rear, shaftR, (wR + (wh[2].omega + wh[3].omega) / 2) / 2, dt) : 0;
      c.charge -= eF; c.charge -= eR;
      // the pack: its resistance warms it with a share of what goes through it, either way, and while it is cold its
      // heater does, from its charge; its case loses little to the world
      const h = sp.battery.heat;
      if (h) {
        const heater = c.packTemp < h.take[1] && c.charge > 0 ? h.heater * dt : 0;
        c.charge -= heater;
        c.packTemp = warm(c.packTemp, h.loss * (Math.abs(eF) + Math.abs(eR)) + heater, h, flow, rise, env, dt);
      }
    }
  }

  // ---- air ----
  const vx = V[0] - A[0], vy = V[1] - A[1], vz = V[2] - A[2];      // the car's way through the air
  const kd = 0.5 * env.airDensity * sp.cdA * (1 + BODY_DRAG * c.damage) * past;      // dents and loose panels drag
  const down = 0.5 * env.airDensity * sp.clA * past * past;
  c.airDown = down; c.wingDown = 0; c.floorDown = 0; c.airDrag = kd * past; c.airSide = 0;
  if (!sp.aero && !sp.wing && !sp.floor) {      // at the centre of mass
    Fx -= kd * vx; Fy -= kd * vy; Fz -= kd * vz;
    Fx -= ux * down; Fy -= uy * down; Fz -= uz * down;
  } else {
    // The drag along its line, dragY above the centre of mass; the downforce where it puts downFront of itself on
    // the front axle, at z = b - downFront (a + b) behind the centre of mass.
    const dy = sp.aero ? sp.aero.dragY : 0, dz = sp.aero ? sp.b - sp.aero.downFront * (sp.a + sp.b) : 0;
    addForce(ux * dy, uy * dy, uz * dy, -kd * vx, -kd * vy, -kd * vz);
    addForce(-fx * dz, -fy * dz, -fz * dz, -ux * down, -uy * down, -uz * down);
    const wg = sp.wing;
    if (wg) {
      // the wing's downforce comes from the air that comes at it in the car's plane of pitch, as the wing moves at its
      // own place (the body's turn adds to it there); its drag from the air as it comes. The air meets it at an angle:
      // coming up at it from below (the car falling level, or its nose above its path) it presses less, and past its
      // setting's angle it lifts the tail, which turns the car towards its path as a tail plane does; coming down at it,
      // more, to clMax either way (vehicle.ts: Wing, wingSlope). It stands on the tail deck: as the tail is crushed it is
      // bent and torn away (Damage by face), and lifts by what is left of it, at any angle, which its induced drag
      // follows; its profile drag stays.
      const left = c.parts.faces[1] ? 1 - faceLoss(c.parts.faces[1]) : 1;
      const px = ux * wg.y - fx * wg.z, py = uy * wg.y - fy * wg.z, pz = uz * wg.y - fz * wg.z;
      const wx = vx + W[1] * pz - W[2] * py, wy = vy + W[2] * px - W[0] * pz, wz = vz + W[0] * py - W[1] * px;
      const vf = wx * fx + wy * fy + wz * fz, vu = wx * ux + wy * uy + wz * uz;
      const lc = vf > 0 ? left * clamp(wg.cl - wingSlope(wg) * Math.atan2(-vu, vf), -wg.clMax, wg.clMax) : 0;
      const lift = 0.5 * env.airDensity * wg.area * lc * (vf * vf + vu * vu);
      const kw = 0.5 * env.airDensity * wg.area * (wg.cd0 + lc * lc / (Math.PI * WING_E * wg.aspect)) * past;
      addForce(px, py, pz, -kw * vx - ux * lift, -kw * vy - uy * lift, -kw * vz - uz * lift);
      c.wingDown = lift; c.airDrag += kw * past;
    }
    const fl = sp.floor;
    if (fl) {
      // the kit's floor presses down by the air that comes at it from in front, by the share of the wheels on the
      // ground (vehicle.ts: Floor), at z behind the centre of mass; it drags at the centre of mass
      const vf = Math.max(0, vx * fx + vy * fy + vz * fz), press = 0.5 * env.airDensity * fl.clA * vf * vf * c.onGround / 4;
      const kf = 0.5 * env.airDensity * fl.cdA * past;
      addForce(-fx * fl.z, -fy * fl.z, -fz * fl.z, -kf * vx - ux * press, -kf * vy - uy * press, -kf * vz - uz * press);
      c.floorDown = press; c.airDrag += kf * past;
      // its parts break with the faces they are on (Damage by face, floorParts): each part's share of the downforce that
      // is lost is taken back where that part pressed, the underside's first, which carries all of them
      const pf = c.parts.faces;
      if (press > 0 && (pf[0] || pf[1] || pf[2] || pf[3] || pf[4])) {
        const parts = floorParts(sp.a, sp.b, fl.z), under = press * faceLoss(pf[4]), rest = press - under;
        for (let k = 0; k < 5; k++) {
          const part = parts[k]!, lost = k === 4 ? under : rest * part.share * faceLoss(pf[k]!);
          if (!lost) continue;
          addForce(rx * part.x - fx * part.z, ry * part.x - fy * part.z, rz * part.x - fz * part.z, ux * lost, uy * lost, uz * lost);
          c.floorDown -= lost;
        }
      }
    }
  }
  // the body's side (vehicle.ts: SIDE_AIR): what it takes from the side goes by the air's speed past it, over the ground's
  // plane, and the share of it that comes from the side, as a plate's does. The drag above has cdA of it already, at the
  // middle: the rest is put where the whole of it turns the car as if it all acted at its own place.
  if (c.wind && c.side.area > sp.cdA) {
    const vf = vx * fx + vy * fy + vz * fz, vr = vx * rx + vy * ry + vz * rz, h = Math.hypot(vf, vr);
    if (h > 0) {
      const s = c.side, more = s.area - sp.cdA, push = -0.5 * env.airDensity * more * h * vr;
      const at = ((sp.a - sp.b) / 2 + s.length * (SIDE_AIR.ahead * vf / h - SIDE_AIR.back)) * s.area / more;
      addForce(fx * at + ux * s.y, fy * at + uy * s.y, fz * at + uz * s.y, rx * push, ry * push, rz * push);
      c.airSide = push * s.area / more;
    }
  }
  // a fan car's fans: they press the car down at its centre of mass whatever its speed, as much as its skirts seal
  // (skirtLeak, vehicle.ts: fanSealed), and draw on the battery while it has charge (vehicle.ts: Fan)
  // at the speed they turn, which comes to their setting's (FAN_SPOOL); they draw nothing as they slow, and stop with
  // no charge. What the car's gravity and the fans make of it is made again as their speed changes (fanTrim), by what
  // they press with over level ground: the speeds the car goes by do not follow every bump under the skirts.
  c.fanDown = 0;
  if (sp.fan) {
    const aim = c.charge > 0 ? fanAim(c) : 0;
    if (c.charge <= 0) c.fanSpin = 0;
    // (the last millionth of the way is taken at once: a lag never ends, and what the fans press with stays settled)
    else if (c.fanSpin !== aim) c.fanSpin = Math.abs(aim - c.fanSpin) < 1e-6 ? aim : c.fanSpin + (aim - c.fanSpin) * Math.min(1, dt / FAN_SPOOL);
    const now = fanNow(c);
    if (now !== c.fanPress) { c.fanPress = now; fanTrim(c, now); }
    const leak = now > 0 ? skirtLeak(c, rx, ry, rz, ux, uy, uz, fx, fy, fz) : 1, press = fanSealed(sp.fan, env.airDensity, now, leak);
    c.fanLeak = leak;
    if (c.charge > 0) {
      Fx -= ux * press; Fy -= uy * press; Fz -= uz * press;
      if (c.fanSpin <= aim) c.charge -= fanDraw(sp.fan, env.airDensity, press, leak) * dt;
      c.fanDown = press;
    }
    c.fanGauge += (c.fanDown - c.fanGauge) * Math.min(1, dt / FAN_GAUGE);
    // the air they move (vehicle.ts: fanFlowAt) comes in under the skirts from the air at rest and leaves the ducts
    // behind at the jet's speed, its volume over their area: the car gives it its own speed less the jet's along its
    // line, a drag of the air taken in and a push of the jet, at the centre of mass, while the fans turn
    const flow = fanFlowAt(sp.fan, env.airDensity, press, leak);
    if (flow > 0) {
      const push = flow * flow / (env.airDensity * sp.fan.ducts);
      Fx += fx * push - flow * vx; Fy += fy * push - flow * vy; Fz += fz * push - flow * vz;
      if (past > 0) c.airDrag += flow * past - push * (vx * fx + vy * fy + vz * fz) / past;
    }
  }

  // ---- body against the ground ----
  let touching = 0, ploughing = 0;
  for (let i = 0; i < sp.hull.length; i++) {
    const p = sp.hull[i]!, px = rx * p[0] + ux * p[1] - fx * p[2], py = ry * p[0] + uy * p[1] - fy * p[2], pz = rz * p[0] + uz * p[1] - fz * p[2];
    const gh = groundAt(st, P[0] + px, P[2] + pz, c.hullHint[i]!, _g).h; c.hullHint[i] = _g.i;
    const deep = c.ground[_g.zone]?.layer, under = gh - (P[1] + py);
    // in a layer of loose stuff the body meets the floor a wheel presses it to, and over that floor pushes the stuff out
    // of its way where it leads, that is, where it is ahead of the centre of mass in the way the car goes (stage.ts:
    // Layer)
    const pen = deep ? under - deep.rut : under;
    if (deep && under > 0 && px * V[0] + pz * V[2] > 0) {
      const vx = V[0] + W[1] * pz - W[2] * py, vz = V[2] + W[0] * py - W[1] * px, vt = Math.hypot(vx, vz);
      const k = (deep.strength + deep.density * vt * vt) * HULL_WIDTH * Math.min(under, deep.rut) / (vt + HULL_SNOW_SLOW);
      addForce(px, py, pz, -k * vx, 0, -k * vz);
      ploughing++;
    }
    if (!(pen > 0)) continue;
    touching++;
    const vx = V[0] + W[1] * pz - W[2] * py, vy = V[1] + W[2] * px - W[0] * pz, vz = V[2] + W[0] * py - W[1] * px;
    const Fn = Math.max(0, sp.hullK * Math.min(pen, 0.5) - sp.hullC * vy), vt = Math.hypot(vx, vz), k = sp.hullMu * Fn / (vt + 0.4);
    addForce(px, py, pz, -k * vx, Fn, -k * vz);
    if (vy < -3 && pen < 0.06) {      // bottoming out: loud, and it only hurts when it is hard
      const hurt = partsNow(c, -vy), hit: CarEvent = { type: 'hit', v: -vy * 0.6, ground: true, hurt };
      c.events.push(hit);
      const sink = -vy * (opt.harm ?? 1);
      if (sink > 6) {
        c.damage = Math.min(1, c.damage + clamp((sink - 6) * 0.004, 0, 0.03)); landed(c, sink - 6, p[2] < 0);
        // the ground pushed this point of the hull up, flat
        hit.dent = dentOf(c, p[0], p[1], p[2], ry, uy, -fy, Infinity, clamp((sink - 6) * 0.004, 0, 0.03));
      }
      hurtSince(c, hurt);
    }
  }
  c.bodyOnGround = touching; c.bodyInSnow = ploughing;

  // ---- integrate ----
  const im = dt / sp.mass;
  V[0] += Fx * im; V[1] += Fy * im; V[2] += Fz * im;
  // torque and spin in the car's axes (right, up, back)
  const I = sp.I;
  let w1 = W[0] * rx + W[1] * ry + W[2] * rz, w2 = W[0] * ux + W[1] * uy + W[2] * uz, w3 = -(W[0] * fx + W[1] * fy + W[2] * fz);
  const t1 = Tx * rx + Ty * ry + Tz * rz, t2 = Tx * ux + Ty * uy + Tz * uz, t3 = -(Tx * fx + Ty * fy + Tz * fz);
  const a1 = (t1 - w2 * w3 * (I[2] - I[1])) / I[0], a2 = (t2 - w3 * w1 * (I[0] - I[2])) / I[1], a3 = (t3 - w1 * w2 * (I[1] - I[0])) / I[2];
  // The body's own spin (the terms of w × Iw above) turns its angular momentum L about the centre of mass in the car's
  // axes and does nothing else: no work, and no change to the momentum's size. The step above, along a straight line,
  // makes the momentum's square grow by the share g = (dt |L × w| / |L|)², and the energy with it. On the ground the
  // tyres and the body take out far more than that; in the air nothing does, and g grows with the spin, so that in a
  // long tumble the spin fed itself until it overflowed (docs/notes/driving.md, "A spin that fed itself"). Where g is
  // more than SPIN_GAIN, the substep takes the spin by the implicit midpoint rule, which keeps both the momentum's
  // size and the energy: m, the momentum with the torques' impulse, turned by the mean spin over the substep to n. The
  // turn solves n = m + (m + n) × a, a = dt/2 times the mean spin I⁻¹ (m + n) / 2: for a given a it is the rotation
  // n = ((1 − |a|²) m − 2 a × m + 2 a (a·m)) / (1 + |a|²), which keeps the size whatever a is, and it is taken again
  // with the new n until n stops moving. Elsewhere the step is the one above, as it was.
  const l1 = I[0] * w1, l2 = I[1] * w2, l3 = I[2] * w3, g1 = l2 * w3 - l3 * w2, g2 = l3 * w1 - l1 * w3, g3 = l1 * w2 - l2 * w1;
  if (dt * dt * (g1 * g1 + g2 * g2 + g3 * g3) > SPIN_GAIN * (l1 * l1 + l2 * l2 + l3 * l3)) {
    const m1 = l1 + t1 * dt, m2 = l2 + t2 * dt, m3 = l3 + t3 * dt, mm = m1 * m1 + m2 * m2 + m3 * m3;
    let n1 = m1, n2 = m2, n3 = m3;
    for (let k = 0; k < 30; k++) {
      const b1 = dt / 4 * (m1 + n1) / I[0], b2 = dt / 4 * (m2 + n2) / I[1], b3 = dt / 4 * (m3 + n3) / I[2], bb = b1 * b1 + b2 * b2 + b3 * b3, bm = b1 * m1 + b2 * m2 + b3 * m3;
      const x1 = ((1 - bb) * m1 - 2 * (b2 * m3 - b3 * m2) + 2 * b1 * bm) / (1 + bb), x2 = ((1 - bb) * m2 - 2 * (b3 * m1 - b1 * m3) + 2 * b2 * bm) / (1 + bb), x3 = ((1 - bb) * m3 - 2 * (b1 * m2 - b2 * m1) + 2 * b3 * bm) / (1 + bb);
      const moved = (x1 - n1) * (x1 - n1) + (x2 - n2) * (x2 - n2) + (x3 - n3) * (x3 - n3);
      n1 = x1; n2 = x2; n3 = x3;
      if (moved <= 1e-24 * mm) break;
    }
    w1 = n1 / I[0]; w2 = n2 / I[1]; w3 = n3 / I[2];
  } else { w1 += a1 * dt; w2 += a2 * dt; w3 += a3 * dt; }
  W[0] = rx * w1 + ux * w2 - fx * w3; W[1] = ry * w1 + uy * w2 - fy * w3; W[2] = rz * w1 + uz * w2 - fz * w3;

  collideObstacles(c, opt.harm ?? 1, dt);
  collideWalls(c, opt.harm ?? 1, dt);

  P[0] += V[0] * dt; P[1] += V[1] * dt; P[2] += V[2] * dt;
  const q = c.q, hx = W[0] * dt * 0.5, hy = W[1] * dt * 0.5, hz = W[2] * dt * 0.5;
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  q[0] += hx * qw + hy * qz - hz * qy; q[1] += hy * qw + hz * qx - hx * qz; q[2] += hz * qw + hx * qy - hy * qx; q[3] += -hx * qx - hy * qy - hz * qz;
  qNorm(q);
}

// ---- damage ----
// A hit breaks the parts near where it lands, by how fast it lands; the bodywork (`damage`) takes every hit. The
// numbers are chosen, not measured: they say what a hit of a speed does, not what a real car would suffer.
export const FLAT_DROP = 0.05;      // m that a corner sits lower on a flat tyre: on the rim and what is left of the tyre
const FLAT_GRIP = 0.5;       // of a tyre's grip, the share that it loses when it is flat
const FLAT_RR = 0.1;         // the rolling resistance that a flat tyre adds, of its load (whole, it is 0.01 to 0.07)
const BODY_DRAG = 0.3;       // of the drag, the share that a body battered to 1 adds
/** Of the bodywork, the share that a hit takes for each m/s it comes at over 2.5 m/s (at most half of it in one hit). */
export const BODY_HIT = 0.035;
/** b1 of Campbell's model of crush, v = b0 + b1 C, s⁻¹: Batista 2005 ("A Note on Linear Force Model in Car Accident
 *  Reconstruction", arXiv physics/0511127), for the BMW 325i of NHTSA's test 4248; b0 is the 2.5 m/s under which a
 *  hit hurts nothing here (the paper's table gives 2.2 to 4.3 m/s). */
export const CRUSH_B1 = 21.6;
/** The crush of a blow that took all of the bodywork, m: the crush of a blow is its share times this (1.32 m). */
export const CRUSH_PER_SHARE = 1 / (BODY_HIT * CRUSH_B1);
/** The faces of the bodywork (Parts.faces), in order. */
export const FACES = ['nose', 'tail', 'left', 'right', 'under'] as const;
/** A face crushed by less than FACE_SPARED, m, has lost nothing of what is on it; one crushed by FACE_WRECKED has lost
 *  all of it, and in between the share grows with the crush (faceLoss). Chosen: a dent of a few centimetres leaves a
 *  splitter or a wing where it was; one of 40 cm, a hit at 11 m/s (40 km/h) on one face, has torn it away. */
export const FACE_SPARED = 0.05, FACE_WRECKED = 0.4;
/** Of what is on a face (a part of the aero kit, a fan car's skirt), the share that is lost when the face took `share`
 *  of the bodywork: by its crush, share × CRUSH_PER_SHARE, from none at FACE_SPARED to all of it at FACE_WRECKED. */
export const faceLoss = (share: number): number => clamp((share * CRUSH_PER_SHARE - FACE_SPARED) / (FACE_WRECKED - FACE_SPARED), 0, 1);
/** Adds a blow's `share` of the bodywork to the faces it pushed in, `faces` in FACES' order: split by the squares of
 *  the way it pushed the car (nx, ny, nz, in the car's axes, a unit vector), so that the shares add up to the blow's.
 *  Pushed back, the nose took it, and forward the tail; to the right the left side, and to the left the right side; up,
 *  the underside. A blow from above (a roll onto the roof) is on no face, but behind the rear axle, `b` behind the
 *  centre of mass, where the wing stands as high as the roof, it is the tail's. Each face is held to 1. */
export function hitFaces(faces: number[], nx: number, ny: number, nz: number, z: number, b: number, share: number): void {
  const add = (i: number, k: number): void => { faces[i] = Math.min(1, faces[i]! + share * k); };
  if (nz > 0) add(0, nz * nz); else if (nz < 0) add(1, nz * nz);
  if (nx > 0) add(2, nx * nx); else if (nx < 0) add(3, nx * nx);
  if (ny > 0) add(4, ny * ny); else if (ny < 0 && z > b) add(1, ny * ny);
}
/** Of the aero kit's floor (vehicle.ts: Floor), the shares of its downforce that the splitter and the diffuser make.
 *  Chosen (no figure was looked for): the flat floor between them makes the rest. */
export const FLOOR_SPLITTER = 0.3, FLOOR_DIFFUSER = 0.3;
/** The aero kit floor's parts, in FACES' order, each with its share of the floor's downforce and where it presses (x to
 *  the right of and z behind the centre of mass), on a car `a` and `b` from its axles whose floor presses at `z`: the
 *  splitter on the nose, KIT_PARTS.nose ahead of the front axle, where it stands out; the diffuser on the tail, at its
 *  throat over the rear axle (chosen); the flat floor's two halves on the two sides, a quarter of its width out from
 *  the middle, along the car where they put the floor's downforce at z with the other two (Σ share z = z: so a car
 *  whose floor is all lost is pressed by none of it, and turned by none); and the whole floor on the underside, at z,
 *  which a blow from below breaks all of. */
export function floorParts(a: number, b: number, z: number): { share: number; x: number; z: number }[] {
  const zs = -(a + KIT_PARTS.nose), zd = b, flat = 1 - FLOOR_SPLITTER - FLOOR_DIFFUSER, zm = (z - FLOOR_SPLITTER * zs - FLOOR_DIFFUSER * zd) / flat, x = KIT_PARTS.width / 4;
  return [{ share: FLOOR_SPLITTER, x: 0, z: zs }, { share: FLOOR_DIFFUSER, x: 0, z: zd }, { share: flat / 2, x: -x, z: zm }, { share: flat / 2, x, z: zm }, { share: 1, x: 0, z }];
}
export const COOLANT_TIME = 40;     // s in which an engine loses all its coolant through a radiator holed to 1
const CORNER = 0.6;          // m from a wheel along the car within which a hit lands on that wheel
/** Of its power, the share that an engine with `coolant` left gives: all of it down to half its coolant, and as it
 *  runs hot its management takes power away, to half of it when the coolant is gone. Exactly 1 with half or more. */
export const coolantShare = (coolant: number): number => coolant >= 0.5 ? 1 : 0.5 + coolant;

/** The bodywork and the parts as they are before a hit of `speed` m/s, for hurtSince to tell what the hit did. */
function partsNow(c: Car, speed: number): Hurt {
  const p = c.parts;
  return { s: c.s, speed, body: c.damage, flat: [...p.flat], damper: [...p.damper], pull: c.pull, toe: [...p.rearToe], radiator: p.radiator, gearbox: p.gearbox, lost: p.lost };
}
/** Turns what partsNow kept before a hit into what the hit did. */
function hurtSince(c: Car, h: Hurt): void {
  const p = c.parts;
  h.body = c.damage - h.body; h.pull = c.pull - h.pull; h.radiator = p.radiator - h.radiator; h.gearbox = p.gearbox - h.gearbox; h.lost = p.lost & ~h.lost;
  for (let i = 0; i < 4; i++) { h.flat[i] = p.flat[i]! - h.flat[i]!; h.damper[i] = p.damper[i]! - h.damper[i]!; }
  for (let i = 0; i < 2; i++) h.toe[i] = p.rearToe[i]! - h.toe[i]!;
}

/** A hit at `hit` m/s, landing at x to the right of and z behind the centre of mass; `turn` is the way it turns the car. */
function struck(c: Car, hit: number, x: number, z: number, turn: number): void {
  const sp = c.spec, pa = c.parts, near = Math.abs(z + sp.a) < CORNER ? 0 : Math.abs(z - sp.b) < CORNER ? 2 : -1;
  // on the nose, between the wheels: the radiator
  if (z < -sp.a - CORNER / 2 && Math.abs(x) < sp.track) pa.radiator = Math.min(1, pa.radiator + (hit - 2.5) * 0.06);
  if (near < 0 || Math.abs(x) < sp.track * 0.6) return;
  // on a wheel: its arm bends, its damper and its tyre can go
  const i = near + (x > 0 ? 1 : 0);
  if (near === 0) { if (!c.pull || hit > 8) c.pull = turn * c.damage * 2.5 * DEG; }      // a front arm: the steering
  else pa.rearToe[i - 2] = clamp(pa.rearToe[i - 2]! + turn * (hit - 2.5) * 0.3 * DEG, -6 * DEG, 6 * DEG);
  if (hit > 4) pa.damper[i] = Math.min(1, pa.damper[i]! + (hit - 4) * 0.12);
  if (hit > 6) pa.flat[i] = 1;
}

/** A landing that bottoms out at `hard` m/s more than the body can take, at the front (or the back) of the car: the
 *  dampers of that end take it, and the gearbox the shock of the wheels' sudden stop. */
function landed(c: Car, hard: number, front: boolean): void {
  const pa = c.parts, end = front ? 0 : 2;
  for (const i of [end, end + 1]) pa.damper[i] = Math.min(1, pa.damper[i]! + hard * 0.02);
  if (c.spec.powertrain !== 'combustion') return;
  const was = pa.gearbox;
  pa.gearbox = Math.min(1, pa.gearbox + hard * 0.02);
  // as the wear passes a third, the gear in use goes, if another forward gear is left
  const g = c.gear, all = (1 << c.spec.gears.length) - 1;
  if (Math.floor(pa.gearbox * 3) > Math.floor(was * 3) && g >= 1 && (pa.lost | (1 << (g - 1))) !== all) {
    pa.lost |= 1 << (g - 1);
    const to = nextGear(c, g, -1);
    c.gear = to >= 1 ? to : nextGear(c, g, 1); c.shiftT = 0.3; c.events.push({ type: 'shift' });
  }
}

// Trees, rocks and posts: the car is three circles seen from above, an obstacle is one.
function collideObstacles(c: Car, harm: number, dt: number): void {
  const sp = c.spec, ob = c.st.obst, P = c.pos, RC = sp.bumperR, tops = ob.top;
  for (let k = -1; k <= 1; k++) {
    const ox = c.fwd[0] * k * sp.bumperStep, oz = c.fwd[2] * k * sp.bumperStep, cx = P[0] + ox, cz = P[2] + oz;
    const ax = Math.floor((cx - 2.6) / ob.cell), bx = Math.floor((cx + 2.6) / ob.cell), az = Math.floor((cz - 2.6) / ob.cell), bz = Math.floor((cz + 2.6) / ob.cell);
    let low = NaN;
    for (let gz = az; gz <= bz; gz++) for (let gx = ax; gx <= bx; gx++) {
      const l = ob.map.get(gx + gz * ob.w); if (!l) continue;
      for (let m = 0; m < l.length; m++) {
        const o = l[m]!, dx = cx - ob.list[o]!, dz = cz - ob.list[o + 1]!, rr = RC + ob.list[o + 2]!, d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        const post = ob.gives?.has(o);
        if (post && c.broken.has(o)) continue;
        const top = tops?.[o / 3];
        if (top !== undefined && top !== Infinity) {
          if (low !== low) low = lowestOver(c, k);
          const was = over(c, low, top, ox, oz, harm, dt);
          if (was === OVER) continue;
          if (was === LANDED) { low = top; continue; }
        }
        if (d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = rr - d;
        if (post && breaks(c, o, ox, oz, nx, nz, harm)) continue;
        meet(c, ox, oz, nx, nz, pen, harm, ob.list[o + 2]!);
      }
    }
  }
}

// Obstacles with a height (the plan's AW, 2026-12-15): a car's circle meets a thing only where the car's lowest point
// over that circle is below the thing's top (stage.ts: Obstacles.top, Walls.top). That lowest point is of the line
// through the wheels' lowest points, each wheel hanging at its spring's full length (so a car on its wheels is never
// over anything that stands on the ground: a wheel on the ground is below its full length), taken at the circle's two
// ends along the car, and of the body's points (Vehicle.hull) over the circle. A circle that was over the top at the
// last step, within FROM_ABOVE, and has come down below it lands on it, as on ground that does not give; one that was
// below it meets its side, as before. Chosen: the contact at the circle's middle, at its lowest point.
const OVER = 1, LANDED = 2, BESIDE = 0;
/** How far below a top a circle's lowest point, taken back by the speed it came down at over the last step, may be
 *  and still have come from above (m): the car turns in that step, which that leaves out. Chosen. */
const FROM_ABOVE = 0.05;

/** The lowest point of the car over its circle k (−1 behind, 0, 1 ahead: collideObstacles), absolute y. */
function lowestOver(c: Car, k: number): number {
  const sp = c.spec, R = c.right, U = c.up, F = c.fwd, P = c.pos, a = k * sp.bumperStep, RC = sp.bumperR;
  let yF = Infinity, yR = Infinity, aF = 1, aR = -1;
  for (let i = 0; i < 4; i++) {
    const w = c.wheel[i]!, reach = w.free + sp.R - FLAT_DROP * c.parts.flat[i]!;
    const y = P[1] + R[1] * w.lx + U[1] * (sp.top - reach) - F[1] * w.lz;
    if (w.front) { yF = Math.min(yF, y); aF = -w.lz; } else { yR = Math.min(yR, y); aR = -w.lz; }
  }
  const at = (s: number): number => yR + (yF - yR) * (s - aR) / (aF - aR);
  let low = Math.min(at(a - RC), at(a + RC));
  for (const p of sp.hull) if (Math.abs(-p[2] - a) <= RC) low = Math.min(low, P[1] + R[1] * p[0] + U[1] * p[1] - F[1] * p[2]);
  return low;
}

/** Whether a circle whose lowest point is at `low` is over a top at `top` (OVER), comes down onto it (LANDED: it is
 *  landed there) or is beside it (BESIDE: it meets the thing's side). */
function over(c: Car, low: number, top: number, ox: number, oz: number, harm: number, dt: number): number {
  if (low >= top) return OVER;
  if (low - c.vel[1] * dt < top - FROM_ABOVE) return BESIDE;
  land(c, ox, low - c.pos[1], oz, top - low, harm);
  return LANDED;
}

/** A car come down at (px, py, pz) from its centre of mass onto a top that does not move, `pen` m into it: pushed up
 *  out of it, and if it was coming down, struck as meet strikes it, the way out being up. */
function land(c: Car, px: number, py: number, pz: number, pen: number, harm: number): void {
  const sp = c.spec, P = c.pos, V = c.vel, W = c.w, I = sp.I;
  const vx = V[0] + W[1] * pz - W[2] * py, vy = V[1] + W[2] * px - W[0] * pz, vz = V[2] + W[0] * py - W[1] * px;
  P[1] += pen;
  if (vy >= 0) return;
  // r x n, n up, in car axes, for the effective mass
  const cxn: Vec3 = [-pz, 0, px];
  const b1 = vdot(cxn, c.right), b2 = vdot(cxn, c.up), b3 = -vdot(cxn, c.fwd);
  const kk = 1 / sp.mass + b1 * b1 / I[0] + b2 * b2 / I[1] + b3 * b3 / I[2], j = -(1.15) * vy / kk;
  const tl = Math.hypot(vx, vz), jt = tl > 1e-3 ? Math.min(0.35 * j, tl / kk) / tl : 0;
  const ix = -vx * jt, iy = j, iz = -vz * jt;
  V[0] += ix / sp.mass; V[1] += iy / sp.mass; V[2] += iz / sp.mass;
  const tq: Vec3 = [py * iz - pz * iy, pz * ix - px * iz, px * iy - py * ix];
  const d1 = vdot(tq, c.right) / I[0], d2 = vdot(tq, c.up) / I[1], d3 = -vdot(tq, c.fwd) / I[2];
  W[0] += c.right[0] * d1 + c.up[0] * d2 - c.fwd[0] * d3; W[1] += c.right[1] * d1 + c.up[1] * d2 - c.fwd[1] * d3; W[2] += c.right[2] * d1 + c.up[2] * d2 - c.fwd[2] * d3;
  const side = vdot([px, py, pz], c.right);
  hitAt(c, -vy, harm, side, -vdot([px, py, pz], c.fwd), side > 0 ? 1 : -1, vdot([px, py, pz], c.up), 0, 1, 0, Infinity);
}

// A fence's post that gives way (the plan's Z, 2026-12-15): of the things beside the road the user chose the fences'
// posts alone. A post struck faster than POST_HOLDS breaks: it is gone for the rest of the car's run (Car.broken), and
// it takes from the car, along the way out of it, what breaking it and throwing it take, J = POST_WORK / v + POST_MASS v
// (the work to break it spent over the way the car goes, and the momentum of the post, thrown at the car's speed), and
// never more than stops the car there. The numbers: FHWA's eligibility letter SS-46, a single western red cedar post of
// 102 by 152 mm, unmodified, struck by a bogie in weak soil (search summaries of 2026-12-15), measured the change of
// speed at 1.6 and 1.0 m/s; the bogie taken as NCHRP 350's 820 kg at 35 and 100 km/h (from memory; SS-50's was 839 kg at
// 36.3 and 100.4), the slower giving the more, as this law has it (the work counts most at low speed), and J = 820 Δv
// at 9.7 and 27.8 m/s gives POST_WORK 11 kJ and POST_MASS 15 kg, the mass of such a post (the other pairing would need
// 42 kg). A fence's post here is 14 cm across, the cedar post's section, and 1.8 m long with its foot in the ground, 14
// kg of wood at 500 kg/m³ (from memory): so the work is the cedar post's, and the mass its own. POST_HOLDS and POST_HURT are chosen: a car slower than 3 m/s is stopped by a post as by a tree, and a post
// that breaks hurts the car as a hit at a quarter of the speed it came at (at 20 m/s as a hit at 5).
export const POST_HOLDS = 3, POST_WORK = 11000, POST_MASS = 14, POST_HURT = 0.25;

/** A fence's post at `o` in Obstacles.list, met by a car's circle (ox, oz) along (nx, nz) out of it: whether it broke,
 *  which it does if the car comes at it faster than POST_HOLDS. */
function breaks(c: Car, o: number, ox: number, oz: number, nx: number, nz: number, harm: number): boolean {
  const sp = c.spec, V = c.vel, W = c.w, I = sp.I, RC = sp.bumperR;
  const px = ox - nx * RC, py = sp.bumperY, pz = oz - nz * RC;
  const vx = V[0] + W[1] * pz - W[2] * py, vz = V[2] + W[0] * py - W[1] * px, vn = vx * nx + vz * nz;
  if (-vn <= POST_HOLDS) return false;
  const cxn: Vec3 = [py * nz, pz * nx - px * nz, -py * nx];
  const b1 = vdot(cxn, c.right), b2 = vdot(cxn, c.up), b3 = -vdot(cxn, c.fwd);
  const kk = 1 / sp.mass + b1 * b1 / I[0] + b2 * b2 / I[1] + b3 * b3 / I[2];
  const j = Math.min(-vn / kk, POST_WORK / -vn + POST_MASS * -vn), ix = nx * j, iz = nz * j;
  V[0] += ix / sp.mass; V[2] += iz / sp.mass;
  const tq: Vec3 = [py * iz, pz * ix - px * iz, -py * ix];
  const d1 = vdot(tq, c.right) / I[0], d2 = vdot(tq, c.up) / I[1], d3 = -vdot(tq, c.fwd) / I[2];
  W[0] += c.right[0] * d1 + c.up[0] * d2 - c.fwd[0] * d3; W[1] += c.right[1] * d1 + c.up[1] * d2 - c.fwd[1] * d3; W[2] += c.right[2] * d1 + c.up[2] * d2 - c.fwd[2] * d3;
  c.broken.add(o);
  c.events.push({ type: 'broke', at: o, v: -vn });
  hitAt(c, -vn * POST_HURT, harm, vdot([px, py, pz], c.right), -vdot([px, py, pz], c.fwd), px * nz - pz * nx > 0 ? 1 : -1, vdot([px, py, pz], c.up), nx, 0, nz, c.st.obst.list[o + 2]!);
  return true;
}

/** A car's circle (ox, oz from its centre of mass) against something that does not move, which it is `pen` m into
 *  along the way (nx, nz) out of it: the car is pushed out, and if it was going in, struck; `harm` of the hit's speed
 *  hurts it (Options.harm). */
function meet(c: Car, ox: number, oz: number, nx: number, nz: number, pen: number, harm: number, wide: number): void {
  const sp = c.spec, P = c.pos, V = c.vel, W = c.w, I = sp.I, RC = sp.bumperR;
  // contact point from the centre of mass, at about bumper height
  const px = ox - nx * RC, py = sp.bumperY, pz = oz - nz * RC;
  const vx = V[0] + W[1] * pz - W[2] * py, vz = V[2] + W[0] * py - W[1] * px, vn = vx * nx + vz * nz;
  P[0] += nx * pen; P[2] += nz * pen;
  if (vn >= 0) return;
  // r x n, in car axes, for the effective mass
  const cxn: Vec3 = [py * nz, pz * nx - px * nz, -py * nx];
  const b1 = vdot(cxn, c.right), b2 = vdot(cxn, c.up), b3 = -vdot(cxn, c.fwd);
  const kk = 1 / sp.mass + b1 * b1 / I[0] + b2 * b2 / I[1] + b3 * b3 / I[2], j = -(1.15) * vn / kk;
  const tx = vx - nx * vn, tz = vz - nz * vn, tl = Math.hypot(tx, tz), jt = tl > 1e-3 ? Math.min(0.35 * j, tl / kk) / tl : 0;
  const ix = nx * j - tx * jt, iz = nz * j - tz * jt;
  V[0] += ix / sp.mass; V[2] += iz / sp.mass;
  const tq: Vec3 = [py * iz, pz * ix - px * iz, -py * ix];
  const d1 = vdot(tq, c.right) / I[0], d2b = vdot(tq, c.up) / I[1], d3 = -vdot(tq, c.fwd) / I[2];
  W[0] += c.right[0] * d1 + c.up[0] * d2b - c.fwd[0] * d3; W[1] += c.right[1] * d1 + c.up[1] * d2b - c.fwd[1] * d3; W[2] += c.right[2] * d1 + c.up[2] * d2b - c.fwd[2] * d3;
  hitAt(c, -vn, harm, vdot([px, py, pz], c.right), -vdot([px, py, pz], c.fwd), px * nz - pz * nx > 0 ? 1 : -1, vdot([px, py, pz], c.up), nx, 0, nz, wide);
}

/** A hit at `hit` m/s, at x to the right of, y over and z behind the centre of mass, turning the car the way `turn`
 *  says: an event, and `harm` of it (Options.harm) hurts the car. (nx, ny, nz), in the world, is the way it pushes the
 *  car, and `wide` how wide the thing it met is (Dent). */
function hitAt(c: Car, hit: number, harm: number, x: number, z: number, turn: number, y: number, nx: number, ny: number, nz: number, wide: number): void {
  const hurt = hit > 1 ? partsNow(c, hit) : null, ev: CarEvent | null = hurt ? { type: 'hit', v: hit, hurt } : null;
  if (ev) c.events.push(ev);
  const hurts = hit * harm;
  if (hurts > 2.5) {
    c.damage = Math.min(1, c.damage + clamp((hurts - 2.5) * BODY_HIT, 0, 0.5));
    struck(c, hurts, x, z, turn);
    const R = c.right, U = c.up, F = c.fwd, dent = dentOf(c, x, y, z, nx * R[0] + ny * R[1] + nz * R[2], nx * U[0] + ny * U[1] + nz * U[2], -(nx * F[0] + ny * F[1] + nz * F[2]), wide, clamp((hurts - 2.5) * BODY_HIT, 0, 0.5));
    if (ev?.type === 'hit') ev.dent = dent;
  }
  if (hurt) hurtSince(c, hurt);
}

/** Keeps a blow on the bodywork (Parts.dents) at (x, y, z) of the car, pushing it along (nx, ny, nz) of its axes, and
 *  returns it. The list is replaced; when it is full the blow takes the place of the least, if it is more. */
function dentOf(c: Car, x: number, y: number, z: number, nx: number, ny: number, nz: number, wide: number, share: number): Dent {
  const R = c.right, U = c.up, F = c.fwd;
  const dent: Dent = { x, y, z, nx, ny, nz, ax: R[1], ay: U[1], az: -F[1], wide, share };
  c.parts.dents = withDent(c.parts.dents, dent);
  hitFaces(c.parts.faces, nx, ny, nz, z, c.spec.b, share);
  return dent;
}
/** The list of blows with one more: at the end, or once it holds MOST_DENTS in the place of the least, if it is more
 *  (else the list as it was). A new list: the one given is not changed. */
export function withDent(was: readonly Dent[], dent: Dent): readonly Dent[] {
  if (was.length < MOST_DENTS) return [...was, dent];
  let least = 0;
  for (let i = 1; i < was.length; i++) if (was[i]!.share < was[least]!.share) least = i;
  return was[least]!.share < dent.share ? [...was.slice(0, least), ...was.slice(least + 1), dent] : was;
}

/** A car's three circles (as collideObstacles has them) against the walls (stage.ts: Walls): each wall is met as a
 *  circle of its r at the point of its line nearest the circle's middle, so its ends are round. Only the cell that
 *  the circle's middle is in is read: a wall is listed in every cell within its r and WALL_REACH of it. */
function collideWalls(c: Car, harm: number, dt: number): void {
  const wl = c.st.walls, L = wl.list, tops = wl.top;
  if (!L.length) return;
  const sp = c.spec, P = c.pos, RC = sp.bumperR;
  for (let k = -1; k <= 1; k++) {
    const ox = c.fwd[0] * k * sp.bumperStep, oz = c.fwd[2] * k * sp.bumperStep, cx = P[0] + ox, cz = P[2] + oz;
    const l = wl.map.get(Math.floor(cx / wl.cell) + Math.floor(cz / wl.cell) * wl.w); if (!l) continue;
    let low = NaN;
    for (let m = 0; m < l.length; m++) {
      const o = l[m]!, ax = L[o]!, az = L[o + 1]!, ex = L[o + 2]! - ax, ez = L[o + 3]! - az, e2 = ex * ex + ez * ez;
      const t = e2 > 0 ? clamp(((cx - ax) * ex + (cz - az) * ez) / e2, 0, 1) : 0;
      const dx = cx - (ax + ex * t), dz = cz - (az + ez * t), rr = RC + L[o + 4]!, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      // the wall's top at the point of its line nearest the circle: between its two ends' (a house's has none)
      const t0 = tops?.[o / 5 * 2], t1 = tops?.[o / 5 * 2 + 1];
      if (t0 !== undefined && t1 !== undefined && t0 !== Infinity && t1 !== Infinity) {
        const top = t0 + (t1 - t0) * t;
        if (low !== low) low = lowestOver(c, k);
        const was = over(c, low, top, ox, oz, harm, dt);
        if (was === OVER) continue;
        if (was === LANDED) { low = top; continue; }
      }
      if (d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      meet(c, ox, oz, dx / d, dz / d, rr - d, harm, Infinity);
    }
  }
}

/** The offset of a road's swept line at s, m to the right of its middle. */
function lineOffset(st: Stage, s: number): number {
  const l = st.patch!.line, f = clamp(s / DS, 0, st.n - 1.001), i = Math.floor(f);
  return l[i]! + (l[i + 1]! - l[i]!) * (f - i);
}

// A driver for the tests, the menu and the run-off after the finish. Its times and its speeds were chosen on Earth:
// here it looks as far ahead, and answers a speed that is as wrong for the gravity as hard, as it does there.
export function autoDrive(c: Car, pace: Pace, skill: number): Input {
  const st = c.st, k = c.speedScale, v = Math.max(0, c.speedF), ahead = c.s + 7 + v * (0.42 / k), q = roadAt(st, ahead);
  // on a road with a surface map it keeps to the swept line, where the grip is
  const off = st.patch ? lineOffset(st, ahead) : 0;
  const dx = q.x - q.tz * off - c.pos[0], dz = q.z + q.tx * off - c.pos[2];
  const ang = Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz);
  const lock = steerLock(c, v);
  const i = clamp(Math.round((c.s + 3 + v * (0.2 / k)) / DS), 0, st.n - 1), vt = pace.vref[i]! * skill;
  // Asking for more than full lock, the car is not turning as the road does: the tyres are spending their grip on
  // the throttle. A driver lifts, so that they have grip to turn with: all of it at twice full lock.
  const want = ang / lock * 1.3, lift = clamp(2 - Math.abs(want), 0, 1);
  return {
    steer: clamp(want, -1, 1), analog: true, handbrake: false,
    throttle: clamp((vt - v) * (0.6 / k), 0, 1) * lift, brake: v > vt + 0.5 * k ? clamp((v - vt) * (0.3 / k), 0, 1) : 0,
  };
}
