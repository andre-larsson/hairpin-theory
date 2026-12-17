// Courses laid on a landform of one world's land (stage.ts: LAND_STAGES, layoutBand, formHeight): round a crater on
// the Moon, on the outer flank of its rim, along the foot of one of Titan's dunes and over its flank, along the floor of
// a canyon on Mars, and round an island of ice on LHS 1140 b.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../src/game/race.ts';
import { LHS_1140_B, MARS, MOON, TITAN, WORLDS } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { COURSES, DS, LAND_STAGES, buildStage, formHeight, otherWay, sprintOf, type Corner, type StageDef } from '../src/sim/stage.ts';
import { ELECTRIC, FAN_CAR, HIGH_G, MARS_ROVER, MOON_ROVER, TITAN_ROVER, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { SEA_BELOW, buildFarLand, seaLevel } from '../src/render/far-land.ts';
import { shores, splitsOf } from '../src/render/stage-mesh.ts';
import { autopilot, keysDriver, runRace } from './support.ts';

const [RIM, DUNES, CANYON, COAST] = LAND_STAGES as [StageDef, StageDef, StageDef, StageDef];
const envOf = (id: string) => { const w = WORLDS.find(x => x.id === id); assert.ok(w, id); return w; };

test('the road keeps to its band: round the crater outside its rim, along the foot of the dune', () => {
  const r = buildStage(RIM), f = RIM.form!, c = r.form!;
  assert.ok(f.kind === 'crater');
  for (let i = 0; i < r.n; i++) {
    const out = Math.hypot(r.px[i]! - c.x, r.pz[i]! - c.z) - f.diameter / 2;
    assert.ok(out > f.band[0] - 15 && out < f.band[1] + 15, `${i}: ${out.toFixed(0)} m outside the crest`);
  }
  // clockwise round it, and not back to the start
  const turn = Math.atan2(r.pz[r.n - 1]! - c.z, r.px[r.n - 1]! - c.x) - Math.atan2(r.pz[0]! - c.z, r.px[0]! - c.x);
  assert.ok(Math.abs(turn) > 1, 'it goes round');
  for (let i = Math.round(r.finishS / DS); i < r.n; i++) assert.ok(Math.hypot(r.px[i]! - r.px[0]!, r.pz[i]! - r.pz[0]!) > 200, `${i}`);
  const d = buildStage(DUNES), g = DUNES.form!;
  assert.ok(g.kind === 'dunes');
  for (let i = 0; i < d.n; i++) assert.ok(Math.abs(d.px[i]! - d.form!.x - 800) < 300 + 15, `${i}`);
  assert.ok(d.pz[0]! - d.pz[d.n - 1]! > 0.6 * DUNES.km * 1000, 'north along it');
});

test('the landforms\' shapes: the bowl, the rim and its flank; the dunes beside the corridor', () => {
  const r = buildStage(RIM), f = RIM.form!, c = r.form!;
  assert.ok(f.kind === 'crater');
  const at = (u: number) => formHeight(r, c.x + u * f.diameter / 2, c.z);
  assert.equal(at(0), f.rim - f.depth); assert.ok(Math.abs(at(1 - 1e-9) - f.rim) < 1e-3 && Math.abs(at(1) - f.rim) < 1e-9);
  assert.ok(Math.abs(at(2) - f.rim / 8) < 1e-9, 'the flank as the cube');
  assert.ok(Math.abs((at(1 - 1e-4) - at(1 - 2e-4)) / (1e-4 * f.diameter / 2) - 2 * f.depth / (f.diameter / 2)) < 1e-3, 'the wall at the rim');
  const d = buildStage(DUNES), g = DUNES.form!, m = d.form!;
  assert.ok(g.kind === 'dunes');
  for (let z = 0; z < d.sizeZ; z += 300) {
    assert.equal(formHeight(d, m.x, z), 0, 'the corridor is flat');
    let top = 0; for (let x = m.x + 900; x < m.x + 1800; x += 5) top = Math.max(top, formHeight(d, x, z));
    assert.ok(top > 0.8 * g.height - 1 && top <= g.height, `a dune of ${top.toFixed(0)} m east of the corridor`);
    assert.equal(formHeight(d, m.x + g.spacing, z), 0, 'and another corridor beyond it');
  }
});

test('the land beyond the verges takes the crater\'s shape: less it, the land is the road\'s, as on any stage', () => {
  const st = generateStage(RIM, MOON.land), g = st.grid;
  let lo = Infinity, hi = -Infinity, flo = Infinity, fhi = -Infinity, rlo = Infinity, rhi = -Infinity;
  for (let iz = 0; iz < g.nz; iz++) for (let ix = 0; ix < g.nx; ix++) {
    const o = ix + iz * g.nx, h = g.h[o]!; if (h !== h || g.dm[o]! < 40) continue;
    const f = formHeight(st, ix * g.cell, iz * g.cell);
    lo = Math.min(lo, h - f); hi = Math.max(hi, h - f); flo = Math.min(flo, f); fhi = Math.max(fhi, f);
  }
  for (let i = 0; i < st.n; i++) { rlo = Math.min(rlo, st.py[i]!); rhi = Math.max(rhi, st.py[i]!); }
  // the land within 170 m of the road reaches into the bowl, and over the rim's crest; less the landform, it is the
  // road's heights less the landform's at the road (50 to 70 m: the flank), with the land's own relief
  assert.ok(flo < -30 && fhi > 72, `the landform ${flo.toFixed(1)} to ${fhi.toFixed(1)}`);
  assert.ok(lo > rlo - 80 && hi < rhi - 20, `the land less the landform ${lo.toFixed(1)} to ${hi.toFixed(1)}, the road ${rlo.toFixed(1)} to ${rhi.toFixed(1)}`);
});

test('the far land has the crater\'s bowl and the dunes beside the corridor', () => {
  const verts = (st: ReturnType<typeof generateStage>) => { const far = buildFarLand(st)!; return new Float32Array(far.mesh.verts.buffer, far.mesh.verts.byteOffset, far.mesh.nv * 8); };
  const mean = (st: ReturnType<typeof generateStage>) => { let y = 0; for (let i = 0; i < st.n; i++) y += st.py[i]! / st.n; return y; };
  const rim = generateStage(RIM, MOON.land), f = verts(rim), c = rim.form!;
  let floor = Infinity;
  for (let i = 0; i < f.length; i += 8) if (Math.hypot(f[i]! - c.x, f[i + 2]! - c.z) < 200) floor = Math.min(floor, f[i + 1]!);
  assert.ok(mean(rim) - floor > 300, `the floor ${(mean(rim) - floor).toFixed(0)} m below the road`);
  const dunes = generateStage(DUNES, TITAN.land), g = verts(dunes), m = dunes.form!;
  for (const side of [-1, 1]) for (let z0 = 500; z0 < dunes.sizeZ - 500; z0 += 1000) {
    let top = -Infinity;
    for (let i = 0; i < g.length; i += 8) if (Math.abs(g[i + 2]! - z0) < 100 && Math.abs((g[i]! - m.x) * side - 1350) < 300) top = Math.max(top, g[i + 1]!);
    assert.ok(top - mean(dunes) > 80, `a dune ${(top - mean(dunes)).toFixed(0)} m above the road, ${side < 0 ? 'west' : 'east'}, at ${z0}`);
  }
});

/** What landing from its jumps may do to a car at the pace: nothing, but on LHS 1140 b, where it falls at 1.87 g, and on Mars off the highest of them, a scratch. */
const WORN = (env: typeof MOON): number => env === MOON || env === TITAN ? 0 : 0.02;
test('the autopilot drives each, both ways, on its own world; the pace knows the road\'s rise and fall', () => {
  for (const base of LAND_STAGES) for (const def of [base, otherWay(base)]) {
    const env = envOf(base.world!), v = setUpFor(ELECTRIC, env.gravity), st = generateStage(def, env.land), pace = buildPace(st, v, env), fans = buildPace(st, setUpFor(FAN_CAR, env.gravity), env);
    // nowhere but at a crest does the road bend down so that the car at the pace would leave the ground
    for (let i = 2; i < st.n - 2; i++) {
      const s = i * DS; if (st.crests.some(c => s > c.s - 26 && s < c.s + Math.max(10, 0.6 * c.w))) continue;      // (a crest bends down over half its w to each side)
      const k = -(st.py[i + 2]! - 2 * st.py[i]! + st.py[i - 2]!) / (4 * DS * DS);
      for (const p of [pace, fans]) assert.ok(p.vref[i]! ** 2 * k < 0.9 * env.gravity, `${def.id} at ${s} m`);
    }
    const race = createRace(st, v, env, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, def.id); assert.equal(resets, 0, def.id); assert.ok(race.car.damage <= WORN(env), def.id);
    const k = race.result!.time / race.pace.refTime;
    assert.ok(k > 1.08 && k < 1.2, `${def.id}: ${k.toFixed(3)} times the pace`);
  }
});

test('among the dunes the road rides over the dune: up its flank and down to the corridor three times, as high as the land is there', () => {
  for (const def of [DUNES, otherWay(DUNES)]) {
    const st = generateStage(def, TITAN.land), on = Array.from(st.px, (x, i) => formHeight(st, x, st.pz[i]!)), a = Math.round(st.startS / DS), b = Math.round(st.finishS / DS);
    // less the dune, what is left is the road's own hills and its jumps: 3, 1.4 and 0.45 m to either side of the middle, and 2.6 m
    const own = on.slice(a, b).map((h, i) => st.py[a + i]! - h);
    assert.ok(Math.max(...own) - Math.min(...own) < 2 * (3 + 1.4 + 0.45) + 2.6, `${def.id}: its own hills ${(Math.max(...own) - Math.min(...own)).toFixed(1)} m`);
    let climbs = 0, up = false;
    for (let i = a; i < b; i++) { if (!up && on[i]! > 25) { up = true; climbs++; } else if (up && on[i]! < 8) up = false; }
    assert.equal(climbs, 3, def.id); assert.ok(Math.max(...on.slice(a, b)) > 50);
    let steep = 0; for (let i = a; i < b - 5; i++) steep = Math.max(steep, Math.abs(st.py[i + 5]! - st.py[i]!) / 10);
    assert.ok(steep > 0.12 && steep < 0.22, `${def.id}: a slope of ${steep.toFixed(2)}`);
    // and the land beside it is the same dune's: 60 to 170 m from the road, less the dune, at the road's own height or above, within its relief
    const g = st.grid; let lo = Infinity, hi = -Infinity;
    for (let iz = 0; iz < g.nz; iz += 3) for (let ix = 0; ix < g.nx; ix += 3) { const o = ix + iz * g.nx, h = g.h[o]!; if (h !== h || g.dm[o]! < 60) continue; const q = h - formHeight(st, ix * g.cell, iz * g.cell); lo = Math.min(lo, q); hi = Math.max(hi, q); }
    const least = Math.min(...Array.from(st.py, (y, i) => y - on[i]!)), most = Math.max(...Array.from(st.py, (y, i) => y - on[i]!));
    assert.ok(lo > least - 6 && hi < most + 6 + 11, `${def.id}: the land ${lo.toFixed(1)} to ${hi.toFixed(1)}, the road ${least.toFixed(1)} to ${most.toFixed(1)}`);
  }
});

// ---- the roads laid for a world's gravity (stage.ts: Laying): CRATER RIM's, and DUNE CORRIDOR's ----

/** The road as it would be with Earth's numbers: the same stage without its laying, as it was until 2026-12-17. */
const EARTHS: StageDef = (({ laying: _, ...d }) => ({ ...d, seed: 97, hw: 3.1, A1: 5, L1: 520, A2: 1.4, L2: 95, sev: [0.4, 1, 2.2, 3, 2.8, 2, 1.2], straight: 150, crests: 3,
  form: { ...d.form as Extract<typeof d.form, { kind: 'crater' }>, band: [0, 180] } }))(RIM);
/** And DUNE CORRIDOR as it was until then, on the flat between the dunes. */
const FLAT: StageDef = (({ laying: _, ...d }) => ({ ...d, km: 6, seed: 101, hw: 3.2, L1: 600, A2: 1.2, L2: 110, sev: [0.2, 0.5, 1.2, 2.4, 3, 3, 2.6], straight: 220, crests: 4,
  form: { ...d.form as Extract<typeof d.form, { kind: 'dunes' }>, band: 250, mid: 0 } }))(DUNES);

test('their corners are wider and turn less, so that the world\'s grip takes them faster and not for longer', () => {
  for (const [old, now, env, more] of [[EARTHS, RIM, MOON, 1.6], [FLAT, DUNES, TITAN, 1.25]] as const) {
  const was = buildStage(old), is = buildStage(now), turns = (st: typeof is): Corner[] => st.segs.filter((g): g is Corner => g.type === 'c');
  const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
  // v = √(μ g r) in each corner, with μ 0.6 for both: the time in it is its length over that
  const v = (c: Corner): number => Math.sqrt(0.6 * env.gravity * c.rad), T = (c: Corner): number => c.ang * c.rad / v(c);
  assert.ok(mean(turns(is).map(v)) > more * mean(turns(was).map(v)), `${now.id}: ${mean(turns(is).map(v)) / mean(turns(was).map(v))} times as fast`); assert.ok(mean(turns(is).map(T)) < 1.1 * mean(turns(was).map(T)), 'and no longer');
  // and each corner is within its grade's numbers, with the spread that the layout gives a radius
  for (const c of turns(is)) { const g = now.laying!.corners[c.sev]!, deg = c.ang * 180 / Math.PI; assert.ok(c.rad > 0.89 * g.r && c.rad < 1.13 * g.r && deg > g.a0 - 0.01 && deg < g.a1 + 0.01, `grade ${c.sev}: ${deg.toFixed(0)}° at ${c.rad.toFixed(0)} m`); }
  }
});

test('their jumps, four or five, stand at the middle of straights of their own, and no finish is on one', () => {
  for (const [base, count, long] of [[RIM, 5, 250], [DUNES, 4, 220], [CANYON, 5, 200], [COAST, 4, 150]] as const) {
  for (const def of [base, otherWay(base)]) {
    const st = buildStage(def), jumps = st.crests.filter(c => !c.corner);
    assert.equal(jumps.length, count, def.id);
    for (const c of jumps) assert.ok(st.segs.some(g => g.type === 's' && g.len >= long - 1e-6 && Math.abs((g.s0 + g.s1) / 2 - c.s) < DS), `${def.id}: the jump at ${c.s.toFixed(0)}`);
  }
  // the sprint's line (the portal track's too), and that of a sprint of a fifth on the rim, whose end is nearest the first jump, and of the portal track's three tenths on the dune
  for (const def of [sprintOf(base), ...(base === RIM ? [0.2] : base === DUNES ? [0.3] : []).map(sprint => sprintOf({ ...base, sprint }))]) { const st = buildStage(def); assert.ok(st.crests.every(c => c.corner || Math.abs(c.s - st.finishS) > 100), `${def.id}, ${def.km} km`); assert.ok(st.crests.some(c => !c.corner && c.s < st.finishS), 'with a jump before it'); }
  // nor that of a sprint of any other length, where another straight is within the 250 m that a finish may move
  const whole = buildStage(base), jumps = whole.crests.filter(c => !c.corner);
  let nearer = 0;
  for (let km = 0.5; km < base.km - 0.3; km += 0.1) {
    const end = whole.startS + Math.round(km * 10) * 100, away = whole.segs.filter(g => g.type === 's' && g.len >= 25 && !g.jump).map(g => Math.abs((g.s0 + g.s1) / 2 - end)), least = Math.min(...away);
    if (least > 250) continue;
    if (jumps.some(c => Math.abs(c.s - end) < least)) nearer++;
    const st = buildStage(sprintOf({ ...base, sprint: km / base.km })); assert.ok(jumps.every(c => Math.abs(c.s - st.finishS) > 100), `${km.toFixed(1)} km: the finish at ${st.finishS} m`);
  }
  assert.ok(nearer >= 5, `${base.id}: ${nearer} lengths end nearer a jump than another straight`);
  }
});

/** Drives a race and says how much of it was under 40 km/h, and how far the car flew off each jump. */
function ride(def: StageDef, v: typeof MOON_ROVER, driver: ReturnType<typeof autopilot>) {
  const env = envOf(def.world!), st = generateStage(def, env.land), race = createRace(st, v, env, { aids: true, auto: true }), flights: number[] = [];
  let slow = 0, ticks = 0, from = -1;
  const { resets } = runRace(race, q => {
    const c = race.car, up = c.wheel.every(w => !w.contact);
    ticks++; if (c.speed < 40 / 3.6) slow++;
    if (up && from < 0) from = c.s; else if (!up && from >= 0) { if (st.crests.some(k => !k.corner && Math.abs(k.s - from) < 30) && c.s - from > 10) flights.push(c.s - from); from = -1; }
    return driver(q);
  });
  return { race, resets, slow: slow / ticks, flights };
}
test('every car that runs on the Moon drives it both ways, mostly over 40 km/h, and flies off each jump', () => {
  const was = ride(EARTHS, setUpFor(ELECTRIC, MOON.gravity), autopilot(0.9));
  assert.ok(was.slow > 0.9, `with Earth's numbers ${(was.slow * 100).toFixed(0)}% of it is under 40 km/h`);
  for (const def of [RIM, otherWay(RIM)]) for (const v of [setUpFor(ELECTRIC, MOON.gravity), setUpFor(FAN_CAR, MOON.gravity), MOON_ROVER]) {
    const r = ride(def, v, autopilot(0.9)), name = `${def.id} in the ${v.id}`;
    assert.ok(r.race.result, name); assert.equal(r.resets, 0, name); assert.equal(r.race.car.damage, 0, name);
    assert.ok(r.slow < 0.3, `${name}: ${(r.slow * 100).toFixed(0)}% of it under 40 km/h`);
    assert.equal(r.flights.length, 5, `${name}: ${r.flights.map(x => x.toFixed(0))}`); assert.ok(r.flights.every(x => x > 20 && x < 50), `${name}: ${r.flights.map(x => x.toFixed(0))} m`);
  }
  const keys = ride(RIM, MOON_ROVER, keysDriver(0.85)); assert.ok(keys.race.result && keys.resets <= 2, `the driver with keys: ${keys.resets} resets`);
});

test('every car that runs on Titan drives the dune both ways, faster than the flat corridor before it, and flies off its jumps but where a fan holds it down', () => {
  const v = setUpFor(ELECTRIC, TITAN.gravity), was = ride(FLAT, v, autopilot(0.9)), mean = (d: StageDef, t: number): number => d.km * 3600 / t;
  for (const def of [DUNES, otherWay(DUNES)]) for (const car of [v, TITAN_ROVER, setUpFor(FAN_CAR, TITAN.gravity)]) {
    const r = ride(def, car, autopilot(0.9)), name = `${def.id} in the ${car.id}`;
    assert.ok(r.race.result, name); assert.equal(r.resets, 0, name); assert.equal(r.race.car.damage, 0, name);
    assert.ok(mean(def, r.race.result!.time) > 1.2 * mean(FLAT, was.race.result!.time), `${name}: ${mean(def, r.race.result!.time).toFixed(1)} km/h`);
    if (car.fan) continue;      // (in air that dense its fans press it down with 1.4 times its weight)
    assert.equal(r.flights.length, 4, `${name}: ${r.flights.map(x => x.toFixed(0))}`); assert.ok(r.flights.every(x => x > 15 && x < 45), `${name}: ${r.flights.map(x => x.toFixed(0))} m`);
  }
  const keys = ride(DUNES, v, keysDriver(0.85)); assert.ok(keys.race.result && keys.resets <= 2, `the driver with keys: ${keys.resets} resets`);
});

test('their corners are called before a car at the pace must brake for them, by a second at least', () => {
  for (const [base, env] of LAND_STAGES.flatMap(d => [d, otherWay(d)]).map(d => [d, envOf(d.world!)] as const)) {
  const v = setUpFor(ELECTRIC, env.gravity), st = generateStage(base, env.land), race = createRace(st, v, env, { aids: true, auto: true }), pace = race.pace.vref, calls = new Map<number, number>();
  const drive = autopilot(1);
  runRace(race, q => { for (const n of race.called) if (!calls.has(n.s)) calls.set(n.s, race.car.s); return drive(q); });
  let braked = 0; const left: number[] = [];
  for (const n of race.notes) {
    if (n.kind !== 'turn' || n.s < st.startS + 300) continue;      // (near the start the car is not yet at the pace's speeds)
    let b = Math.round(n.s / DS); const at = pace[b]!; while (b > 0 && pace[b - 1]! > pace[b]!) b--;
    if (pace[b]! - at < 1) continue;      // the pace does not brake for it
    let t = 0; for (let i = Math.round(calls.get(n.s)! / DS); i < b; i++) t += DS / pace[i]!;
    braked++; left.push(t); assert.ok(t > 1, `${n.text} at ${n.s.toFixed(0)} m: ${t.toFixed(1)} s`);
  }
  assert.ok(braked >= 8, `${base.id}: ${braked} corners braked for`);
  // (and where the gravity is high, as early as on other roads: with the lead by the gravity's scale it was 1.9 s in the median)
  left.sort((a, b) => a - b); assert.ok(left[left.length >> 1]! > 2.2, `${base.id}: ${left[left.length >> 1]!.toFixed(1)} s in the median`);
  }
});

test('three have four splits, at every fifth of the way, and the short one on LHS 1140 b two, less than 105 s apart, with a sign or an arch at each; their sprints have two', () => {
  const at = (st: ReturnType<typeof generateStage>, parts: number): number[] => Array.from({ length: parts - 1 }, (_, k) => st.startS + (st.finishS - st.startS) * (k + 1) / parts);
  for (const [def, parts] of LAND_STAGES.flatMap(base => [[base, base === COAST ? 3 : 5], [otherWay(base), base === COAST ? 3 : 5], [sprintOf(base), 3]] as const)) {
    const env = envOf(def.world!), v = setUpFor(ELECTRIC, env.gravity), st = generateStage(def, env.land), race = createRace(st, v, env, { aids: true, auto: true }), drive = autopilot(0.9), where: number[] = [];
    runRace(race, q => { while (where.length < race.splits.length) where.push(race.car.s); return drive(q); });
    const want = at(st, parts), times = [0, ...race.result!.splits, race.result!.time];
    assert.equal(where.length, parts - 1, def.id); where.forEach((s, k) => assert.ok(s >= want[k]! && s < want[k]! + 1, `${def.id}: split ${k + 1} at ${s}, not ${want[k]}`));
    splitsOf(st).forEach((s, k) => assert.ok(Math.abs(s - want[k]!) < 1e-6)); assert.equal(splitsOf(st).length, parts - 1);
    times.slice(1).forEach((t, k) => assert.ok(t - times[k]! < 105, `${def.id}: ${(t - times[k]!).toFixed(0)} s to split ${k + 1}`));
    for (const r of race.rivals) assert.ok(r.splits.length === parts - 1 && r.splits.every((t, k) => !k || t >= r.splits[k - 1]!) && r.time >= r.splits.at(-1)!, r.name);
  }
});

// ---- NANEDI CANYON, on Mars, and ICE COAST, on LHS 1140 b ----

/** How far (x, z) is from the middle of the canyon's floor, m, and on which side (1 east): the nearest point of the curve, walked. */
function fromMiddle(st: ReturnType<typeof buildStage>, x: number, z: number): number {
  let best = Infinity, side = 1;
  for (let q = z - 900; q <= z + 900; q += 3) {
    const mx = st.form!.x + 350 * (Math.cos(2 * Math.PI * (q - st.form!.z) / 3600) - 1), d = Math.hypot(x - mx, z - q);
    if (d < best) { best = d; side = Math.sign(x - mx); }
  }
  return best * side;
}

test('the canyon: a flat floor 700 m wide that winds, walls 400 m high a kilometre and a quarter from its middle, and the road along the east one\'s foot', () => {
  const st = buildStage(CANYON), f = CANYON.form!, c = st.form!;
  assert.ok(f.kind === 'canyon');
  let west = Infinity, east = -Infinity;
  for (let z = c.z - 5000; z < c.z; z += 250) {
    const mid = c.x + 350 * (Math.cos(2 * Math.PI * (z - c.z) / 3600) - 1); west = Math.min(west, mid); east = Math.max(east, mid);
    for (const d of [-300, 0, 300]) assert.equal(formHeight(st, mid + d, z), 0, 'the floor');
    for (const d of [-1500, 1500]) assert.ok(Math.abs(formHeight(st, mid + d, z) - 400) < 1e-9, 'the plateau');
    let last = 0; for (let d = 0; d <= 1500; d += 10) { const h = formHeight(st, mid + d, z); assert.ok(h >= last - 1e-9 && h - last < 10, `${d} m out: ${last} to ${h}`); last = h; }
  }
  assert.ok(east - west > 650, `it winds ${(east - west).toFixed(0)} m to the side`);
  // the road: its line's offset is measured across the canyon as if it were straight there, so the true distance is within a tenth of it
  let least = Infinity, most = -Infinity;
  for (let i = 0; i < st.n; i += 5) { const d = fromMiddle(st, st.px[i]!, st.pz[i]!); least = Math.min(least, d); most = Math.max(most, d); }
  assert.ok(least > 150 && most < 770, `the road from ${least.toFixed(0)} to ${most.toFixed(0)} m east of the middle`);
  assert.ok(st.pz[0]! - st.pz[st.n - 1]! > 0.6 * CANYON.km * 1000, 'north along it');
});

test('the island: a cap 190 m high, the land going on down past its shore; the road goes round it, clockwise, and not back to its start', () => {
  const st = buildStage(COAST), f = COAST.form!, c = st.form!;
  assert.ok(f.kind === 'island');
  const at = (r: number): number => formHeight(st, c.x, c.z + r);
  assert.equal(at(0), 190); assert.ok(Math.abs(at(1150)) < 1e-9); assert.ok(Math.abs(at(575) - 190 * 0.75) < 1e-9, 'a paraboloid'); assert.ok(at(1250) < -30); assert.equal(at(3000), -60);
  for (let i = 0; i < st.n; i++) { const r = Math.hypot(st.px[i]! - c.x, st.pz[i]! - c.z); assert.ok(r > 720 - 15 && r < 1080 + 15, `${i}: ${r.toFixed(0)} m from its middle`); }
  let turn = 0; for (let i = 1; i < st.n; i++) { const a = Math.atan2(st.pz[i]! - c.z, st.px[i]! - c.x) - Math.atan2(st.pz[i - 1]! - c.z, st.px[i - 1]! - c.x); turn += a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); }
  assert.ok(turn > Math.PI && turn < 2 * Math.PI, `${(turn * 180 / Math.PI).toFixed(0)}° round it`);
  for (let i = Math.round(st.finishS / DS); i < st.n; i++) assert.ok(Math.hypot(st.px[i]! - st.px[0]!, st.pz[i]! - st.pz[0]!) > 200, `${i}`);
});

test('both roads ride over their land: up the apron under the canyon\'s wall three times, and over the island\'s flank six', () => {
  for (const [def, env, climbs, high, low, top] of [[CANYON, MARS, 3, 25, 8, 40], [COAST, LHS_1140_B, 6, 61, 43, 90]] as const) {
    const st = generateStage(def, env.land), on = Array.from(st.px, (x, i) => formHeight(st, x, st.pz[i]!)), a = Math.round(st.startS / DS), b = Math.round(st.finishS / DS);
    // less the landform, what is left is the road's own hills and its jumps: 4, 1.6 and 0.45 m to either side, and 2.4 m
    const own = on.slice(a, b).map((h, i) => st.py[a + i]! - h);
    assert.ok(Math.max(...own) - Math.min(...own) < 2 * (4 + 1.6 + 0.45) + 2.4, `${def.id}: its own hills ${(Math.max(...own) - Math.min(...own)).toFixed(1)} m`);
    let n = 0, up = false;
    for (let i = a; i < b; i++) { if (!up && on[i]! > high) { up = true; n++; } else if (up && on[i]! < low) up = false; }
    assert.equal(n, climbs, def.id); assert.ok(Math.max(...on.slice(a, b)) > top, `${def.id}: up to ${Math.max(...on.slice(a, b)).toFixed(0)} m`);
    let steep = 0; for (let i = a; i < b - 5; i++) steep = Math.max(steep, Math.abs(st.py[i + 5]! - st.py[i]!) / 10);
    assert.ok(steep > 0.2 && steep < 0.35, `${def.id}: a slope of ${steep.toFixed(2)}`);
  }
});

test('far off, the canyon\'s walls stand over the road on both sides; the sea lies round the island, on the road\'s left only, and the island\'s top over it on the right', () => {
  const pts = (m: { verts: Uint8Array; nv: number }) => new Float32Array(m.verts.buffer, m.verts.byteOffset, m.nv * 8);
  const can = generateStage(CANYON, MARS.land), g = pts(buildFarLand(can)!.mesh);
  let road = 0; for (let i = 0; i < can.n; i++) road += can.py[i]! / can.n;
  for (const side of [-1, 1]) for (let z0 = 500; z0 < can.sizeZ - 500; z0 += 1000) {
    const mid = can.form!.x + 350 * (Math.cos(2 * Math.PI * (z0 - can.form!.z) / 3600) - 1); let top = -Infinity;
    for (let i = 0; i < g.length; i += 8) if (Math.abs(g[i + 2]! - z0) < 60 && Math.abs((g[i]! - mid) * side - 1500) < 200) top = Math.max(top, g[i + 1]!);
    assert.ok(top - road > 330, `a wall ${(top - road).toFixed(0)} m above the road, ${side < 0 ? 'west' : 'east'}, at ${z0}`);
  }
  const st = generateStage(COAST, LHS_1140_B.land), far = buildFarLand(st, LHS_1140_B.land, true)!, sea = seaLevel(st), c = st.form!, s = pts(far.sea!.mesh), h = pts(far.mesh);
  assert.ok(!shores(st), 'the picture does not lower the land by its distance from the road here');
  // the shore: where the cap is as far under the road's lowest place as the sea is, with the road's own hills and the land's relief to either side
  let lowest = Infinity; for (let i = 0; i < st.n; i++) lowest = Math.min(lowest, formHeight(st, st.px[i]!, st.pz[i]!));
  const shore = 1150 * Math.sqrt(1 - (lowest - SEA_BELOW) / 190);
  let near = Infinity; for (let i = 0; i < s.length; i += 8) near = Math.min(near, Math.hypot(s[i]! - c.x, s[i + 2]! - c.z));
  assert.ok(Math.abs(near - shore) < 110, `the sea from ${near.toFixed(0)} m from the island's middle, not ${shore.toFixed(0)}`);
  let top = -Infinity, isles = 0;
  for (let i = 0; i < h.length; i += 8) { const r = Math.hypot(h[i]! - c.x, h[i + 2]! - c.z); if (r < 150) top = Math.max(top, h[i + 1]!); if (r > 3000 && h[i + 1]! > sea + 10) isles++; }
  assert.ok(top - sea > 180 && top - sea < 220, `the island ${(top - sea).toFixed(0)} m over the sea`); assert.ok(isles > 50, `${isles} points of other islands`);
});

test('on Mars the corners are wider than Earth\'s: every car that runs there drives the canyon both ways, faster than any course it shares, and flies off its five jumps', () => {
  const v = setUpFor(ELECTRIC, MARS.gravity), mean = (d: StageDef, t: number): number => d.km * 3600 / t;
  const others = COURSES.filter(d => ['north-cut', 'frost-line', 'mill-race'].includes(d.id)).map(d => ({ d, r: ride({ ...d, world: 'mars' }, v, autopilot(0.9)) }));
  const best = Math.max(...others.map(o => mean(o.d, o.r.race.result!.time))), slow = Math.min(...others.map(o => o.r.slow));
  for (const def of [CANYON, otherWay(CANYON)]) for (const car of [v, setUpFor(FAN_CAR, MARS.gravity), MARS_ROVER]) {
    const r = ride(def, car, autopilot(0.9)), name = `${def.id} in the ${car.id}`;
    assert.ok(r.race.result, name); assert.equal(r.resets, 0, name); assert.ok(r.race.car.damage < 0.02, name);
    assert.ok(mean(def, r.race.result!.time) > 1.15 * best, `${name}: ${mean(def, r.race.result!.time).toFixed(1)} km/h, the others ${best.toFixed(1)}`);
    assert.ok(r.slow < 0.5 * slow, `${name}: ${(r.slow * 100).toFixed(0)}% of it under 40 km/h, the others ${(slow * 100).toFixed(0)}%`);
    assert.equal(r.flights.length, 5, name); assert.ok(r.flights.every(x => x > 15 && x < 45), `${name}: ${r.flights.map(x => x.toFixed(0))} m`);
  }
  const keys = ride(CANYON, v, keysDriver(0.85)); assert.ok(keys.race.result && keys.resets <= 1, `the driver with keys: ${keys.resets} resets`);
});

test('on LHS 1140 b the corners come closer together and turn further: every car that runs there drives the coast both ways, slower than the courses it shares, on jumps that are short', () => {
  const v = setUpFor(ELECTRIC, LHS_1140_B.gravity), north = COURSES[0]!, was = ride({ ...north, world: 'lhs1140b' }, v, autopilot(0.9));
  const angle = (d: StageDef): number => { const c = buildStage(d).segs.filter((g): g is Corner => g.type === 'c'); return c.reduce((a, g) => a + g.ang, 0) / (d.km * Math.PI) * 180; };
  assert.ok(angle(COAST) > 1.1 * angle(north), `it turns ${angle(COAST).toFixed(0)}° a km, ${north.id} ${angle(north).toFixed(0)}°`);
  for (const def of [COAST, otherWay(COAST)]) for (const car of [v, HIGH_G, setUpFor(FAN_CAR, LHS_1140_B.gravity)]) {
    const r = ride(def, car, autopilot(0.9)), name = `${def.id} in the ${car.id}`;
    assert.ok(r.race.result, name); assert.equal(r.resets, 0, name); assert.ok(r.race.car.damage < 0.02, `${name}: ${r.race.car.damage}`);
    if (car.fan) continue;      // (its fans hold it down)
    assert.ok(def.km / r.race.result!.time < 0.9 * north.km / was.race.result!.time, `${name}: ${(def.km * 3600 / r.race.result!.time).toFixed(0)} km/h`);
    assert.ok(r.flights.length >= 2 && r.flights.every(x => x < 20), `${name}: ${r.flights.map(x => x.toFixed(0))} m`);      // (those over 10 m)
  }
  const keys = ride(COAST, v, keysDriver(0.85)); assert.ok(keys.race.result && keys.resets <= 1, `the driver with keys: ${keys.resets} resets`);
});
