// The figures that the driving school's questions ask about, measured by driving a step's car on its world (school.ts:
// Probe, Quiz): for the tests, which hold the figures that the questions keep, and for writing them again
// (tools/probes.ts). The page does not measure; it reads the figures. Nothing here needs a browser.
//
//   sprint  from rest flat out to a speed, steered straight at the road ahead: the time, s (Infinity: not in 60 s)
//   jump    held at a speed over the step's own jumps: how far the car flies off one of them, m (NaN: no flight)
//   bend    held at a speed into a bend of 180° on a level strip, steered at the road ahead: whether the car keeps
//           the speed through it with its middle on the road; and the highest such speed, km/h
//   press   what the car's aero kit presses it down with at a speed, as a share of its weight, % (the force the car's
//           figures give: ½ ρ v² times its lift area, preview.ts)
//
// The driver steers as the tests of the school do: at the road 6 m and half a second ahead (test/school-courses.test.ts).
// The run-up to a bend and the time allowed are chosen.

import { STEP } from './stepper.ts';
import { createRace, raceStep, type Race } from './race.ts';
import { assistOptions, type Assists } from './assists.ts';
import { AIR, REST } from './measure.ts';
import { testStage } from './proving.ts';
import { liftArea } from './preview.ts';
import { FIRST_CHOICE, resolveLesson, type Run } from './choice.ts';
import { lessonAssists, type Lesson, type Probe } from './school.ts';
import { generateStage } from '../sim/world.ts';
import { steerLock } from '../sim/physics.ts';
import { roadAt, type StageDef, type Surface } from '../sim/stage.ts';

const KMH = 1 / 3.6;
/** The straight before a probe's bend, m: long enough for every car to reach its speed there (chosen). */
export const BEND_RUNUP = 300;
/** How far under the speed held a car may fall in the bend and still be said to hold it, km/h (chosen). */
export const BEND_SLACK = 1;

/** A probe's track: a level strip of a surface with a bend of 180° to the left of radius `rad` m after the run-up. */
export function bendDef(surface: Surface, rad: number): StageDef {
  return { ...testStage('strip', surface), id: `probe-bend-${surface}-${rad}`, name: 'BEND', km: (BEND_RUNUP + Math.PI * rad + 40) / 1000, test: { bend: { at: BEND_RUNUP, rad, ang: 180, dir: -1 } } };
}

const raceOf = (run: Run, def: StageDef, assists: Assists): Race =>
  createRace(generateStage(def, run.world.land), run.vehicle, run.env, { aids: true, auto: true, ...assistOptions(assists) }, run.rivalCar);
/** The steering of a driver who looks at the road 6 m and half a second ahead. */
function steerOf(race: Race): number {
  const c = race.car, v = Math.max(1, c.speedF), q = roadAt(race.st, c.s + 6 + v * 0.5), dx = q.x - c.pos[0], dz = q.z - c.pos[2];
  return Math.max(-1, Math.min(1, Math.atan2(c.fwd[0] * dz - c.fwd[2] * dx, c.fwd[0] * dx + c.fwd[2] * dz) / steerLock(c, v) * 1.3));
}
/** The throttle that holds `kmh`. */
const holding = (race: Race, kmh: number): number => Math.max(0, Math.min(1, (kmh * KMH - race.car.speed) * 2 + 0.5));

/** Whether the run's car, held at `kmh` into a bend of `rad` m on `surface`, keeps that speed (to BEND_SLACK) through
 *  all of it with its middle on the road. */
export function bendHolds(run: Run, assists: Assists, surface: Surface, rad: number, kmh: number): boolean {
  const def = bendDef(surface, rad), race = raceOf(run, def, assists), end = BEND_RUNUP + Math.PI * rad;
  for (let i = 0; i < 300 / STEP; i++) {
    const going = race.phase === 'run';
    raceStep(race, { steer: going ? steerOf(race) : 0, throttle: going ? holding(race, kmh) : 0, brake: 0, handbrake: false, analog: true }, STEP);
    race.events.length = 0;
    if (race.phase !== 'run') continue;
    const c = race.car, s = c.s - race.st.startS;
    if (Math.abs(c.d) > def.hw) return false;
    if (s >= BEND_RUNUP && c.speed < (kmh - BEND_SLACK) * KMH) return false;
    if (s > end) return true;
  }
  return false;
}
/** The highest speed, whole km/h, that the run's car holds through a bend of `rad` m on `surface` (bendHolds). */
export function bendLimit(run: Run, assists: Assists, surface: Surface, rad: number): number {
  let lo = 2, hi = 300;
  while (hi - lo > 1) { const m = Math.round((lo + hi) / 2); if (bendHolds(run, assists, surface, rad, m)) lo = m; else hi = m; }
  return lo;
}

/** How far the run's car flies off the `jump`th of its stage's jumps (from 1), held at `kmh`, m: from where it left the
 *  ground within the jump's half-length of its crest to where it came down. NaN where it does not leave the ground
 *  there for a quarter of a second (measure.ts: AIR). */
export function jumpFlight(run: Run, assists: Assists, jump: number, kmh: number): number {
  const crest = run.def.test?.crests?.[jump - 1];
  if (!crest) return NaN;
  const race = raceOf(run, run.def, assists);
  let left = -1, from = 0;
  for (let i = 0; i < 200 / STEP && race.phase !== 'finish' && race.phase !== 'done'; i++) {
    const running = race.phase === 'run';
    raceStep(race, { steer: running ? steerOf(race) : 0, throttle: running ? holding(race, kmh) : 0, brake: 0, handbrake: false, analog: true }, STEP);
    race.events.length = 0;
    if (race.phase !== 'run') continue;
    const c = race.car, s = c.s - race.st.startS, up = !c.wheel.some(w => w.contact);
    if (up && left < 0) { left = race.time; from = s; }
    if (!up && left >= 0) {
      if (race.time - left >= AIR && Math.abs(from - crest.at) <= crest.w) return s - from;
      left = -1;
    }
    if (s > crest.at + 200) return NaN;
  }
  return NaN;
}

/** The time from rest to `kmh` flat out, steered straight at the road ahead, on the run's own course or on the test
 *  strip of `surface`, s: Infinity where the car does not reach it within 60 s. */
export function sprintTime(run: Run, assists: Assists, kmh: number, surface?: Surface): number {
  const race = raceOf(run, surface ? { ...testStage('strip', surface), id: `probe-strip-${surface}` } : run.def, assists);
  let t0 = -1;
  for (let i = 0; i < 90 / STEP; i++) {
    const running = race.phase === 'run';
    raceStep(race, { steer: running ? steerOf(race) : 0, throttle: running ? 1 : 0, brake: 0, handbrake: false, analog: true }, STEP);
    race.events.length = 0;
    if (race.phase !== 'run') continue;
    const c = race.car;
    if (t0 < 0 && c.speed > REST) t0 = race.time - STEP;
    if (t0 >= 0 && c.speed >= kmh * KMH) return race.time - t0;
    if (t0 >= 0 && race.time - t0 > 60) return Infinity;
  }
  return Infinity;
}

/** What the run's car's aero kit presses it down with at `kmh`, as a share of its weight, %. */
export function kitPress(run: Run, kmh: number): number {
  const v = kmh * KMH;
  return 0.5 * run.env.airDensity * v * v * liftArea(run.vehicle) / (run.vehicle.mass * run.env.gravity) * 100;
}

/** A probe's figure as a question keeps it: a bend's in whole km/h, a jump's to a tenth of a metre, the others to a
 *  hundredth. */
export const keptFigure = (p: Probe, x: number): number => !Number.isFinite(x) ? x : p.kind === 'bend' ? x : p.kind === 'jump' ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100;
/** A probe's figure for a lesson: its car on its world with the assists it fixes, and the setting the probe names (or
 *  its start). */
export function measureProbe(l: Lesson, p: Probe): number {
  const run = resolveLesson(FIRST_CHOICE, l, 'setting' in p ? p.setting : undefined), aids = lessonAssists(l);
  switch (p.kind) {
    case 'stop': return NaN;
    case 'sprint': return sprintTime(run, aids, p.kmh, p.on);
    case 'jump': return jumpFlight(run, aids, p.jump, p.kmh);
    case 'bend': return bendLimit(run, aids, p.on, p.rad);
    case 'press': return kitPress(run, p.kmh);
  }
}
