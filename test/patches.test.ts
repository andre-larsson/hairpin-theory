// A road whose surface changes along it and across it (stage.ts: PatchDef, underfoot): the map, what the tyres feel
// of it, what the pace and the autopilot make of it, and that the reference's three stages have none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, MOON } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { autoDrive, carStep, makeCar, placeCar } from '../src/sim/physics.ts';
import { COURSES, DS, LINE_HALF, MU_ICE, MU_MUD, RUT_APART, RUT_HALF, STAGES, ZONE_FIELD, ZONE_MOOR, ZONE_OFF, ZONE_ROAD, ZONE_VERGE, underfoot, type PatchMap, type Underfoot } from '../src/sim/stage.ts';
import { CLASSIC, RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { launch } from './pad.ts';

const course = (id: string) => COURSES.find(d => d.id === id)!;

test('the reference\'s three stages have no surface map', () => {
  for (const def of STAGES) { assert.equal(def.patches, undefined, def.id); assert.equal(generateStage(def).patch, undefined, def.id); }
});

test('what the tyres feel of the map: the swept line, loose stuff beside it, ice, mud and shade', () => {
  const n = 3, map = (o: Partial<PatchMap>): PatchMap => ({ line: new Float32Array(n), ice: new Float32Array(n), mud: new Float32Array(n), shade: new Float32Array(n), loose: 0, damp: 0, ruts: 0, ...o });
  const u = {} as Underfoot, mu = 0.8, verge = 0.7, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-12, `${a} against ${b}`);
  // beside the line, as loose as a verge where loose is 1, and on it as swept as the road
  const loose = map({ loose: 1, line: new Float32Array([1, 1, 1]) });
  near(underfoot(loose, 0, 0, 1 + LINE_HALF - 0.01, ZONE_ROAD, mu, verge, u).grip, 1);
  near(underfoot(loose, 0, 0, 1 - LINE_HALF - 1, ZONE_ROAD, mu, verge, u).grip, verge / mu);
  assert.ok(u.heap > 0, 'and it heaps');
  near(underfoot(map({ loose: 0.5 }), 0, 0, 3, ZONE_ROAD, mu, verge, u).grip, 1 + 0.5 * (verge / mu - 1));
  // ice, on the road and the verge: what rubber grips on ice, whatever the tyre grips elsewhere
  const ice = map({ ice: new Float32Array([1, 1, 0]) });
  near(underfoot(ice, 0, 0.5, 0, ZONE_VERGE, mu, verge, u).grip, MU_ICE / mu);
  near(underfoot(ice, 1, 0.5, 0, ZONE_ROAD, mu, verge, u).grip, 1 + 0.5 * (MU_ICE / mu - 1));      // half way out of the patch
  // mud: its grip, all of it mud, and rough; off the road none
  const mud = map({ mud: new Float32Array([1, 1, 1]) });
  near(underfoot(mud, 0, 0, 0, ZONE_ROAD, mu, verge, u).grip, MU_MUD / mu);
  assert.ok(u.mud === 1 && u.rough > 0 && u.heap > 0);
  for (const zone of [ZONE_OFF, ZONE_FIELD, ZONE_MOOR]) assert.equal(underfoot(mud, 0, 0, 0, zone, mu, verge, u).mud, 0);
  // shade: of the grip, the share `damp` where it is full
  near(underfoot(map({ shade: new Float32Array([1, 1, 1]), damp: 0.15 }), 0, 0, 0, ZONE_ROAD, 1.05, 0.7, u).grip, 0.85);
});

test('the ruts: their shape, and a car whose wheels stand in them sits lower by their depth there', () => {
  const n = 3, p = { line: new Float32Array(n), ice: new Float32Array(n), mud: new Float32Array(n), shade: new Float32Array(n), loose: 0, damp: 0, ruts: 0.04 };
  const u = {} as Underfoot, dip = (d: number) => underfoot(p, 0, 0, d, ZONE_ROAD, 1, 1, u).dip;
  assert.equal(dip(RUT_APART), 0.04); assert.equal(dip(-RUT_APART), 0.04);
  assert.equal(dip(0), 0); assert.equal(dip(RUT_APART + RUT_HALF), 0); assert.equal(dip(2), 0);
  for (const d of [-0.9, -0.6, 0.55, 0.8, 0.95]) {
    const slope = underfoot(p, 0, 0, d, ZONE_ROAD, 1, 1, u).dipSlope, h = 1e-6;
    assert.ok(Math.abs(slope - (dip(d + h) - dip(d - h)) / (2 * h)) < 1e-6, `the slope at ${d}`);
  }
  // basalt-yard, on a straight where the line runs down the middle
  const st = generateStage(course('basalt-yard')), map = st.patch!;
  let at = -1;
  for (let i = 20; i < st.n - 20 && at < 0; i++) { let ok = true; for (let j = i - 4; j <= i + 4; j++) ok &&= Math.abs(map.line[j]!) < 1e-3 && map.mud[j] === 0; if (ok) at = i; }
  assert.ok(at > 0, 'a straight');
  const rest = (ruts: number): { y: number; dips: number } => {
    map.ruts = ruts;
    const c = makeCar(st, RALLY_CAR, EARTH);
    placeCar(c, at * DS, 0); c.hold = true;
    for (let t = 0; t < 240; t++) carStep(c, { steer: 0, throttle: 0, brake: 0, analog: true }, STEP, { aids: false, auto: false });
    let dips = 0;
    for (const w of c.wheel) dips += underfoot(map, at, 0, w.lx, ZONE_ROAD, 1, 1, u).dip / 4;
    map.ruts = 0.04;
    return { y: c.pos[1], dips };
  };
  const ruts = rest(0.04), flat = rest(0);
  assert.ok(ruts.dips > 0.01, 'its wheels stand in the ruts');
  assert.ok(Math.abs((flat.y - ruts.y) / ruts.dips - 1) < 0.05, `it sits ${(flat.y - ruts.y).toFixed(4)} m lower, the ruts are ${ruts.dips.toFixed(4)} m deep there`);
});

test('on a patch of ice the tyres grip as rubber does on ice', () => {
  // The mountain stage on Earth, in the middle of a patch of ice 20 m long or more: the car, settled on its springs,
  // brakes on locked wheels, and slows by its grip; against the same spot with the ice taken away. What the slope,
  // the air and the rolling take is measured by letting the car roll in neutral, and taken from both.
  const st = generateStage(course('col-descent')), p = st.patch!, need = 10;
  let mid = -1;
  for (let i = 0, run = 0; i < st.n && mid < 0; i++) { run = p.ice[i] === 1 ? run + 1 : 0; if (run === need) mid = i - need / 2; }
  assert.ok(mid > 0, 'it has a patch of ice 20 m long');
  const slow = (iced: boolean, brake: number): number => {
    const saved = Float32Array.from(p.ice);
    if (!iced) p.ice.fill(0);
    const c = makeCar(st, RALLY_CAR, EARTH);
    placeCar(c, mid * DS - 2, p.line[mid]!);
    c.hold = true;
    for (let t = 0; t < 120; t++) carStep(c, { steer: 0, throttle: 0, brake: 0, analog: true }, STEP, { aids: false, auto: false });
    c.hold = false; c.gear = 0;
    launch(c, 8);
    if (brake) for (const w of c.wheel) w.omega = 0;
    const v0 = c.speed;
    for (let t = 0; t < 15; t++) carStep(c, { steer: 0, throttle: 0, brake, analog: true }, STEP, { aids: false, auto: false });
    p.ice.set(saved);
    return v0 - c.speed;
  };
  const ice = slow(true, 1) - slow(true, 0), tarmac = slow(false, 1) - slow(false, 0);
  const ratio = ice / tarmac, grips = MU_ICE / RALLY_CAR.tyres.tarmac.grip[0].mu;
  assert.ok(Math.abs(ratio / grips - 1) < 0.01, `the car slows ${ratio.toFixed(3)} as much on ice, the grips say ${grips.toFixed(3)}`);
});

test('the pace knows the map, ice lies only where snow can, and the autopilot keeps to the swept line', () => {
  const def = course('col-descent'), earth = generateStage(def), moon = generateStage(def, MOON.land);
  assert.ok(earth.patch!.ice.some(x => x > 0) && earth.patch!.shade.some(x => x > 0), 'ice and shade on Earth');
  assert.ok(moon.patch!.ice.every(x => x === 0) && moon.patch!.shade.every(x => x === 0), 'none on the Moon');
  const with_ = buildPace(earth, RALLY_CAR, EARTH).refTime;
  const saved = Float32Array.from(earth.patch!.ice); earth.patch!.ice.fill(0);
  const without = buildPace(earth, RALLY_CAR, EARTH).refTime; earth.patch!.ice.set(saved);
  assert.ok(with_ > without, `the pace is slower over the ice: ${with_.toFixed(1)} s against ${without.toFixed(1)} s`);
  // basalt-yard, with loose gravel beside the line: the autopilot's wheels stay off it
  const st = generateStage(course('basalt-yard')), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true });
  let off = 0, n = 0;
  for (let t = 0; t < 200000 && race.phase !== 'done'; t++) {
    raceStep(race, race.phase === 'run' ? autoOf(race) : { steer: 0, throttle: 0, brake: 0, analog: false }, STEP);
    race.events.length = 0;
    const c = race.car, i = Math.round(c.s / 2);
    if (race.phase === 'run' && i > 0 && i < st.n) { off += Math.abs(c.d - st.patch!.line[i]!); n++; }
  }
  assert.ok(race.result, 'it finishes');
  assert.equal(race.car.damage, 0);
  assert.ok(off / n < 0.6, `the car is ${(off / n).toFixed(2)} m from the line on average`);
});
const autoOf = (r: Race) => autoDrive(r.car, r.pace, 0.9);

test('the autopilot drives the mountain stage over its ice and the course under a dome through its mud, with no reset and no damage', () => {
  for (const [id, vehicle] of [['col-descent', RALLY_CAR], ['basalt-yard', CLASSIC]] as const) {
    const st = generateStage(course(id)), race = createRace(st, vehicle, EARTH, { aids: true, auto: true });
    let resets = 0;
    for (let t = 0; t < 60000 && race.phase !== 'done'; t++) {
      raceStep(race, race.phase === 'run' ? autoOf(race) : { steer: 0, throttle: 0, brake: 0, analog: false }, STEP);
      for (const e of race.events) if (e.type === 'reset') resets++;
      race.events.length = 0;
    }
    assert.ok(race.result, id + ': it finishes');
    assert.equal(resets, 0, id); assert.equal(race.car.damage, 0, id);
  }
});
