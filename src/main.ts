/// <reference types="vite/client" />
// The page: puts the layers together and runs the frame loop. A bare address opens on the menu (src/game/menu.ts, drawn
// by src/ui/menu.ts over the whole page), where the driver chooses the event, the world, the stage, the car, its setup,
// the weather and the hour, with the picture of the choice behind it; an address that names any of them, or asks for
// the autopilot or a place, starts that run at once. Esc opens the menu at any time, and START writes the choice into
// the address, so that it can be kept and sent. A rally (src/game/rally.ts) runs its stages one after the other, with a
// screen for each loop's tyres and spares, one for the service between the loops, and one for its result, in the
// menu's frame. A time trial's run ends on the menu's result screen (the time, its splits against the best, Retry,
// the next stage, the replay). After a stage, V shows it again from its record (src/game/replay.ts), and the best run's car drives
// beside the driver's as a ghost (src/game/ghost.ts). While the car is driven, the HUD (src/ui/hud.ts) shows the call,
// the speed, the clock and what matters of the car, from the count before GO on; the brief, top left, shows the run,
// the keys (or the gamepad's buttons, once a gamepad drives) and the world while paused.
//
// A bare address opens on the last drive, on the menu's home; on a first visit, on one tile that drives a sprint.
// Driving, 1 2 3 (or a gamepad's d-pad) set the driver's aids. In the lab a panel beside the picture has everything
// that the lab changes, while the car drives: I K (▴ ▾) go through it, U O (◂ ▸) change what it is on, and Tab (B) puts
// it away and brings it back.
//
//   ?rally=round-the-clock  the rally: its first loop's tyres to choose. With ?at, each of its stages starts there
//
//   ?rally=world-line  a portal track (src/game/portals.ts): five worlds in one run, through portals. ?at starts it along
//                   its first stage. ?rally=world-hops the other, with shorter stretches between the portals
//
//   ?stage=1        the second stage (0 to 2); 3 and 4 are the courses under a dome, which hold Earth's air; 5 the
//                   mountain stage
//   ?world=moon     another world: earth, moon, mars, titan or lhs1140b (a super-Earth)
//   ?car=classic    the rear-wheel-drive car; front, the front-wheel-drive car; electric, the electric car; fan, the
//                   fan car; moon-rover, the Moon rover (rally-car is the four-wheel-drive one). A car whose engine
//                   cannot run in the world's air is not driven there, nor a car made for another world.
//   ?short=1        the stage's sprint, its first third, where it has one (src/sim/stage.ts: sprintOf)
//   ?practice=1     practice: no best time, no ghost, no rivals and no result; the setup changed from the pause
//   ?test=strip     a test track in place of a stage (src/game/proving.ts): strip, jumps or open, on ?ground=tarmac,
//                   gravel or snow
//   ?lesson=launch  a lesson of the driving school (src/game/school.ts): launch (the quarter mile), braking (stop in
//                   the box), loose, jumps, corners, hairpins, snow; on Earth in the first car as built, whatever else
//                   the address names; with ?at it starts there, to look at a place
//   ?lab=damage.heat  for testing, parts of the physics switched off (src/game/lab.ts): damage, heat, air, lag; no
//                   best time is kept
//   ?setup=earth    on another world, the car is as it is on Earth: its springs, its engine, its brakes
//   ?for=lhs1140b   on a portal track, the world the car is set up for, and driven as it is on every world there (with
//                   none, as built); one whose build would not carry it on the heaviest world is as none
//   ?wing=0.6       the car's aero kit at that setting, its wing's: 0 flat, 1 steepest; ?wing=off none; with no ?wing
//                   as built, 0.5 (src/sim/vehicle.ts: withKit)
//   ?weather=rain   rain or fog, on Earth's open courses, or dust, a storm of it on the open courses of Mars;
//                   and ?hour=low or night, on the open courses of every world that turns under its star;
//                   each hour has its temperature (src/sim/environment.ts: notOffered)
//   ?track=gravel   a stage of the driver's own, on gravel, tarmac or snow (src/game/own.ts), with ?km=7.5 (1.5 to
//                   12), ?layout=3 (1 to 9999: each another road), and steps: ?corners (−2 fastest to 2 tightest),
//                   ?width (−1 to 1), ?hills (−1 to 1), ?crests (−1 to 1), ?extras (0 to 2), ?trees (0 forest to 2 open),
//                   ?villages (0 none, 1 some)
//   ?gravity=4.2    the world with another gravity, in m/s² (1 to 25), ?air=2 its air twice as dense (0 to 4), and
//                   ?temperature=250 its temperature by day, in K (50 to 400)
//   ?mass=1.2       the car 1.2 times as heavy (0.6 to 1.6), ?power=1.5 (0.5 to 2) and ?grip=0.85 (0.7 to 1.3) alike
//                   (the address only, for testing: since 2026-12-14 the menu offers the cars as built)
//   ?auto=0.9       the autopilot drives, at that share of the reference speeds
//   ?gearbox=manual shift with E and Q
//   ?fans=2         a fan car's fans at twice their force, and the car built for it (0.5 to 4; held to what the air
//                   allows: src/game/choice.ts, fansIn). Driving, H (or the gamepad's right stick, pressed) sets the
//                   fans to all of that, off, or half
//   ?drive=2        an electric car's motors at twice the power it has for the world's gravity, with a pack 1.4 times
//                   the size (0.25 to 4; src/sim/vehicle.ts: withDrive): the setup's Motors
//   ?camera=cockpit start in the driver's seat, or bonnet, over the bonnet (C changes it)
//   ?look=90        look that many degrees to the right of straight ahead (180: behind), for a picture
//   ?at=1200        start 1200 m along the stage, to look at a place: no best time is kept
//   ?debug          the testing mode, for looking at the handling (src/ui/telemetry.ts): a panel beside the HUD with
//                   the steering from the stick to the front wheels, the wheels, the forces, the speed against the
//                   pace and the hits, and the frame meter top left. T turns it on and off at any time; in it, L saves
//                   the record of the run (or of the replay) as a table, a CSV file (src/game/trace.ts)
//   ?fps            the frame meter alone, top left, over the menu too (src/ui/frames.ts): frames a second, a frame's
//                   length on average and at its longest, the page's own work in a frame, and the frames drawn
//   ?aids=0         for testing, the car with no aids: no steering aid, no brake aid, no traction control; ?aid=0.2
//                   the steering aid's share with a gamepad (0 to 1; 0.4 as built); ?curve=1 the stick's curve past
//                   its dead zone (1, none, to 3; 1.6 as built); ?slow=0.25 the whole game at a quarter of its speed
//                   (0.05 to 1); ?wind=0 a car that no wind pushes. A run with any of them keeps no best time or ghost, nor one in which the full stop
//                   (.) went on by one tick (1/60 s) while paused, which it does with ?debug (or T) or ?slow
//   ?check          no picture: one whole race as fast as it goes, for tools/smoke.mjs (src/check.ts)
//   ?film           a trailer of the game, a frame at a time, for tools/film.mjs (src/film.ts)
//   ?bench          the benchmark (src/game/bench.ts): one fixed run, the same on every machine, whatever else the address
//                   names, measured frame by frame, then its result with the machine and the picture it was drawn at.
//                   Esc stops it, and so does the window losing focus or changing size. ?bench=5 measures 5 s, for testing
import { domeFloor, type Land } from './sim/land.ts';
import { autoDrive, placeCar, type Input, type Options } from './sim/physics.ts';
import type { Environment } from './sim/environment.ts';
import { buildStage, type Stage, type StageDef, type Surface } from './sim/stage.ts';
import type { Vec3 } from './sim/util.ts';
import { windOf, windTime, type Wind } from './sim/wind.ts';
import { CARS, SPARE_MASS } from './sim/vehicle.ts';
import { generateStage, landStage } from './sim/world.ts';
import { createBestTimes, type Best, type Store } from './game/best.ts';
import { ANTILAG_IN_SETUP, ASSIST_KEYS, NO_TURBO, aidPanel, assistOptions, assistText, stepAssist, type Assists } from './game/assists.ts';
import { labParts, labWords } from './game/lab.ts';
import { configOf, labTable, logFigure, type LabRow } from './game/figures.ts';
import { RUN, STOP_FROM, createMeter, measureText, type Measure } from './game/measure.ts';
import { ASSISTS_FIXED, GUIDE_MARGIN, QUIZ_FROM, barOf, lookOf, lessonAfter, judgeBox, judgeFinish, judgeMeasure, judgeRoad, lessonAssists, lessonKey, lessonOf, type Lesson, type Verdict } from './game/school.ts';
import { createLook as createPhysicsLook, type Look as PhysicsLook } from './ui/look.ts';
import { createGuide, type Guide } from './game/stops.ts';
import { createNotebook, createTrace } from './game/notebook.ts';
import { buildPace, paceTime } from './sim/pace.ts';
import { DEFAULT_PREFS, adaptName, fovName, loadPrefs, savePrefs, shakeName, type Prefs } from './game/prefs.ts';
import { loadLast, saveLast } from './game/last.ts';
import { createHaptics } from './input/haptics.ts';
import { STILL, createRumbler } from './input/rumble.ts';
import { createGhosts, ghostAt, ghostClock, ghostOf, type Ghost } from './game/ghost.ts';
import { createRecording, createReplay, record, type Moment, type Recording, type Replay } from './game/replay.ts';
import { recordTable } from './game/trace.ts';
import { CHOICE_KEYS, FIRST_CHOICE, aboutRun, andList, carInText, choiceOf, firstCourse, resolveLesson, legLine, paramsOf, inLab, practises, rallyKeyOf, rallyRuns, recommendedChoice, resolve, sameChoice, type Choice, type Run } from './game/choice.ts';
import {
  choiceLine, clickMenu, hoverBody, hoverMenu, liveRows, openMenu, pickBody, pressLive, pressMenu, previewOf, screenOf, slideMenu, stepBehind, type Card, type Finish, type KeyHint, type LiveKey, type LiveRow, type MenuContext, type MenuKey, type MenuResult, type MenuRow, type MenuState, type Preview, type Screen,
  the as theWorld,
} from './game/menu.ts';
import { routeOf, type Route } from './game/route.ts';
import { buildTrack, goThrough, legRace, portalTrack, type Track } from './game/portals.ts';
import { CALL_TIMING, PENALTY, carryRace, createRace, passSplits, raceFans, raceReset, raceShift, raceStep, raceTime, type Race, type RaceEvent, type ResetReason } from './game/race.ts';
import { bangOf } from './game/bangs.ts';
import {
  LATE_PER_MINUTE, MOST_SPARES, EVENTS, SPARE_TIME, createRally, endStage, legNow, fitSpare, rallyPath, rallyStandings, rallyTime, rallyVehicle, repairsOf, serve, stagesOf, startLoop, wornOf, startStage, type LegDef, type Rally,
} from './game/rally.ts';
import type { Outdoors } from './audio/mix.ts';
import { createSound } from './audio/sound.ts';
// the engine model's AudioWorklet: Vite bundles the module and gives its address
import engineModule from './audio/engine-worklet.ts?worker&url';
import { STEP, createStepper } from './game/stepper.ts';
import { createKeys } from './input/keys.ts';
import { createLook } from './input/pointer.ts';
import { CURVE, createPad, type Button, type PadLike } from './input/pad.ts';
import { AHEAD, CAMERAS, REPLAY_CAMERAS, easeLook, type CameraMode, type Look } from './render/camera.ts';
import { createView, type View } from './render/view.ts';
import {
  LIVE_HELP, doneHelp, drivingHelp, fansName, formatDelta, formatGap, formatTime, guideCaption, hintText, hudOf, ordinal, pausedHelp, replayHelp, replayHud, warningOf, type Device, type Hud,
} from './ui/hud.ts';
import { createMenu } from './ui/menu.ts';
import { createHud, showEnvironment, showHelp } from './ui/readout.ts';
import { hitsOf, replayTelemetry, telemetryOf, type Telemetry } from './ui/telemetry.ts';
import { createTelemetry } from './ui/telemetry-view.ts';
import { createFrameMeter, frameText, type FrameStats } from './ui/frames.ts';
import { BENCH, benchFigures, benchHeadline, benchParams, benchRun, benchSections, benchText, createBenchLog, logFrame, refreshOf, zoneOf, type BenchLog, type BenchResult } from './game/bench.ts';
import { STEERING_TURN } from './render/car-view.ts';
import { gapAt } from './game/rivals.ts';
import { dayOf } from './game/daily.ts';

/** The commit the page was built from (vite.config.ts), for the benchmark's result. */
declare const __COMMIT__: string;
/** How the cabin's steering wheel is drawn, for the testing mode. */
const DRAWN = { turn: STEERING_TURN };
const RESET_TEXT: Record<ResetReason, string> = { driver: 'Back on the road', rolled: 'Rolled', 'off-road': 'Off the road', spectator: 'Too near the spectators' };
const TYRES: readonly [Surface, string][] = [['gravel', 'Gravel'], ['tarmac', 'Tarmac'], ['snow', 'Snow']];
const SPARES = ['None', 'One', 'Two'];
/** How fast a replay can run, and how far the arrow keys jump in it, s. */
const REPLAY_SPEEDS = [0.25, 0.5, 1, 2, 4], REPLAY_JUMP = 10;
/** A ghost this near the car is not drawn: it would stand in the car, m. */
const GHOST_CLEAR = 4;
/** The keys of the lab's panel while driving, and the gamepad's d-pad there, which sets the aids elsewhere (quickAid). */
const LIVE_KEYS: Readonly<Record<string, LiveKey>> = { KeyI: 'up', KeyK: 'down', KeyU: 'left', KeyO: 'right', AidPrev: 'up', AidNext: 'down', AidLess: 'left', AidMore: 'right' };
/** The keys on a screen. */
const SCREEN_KEYS: Readonly<Record<string, MenuKey>> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'enter', Escape: 'back' };
/** How long after the menu's choice last changed the picture is built for it, ms. */
const FOLLOW = 350;
/** Seconds from a lesson's verdict to its result screen: time to read the verdict over the car. Chosen. */
const VERDICT_HOLD = 3;
/** Behind the menu with no run in progress, the camera swings slowly round the car from one side to the other: the
 *  chase camera with a look that turns this far either way from behind, rad, at this rate, rad/s of the swing's phase
 *  (one swing in about 40 s), from this phase; a little above the car and a little nearer. It stays behind the car: in
 *  front of it the banner at the start stands in the way. All chosen, as they looked. */
const SWING = 1.1, SWING_RATE = 0.15, SWING_FROM = 0.7, ORBIT_PITCH = -0.1, ORBIT_ZOOM = 0.9;

/** The browser's storage, if the page may use it. */
function storage(): Store | null {
  try { return window.localStorage; } catch { return null; }
}

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html has no #${id}`);
  return el;
}

/** The world as the panel names it: that the driver changed it, if so, and under a dome, that it is. */
const placeOf = (r: Run): string => r.world.name + (r.world === r.home ? '' : ' · changed') + (r.def.dome ? ' · under a dome' : '');

/** A row of a rally's screen. */
const row = (id: string, label: string, value = '', more: Partial<MenuRow> = {}): MenuRow => ({ id, label, value, steps: false, gauge: null, group: '', off: '', current: false, action: false, detail: '', tag: '', size: '', ...more });

function boot(query: URLSearchParams): void {
  let view: View;
  try {
    view = createView(byId('view') as HTMLCanvasElement);
  } catch (e) {
    console.error(e);
    byId('status').textContent = 'The graphics did not start. This game needs WebGL 2.';
    return;
  }
  const skill = query.has('auto') ? +(query.get('auto') ?? 0) || 0.9 : 0, manual = query.get('gearbox') === 'manual';
  // for testing: a number of the address within its range, or undefined where it gives none
  const numberOf = (key: string, least: number, most: number): number | undefined => {
    const v = query.get(key), x = v === null || v.trim() === '' ? NaN : Number(v);
    return Number.isFinite(x) ? Math.min(most, Math.max(least, x)) : undefined;
  };
  // the driving as the address changes it for testing (docs/notes/testing.md): the aids, the steering aid's share with
  // a gamepad, the stick's curve. A run with any of them keeps no best time and no ghost, as one from ?at does.
  // the benchmark (game/bench.ts): how long it measures, s, or 0 where none runs. Its address (benchParams) names the run.
  const benchSeconds = query.has('bench') ? numberOf('bench', 1, BENCH.seconds) ?? BENCH.seconds : 0;
  const aids = query.get('aids') !== '0', aidShare = numberOf('aid', 0, 1), stillAir = query.get('wind') === '0', curve = numberOf('curve', 1, 3) ?? CURVE, slow = numberOf('slow', 0.05, 1) ?? 1;
  const altered = [aids ? '' : 'no aids', aidShare === undefined ? '' : `aid ${aidShare}`, stillAir ? 'still air' : '', curve === CURVE ? '' : `curve ${curve}`, slow === 1 ? '' : `slow ${slow}×`].filter(Boolean);
  // a place along the stage to start at, for the run that the address names: a run chosen in the menu starts at the start
  let at = Math.max(0, +(query.get('at') ?? 0) || 0);
  const hud = createHud(byId('hud')), bests = createBestTimes(storage()), ghosts = createGhosts(storage()), notebook = createNotebook(storage()), panel = byId('panel'), menuEl = byId('menu');
  // what the driver sets for the page (the cameras' field of view and shake): kept between visits, and not part of the choice
  // (the benchmark's picture and driving are those of the settings as they come; they are not saved, as nothing on its
  // screens changes them)
  let prefs = benchSeconds ? DEFAULT_PREFS : loadPrefs(storage());
  const showEnv = (r: Run): void => showEnvironment(byId('env'), placeOf(r), r.env);

  // the run: what was chosen, the stage on the world's land, and the race on it; and the rally, if one is driven
  /** Asks for a picture whatever the frame holds (see `draw`): a new size, or a new stage, car or world to show. */
  let stale = true;
  /** The window is not the one in use, or the page is hidden (see `leave`). */
  let away = false;
  let run: Run, stage: Stage, race: Race, best: Best | null = null, message = '', messageFor = 0, aidsFor = 0, snap = true, paused = false;
  // what drives: the keys, or a gamepad once it is touched; the help and the messages name its keys or its buttons.
  // The HUD as it was last shown, for tools/smoke.mjs.
  let device: Device = 'keys', lastHud: Hud | null = null;
  // the testing mode (?debug, T), and what it showed last, for tools/smoke.mjs
  const probe = createTelemetry(byId('probe'));
  let probing = query.has('debug'), lastProbe: Telemetry | null = null;
  // the frame meter, in the testing mode or alone (?fps), and the figures it showed last
  const frameMeter = createFrameMeter(), meterBox = byId('fps'), meterAlone = query.has('fps');
  let meterShown: FrameStats | null = null;
  // the benchmark, if one runs (game/bench.ts): the picture held still while the screen's refresh is measured ('idle'),
  // the countdown, which is not measured, the run, measured frame by frame, and its result ('done'; 'stopped' with why)
  type BenchPhase = 'idle' | 'count' | 'run' | 'done' | 'stopped';
  const bench: { phase: BenchPhase; frames: number; idle: number[]; log: BenchLog; second: number; result: BenchResult | null; copied: string } | null =
    benchSeconds ? { phase: 'idle', frames: 0, idle: [], log: createBenchLog(), second: -1, result: null, copied: '' } : null;
  const benchRunning = (): boolean => !!bench && (bench.phase === 'idle' || bench.phase === 'count' || bench.phase === 'run');
  let rally: Rally | null = null;
  // a portal track (game/portals.ts), if one is driven: its stages, all built before the start, and the one that runs
  let portals: { track: Track; at: number } | null = null;
  const flash = byId('flash');
  // a lesson of the driving school (game/school.ts), if one is driven, and whether this run of it has its verdict
  // (and the one setting that a lesson of the setup opens, as the driver set it on its screen: none, its start)
  let lesson: Lesson | null = null, judged = false, verdictText = '', lessonSetting: number | undefined;
  // in a step with a question (school.ts: Lesson.quiz): the answer chosen before it (−1, skipped); in one whose stops are
  // measured (Lesson.stops, the chapter on braking): the guide on the road, where the car would stand with the brake held
  // (stops.ts), and where it is now, m past the start line, or none; this run's speed along the strip, and its stop from
  // the quiz's speed with the brake held, m
  let lessonGuess: number | undefined, guide: Guide | null = null, guideSpan: readonly [number, number] | null = null, runStop: number | undefined;
  // what a step shows of the physics in the HUD (school.ts: lookOf, ui/look.ts), where it is not the guide on the road
  let lessonLook: PhysicsLook | null = null;
  // whether the lesson's guide or look at the physics was on in this run, at its start or at any time in it: a pass
  // then keeps no best time, only that it passed (as the user asked on 2026-12-21)
  let helped = false;
  const trace = createTrace();
  let camera = Math.max(0, CAMERAS.findIndex(c => c === query.get('camera')));
  // the record of the run, the best run's ghost, and the replay while one is shown
  let rec: Recording, ghost: Ghost | null = null, ghostOn = true, freshBest = false;
  let replay: Replay | null = null, moment: Moment | null = null, replayCamera = 0, replaySpeed = 2, replayPaused = false;
  const looks = createLook(byId('view'));
  const fixedLook = query.has('look') ? (+(query.get('look') ?? 0) || 0) * Math.PI / 180 : null;
  let look: Look = AHEAD;
  const say = (text: string, seconds: number): void => { message = text; messageFor = seconds; };
  /** A run that keeps no best time and no ghost: one from a place along the stage, one whose driving was changed for
   *  testing, or one that went on by a tick at a time while paused (`stepped`; in a rally, any of its stages did). */
  let stepped = false, rallyStepped = false;
  // The driver's aids (game/assists.ts) are set in the menu, also over a paused run. A best time and its ghost with
  // levels other than Standard are kept apart (keyNow), and a run in which a level changed after GO keeps none
  // (`mixed`; in a rally, a change at any time after its first stage began).
  let mixed = false, rallyMixed = false, runKey = '';
  const untimed = (): boolean => !!lesson || !!at || altered.length > 0 || !!run.choice.lab || stepped || (!!rally && rallyStepped) || practising();
  /** Practice (choice.ts: practises): no best time, no ghost, no rivals and no result; its setup is changed from the
   *  pause, and the run built for it takes the car on where it was (retune). */
  const practising = (): boolean => !lesson && practises(run.choice);
  const turbo = (): boolean => run.vehicle.powertrain === 'combustion' && run.vehicle.turbo > 0;
  // one best time whatever the driver's aids (the user's decision of 2026-12-11): the time says which it was set with
  const keyNow = (): string => portals ? rallyKeyOf(run.choice) : run.key;
  /** The aids at the driver's levels, and the anti-lag as the run's setup has it (since 2026-12-14 the setup's: AP of
   *  docs/PLAN.md); a best time says both. */
  const assistsNow = (): Assists => lesson ? lessonAssists(lesson) : ({ ...prefs, antilag: run.choice.antilag ? 1 : 0 });
  const aidsNow = (changed: boolean): string => changed ? 'changed on the way' : assistText(assistsNow(), turbo());
  /** What the step is given: the aids at the driver's levels; ?aid in the address, for testing, is over them. */
  const optionsNow = (): Options => ({ aids, auto: !manual, wind: !stillAir, ...(lesson ? {} : labParts(run.choice.lab).options), ...assistOptions(assistsNow(), turbo()), ...(aidShare === undefined ? {} : { aid: aidShare }) });
  /** Whether the full stop goes on by a tick while paused: for testing, with the testing mode on or the game slowed. */
  const ticking = (): boolean => probing || slow < 1;
  /** On a portal track: stage `k` of it, as it was built, is the one that runs and is shown. */
  const toLeg = (k: number): void => {
    if (!portals) return;
    portals.at = k; run = portals.track.runs[k]!; stage = portals.track.stages[k]!;
    view.show(stage, run.vehicle, run.world, run.env); stale = true; showEnv(run);
  };
  const start = (): Race => {
    // the rivals drive the car without the driver's setup, and in a rally without the driver's tyres and spares
    const r = portals ? legRace(portals.track, portals.at, optionsNow()) : createRace(stage, rally ? rallyVehicle(rally, run.vehicle) : run.vehicle, run.env, optionsNow(), run.rivalCar);
    if (rally?.phase === 'stage') startStage(rally, r);
    if (at) { placeCar(r.car, Math.min(stage.startS + at, stage.finishS - 10), 0); passSplits(r); }
    if (practising()) r.rivals = [];
    r.callAt = CALL_TIMING[prefs.calls as -1 | 0 | 1] ?? 1;
    return r;
  };
  // the sound: what the driver hears (src/audio/). It starts on the first key or click, as browsers ask, and it is
  // handed the race's events of each frame, which tick() gathers before it empties the list.
  const sound = createSound({ engine: engineModule }), heard: RaceEvent[] = [];
  const levels = (): void => sound.levels({ voice: prefs.voice, rest: prefs.sounds, duck: prefs.duck });
  levels();
  // the gamepad's motors, while a gamepad drives: not for the autopilot's driving, in a replay, paused or behind a screen
  const rumbler = createRumbler(), haptics = createHaptics();
  // on a test track, what the car did is said as figures (game/measure.ts): from rest to 100 km/h, a stop, a jump
  const meter = createMeter(), measured: Measure[] = [];
  // in the lab, the best of what was measured of each way the car was, newest first (figures.ts), for the pause's card
  let figures: LabRow[] = [];
  const labbing = (): boolean => !lesson && inLab(run.choice);
  /** The sound is still while nothing moves: a hidden page, a pause, a screen, a replay that is stopped. One rule,
   *  so that coming back to the page does not start what was stopped. */
  const hush = (): void => sound.pause(document.hidden || paused || !!screen || (!!replay && replayPaused) || (away && race.phase === 'done'));
  const again = (): boolean => {
    if (portals?.at) { toLeg(0); showStatus(); }
    race = start(); runKey = keyNow(); best = rally || practising() ? null : bests.get(runKey); message = ''; aidsFor = 0; snap = true; paused = false; stepped = false; mixed = false; keys.release(); heard.length = 0; sound.reset(); rumbler.reset(); meter.reset(); measured.length = 0;
    trace.reset(); guide?.reset(); guideSpan = null; runStop = undefined; lessonLook?.reset(); helped = !!lesson && !!prefs.guide;
    rec = createRecording(race.car); replay = null; moment = null; freshBest = false; looks.ahead(); judged = false; finish = null; resultDue = false; verdict = null; resultAt = 0;
    if (lesson) say(lesson.task, 7);
    // the ghost is the best run's, for a run that can set a best time
    ghost = best && !untimed() && !portals ? ghosts.get(runKey, best.time) : null;
    return true;
  };
  /** Keeps the ghost of the run that has just set the best time: at the line, and again with its run-off. */
  const keepGhost = (): void => { const g = ghostOf(rec); if (g) ghosts.put(runKey, g); };
  // The replay: the run shown again from its record, once it is over. Nothing of the race moves meanwhile.
  const showReplay = (): boolean => {
    if (race.phase !== 'done' || !rec.ticks) return false;
    // (the record is of one car on one stage: of this track it has the last alone)
    if (portals) { say('There is no replay of a run through portals yet', 2.5); return true; }
    replay = createReplay(rec); moment = replay.seek(replay.tick); replayPaused = false; replaySpeed = REPLAY_SPEEDS.indexOf(1); snap = true;
    looks.ahead(); sound.reset(); heard.length = 0;
    return true;
  };
  /** Leaves the replay: for the result it was opened from, on its row there, or (`on`) to go on to another run. */
  const leaveReplay = (on = false): boolean => {
    replay = null; moment = null; snap = true; looks.ahead(); sound.reset(); hush(); heard.length = 0;
    if (!on && finish && !verdict) showResult('replay');
    return true;
  };
  const replayKey = (r: Replay, code: string): boolean => {
    if (code === 'KeyV' || code === 'Escape') return leaveReplay();
    if (code === 'Enter') { leaveReplay(true); return rally ? onInRally() : again(); }
    if (code === 'Space' || code === 'KeyP') {
      if (replayPaused && r.tick >= r.last) moment = r.seek(0);      // at its end, it starts again
      replayPaused = !replayPaused; hush();
    }
    else if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'KeyA' || code === 'KeyD') { moment = r.seek(r.tick + (code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1) * REPLAY_JUMP * 60); snap = true; }
    else if (code === 'ArrowUp' || code === 'KeyW') replaySpeed = Math.min(REPLAY_SPEEDS.length - 1, replaySpeed + 1);
    else if (code === 'ArrowDown' || code === 'KeyS') replaySpeed = Math.max(0, replaySpeed - 1);
    else if (code === 'KeyC') { replayCamera = (replayCamera + 1) % REPLAY_CAMERAS.length; snap = true; looks.ahead(); }
    else return false;
    return true;
  };
  /** Saves the record of the run, or of the replay that is shown, as a table: a CSV file that the browser downloads. */
  const saveRecord = (): void => {
    const r = replay ? replay.rec : rec, url = URL.createObjectURL(new Blob([recordTable(r)], { type: 'text/csv' })), a = document.createElement('a');
    a.href = url; a.download = `hairpin-${run.def.id}-${run.vehicle.id}-${run.world.id}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(`The record saved · ${r.ticks} ticks`, 2);
  };
  const showStatus = (): void => {
    // "the electric car runs", "the electric car, the fan car and the Moon rover run"
    const runs = run.cars.filter(v => !run.refused.has(v.id));
    const able = andList(runs.map(v => 'the ' + carInText(v))) + (runs.length > 1 ? ' run' : ' runs');
    // (in a rally a car is refused if any stage refuses it: the air that has too little is not this stage's alone)
    const refused = run.refused.size && portalTrack(run.choice.rally) ? `An engine burns its fuel in the oxygen of the air, and on some of this track's worlds the air has too little: only ${able} it. ` : run.refused.size && run.choice.rally ? `An engine burns its fuel in the oxygen of the air, and on some of this rally's stages the air has too little: only ${able} it. ` : run.refused.size ? `An engine burns its fuel in the oxygen of the air, and the air ${run.world === run.home ? 'of ' + theWorld(run.world) : 'here'} has too little: only ${able} here. Under a dome every car runs. ` : '';
    const inRally = rally ? `${rally.def.name} · stage ${rally.times.length + 1} of ${stagesOf(rally)} · ${rally.spares === 1 ? 'one spare' : rally.spares ? rally.spares + ' spares' : 'no spare'} · ` : '';
    if (lesson) { byId('status').textContent = `DRIVING SCHOOL · ${lesson.name} · ${lesson.task}` + (skill ? ' · the autopilot is driving' : ''); return; }
    byId('status').textContent = refused + (run.unoffered ? run.unoffered + ' ' : '') + inRally + (portals ? `${portalTrack(run.choice.rally)!.name} · world ${portals.at + 1} of ${portals.track.runs.length} · ${legLine(run)}` : rally ? legLine(run) : aboutRun(run)) + (skill ? ' · the autopilot is driving' : '')
      + (altered.length || run.choice.lab ? ` · for testing: ${[...altered, labWords(run.choice.lab)].filter(Boolean).join(', ')}; no best time is kept` : '');
  };
  /** Builds the run of a choice: its stage, the picture of it, what the panel says, and a race waiting to start. */
  const begin = (c: Choice, leg?: LegDef, behindMenu = false): void => {
    run = lesson ? resolveLesson(c, lesson, lessonSetting) : resolve(c, leg);
    // a portal track's stages are all built now, so that nothing is left to build at a portal; behind the menu, only
    // its first, as any stage
    const through = lesson || behindMenu ? undefined : portalTrack(c.rally);
    if (portals && !through) view.prepare([]);
    portals = null;
    if (through) {
      const runs = rallyRuns(c, through).flat(), track = buildTrack(runs);
      view.prepare(runs.map((r, i) => ({ st: track.stages[i]!, world: r.world, env: r.env })));
      portals = { track, at: 0 }; run = runs[0]!;
    }
    stage = portals ? portals.track.stages[0]! : generateStage(run.def, run.world.land);
    const goal = lesson?.goal;
    view.show(stage, run.vehicle, run.world, run.env, goal?.kind === 'box' ? [goal.from, goal.to] : undefined); stale = true;
    meter.runs(goal?.kind === 'distance' ? [goal.metres] : [RUN]);
    // a step whose stops are measured measures the stop from the quiz's speed, and has the guide
    meter.stopsFrom(lesson?.stops ? QUIZ_FROM : STOP_FROM);
    guide = lesson?.stops ? createGuide(lesson.stops, run.vehicle.bumperStep + run.vehicle.bumperR, GUIDE_MARGIN) : null;
    const kind = lesson ? lookOf(lesson) : null;
    lessonLook = kind && kind !== 'guide' ? createPhysicsLook(kind) : null;
    showEnv(run);
    if (labbing()) figures = logFigure(figures, configOf(run.choice), null);
    again();
    showStatus();
  };

  // A race pauses before GO and while it runs; the clock, the car and the countdown stop, and the picture holds.
  // Keys that were held when it paused count as let go when it goes on.
  const pause = (on: boolean): boolean => {
    if (on === paused || (on && race.phase !== 'countdown' && race.phase !== 'run')) return false;
    paused = on;
    hush();
    if (!on) keys.release();
    return true;
  };

  // The screens, over the whole page in place of the race's panel: the menu (src/game/menu.ts), which holds a choice of
  // its own until START; and a rally's tyres for a loop, its service and its result, built here in the same frame. Esc
  // from a rally's screen opens the menu, and Esc on the menu's first screen (its pause) goes back to where it was opened from: the run as it
  // was (paused) or that screen. While one is open nothing moves.
  type RallyKind = 'tyres' | 'service' | 'result';
  /** A screen in the menu's frame that is built here: a rally's, or the benchmark's result. */
  type SideKind = RallyKind | 'bench';
  let screen: 'menu' | SideKind | null = null, menuState: MenuState | null = null, from: RallyKind | null = null, focus = 0, drawn: Screen | null = null;
  let tyres: Surface = 'gravel', spares = 1, repairs = new Set<string>(), resultNote = '';
  /** A run is in progress when the driver started it (START, or an address that names one) and it has not reached its
   *  result, or while a rally is under way. The countdown that a bare address builds behind the first menu is not one. */
  let started = false;
  // a time trial's run at its finish, for the result screen (menu.ts: Finish), which opens once the run is over
  let finish: Finish | null = null, resultDue = false;
  // a lesson's verdict, for the same screen, which opens a moment after it is said (the clock that `seconds` has then)
  let verdict: MenuContext['verdict'] = null, resultAt = 0;
  const inProgress = (): boolean => (started && race.phase !== 'done') || (!!rally && rally.phase !== 'done');
  /** Whether there is something behind the menu to go back to: a run in progress, or a rally's screen. */
  const behind = (): boolean => inProgress() || from !== null;
  // The routes of the stages on the menu's cards, from the road alone, which is built far quicker than the whole stage
  // (route.ts reads the road's middle and its heights), and kept.
  const routes = new Map<string, Route>();
  const routeFor = (def: StageDef, land: Land): Route => {
    const ground = def.dome ? domeFloor(land) : land, key = `${def.id}/${ground.id}`;
    let r = routes.get(key);
    if (!r) { r = routeOf(stage.def.id === def.id && stage.land === ground ? stage : buildStage(landStage(def, ground))); routes.set(key, r); }
    return r;
  };
  const context = (): MenuContext => ({
    // the stage of the day: today's, in UTC, so that everyone has the same
    today: dayOf(new Date()), running: behind(), runChoice: run.choice, taught: !!lesson, finish, verdict, ...(rally ? { path: rallyPath(rally.def, rally) } : {}), norestart: rally ? 'A stage of a rally is driven once.' : '', retune: practising(), ...(labbing() ? { figures: labTable(figures, configOf(run.choice)) } : {}), figure: l => bests.get(lessonKey(l))?.time ?? null, passed: l => !!bests.get(lessonKey(l)) || notebook.page(l.id).passed === lessonKey(l), bar: lessonBar, notebook: id => notebook.page(id), best: key => { const b = bests.get(key); return b ? formatTime(b.time) : ''; }, bestAids: key => bests.get(key)?.aids ?? '', route: routeFor,
  });

  const loopCourses = (r: Rally): string[] => rallyRuns(run.choice, r.def)[r.loop]!.map(x => legLine(x));
  const soFar = (r: Rally): string[] => {
    if (!r.times.length) return [];
    const st = rallyStandings(r), i = st.findIndex(s => s.you);
    return [`After ${r.times.length} of ${stagesOf(r)} stages · ${formatTime(rallyTime(r))}${r.late ? ` (${r.late} s of it for lateness)` : ''} · ${ordinal(i + 1)} of ${st.length}`];
  };
  /** The rally's result as a table: each stage's time, then the standings, "2 · M. VIRTASALO · 10:02.3 · +4.1" (a minute
   *  or more behind, "+01:12.0"; "out" for one who retired), the driver's row marked. */
  const resultTable = (r: Rally): Card['table'] => {
    const st = rallyStandings(r), first = st[0]!.time, gap = (t: number): string => t < 59.95 ? formatDelta(t) : '+' + formatTime(t);
    return [
      { cells: ['Stage times'], mark: false },
      ...r.times.map((t, i) => ({ cells: [String(i + 1), t.name, formatTime(t.time), t.penalty ? `+${t.penalty} s` : ''], mark: false })),
      ...(r.late ? [{ cells: ['', 'Lateness at service', `+${r.late} s`, ''], mark: false }] : []),
      { cells: ['Standings'], mark: false },
      ...st.map((s, i) => ({ cells: Number.isFinite(s.time) ? [String(i + 1), s.name, formatTime(s.time), i ? gap(s.time - first) : ''] : ['–', s.name, 'out', ''], mark: s.you })),
    ];
  };
  /** A rally's screen, and what ← → and Enter do on its rows. */
  const rallyScreen = (kind: RallyKind): { screen: Screen; step(row: number, dir: 1 | -1): void; act(row: number): void } => {
    const r = rally!;
    const frame = (title: string, rows: MenuRow[], card: Partial<Card>, enter: string): Screen => {
      // the keys that do something here: Esc, where Enter does not already go to the menu
      const keys: KeyHint[] = [...(rows.length > 1 ? [{ key: '↑ ↓', does: 'move' }] : []), ...(rows.some(x => x.steps) ? [{ key: '← →', does: 'change' }] : []),
        { key: 'Enter', does: enter }, ...(enter === 'menu' ? [] : [{ key: 'Esc', does: 'menu' }])];
      return {
        id: kind, title, sub: '', rows, focus: Math.min(focus, rows.length - 1), card: { title: '', sub: '', route: null, facts: [], lines: [], table: [], note: '', ...card },
        tiles: false, chart: null, footer: choiceLine(run.choice), keys, back: true, confirm: '', pointed: false, wide: kind === 'result', path: rallyPath(r.def, r), preview: null, dialog: null,
      };
    };
    if (kind === 'tyres') {
      const t = Math.max(0, TYRES.findIndex(([s]) => s === tyres));
      const notes = ['', 'Tyres made for another surface than the road grip a tenth less.',
        `A spare weighs ${SPARE_MASS} kg. On a stage, with the car standing, F fits it in place of a flat tyre: ${SPARE_TIME / 60} minutes on the clock.`];
      return {
        screen: frame('Tyres', [row('start', `Start section ${r.loop + 1}`, '', { action: true }), row('tyres', 'Tyres', TYRES[t]![1], { steps: true }), row('spares', 'Spares', SPARES[spares] ?? '', { steps: true })],
          { title: r.def.name, sub: `Section ${r.loop + 1} of ${r.def.loops.length}`, lines: [...loopCourses(r), ...soFar(r), ...(wornOf(r) > 0 ? [`The last set's most worn tread: ${Math.round(100 * wornOf(r))} %. A new set goes on.`] : [])], note: notes[focus] ?? '' }, `start section ${r.loop + 1}`),
        step: (i, d) => { if (i === 1) tyres = TYRES[(t + d + TYRES.length) % TYRES.length]![0]; else if (i === 2) spares = (spares + d + MOST_SPARES + 1) % (MOST_SPARES + 1); },
        act: i => { if (i === 0) { startLoop(r, tyres, spares); close(); beginRallyStage(); } },
      };
    }
    if (kind === 'service') {
      const all = repairsOf(r.carried!, run.vehicle), used = all.filter(x => repairs.has(x.id)).reduce((m, x) => m + x.minutes, 0), over = Math.ceil(Math.max(0, used - r.def.service));
      return {
        screen: frame('Service', [...all.map(x => row('repair:' + x.id, x.name, repairs.has(x.id) ? `Repair · ${x.minutes} min` : 'Leave', { steps: true })), row('done', 'Done', '', { action: true })], {
          title: r.def.name, sub: `Service after section ${r.loop} of ${r.def.loops.length}`, facts: [{ label: 'Minutes', value: `${used} of ${r.def.service}`, share: Math.min(1, used / r.def.service) }],
          lines: [...(all.length ? [] : ['Nothing to repair.']), ...soFar(r)],
          note: over ? `${over} min past the budget: +${over * LATE_PER_MINUTE} s.` : `Past the budget, ${LATE_PER_MINUTE} s for each minute or part of one.`,
        }, 'done'),
        step: i => { const x = all[i]; if (x && !repairs.delete(x.id)) repairs.add(x.id); },
        act: i => { if (i === all.length) { serve(r, [...repairs], run.vehicle); tyres = r.tyres; openRally('tyres'); } },
      };
    }
    const st = rallyStandings(r);
    return {
      screen: frame('Result', [row('menu', 'Back to the menu', '', { action: true })],
        { title: r.def.name, sub: `${formatTime(rallyTime(r))} · ${ordinal(st.findIndex(x => x.you) + 1)} of ${st.length}`, table: resultTable(r), note: resultNote }, 'menu'),
      step: () => {}, act: () => { rally = null; showMenu(); },
    };
  };

  // The benchmark's result, in the menu's frame: Run again loads the page again, which runs it from the start; Menu and
  // Esc go to the page with a bare address, whose home has the last drive. The figures are also in hairpin.bench().
  const leaveBench = (): void => { location.assign(location.pathname); };
  const copyBench = (): void => {
    const b = bench!, done = (said: string): void => { b.copied = said; if (screen === 'bench') show(); };
    if (navigator.clipboard) navigator.clipboard.writeText(benchText(b.result!)).then(() => done('Copied'), () => done('Not allowed here'));
    else done('Not allowed here');
  };
  const benchScreen = (): { screen: Screen; step(row: number, dir: 1 | -1): void; act(row: number): void } => {
    const b = bench!, r = b.result!, rows = [row('again', 'Run again', '', { action: true }), row('copy', 'Copy the result', b.copied), row('menu', 'Menu')];
    const table: Card['table'] = benchSections(r).flatMap(x => [{ cells: [x.title], mark: false }, ...x.rows.map(([k, v]) => ({ cells: [k, v], mark: false }))]);
    return {
      screen: {
        id: 'bench', title: 'Benchmark', sub: '', rows, focus: Math.min(focus, rows.length - 1),
        card: { title: r.figures ? 'The result' : 'Stopped', sub: benchHeadline(r), route: null, facts: [], lines: [], table,
          note: r.figures ? 'The run is the same on every machine: compare its figures with another\'s, or with this one\'s after a change. The 1% low is the frames a second that 99% of the frames reach. What held the frames back is a guess from the figures.' : '' },
        tiles: false, chart: null, footer: r.run, keys: [{ key: '↑ ↓', does: 'move' }, { key: 'Enter', does: 'choose' }, { key: 'Esc', does: 'menu' }],
        back: true, confirm: '', pointed: false, wide: true, path: [], preview: null, dialog: null,
      },
      step: () => {},
      act: i => { if (i === 0) location.reload(); else if (i === 1) copyBench(); else leaveBench(); },
    };
  };
  const sideScreen = (kind: SideKind): ReturnType<typeof benchScreen> => kind === 'bench' ? benchScreen() : rallyScreen(kind);
  /** The benchmark is over: at its end (`why` empty), or stopped, and why. Its result opens over the car. */
  const benchOver = (why: string): void => {
    const b = bench!, g = view.device(), canvas = byId('view'), refresh = b.idle.length >= 10 ? refreshOf(b.idle) : NaN;
    b.phase = why ? 'stopped' : 'done';
    b.result = {
      figures: why ? null : benchFigures(b.log, refresh), why, run: benchRun(run, benchSeconds), seconds: benchSeconds,
      setup: {
        gpu: g.gpu, agent: navigator.userAgent, cores: navigator.hardwareConcurrency || 0, memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
        screen: [window.screen.width, window.screen.height], scale: window.devicePixelRatio || 1, refresh,
        canvas: [canvas.clientWidth, canvas.clientHeight], ratio: g.ratio, buffer: g.buffer, samples: g.samples,
        settings: `field of view ${fovName(prefs.fov)} · shake ${shakeName(prefs.shake).toLowerCase()} · eye adaptation ${adaptName(prefs.adapt).toLowerCase()}, as they come`,
        build: (__COMMIT__ || 'an unknown build') + (import.meta.env.DEV ? ' on the dev server' : ''), date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      },
    };
    message = ''; focus = 0;
    enter('bench');
  };
  /** One frame of the benchmark: `gap` from the last frame and the page's `work` in it, ms, and whether it drew. */
  const benchFrame = (gap: number, work: number, drew: boolean): void => {
    const b = bench!;
    if (!benchRunning()) return;
    const why = away || document.hidden ? 'the window lost focus' : paused || screen ? 'the run was paused' : '';
    if (why) { benchOver(why); return; }
    if (b.phase === 'idle') {
      // a second and 30 frames, or three seconds on a machine too slow for 30; not the first frames, which draw the
      // stage's first pictures
      if (++b.frames > 3) b.idle.push(gap);
      const held = b.idle.reduce((a, x) => a + x, 0);
      if ((held >= BENCH.idle * 1000 && b.idle.length >= 30) || held >= 3 * BENCH.idle * 1000) { b.phase = 'count'; say('Benchmark · the countdown is not measured', 5); }
      return;
    }
    // (the frame in which GO came is not measured: it began in the countdown)
    if (b.phase === 'count') { if (race.phase === 'run') b.phase = 'run'; return; }
    logFrame(b.log, gap, work, zoneOf(stage, race.car.s), drew ? view.drawn() : null);
    if (race.time >= benchSeconds) { benchOver(''); return; }
    const t = Math.floor(race.time);
    if (t !== b.second) { b.second = t; say(`Benchmark · ${t} of ${benchSeconds} s · Esc stops it`, 2); }
  };

  const show = (): void => {
    drawn = screen === 'menu' ? screenOf(menuState!, context()) : screen ? sideScreen(screen).screen : null;
    if (drawn) menu.show(drawn);
  };
  const enter = (kind: 'menu' | SideKind): void => {
    pause(true);
    screen = kind;
    panel.classList.add('menu'); menuEl.hidden = false;
    keys.release(); hush();
    show();
  };
  /** The menu, on a choice: on a new visit, the recommendation for it. Opened with Esc from a rally's screen (`back`),
   *  RESUME and Esc on its pause go back there. */
  const showMenu = (fresh = false, choice: Choice = run.choice, back: RallyKind | null = null, first = false): void => {
    from = back;
    menuState = openMenu(choice, behind(), fresh, prefs, first ? 'first' : '');
    enter('menu');
  };
  /** The result of a time trial, over the car where it stopped: opened when the run is over, after its replay, and by
   *  Esc where it was put away. */
  const showResult = (focus = 'retry'): void => {
    from = null;
    // (a lesson of the setup's result goes back to its screen on the setting that this run had)
    menuState = { ...openMenu(run.choice, false, false, prefs, 'result'), focus, ...(lesson?.setup && lessonSetting !== undefined ? { setting: lessonSetting } : {}) };
    enter('menu');
  };
  const openRally = (kind: RallyKind, again = false): void => {
    from = null; menuState = null;
    if (!again) focus = 0;
    enter(kind);
  };
  let following = 0;
  const close = (): void => {
    screen = null; from = null; menuState = null; drawn = null; clearTimeout(following);
    panel.classList.remove('menu'); menuEl.hidden = true;
    keys.release(); hush();
    showEnv(run);
  };
  /** From the menu back to what is behind it: a rally's screen, or the run as it was, or going on. */
  const backToRun = (go: boolean): void => {
    if (from) { openRally(from, true); return; }
    close();
    if (go) pause(false);
  };
  /** Practice, and the lab, with a choice changed from the pause (`carry`): the run built for it takes over the car
   *  where it is, at its speed, in the same phase and on the same clock (race.ts: carryRace), with no countdown; else
   *  (the run had not begun or is over, or Restart) from the start. The same car keeps what has happened to it, and
   *  its heat on the same world; on another world its heat starts as the world's; another car comes new. A car that
   *  does not run there is not driven, and the message says which drives on. The meter and the record start again,
   *  the camera, the look and the sound go on. It is kept as the last drive. */
  const retune = (c: Choice, carry: boolean): void => {
    close();
    if (carry) { driveOn(c); return; }
    saveLast(storage(), c); at = 0; begin(c); address(c);
  };
  /** The run goes on in the run of another choice (retune), with no screen to close and the keys held as they are: the
   *  lab's panel does this while the car is driven. On the same road, world, weather and hour only the car's picture
   *  is built again. */
  const driveOn = (c: Choice): void => {
    saveLast(storage(), c); at = 0;
    const was = race, before = run;
    run = resolve(c);
    const road = run.def.id === before.def.id && run.world.land === before.world.land;
    if (!road) stage = generateStage(run.def, run.world.land);
    const here = road && run.world.id === before.world.id && run.env.id === before.env.id && run.env.temperature === before.env.temperature
      && run.conditions.weather === before.conditions.weather && run.conditions.hour === before.conditions.hour;
    if (here) view.swapCar(run.vehicle); else view.show(stage, run.vehicle, run.world, run.env);
    stale = true; showEnv(run);
    race = createRace(stage, run.vehicle, run.env, optionsNow(), run.rivalCar);
    const same = run.base.id === before.base.id;
    carryRace(was, race, { parts: same, heat: same && run.env.id === before.env.id && run.env.temperature === before.env.temperature });
    meter.reset(); rec = createRecording(race.car); heard.length = 0; measured.length = 0; last = performance.now();
    if (labbing()) figures = logFigure(figures, configOf(run.choice), null);
    if (run.base.id !== c.car) say(`${CARS.find(v => v.id === c.car)?.name ?? 'That car'} does not run here. ${run.refused.get(c.car) ?? 'It is made for another world.'} The ${run.base.name.toLowerCase()} drives on.`, 4);
    showStatus(); address(c);
  };
  /** The picture follows the menu's choice: with nothing behind the menu, a moment after the choice last changed, the
   *  stage, the world and the car of it are built, and nothing starts. On a step's screen of the driving school, its
   *  question or its notebook, the step's own (menu.ts: stepBehind; since 2026-12-21, as the user asked), with the one
   *  setting it opens (the wing's kit is seen); on the school's list and a result, the picture stays. A lesson judged
   *  is no run to keep behind the menu: the next step's screen builds its own (the advisor found it would not). */
  const wanted = (s: MenuState): { lesson: Lesson | null; setting: number | undefined } => {
    const w = stepBehind(s);
    return w === 'keep' ? { lesson, setting: lessonSetting } : { lesson: w, setting: w?.setup ? s.setting : undefined };
  };
  const pictured = (s: MenuState): boolean => {
    const w = wanted(s);
    return sameChoice(s.choice, run.choice) && (w.lesson?.id ?? null) === (lesson?.id ?? null) && (!w.lesson?.setup || w.setting === lessonSetting);
  };
  // (a lesson judged in its run can still be paused and resumed: with the pause open, or under the screen open, the
  // run is kept, as the advisor found it would be lost)
  const pausing = (s: MenuState): boolean => s.screen === 'pause' || s.opened.some(o => o.screen === 'pause');
  const held = (): boolean => behind() && !(judged && lesson && menuState && !pausing(menuState));
  const follow = (): void => {
    clearTimeout(following);
    if (held() || !menuState || pictured(menuState)) return;
    following = window.setTimeout(() => {
      if (screen !== 'menu' || !menuState || held() || pictured(menuState)) return;
      // begin leaves the race to go: under the menu it waits, paused, as at the first visit
      const w = wanted(menuState);
      lesson = w.lesson; lessonSetting = w.setting; lessonGuess = undefined;
      begin(menuState.choice, undefined, true); started = false; pause(true);
      show();
    }, FOLLOW);
  };
  /** The driver's settings, changed: kept, and the car has the aids from its next tick. */
  const setPrefs = (next: Prefs): void => {
    const was = assistText(prefs, turbo());
    prefs = next; savePrefs(storage(), prefs);
    if (lesson && prefs.guide) helped = true;
    levels(); race.callAt = CALL_TIMING[prefs.calls as -1 | 0 | 1] ?? 1;
    if (assistText(prefs, turbo()) !== was) {
      // before GO the best time and its ghost are those of the new levels, and after it the run keeps none
      race.opt = optionsNow();
      // (the key is held from the run's start, so that the ghost of a run that set a best time goes where the time went)
      if (rally && (rally.times.length > 0 || (rally.phase === 'stage' && race.phase === 'run'))) rallyMixed = true;
      if (race.phase === 'run') mixed = true;
    }
  };
  // The aids while driving, as a driver sets them in a real car: the gamepad's d-pad goes through them (▴ ▾) and sets
  // the level of the one it is on (◂ ▸); on the keys, 1, 2 and 3 step the anti-lock, the traction control and the
  // steering help a level up, and from High to Off. What is set is said for a moment under the picture.
  /** The aids' panel stays up this long after the last key on it, s. Chosen. */
  const AIDS_SHOWN = 4;
  let aidAt = 0;
  const quickAid = (code: string): boolean => {
    // the three aids; 4 set the anti-lag until 2026-12-14, which is the setup's now (AP of docs/PLAN.md), and says so
    const n = ASSIST_KEYS.length, digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code), shown = (): true => { aidsFor = AIDS_SHOWN; message = ''; messageFor = 0; return true; };
    // a lesson fixes them (school.ts: lessonAssists), so that its bar means the same for every driver
    if (lesson) { say(ASSISTS_FIXED, 2.5); return true; }
    if (digit === 3) { say(turbo() ? ANTILAG_IN_SETUP : NO_TURBO, 2.5); return true; }
    if (digit >= 0) aidAt = digit;
    else if (code === 'AidPrev' || code === 'AidNext') aidAt = (aidAt + (code === 'AidPrev' ? n - 1 : 1)) % n;
    aidAt = Math.min(aidAt, n - 1);
    const key = ASSIST_KEYS[aidAt];
    if (!key) return shown();
    // in the lab its panel shows them, and goes to the one that is set
    if (labbing()) live = { ...liveNow(), focus: 'assists:' + key };
    if (digit >= 0) setPrefs(stepAssist(prefs, key, 1, true));
    else if (code === 'AidLess' || code === 'AidMore') setPrefs(stepAssist(prefs, key, code === 'AidLess' ? -1 : 1));
    return shown();
  };
  // The lab's panel: everything that its pause changes, and the aids, changed while the car drives (menu.ts: liveRows).
  // Its state is a menu's on the run's choice, so that a preset and a setup of the driver's own are kept as they step.
  let live: MenuState | null = null, liveShown = true, liveFrom: MenuState | null = null, liveList: LiveRow[] = [], livePreview: Preview | null = null, previewFrom: Choice | null = null;
  const liveNow = (): MenuState => {
    if (!live || !sameChoice(live.choice, run.choice)) live = { ...openMenu(run.choice, true, false, prefs), focus: live?.focus ?? '' };
    else if (live.prefs !== prefs) live = { ...live, prefs };
    return live;
  };
  /** The panel's rows, made again only when something of them changed. */
  const liveNowRows = (): LiveRow[] => {
    const s = liveNow();
    if (s !== liveFrom) { liveFrom = s; liveList = liveRows(s); }
    return liveList;
  };
  /** Beside the panel, the setup's preview of the car as it drives (menu.ts: previewOf), made again only as the run's
   *  choice changes. */
  const liveNowPreview = (): Preview => {
    if (run.choice !== previewFrom || !livePreview) { previewFrom = run.choice; livePreview = previewOf(run); }
    return livePreview;
  };
  const liveKey = (code: string): boolean => {
    if (code === 'Tab') { liveShown = !liveShown; return true; }
    const k = LIVE_KEYS[code];
    if (!k) return false;
    // put away, the first key brings it back, so that nothing changes unseen
    if (!liveShown) { liveShown = true; return true; }
    const next = live = pressLive(liveNow(), k);
    if (next.prefs !== prefs) setPrefs(next.prefs);
    if (!sameChoice(next.choice, run.choice)) driveOn(next.choice);
    return true;
  };
  const after = ({ state, act, lesson: asked, setting, guess }: MenuResult): void => {
    menuState = state;
    if (state.prefs !== prefs) setPrefs(state.prefs);
    // practice: a setup changed from the pause is taken as the run goes on, where the car is, or as it starts again
    const retuned = practising() && !sameChoice(state.choice, run.choice) && (act === 'resume' || act === 'back' || act === 'restart') && state.screen !== 'result';
    // (after the finish it starts again from the start; carried, it stays paused until Resume)
    if (retuned) {
      const carry = act !== 'restart' && (race.phase === 'run' || race.phase === 'countdown');
      retune(state.choice, carry);
      if (carry) { if (act === 'resume') pause(false); } else if (act === 'back') pause(true);
    }
    else if (act === 'drive') drive(state.choice);
    else if (act === 'lesson') { const l = lessonOf(asked ?? ''); if (l) driveLesson(state.choice, l, 0, setting, guess); }
    else if (act === 'back' && state.screen === 'result') close();
    else if (act === 'resume' || act === 'back') backToRun(act === 'resume');
    else if (act === 'restart') { close(); again(); }
    else if (act === 'replay') { close(); showReplay(); }
    else { show(); follow(); }
  };
  const rallyKey = (k: MenuKey): void => {
    const b = sideScreen(screen as SideKind), n = b.screen.rows.length;
    if (k === 'up' || k === 'down') focus = (focus + (k === 'up' ? n - 1 : 1)) % n;
    else if (k === 'left' || k === 'right') b.step(focus, k === 'left' ? -1 : 1);
    // Enter on a row that steps does what → does
    else if (k === 'enter' && b.screen.rows[focus]?.steps) b.step(focus, 1);
    else if (k === 'enter') { b.act(focus); return; }
    else if (screen === 'bench') { leaveBench(); return; }
    else { showMenu(false, run.choice, screen as RallyKind); return; }
    show();
  };
  const screenKey = (code: string): boolean => {
    const k = SCREEN_KEYS[code];
    if (!k) return false;
    if (screen === 'menu') after(pressMenu(menuState!, k, context()));
    else rallyKey(k);
    return true;
  };
  /** A key that the keyboard repeats as it is held: on the menu it goes on where it slides (menu.ts: pressMenu). */
  const screenRepeat = (code: string): boolean => {
    const k = SCREEN_KEYS[code];
    if (screen !== 'menu' || !k) return false;
    after(pressMenu(menuState!, k, context(), true));
    return true;
  };
  const menu = createMenu(menuEl, {
    click: (n, part, touch) => {
      if (screen === 'menu') after(clickMenu(menuState!, n, part, context(), touch));
      else if (screen) { focus = n; rallyKey(part < 0 ? 'left' : part > 0 ? 'right' : 'enter'); }
    },
    // the pointer came to a row: the keys go there, so that its card can be read
    hover: n => {
      if (screen === 'menu') { const r = hoverMenu(menuState!, n, context()); if (r.state !== menuState) after(r); }
      else if (screen && focus !== n) { focus = n; show(); }
    },
    over: id => { if (screen === 'menu') { const r = hoverBody(menuState!, id, context()); if (r.state !== menuState) after(r); } },
    slide: (n, share) => { if (screen === 'menu') after(slideMenu(menuState!, n, share, context())); },
    pick: id => { if (screen === 'menu') after(pickBody(menuState!, id, context())); },
    back: () => { screenKey('Escape'); },
    confirm: () => { screenKey('Enter'); },
  });

  /** Drives a choice: one stage, or a rally from its start; the address then names it. A run that the address names
   *  keeps its place along the stage (?at); one chosen in the menu starts at the start. */
  const drive = (c: Choice, fromAddress = false): void => {
    const x = EVENTS.find(y => y.id === c.rally), d = x ? { ...c, stage: firstCourse(x) } : c;
    close();
    // what the menu drives is kept as the last drive, which the next visit opens on
    if (!fromAddress) { at = 0; saveLast(storage(), c); }
    const taught = !!lesson; lesson = null;
    started = true; look = AHEAD;
    if (x && !x.portals) {
      // a rally starts with its first loop's tyres: those for the first course on the world's land
      rally = null;
      begin(d);
      rally = createRally(x, landStage(run.def, run.world.land).surface); rallyStepped = false; rallyMixed = false;
      tyres = rally.tyres; spares = 1;
      openRally('tyres');
    } else if (!rally && !taught && sameChoice(d, run.choice) && !!portals === !!x) again();
    else { rally = null; begin(d); }
    address(x ? { ...d, stage: 0 } : d);
  };
  /** The address says what is driven: the choice's keys in place of those it had. */
  const address = (c: Choice): void => {
    const q = new URLSearchParams(location.search);
    for (const k of [...CHOICE_KEYS, 'at', 'check', 'lesson']) q.delete(k);
    for (const [k, v] of paramsOf(c)) q.set(k, v);
    const text = q.toString();
    history.replaceState(null, '', text ? '?' + text : location.pathname);
  };
  // each stage of a rally as the rally has it (its own world, weather, hour, direction or length): the choice stays the rally's
  /** Drives a lesson of the driving school: the choice behind it stays as it is, and the address names the lesson. */
  const driveLesson = (c: Choice, l: Lesson, from = 0, setting?: number, guess?: number): void => {
    close(); at = from; started = true; look = AHEAD; rally = null; lesson = l; lessonSetting = setting; lessonGuess = guess;
    begin(c);
    const q = new URLSearchParams(location.search); if (!from) q.delete('at'); q.delete('check'); q.set('lesson', l.id);
    history.replaceState(null, '', '?' + q.toString());
  };
  /** A run that the notebook keeps from, as the best times do: not the autopilot's, nor one altered for testing, slowed or
   *  stepped, nor one that began along the stage (?at). */
  const kept = (): boolean => !skill && !at && !altered.length && !stepped;
  /** A lesson's verdict: said, and its figure kept if it passed in a run that nothing altered and that began at the start
   *  (no ?at); in a chapter's step, the answer to its quiz (none kept for a question skipped, −1), and the speeds along the
   *  strip of a run that set the best. */
  const judge = (v: Verdict): void => {
    const l = lesson!;
    judged = true; verdictText = v.text; say(v.text, 7); guideSpan = null;
    verdict = { lesson: l.id, passed: v.passed, text: v.text, figure: v.figure, ...(helped ? { helped: true } : {}), ...(lessonGuess !== undefined ? { guess: lessonGuess } : {}), ...(l.stops ? { trace: trace.speeds(), ...(runStop !== undefined ? { stop: runStop } : {}) } : {}) };
    resultAt = seconds + VERDICT_HOLD;
    if (l.quiz && lessonGuess !== undefined) notebook.guess(l.id, lessonGuess, lessonGuess === l.quiz.answer);
    // with its guide or look on, a pass is kept as one, and no best time (nor the speeds of a run that set one)
    if (v.passed && kept() && helped) notebook.pass(l.id, lessonKey(l));
    const fresh = v.passed && kept() && !helped && bests.offer(lessonKey(l), { time: v.figure, penalty: 0, splits: [], standings: [] });
    if (fresh && l.stops) notebook.trace(l.id, trace.speeds());
  };
  /** The bar of a lesson as a number: for one on a stage, from the car's pace over it (built once for each). */
  const bars = new Map<string, number>();
  const lessonBar = (l: Lesson): number => {
    let b = bars.get(l.id);
    if (b === undefined) {
      const r = resolveLesson(FIRST_CHOICE, l), st = l.goal.kind === 'pace' ? generateStage(r.def, r.world.land) : null;
      b = barOf(l, st ? paceTime(buildPace(st, r.vehicle, r.env), st, st.finishS ?? 0) : 0); bars.set(l.id, b);
    }
    return b;
  };
  const beginRallyStage = (): void => begin(run.choice, legNow(rally!));
  /** After a rally's stage: the next stage, the service or the result. */
  const onInRally = (): boolean => {
    const r = rally!;
    endStage(r, race);
    if (r.phase === 'stage') beginRallyStage();
    else if (r.phase === 'service') { repairs = new Set(); openRally('service'); }
    else {
      const total = rallyTime(r), key = rallyKeyOf(run.choice), was = bests.get(key);
      const fresh = !skill && !untimed() && bests.offer(key, { time: total, penalty: r.late + r.times.reduce((p, t) => p + t.penalty, 0), splits: [], standings: [] }, aidsNow(rallyMixed));
      resultNote = fresh ? (was ? `A new best · ${formatDelta(total - was.time)}` : 'A first best time') : was ? `Best ${formatTime(was.time)} · ${formatDelta(total - was.time)}` : '';
      openRally('result');
    }
    return true;
  };

  const press = (code: string): boolean => {
    // the benchmark takes no key while it runs but Esc, which stops it, and it runs with no sound
    // (a key it takes not, it does not keep from the browser: F5, F11)
    if (benchRunning()) { if (code !== 'Escape') return false; benchOver('Esc was pressed'); return true; }
    sound.start();
    if (code === 'KeyM') { sound.mute(!sound.muted); return true; }
    // on the result V is its Watch replay, as it is over the parked car
    if (screen === 'menu' && menuState?.screen === 'result' && code === 'KeyV') { close(); return showReplay(); }
    if (screen) return screenKey(code);
    if (code === 'KeyT') { probing = !probing; return true; }
    if (code === 'KeyL' && probing) { saveRecord(); return true; }
    if (replay) return replayKey(replay, code);
    if (code === 'Escape') { if ((finish || verdict) && race.phase === 'done') showResult(); else showMenu(); return true; }
    if (code === 'KeyP') return pause(!paused);
    if (code === 'KeyC') { camera = (camera + 1) % CAMERAS.length; snap = true; looks.ahead(); return true; }
    if (code === 'KeyV') return showReplay();
    if (code === 'KeyG' && portals) { say('There is no ghost on a run through portals yet', 1.8); return true; }
    if (code === 'KeyG' && !rally) { ghostOn = !ghostOn; say(!ghostOn ? 'Ghost off' : ghost ? 'Ghost on' : 'Ghost on · there is none until a best time is set here', 1.8); return true; }
    // in a rally a stage is driven once: Enter after it goes on, and does not start it again
    if (code === 'Enter' && race.phase === 'done') return rally ? onInRally() : again();
    if (code === 'Enter' && paused && !rally) return again();
    // for testing: paused, the full stop goes on by one tick; the run then keeps no best time
    // (marked before the tick, which may judge a lesson: a run stepped keeps nothing)
    if (code === 'Period' && paused && ticking()) { stepped = true; if (rally) rallyStepped = true; seconds += STEP; tick(STEP); return true; }
    if (paused) return code === 'KeyR' || code === 'KeyE' || code === 'KeyQ' || code === 'KeyF' || code === 'KeyH';      // nothing moves while it is paused
    if (labbing() && (race.phase === 'run' || race.phase === 'countdown') && liveKey(code)) return true;
    if (/^(Digit[1234]|Aid(Prev|Next|Less|More))$/.test(code)) return (race.phase === 'run' || race.phase === 'countdown') && quickAid(code);
    if (code === 'KeyR') return raceReset(race);
    if (code === 'KeyE' || code === 'KeyQ') return raceShift(race, code === 'KeyE' ? 1 : -1);
    // a fan car's fans: all of their force, off, half (physics.ts: carFans)
    if (code === 'KeyH' && raceFans(race)) { say('Fans ' + fansName(race.car.fanSet).toLowerCase(), 1.2); return true; }
    if (code === 'KeyF' && rally) {
      const flat = race.car.parts.flat.some(f => f > 0);
      if (fitSpare(rally, race)) { say(`Spare fitted · +${SPARE_TIME / 60} min`, 2.5); showStatus(); }
      else say(!rally.spares ? 'No spare' : !flat ? 'No flat tyre' : race.phase === 'run' || race.phase === 'countdown' ? 'Stop to fit the spare' : 'The stage is over', 1.5);
      return true;
    }
    return false;
  };
  const keys = createKeys(code => { device = 'keys'; return press(code); }, screenRepeat);
  // the gamepad's buttons, as the keys they stand for: on a screen the d-pad, A and B (and Start goes back); driving, A
  // is the handbrake, X fits a spare in a rally, and B opens the menu from a pause or after the finish
  // (driving, the d-pad sets the aids: see quickAid)
  const onScreen = (code: string, driving: string) => (): string => screen || replay ? code : paused || race.phase === 'done' ? '' : driving;
  const pad = createPad(curve), PAD_KEYS: Partial<Record<Button, () => string>> = {
    rb: () => screen ? '' : 'KeyE', lb: () => screen ? '' : 'KeyQ', y: () => screen ? '' : 'KeyC', r3: () => screen || replay ? '' : 'KeyH', x: () => screen ? '' : replay || race.phase === 'done' ? 'KeyV' : 'KeyF',
    back: () => screen ? '' : paused ? 'Enter' : 'KeyR',
    start: () => screen ? 'Escape' : replay ? 'Space' : race.phase === 'done' ? 'Enter' : 'KeyP',
    // on a screen and in a replay, the d-pad is the arrows; in a replay A stops it and lets it go on
    a: () => screen ? 'Enter' : replay ? 'Space' : '', up: onScreen('ArrowUp', 'AidPrev'), down: onScreen('ArrowDown', 'AidNext'), left: onScreen('ArrowLeft', 'AidLess'), right: onScreen('ArrowRight', 'AidMore'),
    b: () => screen || replay || paused || race.phase === 'done' ? 'Escape' : labbing() ? 'Tab' : '',
  };
  // The window is not the one in use, or the page is hidden: a run pauses; a replay that plays stops; and after the
  // result, where there is nothing to pause, the parked car stands still until the window is back (`away`)
  const leave = (): void => { away = true; pause(true); if (replay && !replayPaused) { replayPaused = true; } hush(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else away = !focused; });
  window.addEventListener('blur', leave);
  window.addEventListener('focus', () => { away = false; hush(); });
  // a hidden page is silent, even after the finish, where the race does not pause
  document.addEventListener('visibilitychange', hush);
  window.addEventListener('pointerdown', () => { if (!benchRunning()) sound.start(); });

  // a bare address opens on the menu, on the recommendation for its choice; one that names a rally opens on its first
  // loop's tyres; one that names a run, the autopilot or a place starts it, as it names it
  // a bare address opens on the last drive, on the home, where one press drives it again; on a first visit, on a
  // sprint of the first stage and one tile that drives it
  const named = [...CHOICE_KEYS, 'auto', 'at'].some(k => query.has(k)), lastDrive = named ? null : loadLast(storage());
  const first = named ? choiceOf(query) : lastDrive ?? recommendedChoice({ ...choiceOf(query), short: true });
  begin({ ...first, rally: '' });
  const taught = lessonOf(query.get('lesson') ?? '');
  // (an address's ?at starts the lesson there, to look at a place: a lesson keeps no best then)
  if (taught) driveLesson(first, taught, at);
  else if (first.rally) drive(first, true);
  else if (named) started = true;
  else { showMenu(!lastDrive, first, null, !lastDrive); follow(); }

  /** Through a portal: the next stage, already built, with the car carried into it at its speed, on the same clock
   *  (portals.ts: goThrough); the world's name and its gravity, and the time here against the best run's. A flash covers
   *  the change. The camera goes behind the car as it comes out, and the record starts again. */
  const throughThe = (e: Extract<RaceEvent, { type: 'portal' }>): void => {
    if (!portals) return;
    const was = race, k = portals.at, there = best?.splits[k];
    toLeg(k + 1);
    race = legRace(portals.track, k + 1, optionsNow());
    goThrough(was, race);
    rec = createRecording(race.car); snap = true; looks.ahead(); last = performance.now();
    say((e.missed ? `Missed the portal · +${PENALTY['off-road']} s · ` : '') + `${run.home.name} · ${+run.env.gravity.toFixed(1)} m/s² · ${formatTime(e.time)}` + (there === undefined ? '' : ` ${formatDelta(e.time - there)}`), 4);
    showStatus();
    // (played again from its start; softer for a driver who asks for less motion: style.css)
    flash.getAnimations().forEach(a => a.cancel()); flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
  };

  // One tick of the fixed step: the same raceStep that the tests run. A gamepad that is touched drives; else the keys do.
  // What drove the last tick, and the gamepad's stick as it is held, for the testing mode.
  let padInput: ReturnType<typeof pad.poll>['input'] = null, padStick: number | null = null, lastInput: Input = { steer: 0, throttle: 0, brake: 0 };
  const tick = (dt: number): void => {
    const over = race.phase === 'done';
    lastInput = skill && race.phase === 'run' ? autoDrive(race.car, race.pace, skill) : padInput ?? keys.read();
    // the guide on the road: where the car would stand with the brake held from this tick on (stops.ts)
    const inLesson = !!lesson && !judged && race.phase === 'run';
    guideSpan = guide && inLesson && prefs.guide ? guide.step(race.car.s - race.st.startS, race.car.speedF, lastInput.brake, !lastInput.analog) : null;
    raceStep(race, lastInput, dt);
    if (inLesson) lessonLook?.step(race.car, dt);
    if (inLesson && lesson?.stops) trace.step(race.car.s - race.st.startS, race.car.speed * 3.6);
    // the car put back in this tick (R, or off the road): the meter and the guide start again before the tick is read,
    // so that a car put back at rest is no stop, and the bars said before it go until the next tick says them again
    if (race.events.some(e => e.type === 'reset')) { meter.reset(); guide?.reset(); guideSpan = null; lessonLook?.reset(); }
    if (run.def.test && race.phase === 'run') for (const m of meter.step(race.car, dt)) {
      measured.push({ ...m });
      // a step whose stops are measured: the stop from the quiz's speed, for its result and the notebook
      if (lesson?.stops && !judged && m.type === 'stop' && m.from === QUIZ_FROM) { runStop = m.distance; if (kept()) notebook.stop(lesson.id, m.distance); }
      const v = lesson && !judged ? judgeMeasure(lesson, m) : null;
      if (v) judge(v); else if (!lesson || !judged) say(measureText(m), 4);
      if (labbing()) figures = logFigure(figures, configOf(run.choice), m);
    }
    // the lesson of the box: judged when the car is at rest in it, or past it
    // the lesson of the bend: judged as soon as the car's middle leaves the road
    if (lesson?.goal.kind === 'road' && !judged && race.phase === 'run') { const v = judgeRoad(lesson, race.car.d, run.def.hw, raceTime(race)); if (v) judge(v); }
    if (lesson?.goal.kind === 'box' && !judged && race.phase === 'run') {
      const v = judgeBox(lesson, race.car.s - race.st.startS, run.vehicle.bumperStep + run.vehicle.bumperR, race.car.speed, raceTime(race));
      if (v) judge(v);
    }
    if (!over) { if (!rec.ticks) recFrom = race.car.clock; record(rec, race); }      // to the result: the parked car after it is not kept
    let crossed: Extract<RaceEvent, { type: 'portal' }> | null = null;
    for (const e of race.events) {
      if (e.type === 'reset') { say(`${RESET_TEXT[e.why]} · +${PENALTY[e.why]} s`, e.why === 'spectator' ? 3 : 2.2); snap = true; meter.reset(); guide?.reset(); }
      else if (e.type === 'split') say(`Split ${e.index} · ${formatTime(e.time)}` + (best?.splits[e.index - 1] === undefined ? '' : ` ${formatDelta(e.time - best.splits[e.index - 1]!)}`) + (race.rivals.length ? ` · ${formatGap(gapAt(race.rivals, e.index, e.time))}` : ''), 3);
      else if (e.type === 'finish' && lesson) { if (!judged) judge(judgeFinish(lesson, e.time, race.car.damage, lessonBar(lesson))); }
      else if (e.type === 'finish') {
        const fresh = !skill && !untimed() && !rally && bests.offer(runKey, race.result!, aidsNow(mixed)), than = best ? ` · ${formatDelta(e.time - best.time)}` : '';
        say(practising() ? 'Finish · ' + formatTime(e.time) : fresh ? (best ? 'Finish · a new best' + than : 'Finish · a first best time') : 'Finish' + than + (best?.aids && best.aids !== aidsNow(mixed) ? ` · the best was set with ${best.aids}` : ''), 3);
        if (fresh && !portals) { freshBest = true; keepGhost(); }
        // practice has no result: after the run-off, Enter drives it again
        if (!rally && !practising()) {
          const why = skill ? 'The autopilot drove: no best time is kept.' : untimed() ? 'A run for testing, or one not from the start: no best time is kept.' : !fresh && best?.aids && best.aids !== aidsNow(mixed) ? `The best was set with ${best.aids}.` : '';
          // a run from along the stage (?at) has no splits and no place among the rivals that mean anything
          finish = { ...race.result!, ...(at ? { splits: [], standings: [] } : portals ? { standings: [], worlds: portals.track.runs.map(r => r.home.name) } : {}), was: best, fresh, note: why, clock: formatTime, delta: formatDelta };
        }
      }
      else if (e.type === 'portal') crossed = e;
      else if (e.type === 'done') { if (freshBest) keepGhost(); resultDue = !!finish; }
    }
    heard.push(...race.events);
    race.events.length = 0;
    if (race.out && crossed) throughThe(crossed);
    if (messageFor > 0 && (messageFor -= dt) <= 0) message = '';
    if (aidsFor > 0) aidsFor -= dt;
  };
  /** What Enter does after a stage: drive it again, or in a rally go on to the next stage, the service or the result. */
  const afterStage = (): string => {
    const r = rally;
    if (!r) return 'drive it again';
    return r.leg + 1 < r.def.loops[r.loop]!.length ? 'the next stage' : r.loop + 1 < r.def.loops.length ? 'to service' : 'the result';
  };
  const stepper = createStepper(), calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  // the seconds driven since the page was opened. The picture's clock, which the wind, the rain, the wiper and the drops on
  // the glass go by, is the car's own (physics.ts: Car.clock), as the wind pushes the car by it; a replay shows each
  // moment at the clock it had in the run (recFrom is the clock at the record's first tick), back and forth
  let seconds = 0, recFrom = 0, last = 0, running = false, swing = SWING_FROM;
  const ghostPlace: Parameters<typeof ghostAt>[2] = { pos: [0, 0, 0], q: [0, 0, 0, 1] };
  // A picture that would come out as the last one did is not drawn again: paused, behind a screen with a run under
  // it, or in a replay that is stopped, nothing moves, and drawing the scene at the display's rate kept a processor
  // and the graphics card busy for nothing (the user's playtest of 2026-12-11). `stale` asks for a picture whatever
  // the frame holds: a new size, or a new stage, car or world to show.
  let drawnAs = '', draws = 0, focused = true, lastRumble = STILL;
  // the camera outside the car (the chase camera, one beside the road) hears as a microphone there would, from where
  // it was at the last picture; the cockpit and the bonnet hear the driver (audio/mix.ts: heardOutside)
  const heardFrom = (name: CameraMode, car: { pos: readonly number[] }): number | undefined => {
    if (name === 'cockpit' || name === 'bonnet') return undefined;
    const e = view.eye();
    return Math.hypot(e[0] - car.pos[0]!, e[1] - car.pos[1]!, e[2] - car.pos[2]!);
  };
  /** What blows there, for the sound: the wind that the picture has (render/view.ts), at the picture's clock, where the driver
   *  or the camera is. */
  let blows: { st: Stage; env: Environment; wind: Wind } | null = null;
  const blowing = (name: CameraMode, car: { pos: Vec3 }, time: number): Outdoors => {
    if (blows?.st !== stage || blows.env !== run.env) blows = { st: stage, env: run.env, wind: windOf(stage, run.env) };
    return { wind: windTime(blows.wind, time), st: stage, ear: name === 'cockpit' || name === 'bonnet' ? car.pos : view.eye() };
  };
  const draw = (f: Parameters<View['draw']>[0]): void => {
    const c = f.car, l = f.look, g = f.ghost, near = (x: number): number => Math.round(x * 1e4);
    const as = f.dt ? '' : [c.pos[0], c.pos[1], c.pos[2], c.q[0], c.q[1], c.q[2], c.q[3], f.time, f.camera, near(l.yaw), near(l.pitch), near(l.zoom), g ? g.pos.join() + g.q.join() : '', f.brake, f.snap, f.calm, f.shake, f.fov, f.adapt, f.broken?.size, f.guide?.join()].join();
    if (!stale && as && as === drawnAs) return;
    drawnAs = as; stale = false; draws++;
    view.draw(f);
  };
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const began = performance.now(), drewBefore = draws;
    const gap = now - last, frameSeconds = Math.min(0.1, gap / 1000 || 0), still = paused || !!screen || (away && race.phase === 'done') || bench?.phase === 'idle';
    last = now;
    // the gamepad is read every frame, paused or not, so that Start can go on
    const pads = navigator.getGamepads?.() ?? [], polled = pad.poll(pads as readonly (PadLike | null)[]);
    let shaking = STILL;
    padInput = polled.input; padStick = polled.stick;
    if (polled.input || polled.pressed.length) device = 'pad';
    for (const b of polled.pressed) { const code = PAD_KEYS[b]?.(); if (code) press(code); }
    // behind a screen with no run in progress, the camera goes round the car (still, for a driver who asks for less
    // motion); else it is where the driver looks: a look that the mouse left stays while nothing is driven
    const round = !!screen && !inProgress();
    if (round) { if (!calm.matches && focused) swing += frameSeconds * SWING_RATE; look = { yaw: SWING * Math.sin(swing), pitch: ORBIT_PITCH, zoom: ORBIT_ZOOM }; }
    else look = bench ? AHEAD : easeLook(look, looks.read(!screen && keys.held('KeyZ'), !screen && keys.held('KeyX'), screen ? null : polled.look ?? fixedLook, paused || !!replay || race.phase === 'done'), frameSeconds);
    let ticks = 0;
    if (replay) {
      // the replay goes on by the record's own clock, at the speed chosen, and stops at its end
      const r = replay, speed = REPLAY_SPEEDS[replaySpeed]!, by = replayPaused || screen ? 0 : frameSeconds * speed;
      if (by) { moment = r.play(by); if (r.tick >= r.last) { replayPaused = true; hush(); } }
      const m = moment!, car = r.car, name = REPLAY_CAMERAS[replayCamera]!;
      // what happened is heard at the run's own speed only: a call at four times it would be late before it was said
      sound.update(car, run.env, by, speed === 1 ? m.events : [], heardFrom(name, car), blowing(name, car, recFrom + r.tick * STEP));
      draw({ car, dt: by, time: recFrom + r.tick * STEP, camera: name, look, ghost: null, brake: car.brake > 0.05 || car.hold, bang: bangOf(m.events), snap: snap || m.snap, calm: calm.matches, shake: prefs.shake, fov: prefs.fov, adapt: prefs.adapt, broken: m.broken });
      m.events = []; m.snap = false;
      if (!screen) hud.show(lastHud = replayHud(m, car, r.rec.car.st, `Replay · ${name} · ${speed}×${replayPaused ? (r.tick >= r.last ? ' · the end' : ' · stopped') : ''} · ${hintText(replayHelp(device, !!rally, REPLAY_JUMP))}`));
      lastProbe = probing && !screen ? replayTelemetry(r, DRAWN, race.pace) : null;
    } else {
      // slow motion (?slow): the simulation's clock goes slower than the page's, in ticks of the same length
      ticks = still ? 0 : stepper.advance(frameSeconds * slow, dt => { seconds += dt; tick(dt); });
      if (resultAt && seconds >= resultAt) { resultAt = 0; resultDue = true; }
      if (resultDue) { resultDue = false; if (!screen) showResult(verdict?.passed && lessonOf(verdict.lesson) && lessonAfter(lessonOf(verdict.lesson)!) ? 'next' : 'retry'); }
      const car = race.car;
      sound.update(car, run.env, still ? 0 : frameSeconds * slow, heard, heardFrom(round ? 'chase' : CAMERAS[camera]!, car), blowing(round ? 'chase' : CAMERAS[camera]!, car, car.clock));
      if (device === 'pad' && !still && !paused && !screen && !skill && prefs.rumble) shaking = rumbler.step(car, heard, frameSeconds * slow, prefs.rumble, car.speedScale);
      // the best run's car, where it was at this moment of the clock, unless it would stand in the driver's own
      const shown = ghost && ghostOn && ghostAt(ghost, ghostClock(race), ghostPlace) && Math.hypot(ghostPlace.pos[0] - car.pos[0], ghostPlace.pos[1] - car.pos[1], ghostPlace.pos[2] - car.pos[2]) > GHOST_CLEAR;
      draw({ car, dt: still ? 0 : frameSeconds * slow, time: car.clock, camera: round ? 'chase' : CAMERAS[camera]!, look, ghost: shown ? ghostPlace : null, brake: car.brake > 0.05 || car.hold, bang: bangOf(heard), snap, calm: !bench && calm.matches, shake: prefs.shake, fov: prefs.fov, adapt: prefs.adapt, broken: car.broken, guide: guideSpan });
      if (!screen) {
        // paused, the keys that go on; else what was said, the keys after the result, or a warning
        const warning = warningOf(race, device);
        const text = paused ? 'Paused · ' + hintText(pausedHelp(device, !!rally, ticking())) : message || (race.phase === 'done' ? hintText(doneHelp(device, !!rally, afterStage(), !portals)) : warning);
        const driven = !paused && (race.phase === 'run' || race.phase === 'countdown'), panelled = driven && liveShown && labbing();
        hud.show(lastHud = hudOf(race, text, !paused && !message && race.phase !== 'done' && !!warning, best, aidsFor > 0 && driven && !panelled ? aidPanel(prefs, aidAt) : [], device === 'pad' ? '◂ ▸ level · ▴ ▾ aid' : '1 2 3 · again for the next level',
          panelled ? { rows: liveNowRows(), hint: hintText(LIVE_HELP[device]), preview: liveNowPreview() } : null, guideSpan && guide ? guideCaption(guide.held()) : '', lessonLook && prefs.guide ? lessonLook.view() : null));
      }
      // the stick as it is held while a gamepad drives, else what the driver asked for
      lastProbe = probing && !screen ? telemetryOf(race, rec, device === 'pad' && padStick !== null && !skill ? padStick : lastInput.steer, lastInput.steer, DRAWN) : null;
    }
    lastRumble = shaking;
    haptics.play(pads.find(p => p && p.connected) ?? null, shaking, now);
    probe.show(lastProbe);
    // the brief, while paused, with the keys of what drives; before GO the HUD has the picture to itself, as the user
    // asked on 2026-12-11, so that the stage's progress is there from the count on
    const brief = !screen && !replay && paused;
    panel.classList.toggle('brief', brief);
    if (brief) showHelp(byId('help'), drivingHelp(device, { manual, rally: !!rally, auto: !!skill, lab: labbing(), portals: !!portals, fans: !!race.car.spec.fan }));
    heard.length = 0;
    snap = false;
    // tools/smoke.mjs waits for this: the first frame drawn, and with no screen open, the first tick
    if (!running && (ticks > 0 || screen)) { running = true; document.documentElement.dataset.state = 'running'; }
    // the frame meter: this frame's work, and its words when a window's figures are new
    const work = performance.now() - began;
    frameMeter.frame(now, work, draws > drewBefore);
    if (bench) benchFrame(gap, work, draws > drewBefore);
    const metering = probing || meterAlone || benchRunning();
    meterBox.hidden = !metering;
    if (metering && frameMeter.stats() !== meterShown) { meterShown = frameMeter.stats(); meterBox.textContent = frameText(meterShown); }
  };
  window.addEventListener('resize', () => { if (benchRunning()) benchOver('the window changed size'); view.resize(); stale = true; });
  view.resize();
  // behind the menu the camera goes round the car only while the window is the one in use
  window.addEventListener('blur', () => { focused = false; });
  window.addEventListener('focus', () => { focused = true; });
  // for tools/smoke.mjs: that a stage that is replaced frees what it held on the graphics card, the picture's field of
  // view, which the driver's setting widens, and the car, to break its parts as a hit would and see that a rally
  // carries them and its service repairs them; and the screen that is open, as data (null with none): its id, its
  // title, the focused row's id, each row, the card, the foot and the setup's preview (its rows marked by their names)
  const menuData = (s: Screen) => ({
    id: s.id, title: s.title, sub: s.sub, confirm: s.confirm, path: s.path, tiles: s.tiles, focus: s.rows[s.focus]?.id ?? '', running: behind(),
    rows: s.rows.map(r => ({ id: r.id, label: r.label, value: r.value, current: r.current, off: r.off, group: r.group, action: r.action, steps: r.steps, gauge: r.gauge, detail: r.detail, tag: r.tag, size: r.size, route: !!r.route })),
    card: { title: s.card.title, sub: s.card.sub, route: !!s.card.route, facts: s.card.facts.map(f => ({ label: f.label, value: f.value })), lines: s.card.lines, table: s.card.table.map(t => t.cells), note: s.card.note,
      // a chapter's result: the speeds along the strip, each line by its name and how many points it has
      speeds: s.card.chart ? s.card.chart.lines.map(l => ({ name: l.name, points: l.speeds.length, mark: l.mark })) : null },
    chart: s.chart, footer: s.footer, keys: s.keys.map(k => `${k.key} ${k.does}`),
    preview: s.preview && { title: s.preview.title, sub: s.preview.sub, table: s.preview.table.map(t => t.cells), marked: s.preview.table.filter(t => t.mark).map(t => t.cells[0]) },
    // a dialog over the screen: the keys and the pointer are on its rows, not the screen's
    dialog: s.dialog && { title: s.dialog.title, text: s.dialog.text, note: s.dialog.note, rows: s.dialog.rows.map(r => ({ id: r.id, label: r.label })), focus: s.dialog.rows[s.dialog.focus]?.id ?? '' },
  });
  Object.assign(window, { hairpin: {
    memory: () => view.memory(), draws: () => draws, portalBrightness: () => view.portalBrightness(),
    // on a test track, what was measured in this run
    measures: () => measured,
    // the portal track that is driven: the world it is on, from 0, of how many
    portals: () => portals && { at: portals.at, of: portals.track.runs.length },
    // the lesson of the driving school that is driven, and its verdict once this run has one
    lesson: () => lesson ? { id: lesson.id, judged, verdict: judged ? verdictText : '', ...(lesson.setup ? { setting: lessonSetting ?? lesson.setup.start } : {}) } : null,
    // what the gamepad's motors were last asked for
    rumble: () => lastRumble, fov: () => view.fov(), car: () => race.car, race: () => race, replay: () => replay && { tick: replay.tick, last: replay.last, stopped: replayPaused }, ghost: () => !!ghost,
    menu: () => screen && drawn ? menuData(drawn) : null,
    // the HUD as it was last shown, as data (a screen over it leaves it as it was), and what drives
    hud: () => lastHud && { ...lastHud, device, brief: panel.classList.contains('brief') },
    // the testing mode's readout as it was last shown, as data: null while it is off or a screen is open
    probe: () => lastProbe,
    // the frame meter's figures over its last window, shown or not, and whether it is shown
    frames: () => ({ ...frameMeter.stats(), shown: !meterBox.hidden }),
    // the benchmark, if one runs: its phase, the frames measured so far, and once it is over its result, as data and as text
    bench: () => bench && { phase: bench.phase, frames: bench.log.ms.length, result: bench.result, text: bench.result ? benchText(bench.result) : '' },
    // the record of the run (or of the replay) as a table, as L saves it in the testing mode
    record: () => recordTable(replay ? replay.rec : rec),
    // every hit of the run (or of the replay, to where it is) that broke something, in words, and those that did not
    hits: () => hitsOf(replay ? replay.rec : rec, replay ? Math.floor(replay.tick) : rec.ticks, Infinity),
  } });
  if (bench) say('Benchmark · measuring the screen\'s refresh', 30);
  requestAnimationFrame(frame);
}

const query = new URLSearchParams(location.search);
if (query.has('check')) void import('./check.ts').then(m => m.check());
else if (query.has('film')) void import('./film.ts').then(m => m.film(query));
else boot(query.has('bench') ? new URLSearchParams(benchParams(query.get('bench'))) : query);
