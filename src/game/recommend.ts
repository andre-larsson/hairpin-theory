// The setup that is recommended for a car on a world: the rear wing and the driver's setup (vehicle.ts: Tune) for
// the gravity and the air it is driven in, on the ground of the stage. Numbers only. It is worked out from the car's
// own numbers, the gravity and the air, not looked up by world, so a world of the driver's own has one too.
//
// The driver's setup moves from the car as built only where the races said so: driven with the autopilot and with the
// keys driver on every world, its stages and its domes, with every car that runs there, at each step of each setting,
// it had to be quicker on the stages beyond their noise for both drivers, with no more resets. Nothing was: set up for
// the gravity (setUpFor), the car already does on each world what it does on Earth.
//
// The wing is recommended for a driver who uses its grip, as the user asked on 2026-12-08. The game's own drivers and
// the rivals do not: the reference speeds they go by know no air (pace.ts), so for them a wing is only drag. Drivers
// whose reference speeds had the air in them were quicker with the wing at half on sealed roads, by 0.1% to 0.4% in
// Earth's air and more in thicker, and went off no more often, while the load it adds to the rear wheels alone stayed
// under three tenths of what they carry; past that, and on gravel and snow, they were not quicker or went off more.
// So: the wing at half on a sealed road where there is air enough for it and its load on the rear is moderate, and
// none elsewhere; the why says the number that decides it. What was measured, with the tables:
// docs/notes/menu-recommend.md.

import type { Environment } from '../sim/environment.ts';
import type { Surface } from '../sim/stage.ts';
import { AS_BUILT, TUNE_STEP, WING_E, WING_KIT, breath, limitSpeed, packPace, type Tune, type Vehicle } from '../sim/vehicle.ts';

export interface Recommended {
  /** The rear wing's setting, 0 flat to 1 steepest, or −1 for none. */
  wing: number;
  tune: Tune;
  /** Why, for each: one line. */
  why: Record<'wing' | keyof Tune, string>;
}

/** What the recommendation goes by, for a car in an air.
 *  power: what the car has there, W: the pace's, less what an engine loses in thin oxygen and a cold pack holds back.
 *  reach: the fastest it goes there, m/s: its top speed, or the speed at which its body's drag takes all its power, if
 *    that is less (½ ρ v³ cdA = power).
 *  grip: of the car's weight, the share that the wing at half pushes down with at that speed (½ ρ v² area cl / m g):
 *    what it adds to the grip in a corner taken that fast.
 *  drag: of the car's power, the share that the wing at half takes at that speed (½ ρ v³ area cd), its profile's drag
 *    and the drag that its downforce induces.
 *  rear, front: what the wing's downforce adds to the load on the rear axle and on the front, as a share of what each
 *    carries at rest. It pushes down z behind the centre of mass, past the rear axle (b behind it), so the rear axle
 *    takes more than all of it, grip (a + z) / a of its own load, and the front is lifted, grip (b − z) / b. The wing's
 *    drag, above the centre of mass, moves a little more from the front to the rear (about a tenth of its downforce),
 *    and is left out.
 *  gears: the speed at which the last gear, or the motors, reach their limit, m/s (vehicle.ts: limitSpeed). */
export interface Basis { power: number; reach: number; grip: number; drag: number; rear: number; front: number; gears: number }

/** The wing's setting that the recommendation weighs: half of its steepest. */
const HALF = 0.5;

export function basisOf(vehicle: Vehicle, env: Environment): Basis {
  const rho = env.airDensity, m = vehicle.mass, g = env.gravity, { a, b } = vehicle;
  const power = vehicle.pacePower * breath(vehicle, env.oxygen) * packPace(vehicle, env.temperature);
  const reach = rho > 0 && power > 0 ? Math.min(vehicle.paceTop, Math.cbrt(2 * power / (rho * vehicle.cdA))) : vehicle.paceTop;
  const cl = HALF * WING_KIT.clMax, cd = WING_KIT.cd0 + cl * cl / (Math.PI * WING_E * WING_KIT.aspect), q = 0.5 * rho * reach * reach * WING_KIT.area;
  const grip = q * cl / (m * g);
  return {
    power, reach, grip, drag: power > 0 ? q * cd * reach / power : 0,
    rear: grip * (a + WING_KIT.z) / a, front: grip * (b - WING_KIT.z) / b, gears: limitSpeed(vehicle),
  };
}

/** Of a stage's time, the share that the grip of fast corners and of the brakes sets, where the wing's grip saves time;
 *  on the straights its drag costs time instead. Measured: the reference speeds with the air in them (the wing's
 *  downforce in the corners and under the brakes, the drag under power) were quicker with the wing at half by about a
 *  fifth of grip / 2 − drag / 3, which is what a corner taken at √(1 + grip) the speed and a top speed (1 − drag)^⅓
 *  as high would give if all of the time were spent at that speed (docs/notes/menu-recommend.md). */
const CORNERING = 0.2;

/** The share of the time that the wing at half saves a driver who takes every corner as fast as its grip allows:
 *  negative where its drag costs more than its grip gives. The game's autopilot and rivals do not (pace.ts knows no
 *  air), so for them it saves nothing. */
export const wingSaves = (b: Basis): number => CORNERING * (b.grip / 2 - b.drag / 3);

/** The spread of a race's time from one run to the next, with the keys driver, as a share: measured, the median over
 *  the races of each world of seven runs at skills a ten-thousandth apart was 0.04% to 0.09%. A saving below it
 *  cannot be told from luck. */
const SPREAD = 0.0005;

/** The most that the wing at half may add to the rear axle's load, as a share of what it carries, at the speed the car
 *  reaches. Measured on sealed roads with drivers who use the wing's grip, nine runs a race: at 9% (Earth's air, at
 *  any gravity) and at 27% (Titan's air at Titan's gravity, and at Earth's) they were quicker and went off no more; at
 *  34% (4.8 kg/m³ at 4 m/s²) they were quicker and went off in 23 runs of 108 where they had in none; at 43%
 *  (21.6 kg/m³ at Titan's gravity) they were slower. The wing pushes on the rear wheels only, and the car runs wide. */
const REAR_MOST = 0.3;

const pc = (x: number): string => `${+(x * 100).toPrecision(2)}%`;
const n3 = (x: number): string => String(+x.toPrecision(3));

/** What is recommended for `vehicle` (the car as it runs, with no wing and as built: in the driver's build, and set
 *  up for the gravity if the choice says so) in the air of `env` (a dome's, under a dome) on a road of `surface`. */
export function recommendedFor(vehicle: Vehicle, env: Environment, surface: Surface): Recommended {
  const b = basisOf(vehicle, env), g = env.gravity, setUp = vehicle.setupGravity === g, v = Math.round(b.reach);
  const share = Math.round(vehicle.brakeF / (vehicle.brakeF + vehicle.brakeR) * 100);
  const saves = wingSaves(b);
  // each why is a sentence of its own, which names the setting and what is recommended for it, so that it can be read
  // apart from the others (the menu's setup card lists them)
  const fit = env.airDensity > 0 && saves >= SPREAD && surface === 'tarmac' && b.rear <= REAR_MOST;
  const wing = !(env.airDensity > 0) ? 'No rear wing: there is no air here (0 kg/m³), so a wing gives no grip.'
    : saves < SPREAD ? `No rear wing: in ${n3(env.airDensity)} kg/m³ of air a wing at half saves about ${pc(Math.max(0, saves))}, less than one run differs from the next.`
    : surface !== 'tarmac' ? `No rear wing: on ${surface} one at half was no quicker in 9 runs a stage, and the car went off as often or more.`
    : b.rear > REAR_MOST ? `No rear wing: one at half would put ${pc(b.rear)} more load on the rear wheels alone, and the car runs wide.`
    : `The rear wing at half: on a sealed road it saves about ${pc(saves)} at ${v} m/s, if you use its grip in the corners.`;
  const set = setUp ? `set for this gravity, ${n3(g)} m/s²` : `set for ${n3(vehicle.setupGravity)} m/s², not ${n3(g)}`;
  return {
    wing: fit ? HALF : -1, tune: { ...AS_BUILT },
    why: {
      wing,
      ride: `The ride height as built, the centre of mass ${Math.round(vehicle.setups[surface].cgH * 100)} cm up: ${cm(1)} or ${cm(2)} cm higher or lower did not make both drivers quicker.`,
      springs: setUp
        ? `The springs as built, ${set}: a step or two softer or stiffer did not make both drivers quicker.`
        : `The springs as built, ${set}: set the car up for this gravity first.`,
      brakes: `The brakes as built, ${share}% of the braking at the front: ${pts(1)} or ${pts(2)} points either way did not make both drivers quicker.`,
      diff: setUp
        ? `The differentials as built, ${set}: tighter or looser did not make both drivers quicker.`
        : `The differentials as built, ${set}: set the car up for this gravity first.`,
      gearing: b.gears > b.reach * 1.01
        ? `The gearing as built: the last gear reaches ${Math.round(b.gears)} m/s, past the ${v} m/s the car reaches here, and no other helped both drivers.`
        : `The gearing as built: the last gear tops out at ${Math.round(b.gears)} m/s, and shorter or longer did not make both drivers quicker.`,
    },
  };
}

const cm = (n: number): number => Math.round(n * TUNE_STEP.ride * 100);
const pts = (n: number): number => Math.round(n * TUNE_STEP.brakes * 100);
