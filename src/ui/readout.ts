// The page's HUD and the brief: draws what src/ui/hud.ts says the HUD shows, and the help's keys, into the page. Each
// element is written only when what it shows changes.

import type { Environment } from '../sim/environment.ts';
import type { KeyHint } from '../game/menu.ts';
import { STRIP_BOX, type Point, type Strip } from '../game/route.ts';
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
 *  speed and the gear, the car's state, and the stage's progress on the left. */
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
  const aids = add('div', 'aids'), aidRow = add('div', 'row', aids), aidHint = add('div', 'hint', aids);
  const speedBox = add('div', 'speed'), speed = add('b', 'kmh', speedBox), gear = add('b', 'gear', speedBox); label(speedBox, 'km/h', 'unit');
  const status = add('div', 'status');
  const stage = createStrip(add('div', 'stage'));
  let drawnStatus = '', drawnArrow = '', drawnAids = '';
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
      const aidsKey = h.aids.map(a => `${a.label}=${a.value}${a.on ? '*' : ''}`).join('|');
      if (aidsKey !== drawnAids) {
        drawnAids = aidsKey; aids.hidden = !h.aids.length;
        aidRow.replaceChildren(...h.aids.map(a => { const d = document.createElement('div'); if (a.on) d.className = 'on'; label(d, a.label); add('b', '', d).textContent = a.value; return d; }));
      }
      set(aidHint, h.aidHint);
      set(speed, h.speed); set(gear, h.gear);
      showStatus(h.status);
      stage.show(h.strip, h.at, h.distance);
    },
  };
}

/** The finish, a chequered band across the line's end: the side of one of its squares and how many across (two rows
 *  of them); the car's dot, its radius; and a split's tick, half its length: in the strip's units, 100 of which are
 *  its height. Chosen by eye. */
const CHEQUER = 1.6, ACROSS = 6, CAR = 2.6, TICK = 2.8;

/** The stage's progress: its road unrolled into a strip that runs up (route.ts: stripOf), the way driven in lime and
 *  the rest quiet, the splits as ticks across it, the finish as a chequered band across its top, the car as a dot; and the way
 *  driven of the whole above it. */
function createStrip(el: HTMLElement): { show(strip: Strip, at: Point, distance: string): void } {
  const distance = document.createElement('span'), map = svg('svg', 'strip', { viewBox: STRIP_BOX.join(' '), width: STRIP_BOX[2], height: STRIP_BOX[3], 'aria-hidden': 'true' });
  el.append(distance, map);
  // the line twice, each cut at the car's height: above it the way to go, below it the way driven
  const [x0, y0, w, h] = STRIP_BOX, ahead = svg('rect', '', { x: x0, y: y0, width: w, height: 0 }), behind = svg('rect', '', { x: x0, y: 0, width: w, height: 0 });
  const clips = svg('defs', '', {}), clipAhead = svg('clipPath', '', { id: 'hud-ahead' }), clipBehind = svg('clipPath', '', { id: 'hud-behind' });
  clipAhead.append(ahead); clipBehind.append(behind); clips.append(clipAhead, clipBehind);
  const rest = svg('polyline', 'rest', { 'clip-path': 'url(#hud-ahead)' }), done = svg('polyline', 'done', { 'clip-path': 'url(#hud-behind)' });
  const marks = svg('g', '', {}), car = svg('circle', 'car', { r: CAR });
  map.append(clips, rest, done, marks, car);
  let drawn: Strip | null = null, drawnAt = '';
  return {
    show(strip, at, text) {
      if (distance.textContent !== text) distance.textContent = text;
      if (strip !== drawn) {
        drawn = strip;
        const points = strip.line.map(([x, y]) => f(x) + ',' + f(y)).join(' ');
        rest.setAttribute('points', points); done.setAttribute('points', points);
        // the splits, ticks across it; the finish, a chequered band of two rows across its end, centred on it
        const finish = svg('g', 'finish', {});
        for (let row = -1; row <= 0; row++) for (let col = -ACROSS / 2; col < ACROSS / 2; col++) {
          finish.append(svg('rect', (row + col) % 2 ? 'dark' : 'light', { x: col * CHEQUER, y: row * CHEQUER, width: CHEQUER, height: CHEQUER }));
        }
        marks.replaceChildren(...strip.splits.map(([x, y]) => svg('line', 'tick', { x1: f(x - TICK), y1: f(y), x2: f(x + TICK), y2: f(y) })), finish);
      }
      const place = f(at[0]) + ' ' + f(at[1]);
      if (place === drawnAt) return;
      drawnAt = place;
      ahead.setAttribute('height', f(at[1] - y0)); behind.setAttribute('y', f(at[1])); behind.setAttribute('height', f(y0 + h - at[1]));
      car.setAttribute('cx', f(at[0])); car.setAttribute('cy', f(at[1]));
    },
  };
}

const f = (x: number): string => x.toFixed(2);
function svg<K extends keyof SVGElementTagNameMap>(name: K, cls: string, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, name);
  if (cls) e.setAttribute('class', cls);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
