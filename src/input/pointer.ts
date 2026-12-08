// The mouse on the picture: dragged, it turns the driver's look; its wheel moves the chase camera nearer or further
// off. The numbers are look.ts's.

import { dragged, lookOf, zoomed, type Looking } from './look.ts';

export interface Look {
  /** The look now. `stays`: a look that the mouse left stays when the button is let go (paused, after the finish, in a
   *  replay); else it goes back to straight ahead, as a driver's does. */
  read(left: boolean, right: boolean, stick: number | null, stays: boolean): Looking;
  /** Looks straight ahead again, from where the camera stands now. */
  ahead(): void;
}

/** Listens to the pointer on the picture. */
export function createLook(el: HTMLElement): Look {
  let drag: Looking = { yaw: 0, pitch: 0, zoom: 1 }, down = false, x = 0, y = 0;
  el.addEventListener('pointerdown', e => { if (e.button !== 0) return; down = true; x = e.clientX; y = e.clientY; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    if (!down) return;
    drag = dragged(drag, (e.clientX - x) / (el.clientWidth || 1), (e.clientY - y) / (el.clientHeight || 1));
    x = e.clientX; y = e.clientY;
  });
  const up = (): void => { down = false; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { e.preventDefault(); drag = zoomed(drag, Math.sign(e.deltaY)); }, { passive: false });
  return {
    read(left, right, stick, stays) {
      if (!down && !stays) drag = { yaw: 0, pitch: 0, zoom: drag.zoom };
      return lookOf(left, right, stick, drag);
    },
    ahead() { drag = { yaw: 0, pitch: 0, zoom: drag.zoom }; },
  };
}
