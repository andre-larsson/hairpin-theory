// The page: puts the layers together and runs the frame loop.
//
//   ?stage=1        the second stage (0 to 2)
//   ?world=moon     another world: earth, moon, mars or titan
//   ?car=classic    the rear-wheel-drive car; front, the front-wheel-drive car; electric, the electric car (rally-car
//                   is the four-wheel-drive one). A car whose engine cannot run in the world's air is not driven there.
//   ?setup=earth    on another world, the car is as it is on Earth: its springs, its engine, its brakes
//   ?auto=0.9       the autopilot drives, at that share of the reference speeds
//   ?gearbox=manual shift with E and Q
//   ?check          no picture: one whole race as fast as it goes, for tools/smoke.mjs (src/check.ts)
import { EARTH, WORLDS } from './sim/environment.ts';
import { autoDrive, engineRuns } from './sim/physics.ts';
import { STAGES } from './sim/stage.ts';
import { clamp } from './sim/util.ts';
import { VEHICLES, setUpFor, type Vehicle } from './sim/vehicle.ts';
import { generateStage } from './sim/world.ts';
import { RESET_PENALTY, createRace, raceReset, raceShift, raceStep, type Race, type ResetReason } from './game/race.ts';
import { createStepper } from './game/stepper.ts';
import { createKeys } from './input/keys.ts';
import { CAMERAS } from './render/camera.ts';
import { createView, type View } from './render/view.ts';
import { createRaceReadout, showChoices, showEnvironment } from './ui/readout.ts';

const RESET_TEXT: Record<ResetReason, string> = { driver: 'Back on the road', rolled: 'Rolled', 'off-road': 'Off the road' };

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html has no #${id}`);
  return el;
}

function boot(query: URLSearchParams): void {
  const env = WORLDS.find(w => w.id === query.get('world')) ?? EARTH;
  // a car for another world is set up for its gravity, unless the address keeps it as it is on Earth
  const setUp = (v: Vehicle): Vehicle => query.get('setup') === 'earth' ? v : setUpFor(v, env.gravity);
  const runs = (v: Vehicle): boolean => engineRuns(setUp(v), env);
  // a car whose engine cannot burn its fuel in this air is not driven here: the first car that can is
  const asked = VEHICLES.find(v => v.id === query.get('car')) ?? VEHICLES[0]!, base = runs(asked) ? asked : VEHICLES.find(runs)!;
  const vehicle = setUp(base), place = env.id[0]!.toUpperCase() + env.id.slice(1);
  showEnvironment(byId('env'), env);
  let view: View;
  try {
    view = createView(byId('view') as HTMLCanvasElement);
  } catch (e) {
    console.error(e);
    byId('status').textContent = 'The graphics did not start. This game needs WebGL 2.';
    return;
  }
  const def = STAGES[clamp(Math.round(+(query.get('stage') ?? 0)) || 0, 0, STAGES.length - 1)]!;
  const skill = query.has('auto') ? +(query.get('auto') ?? 0) || 0.9 : 0, manual = query.get('gearbox') === 'manual';
  const stage = generateStage(def), readout = createRaceReadout(byId('race'));
  // links to the other stages and worlds: the address with one thing changed
  const link = (key: string, value: string): string => { const q = new URLSearchParams(query); if (value) q.set(key, value); else q.delete(key); const text = q.toString(); return text ? '?' + text : location.pathname; };
  showChoices(byId('choose'), [
    ['stage', STAGES.map((s, i) => ({ name: s.name, href: link('stage', i ? String(i) : ''), current: s === def }))],
    ['world', WORLDS.map(w => ({ name: w.id, href: link('world', w === EARTH ? '' : w.id), current: w === env }))],
    ['car', VEHICLES.map((v, i) => ({ name: v.name, href: link('car', i ? v.id : ''), current: v === base, off: runs(v) ? '' : `Its engine needs oxygen in the air, and the air of ${place} has too little.` }))],
  ]);
  view.show(stage, vehicle);
  const able = VEHICLES.filter(runs), refused = able.length === VEHICLES.length ? ''
    : `An engine burns its fuel in the oxygen of the air, and the air of ${place} has too little: only the ${able.map(v => v.name.toLowerCase()).join(' and the ')} car runs here. `;
  byId('status').textContent = refused + `${def.name} · ${def.km} km of ${def.label.toLowerCase()} · ` + (skill ? 'the autopilot is driving'
    : `arrows or WASD to drive, Space for the handbrake, R to get back on the road, C for the camera${manual ? ', E and Q to shift' : ''}`);

  const start = (): Race => createRace(stage, vehicle, env, { aids: true, auto: !manual });
  let race = start(), message = '', messageFor = 0, snap = true, camera = 0;
  const say = (text: string, seconds: number): void => { message = text; messageFor = seconds; };
  const keys = createKeys(code => {
    if (code === 'KeyR') return raceReset(race);
    if (code === 'KeyE' || code === 'KeyQ') return raceShift(race, code === 'KeyE' ? 1 : -1);
    if (code === 'KeyC') { camera = (camera + 1) % CAMERAS.length; snap = true; return true; }
    if (code === 'Enter' && race.phase === 'done') { race = start(); message = ''; snap = true; keys.release(); return true; }
    return false;
  });

  // One tick of the fixed step: the same raceStep that the tests run.
  const tick = (dt: number): void => {
    raceStep(race, skill && race.phase === 'run' ? autoDrive(race.car, race.pace, skill) : keys.read(), dt);
    for (const e of race.events) {
      if (e.type === 'go') say('Go', 0.9);
      else if (e.type === 'reset') { say(`${RESET_TEXT[e.why]} · +${RESET_PENALTY} s`, 2.2); snap = true; }
      else if (e.type === 'finish') say('Finish', 3);
      else if (e.type === 'done') say('Enter: drive it again', 1e9);
    }
    race.events.length = 0;
    if (messageFor > 0 && (messageFor -= dt) <= 0) message = '';
  };
  const stepper = createStepper();
  let seconds = 0, last = 0, running = false;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    const ticks = stepper.advance(frameSeconds, dt => { seconds += dt; tick(dt); });
    const car = race.car;
    view.draw({ car, dt: frameSeconds, time: seconds, camera: CAMERAS[camera]!, brake: car.brake > 0.05 || car.hold, snap });
    snap = false;
    readout.show(race, message || (race.wrongWay ? 'Wrong way' : race.stuck ? 'R: back on the road' : ''));
    if (!running && ticks > 0) { running = true; document.documentElement.dataset.state = 'running'; }      // tools/smoke.mjs waits for this
  };
  window.addEventListener('resize', () => view.resize());
  view.resize();
  requestAnimationFrame(frame);
}

const query = new URLSearchParams(location.search);
if (query.has('check')) void import('./check.ts').then(m => m.check());
else boot(query);
