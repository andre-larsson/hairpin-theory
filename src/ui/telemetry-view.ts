// The testing mode's readout in the page: draws what src/ui/telemetry.ts says, on the right of the picture under the
// clock. An element is built when the shape of what it shows changes (a bar more or less), and otherwise only its
// numbers are written.

import type { Bar, Line, PaceChart, Telemetry, WheelProbe } from './telemetry.ts';

const SVG = 'http://www.w3.org/2000/svg';
/** How far from its middle the friction circle's box reaches, in the slip at the tyre's peak: a slip past it is drawn
 *  at its edge. */
const REACH = 1.6;

export interface TelemetryView {
  /** Shows the readout, or hides it (null). */
  show(t: Telemetry | null): void;
}

export function createTelemetry(el: HTMLElement): TelemetryView {
  const add = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, to: HTMLElement): HTMLElementTagNameMap[K] => {
    const x = document.createElement(tag); if (cls) x.className = cls; to.append(x); return x;
  };
  const set = (at: Element, text: string): void => { if (at.textContent !== text) at.textContent = text; };
  el.replaceChildren();
  const steering = add('section', 'steering', el), head = add('h2', '', steering), bars = add('div', 'bars', steering);
  const wheelBox = add('section', 'wheels', el); add('h2', '', wheelBox).textContent = 'Wheels · load, slip, travel, tyre, grip';
  const grid = add('div', 'grid', wheelBox), cells = [0, 1, 2, 3].map(() => wheelCell(grid));
  const carBox = add('section', 'car', el), carLines = add('div', 'lines2', carBox);
  let lineShape = '', lineValues: HTMLElement[] = [];
  const showLines = (list: readonly Line[]): void => {
    const shape = list.map(l => l.label).join('|');
    if (shape !== lineShape) {
      lineShape = shape; carLines.replaceChildren();
      lineValues = list.map(l => { add('span', '', carLines).textContent = l.label; return add('b', '', carLines); });
    }
    list.forEach((l, i) => set(lineValues[i]!, l.value));
  };
  const chartBox = add('section', 'chart', el), chartHead = add('h2', '', chartBox), chart = paceChart(chartBox);
  const hits = add('section', 'hits', el), hitsHead = add('h2', '', hits), hitLines = add('div', 'lines', hits);
  add('p', 'foot', el).textContent = 'T: off · L: the record as a file';
  let barShape = '', hitShape = '', barRows: { fill: HTMLElement; text: HTMLElement }[] = [];
  const showBars = (list: readonly Bar[]): void => {
    const shape = list.map(b => b.label).join('|');
    if (shape !== barShape) {
      barShape = shape; bars.replaceChildren();
      barRows = list.map(b => {
        const name = add('span', '', bars); name.textContent = b.label;
        const track = add('i', 'track', bars), fill = add('i', 'fill', track);
        return { fill, text: add('b', '', bars) };
      });
    }
    list.forEach((b, i) => {
      const r = barRows[i]!, s = Math.max(-1, Math.min(1, b.share));
      r.fill.style.setProperty('--from', String(Math.min(0, s))); r.fill.style.setProperty('--to', String(Math.max(0, s)));
      set(r.text, b.text);
    });
  };
  return {
    show(t) {
      el.hidden = !t;
      if (!t) return;
      steering.hidden = !t.steering.length; wheelBox.hidden = !t.wheels.length; carBox.hidden = !t.car.length;
      set(head, `Steering · lock ${t.lock}`);
      showBars(t.steering);
      t.wheels.forEach((w, i) => cells[i]?.show(w));
      showLines(t.car);
      chartBox.hidden = !t.chart;
      if (t.chart) { set(chartHead, 'Against the pace · ' + t.chart.sum); chart.show(t.chart); }
      const h = t.hits, shape = h.lines.join('\n');
      hits.hidden = !h.lines.length && !h.light;
      set(hitsHead, `Hits · ${h.lines.length + h.more} broke something` + (h.light ? ` · ${h.light} broke nothing` : ''));
      if (shape !== hitShape) {
        hitShape = shape;
        hitLines.replaceChildren(...(h.more ? [`… ${h.more} before`] : []).concat(h.lines).map(l => { const p = document.createElement('p'); p.textContent = l; return p; }));
      }
    },
  };
}

/** A wheel's cell: its friction circle, with the peak's ring and a dot where the slip is, and its numbers. */
function wheelCell(to: HTMLElement): { show(w: WheelProbe): void } {
  const cell = document.createElement('div'); cell.className = 'wheel'; to.append(cell);
  const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', `${-REACH} ${-REACH} ${2 * REACH} ${2 * REACH}`);
  const shape = (tag: string, attrs: Record<string, string | number>): SVGElement => {
    const x = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, String(v)); svg.append(x); return x;
  };
  shape('line', { x1: -REACH, y1: 0, x2: REACH, y2: 0, class: 'axis' }); shape('line', { x1: 0, y1: -REACH, x2: 0, y2: REACH, class: 'axis' });
  shape('circle', { r: 1, class: 'peak' });
  const dot = shape('circle', { r: 0.18, class: 'dot' });
  const text = document.createElement('div'), name = document.createElement('b');
  cell.append(svg, text); text.append(name);
  const lines: HTMLElement[] = [];
  let drawn = '';
  return {
    show(w) {
      // across to the right, along upward; past the box, at its edge the same way
      const r = Math.hypot(w.across, w.along), k = r > REACH ? REACH / r : 1, at = `${(w.across * k).toFixed(3)} ${(-w.along * k).toFixed(3)} ${w.contact}`;
      if (at !== drawn) { drawn = at; dot.setAttribute('cx', (w.across * k).toFixed(3)); dot.setAttribute('cy', (-w.along * k).toFixed(3)); cell.classList.toggle('air', !w.contact); cell.classList.toggle('past', r > 1); }
      if (name.textContent !== w.name) name.textContent = w.name;
      while (lines.length < w.lines.length) { const p = document.createElement('span'); text.append(p); lines.push(p); }
      lines.forEach((p, i) => { const v = w.lines[i] ?? ''; if (p.textContent !== v) p.textContent = v; p.hidden = !v; });
    },
  };
}

/** The chart against the pace: above, the pace's speed (quiet) and the car's (lime) along the stage; below, the time
 *  lost to the pace by each place, from its zero line; and where a replay is, as an upright line. */
function paceChart(to: HTMLElement): { show(c: PaceChart): void } {
  const W = 200, TOP = 62, GAP = 6, H = 100, svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); to.append(svg);
  const make = (tag: string, cls: string): SVGElement => { const x = document.createElementNS(SVG, tag); x.setAttribute('class', cls); svg.append(x); return x; };
  const zero = make('line', 'zero'), ref = make('polyline', 'ref'), car = make('polyline', 'you'), lost = make('polyline', 'lost'), now = make('line', 'now');
  const labels = document.createElement('div'); labels.className = 'scale'; to.append(labels);
  let drawn: PaceChart['points'] | null = null;
  return {
    show(c) {
      if (c.points !== drawn) {
        drawn = c.points;
        const top = Math.max(1, ...c.points.map(p => Math.max(p.v, p.ref))), most = Math.max(1, ...c.points.map(p => Math.abs(p.lost)));
        const x = (at: number): string => (at / c.length * W).toFixed(1), y = (v: number): string => (TOP - v / top * TOP).toFixed(1);
        const mid = TOP + GAP + (H - TOP - GAP) / 2, ly = (t: number): string => (mid - t / most * (H - TOP - GAP) / 2).toFixed(1);
        ref.setAttribute('points', c.points.map(p => `${x(p.at)},${y(p.ref)}`).join(' '));
        car.setAttribute('points', c.points.map(p => `${x(p.at)},${y(p.v)}`).join(' '));
        lost.setAttribute('points', c.points.map(p => `${x(p.at)},${ly(p.lost)}`).join(' '));
        for (const [k, v] of Object.entries({ x1: 0, x2: W, y1: mid, y2: mid })) zero.setAttribute(k, String(v));
        labels.textContent = `${Math.round(top)} km/h at the top · time lost ±${most.toFixed(1)} s · ${(c.length / 1000).toFixed(1)} km`;
      }
      now.style.display = c.now === null ? 'none' : '';
      if (c.now !== null) { const at = (Math.max(0, Math.min(c.length, c.now)) / c.length * W).toFixed(1); for (const [k, v] of Object.entries({ x1: at, x2: at, y1: 0, y2: H })) now.setAttribute(k, String(v)); }
    },
  };
}
