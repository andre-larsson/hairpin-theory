// The page: puts the layers together and runs the frame loop.
import { EARTH } from './sim/environment.ts';
import { createStepper } from './game/stepper.ts';
import { createView, type View } from './render/scene.ts';
import { showEnvironment } from './ui/readout.ts';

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
  const stepper = createStepper();
  let seconds = 0, last = 0, running = false;
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const frameSeconds = (now - last) / 1000;
    last = now;
    stepper.advance(frameSeconds, dt => { seconds += dt; });
    view.draw(seconds);
    if (!running) { running = true; document.documentElement.dataset.state = 'running'; }      // tools/smoke.mjs waits for this
  };
  window.addEventListener('resize', () => view.resize());
  view.resize();
  requestAnimationFrame(frame);
}

boot();
