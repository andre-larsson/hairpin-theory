// The land's own zones on the other worlds (docs/PLAN.md, Y; src/sim/stage.ts: landZonesOf; src/sim/world.ts:
// LAND_ZONES, landShares, bareLand): where each zone is on the road, the same the other way and in a sprint; the
// boulders a smooth zone keeps, which are the plain land's own, and those a strewn zone adds, after the plain land's;
// the craters of the Moon's smooth ground, a share of the plain land's, measured against the same land with none;
// and Earth's land, bare or not, as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { dayStage } from '../src/game/daily.ts';
import { MOON } from '../src/sim/environment.ts';
import { BARE_EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND, type Land } from '../src/sim/land.ts';
import { COURSES, DS, LAND_STAGES, LAND_ZONE_KINDS, buildStage, landZonesOf, otherWay, sprintOf, type Stage, type StageDef } from '../src/sim/stage.ts';
import { ELECTRIC, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage, landShares } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
const open = [...COURSES.filter(d => !d.test && !d.dome), ...LAND_STAGES];
const days = Array.from({ length: 8 }, (_, k) => dayStage(`2026-12-${String(k + 1).padStart(2, '0')}`));
const PLAIN = [{ at: 0, kind: 'plain' as const }];
const plainOf = (def: StageDef): StageDef => ({ ...def, landZones: PLAIN });

test('each stage\'s land zones begin at its start, go along it, never two of a kind in a row, and are plain under a dome', () => {
  const kinds = new Set<string>();
  for (const def of [...open, ...days]) {
    const z = landZonesOf(def);
    assert.equal(z[0]!.at, 0, def.id);
    for (let k = 1; k < z.length; k++) assert.ok(z[k]!.at > z[k - 1]!.at && z[k]!.at < 1 && z[k]!.kind !== z[k - 1]!.kind, def.id);
    for (const q of z) kinds.add(q.kind);
  }
  assert.deepEqual([...kinds].sort(), [...LAND_ZONE_KINDS].sort());
  for (const def of COURSES.filter(d => d.dome || d.test)) assert.deepEqual(landZonesOf(def), PLAIN, def.id);
  assert.equal(buildStage(plainOf(open[0]!)).landZone, undefined);
});

test('each sample\'s land zone is the one its share of the stage is in, the same the other way and in a sprint', () => {
  for (const def of open) {
    const road = buildStage(def), z = landZonesOf(def);
    for (let i = 0; i < road.n; i += 5) {
      const share = (i * DS - road.startS) / (def.km * 1000), want = [...z].reverse().find(q => q.at <= share) ?? z[0]!;
      assert.equal(LAND_ZONE_KINDS[road.landZone![i]!], want.kind, `${def.id} at ${i * DS} m`);
    }
    if (def.form) continue;
    const back = buildStage(otherWay(def));
    for (let i = 0; i < road.n; i++) assert.equal(back.landZone![road.n - 1 - i], road.landZone![i], `${def.id} the other way`);
    if (def.km >= 4) { const sprint = buildStage(sprintOf(def)); for (let i = 0; i < sprint.n; i++) assert.equal(sprint.landZone![i], road.landZone![i], `${def.id}'s sprint`); }
  }
});

/** The rocks of a stage 16 to 40 m from the road's middle whose zone's share there is, fully, `kind`'s (away from the
 *  40 m over which a zone's edge is smoothed, and with every sample within 8 m more than the nearest so too: a thing's
 *  zone is its grid cell's, whose corner is up to a cell's diagonal away), as "x z" keys; and the obstacles there.
 *  Nearer than 16 m lie the rock
 *  banks on the inside of corners (world.ts: hw + 2.7 + 0.9 r + 0.8 and a second rock up to 6 m beyond), which are the
 *  road's and stay in every zone. */
function rocksIn(st: Stage, zoned: Stage, land: Land, kind: 'plain' | 'strewn' | 'smooth', from = 16, what: 'rock' | 'fern' = 'rock'): { rocks: Set<string>; obstacles: number } {
  const lz = landShares(zoned, land)!, k = LAND_ZONE_KINDS.indexOf(kind), rocks = new Set<string>();
  const full = (i: number): boolean => { for (let j = Math.max(0, i - 21); j <= Math.min(zoned.n - 1, i + 21); j++) if (zoned.landZone![j] !== k) return false; return lz.boulders[i]! > 0; };
  // The road's samples by squares of 48 m. A thing is measured against the samples of its square and the eight around
  // it, which hold every sample nearer than 48 m: none farther can be the nearest under 40 m, or within 8 m more than
  // it, so the answer is the one that every sample of the road gives (measured against all of them, the file took
  // 150 s of the 160 that npm test took on 2026-12-14).
  const CELL = 48, cells = new Map<string, number[]>();
  for (let i = 0; i < st.n; i++) {
    const key = `${Math.floor(st.px[i]! / CELL)} ${Math.floor(st.pz[i]! / CELL)}`;
    const c = cells.get(key);
    if (c) c.push(i); else cells.set(key, [i]);
  }
  const at = (x: number, z: number): number => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), near: number[] = [];
    for (let a = cx - 1; a <= cx + 1; a++) for (let c = cz - 1; c <= cz + 1; c++) near.push(...(cells.get(`${a} ${c}`) ?? []));
    near.sort((p, q) => p - q);
    let b = Infinity, bi = -1;
    for (const i of near) { const d = Math.hypot(st.px[i]! - x, st.pz[i]! - z); if (d < b) { b = d; bi = i; } }
    if (!(b > from && b < 40)) return -1;
    for (const i of near) if (Math.hypot(st.px[i]! - x, st.pz[i]! - z) < b + 8 && !full(i)) return -1;
    return bi;
  };
  const r = st.inst[what];
  for (let q = 0; q < r.count; q++) if (at(r.data[q * 8]!, r.data[q * 8 + 2]!) >= 0) rocks.add(`${r.data[q * 8]!.toFixed(3)} ${r.data[q * 8 + 2]!.toFixed(3)}`);
  let obstacles = 0;
  for (let i = 0; i < st.obst.list.length; i += 3) if (at(st.obst.list[i]!, st.obst.list[i + 1]!) >= 0) obstacles++;
  return { rocks, obstacles };
}

test('a smooth zone keeps some of the plain land\'s boulders, where they were; a strewn zone keeps them all and adds many', () => {
  // the least that a strewn zone has over the plain land's: its share (world.ts, LAND_ZONES) less a little, for the
  // boulders that find no room
  const MORE: Record<string, number> = { moon: 15, mars: 9, titan: 4, lhs1140b: 9 };
  for (const land of [MOON_LAND, MARS_LAND, TITAN_LAND, LHS_1140_B_LAND]) {
    let strewn = 0, strewnPlain = 0, smooth = 0, smoothPlain = 0, obstStrewn = 0, obstStrewnPlain = 0;
    for (const def of open.filter(d => !d.form || d.world === land.id)) {
      const zoned = generateStage(def, land), plain = generateStage(plainOf(def), land);
      if (!zoned.landZone) continue;
      // a plain zone's rocks, the rock banks among them, are the plain land's: all that the zones take away or add is
      // drawn so that nothing else moves
      const zp = rocksIn(zoned, zoned, land, 'plain', 0), pp = rocksIn(plain, zoned, land, 'plain', 0);
      assert.deepEqual([...zp.rocks].sort(), [...pp.rocks].sort(), `${def.id} on ${land.id}: a plain zone's rocks`);
      assert.equal(zp.obstacles, pp.obstacles, `${def.id} on ${land.id}: a plain zone's obstacles`);
      for (const kind of ['strewn', 'smooth'] as const) {
        const z = rocksIn(zoned, zoned, land, kind), p = rocksIn(plain, zoned, land, kind);
        // the plain land's boulders, where they were: a smooth zone's are among them, a strewn zone's include them
        if (kind === 'smooth') { for (const k of z.rocks) assert.ok(p.rocks.has(k), `${def.id} on ${land.id}: a boulder at ${k} that the plain land did not have`); smooth += z.rocks.size; smoothPlain += p.rocks.size; }
        else { for (const k of p.rocks) assert.ok(z.rocks.has(k), `${def.id} on ${land.id}: the plain land's boulder at ${k} gone from a strewn zone`); strewn += z.rocks.size; strewnPlain += p.rocks.size; obstStrewn += z.obstacles; obstStrewnPlain += p.obstacles; }
      }
    }
    assert.ok(strewn > MORE[land.id]! * strewnPlain, `${land.id}: strewn ${strewn} of the plain land's ${strewnPlain}`);
    console.log(`${land.id}: strewn ${strewn} boulders of the plain land's ${strewnPlain}, ${obstStrewn} obstacles of ${obstStrewnPlain}; smooth ${smooth} of ${smoothPlain}`);
    // the boulders the fields add are obstacles as the land's are: at least as many in a field, for each boulder there
    assert.ok(obstStrewn / strewn > 0.8 * obstStrewnPlain / strewnPlain, `${land.id}: ${obstStrewn} obstacles of ${strewn} boulders in strewn zones, ${obstStrewnPlain} of ${strewnPlain} on the plain land`);
    // a smooth zone keeps a tenth, by a hash: between 0.04 and 0.18 of so many
    assert.ok(smooth > 0.04 * smoothPlain && smooth < 0.18 * smoothPlain, `${land.id}: smooth ${smooth} of the plain land's ${smoothPlain}`);
  }
});

test('a strewn zone\'s stones are as many as a cell\'s draw gives, a smooth zone\'s the share it keeps', () => {
  // A cell near the road lays floor(u a) stones, u even in [0, 1) and a the land's `stones`; a strewn one as many more
  // again, floor(u' a (share - 1)) (world.ts, bareLand). E floor(u a) = the sum over k = 1 .. floor(a) of 1 - k / a.
  const mean = (a: number): number => { let e = 0; for (let k = 1; k <= Math.floor(a); k++) e += 1 - k / a; return e; };
  const SHARE: Record<string, { strewn: number; smooth: number }> = { moon: { strewn: 3, smooth: 0.4 }, mars: { strewn: 2, smooth: 0.3 }, titan: { strewn: 4, smooth: 0.2 }, lhs1140b: { strewn: 2, smooth: 0.4 } };
  for (const land of [MOON_LAND, MARS_LAND, TITAN_LAND, LHS_1140_B_LAND]) {
    let strewn = 0, strewnPlain = 0, smooth = 0, smoothPlain = 0;
    for (const def of open.filter(d => !d.form || d.world === land.id)) {
      const zoned = generateStage(def, land), plain = generateStage(plainOf(def), land);
      if (!zoned.landZone) continue;
      const a = rocksIn(zoned, zoned, land, 'strewn', 0, 'fern'), b = rocksIn(plain, zoned, land, 'strewn', 0, 'fern');
      const c = rocksIn(zoned, zoned, land, 'smooth', 0, 'fern'), d = rocksIn(plain, zoned, land, 'smooth', 0, 'fern');
      strewn += a.rocks.size; strewnPlain += b.rocks.size; smooth += c.rocks.size; smoothPlain += d.rocks.size;
    }
    const s = SHARE[land.id]!, m = mean(land.stones), want = m > 0 ? (m + mean(land.stones * (s.strewn - 1))) / m : 0;
    console.log(`${land.id}: stones strewn ${strewn} of the plain land's ${strewnPlain} (${(strewn / strewnPlain).toFixed(2)}, the draw gives ${want.toFixed(2)}), smooth ${smooth} of ${smoothPlain} (${(smooth / smoothPlain).toFixed(2)})`);
    if (m === 0) { assert.equal(strewn + smooth + strewnPlain + smoothPlain, 0, `${land.id}: a cell's draw lays no stones`); continue; }
    assert.ok(Math.abs(strewn / strewnPlain / want - 1) < 0.15, `${land.id}: strewn ${strewn} of ${strewnPlain}, for ${want.toFixed(2)} times`);
    assert.ok(Math.abs(smooth / smoothPlain / s.smooth - 1) < 0.15, `${land.id}: smooth ${smooth} of ${smoothPlain}, for ${s.smooth}`);
  }
});

test('the Moon\'s smooth ground has a quarter of the plain land\'s craters, measured against the land with none', () => {
  let cells = 0;
  for (const def of open.filter(d => !d.form)) {
    const zoned = generateStage(def, MOON_LAND), plain = generateStage(plainOf(def), MOON_LAND), none = generateStage(def, { ...MOON_LAND, craters: 0 });
    if (!zoned.landZone) continue;
    const lz = landShares(zoned, MOON_LAND)!, g = zoned.grid;
    for (let o = 0; o < g.h.length; o++) {
      const i = g.near![o]!, h = g.h[o]!, hp = plain.grid.h[o]!, h0 = none.grid.h[o]!;
      if (i < 0 || h !== h) continue;
      // the land's own share where the crater is: its craters are the plain land's times it, to a 32-bit float's grain
      assert.ok(Math.abs((h - h0) - lz.craters[i]! * (hp - h0)) < 2e-3, `${def.id}: ${(h - h0).toFixed(4)} for ${lz.craters[i]!.toFixed(3)} of ${(hp - h0).toFixed(4)}`);
      if (lz.craters[i]! === 0.25 && Math.abs(hp - h0) > 0.05) cells++;
    }
  }
  assert.ok(cells > 1000, `${cells} cells of smooth ground with craters`);
});

test('Earth\'s land with nothing growing has no zones of land: its boulders are as on the plain land', () => {
  for (const def of open.filter(d => !d.form)) {
    const st = generateStage(def, BARE_EARTH_LAND), plain = generateStage(plainOf(def), BARE_EARTH_LAND);
    assert.deepEqual(Array.from(st.inst.rock.data), Array.from(plain.inst.rock.data), def.id);
    assert.deepEqual(st.obst.list, plain.obst.list, def.id);
  }
});

test('the autopilot drives NORTH CUT on the Moon, through its fields of boulders, without a blow', () => {
  const st = generateStage(COURSES[0]!, MOON_LAND), race = createRace(st, setUpFor(ELECTRIC, MOON.gravity), MOON, { aids: true, auto: true }), drive = autopilot(0.9);
  assert.ok(landZonesOf(COURSES[0]!).some(z => z.kind === 'strewn'));
  let hits = 0;
  for (let i = 0; i < 60000 && race.phase !== 'done'; i++) {
    raceStep(race, race.phase === 'run' ? drive(race) : NOTHING, STEP);
    for (const e of race.events) if (e.type === 'hit' && !e.ground) hits++;
    race.events.length = 0;
  }
  assert.ok(race.result, 'it finishes');
  assert.equal(hits, 0);
});
