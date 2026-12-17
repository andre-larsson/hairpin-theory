// A portal of a portal track (game/portals.ts): the sheet between a gate's posts, which shows the world on its other side.
// What it shows is a picture of the stage there, its sky and its far land, drawn by the view once before the track is
// driven (view.ts: portalPicture), and not that stage drawn live: the picture holds one stage at a time. Until
// 2026-12-17 it was the menu's picture of the stage (src/pictures/, taken by tools/pictures.mjs). The sheet at a stage's end faces the car that comes to it, and the one at
// its start faces on along the road, so that a driver who looks back sees the world they came from, and the camera
// behind the car as it comes out has nothing in front of it. Numbers only: gl.ts has its shader.

import { TOPS, roadAt, type Gate, type Road, type Stage } from '../sim/stage.ts';

/** The portals of a stage: what is seen through the one at its start and through the one at its finish, each a picture
 *  (in the view, a texture), or null where the gate is an ordinary one. */
export interface Passage<Picture> { from: Picture | null; to: Picture | null }

/** Where a portal's picture of a stage is taken (view.ts: portalPicture), m along it from the start line: as far as the
 *  menu's pictures were taken until 2026-12-17, or this share of a shorter stage. Chosen. */
export const PORTAL_AT = 1200, PORTAL_SHARE = 0.4;
/** The place a portal's picture of a stage is taken from: the chase camera over a car on the road's middle there
 *  (camera.ts: 6.5 m behind the car and 2 m over its middle, looking at a point 5 m ahead of it and 0.7 m over it; the
 *  car's middle taken as 0.5 m over the road). The car's middle, the eye and what it looks at, m. */
export function portalEye(st: Road): { car: [number, number, number]; eye: [number, number, number]; at: [number, number, number] } {
  const p = roadAt(st, st.startS + Math.min(PORTAL_AT, PORTAL_SHARE * (st.finishS - st.startS))), y = p.y + 0.5;
  return { car: [p.x, y, p.z], eye: [p.x - p.tx * 6.5, y + 2, p.z - p.tz * 6.5], at: [p.x + p.tx * 5, y + 0.7, p.z + p.tz * 5] };
}

/** How far under the lowest of its feet a sheet goes, m, so that no gap shows over a hollow (chosen). */
const UNDER = 0.3;
/** The sheet of a gate: its four corners, from the left foot round as the side it is seen from has them (x, y, z each), and
 *  its width and height, m. */
export function portalSheet(st: Stage, kind: Gate['kind']): { corners: Float32Array; w: number; h: number } {
  const g = st.gates.find(x => x.kind === kind)!, q = g.q, side = kind === 'finish' ? 1 : -1;
  const low = Math.min(g.yl, g.yr, q.y) - UNDER, top = Math.max(g.yl, g.yr, q.y) + TOPS.gate;
  const at = (d: number, y: number): number[] => [q.x - q.tz * d, y, q.z + q.tx * d], l = -side * g.w, r = side * g.w;
  return { corners: new Float32Array([...at(l, low), ...at(r, low), ...at(r, top), ...at(l, top)]), w: 2 * g.w, h: top - low };
}
