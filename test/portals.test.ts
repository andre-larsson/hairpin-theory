// A portal track (src/game/portals.ts): the car that comes out of a portal is the car that went in, turned to the new
// road (physics.ts: throughPortal); the clock, the penalties and the times at the portals go on; each stage is left no
// faster than the next can be entered; and the whole of WORLD LINE and of WORLD HOPS is driven from the count to the
// finish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, NO_OXYGEN, TOO_LIGHT, buildsOf, choiceOf, paramsOf, rallyKeyOf, rallyRuns, resolve } from '../src/game/choice.ts';
import { REACT, SIGN_FROM, buildTrack, goThrough, legRace, legTimes, planLegs, portalAhead, portalTrack } from '../src/game/portals.ts';
import { PENALTY, passSplits, portalSpeed, raceStep, type Race } from '../src/game/race.ts';
import { EVENTS, PORTAL_TRACKS, RALLIES } from '../src/game/rally.ts';
import { STEP } from '../src/game/stepper.ts';
import { buildPace, kitAir } from '../src/sim/pace.ts';
import { PORTAL_EDGE, autoDrive, carFans, carStep, placeCar, type Car } from '../src/sim/physics.ts';
import { DS, STAGES, buildStage, groundAt, roadAt, type Ground } from '../src/sim/stage.ts';
import { landStage } from '../src/sim/world.ts';
import { EARTH_LAND } from '../src/sim/land.ts';
import { portalEye } from '../src/render/portal.ts';
import { qTurn, vcross, vdot, vlen, vnorm, type Vec3 } from '../src/sim/util.ts';
import { CARS, ELECTRIC, FAN_LEVELS, KIT_BUILT, carries, setUpFor, withDrive, withKit, withSkyPanel, type Vehicle } from '../src/sim/vehicle.ts';
import { LHS_1140_B } from '../src/sim/environment.ts';
import { hudOf } from '../src/ui/hud.ts';
import { autopilot } from './support.ts';

const LINE = PORTAL_TRACKS[0]!, OPT = { aids: true, auto: true }, IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
const choice = { ...FIRST_CHOICE, rally: LINE.id, car: 'electric' }, runs = rallyRuns(choice, LINE).flat(), track = buildTrack(runs);
/** Each portal track, in the electric car: WORLD LINE's as above, then WORLD HOPS's. */
const TRACKS = PORTAL_TRACKS.map(def => {
  if (def === LINE) return { def, runs, track };
  const q = rallyRuns({ ...choice, rally: def.id }, def).flat();
  return { def, runs: q, track: buildTrack(q) };
});
const HOPS = TRACKS.find(t => t.def.id === 'world-hops')!;
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b} (by ${by})`);

/** A race on stage `k` with its car `back` m before the finish line at `v` m/s along the road, `d` m to its side. */
function atLine(k: number, v: number, d = 0, back = 1, t = track): Race { return place(legRace(t, k, OPT), v, d, back); }
/** The same in a race of any track. */
function place(r: Race, v: number, d: number, back: number): Race {
  const c = r.car;
  r.phase = 'run'; c.hold = false;
  const s = r.st.finishS - back, q = roadAt(r.st, s), g = groundAt(r.st, q.x - q.tz * d, q.z + q.tx * d, q.i, {} as Ground);
  c.pos = [q.x - q.tz * d, g.h + c.rideH, q.z + q.tx * d]; c.s = s; c.d = d; c.hint = q.i; c.hullHint.fill(q.i);
  for (const w of c.wheel) { w.hint = q.i; w.omega = v / c.spec.R; }
  const phi = Math.atan2(q.tx, -q.tz); c.q = [0, -Math.sin(phi / 2), 0, Math.cos(phi / 2)]; c.vel = [q.tx * v, 0, q.tz * v];
  return r;
}
/** As atLine, with the car's speeds as its velocity gives them, as a step would leave them. */
function moving(k: number, v: number, back: number): Race { const r = atLine(k, v, 0, back); r.car.speed = r.car.speedF = v; return r; }
/** Steps until the race is at its portal. */
function toOut(r: Race): void { for (let i = 0; i < 600 && !r.out; i++) raceStep(r, IDLE, STEP); assert.ok(r.out, 'at the portal'); }
/** The way of the road and of its right at the car, level. */
const ways = (c: Car): { along: Vec3; right: Vec3 } => { const q = roadAt(c.st, c.s); return { along: [q.tx, 0, q.tz], right: [-q.tz, 0, q.tx] }; };
/** The ground at the car's place across the road as a frame: along the road on the ground, the ground's normal, and the
 *  third, from the heights there and 0.4 m to the east and the south (as the car is put on the ground). */
function frame(c: Car): [Vec3, Vec3, Vec3] {
  const q = roadAt(c.st, c.s), x = q.x - q.tz * c.d, z = q.z + q.tx * c.d, h = (u: number, v: number): number => groundAt(c.st, x + u, z + v, q.i, {} as Ground).h;
  const n = vnorm([(h(0, 0) - h(0.4, 0)) / 0.4, 1, (h(0, 0) - h(0, 0.4)) / 0.4]), k = q.tx * n[0] + q.tz * n[2], on = vnorm([q.tx - k * n[0], -k * n[1], q.tz - k * n[2]]);
  return [on, n, vcross(on, n)];
}

test('a portal track is chosen as a rally is, is not one of the rallies, and only cars that need no air run it', () => {
  assert.ok(portalTrack(LINE.id)); assert.equal(portalTrack(RALLIES[0]!.id), undefined); assert.equal(portalTrack(''), undefined);
  assert.equal(new Set(EVENTS.map(x => x.id)).size, EVENTS.length);
  assert.deepEqual(choiceOf(new URLSearchParams(paramsOf(choice))), choice);
  const r = resolve(choice);
  // the electric cars, but the rovers: made for lighter worlds, on LHS 1140 b their springs would not carry them (since
  // 2026-12-21, when the car became one car through every world; until then each was set up for each world)
  assert.deepEqual(r.cars.filter(v => !r.refused.has(v.id)).map(v => v.id).sort(), ['electric', 'fan', 'high-g']);
  for (const id of ['moon-rover', 'mars-rover', 'titan-rover']) assert.equal(r.refused.get(id), TOO_LIGHT, id);
  assert.ok(CARS.filter(v => v.powertrain !== 'electric').every(v => r.refused.get(v.id) === NO_OXYGEN));
  // the car made for LHS 1140 b runs as it is made, on every world
  for (const q of rallyRuns({ ...choice, car: 'high-g' }, LINE).flat()) { assert.equal(q.base.id, 'high-g'); assert.equal(q.vehicle.setupGravity, q.base.setupGravity); }
  // and elsewhere they are still their own world's alone
  assert.ok(!resolve({ ...FIRST_CHOICE, world: 'mars' }).cars.some(v => v.id === 'moon-rover'));
  assert.deepEqual(runs.map(q => q.home.id), ['earth', 'moon', 'mars', 'titan', 'lhs1140b']);
  // each world's own road but Earth's (since 2026-12-17 on Mars and LHS 1140 b too), its share in its id
  assert.deepEqual(runs.map(q => q.def.id), ['north-cut-portal-52', 'crater-rim-portal-35', 'nanedi-canyon-portal-38', 'dune-corridor-portal-30', 'ice-coast-portal-54']);
  assert.ok(runs.slice(1).every(q => q.onLand.laying), 'laid for their worlds');
  // WORLD HOPS: the same worlds in another order, so that no portal leads from a world to the one WORLD LINE's does,
  // and each part less than half as long on the road as WORLD LINE's on that world (the user, 2026-12-20: "shorter
  // stretches between portals"); its own ids, so that the menu's routes of the two tracks' stages are not one
  const h = HOPS.runs, pairs = (q: typeof runs): string[] => q.slice(1).map((r, k) => q[k]!.home.id + '>' + r.home.id);
  assert.deepEqual(h.map(q => q.home.id), ['earth', 'lhs1140b', 'moon', 'titan', 'mars']);
  assert.ok(!pairs(h).some(p => pairs(runs).includes(p)), pairs(h).join(' '));
  assert.ok(h.slice(1).every(q => q.onLand.laying)); assert.equal(h[0]!.def.surface, 'tarmac', 'Earth\'s part on RIDGE ROAD');
  const long = (t: typeof HOPS.track, k: number): number => t.stages[k]!.finishS - t.stages[k]!.startS;
  h.forEach((q, k) => { const w = runs.findIndex(r => r.home === q.home); assert.ok(long(HOPS.track, k) < 0.5 * long(track, w), `${q.home.id}: ${long(HOPS.track, k)} m against ${long(track, w)}`); });
  assert.ok(!h.some(q => runs.some(r => r.def.id === q.def.id)));
  // one key for the whole, whichever stage is asked, and another for another car, or another build
  assert.equal(rallyKeyOf(choice), rallyKeyOf({ ...choice, world: 'mars', weather: 'rain' })); assert.notEqual(rallyKeyOf(choice), rallyKeyOf({ ...choice, car: 'fan' }));
  assert.ok(rallyKeyOf({ ...choice, builtFor: 'lhs1140b' }).includes('+for-lhs1140b')); assert.equal(rallyKeyOf({ ...choice, builtFor: 'earth' }), rallyKeyOf(choice));
  const lhs = { ...choice, builtFor: 'lhs1140b' }; assert.deepEqual(choiceOf(new URLSearchParams(paramsOf(lhs))), lhs);
});

test('a portal track drives one car through every world, as it is built for one of them, with its tyres for the coldest', () => {
  for (const { def } of TRACKS) for (const car of ['electric', 'fan', 'high-g']) for (const builtFor of ['', 'earth', 'lhs1140b', 'mars']) {
    const q = rallyRuns({ ...choice, rally: def.id, car, builtFor }, def).flat(), v = q[0]!.vehicle, what = `${def.id} ${car} ${builtFor}`;
    for (const x of q) assert.deepEqual(x.vehicle, v, what);
    // the car asked, whatever world it is asked to be built for
    assert.equal(q[0]!.base.id, car, what); assert.ok(!resolve({ ...choice, rally: def.id, car, builtFor }).refused.has(car), what);
    // built for LHS 1140 b where asked, but the car made for it is as it is made; built for Mars it would not carry
    // itself on LHS 1140 b, and is as it is built
    assert.equal(v.setupGravity, car === 'high-g' || builtFor !== 'lhs1140b' ? q[0]!.base.setupGravity : LHS_1140_B.gravity, what);
    // springs: the woven ones, as the Moon's and Titan's cold needs; the panel that faces the sky, as the Moon's vacuum needs
    assert.equal(v.shod, 'spring', what); assert.ok(v.powertrain === 'electric' && v.skyPanel, what);
  }
  // the builds offered: the track's worlds whose build carries the car on LHS 1140 b, by their gravity; none for a car
  // made for one world
  assert.deepEqual(buildsOf(choice).map(w => w.id), ['earth', 'lhs1140b']); assert.deepEqual(buildsOf({ ...choice, car: 'fan' }).map(w => w.id), ['earth', 'lhs1140b']);
  assert.deepEqual(buildsOf({ ...choice, car: 'high-g' }), []); assert.deepEqual(buildsOf({ ...FIRST_CHOICE, car: 'electric' }), []);
});

test('a car rests on its bump stops past the gravity its springs and their travel allow, and one built for Mars is wrecked on LHS 1140 b', () => {
  // the law written out: under g, springs made for g0 press in by the weight's share of each axle over its spring,
  // times g / g0; the car stands on its stops where that is more than where they rest under g0, plus `bump`
  // (with no air, so that the fans press with nothing)
  const stops = (v: Vehicle, g: number): boolean => {
    const W = v.mass * v.setupGravity + (v.fan?.force ?? 0), L = v.a + v.b;
    return Object.values(v.setups).some(su => [W * v.b / L / 2 / su.kf, W * v.a / L / 2 / su.kr].some(sag => sag * v.mass * g / W > sag + su.bump));
  };
  const LHS = LHS_1140_B;
  for (const v of CARS.filter(x => x.powertrain === 'electric')) for (const g of [1.35, 1.62, 3.71, 9.81, 18.33]) {
    const built = setUpFor(withDrive(v, 1, g), g);
    assert.equal(carries(built, LHS.gravity, 0), !stops(built, LHS.gravity), `${v.id} built for ${g}`);
  }
  assert.ok(carries(ELECTRIC, LHS.gravity, LHS.airDensity), 'Earth\'s car on LHS 1140 b: 1.87 times its gravity');
  assert.ok(!carries(setUpFor(withDrive(ELECTRIC, 1, 3.71), 3.71), LHS.gravity, LHS.airDensity), 'built for Mars: 4.9 times');
  // driven: the part of WORLD HOPS on LHS 1140 b with the autopilot at 0.9, the car built for Mars and as built
  const part = (v: Vehicle): { resets: number; damage: number } => {
    const t = buildTrack(HOPS.runs.map(q => ({ ...q, vehicle: v }))), r = legRace(t, 1, OPT), drive = autopilot(0.9);
    let resets = 0;
    for (let i = 0; i < 6000 && !r.out; i++) { raceStep(r, r.phase === 'run' ? drive(r) : IDLE, STEP); resets += r.events.filter(e => e.type === 'reset').length; r.events.length = 0; }
    return { resets, damage: r.car.damage };
  };
  // (as resolve would build it, were it offered: its kit as built, the panel for the Moon's vacuum, springs for tyres)
  const mars = part({ ...withSkyPanel(withKit(setUpFor(withDrive(ELECTRIC, 1, 3.71), 3.71), KIT_BUILT), { airDensity: 0 }), shod: 'spring' }), earth = part(HOPS.runs[1]!.vehicle);
  // (from its start line, standing, through its 1.07 km: put back 7 times and damaged to 0.73; as built 0.04, and put
  // back once, stuck 340 m in at the climb's 5 RIGHT, as it is not in a whole run, where it comes through at speed)
  assert.ok(mars.damage > 0.5 && mars.resets >= 5, `built for Mars: ${JSON.stringify(mars)}`); assert.ok(earth.damage < 0.1 && earth.resets <= 1, `as built: ${JSON.stringify(earth)}`);
});

test('a car comes out of a portal as it went in: its speed, slide, lean, spin and height by the new road, and what it has suffered and used', () => {
  for (const { runs, track } of TRACKS) for (let k = 0; k + 1 < runs.length; k++) {
    const what = `${runs[k]!.home.id} to ${runs[k + 1]!.home.id}`, a = atLine(k, 12, 0.8, 1, track), c = a.car;
    // sliding, turning and a little off the ground
    const { along, right } = ways(c); c.vel = [along[0] * 12 + right[0] * 2, 0.5, along[2] * 12 + right[2] * 2]; c.w = [0.1, 0.4, -0.2]; c.pos[1] += 0.3;
    c.damage = 0.3; c.parts.tread = [0.1, 0.2, 0.3, 0.4]; c.charge *= 0.5; c.wheel[0].brakeTemp = 600; c.wheel[1].tyreTemp = 333; c.motorTemp = [350, 360]; c.packTemp = 301; a.penalty = 10; a.time = 50;
    toOut(a);
    const b = legRace(track, k + 1, OPT), past = c.s - a.st.finishS; goThrough(a, b); assert.ok(c.clock > 0); assert.equal(b.car.clock, c.clock, 'the wind\'s clock goes on');
    const e = b.car;
    near(e.s, b.st.startS + past, 1e-9, what + ' s'); near(vlen(e.vel), vlen(c.vel), 1e-9, what + ' speed'); near(vlen(e.w), vlen(c.w), 1e-9, what + ' spin');
    // against the road's own way, but for the slopes of the two grounds
    // (the car's own axes from its attitude: those it keeps are the last substep's)
    const fwd = (x: Car): Vec3 => qTurn(x.q, [0, 0, -1]), up = (x: Car): Vec3 => qTurn(x.q, [0, 1, 0]);
    // each direction in the frame of the ground and the road at the car is the same on both sides
    const fa = frame(c), fb = frame(e);
    for (const [name, x, y] of [['the way', c.vel, e.vel], ['the spin', c.w, e.w], ['the nose', fwd(c), fwd(e)], ['the roof', up(c), up(e)]] as const) fa.forEach((axis, m) => near(vdot(y, fb[m]!), vdot(x, axis), 0.005 * Math.max(1, vlen([...x])), `${what} ${name} ${m}`));
    near(vdot(e.vel, fwd(e)), vdot(c.vel, fwd(c)), 1e-9, what + ' along the car'); near(vdot(e.w, up(e)), vdot(c.w, up(c)), 1e-9, what + ' yaw');
    const high = (x: Car): number => x.pos[1] - groundAt(x.st, x.pos[0], x.pos[2], x.hint, {} as Ground).h - x.rideH;
    near(high(e), high(c), 0.03, what + ' height');
    near(e.d, c.d, 1e-9, what + ' side'); const q = roadAt(b.st, e.s); near(Math.hypot(e.pos[0] - q.x, e.pos[2] - q.z), Math.abs(e.d), 0.06, what + ' place');
    assert.equal(e.damage, 0.3); assert.deepEqual(e.parts, c.parts); assert.notEqual(e.parts, c.parts); assert.equal(e.packTemp, c.packTemp);
    // the same car (since 2026-12-21): its mass, motors, pack and its charge in it, and its tyres, as warm as they were
    assert.deepEqual(e.spec, c.spec, what + ': the same car'); assert.equal(e.charge, c.charge, what + ' charge'); assert.deepEqual(e.motorTemp, c.motorTemp);
    assert.equal(e.wheel[1].tyreTemp, c.wheel[1].tyreTemp, what + ' tyres'); assert.notEqual(e.wheel[1].tyreTemp, b.car.env.temperature, what + ' tyres warm');
    assert.equal(e.wheel[0].brakeTemp, c.wheel[0].brakeTemp); assert.equal(e.env.gravity, runs[k + 1]!.env.gravity); assert.equal(e.spec, runs[k + 1]!.vehicle);
    assert.equal(b.phase, 'run'); assert.equal(b.time, a.time); assert.equal(b.penalty, 10); assert.deepEqual(b.splits, a.splits); near(b.splits.at(-1)!, a.time + 10, 1e-9, what + ' split');
  }
});

test('a car at rest on its springs at the portal is not struck or thrown on the other side', () => {
  for (const { runs, track } of TRACKS) for (let k = 0; k + 1 < runs.length; k++) {
    // (at rest on its springs on the ground there, as placeCar puts it, and not set down level as `place` does: on the
    // climb to WORLD HOPS's portal on LHS 1140 b a car set down level, built for Earth since 2026-12-21, came to the
    // portal pitching at 1.6 rad/s with its front springs pressed in 39 cm, and went on turning under the Moon's gravity)
    const a = legRace(track, k, OPT), c = a.car; a.phase = 'run'; c.hold = false; placeCar(c, a.st.finishS - 1, 0);
    c.vel = [c.fwd[0] * 9, c.fwd[1] * 9, c.fwd[2] * 9]; c.speed = c.speedF = 9; for (const w of c.wheel) w.omega = 9 / c.spec.R;
    toOut(a);
    const b = legRace(track, k + 1, OPT); goThrough(a, b);
    for (let i = 0; i < 90; i++) {
      const was = [...b.car.vel]; carStep(b.car, IDLE, STEP, OPT);
      assert.ok(Math.hypot(...b.car.vel.map((v, j) => v - was[j]!)) < 1.5, `${k}: no jump in speed in a tick`);
      assert.ok(Math.abs(b.car.vel[1]) < 1.6, `${k}: up and down ${b.car.vel[1]}`);
    }
    assert.ok(!b.car.events.some(e => e.type === 'hit')); assert.equal(b.car.damage, 0); assert.ok(b.car.up[1] > 0.95); assert.ok(b.car.s > b.st.startS + 8);
  }
});

test('past the portal\'s posts a car has missed it: the penalty, and standing on the road; off to the side within them it comes out on the road', () => {
  const wide = atLine(0, 12, 5); toOut(wide);
  assert.equal(wide.out, 'missed'); assert.equal(wide.penalty, PENALTY['off-road']); near(wide.splits[0]!, wide.time + wide.penalty, 1e-9, 'the penalty is in the time');
  const b = legRace(track, 1, OPT); goThrough(wide, b); assert.equal(vlen(b.car.vel), 0); assert.equal(b.car.d, 0); assert.equal(b.phase, 'run'); assert.equal(b.car.hold, false);
  // (from the Moon's wide road onto Mars's, which is narrower)
  const edge = atLine(1, 12, 3.5); toOut(edge); assert.equal(edge.out, 'through');
  const c = legRace(track, 2, OPT); goThrough(edge, c); near(c.car.d, roadAt(c.st, c.car.s).hw - PORTAL_EDGE, 1e-9, 'on the road');
  // the event is said once, however long the race is stepped on
  const n = edge.splits.length; raceStep(edge, IDLE, STEP); assert.equal(edge.splits.length, n); assert.equal(edge.events.filter(e => e.type === 'portal').length, 1);
});

test('each stage is left no faster than a car can brake from for what is past the portal, and the co-driver calls it', () => {
  for (const { runs, track } of TRACKS) {
  const { legs } = track.plan;
  assert.deepEqual(planLegs(runs), track.plan, 'the roads alone give the same plan as the stages');
  runs.forEach((q, k) => {
    const r = legRace(track, k, OPT), v = r.pace.vref, at = (s: number): number => v[Math.round(s / DS)]!, call = r.notes.find(n => n.text === 'PORTAL');
    if (k + 1 === runs.length) { assert.equal(legs[k]!.exit, undefined); assert.equal(call, undefined); assert.ok(r.notes.some(n => n.text === 'FINISH')); return; }
    const on = legRace(track, k + 1, OPT), out = at(r.st.finishS);
    assert.ok(out <= legs[k]!.exit! + 1e-4); near(on.pace.vref[Math.round(on.st.startS / DS)]!, out, 1e-3, q.home.id + ': the next begins at the speed this ends at');
    // from that speed, the next stage's reference falls no faster than its tyres can brake: mu g, with the aero kit's air (Titan's is thick)
    const n = runs[k + 1]!, mu = n.vehicle.tyres[on.st.def.surface].pace, i0 = Math.round(on.st.startS / DS);
    const kit = kitAir(n.vehicle, n.env) ?? { kD: 0, kX: 0 };
    for (let i = i0; i < i0 + 100; i++) assert.ok((on.pace.vref[i]! ** 2 - on.pace.vref[i + 1]! ** 2) / 2 / DS <= mu * n.env.gravity + (mu * kit.kD + kit.kX) * on.pace.vref[i]! ** 2, `${n.home.id} ${i}`);
    assert.ok(call && !r.notes.some(x => x.text === 'FINISH')); if (call.sub) assert.equal(call.sub, `${portalSpeed(legs[k]!.exit!)} KM/H`);
    assert.equal(r.rivals.length, 0);
  });
  }
  // onto the Moon the brakes are needed: without the Moon past it, the car would come far faster from Earth on WORLD
  // LINE, and from LHS 1140 b on WORLD HOPS
  for (const [{ runs, track }, k] of [[TRACKS[0]!, 0], [HOPS, 1]] as const) {
    assert.equal(runs[k + 1]!.home.id, 'moon');
    const alone = { runs: [runs[k]!], stages: [track.stages[k]!], plan: planLegs([runs[k]!]) }, before = legRace(alone, 0, OPT), end = Math.round(before.st.finishS / DS);
    assert.ok(before.pace.vref[end]! > 1.5 * track.plan.legs[k]!.exit!, runs[k]!.home.id); assert.match(legRace(track, k, OPT).notes.find(n => n.text === 'PORTAL')!.sub, /^\d+ KM\/H$/);
  }
});

test('the HUD shows the portal ahead from SIGN_FROM m before it: the world past it, its gravity, and the speed called where the road past it asks for less', () => {
  const { legs } = track.plan;
  // the electric car: the speed is called onto the Moon alone (docs/notes/portals.md), and that is 73.7 km/h, called as 70
  assert.deepEqual(legs.map(l => l.slow?.kmh ?? null), [70, null, null, null, null]);
  legs.forEach((l, k) => assert.deepEqual(l.next, k + 1 < runs.length ? { name: runs[k + 1]!.home.name, gravity: runs[k + 1]!.env.gravity } : undefined));
  // the most the car can go to be down to it at the line: the speed called from the line on, and before it, braking at
  // 0.72 of the tyres' grip with the aero kit's downforce, and its drag (pace.ts: BRAKING; this road has no surface map)
  const st = track.stages[0]!, { vehicle, env } = runs[0]!, most = legs[0]!.slow!.most, end = Math.round(st.finishS / DS);
  const mu = vehicle.tyres[st.def.surface].pace, kit = kitAir(vehicle, env)!;
  assert.ok(!st.patch && kit); for (let i = end; i < end + 5; i++) near(most[i]!, 70 / 3.6, 1e-5, 'the speed called');
  for (let i = end - 200; i < end; i++) { const u = most[i + 1]!, a = (most[i]! ** 2 - u * u) / 2 / DS; near(a / (0.72 * mu * (env.gravity + kit.kD * u * u) + kit.kX * u * u), 1, 1e-4, `braking at ${i}`); }
  const sign = (k: number, back: number, v = 10) => hudOf(moving(k, v, back), '', false, null).portal;
  assert.equal(sign(0, SIGN_FROM + 2), null); assert.equal(sign(4, 50), null, 'none before the finish');
  assert.deepEqual(sign(0, SIGN_FROM - 2), { world: 'Moon', gravity: '1.6 m/s²', speed: '70', metres: '400 m', tone: 'ok' });
  assert.deepEqual(sign(1, 101), { world: 'Mars', gravity: '3.7 m/s²', speed: '', metres: '110 m', tone: '' });
  assert.equal(sign(0, 200, 30)!.tone, '', 'faster than the portal, with the time to brake'); assert.equal(sign(0, 60, 30)!.tone, 'brake');
  // once through, none: the next stage's race shows its own
  const r = atLine(0, 10); toOut(r); assert.equal(portalAhead(r), null);
});

test('a car that brakes as the sign says, REACT s after it says so, is through each portal no faster than the road past it allows, in every car and at each setting of a fan car\'s fans', () => {
  // a driver who goes as fast as the road allows, as if no portal were there (the pace of the stage alone; a fan car's
  // with its fans off or at half, that of the car without them), at 0.8 to 0.9 of it, and who brakes hard once the sign
  // has said so for REACT s, down to the speed called, and then holds it, as the electric cars' motors slow them off the
  // throttle. At the whole pace the car is on the limit in the tightening right before the first portal, and braking
  // hard there takes it off the road (docs/notes/portals.md)
  const r0 = resolve(choice), cars = r0.cars.filter(v => !r0.refused.has(v.id)).map(v => v.id);
  for (const { def, runs: electric, track: et } of TRACKS) {
  const called: number[] = [];
  for (const id of cars) {
    const q = id === choice.car ? electric : rallyRuns({ ...choice, rally: def.id, car: id }, def).flat(), t = id === choice.car ? et : buildTrack(q);
    t.plan.legs.forEach((leg, k) => {
      const kmh = leg.slow?.kmh, { vehicle, env } = q[k]!;
      if (kmh === undefined) return;
      called.push(k);
      for (const fans of vehicle.fan ? FAN_LEVELS : [1]) {
        const free = buildPace(t.stages[k]!, fans === 1 ? vehicle : { ...vehicle, fan: undefined }, env, { entry: leg.entry });
        for (const skill of [0.8, 0.85, 0.9]) {
          const back = SIGN_FROM + 50, r = legRace(t, k, OPT), v = skill * free.vref[Math.round((r.st.finishS - back) / DS)]!, at = place(r, v, 0, back), c = at.car;
          c.speed = c.speedF = v;
          while (c.fanSet !== fans) carFans(c);
          let said = NaN, since = 0, down = NaN;
          for (let i = 0; i < 8000 && !at.out; i++) {
            const a = autoDrive(c, free, skill), left = at.st.finishS - c.s, slow = c.speedF * 3.6 <= kmh - 1;
            if (Number.isNaN(said) && portalAhead(at)?.state === 'brake') said = left;
            if (!Number.isNaN(said) && slow && Number.isNaN(down)) down = left;
            raceStep(at, since < REACT ? a : !slow ? { ...a, throttle: 0, brake: 1 } : c.speedF * 3.6 < kmh - 4 ? { ...a, brake: 0 } : { ...a, throttle: 0, brake: 0 }, STEP);
            if (!Number.isNaN(said)) since += STEP;
          }
          const what = `${id} on ${q[k]!.home.id}, fans ${fans}, at ${skill}: ${(c.speedF * 3.6).toFixed(1)} km/h at the portal, told at ${said.toFixed(0)} m`;
          // told before the car is down to the speed called, if at all; through, no faster than the road past allows
          assert.ok(!(down >= said), what); assert.equal(at.out, 'through', what); assert.ok(c.speedF <= leg.exit!, what);
          assert.ok(!at.events.some(e => e.type === 'reset'), what + ': no reset');
        }
      }
    });
  }
  // the speed is called onto the Moon in every car, and at no other portal: on WORLD LINE from Earth, at the first
  // (since DUNE CORRIDOR was laid for Titan), and on WORLD HOPS from LHS 1140 b, at the second
  // (and on WORLD HOPS the fan car's from Titan onto Mars too: built for Earth, its fans press it on Titan, in the thick
  // air and under a seventh of the gravity, with far more than its weight, and its pace there comes to the portal faster
  // than the road past it allows; since 2026-12-21, when the car became one car through every world)
  assert.deepEqual(called, cars.flatMap(id => def === LINE ? [0] : id === 'fan' ? [1, 3] : [1]), def.id);
  }
});

/** Drives a whole portal track with the autopilot at 0.9, from the count to the finish, and holds that it was never put
 *  back: the race at its finish, the ticks that ran, and the stages entered. */
function wholeRun(t: typeof track, what: string): { r: Race; counted: number; k: number } {
  let r = legRace(t, 0, OPT), k = 0, ticks = 0, counted = 0; const drive = autopilot(0.9);
  while (r.phase !== 'done' && ticks++ < 80000) {
    raceStep(r, r.phase === 'run' ? drive(r) : IDLE, STEP);
    if (r.phase === 'run') counted++;
    assert.ok(!r.events.some(e => e.type === 'reset'), `${what}: ${t.runs[k]!.home.id} at ${r.car.s}`); r.events.length = 0;
    if (r.out) { assert.equal(r.out, 'through', what); const on = legRace(t, ++k, OPT); goThrough(r, on); r = on; }
  }
  return { r, counted, k };
}

test('the whole track is driven from the count to the finish on one clock, with no reset', () => {
  const { r, counted, k } = wholeRun(track, LINE.id);
  assert.equal(k, runs.length - 1); assert.ok(r.result); assert.equal(r.result.splits.length, runs.length - 1); assert.equal(r.result.penalty, 0);
  near(r.result.time, counted * STEP, 3 * STEP, 'one clock over all the stages');
  // a run placed along the first stage (?at) has no splits behind it
  const placed = atLine(0, 5); passSplits(placed); assert.deepEqual(placed.splits, []);
  // the HUD: the last portal and not a split, and none on the stage's strip
  const h = hudOf(legRace(track, 1, OPT), '', false, null); assert.deepEqual(h.ticks, []); assert.deepEqual(h.strip.splits, []);
  const each = legTimes(r.result.splits, r.result.time); assert.equal(each.length, runs.length); near(each.reduce((a, b) => a + b, 0), r.result.time, 1e-9, 'the parts are the whole');
  assert.ok(r.result.time > track.plan.refTime && r.result.time < 1.25 * track.plan.refTime, `${r.result.time} against ${track.plan.refTime}`);
});

test('WORLD HOPS is driven whole in every car that runs it, with no reset, and no part of it takes a minute', () => {
  const r0 = resolve({ ...choice, rally: HOPS.def.id }), cars = r0.cars.filter(v => !r0.refused.has(v.id)).map(v => v.id);
  assert.equal(cars.length, 3);
  for (const id of cars) {
    const t = id === choice.car ? HOPS.track : buildTrack(rallyRuns({ ...choice, rally: HOPS.def.id, car: id }, HOPS.def).flat()), { r, k } = wholeRun(t, id);
    assert.equal(k, t.runs.length - 1, id); assert.ok(r.result, id); assert.equal(r.result.penalty, 0, id);
    const each = legTimes(r.result.splits, r.result.time);
    assert.ok(each.every(x => x < 60), `${id}: ${each.map(x => x.toFixed(1)).join(', ')}`);
  }
});

test('a portal\'s picture of a stage is taken where the chase camera would be over a car 1200 m along it, or 40% along a shorter one (render/portal.ts: portalEye)', () => {
  const branches = new Set<string>();
  for (const st of [...track.stages, buildStage(landStage(STAGES[0]!, EARTH_LAND))]) {
    const length = st.finishS - st.startS, d = Math.min(1200, 0.4 * length), s = st.startS + d;
    branches.add(d === 1200 ? 'far' : 'share');
    // the road's middle there, between its two samples, and its direction, written out again
    const f = s / DS, i = Math.floor(f), t = f - i, lerp = (a: Float32Array) => a[i]! + (a[i + 1]! - a[i]!) * t;
    const x = lerp(st.px), y = lerp(st.py) + 0.5, z = lerp(st.pz), tx = lerp(st.tx), tz = lerp(st.tz), l = Math.hypot(tx, tz);
    const e = portalEye(st), near = (a: readonly number[], b: readonly number[], what: string) => a.forEach((v, k) => assert.ok(Math.abs(v - b[k]!) < 1e-4, `${st.def.id} ${what}: ${a} against ${b}`));
    near(e.car, [x, y, z], 'the car');
    near(e.eye, [x - 6.5 * tx / l, y + 2, z - 6.5 * tz / l], 'the eye');
    near(e.at, [x + 5 * tx / l, y + 0.7, z + 5 * tz / l], 'what it looks at');
  }
  assert.deepEqual([...branches].sort(), ['far', 'share']);
});
