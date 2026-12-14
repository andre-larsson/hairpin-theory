// The light of each world (src/render/light.ts) against the closed forms it is made of, and the far land
// (src/render/far-land.ts) against the land of the stage that it carries on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOW_SUN, PLACES, RGB_UM, SOLAR_CONSTANT, SURROUND, beamThrough, henyeyGreenstein, lightAt, luminance, twoStream, type Lighting } from '../src/render/light.ts';
import { rng } from '../src/sim/util.ts';
import { shadowBox } from '../src/render/shadow-box.ts';
import { FAR_REACH, buildFarLand } from '../src/render/far-land.ts';
import { DOME_STAGES, MOUNTAIN_STAGES, STAGES, gridH } from '../src/sim/stage.ts';
import { vnorm, type Vec3 } from '../src/sim/util.ts';
import { generateStage } from '../src/sim/world.ts';

const SUN = vnorm([0.42, 0.78, 0.46]), mu = SUN[1];
const close = (a: number, b: number, rel: number, what: string): void => assert.ok(Math.abs(a / b - 1) < rel, `${what}: ${a}, not ${b}`);
const level = (L: Lighting): Vec3 => [0, 1, 2].map(c => L.sun[c]! * mu + L.sky[c]!) as Vec3;

test('the sun\'s light falls with the square of the distance, and air takes from its beam by Beer-Lambert', () => {
  const moon = lightAt(PLACES.moon!, SUN), earth = lightAt(PLACES.earth!, SUN), mars = lightAt(PLACES.mars!, SUN), titan = lightAt(PLACES.titan!, SUN);
  for (let c = 0; c < 3; c++) {
    close(moon.sun[c]! / moon.exposure, SOLAR_CONSTANT, 1e-12, 'the Moon, no air');
    close(earth.sun[c]! / earth.exposure, SOLAR_CONSTANT * Math.exp(-PLACES.earth!.air!.tau[c]! / mu), 1e-12, 'Earth');
    close(mars.sun[c]! / mars.exposure, SOLAR_CONSTANT / 1.524 ** 2 * Math.exp(-0.6 / mu), 1e-12, 'Mars');
    close(titan.sun[c]! / titan.exposure, SOLAR_CONSTANT / 9.58 ** 2 * Math.exp(-PLACES.titan!.air!.tau[c]! / mu), 1e-12, 'Titan');
  }
  // the molecules of Earth's air at sea level, 550 nm: 0.097 (Hansen & Travis); blue goes four times as deep as red
  const air = PLACES.earth!.air!;
  assert.ok(air.tau[2] > air.tau[1] && air.tau[1] > air.tau[0] && RGB_UM[2] < RGB_UM[0]);
  // Titan's haze: 8 at 0.55 µm
  close(PLACES.titan!.air!.tau[1], 8, 1e-12, 'Titan at 0.55 µm');
});

test('the two-stream layer keeps the light that it does not absorb, and is clear where it is thin', () => {
  for (const [tau, g] of [[0.1, 0], [1, 0.6], [8, 0.65], [30, 0]] as const) {
    const t = twoStream(tau, 1, g);
    close(t.t + t.r, 1, 1e-9, `no absorption, τ ${tau}: transmitted and reflected`);
    const a = twoStream(tau, 0.9, g);
    assert.ok(a.t + a.r < 1 && a.t < t.t, `absorption, τ ${tau}`);
  }
  assert.deepEqual(twoStream(0, 0.9, 0.5), { t: 1, r: 0 });
  // a thin layer that does not absorb sends back about half of what it scatters (γ1 τ: (1 - g) τ in this limit)
  close(1 - twoStream(0.01, 1, 0).t, 0.01, 0.01, 'thin');
  // Henyey-Greenstein is a probability over the sphere
  for (const g of [0, 0.5, 0.673]) { let s = 0; const n = 20000; for (let i = 0; i < n; i++) { const c = -1 + (i + 0.5) * 2 / n; s += henyeyGreenstein(c, g) * 2 * Math.PI * 2 / n; } close(s, 1, 1e-3, 'phase function g ' + g); }
});

/** A Monte Carlo count: the share of the photons of a beam, coming in at the cosine `mu0`, that leave a layer of
 *  optical depth `tau` at its bottom, scattered by Henyey-Greenstein's function with the asymmetry g and kept with
 *  the albedo w at each scattering (carried as a weight). Nothing comes back from below. */
function photonsThrough(tau: number, w: number, g: number, mu0: number, n: number, next: () => number): number {
  let through = 0;
  for (let i = 0; i < n; i++) {
    let z = 0, uz = mu0, ux = Math.sqrt(1 - mu0 * mu0), uy = 0, weight = 1;
    for (;;) {
      z += -Math.log(1 - next()) * uz;
      if (z >= tau) { through += weight; break; }
      if (z < 0) break;
      weight *= w;
      if (weight < 1e-6) break;
      const xi = next(), ct = g === 0 ? 2 * xi - 1 : (1 + g * g - ((1 - g * g) / (1 - g + 2 * g * xi)) ** 2) / (2 * g);
      const st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * Math.PI * next(), cp = Math.cos(ph), sp = Math.sin(ph);
      if (Math.abs(uz) > 0.99999) { ux = st * cp; uy = st * sp; uz = ct * Math.sign(uz); }
      else { const d = Math.sqrt(1 - uz * uz), nx = st * (ux * uz * cp - uy * sp) / d + ux * ct, ny = st * (uy * uz * cp + ux * sp) / d + uy * ct; uz = -st * cp * d + uz * ct; ux = nx; uy = ny; }
    }
  }
  return through / n;
}

test('what gets through a layer from a beam: all of it with no layer, the closed form with no absorption, and a Monte Carlo count', () => {
  assert.equal(beamThrough(0, 0.9, 0.5, 0.5), 1);
  for (const [tau, w, g, mu] of [[0.3, 0.9, 0.5, 0.78], [8.5, 0.92, 0.673, 0.12], [30, 1, 0.85, 0.02], [1500, 0.99, 0.85, 0.02]] as const) {
    const t = beamThrough(tau, w, g, mu);
    assert.ok(t >= Math.exp(-tau / mu) && t <= 1 && Number.isFinite(t), `τ ${tau}: no less than the beam itself, no more than all: ${t}`);
    assert.ok(beamThrough(tau, w - 0.05, g, mu) < t, 'less with more absorption');
  }
  // no absorption: the closed form, which the form for an absorbing layer goes to
  for (const [tau, g, mu] of [[1, 0.6, 0.5], [30, 0.85, 0.78], [0.3, 0, 0.12]] as const) {
    const ts = (1 - g * g) * tau, gs = g / (1 + g);
    close(beamThrough(tau, 1, g, mu), ((2 / 3 + mu) + (2 / 3 - mu) * Math.exp(-ts / mu)) / (4 / 3 + (1 - gs) * ts), 1e-12, 'no absorption');
    close(beamThrough(tau, 1 - 2e-7, g, mu), beamThrough(tau, 1, g, mu), 1e-4, 'the limit');
  }
  // no jump where kμ passes 1
  for (const w of [0.5, 0.7, 0.9]) for (let mu = 0.3, was = beamThrough(3, w, 0.3, 0.3); mu <= 1; mu += 0.0005) { const t = beamThrough(3, w, 0.3, mu); assert.ok(Math.abs(t - was) < 2e-3, `w ${w} μ ${mu}`); was = t; }
  // against the photons: the air of Earth and Mars, the storm of Mars, Titan's haze, a fog and a raincloud, with the
  // sun 51° up, 30° up and 7° up. The limits leave room for the count's own scatter, 1 to 2% with 40,000 photons: counted
  // with 400,000 the form is within 3% with the sun high (5% where less than a twentieth gets through), 8% at 30°, and
  // 2 to 21% over at 7°
  const next = rng(7), cases: [string, number, number, number][] = [
    ['Earth, green', 0.29, 0.997, 0.47], ['Mars, red', 0.6, 0.975, 0.673], ['Mars, blue', 0.6, 0.69, 0.673], ['the storm, red', 8.5, 0.975, 0.673],
    ['the storm, green', 8.5, 0.92, 0.673], ['the storm, blue', 8.5, 0.87, 0.673], ['Titan, green', 8, 0.93, 0.65], ['fog', 2.9, 1, 0.85], ['a raincloud', 30, 1, 0.85],
  ];
  for (const [mu, loose] of [[0.777, 0.2], [0.5, 0.2], [0.122, 0.3]] as const) for (const [name, tau, w, g] of cases) {
    const counted = photonsThrough(tau, w, g, mu, 40000, next), t = beamThrough(tau, w, g, mu);
    close(t, counted, mu > 0.7 && counted > 0.05 ? 0.07 : loose, `${name}, the sun at μ ${mu}`);
  }
  // so a low sun's light under the storm of Mars is not red alone, as the old slant depth had it (green a millionth)
  const storm = lightAt(PLACES.mars!, LOW_SUN, { dust: PLACES.mars!.storm! }), lv = level(storm);
  assert.ok(lv[1] > 0.1 * lv[0] && lv[2] > 0.02 * lv[0], `${lv}`);
});

test('each world has the light its air gives: a black sky with no air, a blue one on Earth, butterscotch on Mars, orange on Titan', () => {
  const moon = lightAt(PLACES.moon!, SUN), earth = lightAt(PLACES.earth!, SUN), mars = lightAt(PLACES.mars!, SUN), titan = lightAt(PLACES.titan!, SUN);
  const share = (L: Lighting): number => luminance(L.sky) / luminance(level(L));
  // with no air: no sky, no haze, and in the shade only the light of the lit land, from below and from the share of
  // the sky that it takes (SURROUND)
  assert.deepEqual([moon.zenith, moon.horizon, moon.extinction], [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  const ground = PLACES.moon!.ground, lv = level(moon);
  for (let c = 0; c < 3; c++) {
    close(moon.ground[c]!, ground[c]! * lv[c]!, 1e-12, 'the Moon\'s ground lights from below');
    close(moon.sky[c]!, SURROUND * ground[c]! * lv[c]!, 1e-12, 'and from the edge of land above');
  }
  close(moon.skyShare, SURROUND * luminance(moon.ground) / luminance(lv), 1e-12, 'the sky\'s share on the Moon');
  assert.ok(moon.skyShare < 0.02);
  // the sky's share of the light: about a fifth on a clear day on Earth, nearly half under Mars's dust, all of it on Titan
  for (const L of [earth, mars, titan]) close(L.skyShare, share(L), 1e-12, 'skyShare');
  assert.ok(share(earth) > 0.1 && share(earth) < 0.3, 'Earth ' + share(earth));
  assert.ok(share(mars) > 0.35 && share(mars) < 0.5, 'Mars ' + share(mars));
  assert.ok(share(titan) > 0.99, 'Titan ' + share(titan));
  // colours
  assert.ok(earth.zenith[2] / earth.zenith[0] > earth.horizon[2] / earth.horizon[0] && earth.zenith[2] > earth.zenith[0] * 2, 'Earth: blue overhead, paler at the horizon');
  assert.ok(mars.horizon[0] > mars.horizon[1] * 1.2 && mars.horizon[1] > mars.horizon[2], 'Mars: butterscotch');
  assert.ok(titan.sky[0] > titan.sky[1] * 1.5 && titan.sky[1] > titan.sky[2] * 3, 'Titan: orange');
  // what is far fades: tens of kilometres of visibility (Koschmieder: 3.912 / β) where there is air, none to lose on the Moon
  for (const L of [earth, mars, titan]) { const km = 3.912 / L.extinction[1] / 1000; assert.ok(km > 20 && km < 150, 'visibility ' + km); }
  // the land bends away by d² / 2R
  close(moon.curvature, 1 / (2 * 1.7374e6), 1e-12, 'curvature');
});

test('the exposure puts a white level surface in full light at 1.0, without burning a colour out', () => {
  for (const [id, place] of Object.entries(PLACES)) for (const opt of [{}, { dome: true }, { snow: true }]) {
    const L = lightAt(place, SUN, opt), lv = level(L);
    close(Math.max(luminance(lv), ...lv), 1, 1e-9, id + ' ' + JSON.stringify(opt));
    assert.ok(lv.every(x => x <= 1 + 1e-9), id);
  }
});

test('under a dome the light is the world\'s, through clear glass, in clean air: the Moon\'s black sky, Titan\'s orange one', () => {
  for (const [id, place] of Object.entries(PLACES)) {
    const L = lightAt(place, SUN, { dome: true }), O = lightAt(place, SUN);
    // the beam, the sky, the sky's colours and the sun's disc are the open's, and so is the exposure
    for (const k of ['sun', 'sky', 'ground', 'zenith', 'horizon', 'aureole', 'disc', 'exposure', 'clouds'] as const) assert.deepEqual(L[k], O[k], `${id}: ${k}`);
    // the haze over a distance is the clean air's inside: Rayleigh's, as at sea level, over 8.4 km of height
    assert.ok(3.912 / L.extinction[1] > 200e3, id + ': the far wall is clear');
  }
  const moon = lightAt(PLACES.moon!, SUN, { dome: true }), titan = lightAt(PLACES.titan!, SUN, { dome: true });
  assert.ok(moon.zenith.every(x => x === 0) && moon.horizon.every(x => x === 0) && luminance(moon.sun) > 0.5, 'the Moon: a black sky and the sun\'s beam');
  assert.ok(titan.zenith[0] > 2 * titan.zenith[2] && titan.horizon[0] > 2 * titan.horizon[2], 'Titan: an orange sky, ' + titan.zenith);
});

test('the far land carries the stage\'s land out to 6 km, under it where they meet, with no hole', () => {
  for (const def of [...STAGES, ...MOUNTAIN_STAGES]) {      // the mountain stage: its valley's walls stand tall where the two meet
    const st = generateStage(def), far = buildFarLand(st)!, n = far.mesh.nv, f = new Float32Array(far.mesh.verts.buffer, far.mesh.verts.byteOffset, n * 8);
    let minX = Infinity, maxX = -Infinity, under = 0, met = 0;
    for (let i = 0; i < n; i++) {
      const x = f[i * 8]!, y = f[i * 8 + 1]!, z = f[i * 8 + 2]!;
      assert.ok(Number.isFinite(y), def.id);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      const h = gridH(st, x, z);
      if (h === h) { met++; if (y < h - 1) under++; }
    }
    assert.ok(minX <= -FAR_REACH && maxX >= st.sizeX + FAR_REACH - 50, def.id + ': out to 6 km');
    assert.ok(met > 100 && under === met, `${def.id}: under the stage's land where they meet (${under} of ${met})`);
    assert.ok(far.chunks.length > 50 && far.chunks.every(c => c.count > 0 && c.count % 3 === 0), def.id);
  }
  assert.equal(buildFarLand(generateStage(DOME_STAGES[0]!)), null, 'under a dome the shell hides it');
});

test('the sun\'s shadow map: a box along the beam around the point, its middle snapped to the texels across the beam', () => {
  const size = 2048, half = 110, depth = 1200, texel = 2 * half / size;
  for (const sun of [SUN, vnorm([0, 1, 0]), vnorm([-0.9, 0.2, 0.1])]) {
    const at: Vec3 = [1234.567, 89.1, -4321.09], b = shadowBox(at, sun, half, depth, size);
    const dot = (a: Vec3, c: Vec3): number => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    // an orthonormal basis that looks along the light
    for (const [u, v, want] of [[b.fwd, b.fwd, 1], [b.up, b.up, 1], [b.right, b.right, 1], [b.fwd, b.up, 0], [b.fwd, b.right, 0], [b.up, b.right, 0]] as const) assert.ok(Math.abs(dot(u, v) - want) < 1e-12);
    assert.ok(Math.abs(dot(b.fwd, sun) + 1) < 1e-12, 'it looks the way the light goes');
    // snapped across the beam, and within a texel of the point; along the beam, the point's own depth
    for (const axis of [b.right, b.up]) {
      const k = dot(b.middle, axis) / texel;
      assert.ok(Math.abs(k - Math.round(k)) < 1e-6, 'on a texel');
      assert.ok(Math.abs(dot(b.middle, axis) - dot(at, axis)) <= texel / 2 + 1e-9, 'near the point');
    }
    assert.ok(Math.abs(dot(b.middle, b.fwd) - dot(at, b.fwd)) < 1e-9);
    // the eye stands half the depth back toward the sun
    assert.ok(Math.abs(Math.hypot(b.eye[0] - b.middle[0], b.eye[1] - b.middle[1], b.eye[2] - b.middle[2]) - depth / 2) < 1e-9);
    // a move of less than half a texel across the beam leaves the box where it is
    const nudge = texel * 0.2, moved = shadowBox([at[0] + b.right[0] * nudge, at[1] + b.right[1] * nudge, at[2] + b.right[2] * nudge], sun, half, depth, size);
    const k0 = Math.round(dot(b.middle, b.right) / texel), k1 = Math.round(dot(moved.middle, b.right) / texel);
    assert.ok(Math.abs(k1 - k0) <= 1, 'at most a texel');
  }
});
