// A stage's route, drawn: the road from above with north up, the start in lime, the finish as a small chequer, the
// splits as ticks across the road and the other ground's part, if there is one, quiet; a scale under it; and the
// road's height from the start to the finish, with the metres it climbs and descends (src/game/route.ts has the
// numbers). Its styles are in src/route.css, under the class `route` (the map alone, `route-map`, also on a stage's tile).

import { MAP, routeDrawing, type Point, type Route } from '../game/route.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Draws `route` in `el`, in place of what was there; nothing for none. */
export function drawRoute(el: HTMLElement, route: Route | null): void {
  if (!route) { el.replaceChildren(); return; }
  const d = routeDrawing(route), map = mapOf(route, d);

  // a scale: a bar of a round length, its share of the map's width
  const scale = html('p', 'route-scale'), mark = html('i', ''), what = html('span', '');
  mark.style.width = `${(d.bar.share * 100).toFixed(2)}%`; what.textContent = d.bar.metres >= 1000 ? `${d.bar.metres / 1000} km` : `${d.bar.metres} m`;
  scale.append(mark, what);

  // the height along the road, from the start to the finish
  const profile = svg('svg', 'route-profile', { viewBox: '0 0 100 10', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  profile.append(svg('polygon', 'ground', { points: `0,10 ${points(d.top)} 100,10` }), svg('polyline', 'top', { points: points(d.topFirst) }));
  if (d.topOther.length) profile.append(svg('polyline', 'top other', { points: points(d.topOther) }));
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

/** The route from above alone, as the card draws it, for a stage's tile in the menu (since 2026-12-17, where the tile
 *  had a picture of the stage). Made once for each route, and copied for each tile, as the menu draws its rows again
 *  at each key. */
export function routeMap(route: Route): SVGSVGElement {
  let map = maps.get(route);
  if (!map) { map = mapOf(route, routeDrawing(route)); maps.set(route, map); }
  return map.cloneNode(true) as SVGSVGElement;
}
const maps = new WeakMap<Route, SVGSVGElement>();

function mapOf(route: Route, d: ReturnType<typeof routeDrawing>): SVGSVGElement {
  const { start: START, chequer: CHEQUER } = MAP;
  const map = svg('svg', 'route-map', { viewBox: d.box.map(f).join(' '), role: 'img' });
  map.setAttribute('aria-label', `The route from above, north up. It climbs ${Math.round(route.up)} m and descends ${Math.round(route.down)} m.`);
  // the road, as two lines where its ground changes part of the way
  map.append(svg('polyline', 'road', { points: points(d.road) }));
  if (d.other.length) map.append(svg('polyline', 'road other', { points: points(d.other) }));
  // the splits, square across the road, edged in ink so that they show where the road winds close
  for (const [[x1, y1], [x2, y2]] of d.splits) {
    const ends = { x1: f(x1), y1: f(y1), x2: f(x2), y2: f(y2) };
    map.append(svg('line', 'split edge', ends), svg('line', 'split', ends));
  }
  // the finish, a chequer of four squares, and the start over it where the two are close
  const [fx, fy] = d.finish, [sx, sy] = d.start, finish = svg('g', 'finish', {});
  for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) finish.append(svg('rect', a === b ? 'light' : 'dark', { x: f(fx + a * CHEQUER), y: f(fy + b * CHEQUER), width: CHEQUER, height: CHEQUER }));
  finish.append(svg('rect', 'edge', { x: f(fx - CHEQUER), y: f(fy - CHEQUER), width: 2 * CHEQUER, height: 2 * CHEQUER }));
  map.append(finish, svg('circle', 'start', { cx: f(sx), cy: f(sy), r: START }));
  return map;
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
