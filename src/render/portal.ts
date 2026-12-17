// A portal of a portal track (game/portals.ts): the sheet between a gate's posts, which shows the world on its other side.
// What it shows is a picture of the stage there, its sky and its far land, drawn by the view once before the track is
// driven (view.ts: portalPicture), and not that stage drawn live: the picture holds one stage at a time. Until
// 2026-12-17 it was the menu's picture of the stage (src/pictures/, taken by tools/pictures.mjs). The sheet at a stage's end faces the car that comes to it, and the one at
// its start faces on along the road, so that a driver who looks back sees the world they came from, and the camera
// behind the car as it comes out has nothing in front of it. Numbers only: gl.ts has its shader.

import { TOPS, type Gate, type Stage } from '../sim/stage.ts';

/** The portals of a stage: what is seen through the one at its start and through the one at its finish, each a picture
 *  (in the view, a texture), or null where the gate is an ordinary one. */
export interface Passage<Picture> { from: Picture | null; to: Picture | null }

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
