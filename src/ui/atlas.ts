// The chart of the worlds, drawn: src/game/atlas.ts says what is on it, where, and where each name goes. It is handed
// which body the keys are on, which world is chosen and what the custom world is now, and says which body was
// clicked. Its lettering keeps one size on the screen however large the chart is drawn (src/atlas.css has the sizes),
// so the names are placed again whenever the chart's size changes; drawn small, it names less (atlas.ts: named).

import { ATLAS, CHART, CUSTOM, GAP, LEADING, NOTE, NO_CUSTOM, ORBITS, SMALL, SMALL_CHART, customLines, labelOf, nameSize, named, ringOf } from '../game/atlas.ts';

export interface AtlasState {
  /** The body that the keys are on, and the one that is chosen (a body's id; CUSTOM for the custom world). */
  focus: string; chosen: string;
  /** What the custom world is now ("Mars with 5 m/s², air ×2"), or '' while there is none. */
  custom: string;
}
export interface Atlas { show(s: AtlasState): void }

const SVG = 'http://www.w3.org/2000/svg';

export function createAtlas(el: HTMLElement, on: { pick(id: string): void; over?(id: string): void }): Atlas {
  const make = <K extends keyof SVGElementTagNameMap>(tag: K, parent: Element, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    parent.append(e);
    return e;
  };
  const svg = make('svg', el, { viewBox: `0 0 ${CHART[0]} ${CHART[1]}`, class: 'atlas', role: 'group', 'aria-label': 'The worlds' });
  el.replaceChildren(svg);

  const orbits = make('g', svg, { class: 'orbits' });
  for (const o of ORBITS) make('circle', orbits, { cx: o.x, cy: o.y, r: o.r });
  // the break: two strokes across the way to the other star, and how far it is
  const gap = make('g', svg, { class: 'gap' });
  make('path', gap, { d: `M${GAP.x - 26} ${GAP.y + 30}l18 -60M${GAP.x + 8} ${GAP.y + 30}l18 -60` });
  make('text', gap, { x: GAP.x, y: GAP.textY, 'text-anchor': 'middle' }).textContent = GAP.text;
  const note = make('text', svg, { class: 'note', x: NOTE.x, y: NOTE.y });
  note.textContent = NOTE.text;
  const more = make('tspan', note);
  more.textContent = NOTE.more;

  const views = ATLAS.map(b => {
    const pick = !!b.world || b.id === CUSTOM;
    const g = make('g', svg, { class: ['body', b.kind, b.quiet ? 'quiet' : '', pick ? 'pick' : ''].filter(Boolean).join(' '), 'data-id': b.id });
    if (pick) {
      g.setAttribute('role', 'button'); g.setAttribute('aria-label', b.name);
      make('circle', g, { class: 'hit', cx: b.x, cy: b.y, r: b.r + 16 });
      g.addEventListener('click', () => on.pick(b.id));
      // a mouse's pointer over a world shows its card; a click then keeps it
      g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') on.over?.(b.id); });
    }
    // the sky's ring, just round the disc, a sixth of its radius wide
    if (b.sky) make('circle', g, { class: 'sky', cx: b.x, cy: b.y, r: b.r * 1.08, stroke: b.sky, 'stroke-width': b.r * 0.16 });
    make('circle', g, { class: 'disc', cx: b.x, cy: b.y, r: b.r, fill: b.colour });
    // the planet that has rings, which is how it is known
    if (b.id === 'saturn') make('ellipse', g, { class: 'rings', cx: b.x, cy: b.y, rx: b.r * 2.3, ry: b.r * 0.7, transform: `rotate(-18 ${b.x} ${b.y})` });
    const ring = pick ? make('circle', g, { class: 'ring', cx: b.x, cy: b.y, r: b.r }) : null;
    const name = make('text', g, { class: 'name' });
    return { b, g, ring, name };
  });

  let custom = '';
  /** Places the names for the size the chart is drawn at, and says what the custom world is. */
  const place = (): void => {
    const box = svg.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) return;
    // the page's lettering in chart units: the chart's units for a pixel of the screen, times the pixels of a rem
    const rem = Math.max(CHART[0] / box.width, CHART[1] / box.height) * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    const large = rem <= SMALL_CHART;
    svg.style.setProperty('--rem', `${rem}px`);
    more.style.display = large ? '' : 'none';
    for (const { b, ring, name } of views) {
      const shown = named(b, rem);
      name.style.display = shown ? '' : 'none';
      ring?.setAttribute('r', String(ringOf(b, rem)));
      if (!shown) continue;
      const lines = b.id === CUSTOM && large ? [b.name, ...customLines(custom)] : [b.name];
      const at = labelOf(b, rem * nameSize(b), lines);
      name.setAttribute('x', String(at.x)); name.setAttribute('y', String(at.y)); name.setAttribute('text-anchor', at.anchor);
      name.replaceChildren(...lines.map((t, i) => {
        const span = document.createElementNS(SVG, 'tspan');
        span.textContent = t;
        if (i) { span.setAttribute('x', String(at.x)); span.setAttribute('dy', String(LEADING * SMALL * rem)); span.setAttribute('class', 'line'); }
        return span;
      }));
    }
  };
  new ResizeObserver(place).observe(svg);

  return {
    show(s) {
      custom = s.custom;
      for (const { b, g } of views) {
        g.classList.toggle('focus', b.id === s.focus);
        g.classList.toggle('chosen', b.id === s.chosen);
        if (b.id === CUSTOM) g.setAttribute('aria-label', `${b.name}: ${custom || NO_CUSTOM}`);
        if (g.hasAttribute('role')) g.setAttribute('aria-pressed', String(b.id === s.chosen));
      }
      place();
    },
  };
}
