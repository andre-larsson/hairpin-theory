// The wind over a stage (src/sim/wind.ts) and what the picture does with it: its rise over the ground against the
// logarithm written out again, its gusts against a pattern that travels unchanged, what it lifts against the balance of
// the air's push and the weight; the dust, the sand and the rain that go along with it; and the dust devils of Mars
// (src/render/devils.ts) on the land that the picture has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, inConditions, type Environment } from '../src/sim/environment.ts';
import { DOME_STAGES, STAGES, gridH, type Stage } from '../src/sim/stage.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { GUST, GUST_WAVES, MARS_KEEPS, SAND_LIFTS, SNOW_LIFTS, gustAt, liftWind, meanWind, share, windAt, windOf, windTime, type Wind } from '../src/sim/wind.ts';
import { generateStage } from '../src/sim/world.ts';
import { DEVILS, DEVIL_PUFFS, DEVIL_STANDS, DEVIL_TIME, createDevils, devilAt, hasDevils, standDevils } from '../src/render/devils.ts';
import { createDust, dustAir, dustOf, stepDust } from '../src/render/dust.ts';
import { FAR_CELL, FAR_REACH, buildFarLand } from '../src/render/far-land.ts';
import { WIND } from '../src/render/gusts.ts';
import { DROP_FALL, SHUTTER, createRain, stepRain } from '../src/render/rain.ts';
import { createSand, sandOf, stepSand } from '../src/render/sand.ts';

const close = (a: number, b: number, rel: number, what: string): void => assert.ok(Math.abs(a / b - 1) < rel, `${what}: ${a}, not ${b}`);
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
const GRAVEL = STAGES[0]!, SNOW = STAGES[1]!;
const gravel = generateStage(GRAVEL), snow = generateStage(SNOW), mars = generateStage(GRAVEL, MARS.land);
/** The least and the most of the gusts over a stretch of country, and their mean. */
function gusts(w: Wind): { lo: number; hi: number; mean: number } {
  let lo = Infinity, hi = -Infinity, sum = 0, n = 0;
  for (let x = 0; x < 4000; x += 13) for (let z = 0; z < 4000; z += 17) { const g = gustAt(w, x, z); lo = Math.min(lo, g); hi = Math.max(hi, g); sum += g; n++; }
  return { lo, hi, mean: sum / n };
}

test('the wind rises from the ground by the logarithm of the height over its roughness, and is the mean at 10 m', () => {
  for (const [w, z0] of [[windOf(gravel, EARTH), 0.03], [windOf(snow, EARTH), 0.003]] as const) {
    assert.equal(w.rough, z0); close(share(w, 10), 1, 1e-12, 'at 10 m'); assert.equal(share(w, 0), 0, 'none at the ground');
    for (const h of [0.1, 1, 4, 80]) close(share(w, h), Math.log(1 + h / z0) / Math.log(1 + 10 / z0), 1e-12, `at ${h} m`);
  }
  // over a long way the gusts take as much as they give, so the mean of the wind is its mean
  const w = windOf(gravel, EARTH), v: Vec3 = [0, 0, 0]; let on = 0, over = 0, n = 0;
  for (let x = 0; x < 6000; x += 13) for (let z = 0; z < 6000; z += 17) { windAt(w, x, z, 10, v); on += v[0] * w.to[0] + v[2] * w.to[1]; over += v[0] * w.to[1] - v[2] * w.to[0]; n++; }
  close(on / n, w.speed, 0.01, 'along it'); near(over / n, 0, 0.02 * w.speed, 'across it');
  close(Math.hypot(...w.to), 1, 1e-12, 'its way is of length 1');
});

test('the gusts travel with the mean wind and do not change on the way, and are a function of the time alone', () => {
  close(GUST_WAVES.reduce((s, x) => s + x[2], 0), 1, 1e-12, 'the waves\' parts');
  const w = windOf(gravel, EARTH), then = windOf(gravel, EARTH);
  for (const t of [0.5, 7, 400, 9000]) {
    windTime(w, t); windTime(then, 0);
    for (const [x, z] of [[0, 0], [310, 1200], [-50, 77]] as const) near(gustAt(w, x + w.to[0] * w.speed * t, z + w.to[1] * w.speed * t), gustAt(then, x, z), 1e-8, `after ${t} s`);
  }
  // a replay goes back: the wind at a time does not depend on the times asked before it
  windTime(w, 5000); windTime(w, 12); windTime(then, 12);
  assert.deepEqual([...w.phase], [...then.phase]);
  const g = gusts(w);
  assert.ok(g.lo > -1 && g.lo < -0.9 && g.hi < 1 && g.hi > 0.9, `from ${g.lo} to ${g.hi}`); near(g.mean, 0, 0.01, 'their mean');
});

test('how strong it is: none with no air, a breath under a dome, Titan\'s as Huygens measured it, a storm on Mars as Perseverance did', () => {
  const v: Vec3 = [1, 1, 1];
  assert.equal(meanWind(MOON, 'gravel', false), 0);
  assert.deepEqual(windAt(windOf(generateStage(GRAVEL, MOON.land), MOON), 10, 20, 5, v), [0, 0, 0]);
  assert.ok(meanWind(TITAN, 'gravel', false) >= 0.3 && meanWind(TITAN, 'gravel', false) <= 1);
  const storm = inConditions(MARS, { weather: 'dust', hour: 'day' });
  close(meanWind(storm, 'gravel', false) * (1 + GUST), 22, 0.03, 'the storm\'s strongest gust');
  assert.ok(meanWind(MARS, 'gravel', false) * (1 + GUST) < 12.1);
  const domed = generateStage(DOME_STAGES[0]!, MOON.land);
  assert.equal(windOf(domed, EARTH).speed, 1); assert.equal(windOf(domed, EARTH).lift, Infinity, 'nothing streams under a dome');
});

test('what lies loose is lifted where the air\'s push on a grain is to its weight as it is on Earth', () => {
  // ρ U² / g is the same on every world, for the same grains (Mars's, by what keeps sand moving there, a share of it)
  const push = (env: Environment, u: number): number => env.airDensity * u * u / env.gravity;
  for (const isSnow of [false, true]) {
    const earth = push({ ...EARTH, airDensity: 1.2 }, isSnow ? SNOW_LIFTS : SAND_LIFTS);
    for (const env of [EARTH, TITAN, LHS_1140_B]) close(push(env, liftWind(env, isSnow)), earth, 1e-9, env.id);
    close(push(MARS, liftWind(MARS, isSnow)), earth * MARS_KEEPS ** 2, 1e-9, 'Mars');
  }
  assert.equal(liftWind(MOON, false), Infinity);
  // so it streams on the snow stages in the gusts and not in the lulls, in a storm on Mars, and on LHS 1140 b; and not on
  // Earth's gravel, nor on Mars on a clear day, nor on Titan
  const most = (w: Wind): number => w.speed * (1 + GUST), least = (w: Wind): number => w.speed * (1 - GUST);
  const w = windOf(snow, EARTH); assert.ok(most(w) > w.lift && least(w) < w.lift);
  const s = windOf(mars, inConditions(MARS, { weather: 'dust', hour: 'day' })); assert.ok(most(s) > 1.4 * s.lift, 'the storm');
  const l = windOf(generateStage(GRAVEL, LHS_1140_B.land), LHS_1140_B); assert.ok(most(l) > l.lift, 'LHS 1140 b');
  assert.equal(windOf(gravel, EARTH).lift, Infinity);
  for (const [st, env] of [[mars, MARS], [generateStage(GRAVEL, TITAN.land), TITAN]] as const) { const c = windOf(st, env); assert.ok(most(c) < 0.9 * c.lift, env.id); }
});

test('a puff of dust goes along with the wind at its height, and stays where it is with none', () => {
  const a = dustAir(EARTH), grain = dustOf(gravel, EARTH), i = 400, w = windOf(gravel, EARTH), H = 6;
  const run = (wind?: Wind): number[] => {
    const d = createDust();
    d.puff.set([gravel.px[i]!, gravel.py[i]! + H, gravel.pz[i]!, 0, 0, 0]); d.mass[0] = 1e-3; d.start[0] = 0.3; d.ground.set([gravel.py[i]!, 0, 0, 1]); d.puffs = 1;
    for (let k = 0; k < 60; k++) stepDust(d, gravel, grain, a, 1 / 60, Infinity, wind);
    assert.equal(d.puffs, 1); return [d.puff[0]! - gravel.px[i]!, d.puff[2]! - gravel.pz[i]!];
  };
  assert.deepEqual(run(), [0, 0]);
  const [x, z] = run(w) as [number, number], v = windAt(w, gravel.px[i]!, gravel.pz[i]!, H + 0.25, [0, 0, 0]);
  close(Math.hypot(x, z), Math.hypot(v[0], v[2]), 0.05, 'in a second'); close((x * v[0] + z * v[2]) / Math.hypot(x, z) / Math.hypot(v[0], v[2]), 1, 0.01, 'its way');
});

test('the wind carries the sand too, less than the dust, as its grains are coarser and nearer the ground', () => {
  const a = dustAir(EARTH), kind = sandOf(gravel, EARTH), i = 400, w = windOf(gravel, EARTH);
  const run = (wind?: Wind): number => {
    const s = createSand();
    s.p.set([gravel.px[i]!, gravel.py[i]! + 1.5, gravel.pz[i]!, 0, 0, 0]); s.mass[0] = 1e-3; s.d[0] = kind.from; s.floor[0] = gravel.py[i]!; s.parcels = 1;
    for (let k = 0; k < 20; k++) stepSand(s, gravel, kind, a, 1 / 60, wind);
    assert.equal(s.parcels, 1); return (s.p[0]! - gravel.px[i]!) * w.to[0] + (s.p[2]! - gravel.pz[i]!) * w.to[1];
  };
  near(run(), 0, 1e-3, 'still air'); const gone = run(w), most = w.speed * (1 + GUST) / 3;
  assert.ok(gone > 0.1 * most && gone < most, `${gone} m in a third of a second`);
});

test('the shaders\' gusts are the wind\'s: the same three waves, worked out from their text', () => {
  const w = windTime(windOf(gravel, EARTH), 33), body = /return ([^;]+);/.exec(WIND)![1]!, way = /over = ([^;]+);/.exec(WIND)![1]!;
  assert.match(WIND, /along = dot\(p, uWind\.xy\)/);
  const gust = new Function('p', 'uWind', 'uGusts', 'sin', `const along = p.x * uWind.x + p.y * uWind.y, over = ${way}; return ${body};`) as (...a: unknown[]) => number;
  for (const [x, z] of [[0, 0], [812, -40], [2300, 1711]] as const) near(gust({ x, y: z }, { x: w.to[0], y: w.to[1] }, w.phase, Math.sin), gustAt(w, x, z), 1e-4, `at ${x}, ${z}`);
});

test('the rain slants with the wind: each streak is a drop\'s fall and the wind, less the eye\'s way', () => {
  const r = createRain(50, 3), wind: Vec3 = [6, 0, -4], eye: Vec3 = [2, 0, -20];
  stepRain(r, [0, 10, 0], eye, 0.01, undefined, wind);
  for (let i = 0; i < 50; i++) {
    const l = r.lines, j = i * 6;
    near(l[j]! - l[j + 3]!, (6 - 2) * SHUTTER, 1e-5, 'x'); near(l[j + 1]! - l[j + 4]!, -DROP_FALL * SHUTTER, 1e-5, 'y'); near(l[j + 2]! - l[j + 5]!, (-4 + 20) * SHUTTER, 1e-5, 'z');
  }
});

test('dust devils stand on Mars on a clear day, as wide as those measured at Jezero, and go with the wind', () => {
  assert.ok(hasDevils(mars, MARS));
  for (const env of [EARTH, TITAN, MOON, inConditions(MARS, { weather: 'dust', hour: 'day' }), inConditions(MARS, { weather: 'clear', hour: 'night' })]) assert.ok(!hasDevils(mars, env), env.id);
  assert.ok(!hasDevils(generateStage(DOME_STAGES[0]!, MARS.land), MARS), 'nor under a dome');
  const w = windOf(mars, MARS), wide: number[] = []; let asked = 0;
  for (let t = 1; t < DEVIL_TIME * 800; t += 97) for (let slot = 0; slot < DEVILS; slot++) { asked++; const d = devilAt(mars, windTime(w, t), slot); if (d) wide.push(d.across); }
  wide.sort((p, q) => p - q);
  close(wide.length / asked, DEVIL_STANDS, 0.02, 'the share of the time that one stands');
  close(wide[wide.length >> 1]!, 25, 0.1, 'the median across'); close(wide.reduce((p, q) => p + q, 0) / wide.length, 29, 0.1, 'the mean');
  // it comes and goes slowly, and keeps its size on its way, at the speed of the wind
  const at = (t: number) => devilAt(mars, windTime(w, t), 0);
  const a = at(40)!, b = at(60)!;
  near(b.x - a.x, w.to[0] * w.speed * 20, 1e-6, 'x'); near(b.z - a.z, w.to[1] * w.speed * 20, 1e-6, 'z'); assert.equal(a.across, b.across); assert.equal(a.tall, b.tall);
  assert.ok(at(0.01)!.strength < 0.01 && at(DEVIL_TIME * DEVIL_STANDS - 0.01)!.strength < 0.01 && a.strength === 1); assert.equal(at(DEVIL_TIME * DEVIL_STANDS + 1), null);
});

test('a devil stands on the land that the picture has at its foot, however far from the road', () => {
  const far = buildFarLand(mars)!, landAt = (x: number, z: number): number => { const h = gridH(mars, x, z); return h === h ? h : far.heightAt(x, z); };
  const w = windOf(mars, MARS), c = createDevils(); let off = 0;
  for (let t = 20; t < DEVIL_TIME * 12; t += 61) {
    windTime(w, t); standDevils(c, mars, w, landAt);
    const up = [...Array(DEVILS).keys()].map(s => devilAt(mars, w, s)).filter(d => d !== null);
    assert.equal(c.drawn, up.length * DEVIL_PUFFS);
    for (let k = 0; k < c.drawn; k++) {
      const d = up[Math.floor(k / DEVIL_PUFFS)]!, [x, y, z, size] = c.draw.subarray(k * 4, k * 4 + 4) as unknown as [number, number, number, number], foot = landAt(d.x, d.z);
      assert.ok([x, y, z, size, c.tau[k]!, c.more[k * 4]!].every(Number.isFinite), 'a puff is a number');
      assert.ok(y > foot && y < foot + d.tall + size && Math.hypot(x - d.x, z - d.z) < d.across * 1.8 + 0.25 * d.tall, 'about its foot');
      near(c.more[k * 4]!, foot, 0.01, 'its ground');
    }
    for (const d of up) if (Number.isNaN(gridH(mars, d.x, d.z))) off++;
  }
  assert.ok(off > 5, `${off} stood past the stage's own land`);
  standDevils(c, mars, windTime(w, 60), () => NaN); assert.equal(c.drawn, 0, 'none where there is no land');
});

test('the far land gives its height between its points as it is drawn, and none past its edge', () => {
  const st: Stage = mars, far = buildFarLand(st)!, n = far.mesh.nv, f = new Float32Array(far.mesh.verts.buffer, far.mesh.verts.byteOffset, n * 8);
  let seen = 0;
  for (let i = 0; i < n; i += 97) { const h = far.heightAt(f[i * 8]!, f[i * 8 + 2]!); if (h === h) { seen++; near(h, f[i * 8 + 1]!, 1e-3, 'at a point of the mesh'); } }
  assert.ok(seen > 500);
  const x = 1000, z = -1500, at = (i: number, j: number): number => far.heightAt(x + i * FAR_CELL, z + j * FAR_CELL);
  close(at(0.5, 0), (at(0, 0) + at(1, 0)) / 2, 1e-5, 'between two'); close(at(0.5, 0.5), (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4, 1e-5, 'between four');
  assert.ok(Number.isNaN(far.heightAt(-FAR_REACH - 1, 0))); assert.ok(Number.isNaN(far.heightAt(0, st.sizeZ + FAR_REACH + FAR_CELL * 2)));
});
