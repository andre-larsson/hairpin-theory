// The keyboard: the keys that are held become what the driver does, and a key that goes down is handed on once.

import type { Input } from '../sim/physics.ts';

export interface Keys {
  /** What the driver does now: arrows or WASD, and Space for the handbrake. */
  read(): Input;
  /** Whether a key is held now: for the keys that look to the sides. */
  held(code: string): boolean;
  /** Lets go of every key: when the page loses the keyboard, and when a race starts. */
  release(): void;
}

const DRIVING = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);

/** Listens on the window. `press` gets the code of each key that goes down, once; it says whether it used the key.
 *  `again` gets it each time the keyboard repeats a key that is held, as a slider in the menu uses it. */
export function createKeys(press: (code: string) => boolean, again: (code: string) => boolean = () => false): Keys {
  const held = new Set<string>();
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const driving = DRIVING.has(e.code);
    if (e.repeat) { if (again(e.code) || driving) e.preventDefault(); return; }
    held.add(e.code);
    if (press(e.code) || driving) e.preventDefault();
  });
  window.addEventListener('keyup', e => { held.delete(e.code); });
  window.addEventListener('blur', () => held.clear());
  const on = (a: string, b: string): number => held.has(a) || held.has(b) ? 1 : 0;
  return {
    read: () => ({ steer: on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), throttle: on('ArrowUp', 'KeyW'), brake: on('ArrowDown', 'KeyS'), handbrake: held.has('Space'), analog: false }),
    held: code => held.has(code),
    release: () => held.clear(),
  };
}
