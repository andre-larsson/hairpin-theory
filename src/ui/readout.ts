// The page's HUD and the brief: draws what src/ui/hud.ts says the HUD shows, and the help's keys, into the page. Each
// element is written only when what it shows changes.

import type { Environment } from '../sim/environment.ts';
import type { KeyHint } from '../game/menu.ts';
import { degrees, type Hud, type StatusLine } from './hud.ts';

/** Writes where the car is and the numbers of that place into an element. */
export function showEnvironment(el: HTMLElement, place: string, env: Environment): void {
  const name = document.createElement('b');
  name.textContent = place;
  // to the hundredth: 9.81, 1.2 and 0.02 as they are written, a gravity worked out from a planet's mass and radius as 18.33
  const n = (x: number): number => +x.toFixed(2);
  el.replaceChildren(name, ` gravity ${n(env.gravity)} m/s² · air ${n(env.airDensity)} kg/m³ · ${degrees(env.temperature - 273.15)} °C`);
}

/** Writes the keys or the buttons and what each does into an element, as the menu's foot does: "[P] pause". */
export function showHelp(el: HTMLElement, hints: readonly KeyHint[]): void {
  const text = hints.map(h => h.key + ' ' + h.does).join('|');
  if (el.dataset.hints === text) return;
  el.dataset.hints = text;
  el.replaceChildren(...hints.map(h => {
    const item = document.createElement('span'), key = document.createElement('kbd');
    key.textContent = h.key; item.append(key, ' ' + h.does);
    return item;
  }));
}

export interface HudView {
  /** Shows the HUD as it is now. */
  show(hud: Hud): void;
}

const SVG = 'http://www.w3.org/2000/svg';

/** The HUD's elements in `el`: the countdown, the calls, the clock with the split and the best, the message, the
 *  speed and the gear, the car's state, and the stage's progress along the foot. */
export function createHud(el: HTMLElement): HudView {
  const add = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, to: HTMLElement = el): HTMLElementTagNameMap[K] => {
    const x = document.createElement(tag); x.className = cls; to.append(x); return x;
  };
  const label = (to: HTMLElement, text: string, cls = ''): HTMLElement => { const s = add('span', cls, to); s.textContent = text; return s; };
  el.replaceChildren();
  const count = add('div', 'count');
  const calls = add('div', 'calls'), call = add('div', 'call', calls), arrow = document.createElementNS(SVG, 'svg');
  arrow.setAttribute('viewBox', '0 0 100 100'); arrow.classList.add('arrow');
  const stem = document.createElementNS(SVG, 'path'), head = document.createElementNS(SVG, 'polygon');
  arrow.append(stem, head); call.append(arrow);
  const callText = add('b', '', call), next = add('div', 'next', calls);
  const time = add('div', 'time'), clock = add('b', 'clock', time);
  const split = add('div', 'split', time), splitName = label(split, ''), splitTime = add('b', '', split), delta = add('b', 'delta', split);
  const bestRow = add('div', 'best', time); label(bestRow, 'Best'); const best = add('b', '', bestRow);
  const message = add('div', 'message');
  const speedBox = add('div', 'speed'), speed = add('b', 'kmh', speedBox), gear = add('b', 'gear', speedBox); label(speedBox, 'km/h', 'unit');
  const status = add('div', 'status');
  const progress = add('div', 'progress'); add('i', 'fill', progress);
  const ticks: HTMLElement[] = [];
  let drawnStatus = '', drawnArrow = '';
  const set = (at: Element, text: string): void => { if (at.textContent !== text) at.textContent = text; };
  const showStatus = (lines: readonly StatusLine[]): void => {
    const key = lines.map(l => `${l.label}|${l.value}|${l.tone}`).join('\n');
    if (key === drawnStatus) return;
    drawnStatus = key;
    status.replaceChildren(...lines.flatMap(l => {
      const name = document.createElement('span'), value = document.createElement('b');
      name.textContent = l.label; value.textContent = l.value; if (l.tone) value.className = l.tone;
      if (l.label === 'Damage') value.classList.add('long');
      return [name, value];
    }));
  };
  return {
    show(h) {
      el.classList.toggle('replay', h.replay);
      set(count, h.count); count.classList.toggle('go', h.count === 'go');
      set(callText, h.call); set(next, h.next ? '→ ' + h.next : '');
      const a = h.arrow ? h.arrow.d + '|' + h.arrow.head : '';
      if (a !== drawnArrow) {
        drawnArrow = a;
        if (h.arrow) { stem.setAttribute('d', h.arrow.d); head.setAttribute('points', h.arrow.head); }
        arrow.style.display = h.arrow ? '' : 'none';
      }
      set(clock, h.clock);
      split.hidden = !h.split;
      if (h.split) { set(splitName, h.split.label); set(splitTime, h.split.time); set(delta, h.split.delta); delta.classList.toggle('ahead', h.split.ahead); }
      bestRow.hidden = !h.best; set(best, h.best);
      set(message, h.message); message.classList.toggle('warn', h.warn);
      set(speed, h.speed); set(gear, h.gear);
      showStatus(h.status);
      progress.style.setProperty('--p', h.progress.toFixed(4));
      while (ticks.length < h.ticks.length) ticks.push(add('i', 'tick', progress));
      h.ticks.forEach((t, i) => ticks[i]!.style.setProperty('--at', String(t)));
    },
  };
}
