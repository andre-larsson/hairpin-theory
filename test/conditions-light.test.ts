// The light of the weather and the hours (src/render/light.ts: lightIn, the layers, the lamps) and the rain's streaks
// (src/render/rain.ts), against the closed forms they are made of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FOG_VISIBILITY, KOSCHMIEDER, LAMP_CD, LAMP_SPREAD, LOW_SUN, MARS_STORM_TAU, MARS_STORM_VISIBILITY, MOON_DIR, MOON_LUX, NIGHT_WHITE_LUX, PLACES, RAIN_VISIBILITY, SUN,
  lampLux, lightAt, lightIn,
  luminance, dayOf, type Lighting, } from '../src/render/light.ts';
import { DROP_FALL, RAIN_BELOW, RAIN_HALF, RAIN_TALL, SHUTTER, createRain, stepRain } from '../src/render/rain.ts';
import type { Vec3 } from '../src/sim/util.ts';

const close = (a: number, b: number, rel: number, what: string): void => assert.ok(Math.abs(a / b - 1) < rel, `${what}: ${a}, not ${b}`);
/** The light on a level surface in full light, in the picture's units. */
const level = (L: Lighting): Vec3 => [0, 1, 2].map(c => L.sun[c]! * L.sunDir[1] + L.sky[c]!) as Vec3;
const earth = PLACES.earth!, air = earth.air!;

test('a clear day is the light as it was, on every world and under a dome, with the sun where the place has it', () => {
  for (const place of Object.values(PLACES)) for (const opt of [{}, { dome: true }, { snow: true }, { bare: true }]) {
    assert.deepEqual(lightIn(place, undefined, opt), lightAt(place, dayOf(place), opt));
    assert.deepEqual(lightIn(place, { weather: 'clear', hour: 'day' }, opt), lightAt(place, dayOf(place), opt));
  }
  // SUN on every world but LHS 1140 b, whose star stands 79.6° up (90° less 2000 km over its radius of 1.730 Earth's),
  // from the same way
  for (const [id, place] of Object.entries(PLACES)) if (id !== 'lhs1140b') assert.equal(dayOf(place), SUN, id);
  const star = dayOf(PLACES.lhs1140b!), up = 90 - 2000e3 / (1.730 * 6.3781e6) * 180 / Math.PI;
  assert.ok(Math.abs(Math.asin(star[1]) * 180 / Math.PI - up) < 0.05, 'how high: ' + Math.asin(star[1]) * 180 / Math.PI); close(Math.hypot(...star), 1, 1e-12, 'a unit vector');
  close(Math.atan2(star[0], star[2]), Math.atan2(SUN[0], SUN[2]), 1e-12, 'the way');
});

test('fog: a black object at the visibility keeps 2% of its contrast (Koschmieder), and no shadow is cast', () => {
  const L = lightIn(earth, { weather: 'fog', hour: 'day' });
  for (let c = 0; c < 3; c++) {
    const fog = L.extinction[c]! - air.tau[c]! / air.height;
    close(Math.exp(-fog * FOG_VISIBILITY), 0.02, 1e-9, 'the contrast at the visibility');
  }
  assert.ok(luminance(L.sun) < 0.05, 'too little beam for a shadow');
  // a fog of optical depth 2.6 is not quite even: its zenith is 1 − e^−τ of its horizon
  close(luminance(L.zenith), luminance(L.horizon), 0.1, 'the sky is nearly even');
  assert.equal(L.clouds, false);
  const rain = lightIn(earth, { weather: 'rain', hour: 'day' });
  close(rain.extinction[1] - air.tau[1]! / air.height, KOSCHMIEDER / RAIN_VISIBILITY, 1e-9, 'the rain\'s haze');
});

test('rain\'s overcast takes the sun\'s beam and leaves an even sky, a fraction of a clear day\'s light', () => {
  const clear = lightAt(earth, SUN), L = lightIn(earth, { weather: 'rain', hour: 'day' });
  assert.ok(luminance(L.sun) < 1e-6, 'no beam');
  close(luminance(L.zenith), luminance(L.horizon), 0.01, 'the sky is even');
  // the exposure adapts; the light itself, against a clear day's: an overcast lets through some 10 to 30%
  const share = clear.exposure / L.exposure;
  assert.ok(share > 0.1 && share < 0.35, `an overcast lets ${share.toFixed(3)} of a clear day's light through`);
});

test('a storm of dust: the optical depth and the visibility that were measured on Mars, no beam, an even and redder sky', () => {
  const mars = PLACES.mars!, DUST = { weather: 'dust', hour: 'day' } as const;
  // Mars: the air's dust and the storm's are 8.5 together, and a black object 2.7 km away keeps 2% of its contrast
  for (let c = 0; c < 3; c++) close(mars.air!.tau[c]! + mars.storm!.tau[c]!, MARS_STORM_TAU, 1e-12, 'the optical depth');
  const M = lightIn(mars, DUST), clear = lightAt(mars, SUN);
  for (let c = 0; c < 3; c++) close(Math.exp(-M.extinction[c]! * MARS_STORM_VISIBILITY), 0.02, 1e-9, 'the contrast at the visibility');
  // the beam is the sun's through all of it, by Beer-Lambert: too little for a shadow or a disc
  close(M.sun[1] / M.exposure, clear.sun[1] / clear.exposure * Math.exp(-(MARS_STORM_TAU - mars.air!.tau[1]!) / SUN[1]), 1e-9, 'the beam');
  assert.ok(luminance(M.sun) < 0.05); assert.deepEqual(M.disc, [0, 0, 0]);
  close(luminance(M.zenith), luminance(M.horizon), 0.01, 'the sky is even');
  // the dust takes more of the blue than of the red: the light is redder than a clear day's, and there is less of it
  const lit = level(M), was = level(clear);
  assert.ok(lit[0] / lit[2] > 3 * was[0] / was[2], 'redder'); assert.ok(lit[0] / lit[1] > was[0] / was[1]);
  // an orange brown, not a red alone: the green is a fifth of the red or more, and the blue falls by less than the 97%
  // that the ultraviolet fell by
  assert.ok(lit[0] / lit[1] < 5, `${(lit[0] / lit[1]).toFixed(2)} parts red to one of green`);
  assert.ok(1 - (lit[2] / M.exposure) / (was[2] / clear.exposure) < 0.97, 'the blue falls by less than the ultraviolet did');
  // the sky near the horizon reddens as in Guzewich et al.'s Figure 2, from sol 2075 (optical depth 0.78, the sun 34°
  // up) to sol 2085 (8.5, 60° up): 2.2 times against the green and 3.9 times against the blue
  const sunAt = (up: number): Vec3 => [Math.cos(up * Math.PI / 180), Math.sin(up * Math.PI / 180), 0];
  const sky = (tau: number, up: number): Vec3 => lightAt(mars, sunAt(up), { dust: { ...mars.storm!, tau: mars.air!.tau.map(t => tau - t) as Vec3 } }).horizon;
  const before = sky(0.78, 33.6), peak = sky(MARS_STORM_TAU, 60);
  close((peak[0] / peak[1]) / (before[0] / before[1]), 3.255 / 1.475, 0.05, 'red against green');
  close((peak[0] / peak[2]) / (before[0] / before[2]), 7.232 / 1.840, 0.05, 'red against blue');
  // with a low sun the storm's light is the same orange brown, a little redder, and not red alone: the colour of what
  // gets through a thick layer hardly depends on where the sun stands
  const low = level(lightIn(mars, { weather: 'dust', hour: 'low' }));
  assert.ok(low[0] / low[1] > lit[0] / lit[1] && low[0] / low[1] < 1.5 * lit[0] / lit[1], `${(low[0] / low[1]).toFixed(2)} parts red to one of green with a low sun`);
  assert.ok(low[0] / low[2] < 2 * lit[0] / lit[2]);
  const share = clear.exposure / M.exposure;
  assert.ok(share > 0.02 && share < 0.5, `the storm lets ${share.toFixed(3)} of a clear day's brightest light through`);
  // at night the storm is over the night's light, at the lamps' exposure; a place with no storm keeps its clear sky
  const night = lightIn(mars, { weather: 'dust', hour: 'night' }), clearNight = lightIn(mars, { weather: 'clear', hour: 'night' });
  assert.equal(night.exposure, clearNight.exposure); assert.equal(night.lamps, clearNight.lamps); assert.ok(level(night)[0] < level(clearNight)[0]);
  for (const id of ['earth', 'moon', 'titan', 'lhs1140b']) assert.deepEqual(lightIn(PLACES[id]!, DUST), lightAt(PLACES[id]!, dayOf(PLACES[id]!)), id);
});

test('a low sun\'s beam crosses more air, and is redder by Beer-Lambert', () => {
  const day = lightAt(earth, SUN), low = lightIn(earth, { weather: 'clear', hour: 'low' });
  assert.deepEqual(low.sunDir, LOW_SUN);
  close(Math.asin(LOW_SUN[1]) * 180 / Math.PI, 7, 1e-9, 'its elevation');
  close(Math.hypot(LOW_SUN[0], LOW_SUN[2]) / LOW_SUN[0], Math.hypot(SUN[0], SUN[2]) / SUN[0], 1e-12, 'its bearing, the day\'s');
  const ratio = (L: Lighting): number => L.sun[0] / L.sun[2];
  close(ratio(low) / ratio(day), Math.exp((air.tau[2]! - air.tau[0]!) * (1 / LOW_SUN[1] - 1 / SUN[1])), 1e-9, 'red against blue');
});

test('night: the full moon lights a white surface at MOON_LUX against the lamps\' white, and the lamps are in lux', () => {
  const L = lightIn(earth, { weather: 'clear', hour: 'night' });
  assert.deepEqual(L.sunDir, MOON_DIR);
  const white = level(L), clear = lightAt(earth, MOON_DIR);
  // the level light is the moon's: white at 1 in a day's exposure, here at MOON_LUX / NIGHT_WHITE_LUX of it
  close(white[1] / level(clear)[1], MOON_LUX / NIGHT_WHITE_LUX, 1e-9, 'moonlight');
  close(L.lamps, 1 / NIGHT_WHITE_LUX, 1e-12, 'a lux of the lamps');
  assert.equal(lightAt(earth, SUN).lamps, 0, 'by day the lamps are nothing');
  // under rain's overcast the moonlight is less by as much as the daylight is under it at that height
  const wet = lightIn(earth, { weather: 'rain', hour: 'night' }), wetDay = lightAt(earth, MOON_DIR, { layer: { tau: 30, w: 1, g: 0.85 }, haze: 0 });
  close(level(wet)[1] / white[1], (level(wetDay)[1] / wetDay.exposure) / (level(clear)[1] / clear.exposure), 1e-9, 'moonlight through the overcast');
  assert.ok(luminance(L.sun) < 0.05, 'the moon casts no shadow that can be seen');
});

test('a lamp lights by the inverse square of the distance, in a Gaussian beam', () => {
  for (const d of [5, 20, 80]) close(lampLux(d, 0, 0), LAMP_CD / (d * d), 1e-12, `on its axis at ${d} m`);
  const d = 30, across = d * Math.tan(LAMP_SPREAD[0]), up = d * Math.tan(LAMP_SPREAD[1]);
  close(lampLux(d, across, 0), LAMP_CD * Math.exp(-0.5) / (d * d + across * across), 1e-12, 'a standard deviation across');
  close(lampLux(d, 0, up), LAMP_CD * Math.exp(-0.5) / (d * d + up * up), 1e-12, 'one up');
  assert.equal(lampLux(-1, 0, 0), 0, 'nothing behind it');
  // the two lamps on a white surface square to them 100 m ahead, against the lamps' white: twice
  close(2 * lampLux(100, 0, 0) / NIGHT_WHITE_LUX, 2 * LAMP_CD / 1e4 / NIGHT_WHITE_LUX, 1e-12, 'at 100 m');
});

test('the rain falls at a 2 mm drop\'s speed, its streaks are the way it goes past the eye, and it stays around the eye', () => {
  const r = createRain(200, 7), before = Float32Array.from(r.at), dt = 0.01;
  stepRain(r, [100, 50, -20], [0, 0, 0], dt);
  for (let i = 0; i < 200; i++) {
    const y0 = before[i * 3 + 1]!, y = r.at[i * 3 + 1]!;
    if (y0 - DROP_FALL * dt >= -RAIN_BELOW) close(y0 - y, DROP_FALL * dt, 1e-5, 'it falls');
    assert.equal(r.at[i * 3], before[i * 3]);
  }
  // an eye that drives at 30 m/s: each streak is the drop's speed against the eye, times the shutter
  stepRain(r, [100, 50, -20], [0, 0, -30], 1.7);
  for (let i = 0; i < 200; i++) {
    const l = r.lines, j = i * 6, len = Math.hypot(l[j + 3]! - l[j]!, l[j + 4]! - l[j + 1]!, l[j + 5]! - l[j + 2]!);
    close(len, Math.hypot(DROP_FALL, 30) * SHUTTER, 1e-5, 'the streak');
    const x = r.at[i * 3]!, y = r.at[i * 3 + 1]!, z = r.at[i * 3 + 2]!;
    assert.ok(Math.abs(x) <= RAIN_HALF && Math.abs(z) <= RAIN_HALF && y >= -RAIN_BELOW && y < RAIN_TALL - RAIN_BELOW, 'in the box');
    assert.ok(Math.abs(l[j]! - 100 - x) < 1e-4, 'about the eye');
  }
});

test('every world has light that can be drawn at every hour: finite, none below nothing, and by night its own', () => {
  const finite = (L: Lighting, what: string): void => {
    for (const [k, v] of Object.entries(L)) for (const x of Array.isArray(v) ? v : [v]) if (typeof x === 'number') assert.ok(Number.isFinite(x) && (k === 'sunDir' || x >= 0), `${what}: ${k} is ${x}`);
  };
  for (const [id, place] of Object.entries(PLACES)) for (const hour of ['day', 'low', 'night'] as const) for (const opt of [{}, { snow: true }, { bare: true }]) {
    const L = lightIn(place, { weather: 'clear', hour }, opt);
    finite(L, `${id} ${hour}`);
    assert.ok(luminance(level(L)) > 0, `${id} ${hour}: some light`);
    assert.equal(L.lamps, hour === 'night' ? 1 / NIGHT_WHITE_LUX : 0);
  }
  // a low sun is on every world a day's light, exposed as a day: a white level surface at 1 or its brightest channel
  for (const [id, place] of Object.entries(PLACES)) { const w = level(lightIn(place, { weather: 'clear', hour: 'low' })); assert.ok(Math.max(...w) > 0.5 && Math.max(...w) < 1.0001, `${id}: ${w}`); }
  // the Moon's night is the full Earth's: 45 full moons, from a disc 3.67 times as wide
  const moon = PLACES.moon!, L = lightIn(moon, { weather: 'clear', hour: 'night' }), clear = lightAt(moon, MOON_DIR);
  close(level(L)[1] / level(clear)[1], 45 * MOON_LUX / NIGHT_WHITE_LUX, 1e-9, 'earthlight');
  close(L.sunRadius, 3.67 * lightIn(earth, { weather: 'clear', hour: 'night' }).sunRadius, 1e-12, 'the Earth\'s disc');
  assert.ok(Math.max(...L.disc) > 0);
  // Mars and Titan have the stars: no disc, and next to no light against the lamps
  for (const id of ['mars', 'titan']) {
    const N = lightIn(PLACES[id]!, { weather: 'clear', hour: 'night' });
    assert.deepEqual(N.disc, [0, 0, 0], id); assert.ok(Math.max(...level(N)) < 2e-5, `${id}: ${level(N)}`);
  }
  // Earth's night is as it was: the full moon, the size of the sun
  const E = lightIn(earth, { weather: 'clear', hour: 'night' });
  assert.equal(E.sunRadius, lightAt(earth, SUN).sunRadius); assert.ok(Math.max(...E.disc) > 0);
});
