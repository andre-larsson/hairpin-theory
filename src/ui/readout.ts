// The page's HUD and the brief: draws what src/ui/hud.ts says the HUD shows, and the help's keys, into the page. Each
// element is written only when what it shows changes.

import type { Environment } from '../sim/environment.ts';
import type { KeyHint } from '../game/menu.ts';
import { STRIP_BOX, type Point, type Strip } from '../game/route.ts';
import { createPreviewRows } from './preview.ts';
import { degrees, wreckTint, type Hud, type Lamps, type Live, type PortalSign, type Revs, type StatusLine, type Wreck } from './hud.ts';
import type { Dot, LookView } from './look.ts';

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
 *  speed and the gear, the car's state, the stage's progress on the left, and a portal's sign on the right. */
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
  // the stopping guide's caption, under the calls (a lesson's straight has none): a white bar as on the road, and its words
  // (its words in a div: the HUD's spans are its small labels)
  const guide = add('div', 'guide', calls); add('i', 'bar', guide); const guideText = add('div', 'words', guide);
  const time = add('div', 'time'), clock = add('b', 'clock', time);
  const split = add('div', 'split', time), splitName = label(split, ''), splitTime = add('b', '', split), delta = add('b', 'delta', split);
  const bestRow = add('div', 'best', time); label(bestRow, 'Best'); const best = add('b', '', bestRow);
  const message = add('div', 'message');
  const aids = add('div', 'aids'), aidRow = add('div', 'row', aids), aidHint = add('div', 'hint', aids);
  const live = createLive(add('div', 'live')), preview = createLivePreview(add('div', 'preview'));
  const dial = createDial(add('div', 'dial'));
  const speedBox = add('div', 'speed'), speed = add('b', 'kmh', speedBox), gear = add('b', 'gear', speedBox); label(speedBox, 'km/h', 'unit');
  const wreck = createWreck(add('div', 'wreck'));
  const status = add('div', 'status');
  const stage = createStrip(add('div', 'stage'));
  const portal = createPortal(add('div', 'portal'));
  const look = createLookPanel(add('div', 'look'));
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
      guide.hidden = !h.guide; set(guideText, h.guide);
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
      live.show(h.live); preview.show(h.live?.preview ?? null);
      set(speed, h.speed); set(gear, h.gear);
      dial.show(h.revs, h.lamps);
      wreck.show(h.wreck);
      showStatus(h.status);
      stage.show(h.strip, h.at, h.distance);
      portal.show(h.portal);
      look.show(h.look);
    },
  };
}

/** What a step of the driving school shows of the physics (look.ts): its title, then the grip circle with the front's
 *  and the rear's dots and their trails, a bar with its line, or the last landing's lines; and a line of what it is. */
function createLookPanel(el: HTMLElement): { show(v: LookView | null): void } {
  const title = document.createElement('div'); title.className = 'title';
  // the circle, 120 across: the ring at 50, up for pulling, right for to the right
  const circle = svg('svg', 'circle', { viewBox: '0 0 120 120', 'aria-hidden': 'true' });
  circle.append(svg('circle', 'ring', { cx: 60, cy: 60, r: 50 }), svg('line', 'cross', { x1: 10, y1: 60, x2: 110, y2: 60 }), svg('line', 'cross', { x1: 60, y1: 10, x2: 60, y2: 110 }));
  const pull = svg('text', 'axis', { x: 60, y: 6, 'text-anchor': 'middle' }), brake = svg('text', 'axis', { x: 60, y: 120, 'text-anchor': 'middle' });
  pull.textContent = 'PULL'; brake.textContent = 'BRAKE';
  const trails = { front: svg('g', 'trail front', {}), rear: svg('g', 'trail rear', {}) };
  const dot = (cls: string, letter: string): { g: SVGGElement; c: SVGCircleElement } => {
    const g = svg('g', 'dot ' + cls, {}), c = svg('circle', '', { r: 7 }), t = svg('text', '', { 'text-anchor': 'middle', dy: 3.5 }); t.textContent = letter; g.append(c, t); return { g, c };
  };
  const front = dot('front', 'F'), rear = dot('rear', 'R');
  circle.append(pull, brake, trails.rear, trails.front, rear.g, front.g);
  const bar = document.createElement('div'); bar.className = 'meter';
  const fill = document.createElement('i'); fill.className = 'fill'; const mark = document.createElement('i'); mark.className = 'mark'; bar.append(fill, mark);
  const value = document.createElement('b'); value.className = 'value';
  const lines = document.createElement('div'); lines.className = 'lines';
  const text = document.createElement('div'); text.className = 'text';
  const note = document.createElement('div'); note.className = 'note';
  el.append(title, circle, value, bar, lines, text, note);
  // hidden until there is something to show (the advisor found it shown empty in every race)
  el.hidden = true;
  let drawn = '';
  const at = (x: number, y: number): [string, string] => [f(60 + 50 * Math.max(-1.2, Math.min(1.2, x))), f(60 - 50 * Math.max(-1.2, Math.min(1.2, y)))];
  const place = (d: { g: SVGGElement }, p: Dot | null): void => {
    d.g.style.display = p ? '' : 'none';
    if (p) { const [x, y] = at(p.x, p.y); d.g.setAttribute('transform', `translate(${x} ${y})`); d.g.classList.toggle('slide', p.sliding); }
  };
  return {
    show(v) {
      const key = v ? JSON.stringify(v) : '';
      if (key === drawn) return;
      drawn = key;
      el.hidden = !v;
      if (!v) return;
      el.dataset.kind = v.kind;
      title.textContent = v.title; note.textContent = v.note;
      circle.style.display = v.kind === 'grip' ? '' : 'none';
      bar.style.display = value.style.display = v.kind === 'meter' ? '' : 'none';
      lines.style.display = v.kind === 'landing' ? '' : 'none';
      text.textContent = v.kind === 'grip' ? v.text : '';
      if (v.kind === 'grip') {
        place(front, v.front); place(rear, v.rear);
        for (const [g, list] of [[trails.front, v.trail.front], [trails.rear, v.trail.rear]] as const)
          g.replaceChildren(...list.map(([x, y], i) => { const [cx, cy] = at(x, y); return svg('circle', '', { cx, cy, r: 2.5, opacity: f((i + 1) / (list.length + 1)) }); }));
      } else if (v.kind === 'meter') {
        fill.style.width = `${(v.share * 100).toFixed(1)}%`; fill.classList.toggle('hot', v.hot);
        mark.style.display = v.line === null ? 'none' : ''; if (v.line !== null) mark.style.left = `${(v.line * 100).toFixed(1)}%`;
        value.textContent = v.value; value.classList.toggle('hot', v.hot);
      } else lines.replaceChildren(...v.lines.map(l => { const d = document.createElement('div'); d.textContent = l; return d; }));
    },
  };
}

/** A portal's sign: "Portal · 180 m", the world past it and its gravity, and the speed called for it in a ring, as a
 *  sign of a speed limit has it, lime once the car is down to it, hot with "Brake" when it must brake now. */
function createPortal(el: HTMLElement): { show(p: PortalSign | null): void } {
  const add = (tag: string, cls: string, to: HTMLElement = el): HTMLElement => { const x = document.createElement(tag); x.className = cls; to.append(x); return x; };
  const head = add('span', 'head'), world = add('b', 'world'), gravity = add('span', 'gravity');
  const sign = add('div', 'sign'), speed = add('b', 'limit', sign); add('span', 'unit', sign).textContent = 'km/h';
  const cue = add('b', 'cue'); cue.textContent = 'Brake';
  el.hidden = true;
  let drawn = '';
  return {
    show(p) {
      const key = p ? [p.world, p.gravity, p.speed, p.metres, p.tone].join('|') : '';
      if (key === drawn) return;
      drawn = key; el.hidden = !p;
      if (!p) return;
      head.textContent = 'Portal · ' + p.metres; world.textContent = p.world; gravity.textContent = p.gravity;
      sign.hidden = !p.speed; speed.textContent = p.speed;
      el.classList.toggle('ok', p.tone === 'ok'); el.classList.toggle('brake', p.tone === 'brake');
      cue.hidden = p.tone !== 'brake';
    },
  };
}

/** The lab's panel: its rows in groups, the one that the keys are on in lime and kept in sight where the window is too
 *  low for them all, and the keys under them. */
function createLive(el: HTMLElement): { show(live: Live | null): void } {
  const list = document.createElement('div'), hint = document.createElement('div');
  list.className = 'rows'; hint.className = 'hint'; el.append(list, hint); el.hidden = true;
  let drawn: Live['rows'] | null = null;
  return {
    show(live) {
      el.hidden = !live;
      if (!live) return;
      if (hint.textContent !== live.hint) hint.textContent = live.hint;
      if (live.rows === drawn) return;
      drawn = live.rows;
      let at: HTMLElement | null = null;
      list.replaceChildren(...live.rows.flatMap(r => {
        const name = document.createElement('span'), value = document.createElement('b'), out: HTMLElement[] = [];
        if (r.group) { const g = document.createElement('i'); g.textContent = r.group; out.push(g); }
        name.textContent = r.label; value.textContent = r.value;
        if (r.on) { name.className = value.className = 'on'; at = name; }
        return [...out, name, value];
      }));
      const row = at as HTMLElement | null;
      if (row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
    },
  };
}

/** Beside the lab's panel, on the right under the clock: the setup's preview of the car as it drives, a row that a
 *  change on the panel moved flashing (src/ui/preview.ts). */
function createLivePreview(el: HTMLElement): { show(p: Live['preview']): void } {
  const title = document.createElement('i'), table = document.createElement('table'), rows = createPreviewRows(table);
  table.className = 'table'; el.append(title, table); el.hidden = true;
  return {
    show(p) {
      el.hidden = !p;
      rows.show(p ? p.table : null);
      if (p && title.textContent !== p.title) title.textContent = p.title;
    },
  };
}

/** The rev counter's dial, in its box of 200 by 150: its middle, its radius, the boost's arc's, and where its arc
 *  starts and how far it sweeps, rad, clockwise with y down: from low on the left, over the top, to low on the right,
 *  the opening at the foot for the speed's unit. Chosen by eye. */
const DIAL = { x: 100, y: 100, r: 88, boost: 76, from: 150 * Math.PI / 180, sweep: 240 * Math.PI / 180 } as const;
/** How long a lamp stays lit after its aid last acted, ms: an aid acts in bursts of a few ticks, which a lamp would
 *  flicker with. Chosen. */
const LAMP_HOLD = 250;
const xy = (r: number, share: number): [string, string] => {
  const a = DIAL.from + DIAL.sweep * share;
  return [f(DIAL.x + r * Math.cos(a)), f(DIAL.y + r * Math.sin(a))];
};
const polar = (r: number, share: number): string => xy(r, share).join(' ');
/** An arc of the dial from one share of its sweep to another, as a path. */
const arcPath = (r: number, a: number, b: number): string =>
  b <= a ? '' : `M ${polar(r, a)} A ${r} ${r} 0 ${DIAL.sweep * (b - a) > Math.PI ? 1 : 0} 1 ${polar(r, b)}`;

/** The rev counter round the speed: a track, the revs on it in lime (hot past the redline), the redline's stretch,
 *  the ticks, the turbo's boost on an arc inside it on the left; and the lamps of the anti-lock brakes and the
 *  traction control at its two ends, lit while they act. */
function createDial(el: HTMLElement): { show(revs: Revs, lamps: Lamps): void } {
  const map = svg('svg', 'dial', { viewBox: '0 0 200 150', 'aria-hidden': 'true' });
  const track = svg('path', 'track', {}), red = svg('path', 'red', {}), ticks = svg('g', 'ticks', {}), fill = svg('path', 'fill', {});
  const boostTrack = svg('path', 'track boost', { d: arcPath(DIAL.boost, 0, 0.3) }), boost = svg('path', 'fill boost', {});
  const boostName = svg('text', 'name', { x: 62, y: 64, 'text-anchor': 'middle' }); boostName.textContent = 'BOOST';
  const abs = svg('text', 'lamp', { x: 15, y: 149, 'text-anchor': 'end' }), tc = svg('text', 'lamp', { x: 185, y: 149, 'text-anchor': 'start' });
  abs.textContent = 'ABS'; tc.textContent = 'TC';
  track.setAttribute('d', arcPath(DIAL.r, 0, 1));
  map.append(track, red, ticks, fill, boostTrack, boost, boostName, abs, tc);
  el.append(map);
  let drawnDial = '', drawnRevs = '', drawnBoost = '';
  const lit = { abs: 0, tc: 0 };
  const lamp = (at: SVGTextElement, which: 'abs' | 'tc', state: string): void => {
    const now = performance.now();
    if (state === 'on') lit[which] = now;
    const shown = !state ? '' : now - lit[which] < LAMP_HOLD ? 'on' : 'idle';
    if (at.dataset.state !== shown) { at.dataset.state = shown; at.style.display = shown ? '' : 'none'; at.classList.toggle('on', shown === 'on'); }
  };
  return {
    show(revs, lamps) {
      const key = `${revs.red}|${revs.ticks.length}|${revs.boost === null}`;
      if (key !== drawnDial) {
        drawnDial = key;
        red.setAttribute('d', revs.red === null ? '' : arcPath(DIAL.r, revs.red, 1));
        ticks.replaceChildren(...revs.ticks.map(t => { const [x1, y1] = xy(DIAL.r - 7, t), [x2, y2] = xy(DIAL.r + 5, t); return svg('line', '', { x1, y1, x2, y2 }); }));
        for (const x of [boostTrack, boost, boostName]) x.style.display = revs.boost === null ? 'none' : '';
      }
      const r = f(revs.share);
      if (r !== drawnRevs) { drawnRevs = r; fill.setAttribute('d', arcPath(DIAL.r, 0, revs.share)); fill.classList.toggle('over', revs.red !== null && revs.share > revs.red); }
      const b = revs.boost === null ? '' : f(revs.boost);
      if (b !== drawnBoost) { drawnBoost = b; boost.setAttribute('d', revs.boost === null ? '' : arcPath(DIAL.boost, 0, 0.3 * revs.boost)); }
      lamp(abs, 'abs', lamps.abs); lamp(tc, 'tc', lamps.tc);
    },
  };
}

/** The car from above in lines, in a box of 60 by 100, its nose up: the body's faces (its nose, its tail and its two
 *  sides as the four edges of its outline, parted at the middle of each corner, and its underside as the floor inside
 *  them, filled, faint), the wheels with their tyres and dampers,
 *  the radiator at the front, the gearbox in the middle, the steering across the front axle and the arms at the back,
 *  each part tinted by how broken it is. Up only once anything is. */
/** The most that the floor of the car from above is filled, of its tint (chosen: it lies under the other parts). */
const FLOOR_FILL = 0.25;
function createWreck(el: HTMLElement): { show(w: Wreck | null): void } {
  const map = svg('svg', 'car', { viewBox: '0 0 60 100', 'aria-hidden': 'true' });
  const floor = svg('rect', 'part', { x: 14, y: 8, width: 32, height: 84, rx: 7 });
  floor.style.stroke = 'none';
  // the outline x 14 to 46, y 8 to 92, its corners round by 7 about (21, 15), (39, 15), (21, 85), (39, 85); 4.95 = 7 / √2
  const faces = ['M16.05 10.05A7 7 0 0 1 21 8H39A7 7 0 0 1 43.95 10.05', 'M43.95 89.95A7 7 0 0 1 39 92H21A7 7 0 0 1 16.05 89.95',
    'M16.05 89.95A7 7 0 0 1 14 85V15A7 7 0 0 1 16.05 10.05', 'M43.95 10.05A7 7 0 0 1 46 15V85A7 7 0 0 1 43.95 89.95']
    .map(d => svg('path', 'part', { d }));
  const radiator = svg('line', 'part', { x1: 20, y1: 14, x2: 40, y2: 14 }), gearbox = svg('rect', 'part', { x: 25, y: 44, width: 10, height: 14 });
  const steering = svg('line', 'part', { x1: 12, y1: 26, x2: 48, y2: 26 }), toeL = svg('line', 'part', { x1: 12, y1: 76, x2: 26, y2: 76 }), toeR = svg('line', 'part', { x1: 34, y1: 76, x2: 48, y2: 76 });
  const at = [[4, 18], [48, 18], [4, 68], [48, 68]] as const;
  const tyres = at.map(([x, y]) => svg('rect', 'part tyre', { x, y, width: 8, height: 16, rx: 1.5 }));
  const dampers = at.map(([x, y]) => svg('line', 'part', { x1: x < 30 ? x + 10 : x - 2, y1: y + 3, x2: x < 30 ? x + 10 : x - 2, y2: y + 13 }));
  map.append(floor, ...faces, radiator, gearbox, steering, toeL, toeR, ...tyres, ...dampers);
  el.append(map); el.hidden = true;
  let drawn = '';
  // each part's line (and a tyre's fill) mixed from its whole colour toward amber and then red (hud.ts: wreckTint)
  const tone = (x: SVGElement, v: number): void => {
    const { amber, hot } = wreckTint(v), mix = (whole: string): string =>
      `color-mix(in oklab, color-mix(in oklab, ${whole}, var(--amber) ${(amber * 100).toFixed(1)}%), var(--hot) ${(hot * 100).toFixed(1)}%)`;
    x.style.stroke = mix('color-mix(in srgb, var(--frost) 55%, transparent)');
    if (x.classList.contains('tyre')) x.style.fill = mix('color-mix(in srgb, var(--frost) 25%, transparent)');
  };
  // the floor: its fill in the tint, as faint as the tint's amber is of all of it, at most FLOOR_FILL
  const toneFloor = (v: number): void => {
    const { amber, hot } = wreckTint(v);
    floor.style.fill = `color-mix(in oklab, var(--amber), var(--hot) ${(hot * 100).toFixed(1)}%)`;
    floor.style.fillOpacity = (FLOOR_FILL * amber).toFixed(3);
  };
  return {
    show(w) {
      // drawn again when a part's share moves by a hundredth
      const key = w ? JSON.stringify(w, (_, v: unknown) => typeof v === 'number' ? Math.round(v * 100) : v) : '';
      if (key === drawn) return;
      drawn = key; el.hidden = !w;
      if (!w) return;
      faces.forEach((f, i) => tone(f, w.faces[i] ?? 0)); toneFloor(w.faces[4] ?? 0); tone(radiator, w.radiator); tone(gearbox, w.gearbox); tone(steering, w.steering);
      tone(toeL, w.toe[0] ?? 0); tone(toeR, w.toe[1] ?? 0);
      tyres.forEach((t, i) => tone(t, w.tyres[i] ?? 0)); dampers.forEach((d, i) => tone(d, w.dampers[i] ?? 0));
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
