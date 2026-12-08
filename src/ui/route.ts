// A stage's route, drawn: its outline with the start and the finish marked, and its height along it under that
// (src/game/route.ts).

import type { Route } from '../game/route.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Draws `route` in `el`, in place of what was there; nothing for none. */
export function drawRoute(el: HTMLElement, route: Route | null): void {
  if (!route) { el.replaceChildren(); return; }
  const svg = document.createElementNS(SVG, 'svg'), line = document.createElementNS(SVG, 'polyline'), pts: string[] = [];
  for (let k = 0; k < route.line.length; k += 2) pts.push(`${(route.line[k]! * 100).toFixed(2)},${(route.line[k + 1]! * 100).toFixed(2)}`);
  svg.setAttribute('viewBox', '-4 -4 108 108'); svg.setAttribute('class', 'route');
  line.setAttribute('points', pts.join(' ')); line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor'); line.setAttribute('stroke-width', '1.5');
  svg.append(line);
  el.replaceChildren(svg);
}
