import type { Environment } from '../sim/environment.ts';

/** Writes the world's name and its numbers into an element. */
export function showEnvironment(el: HTMLElement, env: Environment): void {
  const name = document.createElement('b');
  name.textContent = env.id;
  el.replaceChildren(name, ` gravity ${env.gravity} m/s² · air ${env.airDensity} kg/m³`);
}
