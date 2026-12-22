// A vehicle: every number that describes the car and not the world it drives in. The simulation takes it as an
// input, next to the environment. Axes: +X right, +Y up, +Z back. Lengths in metres from the centre of mass.

import { DEG, SIGMA, type Vec3 } from './util.ts';
import { EARTH, LHS_1140_B, MARS, MOON, STAR_UP, TITAN, type Environment } from './environment.ts';
import type { Surface, Zoned } from './stage.ts';

/** How one tyre grips one kind of ground.
 *  mu: peak grip.  tanAp: tangent of the slip angle at the peak.  kp: slip ratio at the peak.
 *  fall: grip left when sliding hard.  rr: rolling resistance, a share of the load, with the give of the ground. In
 *  snow over a firm floor (the verge's and the deep snow off a snow course's road: stage.ts, Layer) it is that of a
 *  wheel that follows in a rut, 0.017 (Richmond, CRREL Report 95-7, 1995), and a wheel that leads is held besides by
 *  the work of pressing the snow; until 2026-12-14 it was 0.06 on the verge, besides 40 N per m/s, and 0.16 in the
 *  deep snow (chosen, and from Richmond's equation 4). */
export interface TyreGrip { mu: number; tanAp: number; kp: number; fall: number; rr: number }
/** The tyre fitted for one surface. */
/** A tyre made for one surface grips the road of another (past a change of surface) as that surface's own tyre does,
 *  less this share (chosen: a gravel tyre on tarmac, or a tarmac tyre on gravel, is worse than the right one). */
export const OTHER_SURFACE = 0.9;
export interface Tyre {
  /** Grip on the three zones of a stage: road, verge, off the road; and on a road past a change of surface, which the
   *  car's tyre takes from the other surface's tyre, and in a ploughed field and on moor, where the soil sets the grip
   *  and the tyre the shape of its slip curve, as off the road (physics.ts: tyreOn). */
  grip: Zoned<TyreGrip>;
  /** The wheel load, in N, at which the grip is 1.0 times mu. More load gives less, less load gives more. */
  load: number;
  /** The grip that the reference speeds count on, for the road. */
  pace: number;
}
/** Springs, dampers and anti-roll bars for one surface.
 *  cgH: height of the centre of mass at rest, under the gravity the setup was made for.  kf, kr: spring rates, N/m.
 *  cb, cr: damping in bump and in rebound, N per m/s.  bump: travel from rest to the bump stop.  arbF, arbR: anti-roll bars, N/m. */
export interface Setup { cgH: number; kf: number; kr: number; cb: number; cr: number; bump: number; arbF: number; arbR: number }

/** A part of the car that heat goes into and leaves: a brake, whose disc takes the heat of the pads' friction, or an
 *  electric motor with its coolant. The heat leaves by the air that the car's speed blows over it (forced
 *  convection), by the air that rises from it (natural convection) and by radiation.
 *  cap: heat capacity, J/K.
 *  hA: W/K that moving air takes away, in air of 1.2 kg/m³ at 30 m/s. It goes with (density × speed) to the power 0.8.
 *  still: W/K that still air takes away, in air of 1.2 kg/m³ under 9.81 m/s². It goes with the square root of the
 *    density and the fourth root of the gravity, since warm air rises because it is lighter.
 *  eA: the area that radiates, m², times its emissivity.
 *  hot: K above which the part does less; limit: K at which it does least, and least: what it does there, as a share
 *    of what it does cold. A brake's pads lose their friction (fade); a motor's inverter gives it less current. */
export interface Thermal { cap: number; hA: number; still: number; eA: number; hot: number; limit: number; least: number }
/** A tyre's tread as a part that heat goes into, as a Thermal's first four numbers say, with the share of the heat of
 *  its sliding that goes into it (the rest goes into the ground), and for each surface's compound, how it grips by its
 *  temperature (TyreWindow). */
export interface TyreHeat { cap: number; hA: number; still: number; eA: number; slide: number; window: Record<Surface, TyreWindow> }
/** How a compound grips by its temperature, in kelvin above the air it is made for: all of its grip from `warm` up to
 *  `hot`; below `warm` less, in a straight line to `cold` of it at the air's temperature; above `hot` less, in a
 *  straight line to `least` of it at `limit`. */
export interface TyreWindow { warm: number; cold: number; hot: number; limit: number; least: number }
/** How a tyre's tread wears: by the work of its sliding over the ground, as rubber wears by the energy that its
 *  friction gives up (Schallamach's and Grosch's law of abrasion; arXiv 2503.19494, a review, through a search
 *  summary), and not on soft ground, where the ground shears and not the tread (as its heat: physics.ts).
 *  life: the work of sliding, J, that wears a tread from new to its wear bars.
 *  lost: for the surface the tyre is made for, the share of its grip that a tread worn to its bars has lost. A tread
 *    worn the share t of the way has lost lost · t² of it: little until the tread is low (chosen). */
export interface TyreWear { life: number; lost: Record<Surface, number> }

/** Where the air pushes on the body, when that is not at the centre of mass. */
export interface Aero {
  /** The height above the centre of mass of the line along which the drag acts, m: about the middle of the car's
   *  frontal area. Drag above the centre of mass pitches the nose up, and takes load off the front wheels. */
  dragY: number;
  /** Of the body's downforce, the share that the front axle carries. */
  downFront: number;
}

/** A rear wing: a short wing with end plates, upside down, so that it pushes the car down. Its downforce is
 *  ½ ρ v² `area` c, along the car's up axis, from the air that comes at it in the car's plane of pitch, where
 *  c = `cl` − wingSlope α, held to ±`clMax`, and α is the angle at which that air comes up at it from below (since
 *  2026-12-21: the wing meets the air at an angle, docs/notes/driving.md); its drag is ½ ρ v² `area`
 *  (`cd0` + c² / (π e `aspect`)), the drag of its profile and the drag that its downforce induces, with e = WING_E for
 *  a wing with end plates. Both act at `y` above and `z` behind the centre of mass. `cl` is its setting, what it gives
 *  with the air along the car, from 0 (flat) to `clMax` (steep, before it stalls): the driver's setup. */
export interface Wing { area: number; aspect: number; cd0: number; clMax: number; cl: number; y: number; z: number }
/** The span efficiency of a short wing with end plates. */
export const WING_E = 0.85;
/** How fast a wing's lift coefficient grows with the angle at which the air meets it, per radian: a thin aerofoil's
 *  2π (thin-aerofoil theory), less what the wing's ends take from a wing of this aspect ratio, by the lifting-line
 *  theory with the span efficiency that its induced drag has (WING_E): 2π / (1 + 2 / (e A)). For the kit's wing,
 *  4.13 a radian, 0.072 a degree. */
export const wingSlope = (w: Wing): number => 2 * Math.PI / (1 + 2 / (WING_E * w.aspect));

/** What the air does to a car from the side, by R. H. Heald's measurements of a car's model at every 10° from a head wind to
 *  a tail wind (US Bureau of Standards, J. Research 13, 1934, RP749, figures 2 and 4, model A, an ordinary car of its time;
 *  read off the figures, 2026-12-22). Square on, its side force is that of a drag area of `area` times its length and its
 *  height over the ground (2.7 times its frontal area, taken as his 25 ft² for a car of 15 ft). At an angle α it goes about
 *  as sin α: his is 1.27 times that at 10 to 20°, 1.4 at 30°, and as much from 80 to 160°; a modern car's rises about as
 *  the sine does (0.03 to 0.045 a degree on the frontal area, from memory). It acts `ahead` cos α - `back` of the car's
 *  length ahead of the middle between the axles: so a side wind turns the nose with the wind, and one from behind the
 *  tail (his: 0.15 at 10°, 0.10 at 30°, -0.04 square on, -0.14 at 140°). The lift that a side wind gives is left out. */
export const SIDE_AIR = { area: 0.73, ahead: 0.15, back: 0.03 } as const;

/** The floor of an aero kit: a splitter under the front bumper, a flat floor and a diffuser behind the rear axle. It
 *  presses the car down with ½ ρ v² `clA`, from the air that comes at it from in front, only while the car is on its
 *  wheels, by the share of them on the ground: a floor presses down by the air it speeds up between itself and the
 *  ground, so off the ground it does nothing. It acts at `z` behind the centre of mass, and drags with ½ ρ v² `cdA`
 *  at the centre of mass. */
export interface Floor { clA: number; cdA: number; z: number }

/** What every vehicle has, whatever turns its wheels: the body, the wheels and their differentials, the brakes, the
 *  steering, the air, the suspension and the tyres, and the numbers of the reference speeds. */
interface Body {
  /** `id` is for the address and the code, `name` for the driver. */
  id: string; name: string;
  /** The world that a car made for one world is made for (its id), where alone it is offered (AL of docs/PLAN.md:
   *  WORLD_CARS); none for a car that is offered on every world where it runs. */
  home?: string;
  /** A car built with no aero kit, which withKit leaves as it is: one made for a world with no air for it. */
  bare?: boolean;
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
  /** The inertia of each wheel with its tyre, its hub and its brake disc about its axle, kg m². */
  wheelI: number;
  /** The axis about which the engine's crankshaft, or the electric motors' rotors, turn, in car axes, pointing the way
   *  of their spin (right-handed) when they drive the car forward: [0, 0, 1] for an engine that lies along the car and
   *  turns clockwise as seen from the front, [-1, 0, 0] for one that lies across it and turns as the wheels do. What
   *  speeds them up or slows them down turns the body the other way, as it does for the wheels. */
  spinAxis: Vec3;
  /** The differential of each axle, with a viscous coupling across it: between the front wheels (F) and between the
   *  rear wheels (R). N m per rad/s of difference in speed, and the most that the coupling passes, N m. Nothing for
   *  an open differential, and for one that the car does not have. */
  diffF: number; diffFMax: number; diffR: number; diffRMax: number;
  // ---- steering, air, brakes ----
  maxLock: number;
  /** Drag area and lift area (pointing down), m². */
  cdA: number; clA: number;
  /** Where the air pushes on the body. With none, the drag and the downforce act at the centre of mass. */
  aero?: Aero;
  /** A rear wing, if one is fitted (withWing): alone, or as part of the aero kit (withKit). */
  wing?: Wing;
  /** The floor of the aero kit, if it is fitted (withKit). */
  floor?: Floor;
  /** A fan car's fans (FAN_CAR). */
  fan?: Fan;
  /** Brake torque per wheel at full pedal, N m. The handbrake adds to the rear. */
  brakeF: number; brakeR: number; handbrake: number;
  /** Each front brake and each rear brake as a part that heat goes into. */
  brakeHeatF: Thermal; brakeHeatR: Thermal;
  // ---- suspension and tyres ----
  /** Stiffness of the bump stops, N/m. */
  bumpStop: number;
  /** The gravity the setups were made for. Under it the car rests at cgH. The springs keep their length in any
   *  other gravity, so the car rests higher or lower there. */
  setupGravity: number;
  setups: Record<Surface, Setup>;
  tyres: Record<Surface, Tyre>;
  /** The tyres' treads as parts that heat goes into, and how each compound grips by its temperature; with none, the
   *  tyres' temperature is not followed (RALLY_CAR, which the reference holds). */
  tyreHeat?: TyreHeat;
  /** How the tyres' treads wear; with none they do not (RALLY_CAR, which the reference holds). */
  wear?: TyreWear;
  /** The tyres fitted, by the surface they are made for: with none, the stage's own (the reference's). On another
   *  surface's road they grip as that surface's own tyre does, less a tenth (OTHER_SURFACE), and their compound
   *  grips by its own heat window (physics.ts: tyreOn). A rally fits one set for each loop (src/game/rally.ts). */
  fitted?: Surface;
  /** What its tyres are made of, where that is not the world's own (tyreMaterialOf): a car on a portal track keeps one
   *  kind through every world, the kind its coldest needs (src/game/choice.ts: resolve). */
  shod?: TyreMaterial['id'];
  // ---- for the reference speeds ----
  /** The power, in W, and the top speed, in m/s, that the reference speeds count on, and the share of the tyres'
   *  pace grip that they count on under power: less for a car that drives one axle. */
  pacePower: number; paceTop: number; paceTraction: number;
}

/** A car with an engine that burns its fuel in the oxygen of the air, a clutch and a gearbox, and one shaft to the
 *  wheels, which a differential between the axles shares out. */
export interface CombustionVehicle extends Body {
  powertrain: 'combustion';
  engineI: number;
  /** What the engine holds back with the throttle closed, and above the redline: N m, and N m more per rpm. */
  engineBrake: number; engineBrakeRpm: number;
  /** Torque at full throttle, in air with the oxygen of `oxygen`, as points to draw a line through. */
  torque: [rpm: number, nm: number][];
  /** Of that torque, the share that waits for the turbo to spin up. Nothing for an engine with no turbo. */
  turbo: number;
  /** The density of the oxygen in the air that the engine is tuned for, kg/m³. Where there is less, every stroke
   *  burns less fuel and the engine gives less torque, in proportion; where there is too little for the engine to
   *  turn itself at idle, it does not run. */
  oxygen: number;
  idle: number; redline: number;
  /** The automatic gearbox shifts up above shiftUp, and down below shiftDown if the lower gear then turns slower than shiftDownTo. */
  shiftUp: number; shiftDown: number; shiftDownTo: number;
  gears: number[]; reverse: number; final: number;
  /** Of the torque, the share that goes to the front axle: a half for four-wheel drive, nothing for rear-wheel drive,
   *  all of it for front-wheel drive. */
  driveFront: number;
  /** The differential between the axles and its viscous coupling, as for the axles' differentials. */
  diffC: number; diffCMax: number;
}

/** An electric motor that drives one axle through a fixed reduction gear and the axle's differential. Below its base
 *  speed it gives its torque, above it its power, and at maxRpm nothing more. With the throttle closed it brakes the
 *  axle as a generator. */
export interface Motor {
  /** The most torque, N m, and power, W, that the motor gives, and the speed at which it gives nothing more, rpm. */
  torque: number; power: number; maxRpm: number;
  /** Turns of the motor for one turn of the wheels. */
  ratio: number;
  /** Of the rotor, kg m². */
  inertia: number;
  /** With the throttle closed: the most torque, N m, and power, W, that the motor takes back. */
  regenTorque: number; regenPower: number;
  /** Of the power through the motor and its inverter, the share that is not lost as heat in them: of the power drawn
   *  from the battery when it drives, of the power taken from the wheels when it brakes. */
  efficiency: number;
  /** The motor with its coolant and radiator, as a part that its losses go into. `hA` is the radiator's, through which
   *  the air comes at the car's speed or its fan's (physics.ts: RADIATOR_FAN_AIR), and which a hole in it takes from;
   *  `still` and `eA` are the motor's housing's, in still air and radiating, whatever the radiator. */
  heat: Thermal;
}

/** A car driven by electric motors, one on each driven axle, with no clutch, no gearbox and nothing between the axles.
 *  It needs no air. */
export interface ElectricVehicle extends Body {
  powertrain: 'electric';
  /** The motor of each axle, or null for an axle that no motor drives. */
  front: Motor | null; rear: Motor | null;
  /** The battery that the motors draw from and give back to; with none, its charge is not followed. */
  battery?: Battery;
  /** The fastest that the inverters let the wheels turn backwards, m/s at the tread, so that the driver keeps control
   *  of a car that backs (physics.ts: backShare). A motor turns either way alike, so without it the car would back as
   *  fast as it goes forward; a road car's software holds it to 24 km/h (Tesla's Model X, its owner's manual, as a
   *  search on 2026-12-14 gave it). Racing rules ask only that a car can back (Formula E's technical regulations
   *  2025-26, article 9.4, read). */
  reverseTop: number;
  /** A panel that faces the sky, where the car is made for a world whose air cannot carry its motors' heat
   *  (withSkyPanel); with none, none. */
  skyPanel?: SkyPanel;
}
/** A panel that faces the sky (SKY_PANEL): the area, m², that the front motor's coolant goes through and the rear's,
 *  and its width and length, m, as it stands over the roof. */
export interface SkyPanel { front: number; rear: number; width: number; length: number }
/** A battery: what it holds, J; the share of that below which it gives less than all its power, and above which it
 *  takes back less than all the motors offer; and the share it holds at the start. */
export interface Battery {
  capacity: number; low: number; high: number; start: number;
  /** The pack as a part that heat goes into, and what it does by its temperature; with none, its temperature is not
   *  followed, and it gives and takes all whatever the world's is. */
  heat?: BatteryHeat;
}
/** A battery's pack, all its cells at one temperature, in its insulated case.
 *  cap, hA, still, eA: as a Thermal's: what gets through the case to the world.
 *  loss: of the power that goes through the pack, out or in, the share that its resistance turns to heat in it. (The
 *    charge is counted where the motors draw it: this heat is not taken from it.)
 *  heater: W that its heater draws from the charge and warms the cells with, while they are colder than `take[1]`.
 *  hold: K, the coldest and the warmest that the pack is when a stage starts: while the car stands it is plugged in,
 *    and its management warms or cools it.
 *  give: K, where a cold pack gives the motors no current, and from where up it gives all; in between, in a straight
 *    line. take: the same for what it takes back from them: cold cells take a charge worse than they give one.
 *  hot, limit: K above which it gives and takes less, and at which nothing. */
export interface BatteryHeat {
  cap: number; hA: number; still: number; eA: number; loss: number; heater: number;
  hold: readonly [coldest: number, warmest: number]; give: readonly [none: number, all: number]; take: readonly [none: number, all: number]; hot: number; limit: number;
}
const packShare = (h: BatteryHeat, t: number, w: readonly [number, number]): number =>
  (t >= w[1] ? 1 : t <= w[0] ? 0 : (t - w[0]) / (w[1] - w[0])) * (t <= h.hot ? 1 : t >= h.limit ? 0 : (h.limit - t) / (h.limit - h.hot));
/** Of the current that the motors ask for, the share that a pack at t K gives; and of what they offer back, the share
 *  that it takes. Exactly 1 from `give[1]` (`take[1]`) to `hot`. */
export const packGives = (h: BatteryHeat, t: number): number => packShare(h, t, h.give);
export const packTakes = (h: BatteryHeat, t: number): number => packShare(h, t, h.take);
/** The temperature of the pack when a stage starts in a world at `temperature` K: the world's, within what the pack
 *  is held at while the car stands. */
export const packStart = (h: BatteryHeat, temperature: number): number => Math.min(h.hold[1], Math.max(h.hold[0], temperature));
/** Of its motors' power, the share that a car has as it starts in a world at `temperature` K: what its pack gives at
 *  the temperature it starts at. 1 for a car with an engine, and for a pack whose temperature is not followed. The
 *  pace takes it, as it takes an engine's breath. */
export function packPace(vehicle: Vehicle, temperature: number): number {
  const h = vehicle.powertrain === 'electric' ? vehicle.battery?.heat : undefined;
  return h ? packGives(h, packStart(h, temperature)) : 1;
}

export type Vehicle = CombustionVehicle | ElectricVehicle;

/** Of the torque the engine could give in this air, the share it does give: 1 in the air it is tuned for. An electric
 *  car needs no air. */
export function breath(vehicle: Vehicle, oxygen: number): number {
  return vehicle.powertrain === 'electric' ? 1 : Math.min(1, oxygen / vehicle.oxygen);
}

/** The oxygen of Earth's air, for which the combustion engines here are tuned. */
const EARTH_OXYGEN = EARTH.oxygen;

const grip = (mu: number, apDeg: number, kp: number, fall: number, rr: number): TyreGrip => ({ mu, tanAp: Math.tan(apDeg * DEG), kp, fall, rr });

// Brake discs of cast iron, which takes about 500 J per kg and kelvin between 20 and 600 °C. The name is the
// diameter in mm, and V for a vented disc, which the air also cools from inside through its vanes. A vented disc of
// 300 mm weighs about 7 kg; at 30 m/s air takes some 170 W/(m² K) from the 0.2 m² of its faces and vanes, and still air
// about 10. Oxidised iron radiates with an emissivity of about 0.8, from the faces that the pads and the wheel do
// not cover. kg: the disc's mass; area: of its faces and vanes, m². The pads of a rally car keep their friction up to
// about 650 °C and fade above it, to some 60% at 800 °C.
const disc = (kg: number, area: number, vented: boolean): Thermal => ({
  cap: kg * 500, hA: area * (vented ? 175 : 150), still: area * 10, eA: area * (vented ? 0.35 : 0.5) * 0.8, hot: 923, limit: 1073, least: 0.6,
});
/** A motor's windings are insulated to class H, 180 °C: the inverter takes the current back from 150 °C, and at 180 °C
 *  gives none. Its temperature here is that of the motor and its coolant as one; the windings are hotter at full
 *  power, which this does not show. */
const WINDINGS = { hot: 423, limit: 453, least: 0 };

/** A radiator for a world whose air cannot carry the motors' heat away: a panel on the car that faces the sky, through
 *  which the motors' coolant goes on a loop of its own while a motor is warm (as the radiator's fan runs: physics.ts,
 *  RADIATOR_FAN_ON), and which gives their heat off as light to the sky, as a spacecraft's radiator does. As the user
 *  asked on 2026-12-20 ("Can we create a Moon/Mars specific radiator that would actually help?"). It is fitted to
 *  every electric car made for a world whose air is thinner than `air` kg/m³ (chosen: a tenth of Earth's), whatever it
 *  is set up for, as the world's tyres are (withSkyPanel; choice.ts: resolve): on the Moon and Mars, not under their
 *  domes. A hole in the radiator does not drain it.
 *  e, a: what it gives off of its heat, as a share of what a black body does, and what it takes in of the star's light
 *    (its emittance and its solar absorptance): 0.8 and 0.08, an optical solar reflector's, silver behind glass (the
 *    typical values of a patent for one, through a search's summary). The Lunar Roving Vehicle's radiators took in
 *    about 7% of the sunlight (Creel, TFAWS 2006, through a search's summary).
 *  share, at: its size, in proportion to each motor's power, so that it gives off what the motor loses at `share` of
 *    its power with the coolant at `at` K, by day on Mars, where it does the least of the two worlds: its sky taken at
 *    the air's temperature, more than it gives (Perseverance measured less of the sky's light than the models give; no
 *    figure was found), and the star 51° up. share 0.5, chosen: about what a motor gives for long, against its peak.
 *    at 393 K, 120 °C, chosen: well under the 150 °C where the motors are held back (WINDINGS).
 *  most, wide: it stands over the roof, on four posts, at most 1.5 m wide (the car's width at its waist is 1.58 m) and
 *    2.5 m² in all, 1.67 m long (chosen: as much as the roof carries, as it is drawn: render/car-body.ts); square while
 *    it is narrower. A car with more power has hotter motors, as the driver who asks for it gets (DRIVE_STEPS): four
 *    times the electric car's on Mars would want 8.9 m².
 *  kg, up: its mass, 6 kg a square metre with its frame, its lines and its posts (since 2026-12-20, as the user asked:
 *    chosen between a pumped loop's on a space station, 7.8 kg/m², Space Station Freedom's radiator for its solar
 *    arrays, and a panel of heat pipes', 3.1 to 3.3 kg/m², a NASA report: both through a search's summary); 3.8 kg on
 *    the electric car on the Moon, 13 kg on Mars. It is a plate `up` m above the centre of mass (the roof's height,
 *    1.45 m, less the centre of mass's, about 0.5 m), over it, in the moments of inertia; where it raises the centre of
 *    mass (1 cm on Mars) and how far the springs settle under it are left out, as the aero kit's are (kitInertia).
 *  The panel is at the coolant's temperature. Its drag in Mars's air, the dust that settles on it (the LRV's had
 *  covers against it, and the crews brushed them) and what Mars's air takes from it are left out. */
export const SKY_PANEL = { air: 0.12, e: 0.8, a: 0.08, share: 0.5, at: 393, most: 2.5, wide: 1.5, kg: 6, up: 0.95 } as const;
/** What a square metre of the panel takes in, W, on `env` at its hour: the sky's light, as from a black body at the
 *  air's temperature or, where there is no air, none (the black sky's 3 K is left out), and the star's at its height. */
export function skyIn(env: Pick<Environment, 'airDensity' | 'temperature' | 'star' | 'conditions'>): number {
  const sky = env.airDensity > 0 ? env.temperature : 0;
  return SKY_PANEL.e * SIGMA * sky * sky * sky * sky + SKY_PANEL.a * (env.star ?? 0) * STAR_UP[env.conditions?.hour ?? 'day'];
}
/** The panel's area, m², that a motor's power asks for on `env` (SKY_PANEL), or 0 where the world's air carries its
 *  heat; before what the roof holds (withSkyPanel). */
export function skyPanelOf(m: Motor, env: Pick<Environment, 'airDensity'>): number {
  if (!(env.airDensity < SKY_PANEL.air)) return 0;
  const T = SKY_PANEL.at, gives = SKY_PANEL.e * SIGMA * T * T * T * T - skyIn(MARS);
  return SKY_PANEL.share * m.power * (1 / m.efficiency - 1) / gives;
}
/** The vehicle with the panel that faces the sky that `env` asks for (SKY_PANEL): each motor's share as its power asks,
 *  all of it held to what the roof carries, and its mass and moments of inertia. A car with an engine, a world whose
 *  air carries the motors' heat and a car that has a panel already: the vehicle itself. */
export function withSkyPanel<V extends Vehicle>(vehicle: V, env: Pick<Environment, 'airDensity'>): V {
  if (vehicle.powertrain !== 'electric' || vehicle.skyPanel) return vehicle;
  const f = vehicle.front ? skyPanelOf(vehicle.front, env) : 0, r = vehicle.rear ? skyPanelOf(vehicle.rear, env) : 0, asked = f + r;
  if (!(asked > 0)) return vehicle;
  const k = Math.min(1, SKY_PANEL.most / asked), area = asked * k, width = Math.min(SKY_PANEL.wide, Math.sqrt(area)), length = area / width;
  const m = area * SKY_PANEL.kg, h = SKY_PANEL.up, I = vehicle.I;
  return {
    ...vehicle, skyPanel: { front: f * k, rear: r * k, width, length }, mass: vehicle.mass + m,
    I: [I[0] + m * (length * length / 12 + h * h), I[1] + m * (length * length + width * width) / 12, I[2] + m * (width * width / 12 + h * h)],
  };
}
/** The tyres' wear (TyreWear). life: chosen so that the driver with keys at 0.85 on Earth's gravel stages, in the
 *  electric car, wears its most worn tread to its bars in about 110 km of stages: Michelin's engineer at Rally GB
 *  told of 68 stage miles in a day without a change of tyres, and Pirelli has its gravel tyres keep their grip through
 *  stages of up to 50 km (evo and Pirelli, through a search summary). lost: a gravel tyre's blocks and a snow tyre's
 *  sipes and studs bite less as they wear down, and a dry tarmac tyre loses little (each chosen). */
const WEAR_LIFE = 3.3e7;

/** What a world's tyres are made of: a tyre is made for the coldest hour of the world it is driven on, as its
 *  compound is made for the air (physics.ts: tyreBase), and under a dome for the dome's air. Rubber is elastic only
 *  above its glass transition, natural rubber's at about −65 °C (208 K) and polybutadiene's, the coldest of a tyre's
 *  rubbers, at about −105 °C (168 K): patents for tread compounds, read through a search summary. Below that a tyre
 *  is a spring tyre: woven springs of a superelastic alloy, as NASA Glenn's (its descent is the Apollo Lunar Roving
 *  Vehicle's wheel of woven wire with titanium treads in chevrons: the Smithsonian's page of that wheel, and NASA's of
 *  its superelastic tyre, both through a search summary). NASA's alloy, nickel and titanium, is superelastic at the
 *  Moon's day but not at its night nor on Titan: one made for those does not exist yet, as the rules allow.
 *  id, name: what it is.  warms: whether its grip goes by its temperature, as a rubber's does (TyreWindow); a
 *  spring's does not, so it grips as well cold.  life: its tread's life, as a share of rubber's (Vehicle.wear). */
export interface TyreMaterial { id: 'rubber' | 'cold-rubber' | 'spring'; name: string; warms: boolean; life: number }
/** A rubber stays a tyre's down to this many kelvin above its glass transition (chosen: a winter tyre works at
 *  −30 °C with a tread whose rubber's transition is some 30 K below that, as quoted from memory). */
export const RUBBER_MARGIN = 30;
export const TYRE_MATERIALS: Record<TyreMaterial['id'], TyreMaterial> = {
  rubber: { id: 'rubber', name: 'Rubber', warms: true, life: 1 },
  // mostly polybutadiene, elastic down to 168 K + the margin; it wears as rubber does (chosen)
  'cold-rubber': { id: 'cold-rubber', name: 'Rubber for the cold', warms: true, life: 1 },
  // its treads are titanium, which wears far less than rubber (chosen: ten times the life, no figure found)
  spring: { id: 'spring', name: 'Woven springs', warms: false, life: 10 },
};
/** The tyres made for a world (or a dome's air): by its coldest hour, rubber down to natural rubber's glass transition
 *  and the margin, rubber for the cold down to polybutadiene's, and below that springs. On Earth and LHS 1140 b rubber,
 *  on Mars (203 K at night) rubber for the cold, on the Moon (80 K at night) and Titan (94 K) springs. */
export function tyreMaterialOf(env: { temperature: number; hours?: { low: number; night: number } }): TyreMaterial {
  const coldest = Math.min(env.temperature, env.hours?.low ?? Infinity, env.hours?.night ?? Infinity);
  return coldest >= 208 + RUBBER_MARGIN ? TYRE_MATERIALS.rubber : coldest >= 168 + RUBBER_MARGIN ? TYRE_MATERIALS['cold-rubber'] : TYRE_MATERIALS.spring;
}
/** The tyres a car runs on in a world: what it is shod with (Vehicle.shod), else the world's own. */
export const tyresOf = (vehicle: Pick<Vehicle, 'shod'>, env: Parameters<typeof tyreMaterialOf>[0]): TyreMaterial => vehicle.shod ? TYRE_MATERIALS[vehicle.shod] : tyreMaterialOf(env);
export const TYRE_WEAR: TyreWear = { life: WEAR_LIFE, lost: { tarmac: 0.05, gravel: 0.15, snow: 0.25 } };

/** The tyres' treads: about 4 kg of rubber that the heat of the tread reaches in a stage, at 1.9 kJ/(kg K) (rubber's
 *  heat capacity; the mass is chosen); about 0.85 m² of tread and sidewall, cooled by the air at about 70 W/(m² K)
 *  turning at 30 m/s and 5 W/(m² K) still (chosen), and radiating as rubber does (emissivity 0.95). Half of the heat of
 *  its sliding goes into the tread (chosen). The heat that goes into the ground under the patch is left out. The
 *  windows are chosen from the temperatures that the cars' tyres reached with them not yet in force (on Earth their
 *  hottest rose 24 to 37 K above the air on tarmac and 24 to 139 K on gravel and snow): a tarmac compound wants more
 *  warmth and loses more grip cold than a gravel one, and a snow one least. */
const TYRE_HEAT: TyreHeat = {
  cap: 4 * 1900, hA: 0.85 * 70, still: 0.85 * 5, eA: 0.85 * 0.95, slide: 0.5,
  window: {
    gravel: { warm: 20, cold: 0.95, hot: 100, limit: 150, least: 0.85 },
    snow: { warm: 10, cold: 0.97, hot: 60, limit: 110, least: 0.85 },
    tarmac: { warm: 30, cold: 0.9, hot: 90, limit: 140, least: 0.8 },
  },
};

/** What a combustion engine holds back with its throttle closed, N m and N m more per rpm: a straight line through what
 *  the EPA measured from a warm Mazda 2.0 L SKYACTIV-G motored with its throttle shut and its fuel cut (22.7, 27.5 and
 *  32.2 N m at 2000, 3000 and 4000 rpm; NVFEL, test data package of 2018, read from its spreadsheet), divided by the
 *  0.9 that the driveline passes on (physics.ts), so that through it the wheels get what that engine holds back. The
 *  three engines have no displacement and are each taken as 2.0 L (chosen). A real engine's friction rises faster
 *  than a line: the correlation of four-cylinder engines that test/validation.test.ts quotes, if its form is
 *  Heywood's 0.97 + 0.15 N + 0.05 N² bar (N in thousands of rpm; it gives the 23.4 and 37.7 N m quoted there), gives
 *  58 and 71 N m at 6000 and 7000 rpm, where this line gives 46 and 51. Until 2026-12-10 the four-wheel-drive car held
 *  back with 25 N m and 0.011 per rpm, the other two with 20 and 0.009 (chosen): 1.4 to 2 times this. */
const ENGINE_BRAKE = 15, ENGINE_BRAKE_RPM = 0.0052;

/* The setups on gravel and snow, since 2026-12-10. Citroën Racing's base setups of its Rally2 car (raceandrally.com,
 * the PDFs of 24 February 2020 for gravel, 25 February 2020 and 25 March 2021 for tarmac, read as text) have springs
 * 2.25 to 2.75 times as stiff on tarmac as on gravel (20 N/mm front and rear on gravel; 45 to 55 front, 45 to 50 rear
 * on tarmac) and the body 54 to 61 mm higher on gravel. The game's cars had 1.6 times and 40 mm (chosen). So each car's
 * springs on gravel and snow are 0.65 of what they were, which makes 2.5 times on tarmac; its tarmac setup is as it was,
 * as Citroën's tarmac springs are near the game's. Chosen besides: the anti-roll bars take up what the springs gave up
 * of each axle's stiffness in roll (k + 2 arb), so the car leans and balances in a corner as before. Citroën's sheets
 * set the bars "soft" on gravel and "hard" on tarmac, which says less stiffness in roll on gravel, but give no rate;
 * with the bars 0.65 as well, as withTune does, the autopilot went off twice on mill-race and the driver with keys
 * reset as often (81 times in 60 races, against 91). The dampers by the square root, so they damp the bounce as before
 * (as withTune does); the body 17.5 mm higher on gravel and snow, which makes 57.5 mm, the middle of Citroën's; and
 * the travel to the bump stops 0.2 m, 0.13 / 0.65, so that the stops are reached under the same load as before. With
 * the stops 17.5 mm further down only, where they would stay as far below the body as on tarmac, the rear-wheel-drive
 * car at the autopilot's speed bottomed in three of mill-race's four dips, and the driver with keys reset more. */

/** Loose Gravel's car: a four-wheel-drive rally car with a turbo. `test/reference.test.ts` holds it to the reference. */
export const RALLY_CAR: CombustionVehicle = {
  id: 'rally-car', name: 'Four-wheel drive', powertrain: 'combustion',
  mass: 1180, I: [1650, 1800, 480],
  a: 1.13, b: 1.33, track: 0.73, R: 0.31, top: 0.15,
  hull: [[-0.8, -0.2, -1.95], [0.8, -0.2, -1.95], [-0.8, -0.2, 1.95], [0.8, -0.2, 1.95], [-0.82, 0.3, -1.9], [0.82, 0.3, -1.9], [-0.82, 0.32, 1.9], [0.82, 0.32, 1.9],
    [-0.62, 0.84, -0.35], [0.62, 0.84, -0.35], [-0.62, 0.82, 1.05], [0.62, 0.82, 1.05]],
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.3, spinAxis: [0, 0, 1], engineI: 0.16, engineBrake: ENGINE_BRAKE, engineBrakeRpm: ENGINE_BRAKE_RPM,
  torque: [[1000, 150], [2000, 215], [3000, 285], [4000, 325], [5000, 330], [6000, 310], [7000, 265], [7600, 215], [9000, 120]], turbo: 0.4, oxygen: EARTH_OXYGEN,
  idle: 1000, redline: 7400,
  shiftUp: 6900, shiftDown: 3700, shiftDownTo: 6500,
  gears: [3.3, 2.1, 1.5, 1.15, 0.92], reverse: 3.2, final: 4.3,
  driveFront: 0.5, diffC: 140, diffCMax: 700, diffF: 60, diffFMax: 400, diffR: 90, diffRMax: 500,
  maxLock: 33 * DEG, cdA: 0.72, clA: 0.3,
  brakeF: 1900, brakeR: 1050, handbrake: 2800,
  brakeHeatF: disc(7, 0.2, true), brakeHeatR: disc(4.5, 0.12, false),
  bumpStop: 160000,
  setupGravity: 9.81,
  setups: {
    gravel: { cgH: 0.5175, kf: 20800, kr: 18200, cb: 2100, cr: 2980, bump: 0.2, arbF: 17600, arbR: 11900 },
    snow: { cgH: 0.5175, kf: 19500, kr: 16900, cb: 2020, cr: 2820, bump: 0.2, arbF: 16250, arbR: 11050 },
    tarmac: { cgH: 0.46, kf: 52000, kr: 46000, cb: 3700, cr: 5000, bump: 0.09, arbF: 22000, arbR: 14000 },
  },
  tyres: {
    gravel: { grip: [grip(0.80, 13, 0.20, 0.88, 0.022), grip(0.70, 14, 0.22, 0.90, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 3000, pace: 0.78 },
    snow: { grip: [grip(0.60, 11, 0.18, 0.86, 0.03), grip(0.42, 12, 0.2, 0.88, 0.017), grip(0.32, 14, 0.25, 0.9, 0.017)], load: 3000, pace: 0.58 },
    tarmac: { grip: [grip(1.05, 7.5, 0.11, 0.80, 0.013), grip(0.70, 13, 0.2, 0.88, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 3000, pace: 1.05 },
  },
  pacePower: 200000, paceTop: 47, paceTraction: 0.62,
};

/** A rear-wheel-drive rally car of an older kind: lighter, with less grip to put its power down, an engine with no
 *  turbo that wants its revs, and a limited-slip differential at the back. It is not from Loose Gravel, and no
 *  reference holds it: `test/vehicles.test.ts` says what it must do. */
export const CLASSIC: CombustionVehicle = {
  id: 'classic', name: 'Rear-wheel drive', powertrain: 'combustion',
  mass: 980, I: [1250, 1380, 360],
  a: 1.13, b: 1.27, track: 0.69, R: 0.3, top: 0.15,
  hull: RALLY_CAR.hull.map((p): Vec3 => [p[0], p[1], p[2]]),
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.1, spinAxis: [0, 0, 1], engineI: 0.12, engineBrake: ENGINE_BRAKE, engineBrakeRpm: ENGINE_BRAKE_RPM,
  torque: [[1000, 105], [2000, 140], [3000, 168], [4000, 188], [5000, 203], [6000, 214], [7000, 218], [8000, 208], [8600, 192], [10000, 110]], turbo: 0, oxygen: EARTH_OXYGEN,
  idle: 1100, redline: 8900,
  shiftUp: 8400, shiftDown: 4600, shiftDownTo: 8000,
  gears: [2.95, 2.05, 1.55, 1.22, 1], reverse: 3.1, final: 4.7,
  driveFront: 0, diffC: 0, diffCMax: 0, diffF: 0, diffFMax: 0, diffR: 150, diffRMax: 600,
  maxLock: 36 * DEG, cdA: 0.68, clA: 0.12, aero: { dragY: 0.2, downFront: 0.45 },
  brakeF: 1650, brakeR: 800, handbrake: 2400,
  brakeHeatF: disc(5.5, 0.17, true), brakeHeatR: disc(3.5, 0.1, false),
  bumpStop: 150000,
  setupGravity: 9.81,
  setups: {
    gravel: { cgH: 0.5175, kf: 17550, kr: 14950, cb: 1770, cr: 2580, bump: 0.2, arbF: 15725, arbR: 8025 },
    snow: { cgH: 0.5175, kf: 16250, kr: 13975, cb: 1690, cr: 2420, bump: 0.2, arbF: 14375, arbR: 7262.5 },
    tarmac: { cgH: 0.46, kf: 44000, kr: 38000, cb: 3200, cr: 4400, bump: 0.09, arbF: 20000, arbR: 9000 },
  },
  tyres: {
    gravel: { grip: [grip(0.80, 13, 0.20, 0.88, 0.022), grip(0.70, 14, 0.22, 0.90, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 2600, pace: 0.76 },
    snow: { grip: [grip(0.60, 11, 0.18, 0.86, 0.03), grip(0.42, 12, 0.2, 0.88, 0.017), grip(0.32, 14, 0.25, 0.9, 0.017)], load: 2600, pace: 0.56 },
    tarmac: { grip: [grip(1.05, 7.5, 0.11, 0.80, 0.013), grip(0.70, 13, 0.2, 0.88, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 2600, pace: 1.02 },
  },
  tyreHeat: TYRE_HEAT, wear: TYRE_WEAR,
  pacePower: 150000, paceTop: 45, paceTraction: 0.36,
};
/** A front-wheel-drive rally car: light, nose-heavy, with a high-revving engine with no turbo, a limited-slip
 *  differential between the front wheels, a stiff rear that lets the tail come round, and a strong handbrake. Its
 *  handbrake does not take the drive away, since it holds the wheels that the engine does not drive. */
export const FRONT_DRIVE: CombustionVehicle = {
  id: 'front', name: 'Front-wheel drive', powertrain: 'combustion',
  mass: 1020, I: [1300, 1450, 380],
  a: 0.98, b: 1.47, track: 0.72, R: 0.3, top: 0.15,
  hull: RALLY_CAR.hull.map((p): Vec3 => [p[0], p[1], p[2]]),
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.1, spinAxis: [-1, 0, 0], engineI: 0.12, engineBrake: ENGINE_BRAKE, engineBrakeRpm: ENGINE_BRAKE_RPM,
  torque: [[1000, 110], [2000, 150], [3000, 180], [4000, 200], [5000, 215], [6000, 225], [7000, 222], [8000, 205], [8800, 185], [10000, 110]], turbo: 0, oxygen: EARTH_OXYGEN,
  idle: 1000, redline: 8600,
  shiftUp: 8200, shiftDown: 4500, shiftDownTo: 7800,
  gears: [3.0, 2.1, 1.6, 1.27, 1.03], reverse: 3.1, final: 4.5,
  driveFront: 1, diffC: 0, diffCMax: 0, diffF: 120, diffFMax: 500, diffR: 0, diffRMax: 0,
  maxLock: 34 * DEG, cdA: 0.66, clA: 0.15, aero: { dragY: 0.2, downFront: 0.5 },
  brakeF: 1750, brakeR: 750, handbrake: 2600,
  brakeHeatF: disc(5.5, 0.17, true), brakeHeatR: disc(3.5, 0.1, false),
  bumpStop: 150000,
  setupGravity: 9.81,
  setups: {
    gravel: { cgH: 0.5175, kf: 20150, kr: 13000, cb: 1930, cr: 2740, bump: 0.2, arbF: 13425, arbR: 12500 },
    snow: { cgH: 0.5175, kf: 18850, kr: 12350, cb: 1850, cr: 2580, bump: 0.2, arbF: 12575, arbR: 11825 },
    tarmac: { cgH: 0.46, kf: 50000, kr: 33000, cb: 3500, cr: 4700, bump: 0.09, arbF: 15000, arbR: 16000 },
  },
  tyres: {
    gravel: { grip: [grip(0.80, 13, 0.20, 0.88, 0.022), grip(0.70, 14, 0.22, 0.90, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 2600, pace: 0.76 },
    snow: { grip: [grip(0.60, 11, 0.18, 0.86, 0.03), grip(0.42, 12, 0.2, 0.88, 0.017), grip(0.32, 14, 0.25, 0.9, 0.017)], load: 2600, pace: 0.56 },
    tarmac: { grip: [grip(1.05, 7.5, 0.11, 0.80, 0.013), grip(0.70, 13, 0.2, 0.88, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 2600, pace: 1.02 },
  },
  tyreHeat: TYRE_HEAT, wear: TYRE_WEAR,
  pacePower: 155000, paceTop: 44, paceTraction: 0.42,
};

/** The electric car's pack. All chosen, from what is commonly said of electric cars' packs, none of it from a measured
 *  cell: 40 kWh at 160 Wh/kg is 250 kg of cells, of about 1000 J/(kg K); an insulated case of 2 m² loses little (6 W/K
 *  in moving air, 2 W/K in still, and radiates as 0.2 m² of black); 3% of the power through it becomes heat in it; a
 *  heater of 5 kW; held at −10 to 40 °C while the car stands. It gives all its current from 10 °C up, two thirds at
 *  −10 °C, half at −20 °C and none at −50 °C; it takes back all from 15 °C up, half at 0 °C, a sixth at −10 °C and
 *  nothing at −15 °C (charging cold cells plates their lithium); above 45 °C it is held back, to nothing at 60 °C. */
export const PACK: BatteryHeat = Object.freeze<BatteryHeat>({ cap: 250e3, hA: 6, still: 2, eA: 0.2, loss: 0.03, heater: 5000, hold: [263, 313], give: [223, 283], take: [258, 288], hot: 318, limit: 333 });

/** What a motor with its inverter weighs, kg for each W of its most power. Looked up, through a search's summary of
 *  2026-12-17: production motors of 2004 to 2017 gave 1.1 to 3 kW/kg at their peak (the BMW i3's 3), and their
 *  inverters 3.8 to 14.1 kW/kg (a review's table in a report of the US Department of Energy, OSTI). Chosen from those: a
 *  motor of 3 kW/kg with an inverter of 10 kW/kg, 2.3 kW/kg together: the electric car's 220 kW weigh 96 kg. */
export const MOTOR_KG = 1 / 3000 + 1 / 10000;
/** What a battery's pack weighs, kg for each J it holds: 160 Wh/kg, as PACK has it. Looked up, through a search's
 *  summary of 2026-12-17: road cars' packs hold 130 to 170 Wh/kg (the median of a database of packs, BatteryDesign,
 *  about 167 Wh/kg in 2024; the IEA's outlook of 2025). The electric car's 40 kWh weigh 250 kg. */
export const PACK_KG = 1 / (160 * 3600);
/** An electric rally car with a motor on each axle, 95 kW in front and 125 kW at the back, about the power of the four-wheel-drive car. Its battery makes it
 *  heavier than the others and puts its weight low and in the middle. It needs no air, so it can be driven on any world. */
export const ELECTRIC: ElectricVehicle = {
  id: 'electric', name: 'Electric', powertrain: 'electric',
  mass: 1350, I: [1850, 2050, 520],
  a: 1.24, b: 1.26, track: 0.76, R: 0.31, top: 0.15,
  hull: RALLY_CAR.hull.map((p): Vec3 => [p[0], p[1], p[2]]),
  hullK: 130000, hullC: 5500, hullMu: 0.6,
  bumperR: 0.8, bumperStep: 1.2, bumperY: -0.1,
  wheelI: 1.3, spinAxis: [-1, 0, 0],
  front: { torque: 190, power: 95000, maxRpm: 16000, ratio: 9, inertia: 0.04, regenTorque: 40, regenPower: 30000, efficiency: 0.93,
    heat: { cap: 30000, hA: 160, still: 8, eA: 0.3, ...WINDINGS } },
  rear: { torque: 240, power: 125000, maxRpm: 16000, ratio: 9, inertia: 0.05, regenTorque: 50, regenPower: 40000, efficiency: 0.93,
    heat: { cap: 38000, hA: 200, still: 10, eA: 0.35, ...WINDINGS } },
  diffF: 60, diffFMax: 400, diffR: 90, diffRMax: 500,
  maxLock: 33 * DEG, cdA: 0.7, clA: 0.3, aero: { dragY: 0.18, downFront: 0.45 },
  brakeF: 2100, brakeR: 1200, handbrake: 2800,
  brakeHeatF: disc(8, 0.22, true), brakeHeatR: disc(4.5, 0.12, false),
  bumpStop: 170000,
  setupGravity: 9.81,
  setups: {
    gravel: { cgH: 0.4875, kf: 23400, kr: 20800, cb: 2340, cr: 3310, bump: 0.2, arbF: 19300, arbR: 13600 },
    snow: { cgH: 0.4875, kf: 22100, kr: 19500, cb: 2260, cr: 3140, bump: 0.2, arbF: 17950, arbR: 12750 },
    tarmac: { cgH: 0.43, kf: 59000, kr: 52000, cb: 4200, cr: 5600, bump: 0.09, arbF: 25000, arbR: 16000 },
  },
  tyres: {
    gravel: { grip: [grip(0.80, 13, 0.20, 0.88, 0.022), grip(0.70, 14, 0.22, 0.90, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 3300, pace: 0.78 },
    snow: { grip: [grip(0.60, 11, 0.18, 0.86, 0.03), grip(0.42, 12, 0.2, 0.88, 0.017), grip(0.32, 14, 0.25, 0.9, 0.017)], load: 3300, pace: 0.58 },
    tarmac: { grip: [grip(1.05, 7.5, 0.11, 0.80, 0.013), grip(0.70, 13, 0.2, 0.88, 0.035), grip(0.55, 15, 0.25, 0.92, 0.07)], load: 3300, pace: 1.05 },
  },
  tyreHeat: TYRE_HEAT, wear: TYRE_WEAR,
  battery: { capacity: 40 * 3.6e6, low: 0.1, high: 0.95, start: 0.9, heat: PACK },      // 40 kWh, chosen: about a small electric car's
  reverseTop: 24 / 3.6,
  pacePower: 220000, paceTop: 52, paceTraction: 0.62,
};

/** A fan car's fans (AZ of docs/PLAN.md, as the user chose on 2026-12-14): fans at the tail draw the air out from under
 *  a floor that skirts seal against the ground, and the air above presses the car down with `force` N, at its centre
 *  of mass, whatever its speed, as much as the skirts seal (fanSealed; physics.ts: skirtLeak). `most` is what
 *  they press with at full speed in air of `air` kg/m³, drawing `power` W from the battery. In other air a fan at a
 *  speed makes a pressure that goes with the air's density (a fan's law, from memory), so in thinner air they press
 *  with most ρ / air at full speed; in thicker air they reach `power` first, and since the air they move leaks in under
 *  the skirts at a speed √(2 Δp / ρ), the power is Q Δp ∝ Δp^1.5 / √ρ, and they press with most (ρ / air)^⅓. They
 *  never press with more than `force`, which set up for another gravity is that share of it (setUpFor), so set up the
 *  car presses down there with the share of its weight that it does on Earth, where the air allows. */
export interface Fan {
  most: number; force: number; air: number; power: number;
  /** How fast they turn at full speed, rpm, and their blades: for the sound (audio/mix.ts) and the picture. */
  rpm: number; blades: number;
  /** The floor that the skirts seal, m², over which the pressure under it presses; the gap under the skirts that the air
   *  leaks in through, m², its area times its discharge coefficient; and the ducts that the fans blow it out of behind,
   *  m², their area round the hubs (fanFlow). */
  floor: number; leak: number; ducts: number;
  /** The skirts (since 2026-12-18): the gap they hold over level ground, m, which `leak` is along both of them; and the
   *  length of each, m, along the car's sides (physics.ts: skirtLeak). */
  gap: number; skirt: number;
  /** How far below the line through the wheels each skirt's edge follows the ground, m (since 2026-12-18): the
   *  skirts give, so that ground that far below the line leaks no more than level ground does, and ground further
   *  below it leaks by the rest of its depth (physics.ts: skirtLeak). */
  reach: number;
  /** The leak, m² as `leak` is, at which the fans at any speed press with half of what they would with the skirts
   *  sealed: the fans' curve (fanSealed). */
  free: number;
}

/** What the fans press with in air of `rho` kg/m³, N. */
export function fanPress(fan: Fan, rho: number): number {
  if (!(rho > 0)) return 0;
  const k = rho / fan.air;
  return Math.min(fan.force, fan.most * Math.min(k, Math.cbrt(k)));
}
/** The most the fans can press with in air of `rho` kg/m³, N, at full speed or full power, whatever force they are
 *  held to: what a car built for more force than `force` could have of them (withFans). */
export function fanReach(fan: Fan, rho: number): number {
  return fanPress({ ...fan, force: Infinity }, rho);
}
/** The power the fans draw to press with `press` N in air of `rho` kg/m³, W. */
export function fanPower(fan: Fan, rho: number, press: number): number {
  return press > 0 && rho > 0 ? fan.power * (press / fan.most) ** 1.5 * Math.sqrt(fan.air / rho) : 0;
}
/** The air that the fans move, kg/s, turning at `spin` of their full speed (fanSpinOf) in air of `rho` kg/m³: what leaks
 *  in under the skirts at the pressure under the floor, Δp = most spin² (ρ / air) / floor, at √(2 Δp / ρ) through the
 *  gap, so ρ leak spin √(2 most / (air floor)): over level ground (where the skirts leak more: fanFlowAt). The same
 *  while the fans spin up or down. 0 in no air. */
export function fanFlow(fan: Fan, rho: number, spin: number): number {
  return rho > 0 && spin > 0 ? rho * fan.leak * spin * Math.sqrt(2 * fan.most / (fan.air * fan.floor)) : 0;
}
/** How fast that air leaves the ducts behind, m/s: its volume over their area, whatever the air's density. */
export function fanJet(fan: Fan, spin: number): number {
  return spin > 0 ? fan.leak * spin * Math.sqrt(2 * fan.most / (fan.air * fan.floor)) / fan.ducts : 0;
}
/** The share by which the jet's energy adds to the power the fans draw, as the leak is `r` times the leak of the
 *  skirts' gap on level ground, over that share at r = 1: the air leaves the ducts at its volume over their area, so
 *  its energy ½ ρ v² over the pressure under the floor is (r leak / ducts)²; 1 at r = 1. */
const jetShare = (fan: Fan, r: number): number => (1 + (r * fan.leak / fan.ducts) ** 2) / (1 + (fan.leak / fan.ducts) ** 2);
/** What the fans press with, N, where the skirts leak `r` times what they leak over level ground (physics.ts:
 *  skirtLeak), turning at the speed at which they press with `want` N over level ground, in air of `rho` kg/m³. The
 *  less of the two (since 2026-12-18, as the user asked: "simulate the decrease suction force if underside of car
 *  leaves the track"):
 *  - The fans' curve at that speed: a fan makes less pressure as it moves more air, here as Δp = Δp₀ (1 − (Q / Q₀)²),
 *    with Q₀ the air it moves into the open, both as its speed (a fan's law); with the leak's Q = leak r √(2 Δp / ρ),
 *    Δp = Δp₀ / (1 + (r leak / free)²), whatever the speed and the air, so that `free` is the leak at which it halves.
 *  - Their power: Q (Δp + ½ ρ v_jet²) at most `power` (fanPower, fanDraw), so Δp^1.5 r jetShare(r) at most what it is
 *    at full power over level ground: they press with most (ρ / air)^⅓ (r jetShare(r))^−⅔ at most.
 *  At r = 1, `want` exactly. Far from the ground both go as 1 / r², to nothing. 0 in no air. */
export function fanSealed(fan: Fan, rho: number, want: number, r: number): number {
  if (!(want > 0) || !(rho > 0)) return 0;
  const q = fan.leak / fan.free, curve = (1 + q * q) / (1 + (r * q) ** 2);
  return Math.min(want * curve, fan.most * Math.cbrt(rho / fan.air) / Math.cbrt((r * jetShare(fan, r)) ** 2));
}
/** The power the fans draw to press with `press` N where the skirts leak `r` times what they do over level ground,
 *  W: the air they move, as r √press, times the pressure and the jet's energy (jetShare); fanPower at r = 1. */
export function fanDraw(fan: Fan, rho: number, press: number, r: number): number {
  return fanPower(fan, rho, press) * r * jetShare(fan, r);
}
/** The air that the fans move, kg/s, pressing with `press` N where the skirts leak `r` times what they do over level
 *  ground: what leaks in at the pressure under the floor, ρ r leak √(2 press / (ρ floor)); fanFlow's at r = 1 at the
 *  speed at which they press with `press`. 0 in no air. */
export function fanFlowAt(fan: Fan, rho: number, press: number, r: number): number {
  return rho > 0 && press > 0 ? rho * r * fan.leak * Math.sqrt(2 * press / (rho * fan.floor)) : 0;
}
/** How fast the fans turn to press with `press` N in air of `rho` kg/m³, as a share of the speed at which they press
 *  with `most` in air of `air`: the pressure a fan makes goes as ρ n² (the fan's law above), so n goes as √(press / ρ).
 *  In thinner air, pressing with all they can, they turn at full speed; in thicker air they reach their power first
 *  and turn slower, as (ρ / air)^−⅓. 0 in no air, where they are stopped. */
export function fanSpinOf(fan: Fan, rho: number, press: number): number {
  return press > 0 && rho > 0 ? Math.sqrt(press / fan.most * (fan.air / rho)) : 0;
}
/** The fans' setting while driving (the driver's button): off, half their force, or all of it. The car starts with
 *  all of it, as it is built. */
export const FAN_LEVELS: readonly number[] = [0, 0.5, 1];
/** The time in which the fans come to a new speed, s: they come 1/e of the way in it (a first-order lag). Chosen: no
 *  figure was found for a fan car's fans; a fan of half a metre on a motor of some 12 kW. */
export const FAN_SPOOL = 0.5;

/** The skirts' gap over level ground, m, and each skirt's length along a side, m (FAN). */
const SKIRT_GAP = 0.005, SKIRT_LENGTH = 3.5;
/** How far the skirts' edges give below the line through the wheels, m (Fan: reach; since 2026-12-18, as the user
 *  asked: "add flexible skirts"). The Brabham BT46B's skirts were of polythene with a rubbing strip of PTFE, pressed
 *  to the ground by leaf springs (Gordon Murray in Motorsport Magazine); the Lotus 79's slid down between the
 *  sidepods' walls on springs, against the low pressure under the floor that pulls them up; the Williams FW07's
 *  sliding skirts had a useful range of some 75 mm, its flexible skirts after the ban of some 15 mm (Motorsport
 *  Magazine's X-ray of it): all read in a search's summary on 2026-12-18. Taken as the flexible skirts' 15 mm: on
 *  Earth's roads the skirts then seal over the bumps, and leak through hollows and past crests deeper than that and
 *  where a wheel is off the ground by more. 15 mm, 25 mm and 50 mm were measured (docs/notes/driving.md). */
const SKIRT_REACH = 0.015;
/** The air a fan moves into the open, over the area of its duct and its blades' tip speed (its flow coefficient there).
 *  Chosen: an axial fan's, at the end of its curve; no figure was found for a fan car's. With the pressure coefficient
 *  of FAN_RPM (0.5), the leak at which the fans' pressure halves (Fan: free) is the ducts' area times 0.4 / √0.5. */
const FAN_OPEN = 0.4;
/** The fans' full speed, rpm: what the 6.5 kPa under the floor asks of a rotor of 0.275 m (as render/car-body.ts draws
 *  it), at a pressure coefficient Δp / (½ ρ U²) of 0.5 (chosen, as an axial fan's), a tip speed U of √(2 × 6.5 kPa /
 *  (0.5 × 1.2 kg/m³)) = 147 m/s, 5100 rpm; taken as 5000. With nine blades they sound at 750 Hz. */
export const FAN_RPM = 5000;
/** The fans. The McMurtry Spéirling's two fans press it down with 2,000 kg from a standstill, a car of 900 kg with a
 *  100 kWh battery and 745 kW (its Wikipedia page, read on 2026-12-15; the force as McMurtry gives it); the Chaparral
 *  2J's, driven by an engine of their own, with 1.25 to 1.5 times its weight, its skirts sealing against the ground,
 *  and its downforce did not fall at low speed (the same, its page). The fan car takes the Spéirling's force. Their
 *  power is not given for either: here it is what the air leaking in under the skirts takes, chosen as 3 m² of floor
 *  (6.5 kPa under it), a gap of 5 mm along 7 m of skirt with a discharge coefficient of 0.6, Q = 0.6 × 0.035 m² ×
 *  √(2 × 6.5 kPa / 1.2 kg/m³) = 2.2 m³/s, and fans of 60% efficiency: Q Δp / 0.6 = 24 kW, taken as 25 kW.
 *  The ducts are the two rotors' discs round their hubs, as render/car-body.ts draws them: 2 π (0.275² − 0.08²) m².
 *  So on Earth at full speed the fans move 2.6 kg/s, which leaves the ducts at 5.0 m/s (fanJet). */
export const FAN: Fan = {
  most: 2000 * 9.81, force: 2000 * 9.81, air: 1.2, power: 25000, rpm: FAN_RPM, blades: 9,
  floor: 3, leak: 0.6 * SKIRT_GAP * 2 * SKIRT_LENGTH, ducts: 2 * Math.PI * (0.275 * 0.275 - 0.08 * 0.08),
  gap: SKIRT_GAP, skirt: SKIRT_LENGTH, reach: SKIRT_REACH, free: 2 * Math.PI * (0.275 * 0.275 - 0.08 * 0.08) * FAN_OPEN / Math.sqrt(0.5),
};

/** What the fan car carries that the electric car does not, kg (since 2026-12-17, as the user asked: until then it was
 *  left out, and the two cars weighed the same). No figure was found for a fan car's fans (two searches, of the
 *  Spéirling's and the Chaparral 2J's, gave none). The fans' two motors with their inverters by MOTOR_KG's rule, 25 kW
 *  at 2.3 kW/kg, 10.8 kg; the rest chosen: the two rotors 0.55 m across with their hubs 2 kg each, the ducts and the
 *  frame that holds them on the tail 6 kg, the skirts and their runners 1 kg a metre along the 7 m that the leak
 *  counts (FAN). Where they are, from the electric car's centre of mass (the fans as render/car-body.ts draws them): the
 *  motors, the rotors and the ducts at the two fans' middles, 0.375 m either side, 0.15 m above it and 1.95 m behind
 *  it (0.69 m behind the rear axle); the skirts as two rods 3.5 m long along the sills, 0.79 m either side and 0.3 m
 *  below it. 27.8 kg in all. */
export const FAN_PARTS = { motors: FAN.power * MOTOR_KG, rotors: 4, ducts: 6, skirts: 7, x: 0.375, up: 0.15, behind: 1.95, side: 0.79, low: 0.3, length: 3.5 } as const;
/** The fans' and the skirts' mass, kg. */
export const FAN_MASS = FAN_PARTS.motors + FAN_PARTS.rotors + FAN_PARTS.ducts + FAN_PARTS.skirts;
/** What they add to the moments of inertia (pitch, yaw, roll, as Body.I): the parts on the tail as masses at the fans'
 *  middles, and the skirts as rods. On the tail, they add 4.7% in pitch and 4.6% in yaw to the electric car's. Where
 *  they move the centre of mass, 2.9 cm back (2.5 cm with the stronger brakes and springs, FAN_LOAD_MASS, which are
 *  more in front), and how far the springs settle under them, is left out, as a spare wheel's is (withSpares). */
export const FAN_INERTIA: Vec3 = ((): Vec3 => {
  const k = FAN_PARTS, tail = k.motors + k.rotors + k.ducts, rod = k.length * k.length / 12;
  return [
    tail * (k.up * k.up + k.behind * k.behind) + k.skirts * (k.low * k.low + rod),
    tail * (k.x * k.x + k.behind * k.behind) + k.skirts * (k.side * k.side + rod),
    tail * (k.x * k.x + k.up * k.up) + k.skirts * (k.side * k.side + k.low * k.low),
  ];
})();
/** The parts that are made stronger for a greater load whose mass is counted (since 2026-12-17, as the user asked: "Include
 *  fan car stronger brakes and springs in weight count"), kg each, as the electric car has them: a brake's caliper
 *  with its pads on a front wheel, a spring, and the front and the rear anti-roll bar. Looked up, through a search's
 *  summary of 2026-12-17: AP Racing's four-piston calipers for rally cars weigh 2.0 to 2.7 kg without pads (its
 *  dealers' pages); Eibach's coilover springs of 60 mm, 300 mm long at 80 N/mm, 2.55 kg (its catalogue); a road car's
 *  hollow front bar 7 to 9 kg (an owner's word on a forum). Chosen from those: a front caliper 2.5 kg, and a rear one
 *  as much less as the rear brake is weaker; a spring 2.5 kg, a gravel car's long one; the bars 4 and 3 kg, a rally
 *  car's thinner than a road car's. Where they are, from the centre of mass: the calipers and the springs at the
 *  wheels' middles, the bars as rods across between them, at the axles. */
export const LOAD_PARTS = { caliper: 2.5, spring: 2.5, barF: 4, barR: 3 } as const;
/** Those parts of the electric car, kg, front and rear: what they weigh for its weight, as setUpFor and forLoad make
 *  them stronger for a greater load. */
const LOAD_FRONT = 2 * LOAD_PARTS.caliper + 2 * LOAD_PARTS.spring + LOAD_PARTS.barF;
const LOAD_REAR = 2 * LOAD_PARTS.caliper * ELECTRIC.brakeR / ELECTRIC.brakeF + 2 * LOAD_PARTS.spring + LOAD_PARTS.barR;
export const LOAD_MASS = LOAD_FRONT + LOAD_REAR;
/** Their moments of inertia in the electric car (pitch, yaw, roll, as Body.I): at the wheels' middles, R − cgH (on
 *  gravel) below the centre of mass, `track` either side, `a` ahead and `b` behind; each bar a rod 2 track long. */
export const LOAD_INERTIA: Vec3 = ((): Vec3 => {
  const v = ELECTRIC, y = v.R - v.setups.gravel.cgH, x = v.track, I: Vec3 = [0, 0, 0];
  for (const [z, bar, sides] of [[-v.a, LOAD_PARTS.barF, LOAD_FRONT - LOAD_PARTS.barF], [v.b, LOAD_PARTS.barR, LOAD_REAR - LOAD_PARTS.barR]] as const) {
    I[0] += (sides + bar) * (y * y + z * z);
    I[1] += sides * (x * x + z * z) + bar * (x * x / 3 + z * z);
    I[2] += sides * (x * x + y * y) + bar * (x * x / 3 + y * y);
  }
  return I;
})();
/** Of the electric car's weight under its gravity, what the fan car carries with the fans pressing too, its own weight
 *  and the fans' force: about 2.5 times. Its brakes and springs are made that much stronger, and weigh that much more
 *  (a mass in proportion to their strength, chosen: a caliper that clamps harder on the same disc, its body as much
 *  stiffer; a spring or a bar of one steel at one stress weighs as the energy it stores at its travel, from memory, and
 *  the fan car's keep the electric car's travel. Eibach's springs of one length, which lose travel as they stiffen, go
 *  as the square root of their rate: 0.97, 1.54 and 1.92 kg at 120, 300 and 451 N/mm, 140 mm long). As they weigh on
 *  the load they are made for, the fan car's mass m = m_e + fans + LOAD_MASS (r − 1) with r = (m g + F) / (m_e g), so
 *  r = (m_e + fans − LOAD_MASS + F / g) / (m_e − LOAD_MASS). The discs are the electric car's: their size is held by
 *  the wheels, and the heat they take as before (setUpFor keeps them too). */
const FAN_LOAD = (ELECTRIC.mass + FAN_MASS - LOAD_MASS + FAN.most / ELECTRIC.setupGravity) / (ELECTRIC.mass - LOAD_MASS);
/** What the fan car's stronger brakes and springs weigh more than the electric car's, kg. */
export const FAN_LOAD_MASS = LOAD_MASS * (FAN_LOAD - 1);
/** The fan car's mass, kg: the electric car's, the fans' and their stronger brakes and springs. */
const FAN_CAR_MASS = ELECTRIC.mass + FAN_MASS + FAN_LOAD_MASS;
/** The electric car made, as setUpFor makes a car for a heavier gravity, for the fan car's weight and the fans' force
 *  together. */
const LOADED = setUpFor(ELECTRIC, ELECTRIC.setupGravity * FAN_LOAD);
/** The dampers by the square root of the mass too, as withDrive has them, so that a bounce dies as quickly in the
 *  heavier car on springs FAN_LOAD times as stiff. */
const FAN_DAMP = Math.sqrt(FAN_CAR_MASS / ELECTRIC.mass);
/** The fan car: the electric car with the fans and skirts and their mass (FAN_PARTS), and what holds it up and stops
 *  it made for its weight and the fans' force together, as setUpFor makes a car for a heavier gravity (chosen): its
 *  springs and anti-roll bars FAN_LOAD times as stiff and its dampers √FAN_LOAD and FAN_DAMP times, its brakes and its
 *  differentials' most FAN_LOAD times as strong and their locking √FAN_LOAD, its tyres rated for that load and their
 *  heat's window as wide. Its motors, its speeds and the pace's power stay the electric car's. Its stronger calipers,
 *  springs and anti-roll bars weigh more (FAN_LOAD_MASS); what its stronger dampers, differentials and tyres would
 *  weigh more is left out. So are their mass made for another fan force in the setup (withFans) and for another
 *  gravity (setUpFor), as every car's brakes and springs keep their mass under another gravity. */
export const FAN_CAR: ElectricVehicle = {
  ...ELECTRIC, id: 'fan', name: 'Fan car', fan: FAN,
  mass: FAN_CAR_MASS, I: [0, 1, 2].map(k => ELECTRIC.I[k]! + FAN_INERTIA[k]! + (FAN_LOAD - 1) * LOAD_INERTIA[k]!) as Vec3,
  setups: Object.fromEntries((Object.entries(LOADED.setups) as [Surface, Setup][]).map(([surface, su]) => [surface, { ...su, cb: su.cb * FAN_DAMP, cr: su.cr * FAN_DAMP }])) as Record<Surface, Setup>,
  brakeF: LOADED.brakeF, brakeR: LOADED.brakeR, handbrake: LOADED.handbrake,
  diffF: LOADED.diffF, diffFMax: LOADED.diffFMax, diffR: LOADED.diffR, diffRMax: LOADED.diffRMax,
  tyres: LOADED.tyres, ...(LOADED.tyreHeat ? { tyreHeat: LOADED.tyreHeat } : {}),
};

/** The fans' force in the setup (the driver's "Fan force"), as a share of the force the car is built with: chosen steps,
 *  from half to four times. Past what the fans can do in the air of a world (fanPress) a step is not offered. */
export const FAN_FORCES: readonly number[] = [0.5, 0.75, 1, 1.5, 2, 3, 4];
/** A fan car whose fans press with `share` times the force it is built with (the setup's "Fan force"), and what holds
 *  it up and stops it made for that load, its weight and the fans' force together, as the fan car is made for the
 *  Spéirling's (forLoad): the springs and the anti-roll bars as much stiffer as the load is greater, the dampers by its
 *  square root, the brakes, the differentials and the tyres' rating alike. Its motors stay. A car with no fans, or at
 *  its own force, is the vehicle itself. */
export function withFans<V extends Vehicle>(vehicle: V, share: number): V {
  if (!vehicle.fan || share === 1) return vehicle;
  const W = vehicle.mass * vehicle.setupGravity, r = (W + share * vehicle.fan.force) / (W + vehicle.fan.force);
  const car = { ...vehicle, ...forLoad(vehicle, r), fan: { ...vehicle.fan, force: vehicle.fan.force * share } };
  return vehicle.powertrain === 'combustion' ? { ...car, diffC: vehicle.diffC * Math.sqrt(r), diffCMax: vehicle.diffCMax * r } : car;
}

export const VEHICLES: readonly Vehicle[] = [RALLY_CAR, CLASSIC, FRONT_DRIVE, ELECTRIC, FAN_CAR];


/** A rear wing for a rally car, as a kit that any of the cars can be fitted with: 1.5 m across and 0.33 m deep, on
 *  stays at the back of the roof. A single element with end plates gives a lift coefficient of about 1.3 before it
 *  stalls; its profile drag is about 0.04. Fitted at full setting on Earth at 40 m/s it pushes down with about 620 N,
 *  some 5% of the car's weight; in Titan's air, four and a half times as dense, at the speeds that Titan's gravity
 *  gives, with about a quarter of the weight; on the Moon, with nothing. */
export const WING_KIT: Wing = { area: 0.5, aspect: 4.5, cd0: 0.04, clMax: 1.3, cl: 0, y: 0.85, z: 1.55 };

/** The aero kit (AV of docs/PLAN.md, as the user chose on 2026-12-14): the rear wing above with a floor (Floor), which
 *  every car is built with, the wing at half (KIT_BUILT). The numbers. The one figure looked up for a whole kit is the
 *  Porsche 911 GT3 RS (992)'s, which Porsche gives as 409 kg of downforce at 200 km/h (its launch release, as a search's
 *  summary of 2026-12-15 quotes it), a lift area of 2.1 m² in air of 1.225 kg/m³; the 911 GT3 beside it makes 144 kg,
 *  0.74 m². The GT3 RS, with 517 bhp, reaches 184 mph and the GT3, with 502 bhp, 199 mph (a dealer's comparison, as a
 *  search's summary gives it): a drag area greater by (517 / 502)(199 / 184)³ = 1.30 times, about 0.21 m² more on a GT3
 *  of 0.70 m² (its power at the wheels taken as 0.85 of the engine's, and its tyres rolling with 1.2% of its weight,
 *  chosen), for 1.36 m² more lift area: the kit presses down with about 6.5 times its drag. So the floor's lift area
 *  is what the four-wheel-drive car's body (0.3 m²) and the wing at its steepest (0.65 m²) need to make the GT3 RS's
 *  2.1 m², and its drag area what the floor and the wing at their steepest need to press down with 6.5 times their
 *  drag (the wing's own then 0.09 m²). No rally car's figure was found (two searches). The kit's mass is KIT_PARTS'. A
 *  floor presses down more the nearer it runs to the ground, which the ride height does not change here: a limit. */
export const KIT_FLOOR: Omit<Floor, 'z'> = { clA: 1.15, cdA: 0.19 };
/** The kit's setting as the cars are built: the wing at half. */
export const KIT_BUILT = 0.5;
/** The kit's parts as masses, kg (since 2026-12-17, as the user asked: until then the kit had none). Looked up, through
 *  a search's summary of 2026-12-17: a carbon swan-neck wing for a Porsche 981 GT4 is under 9 lb (Verus Engineering,
 *  its maker), and a carbon kit of seven parts for a Lamborghini Revuelto about 18 kg with its splitter about 3.2 kg
 *  (Duke Dynamics, through a blog); no rally car's figure. Chosen from those: the wing with its stands 5 kg, where its
 *  lift acts (WING_KIT: y up, z behind the centre of mass); the splitter 3 kg, 0.75 m ahead of the front axle and 0.35
 *  m below the centre of mass; the flat floor and the diffuser 10 kg, a plate 1.5 m wide as long as the wheelbase and
 *  0.8 m more, 0.35 m below it. 18 kg in all. */
export const KIT_PARTS = { wing: 5, splitter: 3, floor: 10, nose: 0.75, low: 0.35, width: 1.5, over: 0.8 } as const;
/** The kit's mass, kg. */
export const KIT_MASS = KIT_PARTS.wing + KIT_PARTS.splitter + KIT_PARTS.floor;
/** What the kit's parts add to the moments of inertia of `vehicle` (pitch, yaw, roll, as Body.I): each a mass at its
 *  place, and the floor a plate. Where they move the centre of mass (1.3 mm back in the electric car, and up or down
 *  by less) and how far the springs settle under them (1 to 2 mm) is left out, as a spare wheel's is (withSpares). */
export function kitInertia(vehicle: Pick<Vehicle, 'a' | 'b'>): Vec3 {
  const k = KIT_PARTS, w = WING_KIT, nose = vehicle.a + k.nose, L = vehicle.a + vehicle.b + k.over;
  const pitch = k.wing * (w.y * w.y + w.z * w.z) + k.splitter * (k.low * k.low + nose * nose) + k.floor * (L * L / 12 + k.low * k.low);
  const yaw = k.wing * w.z * w.z + k.splitter * nose * nose + k.floor * (L * L + k.width * k.width) / 12;
  const roll = k.wing * w.y * w.y + k.splitter * k.low * k.low + k.floor * (k.width * k.width / 12 + k.low * k.low);
  return [pitch, yaw, roll];
}
/** The vehicle with the kit's mass added (sign 1) or taken away (−1). */
const kitMass = <V extends Vehicle>(vehicle: V, sign: 1 | -1): Pick<V, 'mass' | 'I'> => {
  const add = kitInertia(vehicle);
  return { mass: vehicle.mass + sign * KIT_MASS, I: [vehicle.I[0] + sign * add[0], vehicle.I[1] + sign * add[1], vehicle.I[2] + sign * add[2]] };
};

/** The vehicle with the aero kit fitted at a setting from 0 to 1, the setting of its wing (withWing), or with none (a
 *  setting below 0). The floor's centre of pressure is put where, with the wing as built, the downforce of the body,
 *  the wing and the floor together is shared between the axles as the car's weight is: Σ clA z = 0 about the centre
 *  of mass, the body's at aero's share (at the centre of mass with none). So as built the car keeps its balance as the
 *  air presses harder; the wing steeper puts more of it on the rear, flatter more on the front, as on a real car.
 *  Chosen: a car with all of its downforce on the rear ran wide in fast corners (docs/notes/menu-recommend.md). The kit
 *  adds its mass (KIT_PARTS) once: on a car that has it fitted already, a setting changes the wing, and off takes the
 *  kit and its mass away. */
export function withKit<V extends Vehicle>(vehicle: V, setting: number): V {
  if (vehicle.bare) return vehicle;
  const fitted = !!vehicle.floor, winged = withWing(vehicle, setting);
  if (setting < 0) { const { floor: _, ...rest } = winged; return (fitted ? { ...rest, ...kitMass(vehicle, -1) } : rest) as V; }
  const body = vehicle.aero ? vehicle.clA * (vehicle.b - vehicle.aero.downFront * (vehicle.a + vehicle.b)) : 0;
  const z = -(body + WING_KIT.area * KIT_BUILT * WING_KIT.clMax * WING_KIT.z) / KIT_FLOOR.clA;
  return { ...winged, floor: { ...KIT_FLOOR, z }, ...(fitted ? {} : kitMass(vehicle, 1)) };
}

/** The vehicle with the wing kit fitted at a setting from 0 (flat) to 1 (steepest): its lift coefficient is that
 *  share of its greatest. A setting below 0 takes the wing off. */
/** A spare wheel with its tyre, kg (chosen: a 15-inch gravel wheel and tyre weigh about 20 kg, quoted from memory),
 *  and where it is carried: in the boot, this far behind the centre of mass, m (chosen). */
export const SPARE_MASS = 20, SPARE_BEHIND = 1.9;
/** The vehicle carrying `n` spare wheels: their mass, and their moment about the centre of mass in pitch and yaw. The
 *  centre of mass moves back by n · 20 kg · 1.9 m / the car's mass, 3 cm for one in a car of 1180 kg, which is left
 *  out. With none, the vehicle itself. */
export function withSpares<V extends Vehicle>(vehicle: V, n: number): V {
  if (!n) return vehicle;
  const m = n * SPARE_MASS, I = m * SPARE_BEHIND * SPARE_BEHIND;
  return { ...vehicle, mass: vehicle.mass + m, I: [vehicle.I[0] + I, vehicle.I[1] + I, vehicle.I[2]] };
}

/** The driver's setup: a few of the car's numbers, each moved by whole steps from −2 to 2 from the car as it is built
 *  (0). Every step is chosen. ride: the ride height, 2 cm a step (the springs as long as they need to be for it, so
 *  the body rests higher and its centre of mass with it). springs: the springs and the anti-roll bars 15% stiffer a
 *  step, the dampers by the square root of that, so that they damp the bounce as much (as a share of critical); the
 *  springs keep the ride height. brakes: the front's share of the braking torque, 3 points a step, the total as it
 *  was. diff: the differentials' couplings 60% stiffer a step, and their limits alike (a step down opens them). gearing:
 *  the final drive (the motors' reductions) 6% shorter a step: quicker off the corners, a lower top speed. */
export interface Tune { ride: number; springs: number; brakes: number; diff: number; gearing: number }
export const TUNE_KEYS = ['ride', 'springs', 'brakes', 'diff', 'gearing'] as const;
export const AS_BUILT: Tune = Object.freeze({ ride: 0, springs: 0, brakes: 0, diff: 0, gearing: 0 });
export const TUNE_STEP = { ride: 0.02, springs: 1.15, brakes: 0.03, diff: 1.6, gearing: 1.06 } as const;
export const TUNE_MOST = 2;

/** The car with the driver's setup; as built, the car itself. */
export function withTune<V extends Vehicle>(vehicle: V, t: Tune): V {
  if (TUNE_KEYS.every(k => !t[k])) return vehicle;
  const k = TUNE_STEP.springs ** t.springs, c = Math.sqrt(k), dh = TUNE_STEP.ride * t.ride, lock = TUNE_STEP.diff ** t.diff, gear = TUNE_STEP.gearing ** t.gearing;
  const setups = Object.fromEntries((Object.entries(vehicle.setups) as [Surface, Setup][]).map(([surface, su]) =>
    [surface, { ...su, cgH: su.cgH + dh, kf: su.kf * k, kr: su.kr * k, arbF: su.arbF * k, arbR: su.arbR * k, cb: su.cb * c, cr: su.cr * c }])) as Record<Surface, Setup>;
  const total = vehicle.brakeF + vehicle.brakeR, front = vehicle.brakeF / total + TUNE_STEP.brakes * t.brakes;
  const body = {
    setups, brakeF: total * front, brakeR: total * (1 - front),
    diffF: vehicle.diffF * lock, diffFMax: vehicle.diffFMax * lock, diffR: vehicle.diffR * lock, diffRMax: vehicle.diffRMax * lock,
  };
  if (vehicle.powertrain === 'electric') {
    const motor = (m: Motor | null): Motor | null => m && { ...m, ratio: m.ratio * gear };
    return { ...vehicle, ...body, front: motor(vehicle.front), rear: motor(vehicle.rear) };
  }
  return { ...vehicle, ...body, final: vehicle.final * gear, diffC: vehicle.diffC * lock, diffCMax: vehicle.diffCMax * lock };
}

/** A car of the driver's own build: the car built lighter or heavier, with more or less power, on tyres that grip more
 *  or less, each as a multiple of the car as it is (1). It is another car, which the pace knows: the autopilot and the
 *  rivals drive it as it is built, where the driver's setup (Tune) is the driver's alone. */
export interface Build { mass: number; power: number; grip: number }
export const BUILD_KEYS = ['mass', 'power', 'grip'] as const;
export const STANDARD: Build = Object.freeze({ mass: 1, power: 1, grip: 1 });
/** The least and the most of each (chosen, and measured: the autopilot drives a course at each, test/own.test.ts). */
export const BUILD_RANGE: Record<keyof Build, readonly [least: number, most: number]> = { mass: [0.6, 1.6], power: [0.5, 2], grip: [0.7, 1.3] };

/** The speed at which the car's last gear, or its motors, reach their limit, m/s. */
export function limitSpeed(vehicle: Vehicle): number {
  const rpm = vehicle.powertrain === 'electric'
    ? Math.min(...[vehicle.front, vehicle.rear].flatMap(m => m ? [m.maxRpm / m.ratio] : []))
    : vehicle.redline / (vehicle.gears[vehicle.gears.length - 1]! * vehicle.final);
  return rpm * Math.PI / 30 * vehicle.R;
}

/** The car of that build (Build); standard, the car itself.
 *  - mass: the body's mass and its moments of inertia, and what is sized for the weight in proportion to it: the springs,
 *    the anti-roll bars and the dampers (so the car rests at the same height, and bounces and settles as it did), the
 *    brakes (the pedal does as much), the differentials' couplings and the load the tyres are rated for. The engine,
 *    the body's shape, the bump stops and the parts that heat goes into stay: a heavy car pulls away slower and heats
 *    its brakes more.
 *  - power: the engine's torque at every speed, or each motor's torque and power (what the motors take back stays);
 *    the pace's power alike, and its top speed by the cube root, as the air's drag gives, but no more than the last
 *    gear or the motors reach (limitSpeed).
 *  - grip: the tyres' peak grip on every ground, and the grip that the pace counts on. */
export function withBuild<V extends Vehicle>(vehicle: V, b: Build): V {
  if (BUILD_KEYS.every(k => b[k] === 1)) return vehicle;
  const m = b.mass, p = b.power, setups = {} as Record<Surface, Setup>, tyres = {} as Record<Surface, Tyre>;
  for (const surface of Object.keys(vehicle.setups) as Surface[]) {
    const su = vehicle.setups[surface], t = vehicle.tyres[surface];
    setups[surface] = { ...su, kf: su.kf * m, kr: su.kr * m, arbF: su.arbF * m, arbR: su.arbR * m, cb: su.cb * m, cr: su.cr * m };
    tyres[surface] = { ...t, grip: t.grip.map(g => g && { ...g, mu: g.mu * b.grip }) as Tyre['grip'], load: t.load * m, pace: t.pace * b.grip };
  }
  const body = {
    mass: vehicle.mass * m, I: vehicle.I.map(i => i * m) as Vec3, setups, tyres,
    brakeF: vehicle.brakeF * m, brakeR: vehicle.brakeR * m, handbrake: vehicle.handbrake * m,
    diffF: vehicle.diffF * m, diffFMax: vehicle.diffFMax * m, diffR: vehicle.diffR * m, diffRMax: vehicle.diffRMax * m,
    pacePower: vehicle.pacePower * p, paceTop: p > 1 ? Math.max(vehicle.paceTop, Math.min(vehicle.paceTop * Math.cbrt(p), 0.97 * limitSpeed(vehicle))) : vehicle.paceTop * Math.cbrt(p),
  };
  if (vehicle.powertrain === 'electric') {
    const motor = (x: Motor | null): Motor | null => x && { ...x, torque: x.torque * p, power: x.power * p };
    return { ...vehicle, ...body, front: motor(vehicle.front), rear: motor(vehicle.rear) };
  }
  return { ...vehicle, ...body, torque: vehicle.torque.map(([rpm, nm]): [number, number] => [rpm, nm * p]), diffC: vehicle.diffC * m, diffCMax: vehicle.diffCMax * m };
}

export function withWing<V extends Vehicle>(vehicle: V, setting: number): V {
  if (setting < 0) { const { wing: _, ...rest } = vehicle; return rest as V; }
  return { ...vehicle, wing: { ...WING_KIT, cl: Math.min(1, setting) * WING_KIT.clMax } };
}

/** What the lab switches off in a car, for testing (game/lab.ts). `heat`: nothing fades or grips by its temperature
 *  (the brakes and the motors never get hot enough to fade, and the tyres' and the battery pack's heat is not
 *  followed). `air`: the body has neither drag nor downforce, and there is no wing. `lag`: the turbo gives its boost
 *  at once (the engine's full torque at every throttle; nothing for a car with no turbo). */
export interface LabOff { heat?: boolean; air?: boolean; lag?: boolean }
/** The vehicle with parts of its physics switched off. With nothing switched off, the vehicle itself. */
export function withLab<V extends Vehicle>(vehicle: V, off: LabOff): V {
  if (!off.heat && !off.air && !off.lag) return vehicle;
  let v: Vehicle = vehicle;
  if (off.heat) {
    const cool = <T extends Thermal>(t: T): T => ({ ...t, hot: Infinity, limit: Infinity });
    const { tyreHeat: _, ...rest } = v;
    v = { ...rest, brakeHeatF: cool(v.brakeHeatF), brakeHeatR: cool(v.brakeHeatR) } as Vehicle;
    if (v.powertrain === 'electric') {
      const battery = v.battery && (({ heat: _h, ...b }) => b)(v.battery);
      v = { ...v, front: v.front && { ...v.front, heat: cool(v.front.heat) }, rear: v.rear && { ...v.rear, heat: cool(v.rear.heat) }, ...(battery ? { battery } : {}) };
    }
  }
  if (off.air) { const { wing: _w, aero: _a, floor: _f, fan: _n, ...rest } = v; v = { ...rest, cdA: 0, clA: 0 } as Vehicle; }
  if (off.lag && v.powertrain === 'combustion') v = { ...v, turbo: 0 };
  return v as V;
}

/** What holds the car up and stops it, made for `r` times the load it is made for: the springs and the anti-roll bars
 *  r times as stiff and the dampers √r, the brakes and the differentials' most r times as strong and their locking √r,
 *  and the tyres rated for that load, with their heat's window as wide. For setUpFor (a gravity r times its own) and
 *  withFans (fans that press with another force). */
function forLoad(vehicle: Vehicle, r: number) {
  const d = Math.sqrt(r), setups = {} as Record<Surface, Setup>;
  for (const surface of Object.keys(vehicle.setups) as Surface[]) {
    const su = vehicle.setups[surface];
    setups[surface] = { ...su, kf: su.kf * r, kr: su.kr * r, arbF: su.arbF * r, arbR: su.arbR * r, cb: su.cb * d, cr: su.cr * d };
  }
  return {
    setups,
    brakeF: vehicle.brakeF * r, brakeR: vehicle.brakeR * r, handbrake: vehicle.handbrake * r,
    diffF: vehicle.diffF * d, diffFMax: vehicle.diffFMax * r, diffR: vehicle.diffR * d, diffRMax: vehicle.diffRMax * r,
    tyres: Object.fromEntries(Object.entries(vehicle.tyres).map(([surface, t]) => [surface, { ...t, load: t.load * r }])) as Record<Surface, Tyre>,
    ...(vehicle.tyreHeat ? { tyreHeat: { ...vehicle.tyreHeat, window: Object.fromEntries(Object.entries(vehicle.tyreHeat.window).map(([surface, w]) => [surface, { ...w, warm: w.warm * r, hot: w.hot * r, limit: w.limit * r }])) as Record<Surface, TyreWindow> } } : {}),
  };
}

/** The vehicle set up for another gravity, so that it does there what it does under its own, with every speed
 *  smaller by the square root of the gravity ratio and every time longer by it:
 *  - springs and anti-roll bars in proportion to the gravity, so that the car rests at the same height with the
 *    same travel left, and dampers by its square root, so that a bounce dies as quickly for its length;
 *  - the engine's torque, or each motor's torque and power, by the gravity to the power of 1.5, with the final drive
 *    or each motor's reduction shorter by its square root, so that the tyres get as much of what they can hold as
 *    before, in the same gears at the same revs, and what the engine or the motors hold back with the throttle
 *    closed alike; the inertia of the engine or the rotors with the gravity, so that the wheels spin up as they did;
 *    the couplings of the differentials so that they bind the wheels as much as before; the brakes with the
 *    gravity, so that the pedal does as much; and the pace's power and top speed alike, and an electric car's top
 *    speed backwards (`reverseTop`): the speed at which a driver keeps control of a car goes with the square root of the
 *    gravity, as a corner's speed does at the same grip;
 *  - the tyres rated for the load (`load`, at which a tyre's grip for its load begins to fall) in proportion to the
 *    gravity, as a team would fit tyres sized for the car's weight there: a tyre grips less for its load the more it
 *    carries, and left as on Earth, under 2 g the tyres gripped so much less than the pace counts on that every car
 *    ran off north-cut and was wrecked, and under a low gravity they gripped some 7% more.
 *  - the tyres' compound, in proportion to the gravity: the temperatures above the air at which it grips fully, at
 *    which it starts to grip less and at which it grips least (`warm`, `hot`, `limit` of TyreWindow), as a team would
 *    fit a compound made for the heat that the car's load puts into its tyres there, which goes with the gravity
 *    (chosen). With Earth's compound, under the Moon's gravity the tyres never reached their window on north-cut, frost-line or
 *    ridge-road, and the driver with keys had 2, 0 and 1 resets from cold tyres; with the compound scaled, 1, 1 and 0,
 *    and on Titan 0, 0 and 1 where it had 2, 1 and 0 (the plan's step 10 asked for at most one).
 *  The parts that are what they are stay: the body, the tyres' grip on their rated load, the bump stops, the motors' top speed and efficiency,
 *  the brake discs and the motors as parts that heat goes into, and the air that an engine is tuned for. So under a
 *  lower gravity, where every speed is smaller by the square root of the gravity ratio, the brakes and the motors
 *  turn in proportion to the gravity less energy into heat, in the same parts: they run cooler. For the gravity the
 *  vehicle is set up for already, it is the vehicle itself. */
/** Whether a vehicle rests off its bump stops under `gravity`, m/s², with its fans pressing as they can in air of `rho`
 *  kg/m³, on the setup of every surface: its springs, as long as the setup made them for the gravity it is set up for
 *  (setUpFor), are pressed in by the weight in proportion to it (physics.ts: makeCar, the springs' rest), and from where
 *  they rest under its own gravity they have `bump` to go to the stops. Past that the car stands on its stops, and every
 *  bump and landing strikes its body on the ground: built for Mars and driven on LHS 1140 b, under 4.9 times the gravity
 *  it is built for, the electric car was wrecked there in every run, and the rovers made for the Moon and for Titan on
 *  Earth (docs/notes/portals.md, One car through every portal). A portal track offers only the builds that carry its car
 *  on all of its worlds (src/game/choice.ts: resolve). */
export function carries(vehicle: Vehicle, gravity: number, rho: number): boolean {
  const L = vehicle.a + vehicle.b, fan = vehicle.fan;
  const built = vehicle.mass * vehicle.setupGravity + (fan ? fan.force : 0), more = (vehicle.mass * gravity + (fan ? fanPress(fan, rho) : 0)) / built - 1;
  return Object.values(vehicle.setups).every(su => more * built * (vehicle.b / L) / 2 / su.kf <= su.bump && more * built * (vehicle.a / L) / 2 / su.kr <= su.bump);
}

export function setUpFor<V extends Vehicle>(vehicle: V, gravity: number): V {
  if (gravity === vehicle.setupGravity) return vehicle;
  if (!(gravity > 0)) throw new RangeError(`no car can be set up for a gravity of ${gravity} m/s²`);
  const r = gravity / vehicle.setupGravity, d = Math.sqrt(r);
  const body = {
    setupGravity: gravity, ...forLoad(vehicle, r),
    pacePower: vehicle.pacePower * r * d, paceTop: vehicle.paceTop * d,
    ...(vehicle.fan ? { fan: { ...vehicle.fan, force: vehicle.fan.force * r } } : {}),
  };
  if (vehicle.powertrain === 'electric') {
    const motor = (m: Motor | null): Motor | null => m && { ...m, torque: m.torque * r * d, power: m.power * r * d, regenTorque: m.regenTorque * r * d, regenPower: m.regenPower * r * d, ratio: m.ratio / d, inertia: m.inertia * r };
    return { ...vehicle, ...body, front: motor(vehicle.front), rear: motor(vehicle.rear), reverseTop: vehicle.reverseTop * d };
  }
  return {
    ...vehicle, ...body,
    torque: vehicle.torque.map(([rpm, nm]): [number, number] => [rpm, nm * r * d]), final: vehicle.final / d, engineI: vehicle.engineI * r,
    engineBrake: vehicle.engineBrake * r * d, engineBrakeRpm: vehicle.engineBrakeRpm * r * d,
    diffC: vehicle.diffC * d, diffCMax: vehicle.diffCMax * r,
  };
}

// ---- the motors and the battery as one setting (since 2026-12-17, as the user asked) ----
// (What a motor and a pack weigh, MOTOR_KG and PACK_KG, are by the electric car, as the fan car's fans read MOTOR_KG.)

/** The steps of the motors and the battery (the setup's "Motors and battery"), as a share of the power that the car has
 *  for the world as it is built: each step doubles both (chosen). */
export const DRIVE_STEPS: readonly number[] = [0.25, 0.5, 1, 2, 4];
/** The electric car's motors and battery, as its setup has them, after setUpFor has made the car for `gravity`: the
 *  motors' power, W, and what the pack holds, J. Their mass is the car's, as withDrive makes it. */
export interface Drive { power: number; energy: number }
/** The motors' power and the pack's energy that an electric car has for `gravity` at a step `share` of DRIVE_STEPS: the
 *  power that setUpFor gives it there, times the share; a pack that holds what it is built with as many times over as
 *  the gravity is its own, times the share's square root. A stage takes energy as the work against the forces that
 *  hold the car, which go with the gravity, over the same road (set up, every force on the car goes with the gravity):
 *  a pack in proportion holds as many stages on every world, which the electric car's 40 kWh on Earth do some five
 *  times over (5.75 kWh on COL DESCENT, the autopilot, with tools/drive.ts on 2026-12-17; on Titan, whose air takes all
 *  the power on the straights, 2.82 kWh of the 5.5). With more power or less a stage takes more energy or less, but
 *  not in proportion, as the car is not flat out all the way: with tools/drive.ts, every world, the electric and the
 *  fan car, a pack in proportion to the power, a quarter of it took 0.45 to 0.52 of the energy and four times 1.4 to
 *  2.7 (the heaviest car the most), so that the quarter's pack was too small for the fan car's two stages between
 *  services on Earth, Titan and LHS 1140 b, and the largest pack 4 to 24 times what they took. As the square root
 *  (chosen from that), the two stages take some half to three quarters of the pack at every step. The motors draw
 *  their power from it at 5.5 times what it holds an hour on Earth as built, 11 times at four times the power (chosen,
 *  as possible: cells built for power give that and more, from memory). For a car with an engine, null. */
export function driveFor(vehicle: Vehicle, share: number, gravity: number): Drive | null {
  if (vehicle.powertrain !== 'electric' || !vehicle.battery) return null;
  const r = gravity / vehicle.setupGravity, power = (vehicle.front?.power ?? 0) + (vehicle.rear?.power ?? 0);
  return { power: power * share * r * Math.sqrt(r), energy: vehicle.battery.capacity * Math.sqrt(share) * r };
}
/** A pack like `b` that holds `energy` J: the heat its cells take and its heater by what it holds, and its case's area,
 *  through which it loses heat, by that to the power of 2/3 (each chosen). */
export function packOf(b: Battery, energy: number): Battery {
  const e = energy / b.capacity, area = Math.cbrt(e * e);
  return { ...b, capacity: energy, ...(b.heat ? { heat: { ...b.heat, cap: b.heat.cap * e, hA: b.heat.hA * area, still: b.heat.still * area, eA: b.heat.eA * area, heater: b.heat.heater * e } } : {}) };
}
/** A motor as a part that its losses heat, made `size` times as large: what it holds and what takes its heat away
 *  alike, so that at `size` times the power it heats as it did (withDrive, madeFor). */
const sizedHeat = (t: Thermal, size: number): Thermal => ({ ...t, cap: t.cap * size, hA: t.hA * size, still: t.still * size, eA: t.eA * size });
/** The vehicle with motors and a battery of a step `share` of DRIVE_STEPS for `gravity` (driveFor), to be set up for
 *  that gravity next (setUpFor, which then gives the motors that power): their mass in place of what it was
 *  (MOTOR_KG, PACK_KG), and what is sized for the car's weight made for it, as setUpFor makes a car for a heavier load
 *  (forLoad, for its weight and the fans' force together) and the dampers by the mass too, so that the car rests as
 *  high and settles as it did; a fan car's fans made to press with the share of its weight they did, as setUpFor makes
 *  them for a gravity, but never with more than their most in the air they were built for (Fan.most: as built, the fan
 *  car's are at it, so a heavier car's press with the force they had, a smaller share of its weight). On Titan, where
 *  the fans have force to spare, the fan car set up with the fans' force as it was, 300 kg lighter, was 6.1% quicker
 *  than before, and with it made smaller with the mass 3.1% (tools/drive.ts); its moments of inertia with its mass (chosen, as withBuild does: the pack lies low in the middle, so a
 *  lighter one takes less from them than that, and raises the centre of mass a little, which is left out). Each motor's
 *  torque, power, what it takes back and its rotor by the share; as a part that its losses heat, as large as its power
 *  set up, so that a motor at all its power heats as it does on Earth. The pack as packOf makes it. The pace's power by
 *  the share and its top speed by the share's cube root, as withBuild's power. An engine's car, or an electric car's at
 *  its own step and gravity, is the vehicle itself. */
export function withDrive<V extends Vehicle>(vehicle: V, share: number, gravity: number): V {
  const drive = driveFor(vehicle, share, gravity);
  if (!drive || vehicle.powertrain !== 'electric' || (share === 1 && gravity === vehicle.setupGravity)) return vehicle;
  const b = vehicle.battery!, power = (vehicle.front?.power ?? 0) + (vehicle.rear?.power ?? 0), r = gravity / vehicle.setupGravity, size = share * r * Math.sqrt(r);
  const mass = vehicle.mass + (drive.power - power) * MOTOR_KG + (drive.energy - b.capacity) * PACK_KG, M = mass / vehicle.mass, damp = Math.sqrt(M);
  const fan = vehicle.fan && { ...vehicle.fan, force: Math.min(vehicle.fan.force * M, Math.max(vehicle.fan.force, vehicle.fan.most)) };
  const W = vehicle.mass * vehicle.setupGravity, F = vehicle.fan?.force ?? 0, loaded = forLoad(vehicle, (mass * vehicle.setupGravity + (fan?.force ?? 0)) / (W + F));
  const setups = Object.fromEntries((Object.entries(loaded.setups) as [Surface, Setup][]).map(([surface, su]) => [surface, { ...su, cb: su.cb * damp, cr: su.cr * damp }])) as Record<Surface, Setup>;
  const motor = (m: Motor | null): Motor | null => m && { ...m, torque: m.torque * share, power: m.power * share, regenTorque: m.regenTorque * share, regenPower: m.regenPower * share, inertia: m.inertia * share, heat: sizedHeat(m.heat, size) };
  return {
    ...vehicle, ...loaded, setups, mass, I: vehicle.I.map(i => i * M) as Vec3, front: motor(vehicle.front), rear: motor(vehicle.rear), battery: packOf(b, drive.energy),
    ...(fan ? { fan } : {}),
    pacePower: vehicle.pacePower * share, paceTop: share > 1 ? Math.max(vehicle.paceTop, Math.min(vehicle.paceTop * Math.cbrt(share), 0.97 * limitSpeed(vehicle))) : vehicle.paceTop * Math.cbrt(share),
  };
}

// ---- the cars made for one world each (AL of docs/PLAN.md); here, after what withBuild and setUpFor read ----

/** The electric car made for another mass and another world's gravity (withBuild, setUpFor), with its power a share
 *  of what that would give it, and on wheels of radius `R`, its motors geared to reach the same speeds on them; its
 *  pack sized as withDrive would size it there for that power (driveFor: since 2026-12-17; until then each had the
 *  electric car's 40 kWh), and its motors as parts that their losses heat sized by their power against the electric
 *  car's, as withDrive sizes them (since 2026-12-20, as the user asked: until then each had the electric car's, and the
 *  high-gravity car's 625 kW heated them 2.8 times as fast as the electric car's 220 kW, and the rovers' few kW hardly
 *  at all). Its mass is the one chosen for it, whatever its pack. */
function madeFor(home: { id: string; gravity: number }, mass: number, power: number, R: number): ElectricVehicle {
  const m = mass / ELECTRIC.mass, built = setUpFor(withBuild(ELECTRIC, { mass: m, power: m * power, grip: 1 }), home.gravity), k = R / ELECTRIC.R;
  const motor = (x: Motor | null): Motor | null => x && { ...x, ratio: x.ratio * k, heat: sizedHeat(x.heat, x.power / (x === built.front ? ELECTRIC.front! : ELECTRIC.rear!).power) };
  return { ...built, home: home.id, R, front: motor(built.front), rear: motor(built.rear), battery: packOf(ELECTRIC.battery!, driveFor(ELECTRIC, m * power, home.gravity)!.energy) };
}

/** Setups with the centre of mass `up` higher and `travel` more to the springs' stops than the car they are made
 *  from. */
const setupsUp = (v: Vehicle, up: number, travel: number): Record<Surface, Setup> =>
  Object.fromEntries(Object.entries(v.setups).map(([surface, su]) => [surface, { ...su, cgH: su.cgH + up, bump: su.bump + travel }])) as Record<Surface, Setup>;
/** A pack kept warmer while the car stands, from `coldest` K, in a case that lets out `share` of the heat that the
 *  electric car's does (both chosen): a pack made for a cold world starts a stage giving all its current. */
const warmPack = (v: ElectricVehicle, coldest: number, share: number): Battery => {
  const b = v.battery!, h = b.heat!;
  return { ...b, heat: { ...h, hold: [coldest, h.hold[1]], hA: h.hA * share, still: h.still * share, eA: h.eA * share } };
};
/** A rover's size, as the Apollo Lunar Roving Vehicle's (its page on Wikipedia, read on 2026-12-15 through a summary:
 *  a wheelbase of 2.3 m, wheels 81 cm across, 36 cm off the ground, 210 kg that carried 440 kg; its track of 1.83 m
 *  from memory): its wheels stand out beside the body, and its springs have 10 cm more travel to their stops (chosen).
 *  Its centre of mass is as low as the electric car's: 11 cm higher, for its clearance, the driver with keys left the
 *  road on the Moon three times as often, and on Mars, with a pack kept warm too, 13 times where it left it twice
 *  (tools/drive.ts). */
const ROVER = { a: 1.15, b: 1.15, track: 0.915, R: 0.405, travel: 0.1 } as const;

/** The Moon rover (AL of docs/PLAN.md, as the user chose on 2026-12-09 and 2026-12-14): a rally car made for the Moon,
 *  light, and since 2026-12-17 with more power for its mass than the electric car. The
 *  rovers' size, as heavy as the Roving Vehicle full (650 kg), and the electric car made for that mass and for the
 *  Moon's gravity (madeFor) with 1.3 times its power per tonne (chosen: the Roving Vehicle's 0.76 kW, for 13 km/h, is no
 *  rally car's. Until 2026-12-17 it had 0.7, as the user thought less easier to hold; on CRATER RIM's wide road the user
 *  then found it too slow). Its pace's top speed is the electric car's there: withBuild takes it down by the cube root of
 *  the power, as the air's drag would, and the Moon has no air; its wheels lighter for their size (chosen), and no aero kit,
 *  as there is no air for one. */
const MOON_BUILT = madeFor(MOON, 650, 1.3, ROVER.R);
export const MOON_ROVER: ElectricVehicle = {
  ...MOON_BUILT, paceTop: setUpFor(ELECTRIC, MOON.gravity).paceTop, id: 'moon-rover', name: 'Moon rover', bare: true,
  a: ROVER.a, b: ROVER.b, track: ROVER.track, wheelI: 1.1, setups: setupsUp(MOON_BUILT, 0, ROVER.travel),
};

/** The Mars rover (AL of docs/PLAN.md): Mars's grip is low, as the Moon's is, and its air too thin for an aero kit
 *  (menu-recommend.md), so it is a rover too, of the rovers' size, 900 kg, with the electric car's power per tonne made
 *  for Mars (all chosen); white. A pack kept warm (which starts at 15 °C, where the electric car's starts at −10 °C and
 *  gives 0.67 of its current) made the autopilot no quicker there, as the grip and not the power sets its pace, and
 *  the driver with keys left the road twice where it left it none: it has the electric car's. */
const MARS_BUILT = madeFor(MARS, 900, 1, ROVER.R);
export const MARS_ROVER: ElectricVehicle = {
  ...MARS_BUILT, id: 'mars-rover', name: 'Mars rover', bare: true,
  a: ROVER.a, b: ROVER.b, track: ROVER.track, wheelI: 1.3, setups: setupsUp(MARS_BUILT, 0, ROVER.travel),
};

/** The Titan rover (AL of docs/PLAN.md, as the user chose on 2026-12-14): made against what holds the electric car
 *  back on Titan, its air, 4.5 times as dense as Earth's, in which it reaches 13 m/s at most, and its pack, which the
 *  cold (94 K) starts at −10 °C. It has 0.57 of the electric car's drag area (0.4 m², a low closed body), a pack kept
 *  at 15 °C or more in a case that lets out a third of the heat, wheels 1 m across for the sand of the dunes, which
 *  sinks them less (soil.ts), the rovers' size, the electric car's mass and power per tonne made for Titan, and the
 *  aero kit, which that air makes strong (all chosen); ice blue. Lighter (1000 kg) or with more power (1.4 or 2 times
 *  per tonne), the driver with keys left the road 14 to 29 times in nine stages, where in the electric car it left it
 *  6 times. */
const TITAN_BUILT = madeFor(TITAN, 1350, 1, 0.5);
export const TITAN_ROVER: ElectricVehicle = {
  ...TITAN_BUILT, id: 'titan-rover', name: 'Titan rover', cdA: 0.4,
  a: ROVER.a, b: ROVER.b, track: ROVER.track, wheelI: 1.6, setups: setupsUp(TITAN_BUILT, 0, ROVER.travel),
  battery: warmPack(TITAN_BUILT, 288, 1 / 3),
};

/** The high-gravity car (AL of docs/PLAN.md: the user's "special rally car for high gravity", for LHS 1140 b at 1.87
 *  g): made against what holds the electric car back there, its brakes, whose discs reach 630 to 730 °C on the long
 *  descents, past their fade at 650 °C, and its battery, of which a stage takes up to 12 kWh of 40. Its discs are
 *  1.75 times as heavy with 1.4 times the area in front and 1.8 and 1.7 behind, its battery 60 kWh (150 kg more, as
 *  chosen then; 125 kg at PACK_KG's 160 Wh/kg; withDrive's rule would give it 79 kWh, and its 60 are kept as chosen),
 *  and its track 8 cm wider for the load (all chosen); 1500 kg, the electric car's power per tonne made for the
 *  gravity there, the aero kit; deep green. With its centre of mass 5 cm lower too, it struck the ground on landing. */
const HIGH_BUILT = madeFor(LHS_1140_B, 1500, 1, ELECTRIC.R);
export const HIGH_G: ElectricVehicle = {
  ...HIGH_BUILT, id: 'high-g', name: 'High-gravity car', track: ELECTRIC.track + 0.04,
  brakeHeatF: disc(14, 0.31, true), brakeHeatR: disc(8, 0.2, true),
  battery: packOf(ELECTRIC.battery!, 60 * 3.6e6),
};

/** The cars made for one world each (AL of docs/PLAN.md), offered only there. */
export const WORLD_CARS: readonly Vehicle[] = [MOON_ROVER, MARS_ROVER, TITAN_ROVER, HIGH_G];
/** Every car, in the page's order: the five offered everywhere, then those made for one world. */
export const CARS: readonly Vehicle[] = [...VEHICLES, ...WORLD_CARS];
