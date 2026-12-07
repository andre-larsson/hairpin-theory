// The page: puts the layers together and runs the frame loop.
//
//   ?stage=1        the second stage (0 to 2); 3 and 4 are the courses under a dome, which hold Earth's air; 5 the
//                   mountain stage
//   ?world=moon     another world: earth, moon, mars or titan
//   ?car=classic    the rear-wheel-drive car; front, the front-wheel-drive car; electric, the electric car (rally-car
//                   is the four-wheel-drive one). A car whose engine cannot run in the world's air is not driven there.
//   ?setup=earth    on another world, the car is as it is on Earth: its springs, its engine, its brakes
//   ?auto=0.9       the autopilot drives, at that share of the reference speeds
//   ?gearbox=manual shift with E and Q
//   ?camera=bonnet  start with the bonnet camera (C changes it)
//   ?check          no picture: one whole race as fast as it goes, for tools/smoke.mjs (src/check.ts)
import { EARTH, WORLDS, underDome } from './sim/environment.ts';
import { autoDrive, engineRuns } from './sim/physics.ts';
import { COURSES, DOME_STAGES, MOUNTAIN_STAGES, STAGES } from './sim/stage.ts';
import { clamp } from './sim/util.ts';
import { VEHICLES, setUpFor, type Vehicle } from './sim/vehicle.ts';
import { generateStage } from './sim/world.ts';
import { bestKey, createBestTimes, type Store } from './game/best.ts';
import { RESET_PENALTY, createRace, raceReset, raceShift, raceStep, type Race, type RaceEvent, type ResetReason } from './game/race.ts';
import { createSound } from './audio/sound.ts';
import { createStepper } from './game/stepper.ts';
import { createKeys } from './input/keys.ts';
import { createPad, type Button, type PadLike } from './input/pad.ts';
import { CAMERAS } from './render/camera.ts';
import { createView, type View } from './render/view.ts';
import { heatWarning } from './ui/heat.ts';
import { createRaceReadout, formatDelta, formatTime, showChoices, showEnvironment } from './ui/readout.ts';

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

function boot(query: URLSearchParams): void {
  const world = WORLDS.find(w => w.id === query.get('world')) ?? EARTH;
  const def = COURSES[clamp(Math.round(+(query.get('stage') ?? 0)) || 0, 0, COURSES.length - 1)]!;
  // under a dome, the world's gravity and the dome's air
  const env = def.dome ? underDome(world) : world;
  // a car for another world is set up for its gravity, unless the address keeps it as it is on Earth
  const setUp = (v: Vehicle): Vehicle => query.get('setup') === 'earth' ? v : setUpFor(v, env.gravity);
  const runs = (v: Vehicle): boolean => engineRuns(setUp(v), env);
  // a car whose engine cannot burn its fuel in this air is not driven here: the first car that can is
  const asked = VEHICLES.find(v => v.id === query.get('car')) ?? VEHICLES[0]!, base = runs(asked) ? asked : VEHICLES.find(runs)!;
  const vehicle = setUp(base), place = world.id[0]!.toUpperCase() + world.id.slice(1);
  showEnvironment(byId('env'), world.id + (def.dome ? ' · under a dome' : ''), env);
  let view: View;
  try {
    view = createView(byId('view') as HTMLCanvasElement);
  } catch (e) {
    console.error(e);
    byId('status').textContent = 'The graphics did not start. This game needs WebGL 2.';
    return;
  }
  const skill = query.has('auto') ? +(query.get('auto') ?? 0) || 0.9 : 0, manual = query.get('gearbox') === 'manual';
  // the course on the world's land: nothing of Earth's grows outside a dome, and snow lies only where it can
  const stage = generateStage(def, world.land), readout = createRaceReadout(byId('race'));
  // links to the other stages and worlds: the address with one thing changed
  const link = (key: string, value: string): string => { const q = new URLSearchParams(query); if (value) q.set(key, value); else q.delete(key); const text = q.toString(); return text ? '?' + text : location.pathname; };
  showChoices(byId('choose'), [
    // the mountain stage is among the stages, numbered after the courses under a dome, so that old addresses hold
    ['stage', [...STAGES, ...MOUNTAIN_STAGES].map(s => { const i = COURSES.indexOf(s); return { name: s.name, href: link('stage', i ? String(i) : ''), current: s === def }; })],
    ['dome', DOME_STAGES.map((s, i) => ({ name: s.name, href: link('stage', String(STAGES.length + i)), current: s === def }))],
    ['world', WORLDS.map(w => ({ name: w.id, href: link('world', w === EARTH ? '' : w.id), current: w === world }))],
    ['car', VEHICLES.map((v, i) => ({ name: v.name, href: link('car', i ? v.id : ''), current: v === base, off: runs(v) ? '' : `Its engine needs oxygen in the air, and the air of ${place} has too little.` }))],
  ]);
  view.show(stage, vehicle, world.id);
  const able = VEHICLES.filter(runs), refused = able.length === VEHICLES.length ? ''
    : `An engine burns its fuel in the oxygen of the air, and the air of ${place} has too little: only the ${able.map(v => v.name.toLowerCase()).join(' and the ')} car runs here. Under a dome every car runs. `;
  byId('status').textContent = refused + `${def.name} · ${def.km} km of ${stage.def.label.toLowerCase()}${def.dome ? ' under a dome of Earth\'s air' : ''} · ` + (skill ? 'the autopilot is driving'
    : `arrows or WASD to drive, Space for the handbrake, R to get back on the road, C for the camera${manual ? ', E and Q to shift' : ''}, P to pause, M for the sound; or a gamepad`);

  // the best time of this course, world, car and setup; a run of the autopilot is no one's
  const bests = createBestTimes(storage()), key = bestKey(def.id, env.id, base.id, query.get('setup') !== 'earth');
  const start = (): Race => createRace(stage, vehicle, env, { aids: true, auto: !manual });
  let race = start(), best = bests.get(key), message = '', messageFor = 0, snap = true, paused = false;
  let camera = Math.max(0, CAMERAS.findIndex(c => c === query.get('camera')));
  const say = (text: string, seconds: number): void => { message = text; messageFor = seconds; };
  // the sound: what the driver hears (src/audio/). It starts on the first key or click, as browsers ask, and it is
  // handed the race's events of each frame, which tick() gathers before it empties the list.
  const sound = createSound(), heard: RaceEvent[] = [];
  const again = (): boolean => { race = start(); best = bests.get(key); message = ''; snap = true; paused = false; keys.release(); heard.length = 0; sound.reset(); return true; };
  // A race pauses before GO and while it runs; the clock, the car and the countdown stop, and the picture holds.
  // Keys that were held when it paused count as let go when it goes on.
  const pause = (on: boolean): boolean => {
    if (on === paused || (on && race.phase !== 'countdown' && race.phase !== 'run')) return false;
    paused = on;
    sound.pause(on);
    if (!on) keys.release();
    return true;
  };
  const press = (code: string): boolean => {
    sound.start();
    if (code === 'KeyM') { sound.mute(!sound.muted); return true; }
    if (code === 'KeyP' || code === 'Escape') return pause(!paused);
    if (code === 'KeyC') { camera = (camera + 1) % CAMERAS.length; snap = true; return true; }
    if (code === 'Enter' && (paused || race.phase === 'done')) return again();
    if (paused) return code === 'KeyR' || code === 'KeyE' || code === 'KeyQ';      // nothing moves while it is paused
    if (code === 'KeyR') return raceReset(race);
    if (code === 'KeyE' || code === 'KeyQ') return raceShift(race, code === 'KeyE' ? 1 : -1);
    return false;
  };
  const keys = createKeys(press);
  // the gamepad's buttons, as the keys they stand for
  const pad = createPad(), PAD_KEYS: Partial<Record<Button, () => string>> = {
    rb: () => 'KeyE', lb: () => 'KeyQ', y: () => 'KeyC',
    back: () => paused ? 'Enter' : 'KeyR',
    start: () => race.phase === 'done' ? 'Enter' : 'KeyP',
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  window.addEventListener('blur', () => pause(true));
  // a hidden page is silent, even after the finish, where the race does not pause
  document.addEventListener('visibilitychange', () => sound.pause(document.hidden || paused));
  window.addEventListener('pointerdown', () => sound.start());

  // One tick of the fixed step: the same raceStep that the tests run. A gamepad that is touched drives; else the keys do.
  let padInput: ReturnType<typeof pad.poll>['input'] = null;
  const tick = (dt: number): void => {
    raceStep(race, skill && race.phase === 'run' ? autoDrive(race.car, race.pace, skill) : padInput ?? keys.read(), dt);
    for (const e of race.events) {
      if (e.type === 'go') say('Go', 0.9);
      else if (e.type === 'reset') { say(`${RESET_TEXT[e.why]} · +${RESET_PENALTY} s`, 2.2); snap = true; }
      else if (e.type === 'split') say(`Split ${e.index} · ${formatTime(e.time)}` + (best?.splits[e.index - 1] === undefined ? '' : ` · ${formatDelta(e.time - best.splits[e.index - 1]!)}`), 2.5);
      else if (e.type === 'finish') {
        const fresh = !skill && bests.offer(key, race.result!), than = best ? ` · ${formatDelta(e.time - best.time)}` : '';
        say(fresh ? (best ? 'Finish · a new best' + than : 'Finish · a first best time') : 'Finish' + than, 3);
      }
      else if (e.type === 'done') say('Enter: drive it again', 1e9);
    }
    heard.push(...race.events);
    race.events.length = 0;
    if (messageFor > 0 && (messageFor -= dt) <= 0) message = '';
  };
  const stepper = createStepper();
  let seconds = 0, last = 0, running = false;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    // the gamepad is read every frame, paused or not, so that Start can go on
    const polled = pad.poll((navigator.getGamepads?.() ?? []) as readonly (PadLike | null)[]);
    padInput = polled.input;
    for (const b of polled.pressed) { const code = PAD_KEYS[b]?.(); if (code) press(code); }
    const ticks = paused ? 0 : stepper.advance(frameSeconds, dt => { seconds += dt; tick(dt); });
    const car = race.car;
    sound.update(car, env, paused ? 0 : frameSeconds, heard);
    heard.length = 0;
    view.draw({ car, dt: paused ? 0 : frameSeconds, time: seconds, camera: CAMERAS[camera]!, brake: car.brake > 0.05 || car.hold, snap });
    snap = false;
    readout.show(race, paused ? 'Paused · P to go on · Enter to start again'
      : message || (race.wrongWay ? 'Wrong way' : race.stuck ? 'R: back on the road' : heatWarning(race.car)), best);
    if (!running && ticks > 0) { running = true; document.documentElement.dataset.state = 'running'; }      // tools/smoke.mjs waits for this
  };
  window.addEventListener('resize', () => view.resize());
  view.resize();
  requestAnimationFrame(frame);
}

const query = new URLSearchParams(location.search);
if (query.has('check')) void import('./check.ts').then(m => m.check());
else boot(query);
