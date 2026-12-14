// The gloss of the car's paint (src/render/brdf.ts), which the world's fragment shader computes for each pixel: the
// closed forms of the microfacet model, and what it shows on each world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { F0_GLOSS, PAINT_GLOSS, WET, envShare, fresnel0, ggx, gloss, schlick, skyAt, specular, wetShare, wetness } from '../src/render/brdf.ts';
import { PLACES, lightAt, luminance } from '../src/render/light.ts';
import type { Vec3 } from '../src/sim/util.ts';

const near = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
const SUN = ((): Vec3 => { const s: Vec3 = [0.4, Math.sin(51 * Math.PI / 180), 0.5], l = Math.hypot(...s); return [s[0] / l, s[1] / l, s[2] / l]; })();
const UP: Vec3 = [0, 1, 0];
/** The integral over the hemisphere of the light's directions, by the midpoint rule in θ and φ. */
const hemisphere = (f: (l: Vec3, cos: number) => number, n = 300): number => {
  let sum = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2 * n; j++) {
    const th = (i + 0.5) / n * Math.PI / 2, ph = (j + 0.5) / n * Math.PI, c = Math.cos(th), s = Math.sin(th);
    sum += f([s * Math.cos(ph), c, s * Math.sin(ph)], c) * s * (Math.PI / 2 / n) * (Math.PI / n);
  }
  return sum;
};

test('Fresnel: 4% at normal incidence for glass and a clear coat, all of it at grazing incidence', () => {
  near(fresnel0(1.5), 0.04, 1e-15, 'n = 1.5');
  assert.equal(F0_GLOSS, fresnel0(1.5));
  near(schlick(0.04, 1), 0.04, 1e-15, 'normal'); near(schlick(0.04, 0), 1, 1e-15, 'grazing');
  // Schlick against Fresnel's own equations for unpolarised light, n = 1.5: within two hundredths up to 70°
  for (const deg of [10, 30, 45, 60, 70]) {
    const i = deg * Math.PI / 180, t = Math.asin(Math.sin(i) / 1.5), rs = (Math.sin(i - t) / Math.sin(i + t)) ** 2, rp = (Math.tan(i - t) / Math.tan(i + t)) ** 2;
    near(schlick(0.04, Math.cos(i)), (rs + rp) / 2, 0.02, `at ${deg}°`);
  }
});

test('GGX: the projected area of the microfacets is the surface\'s, and the gloss never sends back more than comes', () => {
  for (const alpha of [0.02, 0.1, 0.3, 1]) near(hemisphere((_h, c) => ggx(alpha, c) * c, alpha < 0.05 ? 1200 : 300), 1, 0.01, `α = ${alpha}`);
  for (const roughness of [0.15, 0.5, 0.9]) for (const nv of [0.1, 0.2, 0.5, 1]) {
    const v: Vec3 = [Math.sqrt(1 - nv * nv), nv, 0];
    const back = hemisphere((l, c) => specular(1, roughness, UP, l, v) * c);
    assert.ok(back <= 1.001, `roughness ${roughness}, n·v ${nv}: ${back}`);
    // and Karis's fit of the same integral for the paint's gloss: within 0.006 of it seen square on, 0.07 down to a
    // glance of n·v = 0.2, and 0.17 at n·v = 0.1, where it overstates the smooth coat's mirror
    const paint = hemisphere((l, c) => specular(F0_GLOSS, roughness, UP, l, v) * c);
    near(envShare(F0_GLOSS, roughness, nv), paint, nv === 1 ? 0.006 : nv >= 0.2 ? 0.07 : 0.17, `the fit, roughness ${roughness}, n·v ${nv}`);
  }
});

test('a perfect mirror that faces up shows the sky\'s zenith as the sky draws it, and one that faces down the ground', () => {
  for (const [id, place] of Object.entries(PLACES)) for (const dome of [false, true]) {
    const L = lightAt(place, SUN, { dome });
    for (let c = 0; c < 3; c++) near(skyAt(L, UP)[c]!, L.zenith[c]!, 1e-12, `${id}: the zenith`);
    const up = gloss(L, 1, 0, UP, UP), down = gloss(L, 1, 0, [0, -1, 0], [0, -1, 0]);
    for (let c = 0; c < 3; c++) { near(up[c]!, L.zenith[c]!, 1e-12, `${id} up`); near(down[c]!, L.ground[c]!, 1e-12, `${id} down`); }
  }
});

test('the paint mirrors each world\'s sky: none on the Moon; the sun\'s glint burns out where its disc is bright, and is faint red on Titan', () => {
  const mirror: Vec3 = [-SUN[0], SUN[1], -SUN[2]], aside: Vec3 = [-SUN[2], 0.6, SUN[0]];
  const at = (id: string, v: Vec3): Vec3 => { const L = lightAt(PLACES[id]!, SUN, {}); return gloss(L, PAINT_GLOSS.f0, PAINT_GLOSS.roughness, UP, v.map(x => x / Math.hypot(...v)) as Vec3); };
  // away from the sun's mirror angle a level roof shows the sky: nothing on the Moon but the glint's far tail (a
  // thousandth of white is not seen), a blue sky on Earth
  assert.ok(Math.max(...at('moon', aside)) < 1e-3, 'the Moon: ' + at('moon', aside));
  const earth = at('earth', aside); assert.ok(earth[2] > earth[0] && luminance(earth) > 0.002 && luminance(earth) < 0.05, 'Earth: ' + earth);
  // at the mirror angle: the sun's reflection, far brighter than white, where the sun's disc is bright
  for (const id of ['earth', 'moon', 'mars']) assert.ok(Math.min(...at(id, mirror)) > 5, `${id}: ${at(id, mirror)}`);
  const titan = at('titan', mirror); assert.ok(titan[0] < 0.2 && titan[0] > 5 * titan[2], 'Titan: ' + titan);
  // under a dome's clear glass the sun's glint is as in the open
  const L = lightAt(PLACES.moon!, SUN, { dome: true }), g = gloss(L, PAINT_GLOSS.f0, PAINT_GLOSS.roughness, UP, mirror);
  assert.deepEqual(g, gloss(lightAt(PLACES.moon!, SUN), PAINT_GLOSS.f0, PAINT_GLOSS.roughness, UP, mirror), 'a dome: ' + g);
});

test('the rain\'s water: the gloss goes with how wet a surface is, and the ground mirrors little at a glance', () => {
  // the smoothstep written out again: none at a normal that rises 0.3, all at 0.8, half way at 0.55
  near(wetness(0.3), 0, 0, 'at 0.3'); near(wetness(0.8), 1, 0, 'at 0.8'); near(wetness(0.55), 0.5, 1e-15, 'half way');
  near(wetness(0.2), 0, 0, 'steeper'); near(wetness(1), 1, 0, 'level');
  // a surface barely wet has barely any gloss: no step where the wet begins (until 2026-12-14 it had all of it)
  for (const nv of [0.02, 0.2, 1]) {
    near(wetShare(0, 0, nv), 0, 0, `dry, n·v ${nv}`);
    near(wetShare(1e-3, 0, nv), 1e-3 * envShare(WET.f0, WET.road, nv), 1e-18, `barely wet, n·v ${nv}`);
  }
  // water's reflectance square on: ((1.33 − 1) / (1.33 + 1))² = 0.020
  near(fresnel0(1.33), WET.f0, 1e-4, 'n = 1.33');
  // at a glance a road's film mirrors near half the sky, as a wet road shines; the ground under a tenth of it
  assert.ok(wetShare(1, 0, 0.02) > 0.4, `road ${wetShare(1, 0, 0.02)}`);
  assert.ok(wetShare(1, 1, 0.02) < 0.1, `ground ${wetShare(1, 1, 0.02)}`);
  // and square on, either sends back about water's 2%
  near(wetShare(1, 0, 1), WET.f0, 0.01, 'road square on'); near(wetShare(1, 1, 1), WET.f0, 0.03, 'ground square on');
});
