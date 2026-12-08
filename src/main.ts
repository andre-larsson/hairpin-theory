// The page: puts the layers together and runs the frame loop. A bare address opens on the menu (src/ui/menu.ts),
// where the driver chooses the stage, the world, the car, the wing, the weather and the hour; an address that names
// any of them, or asks for the autopilot or a place, starts that run at once. Esc opens the menu at any time, and a
// choice made there is written into the address, so that it can be kept and sent. A rally (src/game/rally.ts) runs its
// stages one after the other, with a screen for each loop's tyres and spares, one for the service between the loops,
// and one for its result. After a stage, V shows it again from its record (src/game/replay.ts), and the best run's
// car drives beside the driver's as a ghost (src/game/ghost.ts).
//
//   ?rally=forest-hills  the rally: its first loop's tyres to choose. With ?at, each of its stages starts there
//
//   ?stage=1        the second stage (0 to 2); 3 and 4 are the courses under a dome, which hold Earth's air; 5 the
//                   mountain stage
//   ?world=moon     another world: earth, moon, mars, titan or lhs1140b (a super-Earth)
//   ?car=classic    the rear-wheel-drive car; front, the front-wheel-drive car; electric, the electric car (rally-car
//                   is the four-wheel-drive one). A car whose engine cannot run in the world's air is not driven there.
//   ?setup=earth    on another world, the car is as it is on Earth: its springs, its engine, its brakes
//   ?wing=0.6       the car has the rear wing, at that setting: 0 flat, 1 steepest (src/sim/vehicle.ts: withWing)
//   ?weather=rain   rain or fog, on Earth's open courses, or dust, a storm of it on the open courses of Mars;
//                   and ?hour=low or night, on the open courses of every world that turns under its star;
//                   each hour has its temperature (src/sim/environment.ts: notOffered)
//   ?track=gravel   a stage of the driver's own, on gravel, tarmac or snow (src/game/own.ts), with ?km=7.5 (1.5 to
//                   12), ?layout=3 (1 to 9999: each another road), and steps: ?corners (−2 fastest to 2 tightest),
//                   ?width (−1 to 1), ?hills (−1 to 1), ?crests (−1 to 1), ?extras (0 to 2), ?trees (0 forest to 2 open)
//   ?gravity=4.2    the world with another gravity, in m/s² (1 to 25), ?air=2 its air twice as dense (0 to 4), and
//                   ?temperature=250 its temperature by day, in K (50 to 400)
//   ?mass=1.2       the car 1.2 times as heavy (0.6 to 1.6), ?power=1.5 (0.5 to 2) and ?grip=0.85 (0.7 to 1.3) alike
//   ?auto=0.9       the autopilot drives, at that share of the reference speeds
//   ?gearbox=manual shift with E and Q
//   ?camera=cockpit start in the driver's seat, or bonnet, over the bonnet (C changes it)
//   ?look=90        look that many degrees to the right of straight ahead (180: behind), for a picture
//   ?at=1200        start 1200 m along the stage, to look at a place: no best time is kept
//   ?check          no picture: one whole race as fast as it goes, for tools/smoke.mjs (src/check.ts)
import { autoDrive, placeCar } from './sim/physics.ts';
import { COURSES, type Stage, type Surface } from './sim/stage.ts';
import { SPARE_MASS } from './sim/vehicle.ts';
import { generateStage, landStage } from './sim/world.ts';
import { createBestTimes, type Best, type Store } from './game/best.ts';
import { createGhosts, ghostAt, ghostClock, ghostOf, type Ghost } from './game/ghost.ts';
import { createRecording, createReplay, record, type Moment, type Recording, type Replay } from './game/replay.ts';
import {
  CHOICE_KEYS, aboutRun, buildRows, buildWhy, choiceOf, paramsOf, planetRows, planetWhy, rallyKeyOf, reasonsOf, resolve, rowsOf, sameChoice, stepRow, trackRows, trackWhy, tuneRows, tuneWhy,
  type Choice, type Row, type Run,
} from './game/choice.ts';
import { RESET_PENALTY, createRace, raceReset, raceShift, raceStep, type Race, type RaceEvent, type ResetReason } from './game/race.ts';
import {
  LATE_PER_MINUTE, MOST_SPARES, RALLIES, SPARE_TIME, courseOf, createRally, endStage, fitSpare, rallyStandings, rallyTime, rallyVehicle, repairsOf, serve, stagesOf, startLoop, startStage, type Rally,
} from './game/rally.ts';
import { createSound } from './audio/sound.ts';
import { createStepper } from './game/stepper.ts';
import { createKeys } from './input/keys.ts';
import { createLook } from './input/pointer.ts';
import { createPad, type Button, type PadLike } from './input/pad.ts';
import { AHEAD, CAMERAS, REPLAY_CAMERAS, easeLook, type Look } from './render/camera.ts';
import { createView, type View } from './render/view.ts';
import { heatWarning } from './ui/heat.ts';
import { createMenu, type Screen, type ScreenRow } from './ui/menu.ts';
import { createRaceReadout, formatDelta, formatGap, formatTime, ordinal, showEnvironment } from './ui/readout.ts';
import { gapAt } from './game/rivals.ts';
import { dayOf } from './game/daily.ts';

const RESET_TEXT: Record<ResetReason, string> = { driver: 'Back on the road', rolled: 'Rolled', 'off-road': 'Off the road' };
const KEYS = '↑ ↓ to pick a row, ← → to choose · Enter: {action} · Esc: {back} · on a gamepad, the d-pad, A and B';
const TYRES: readonly [Surface, string][] = [['gravel', 'Gravel'], ['tarmac', 'Tarmac'], ['snow', 'Snow']];
const SPARES = ['None', 'One', 'Two'];
/** How fast a replay can run, and how far the arrow keys jump in it, s. */
const REPLAY_SPEEDS = [0.25, 0.5, 1, 2, 4], REPLAY_JUMP = 10;
/** A ghost this near the car is not drawn: it would stand in the car, m. */
const GHOST_CLEAR = 4;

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

/** The screens that the menu's rows open, each on the row of its name: what the driver sets there, a line for each
 *  row, and the width of the rows' labels. The first item of such a row is the thing as it is; the second opens the
 *  screen. */
const OWN: Record<'track' | 'planet' | 'build' | 'setup', { rows(c: Choice): Row[]; why(c: Choice): string[]; about(r: Run): string; label: string; hint: string }> = {
  track: { rows: trackRows, why: trackWhy, about: r => `A stage of your own · ${aboutRun(r)}`, label: '6.4em', hint: 'A stage of your own: its surface, its length, its layout, its corners, its hills and its trees.' },
  planet: { rows: planetRows, why: planetWhy, about: r => `${r.home.name}, with a gravity, an air and a temperature of your own`, label: '7em', hint: 'The world with a gravity, an air and a temperature of your own.' },
  build: { rows: buildRows, why: buildWhy, about: r => `Build of the ${r.base.name.toLowerCase()} car`, label: '6.4em', hint: 'The car lighter or heavier, with more or less power and grip. The rivals drive the same build.' },
  setup: { rows: tuneRows, why: tuneWhy, about: r => `Setup of the ${r.base.name.toLowerCase()} car`, label: '7.4em', hint: 'The ride height, the springs, the brake balance, the differentials and the gearing. The rivals drive the car as built.' },
};
type Own = keyof typeof OWN;
const isOwn = (label: string | null | undefined): label is Own => !!label && label in OWN;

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
  // a place along the stage to start at, for the run that the address names: a run chosen in the menu starts at the start
  let at = Math.max(0, +(query.get('at') ?? 0) || 0);
  const readout = createRaceReadout(byId('race')), bests = createBestTimes(storage()), ghosts = createGhosts(storage()), panel = byId('panel'), menuEl = byId('menu');
  const showEnv = (r: Run): void => showEnvironment(byId('env'), placeOf(r), r.env);

  // the run: what was chosen, the stage on the world's land, and the race on it; and the rally, if one is driven
  let run: Run, stage: Stage, race: Race, best: Best | null = null, message = '', messageFor = 0, snap = true, paused = false;
  let rally: Rally | null = null;
  let camera = Math.max(0, CAMERAS.findIndex(c => c === query.get('camera')));
  // the record of the run, the best run's ghost, and the replay while one is shown
  let rec: Recording, ghost: Ghost | null = null, ghostOn = true, freshBest = false;
  let replay: Replay | null = null, moment: Moment | null = null, replayCamera = 0, replaySpeed = 2, replayPaused = false;
  const looks = createLook(byId('view'));
  const fixedLook = query.has('look') ? (+(query.get('look') ?? 0) || 0) * Math.PI / 180 : null;
  let look: Look = AHEAD;
  const say = (text: string, seconds: number): void => { message = text; messageFor = seconds; };
  const start = (): Race => {
    // the rivals drive the car without the driver's setup, and in a rally without the driver's tyres and spares
    const r = createRace(stage, rally ? rallyVehicle(rally, run.vehicle) : run.vehicle, run.env, { aids: true, auto: !manual }, run.rivalCar);
    if (rally?.phase === 'stage') startStage(rally, r);
    if (at) placeCar(r.car, Math.min(stage.startS + at, stage.finishS - 10), 0);
    return r;
  };
  // the sound: what the driver hears (src/audio/). It starts on the first key or click, as browsers ask, and it is
  // handed the race's events of each frame, which tick() gathers before it empties the list.
  const sound = createSound(), heard: RaceEvent[] = [];
  /** The sound is still while nothing moves: a hidden page, a pause, a screen, a replay that is stopped. One rule,
   *  so that coming back to the page does not start what was stopped. */
  const hush = (): void => sound.pause(document.hidden || paused || !!screen || (!!replay && replayPaused));
  const again = (): boolean => {
    race = start(); best = rally ? null : bests.get(run.key); message = ''; snap = true; paused = false; keys.release(); heard.length = 0; sound.reset();
    rec = createRecording(race.car); replay = null; moment = null; freshBest = false; looks.ahead();
    // the ghost is the best run's, for a run that can set a best time
    ghost = best && !at ? ghosts.get(run.key, best.time) : null;
    return true;
  };
  /** Keeps the ghost of the run that has just set the best time: at the line, and again with its run-off. */
  const keepGhost = (): void => { const g = ghostOf(rec); if (g) ghosts.put(run.key, g); };
  // The replay: the run shown again from its record, once it is over. Nothing of the race moves meanwhile.
  const showReplay = (): boolean => {
    if (race.phase !== 'done' || !rec.ticks) return false;
    replay = createReplay(rec); moment = replay.seek(replay.tick); replayPaused = false; replaySpeed = REPLAY_SPEEDS.indexOf(1); snap = true;
    looks.ahead(); sound.reset(); heard.length = 0;
    return true;
  };
  const leaveReplay = (): boolean => { replay = null; moment = null; snap = true; looks.ahead(); sound.reset(); hush(); heard.length = 0; return true; };
  const replayKey = (r: Replay, code: string): boolean => {
    if (code === 'KeyV' || code === 'Escape') return leaveReplay();
    if (code === 'Enter') { leaveReplay(); return rally ? onInRally() : again(); }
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
  const controls = (): string => skill ? 'the autopilot is driving'
    : `arrows or WASD to drive, Space for the handbrake, R to get back on the road, C for the camera, Z and X to look to the sides (both: behind) or drag the mouse${manual ? ', E and Q to shift' : ''}${rally ? ', F to fit a spare' : ', G for the ghost'}, P to pause, M for the sound, Esc for the menu; or a gamepad`;
  const showStatus = (): void => {
    const able = [...new Set(rowsOf(run.choice).find(r => r.label === 'car')!.items.filter(i => !i.off).map(i => i.name.toLowerCase()))];
    const refused = run.refused.size ? `An engine burns its fuel in the oxygen of the air, and the air ${run.world === run.home ? 'of ' + run.world.name : 'here'} has too little: only the ${able.join(' and the ')} car runs here. Under a dome every car runs. ` : '';
    const inRally = rally ? `${rally.def.name} · stage ${rally.times.length + 1} of ${stagesOf(rally)} · ${rally.spares === 1 ? 'one spare' : rally.spares ? rally.spares + ' spares' : 'no spare'} · ` : '';
    byId('status').textContent = refused + (run.unoffered ? run.unoffered + ' ' : '') + inRally + aboutRun(run) + ' · ' + controls();
  };
  /** Builds the run of a choice: its stage, the picture of it, what the panel says, and a race waiting to start. */
  const begin = (c: Choice): void => {
    run = resolve(c);
    stage = generateStage(run.def, run.world.land);
    view.show(stage, run.vehicle, run.world, run.env);
    showEnv(run);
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

  // The screens, shown in the panel in place of the race's numbers: the menu, which holds a choice of its own until
  // Drive; a rally's tyres for a loop, its service, and its result. Esc from the menu goes back to where it was opened
  // from, the race as it was (paused) or a rally's screen; Esc from a rally's screen opens the menu. While one is open
  // nothing moves.
  type Kind = 'menu' | Own | 'tyres' | 'service' | 'result';
  let screen: Kind | null = null, back: Kind | null = null, draft: Choice = choiceOf(query), focus = 0;
  let tyres: Surface = 'gravel', spares = 1, repairs = new Set<string>();
  const loopCourses = (r: Rally): string[] => r.def.loops[r.loop]!.map(id => { const d = landStage(COURSES.find(x => x.id === id)!, run.world.land); return `${d.name} · ${d.km} km of ${d.label.toLowerCase()}`; });
  const soFar = (r: Rally): string[] => {
    if (!r.times.length) return [];
    const st = rallyStandings(r), i = st.findIndex(s => s.you);
    return [`After ${r.times.length} of ${stagesOf(r)} stages · ${formatTime(rallyTime(r))}${r.late ? ` (${r.late} s of it for lateness)` : ''} · ${ordinal(i + 1)} of ${st.length}`];
  };
  /** The rally's standings, a line for each: "2 · M. VIRTASALO · 10:02.3 · +4.1" (a minute or more behind,
   *  "+01:12.0"), "out" for one who retired. */
  const standingLines = (r: Rally): string[] => {
    const st = rallyStandings(r), first = st[0]!.time, behind = (t: number): string => t < 59.95 ? formatDelta(t) : '+' + formatTime(t);
    return st.map((s, i) => Number.isFinite(s.time) ? `${i + 1} · ${s.name} · ${formatTime(s.time)}${i ? ' · ' + behind(s.time - first) : ''}` : `– · ${s.name} · out`);
  };
  /** What each screen shows, and what each of its items does. */
  const build = (): { screen: Screen; pick: (row: number, item: number) => void; act: () => void } => {
    const hint = (action: string, backTo: string): string => KEYS.replace('{action}', action).replace('{back}', backTo);
    if (screen === 'menu') {
      // the stage row offers the stage of the day: today's, in UTC, so that everyone has the same
      const rows = rowsOf(draft, dayOf(new Date())), r = resolve(draft), focused = rows[focus], x = RALLIES.find(y => y.id === draft.rally);
      const b = bests.get(x ? rallyKeyOf(draft) : r.key);
      const about = (x ? `${x.name} · ${x.loops.map(l => l.length).join(' and ')} stages in ${x.loops.length} loops, with ${x.service} min of service between them` : aboutRun(r))
        + ' · ' + (b ? `best ${formatTime(b.time)} with this car` : 'no best time yet with this car');
      return {
        screen: { rows, focus, about, lines: [], why: !focused ? '' : isOwn(focused.label) ? OWN[focused.label].hint + ' \u2192 opens its screen.' : reasonsOf(focused).join(' '), action: 'Drive', keys: hint('drive', 'go back') },
        // the rows of the driver's own things (OWN): the second item makes its choice and opens its screen, which
        // works on the menu's choice
        pick: (row, item) => { const label = rows[row]!.label; draft = rows[row]!.items[item]!.choice; if (isOwn(label) && item === 1) { screen = label; focus = 0; } },
        act: () => drive(),
      };
    }
    if (isOwn(screen)) {
      const own = OWN[screen], rows = own.rows(draft), focused = rows[focus];
      return {
        screen: { rows, focus, about: own.about(resolve(draft)), lines: [], why: [...(focused ? reasonsOf(focused) : []), own.why(draft)[focus] ?? ''].join(' '), label: own.label, action: 'Done', keys: hint('back to the menu', 'back to the menu') },
        pick: (row, item) => { draft = rows[row]!.items[item]!.choice; },
        act: () => toMenu(),
      };
    }
    const r = rally!;
    if (screen === 'tyres') {
      const rows: ScreenRow[] = [
        { label: 'tyres', items: TYRES.map(([s, name]) => ({ name, current: s === tyres, off: '' })) },
        { label: 'spares', items: SPARES.map((name, n) => ({ name, current: n === spares, off: '' })) },
      ];
      return {
        screen: {
          rows, focus, about: `${r.def.name} · loop ${r.loop + 1} of ${r.def.loops.length}`, lines: [...loopCourses(r), ...soFar(r)],
          why: focus === 0 ? 'Tyres made for another surface than the road grip it less by a tenth, and warm as their own compound does.'
            : `A spare weighs ${SPARE_MASS} kg. On a stage, with the car standing, F fits it in place of a flat tyre: ${SPARE_TIME / 60} minutes on the clock.`,
          action: `Start loop ${r.loop + 1}`, keys: hint(`start loop ${r.loop + 1}`, 'the menu'),
        },
        pick: (row, item) => { if (row === 0) tyres = TYRES[item]![0]; else spares = Math.min(MOST_SPARES, item); },
        act: () => { startLoop(r, tyres, spares); close(); beginRallyStage(); },
      };
    }
    if (screen === 'service') {
      const all = repairsOf(r.carried!, run.vehicle), used = all.filter(x => repairs.has(x.id)).reduce((m, x) => m + x.minutes, 0), over = Math.ceil(Math.max(0, used - r.def.service));
      return {
        screen: {
          rows: all.map(x => ({ label: x.name, items: [{ name: 'Leave', current: !repairs.has(x.id), off: '' }, { name: `Repair · ${x.minutes} min`, current: repairs.has(x.id), off: '' }] })),
          focus, about: `Service · ${used} of ${r.def.service} min`, lines: [...(all.length ? [] : ['Nothing to repair.']), ...soFar(r)],
          why: over ? `${over} min past the budget: +${over * LATE_PER_MINUTE} s` : `Past the budget, ${LATE_PER_MINUTE} s for each minute or part of one.`,
          action: 'Done', keys: hint('done', 'the menu'), label: '11em',
        },
        pick: (row, item) => { const id = all[row]!.id; if (item) repairs.add(id); else repairs.delete(id); },
        act: () => { serve(r, [...repairs], run.vehicle); tyres = r.tyres; open('tyres'); },
      };
    }
    // the result
    return {
      screen: {
        rows: [], focus: 0, about: `${r.def.name} · ${formatTime(rallyTime(r))} · ${ordinal(rallyStandings(r).findIndex(x => x.you) + 1)} of ${rallyStandings(r).length}`,
        lines: [...r.times.map(t => `${COURSES.find(c => c.id === t.course)!.name} · ${formatTime(t.time)}${t.penalty ? ` (+${t.penalty} s)` : ''}`), ...(r.late ? [`Lateness at service · +${r.late} s`] : []), ...standingLines(r)],
        why: resultNote, action: 'Back to the menu', keys: hint('the menu', 'the menu'),
      },
      pick: () => {}, act: () => { rally = null; open('menu'); },
    };
  };
  let resultNote = '';
  const show = (): void => {
    const b = build();
    menu.show(b.screen);
    if (screen === 'menu' || isOwn(screen)) showEnv(resolve(draft));
  };
  const open = (kind: Kind): void => {
    pause(true);
    if (kind === 'menu') draft = run.choice;
    screen = kind; focus = 0;
    panel.classList.add('menu'); menuEl.hidden = false;
    keys.release(); hush();
    show();
  };
  const close = (): void => {
    screen = null; back = null;
    panel.classList.remove('menu'); menuEl.hidden = true;
    keys.release(); hush();
    showEnv(run);
  };
  /** From a screen of the driver's own things back to the menu, on its row, with the choice as the screen left it. */
  const toMenu = (): void => { const from = screen; screen = 'menu'; focus = Math.max(0, rowsOf(draft).findIndex(r => r.label === from)); show(); };
  const menu = createMenu(menuEl, { pick: (row, item) => { focus = row; build().pick(row, item); show(); }, act: () => build().act() });

  /** Drives what the menu holds: one stage, or a rally from its start; the address then names it. A run that the
   *  address names keeps its place along the stage (?at); one chosen in the menu starts at the start. */
  const drive = (fromAddress = false): void => {
    const x = RALLIES.find(y => y.id === draft.rally), c = x ? { ...draft, stage: COURSES.findIndex(s => s.id === x.loops[0]![0]) } : draft;
    close();
    if (!fromAddress) at = 0;
    if (x) {
      // a rally starts with its first loop's tyres: those for the first course on the world's land
      rally = null;
      begin(c);
      rally = createRally(x, landStage(run.def, run.world.land).surface);
      tyres = rally.tyres; spares = 1;
      open('tyres');
    } else if (!rally && sameChoice(c, run.choice)) again();
    else { rally = null; begin(c); }
    const q = new URLSearchParams(location.search);
    for (const k of [...CHOICE_KEYS, 'at', 'check']) q.delete(k);
    for (const [k, v] of paramsOf(x ? { ...c, stage: 0 } : c)) q.set(k, v);
    const text = q.toString();
    history.replaceState(null, '', text ? '?' + text : location.pathname);
  };
  const beginRallyStage = (): void => begin({ ...run.choice, stage: COURSES.indexOf(courseOf(rally!)) });
  /** After a rally's stage: the next stage, the service or the result. */
  const onInRally = (): boolean => {
    const r = rally!;
    endStage(r, race);
    if (r.phase === 'stage') beginRallyStage();
    else if (r.phase === 'service') { repairs = new Set(); open('service'); }
    else {
      const total = rallyTime(r), key = rallyKeyOf(run.choice), was = bests.get(key);
      const fresh = !skill && !at && bests.offer(key, { time: total, penalty: r.late + r.times.reduce((p, t) => p + t.penalty, 0), splits: [], standings: [] });
      resultNote = fresh ? (was ? `A new best · ${formatDelta(total - was.time)}` : 'A first best time') : was ? `Best ${formatTime(was.time)} · ${formatDelta(total - was.time)}` : '';
      open('result');
    }
    return true;
  };
  const screenKey = (code: string): boolean => {
    const b = build(), rows = b.screen.rows, left = code === 'ArrowLeft' || code === 'KeyA';
    if (code === 'ArrowUp' || code === 'KeyW') { if (rows.length) focus = (focus + rows.length - 1) % rows.length; }
    else if (code === 'ArrowDown' || code === 'KeyS') { if (rows.length) focus = (focus + 1) % rows.length; }
    else if (left || code === 'ArrowRight' || code === 'KeyD') {
      // on a row of the driver's own things, → on what is the driver's own opens its screen again
      const row = rows[focus], again = screen === 'menu' && !left && row && isOwn(row.label) && row.items[1]?.current;
      const i = again ? 1 : row ? stepRow(row.items, left ? -1 : 1) : -1;
      if (i >= 0) b.pick(focus, i);
    }
    else if (code === 'Enter') { b.act(); return true; }
    else if (code === 'Escape') {
      if (isOwn(screen)) toMenu();
      else if (screen === 'menu') { const to = back; if (to) { back = null; open(to); } else close(); }
      else { const from = screen; open('menu'); back = from; }
      return true;
    }
    else return false;
    show();
    return true;
  };

  const press = (code: string): boolean => {
    sound.start();
    if (code === 'KeyM') { sound.mute(!sound.muted); return true; }
    if (screen) return screenKey(code);
    if (replay) return replayKey(replay, code);
    if (code === 'Escape') { open('menu'); return true; }
    if (code === 'KeyP') return pause(!paused);
    if (code === 'KeyC') { camera = (camera + 1) % CAMERAS.length; snap = true; looks.ahead(); return true; }
    if (code === 'KeyV') return showReplay();
    if (code === 'KeyG' && !rally) { ghostOn = !ghostOn; say(!ghostOn ? 'Ghost off' : ghost ? 'Ghost on' : 'Ghost on · there is none until a best time is set here', 1.8); return true; }
    // in a rally a stage is driven once: Enter after it goes on, and does not start it again
    if (code === 'Enter' && race.phase === 'done') return rally ? onInRally() : again();
    if (code === 'Enter' && paused && !rally) return again();
    if (paused) return code === 'KeyR' || code === 'KeyE' || code === 'KeyQ' || code === 'KeyF';      // nothing moves while it is paused
    if (code === 'KeyR') return raceReset(race);
    if (code === 'KeyE' || code === 'KeyQ') return raceShift(race, code === 'KeyE' ? 1 : -1);
    if (code === 'KeyF' && rally) {
      const flat = race.car.parts.flat.some(f => f > 0);
      if (fitSpare(rally, race)) { say(`Spare fitted · +${SPARE_TIME / 60} min`, 2.5); showStatus(); }
      else say(!rally.spares ? 'No spare' : !flat ? 'No flat tyre' : race.phase === 'run' || race.phase === 'countdown' ? 'Stop to fit the spare' : 'The stage is over', 1.5);
      return true;
    }
    return false;
  };
  const keys = createKeys(press);
  // the gamepad's buttons, as the keys they stand for: on a screen the d-pad, A and B (and Start goes back); driving, A
  // is the handbrake, X fits a spare in a rally, and B opens the menu from a pause or after the finish
  const onScreen = (code: string) => (): string => screen || replay ? code : '';
  const pad = createPad(), PAD_KEYS: Partial<Record<Button, () => string>> = {
    rb: () => screen ? '' : 'KeyE', lb: () => screen ? '' : 'KeyQ', y: () => screen ? '' : 'KeyC', x: () => screen ? '' : replay || race.phase === 'done' ? 'KeyV' : 'KeyF',
    back: () => screen ? '' : paused ? 'Enter' : 'KeyR',
    start: () => screen ? 'Escape' : replay ? 'Space' : race.phase === 'done' ? 'Enter' : 'KeyP',
    // on a screen and in a replay, the d-pad is the arrows; in a replay A stops it and lets it go on
    a: () => screen ? 'Enter' : replay ? 'Space' : '', up: onScreen('ArrowUp'), down: onScreen('ArrowDown'), left: onScreen('ArrowLeft'), right: onScreen('ArrowRight'),
    b: () => screen || replay || paused || race.phase === 'done' ? 'Escape' : '',
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  window.addEventListener('blur', () => pause(true));
  // a hidden page is silent, even after the finish, where the race does not pause
  document.addEventListener('visibilitychange', hush);
  window.addEventListener('pointerdown', () => sound.start());

  // a bare address opens on the menu; one that names a rally opens on its first loop's tyres; one that names a run,
  // the autopilot or a place starts it
  begin({ ...draft, rally: '' });
  if (draft.rally) drive(true);
  else if (![...CHOICE_KEYS, 'auto', 'at'].some(k => query.has(k))) open('menu');

  // One tick of the fixed step: the same raceStep that the tests run. A gamepad that is touched drives; else the keys do.
  let padInput: ReturnType<typeof pad.poll>['input'] = null;
  const tick = (dt: number): void => {
    const over = race.phase === 'done';
    raceStep(race, skill && race.phase === 'run' ? autoDrive(race.car, race.pace, skill) : padInput ?? keys.read(), dt);
    if (!over) record(rec, race);      // to the result: the parked car after it is not kept
    for (const e of race.events) {
      if (e.type === 'go') say('Go', 0.9);
      else if (e.type === 'reset') { say(`${RESET_TEXT[e.why]} · +${RESET_PENALTY} s`, 2.2); snap = true; }
      else if (e.type === 'split') say(`Split ${e.index} · ${formatTime(e.time)}` + (best?.splits[e.index - 1] === undefined ? '' : ` ${formatDelta(e.time - best.splits[e.index - 1]!)}`) + ` · ${formatGap(gapAt(race.rivals, e.index, e.time))}`, 3);
      else if (e.type === 'finish') {
        const fresh = !skill && !at && !rally && bests.offer(run.key, race.result!), than = best ? ` · ${formatDelta(e.time - best.time)}` : '';
        say(fresh ? (best ? 'Finish · a new best' + than : 'Finish · a first best time') : 'Finish' + than, 3);
        if (fresh) { freshBest = true; keepGhost(); }
      }
      else if (e.type === 'done') {
        const r = rally, last = r && r.leg + 1 >= r.def.loops[r.loop]!.length;
        say((!r ? 'Enter: drive it again' : !last ? 'Enter: the next stage' : r.loop + 1 < r.def.loops.length ? 'Enter: to service' : 'Enter: the result') + ' · V: see it again' + (r ? '' : ' · Esc: the menu'), 1e9);
        if (freshBest) keepGhost();
      }
    }
    heard.push(...race.events);
    race.events.length = 0;
    if (messageFor > 0 && (messageFor -= dt) <= 0) message = '';
  };
  const stepper = createStepper();
  let seconds = 0, last = 0, running = false;
  const ghostPlace: Parameters<typeof ghostAt>[2] = { pos: [0, 0, 0], q: [0, 0, 0, 1] };
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min(0.1, (now - last) / 1000 || 0), still = paused || !!screen;
    last = now;
    // the gamepad is read every frame, paused or not, so that Start can go on
    const polled = pad.poll((navigator.getGamepads?.() ?? []) as readonly (PadLike | null)[]);
    padInput = polled.input;
    for (const b of polled.pressed) { const code = PAD_KEYS[b]?.(); if (code) press(code); }
    // where the driver looks: a look that the mouse left stays while nothing is driven
    look = easeLook(look, looks.read(!screen && keys.held('KeyZ'), !screen && keys.held('KeyX'), screen ? null : polled.look ?? fixedLook, paused || !!replay || race.phase === 'done'), frameSeconds);
    let ticks = 0;
    if (replay) {
      // the replay goes on by the record's own clock, at the speed chosen, and stops at its end
      const r = replay, speed = REPLAY_SPEEDS[replaySpeed]!, by = replayPaused || screen ? 0 : frameSeconds * speed;
      if (by) { moment = r.play(by); seconds += by; if (r.tick >= r.last) { replayPaused = true; hush(); } }
      const m = moment!, car = r.car, name = REPLAY_CAMERAS[replayCamera]!;
      // what happened is heard at the run's own speed only: a call at four times it would be late before it was said
      sound.update(car, run.env, by, speed === 1 ? m.events : []);
      view.draw({ car, dt: by, time: seconds, camera: name, look, ghost: null, brake: car.brake > 0.05 || car.hold, snap: snap || m.snap });
      m.events = []; m.snap = false;
      if (!screen) readout.replay(m, car, `Replay · ${name} · ${speed}×${replayPaused ? (r.tick >= r.last ? ' · the end' : ' · stopped') : ''} · Space: stop and go · ← →: ${REPLAY_JUMP} s · ↑ ↓: speed · C: camera · Enter: ${rally ? 'go on' : 'drive it again'} · V: back`);
    } else {
      ticks = still ? 0 : stepper.advance(frameSeconds, dt => { seconds += dt; tick(dt); });
      const car = race.car;
      sound.update(car, run.env, still ? 0 : frameSeconds, heard);
      // the best run's car, where it was at this moment of the clock, unless it would stand in the driver's own
      const shown = ghost && ghostOn && ghostAt(ghost, ghostClock(race), ghostPlace) && Math.hypot(ghostPlace.pos[0] - car.pos[0], ghostPlace.pos[1] - car.pos[1], ghostPlace.pos[2] - car.pos[2]) > GHOST_CLEAR;
      view.draw({ car, dt: still ? 0 : frameSeconds, time: seconds, camera: CAMERAS[camera]!, look, ghost: shown ? ghostPlace : null, brake: car.brake > 0.05 || car.hold, snap });
      if (!screen) readout.show(race, paused ? (rally ? 'Paused · P to go on · Esc for the menu' : 'Paused · P to go on · Enter to start again · Esc for the menu')
        : message || (race.wrongWay ? 'Wrong way' : race.stuck ? 'R: back on the road' : heatWarning(race.car)), best);
    }
    heard.length = 0;
    snap = false;
    // tools/smoke.mjs waits for this: the first frame drawn, and with no screen open, the first tick
    if (!running && (ticks > 0 || screen)) { running = true; document.documentElement.dataset.state = 'running'; }
  };
  window.addEventListener('resize', () => view.resize());
  view.resize();
  // for tools/smoke.mjs: that a stage that is replaced frees what it held on the graphics card, and the car, to break
  // its parts as a hit would and see that a rally carries them and its service repairs them
  Object.assign(window, { hairpin: { memory: () => view.memory(), car: () => race.car, replay: () => replay && { tick: replay.tick, last: replay.last, stopped: replayPaused }, ghost: () => !!ghost } });
  requestAnimationFrame(frame);
}

const query = new URLSearchParams(location.search);
if (query.has('check')) void import('./check.ts').then(m => m.check());
else boot(query);
