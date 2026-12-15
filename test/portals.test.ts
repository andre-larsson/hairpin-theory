// A portal track (src/game/portals.ts): the car that comes out of a portal is the car that went in, turned to the new
// road (physics.ts: throughPortal); the clock, the penalties and the times at the portals go on; each stage is left no
// faster than the next can be entered; and the whole of WORLD LINE is driven from the count to the finish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, choiceOf, paramsOf, rallyKeyOf, rallyRuns, resolve } from '../src/game/choice.ts';
import { buildTrack, goThrough, legRace, legTimes, planLegs, portalTrack } from '../src/game/portals.ts';
import { PENALTY, passSplits, portalSpeed, raceStep, type Race } from '../src/game/race.ts';
import { EVENTS, PORTAL_TRACKS, RALLIES } from '../src/game/rally.ts';
import { STEP } from '../src/game/stepper.ts';
import { kitAir } from '../src/sim/pace.ts';
import { PORTAL_EDGE, carStep, type Car } from '../src/sim/physics.ts';
import { DS, groundAt, roadAt, type Ground } from '../src/sim/stage.ts';
import { qTurn, vcross, vdot, vlen, vnorm, type Vec3 } from '../src/sim/util.ts';
import { CARS } from '../src/sim/vehicle.ts';
import { hudOf } from '../src/ui/hud.ts';
import { autopilot } from './support.ts';

const LINE = PORTAL_TRACKS[0]!, OPT = { aids: true, auto: true }, IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
const choice = { ...FIRST_CHOICE, rally: LINE.id, car: 'electric' }, runs = rallyRuns(choice, LINE).flat(), track = buildTrack(runs);
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b} (by ${by})`);

/** A race on stage `k` with its car `back` m before the finish line at `v` m/s along the road, `d` m to its side. */
function atLine(k: number, v: number, d = 0): Race {
  const r = legRace(track, k, OPT), c = r.car;
  r.phase = 'run'; c.hold = false;
  const s = r.st.finishS - 1, q = roadAt(r.st, s), g = groundAt(r.st, q.x - q.tz * d, q.z + q.tx * d, q.i, {} as Ground);
  c.pos = [q.x - q.tz * d, g.h + c.rideH, q.z + q.tx * d]; c.s = s; c.d = d; c.hint = q.i; c.hullHint.fill(q.i);
  for (const w of c.wheel) { w.hint = q.i; w.omega = v / c.spec.R; }
  const phi = Math.atan2(q.tx, -q.tz); c.q = [0, -Math.sin(phi / 2), 0, Math.cos(phi / 2)]; c.vel = [q.tx * v, 0, q.tz * v];
  return r;
}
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
  // the cars made for one world run it too, set up for each
  assert.deepEqual(r.cars.filter(v => !r.refused.has(v.id)).map(v => v.id).sort(), CARS.filter(v => v.powertrain === 'electric').map(v => v.id).sort());
  for (const car of ['moon-rover', 'high-g']) for (const q of rallyRuns({ ...choice, car }, LINE).flat()) { assert.equal(q.base.id, car); assert.equal(q.vehicle.setupGravity, q.env.gravity); }
  // and elsewhere they are still their own world's alone
  assert.ok(!resolve({ ...FIRST_CHOICE, world: 'mars' }).cars.some(v => v.id === 'moon-rover'));
  assert.deepEqual(runs.map(q => q.home.id), ['earth', 'moon', 'mars', 'titan', 'lhs1140b']);
  // one key for the whole, whichever stage is asked, and another for another car
  assert.equal(rallyKeyOf(choice), rallyKeyOf({ ...choice, world: 'mars', weather: 'rain' })); assert.notEqual(rallyKeyOf(choice), rallyKeyOf({ ...choice, car: 'fan' }));
});

test('a car comes out of a portal as it went in: its speed, slide, lean, spin and height by the new road, and what it has suffered and used', () => {
  for (let k = 0; k + 1 < runs.length; k++) {
    const what = `${runs[k]!.home.id} to ${runs[k + 1]!.home.id}`, a = atLine(k, 12, 0.8), c = a.car;
    // sliding, turning and a little off the ground
    const { along, right } = ways(c); c.vel = [along[0] * 12 + right[0] * 2, 0.5, along[2] * 12 + right[2] * 2]; c.w = [0.1, 0.4, -0.2]; c.pos[1] += 0.3;
    c.damage = 0.3; c.parts.tread = [0.1, 0.2, 0.3, 0.4]; c.charge *= 0.5; c.wheel[0].brakeTemp = 600; c.motorTemp = [350, 360]; c.packTemp = 301; a.penalty = 10; a.time = 50;
    toOut(a);
    const b = legRace(track, k + 1, OPT), past = c.s - a.st.finishS; goThrough(a, b);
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
    assert.equal(e.damage, 0.3); assert.deepEqual(e.parts, c.parts); assert.notEqual(e.parts, c.parts); assert.equal(e.charge, c.charge); assert.equal(e.packTemp, c.packTemp); assert.deepEqual(e.motorTemp, c.motorTemp);
    assert.equal(e.wheel[0].brakeTemp, c.wheel[0].brakeTemp); assert.equal(e.env.gravity, runs[k + 1]!.env.gravity); assert.equal(e.spec, runs[k + 1]!.vehicle);
    assert.equal(b.phase, 'run'); assert.equal(b.time, a.time); assert.equal(b.penalty, 10); assert.deepEqual(b.splits, a.splits); near(b.splits.at(-1)!, a.time + 10, 1e-9, what + ' split');
  }
});

test('a car at rest on its springs at the portal is not struck or thrown on the other side', () => {
  for (let k = 0; k + 1 < runs.length; k++) {
    const a = atLine(k, 9); toOut(a);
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
  const edge = atLine(0, 12, 3.5); toOut(edge); assert.equal(edge.out, 'through');
  const c = legRace(track, 1, OPT); goThrough(edge, c); near(c.car.d, roadAt(c.st, c.car.s).hw - PORTAL_EDGE, 1e-9, 'on the road');
  // the event is said once, however long the race is stepped on
  const n = edge.splits.length; raceStep(edge, IDLE, STEP); assert.equal(edge.splits.length, n); assert.equal(edge.events.filter(e => e.type === 'portal').length, 1);
});

test('each stage is left no faster than a car can brake from for what is past the portal, and the co-driver calls it', () => {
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
  // from Earth to the Moon the brakes are needed: without the Moon past it, the car would come far faster
  const free = planLegs(runs.slice(0, 1)), onEarth = legRace({ ...track, plan: free }, 0, OPT), end = Math.round(onEarth.st.finishS / DS);
  assert.ok(onEarth.pace.vref[end]! > 1.5 * legs[0]!.exit!); assert.match(legRace(track, 0, OPT).notes.find(n => n.text === 'PORTAL')!.sub, /^\d+ KM\/H$/);
});

test('the whole track is driven from the count to the finish on one clock, with no reset', () => {
  let r = legRace(track, 0, OPT), k = 0, ticks = 0, counted = 0; const drive = autopilot(0.9);
  while (r.phase !== 'done' && ticks++ < 80000) {
    raceStep(r, r.phase === 'run' ? drive(r) : IDLE, STEP);
    if (r.phase === 'run') counted++;
    assert.ok(!r.events.some(e => e.type === 'reset'), `${runs[k]!.home.id} at ${r.car.s}`); r.events.length = 0;
    if (r.out) { const on = legRace(track, ++k, OPT); goThrough(r, on); r = on; }
  }
  assert.equal(k, runs.length - 1); assert.ok(r.result); assert.equal(r.result.splits.length, runs.length - 1); assert.equal(r.result.penalty, 0);
  near(r.result.time, counted * STEP, 3 * STEP, 'one clock over all the stages');
  // a run placed along the first stage (?at) has no splits behind it
  const placed = atLine(0, 5); passSplits(placed); assert.deepEqual(placed.splits, []);
  // the HUD: the last portal and not a split, and none on the stage's strip
  const h = hudOf(legRace(track, 1, OPT), '', false, null); assert.deepEqual(h.ticks, []); assert.deepEqual(h.strip.splits, []);
  const each = legTimes(r.result.splits, r.result.time); assert.equal(each.length, runs.length); near(each.reduce((a, b) => a + b, 0), r.result.time, 1e-9, 'the parts are the whole');
  assert.ok(r.result.time > track.plan.refTime && r.result.time < 1.25 * track.plan.refTime, `${r.result.time} against ${track.plan.refTime}`);
});
