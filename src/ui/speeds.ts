// A chapter's result as a chart (game/notebook.ts: SpeedChart, speedDrawing): the car's speed along the strip in this
// run, in lime, and in another run, quiet, with the box across them and the speed at the top. Its styles are in
// src/style.css, under the class `speeds`.

import { SPEEDS_HIGH, speedDrawing, type SpeedChart } from '../game/notebook.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Draws `chart` in `el`, in place of what was there; nothing for none. */
export function drawSpeeds(el: HTMLElement, chart: SpeedChart | null): void {
  if (!chart) { el.replaceChildren(); return; }
  const d = speedDrawing(chart), plot = svg('svg', 'speeds-plot', { viewBox: `0 0 100 ${SPEEDS_HIGH}`, preserveAspectRatio: 'none', role: 'img' });
  plot.setAttribute('aria-label', `Speed along the straight: ${d.lines.map(l => l.name).join(' and ')}. The box is shaded.`);
  plot.append(svg('rect', 'box', { x: d.box[0].toFixed(2), y: '0', width: (d.box[1] - d.box[0]).toFixed(2), height: String(SPEEDS_HIGH) }));
  // the other run under this one
  for (const l of [...d.lines].sort((a, b) => Number(a.mark) - Number(b.mark))) plot.append(svg('polyline', l.mark ? 'mine' : 'other', { points: l.points }));
  const axis = html('p', 'speeds-axis', `${d.top} km/h at the top · ${Math.round(chart.length)} m from the start`);
  const key = html('p', 'speeds-key', '');
  for (const l of d.lines) { const k = html('span', l.mark ? 'mine' : 'other', l.name); key.append(k); }
  const box = html('div', 'speeds', '');
  box.append(plot, axis, key);
  el.replaceChildren(box);
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, tag);
  e.setAttribute('class', cls);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
function html<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
