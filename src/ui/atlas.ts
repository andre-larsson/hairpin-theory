// The chart of the worlds, drawn: src/game/atlas.ts says what is on it and where. It is handed which body the keys
// are on, which world is chosen and what the custom world is now, and says which body was clicked.

import { ATLAS, CHART, CUSTOM } from '../game/atlas.ts';

export interface AtlasState {
  /** The body that the keys are on, and the one that is chosen (a body's id; CUSTOM for the custom world). */
  focus: string; chosen: string;
  /** What the custom world is now ("Mars with 5 m/s², air ×2"), or '' while there is none. */
  custom: string;
}
export interface Atlas { show(s: AtlasState): void }

const SVG = 'http://www.w3.org/2000/svg';

export function createAtlas(el: HTMLElement, on: { pick(id: string): void }): Atlas {
  return {
    show(s) {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', `0 0 ${CHART[0]} ${CHART[1]}`); svg.setAttribute('class', 'atlas');
      for (const b of ATLAS) {
        const g = document.createElementNS(SVG, 'g'), c = document.createElementNS(SVG, 'circle'), t = document.createElementNS(SVG, 'text');
        g.setAttribute('class', ['body', b.kind, b.id === s.focus ? 'focus' : '', b.id === s.chosen ? 'chosen' : ''].filter(Boolean).join(' '));
        c.setAttribute('cx', String(b.x)); c.setAttribute('cy', String(b.y)); c.setAttribute('r', String(b.r)); c.setAttribute('fill', b.colour);
        t.setAttribute('x', String(b.x)); t.setAttribute('y', String(b.y + b.r + 36)); t.setAttribute('text-anchor', 'middle');
        t.textContent = b.id === CUSTOM && s.custom ? `${b.name} · ${s.custom}` : b.name;
        g.append(c, t);
        if (b.world || b.id === CUSTOM) g.addEventListener('click', () => on.pick(b.id));
        svg.append(g);
      }
      el.replaceChildren(svg);
    },
  };
}
