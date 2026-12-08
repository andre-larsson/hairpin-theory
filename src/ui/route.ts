// A stage's route, drawn: the road from above with north up, the start in lime, the finish as a small chequer, the
// splits as ticks across the road and the other ground's part, if there is one, quiet; a scale under it; and the
// road's height from the start to the finish, with the metres it climbs and descends (src/game/route.ts has the
// numbers). Its styles are in src/route.css, under the class `route`.

import { PROFILE_LEAST, scaleBar, type Route } from '../game/route.ts';

const SVG = 'http://www.w3.org/2000/svg';
/** The map is at most as tall as it is wide: a route that runs north and south is drawn narrow in a square. A route
 *  that runs east and west keeps a strip of this share of the width, so that its marks fit. */
const TALLEST = 1, FLATTEST = 0.2;
// The map's own units: its width is 100 of them, with PAD round the road for the marks. The marks, in them: the
// start's radius, the side of one square of the finish's chequer and half a split's tick. Chosen by eye.
const PAD = 4, START = 1.5, CHEQUER = 1.6, TICK = 2.4;

type Point = [number, number];

/** Draws `route` in `el`, in place of what was there; nothing for none. */
export function drawRoute(el: HTMLElement, route: Route | null): void {
  if (!route) { el.replaceChildren(); return; }
  const [w, h] = route.size, across = Math.max(w, h / TALLEST) || 1, down = Math.max(h, across * FLATTEST);
  // from the square's units to the map's: the route in the middle of a box `across` wide and `down` tall
  const k = 100 / across, x0 = 0.5 - across / 2, y0 = 0.5 - down / 2;
  const onMap = ([u, v]: Point): Point => [(u - x0) * k, (v - y0) * k];
  const map = svg('svg', 'route-map', { viewBox: `${-PAD} ${-PAD} ${100 + 2 * PAD} ${(down * k + 2 * PAD).toFixed(2)}`, role: 'img' });
  map.setAttribute('aria-label', `The route from above, north up. It climbs ${Math.round(route.up)} m and descends ${Math.round(route.down)} m.`);

  // the road, as two lines where its ground changes part of the way
  const count = route.line.length / 2, cut = route.change ? route.change.at * (count - 1) : -1;
  const road: Point[] = [];
  for (let i = 0; i < count; i++) road.push(onMap([route.line[i * 2]!, route.line[i * 2 + 1]!]));
  const [first, rest] = splitAt(road, cut);
  map.append(svg('polyline', 'road', { points: points(first) }));
  if (rest.length) map.append(svg('polyline', 'road other', { points: points(rest) }));

  // the splits, square across the road, edged in ink so that they show where the road winds close
  route.splits.forEach((p, i) => {
    const [dx, dy] = route.splitDirs[i] ?? [1, 0], [x, y] = onMap(p), ends = { x1: f(x - dy * TICK), y1: f(y + dx * TICK), x2: f(x + dy * TICK), y2: f(y - dx * TICK) };
    map.append(svg('line', 'split edge', ends), svg('line', 'split', ends));
  });
  // the finish, a chequer of four squares, and the start over it where the two are close
  const [fx, fy] = onMap(route.finish), [sx, sy] = onMap(route.start), finish = svg('g', 'finish', {});
  for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) finish.append(svg('rect', a === b ? 'light' : 'dark', { x: f(fx + a * CHEQUER), y: f(fy + b * CHEQUER), width: CHEQUER, height: CHEQUER }));
  finish.append(svg('rect', 'edge', { x: f(fx - CHEQUER), y: f(fy - CHEQUER), width: 2 * CHEQUER, height: 2 * CHEQUER }));
  map.append(finish, svg('circle', 'start', { cx: f(sx), cy: f(sy), r: START }));

  // a scale: a bar of a round length, its share of the map's width
  const wide = route.scale * across * (100 + 2 * PAD) / 100, bar = scaleBar(wide);
  const scale = html('p', 'route-scale'), mark = html('i', ''), what = html('span', '');
  mark.style.width = `${(bar / wide * 100).toFixed(2)}%`; what.textContent = bar >= 1000 ? `${bar / 1000} km` : `${bar} m`;
  scale.append(mark, what);

  // the height along the road, from the start to the finish: a flat road fills little of it (PROFILE_LEAST)
  const fill = Math.min(1, route.rise / PROFILE_LEAST), top: Point[] = [];
  for (let i = 0; i < count; i++) top.push([i / (count - 1) * 100, 10 - route.profile[i]! * fill * 9.5]);
  const [topFirst, topRest] = splitAt(top, cut);
  const profile = svg('svg', 'route-profile', { viewBox: '0 0 100 10', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  profile.append(svg('polygon', 'ground', { points: `0,10 ${points(top)} 100,10` }), svg('polyline', 'top', { points: points(topFirst) }));
  if (topRest.length) profile.append(svg('polyline', 'top other', { points: points(topRest) }));
  const figures = html('dl', 'route-figures');
  for (const [label, m] of [['Climb', route.up], ['Descent', route.down]] as const) {
    const row = html('div', ''), dt = html('dt', ''), dd = html('dd', '');
    dt.textContent = label; dd.textContent = `${Math.round(m)} m`;
    row.append(dt, dd); figures.append(row);
  }
  const height = html('div', 'route-height');
  height.append(profile, figures);

  const box = html('div', 'route');
  box.append(map, scale, height);
  el.replaceChildren(box);
}

/** The points before a place `cut` samples along them and the points from there on, the place itself in both; for no
 *  place (below 0), all of them and none. */
function splitAt(p: Point[], cut: number): [Point[], Point[]] {
  if (cut < 0 || p.length < 2) return [p, []];
  const i = Math.min(Math.floor(cut), p.length - 2), t = cut - i, a = p[i]!, b = p[i + 1]!;
  const there: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return [[...p.slice(0, i + 1), there], [there, ...p.slice(i + 1)]];
}

const f = (x: number): string => x.toFixed(2);
const points = (p: Point[]): string => p.map(([x, y]) => f(x) + ',' + f(y)).join(' ');
function svg<K extends keyof SVGElementTagNameMap>(name: K, cls: string, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, name);
  if (cls) e.setAttribute('class', cls);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
function html<K extends keyof HTMLElementTagNameMap>(name: K, cls: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(name);
  if (cls) e.className = cls;
  return e;
}
