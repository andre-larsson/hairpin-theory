// The setup that is recommended for a car on a world: the rear wing and the driver's setup (vehicle.ts: Tune) for
// the gravity and the air it is driven in, on the ground of the stage. Numbers only. It is worked out from the car's
// own numbers, the gravity and the air, not looked up by world, so a world of the driver's own has one too.
//
// The driver's setup moves from the car as built only where the races said so: driven with the autopilot and with the
// keys driver on every world, its stages and its domes, with every car that runs there, at each step of each setting,
// it had to be quicker on the stages beyond their noise for both drivers, with no more resets. Nothing was: set up for
// the gravity (setUpFor), the car already does on each world what it does on Earth.
//
// The aero kit (vehicle.ts: withKit), which every car is built with since 2026-12-15, is recommended as built, at
// Medium, everywhere. Driven by the page's own drivers, whose reference speeds know the kit's air (pace.ts: kitAir),
// on every world and its stages and domes, every car, it was quicker than none by 1% to 1.5% of the median race on
// every world with air, Low a little less and High a few tenths of a percent more, with the keys driver's resets
// changing from one setting to the next by more than any trend; as built its downforce is shared between the axles as
// the weight is, and High puts more of it on the rear. The why says what it does there. What was measured, with the
// tables: docs/notes/menu-recommend.md.
//
// The motors and the battery are recommended away from as built (since 2026-12-17, as the user asked): a step more
// where the air ends the car's speed before its gears and tyres do, as on Titan (driveOf). So is a fan car's fan force
// (since 2026-12-20, as the user asked): the strongest step that the air lets its fans press with, where that is more
// than stock (fansOf).

import type { Environment } from '../sim/environment.ts';
import type { Surface } from '../sim/stage.ts';
import { AS_BUILT, FAN_FORCES, KIT_BUILT, WING_E, breath, fanPress, fanReach, limitSpeed, packPace, withDrive, withKit, type ElectricVehicle, type Tune, type Vehicle } from '../sim/vehicle.ts';

export interface Recommended {
  /** The aero kit's setting (choice.ts: Choice.wing): as built, KIT_BUILT, everywhere. */
  wing: number;
  tune: Tune;
  /** The turbo's anti-lag (choice.ts: Choice.antilag): on, on every world, as the car is built. Chosen without the user
   *  on 2026-12-14 (AP of docs/PLAN.md): it costs nothing but fuel, which no stage counts, and the boost it holds is
   *  there out of every corner wherever the engine runs. Nothing for a car with no turbo. */
  antilag: boolean;
  /** A fan car's fans' force (choice.ts: Choice.fans): the strongest step the air allows, on a car set up for the
   *  gravity (fansOf); as built, 1, elsewhere and for a car with no fans. */
  fans: number;
  /** An electric car's motors and battery (choice.ts: Choice.drive): as built for the gravity, 1, or twice as strong
   *  where the air ends its speed and it can use them (driveOf). */
  drive: number;
  /** On a portal track, the world the car is built for (choice.ts: Choice.builtFor): '', the car as it is built. */
  builtFor: string;
  /** Why, for each: one line; for the fans' force, only for a car with fans; for the motors and battery, only for an
   *  electric car. */
  why: Record<'wing' | keyof Tune, string> & { fans?: string; drive?: string; builtFor?: string };
}

/** What the recommendation goes by, for a car in an air, with its aero kit as built.
 *  power: what the car has there, W: the pace's, less what an engine loses in thin oxygen and a cold pack holds back.
 *  reach: the fastest it goes there, m/s: its top speed, or the speed at which the drag of its body and its kit takes
 *    all its power, if that is less (½ ρ v³ (cdA + the kit's) = power).
 *  grip: of the car's weight, the share that the kit pushes down with at that speed (½ ρ v² (the floor's clA + the
 *    wing's area cl) / m g): what it adds to the grip in a corner taken that fast.
 *  drag: of the car's power, the share that the kit's drag takes at that speed.
 *  gears: the speed at which the last gear, or the motors, reach their limit, m/s (vehicle.ts: limitSpeed). */
export interface Basis { power: number; reach: number; grip: number; drag: number; gears: number }

/** The kit's lift area and drag area, m², on a vehicle fitted with it. */
export function kitAreas(kit: Vehicle): { lift: number; drag: number } {
  const w = kit.wing, f = kit.floor;
  return {
    lift: (f ? f.clA : 0) + (w ? w.area * w.cl : 0),
    drag: (f ? f.cdA : 0) + (w ? w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) : 0),
  };
}

export function basisOf(vehicle: Vehicle, env: Environment): Basis {
  const rho = env.airDensity, m = vehicle.mass, g = env.gravity, kit = kitAreas(withKit(vehicle, KIT_BUILT));
  const power = vehicle.pacePower * breath(vehicle, env.oxygen) * packPace(vehicle, env.temperature);
  const reach = rho > 0 && power > 0 ? Math.min(vehicle.paceTop, Math.cbrt(2 * power / (rho * (vehicle.cdA + kit.drag)))) : vehicle.paceTop;
  const q = 0.5 * rho * reach * reach;
  return { power, reach, grip: q * kit.lift / (m * g), drag: power > 0 ? q * kit.drag * reach / power : 0, gears: limitSpeed(vehicle) };
}

/** Of the car's weight, the least share that the kit must press down with at the speed the car reaches for the why to
 *  say what it gives: below it, the air is too thin for any setting to matter (chosen: a hundredth, which on Mars's air
 *  the kit does not reach, and under a dome or in Titan's air it passes many times). */
const THIN = 0.01;

/** The most a fan car's fans can press with in air of `rho`, as a share of the force they are built with. */
const fanMost = (v: Vehicle, rho: number): number => v.fan ? fanReach(v.fan, rho) / v.fan.force : 1;
/** The fans' force recommended, as a share of the stock force: on a car set up for the gravity, the strongest step of the
 *  setup's (FAN_FORCES) that the air lets them press with. That is more than stock under a dome off Earth and in Titan's
 *  air, where at stock they press with the share of the car's weight that they do on Earth and the air allows 3 to 15
 *  times that. Driven at every step on all five worlds, every course both ways (docs/notes/menu-recommend.md), more
 *  force was quicker on every course with both drivers wherever the air allowed it, with no reset more: at the
 *  strongest step, 15 to 17% with the autopilot and 17 to 21% with keys under the domes, 15 and 17% in Titan's air. Past
 *  the setup's last step, 400%, the autopilot was slower again. Stock where the air allows no more (Earth, LHS 1140 b,
 *  Mars's own air, the Moon's vacuum), for a car built for another gravity, and for a car with no fans. */
export const fansOf = (v: Vehicle, env: Environment): number =>
  !v.fan || v.setupGravity !== env.gravity ? 1 : Math.max(1, ...FAN_FORCES.filter(x => x <= fanMost(v, env.airDensity)));
/** How strong the motors are recommended, as a share of the stock ones. In air so thick that its drag takes all of the
 *  stock motors' power below the car's top speed (Titan's), twice as strong, as the user asked on 2026-12-17, where the car
 *  can use them: on a road laid for the world's gravity (`laid`, stage.ts: Laying), whose corners are wide enough for the
 *  speed, and on any road for a car that its fans hold down. On Titan's narrower roads the driver with keys left the road three
 *  times as often with them in a car with no fans (docs/notes/menu-recommend.md). Elsewhere the stock ones, and for a car
 *  that is not set up for the gravity, whose motors are far too strong there already. */
export const driveOf = (v: Vehicle, env: Environment, laid: boolean): 1 | 2 =>
  v.powertrain === 'electric' && !!v.battery && v.setupGravity === env.gravity && (laid || !!v.fan) && basisOf(v, env).reach < v.paceTop ? 2 : 1;
const pc = (x: number): string => `${+(x * 100).toPrecision(2)}%`;
const n3 = (x: number): string => String(+x.toPrecision(3));

/** What is recommended for `vehicle` (the car as it runs, with no kit and as built: in the driver's build, and set
 *  up for the gravity if the choice says so) in the air of `env` (a dome's, under a dome) on a road of `surface`, and whether the road is `laid` for the world. */
export function recommendedFor(vehicle: Vehicle, env: Environment, _surface: Surface, laid = false): Recommended {
  // (the kit and the gearing are weighed for the car with the motors recommended)
  const drive = driveOf(vehicle, env, laid), driven = withDrive(vehicle, drive, vehicle.setupGravity), b = basisOf(driven, env), g = env.gravity, setUp = vehicle.setupGravity === g;
  const share = Math.round(vehicle.brakeF / (vehicle.brakeF + vehicle.brakeR) * 100);
  // each why is a sentence of its own, which names the setting and what is recommended for it, so that it can be read
  // apart from the others (the menu's setup card lists them); it says what the setting does here, not how that was
  // found (recommend.ts's header and docs/notes/menu-recommend.md have the runs behind each)
  // a fan car's fans press it whatever the kit's setting, at any speed: the card says with how much (vehicle.ts: Fan)
  // (at stock, and at the force recommended: fansOf's step, which the air allows in full; of the weight of the car as
  // recommended, with its kit, as the menu's card of the fan force has it)
  const fans = vehicle.fan ? fanPress(driven.fan!, env.airDensity) / (withKit(driven, KIT_BUILT).mass * g) : 0, fansAt = fansOf(vehicle, env);
  const kit = !(env.airDensity > 0) ? 'with no air it does nothing, at any setting'
    : b.grip < THIN ? 'the air here is too thin for any setting to matter'
    : `flat out it presses the car down with ${pc(b.grip)} of its weight` + (vehicle.fan ? '' : ', shared as the weight is');
  const wing = `Aero kit at Medium, as built: ${kit}` + (!vehicle.fan ? '.' : !(env.airDensity > 0) ? ', nor do its fans.' : `; its fans press with ${pc(fans * fansAt)} at any speed.`);
  const elsewhere = `The car is built for ${n3(vehicle.setupGravity)} m/s², not the ${n3(g)} here: set that first.`;
  return {
    wing: KIT_BUILT, tune: { ...AS_BUILT }, antilag: true, fans: fansAt, drive, builtFor: '',
    why: {
      wing,
      ...(vehicle.powertrain !== 'electric' || !vehicle.battery ? {} : { drive: driveWhy(driven as ElectricVehicle, g, drive) }),
      ...(!vehicle.fan ? {} : { fans: !(env.airDensity > 0) ? 'Stock fan force: with no air the fans press with nothing.'
        : fansAt > 1 ? `Fan force at ${pc(fansAt)}: the fans press with ${pc(fans * fansAt)} of the car's weight, where stock is ${pc(fans)}, for more grip in every corner.`
        : `Stock fan force: the fans press with ${pc(fans)} of the car's weight` + (fanMost(vehicle, env.airDensity) > 1.01 ? `, and in this air could press with up to ${pc(fans * fanMost(vehicle, env.airDensity))}.` : ', all they can in this air.') }),
      ride: 'Stock ride height: change it for a stage with many crests, or none.',
      springs: setUp ? 'Stock springs: change them to suit how you drive.' : `Stock springs. ${elsewhere}`,
      brakes: `Stock front brakes, ${share}% of the braking.`,
      diff: setUp ? 'Stock differentials: change them to suit how you drive.' : `Stock differentials. ${elsewhere}`,
      gearing: b.gears > b.reach * 1.01
        ? `Stock gearing: the last gear reaches ${kmh(b.gears)} km/h, more than the ${kmh(b.reach)} km/h the car reaches here.`
        : `Stock gearing: the last gear runs out at ${kmh(b.gears)} km/h.`,
    },
  };
}

const kmh = (ms: number): number => Math.round(ms * 3.6);

/** The car recommended on a portal track (since 2026-12-21, as the user asked: "the recommended being the best
 *  setup/car with the best tradeoffs"): the fan car, the quickest of the three that run them, over both tracks with
 *  both of the tests' drivers, as built (tools/portals.ts, nine runs of each, the median): on WORLD LINE 546 s with the
 *  autopilot where the electric car takes 680 and the high-gravity car 675, and 978 s with keys where they take 1033 and
 *  1043; on WORLD HOPS 177 s and 203 s where 220 and 218, and 253 and 281. What it gives for that: on WORLD LINE the
 *  driver with keys was put back 649 times in its nine runs, the electric car 235, and one of its runs did not finish
 *  in an hour (docs/notes/portals.md, One car through every portal). */
export const PORTAL_CAR = 'fan';

/** What is recommended for `vehicle` (the car as built, with no kit) on a portal track through `worlds`: the car as it
 *  is built, for its own world, and as built in every setting (since 2026-12-21, when the car became one car through
 *  every world). Driven over both tracks, both drivers, three runs of each (nine as built and built for LHS 1140 b;
 *  tools/portals.ts): built for LHS 1140 b, the electric car and the fan car were put back more often by the driver
 *  with keys on both tracks (on WORLD LINE 1123 times against 235 in nine runs, and 892 against 649), for the same time
 *  and 3% less with the autopilot; built for a world lighter than Earth they rest on their bump stops on LHS 1140 b
 *  (vehicle.ts: carries), and are not offered. No other step of any setting was quicker for both drivers with no more
 *  resets on WORLD LINE; on WORLD HOPS only the fan car's fans at 200% or more, by 0.3% and 4%, with which on WORLD
 *  LINE the driver with keys was put back nine times as often. Each why says what the setting does on the track's
 *  worlds. */
export function portalRecommendedFor(vehicle: Vehicle, worlds: readonly Environment[]): Recommended {
  const own = { ...worlds[0]!, gravity: vehicle.setupGravity }, base = recommendedFor(vehicle, own, 'gravel');
  const named = (g: number): string => { const w = worlds.find(x => x.gravity === g); return w ? w.id === 'moon' ? 'the Moon' : w.name : `${n3(g)} m/s²`; };
  // the kit: how hard it presses the car down flat out, as a share of its weight, in the thickest air of the track
  const aired = worlds.filter(w => w.airDensity > 0), thick = aired.reduce((a, w) => w.airDensity > a.airDensity ? w : a, aired[0] ?? worlds[0]!);
  const grip = aired.length ? basisOf(vehicle, thick).grip : 0, airless = worlds.filter(w => !(w.airDensity > 0)).map(w => named(w.gravity));
  const and = (xs: readonly string[]): string => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '';
  const wing = `Aero kit at Medium, as built: flat out on ${named(thick.gravity)} it presses the car down with ${pc(grip)} of its weight` + (airless.length ? `; on ${and(airless)}, with no air, it does nothing.` : '.');
  const press = (w: Environment): number => vehicle.fan ? fanPress(vehicle.fan, w.airDensity) / vehicle.fan.force : 0;
  const full = worlds.filter(w => press(w) > 0.99).map(w => named(w.gravity)), some = worlds.filter(w => press(w) > 0 && press(w) <= 0.99).map(w => named(w.gravity));
  const fans = `Stock fan force: its fans press with all of it in the air of ${and(full)}` + (some.length ? `, a little on ${and(some)}` : '') + (airless.length ? `, and none on ${and(airless)}.` : '.');
  const builtFor = `Built for ${named(vehicle.setupGravity)}, as it is built: its springs, brakes and power suit ${named(vehicle.setupGravity)}, and are stiffer and stronger than the lighter worlds here need.`;
  const e = vehicle.powertrain === 'electric' && vehicle.battery ? vehicle : null;
  return {
    ...base, builtFor: '',
    why: {
      ...base.why, wing, builtFor, gearing: `Stock gearing: the last gear runs out at ${kmh(limitSpeed(vehicle))} km/h.`,
      ...(vehicle.fan ? { fans } : {}),
      ...(e ? { drive: `Stock motors and battery, ${n3(motorsOf(e) / 1000)} kW and ${n3(e.battery!.capacity / 3.6e6)} kWh, sized for ${named(vehicle.setupGravity)}: on the lighter worlds that is more power than the tyres can use.` } : {}),
    },
    // (as built, whatever the air of the first world would ask)
    fans: 1, drive: 1,
  };
}
const motorsOf = (v: ElectricVehicle): number => (v.front?.power ?? 0) + (v.rear?.power ?? 0);

/** Why the motors and battery recommended, `drive` times the stock ones: what they are, and for how long the pack feeds
 *  the motors flat out; or what the stronger ones are for. */
function driveWhy(v: ElectricVehicle, g: number, drive: 1 | 2): string {
  const motors = [v.front, v.rear].flatMap(m => m ? [m] : []), power = motors.reduce((p, m) => p + m.power, 0), drawn = motors.reduce((p, m) => p + m.power / m.efficiency, 0);
  const minutes = Math.round(v.battery!.capacity / drawn / 60);
  if (drive === 2) return `Motors and battery: ${n3(power / 1000)} kW and ${n3(v.battery!.capacity / 3.6e6)} kWh, twice the stock power, as the thick air here holds the car back.`;
  return `Stock motors and battery, ${n3(power / 1000)} kW and ${n3(v.battery!.capacity / 3.6e6)} kWh: ${v.setupGravity === g ? 'sized for the gravity here' : `sized for ${n3(v.setupGravity)} m/s², not the ${n3(g)} here`}, and flat out for ${minutes} minutes.`;
}
