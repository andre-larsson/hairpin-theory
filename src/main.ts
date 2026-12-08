// The page: puts the layers together and runs the frame loop. A bare address opens on the menu (src/ui/menu.ts),
// where the driver chooses the stage, the world, the car, the wing, the weather and the hour; an address that names
// any of them, or asks for the autopilot or a place, starts that run at once. Esc opens the menu at any time, and a
// choice made there is written into the address, so that it can be kept and sent.
//
//   ?stage=1        the second stage (0 to 2); 3 and 4 are the courses under a dome, which hold Earth's air; 5 the
//                   mountain stage
//   ?world=moon     another world: earth, moon, mars, titan or lhs1140b (a super-Earth)
//   ?car=classic    the rear-wheel-drive car; front, the front-wheel-drive car; electric, the electric car (rally-car
//                   is the four-wheel-drive one). A car whose engine cannot run in the world's air is not driven there.
//   ?setup=earth    on another world, the car is as it is on Earth: its springs, its engine, its brakes
//   ?wing=0.6       the car has the rear wing, at that setting: 0 flat, 1 steepest (src/sim/vehicle.ts: withWing)
//   ?weather=rain   rain or fog, and ?hour=low or night: on Earth's open courses (src/sim/environment.ts: notOffered)
//   ?auto=0.9       the autopilot drives, at that share of the reference speeds
//   ?gearbox=manual shift with E and Q
//   ?camera=bonnet  start with the bonnet camera (C changes it)
//   ?at=1200        start 1200 m along the stage, to look at a place: no best time is kept
//   ?check          no picture: one whole race as fast as it goes, for tools/smoke.mjs (src/check.ts)
import type { Environment } from './sim/environment.ts';
import { autoDrive, placeCar } from './sim/physics.ts';
import type { Stage } from './sim/stage.ts';
import { generateStage } from './sim/world.ts';
import { createBestTimes, type Best, type Store } from './game/best.ts';
import { CHOICE_KEYS, aboutRun, choiceOf, paramsOf, resolve, rowsOf, sameChoice, stepRow, type Choice, type Run } from './game/choice.ts';
import { RESET_PENALTY, createRace, raceReset, raceShift, raceStep, type Race, type RaceEvent, type ResetReason } from './game/race.ts';
import { createSound } from './audio/sound.ts';
import { createStepper } from './game/stepper.ts';
import { createKeys } from './input/keys.ts';
import { createPad, type Button, type PadLike } from './input/pad.ts';
import { CAMERAS } from './render/camera.ts';
import { createView, type View } from './render/view.ts';
import { heatWarning } from './ui/heat.ts';
import { createMenu } from './ui/menu.ts';
import { createRaceReadout, formatDelta, formatTime, showEnvironment } from './ui/readout.ts';

const RESET_TEXT: Record<ResetReason, string> = { driver: 'Back on the road', rolled: 'Rolled', 'off-road': 'Off the road' };

/** The browser's storage, if the page may use it. */
function storage(): Store | null {
  try { return window.localStorage; } catch { return null; }
}

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html has no #${id}`);
  return el;
}

/** The world as the panel names it: under a dome, that it is. */
const placeOf = (r: Run): string => r.world.name + (r.def.dome ? ' · under a dome' : '');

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
  const readout = createRaceReadout(byId('race')), bests = createBestTimes(storage()), panel = byId('panel'), menuEl = byId('menu');
  const showEnv = (r: Run): void => showEnvironment(byId('env'), placeOf(r), r.env);

  // the run: what was chosen, the stage on the world's land, and the race on it
  let run: Run, stage: Stage, race: Race, best: Best | null = null, message = '', messageFor = 0, snap = true, paused = false;
  let camera = Math.max(0, CAMERAS.findIndex(c => c === query.get('camera')));
  const say = (text: string, seconds: number): void => { message = text; messageFor = seconds; };
  const start = (): Race => { const r = createRace(stage, run.vehicle, run.env, { aids: true, auto: !manual }); if (at) placeCar(r.car, Math.min(stage.startS + at, stage.finishS - 10), 0); return r; };
  // the sound: what the driver hears (src/audio/). It starts on the first key or click, as browsers ask, and it is
  // handed the race's events of each frame, which tick() gathers before it empties the list.
  const sound = createSound(), heard: RaceEvent[] = [];
  const again = (): boolean => { race = start(); best = bests.get(run.key); message = ''; snap = true; paused = false; keys.release(); heard.length = 0; sound.reset(); return true; };
  /** Builds the run of a choice: its stage, the picture of it, what the panel says, and a race waiting to start. */
  const begin = (c: Choice): void => {
    run = resolve(c);
    stage = generateStage(run.def, run.world.land);
    view.show(stage, run.vehicle, run.world.id, run.env);
    showEnv(run);
    const able = [...new Set(rowsOf(c).find(r => r.label === 'car')!.items.filter(i => !i.off).map(i => i.name.toLowerCase()))];
    const refused = run.refused.size ? `An engine burns its fuel in the oxygen of the air, and the air of ${run.world.name} has too little: only the ${able.join(' and the ')} car runs here. Under a dome every car runs. ` : '';
    byId('status').textContent = refused + (run.unoffered ? run.unoffered + ' ' : '') + aboutRun(run) + ' · ' + (skill ? 'the autopilot is driving'
      : `arrows or WASD to drive, Space for the handbrake, R to get back on the road, C for the camera${manual ? ', E and Q to shift' : ''}, P to pause, M for the sound, Esc for the menu; or a gamepad`);
    again();
  };

  // A race pauses before GO and while it runs; the clock, the car and the countdown stop, and the picture holds.
  // Keys that were held when it paused count as let go when it goes on.
  const pause = (on: boolean): boolean => {
    if (on === paused || (on && race.phase !== 'countdown' && race.phase !== 'run')) return false;
    paused = on;
    sound.pause(on || menuOpen);
    if (!on) keys.release();
    return true;
  };

  // The menu. It holds a choice of its own until Drive: Esc goes back to the run as it was, paused. While it is open
  // nothing moves.
  let menuOpen = false, draft: Choice = choiceOf(query), focus = 0;
  const showMenu = (): void => {
    const r = resolve(draft), b = bests.get(r.key);
    menu.show({ rows: rowsOf(draft), focus, about: aboutRun(r) + ' · ' + (b ? `best ${formatTime(b.time)} with this car` : 'no best time yet with this car') });
    showEnv(r);
  };
  const openMenu = (on: boolean): boolean => {
    if (on === menuOpen) return false;
    if (on) { pause(true); draft = run.choice; focus = 0; }
    menuOpen = on; panel.classList.toggle('menu', on); menuEl.hidden = !on;
    keys.release(); sound.pause(on || paused);
    if (on) showMenu(); else showEnv(run);
    return true;
  };
  /** Drives what the menu holds: the same run again, or a new one, whose choice the address then names. */
  const drive = (): boolean => {
    const c = draft;
    openMenu(false);
    if (sameChoice(c, run.choice)) return again();
    at = 0;
    begin(c);
    const q = new URLSearchParams(location.search);
    for (const k of [...CHOICE_KEYS, 'at', 'check']) q.delete(k);
    for (const [k, v] of paramsOf(c)) q.set(k, v);
    const text = q.toString();
    history.replaceState(null, '', text ? '?' + text : location.pathname);
    return true;
  };
  const menu = createMenu(menuEl, { pick: (c, row) => { draft = c; focus = row; showMenu(); }, drive });
  const menuKey = (code: string): boolean => {
    const rows = rowsOf(draft), left = code === 'ArrowLeft' || code === 'KeyA';
    if (code === 'ArrowUp' || code === 'KeyW') focus = (focus + rows.length - 1) % rows.length;
    else if (code === 'ArrowDown' || code === 'KeyS') focus = (focus + 1) % rows.length;
    else if (left || code === 'ArrowRight' || code === 'KeyD') { const item = stepRow(rows[focus]!, left ? -1 : 1); if (item) draft = item.choice; }
    else if (code === 'Enter') return drive();
    else if (code === 'Escape') return openMenu(false);
    else return false;
    showMenu();
    return true;
  };

  const press = (code: string): boolean => {
    sound.start();
    if (code === 'KeyM') { sound.mute(!sound.muted); return true; }
    if (menuOpen) return menuKey(code);
    if (code === 'Escape') return openMenu(true);
    if (code === 'KeyP') return pause(!paused);
    if (code === 'KeyC') { camera = (camera + 1) % CAMERAS.length; snap = true; return true; }
    if (code === 'Enter' && (paused || race.phase === 'done')) return again();
    if (paused) return code === 'KeyR' || code === 'KeyE' || code === 'KeyQ';      // nothing moves while it is paused
    if (code === 'KeyR') return raceReset(race);
    if (code === 'KeyE' || code === 'KeyQ') return raceShift(race, code === 'KeyE' ? 1 : -1);
    return false;
  };
  const keys = createKeys(press);
  // the gamepad's buttons, as the keys they stand for: in the menu the d-pad, A and B (and Start goes back); driving, A
  // is the handbrake, and B opens the menu from a pause or after the finish
  const inMenu = (code: string) => (): string => menuOpen ? code : '';
  const pad = createPad(), PAD_KEYS: Partial<Record<Button, () => string>> = {
    rb: () => menuOpen ? '' : 'KeyE', lb: () => menuOpen ? '' : 'KeyQ', y: () => menuOpen ? '' : 'KeyC',
    back: () => menuOpen ? '' : paused ? 'Enter' : 'KeyR',
    start: () => menuOpen ? 'Escape' : race.phase === 'done' ? 'Enter' : 'KeyP',
    a: inMenu('Enter'), up: inMenu('ArrowUp'), down: inMenu('ArrowDown'), left: inMenu('ArrowLeft'), right: inMenu('ArrowRight'),
    b: () => menuOpen || paused || race.phase === 'done' ? 'Escape' : '',
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  window.addEventListener('blur', () => pause(true));
  // a hidden page is silent, even after the finish, where the race does not pause
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden || paused || menuOpen));
  window.addEventListener('pointerdown', () => sound.start());

  begin(draft);
  // a bare address opens on the menu; one that names a run, the autopilot or a place starts it
  if (![...CHOICE_KEYS, 'auto', 'at'].some(k => query.has(k))) openMenu(true);

  // One tick of the fixed step: the same raceStep that the tests run. A gamepad that is touched drives; else the keys do.
  let padInput: ReturnType<typeof pad.poll>['input'] = null;
  const tick = (dt: number): void => {
    raceStep(race, skill && race.phase === 'run' ? autoDrive(race.car, race.pace, skill) : padInput ?? keys.read(), dt);
    for (const e of race.events) {
      if (e.type === 'go') say('Go', 0.9);
      else if (e.type === 'reset') { say(`${RESET_TEXT[e.why]} · +${RESET_PENALTY} s`, 2.2); snap = true; }
      else if (e.type === 'split') say(`Split ${e.index} · ${formatTime(e.time)}` + (best?.splits[e.index - 1] === undefined ? '' : ` · ${formatDelta(e.time - best.splits[e.index - 1]!)}`), 2.5);
      else if (e.type === 'finish') {
        const fresh = !skill && !at && bests.offer(run.key, race.result!), than = best ? ` · ${formatDelta(e.time - best.time)}` : '';
        say(fresh ? (best ? 'Finish · a new best' + than : 'Finish · a first best time') : 'Finish' + than, 3);
      }
      else if (e.type === 'done') say('Enter: drive it again · Esc: the menu', 1e9);
    }
    heard.push(...race.events);
    race.events.length = 0;
    if (messageFor > 0 && (messageFor -= dt) <= 0) message = '';
  };
  const stepper = createStepper();
  let seconds = 0, last = 0, running = false;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min(0.1, (now - last) / 1000 || 0), still = paused || menuOpen;
    last = now;
    // the gamepad is read every frame, paused or not, so that Start can go on
    const polled = pad.poll((navigator.getGamepads?.() ?? []) as readonly (PadLike | null)[]);
    padInput = polled.input;
    for (const b of polled.pressed) { const code = PAD_KEYS[b]?.(); if (code) press(code); }
    const ticks = still ? 0 : stepper.advance(frameSeconds, dt => { seconds += dt; tick(dt); });
    const car = race.car, env: Environment = run.env;
    sound.update(car, env, still ? 0 : frameSeconds, heard);
    heard.length = 0;
    view.draw({ car, dt: still ? 0 : frameSeconds, time: seconds, camera: CAMERAS[camera]!, brake: car.brake > 0.05 || car.hold, snap });
    snap = false;
    if (!menuOpen) readout.show(race, paused ? 'Paused · P to go on · Enter to start again · Esc for the menu'
      : message || (race.wrongWay ? 'Wrong way' : race.stuck ? 'R: back on the road' : heatWarning(race.car)), best);
    // tools/smoke.mjs waits for this: the first frame drawn, and with the menu shut, the first tick
    if (!running && (ticks > 0 || menuOpen)) { running = true; document.documentElement.dataset.state = 'running'; }
  };
  window.addEventListener('resize', () => view.resize());
  view.resize();
  // for tools/smoke.mjs: that a stage that is replaced frees what it held on the graphics card
  Object.assign(window, { hairpin: { memory: () => view.memory() } });
  requestAnimationFrame(frame);
}

const query = new URLSearchParams(location.search);
if (query.has('check')) void import('./check.ts').then(m => m.check());
else boot(query);
