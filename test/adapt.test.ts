// The eye's adaptation to the colour of the light (render/adapt.ts, BD of docs/PLAN.md), held to von Kries's law as
// it is written out again here: a gain on each of CAT02's cone responses, which sends the light's white to a grey.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WORLDS } from '../src/sim/environment.ts';
import { lightIn, luminance, placeOf } from '../src/render/light.ts';
import { ADAPT_FULL, ADAPT_NONE, ADAPT_OVER_TIME, ADAPT_PARTIAL, IDENTITY, adaptation, adaptedBy, apply, degreeOf } from '../src/render/adapt.ts';
import { ADAPT_STEPS, DEFAULT_PREFS, adaptName } from '../src/game/prefs.ts';
import type { Vec3 } from '../src/sim/util.ts';

// written again from the standards (Rec. 709 to XYZ, and CIE 159:2004's CAT02), not read from adapt.ts
const XYZ = (c: Vec3): Vec3 => [0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2], 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], 0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]];
const cones = (c: Vec3): Vec3 => { const [x, y, z] = XYZ(c); return [0.7328 * x + 0.4296 * y - 0.1624 * z, -0.7036 * x + 1.6975 * y + 0.0061 * z, 0.0030 * x + 0.0136 * y + 0.9834 * z]; };
const near = (a: Vec3, b: Vec3, eps: number, what: string): void =>
  assert.ok(a.every((x, i) => Math.abs(x - b[i]!) <= eps), `${what}: ${a.map(x => x.toFixed(5))} against ${b.map(x => x.toFixed(5))}`);
const lights = WORLDS.flatMap(w => [undefined, { weather: 'clear', hour: 'low' }, { weather: 'dust', hour: 'day' }, { weather: 'rain', hour: 'day' }]
  .map(c => ({ what: w.id + (c ? ' ' + c.weather + ' ' + c.hour : ''), L: lightIn(placeOf(w), c as Parameters<typeof lightIn>[1]) })));

test('adapting to nothing changes nothing, to the last bit; nor does a grey light at any degree', () => {
  for (const { L } of lights) assert.deepEqual(adaptation(L.white, 0), IDENTITY);
  for (const d of [0.25, 0.5, 1]) adaptation([1, 1, 1], d).forEach((x, i) => assert.ok(Math.abs(x - IDENTITY[i]!) < 1e-12, `${d}: ${x}`));
  // at night the eye adapts to the lamps, which are white
  for (const w of WORLDS) assert.deepEqual(lightIn(placeOf(w), { weather: 'clear', hour: 'night' }).white, [1, 1, 1]);
});

test('fully adapted, a white surface in full light is white on every world, and the gain is on each cone alone', () => {
  for (const { what, L } of lights) {
    const A = adaptation(L.white, 1);
    near(apply(A, L.white), [1, 1, 1], 1e-9, what);
    // von Kries: what reaches each kind of cone is scaled, and no kind takes from another. In the cones the adapted
    // picture of any colour is the colour's response by three gains alone, the same three for every colour.
    const gains = [0, 1, 2].map(k => cones(apply(A, L.white))[k]! / cones(L.white)[k]!);
    for (const c of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.5, 0.9]] as Vec3[]) near(cones(apply(A, c)), cones(c).map((x, k) => x * gains[k]!) as Vec3, 1e-9, what + ' ' + c);
  }
});

test('partly adapted, each cone\'s gain is the mean of none and all of it, and the white is exposed again', () => {
  for (const { what, L } of lights) {
    const w = cones(L.white), y = luminance(L.white), t = cones([y, y, y]);
    for (const d of [0.5, 0.2, 0.9]) {
      const A = adaptation(L.white, d), out = apply(A, L.white), c = cones(out);
      // the gains: d times the full one and 1 − d of none, by one factor for all three (the exposure)
      const g = [0, 1, 2].map(k => d * t[k]! / w[k]! + 1 - d), f = c[1]! / (w[1]! * g[1]!);
      near(c, w.map((x, k) => x * g[k]! * f) as Vec3, 1e-9, `${what} at ${d}`);
      // exposed as light.ts exposes: the white's luminance or its brightest channel at 1
      assert.ok(Math.abs(Math.max(luminance(out), ...out) - 1) < 1e-9, `${what} at ${d}: ${out}`);
    }
  }
  // what it does where it matters: Titan's noon is near white at Full, and at Partial still orange
  const titan = lights.find(l => l.what === 'titan')!.L, half = apply(adaptation(titan.white, 0.5), titan.white);
  assert.ok(titan.white[2] < 0.1 && half[2] > 0.3 && half[2] < 0.5, `${titan.white} → ${half}`);
});

test('over time the eye adapts as an eye does: a fifth at once, then half of the rest each 20 s, 90% at a minute', () => {
  const about = (x: number, y: number): void => assert.ok(Math.abs(x - y) < 1e-12, `${x}, not ${y}`);
  about(adaptedBy(0), 0.2); about(adaptedBy(20), 0.6); about(adaptedBy(60), 0.9); about(adaptedBy(-5), 0.2);
  assert.ok(adaptedBy(300) > 0.999 && adaptedBy(300) < 1);
  assert.equal(degreeOf(ADAPT_NONE, 100), 0); assert.equal(degreeOf(ADAPT_PARTIAL, 0), 0.5); assert.equal(degreeOf(ADAPT_FULL, 0), 1);
  about(degreeOf(ADAPT_OVER_TIME, 20), 0.6);
  // the page's setting: Over time as the page starts, and a name for each step
  assert.equal(DEFAULT_PREFS.adapt, ADAPT_OVER_TIME);
  assert.deepEqual(ADAPT_STEPS.map(adaptName), ['None', 'Partial', 'Full', 'Over time']);
});

test('every colour that a shader puts out goes through the adaptation', () => {
  // gl.ts: each fragment shader that encodes a colour (a 2.2 power at the end) multiplies by uAdapt; the wheels' marks
  // put out black, and the glass's through pass a share, and need none
  const src = readFileSync(new URL('../src/render/gl.ts', import.meta.url), 'utf8');
  const shaders = [...src.matchAll(/const (\w+_FS|FS) = `([\s\S]*?)`;/g)];
  assert.ok(shaders.length >= 7, 'the fragment shaders: ' + shaders.map(m => m[1]));
  for (const [, name, body] of shaders) if (/1\.0 \/ 2\.2/.test(body!)) assert.match(body!, /uAdapt \*/, name!);
});
