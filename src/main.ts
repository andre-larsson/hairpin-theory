// The page: puts the layers together and runs the frame loop.
import { EARTH } from './sim/environment.ts';
import { autoDrive, type Input } from './sim/physics.ts';
import { STAGES } from './sim/stage.ts';
import { RALLY_CAR } from './sim/vehicle.ts';
import { generateStage } from './sim/world.ts';
import { createRace, raceStep, type Race } from './game/race.ts';
import { createStepper } from './game/stepper.ts';
import { createView, type View } from './render/scene.ts';
import { createRaceReadout, showEnvironment } from './ui/readout.ts';

// Until there is something to drive with, the autopilot drives. A new race starts this long after the result.
const SKILL = 0.9, IDLE: Input = { steer: 0, throttle: 0, brake: 0 }, AGAIN = 8;

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html has no #${id}`);
  return el;
}

function boot(): void {
  showEnvironment(byId('env'), EARTH);
  let view: View;
  try {
    view = createView(byId('view') as HTMLCanvasElement);
  } catch (e) {
    console.error(e);
    byId('status').textContent = 'The graphics did not start. This game needs WebGL.';
    return;
  }
  const def = STAGES[0]!, stage = generateStage(def), readout = createRaceReadout(byId('race'));
  byId('status').textContent = `The autopilot is driving ${def.name}, ${def.km} km of ${def.label.toLowerCase()}. There is no picture of the stage yet, and nothing to drive.`;
  const start = (): Race => createRace(stage, RALLY_CAR, EARTH, { aids: true, auto: true });
  let race = start(), call = '', doneFor = 0;
  // One tick of the fixed step: the same raceStep that the tests run.
  const tick = (dt: number): void => {
    raceStep(race, race.phase === 'run' ? autoDrive(race.car, race.pace, SKILL) : IDLE, dt);
    for (const e of race.events) if (e.type === 'note') call = e.note.sub ? `${e.note.text} · ${e.note.sub}` : e.note.text;
    race.events.length = 0;
    if (race.phase === 'done' && (doneFor += dt) > AGAIN) { race = start(); call = ''; doneFor = 0; }
  };
  const stepper = createStepper();
  let seconds = 0, last = 0, running = false;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const frameSeconds = (now - last) / 1000;
    last = now;
    const ticks = stepper.advance(frameSeconds, dt => { seconds += dt; tick(dt); });
    view.draw(seconds);
    readout.show(race, call);
    if (!running && ticks > 0) { running = true; document.documentElement.dataset.state = 'running'; }      // tools/smoke.mjs waits for this
  };
  window.addEventListener('resize', () => view.resize());
  view.resize();
  requestAnimationFrame(frame);
}

if (new URLSearchParams(location.search).has('check')) void import('./check.ts').then(m => m.check());      // for tools/smoke.mjs
else boot();
