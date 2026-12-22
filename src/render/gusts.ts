// The wind as the shaders have it (gl.ts): the gusts of sim/wind.ts as text, made of the same numbers, and the sizes of the
// streaks that it blows along the ground. Apart from gl.ts, so that the tests can hold the text to the wind.

import { GUST_WAVES } from '../sim/wind.ts';

/** The streaks that the wind blows along the ground: how long and how wide a tile of each of their two noises is, m, and
 *  how fast it goes, as a share of the wind at 10 m (what runs along the ground goes slower than the wind over it). */
export const DRIFT_TILES: readonly (readonly [long: number, wide: number, pace: number])[] = [[46, 6, 0.45], [17, 2.2, 0.6]];
// The gusts of sim/wind.ts, worked out again: which way the wind blows (xy: along x and z), its mean speed at 10 m and
// the wind that lifts what is loose (0: none), and the phases of its three waves
export const WIND = `
uniform highp vec4 uWind; uniform highp vec3 uGusts;
highp float gustAt(highp vec2 p) {
  highp float along = dot(p, uWind.xy), over = p.x * uWind.y - p.y * uWind.x;
  return ${GUST_WAVES.map(([length, across, part], i) => `${part.toFixed(4)} * sin(${(2 * Math.PI / length).toFixed(8)} * (along + ${across.toFixed(4)} * over) + uGusts[${i}])`).join(' + ')};
}`;
