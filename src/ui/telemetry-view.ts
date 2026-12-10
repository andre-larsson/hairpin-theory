// The testing mode's readout in the page: draws what src/ui/telemetry.ts says, on the right of the picture under the
// clock. An element is built when the shape of what it shows changes (a bar more or less), and otherwise only its
// numbers are written.

import type { Bar, Telemetry } from './telemetry.ts';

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
  const hits = add('section', 'hits', el), hitsHead = add('h2', '', hits), hitLines = add('div', 'lines', hits);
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
      set(head, `Steering · lock ${t.lock}`);
      showBars(t.steering);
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
