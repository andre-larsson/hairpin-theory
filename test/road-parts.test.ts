// More in the road (the plan's step 9; src/sim/stage.ts: RoadDef, RoadParts; world.ts: partsTerrain, partsScenery):
// each part is where the stage asks for it, has the shape it is made with, is called, and can be driven.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, LHS_1140_B, MOON, inConditions } from '../src/sim/environment.ts';
import { LOCK_SLIP, makeCar, placeCar, steerLock } from '../src/sim/physics.ts';
import { buildPace } from '../src/sim/pace.ts';
import {
  APEX_GAP, BRIDGE_HW, COURSES, DIP_LOAD, DS, GROUND, LACET_R, NARROW_HW, ROAD_STAGES, WET, ZONE_OTHER, ZONE_ROAD, groundAt, onSideRoad, roadAt, type Corner, type Ground, type Stage,
} from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, OTHER_SURFACE, RALLY_CAR, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const [MILL, SWITCH] = ROAD_STAGES as [typeof ROAD_STAGES[0], typeof ROAD_STAGES[0]];
const mill = generateStage(MILL), switchbacks = generateStage(SWITCH);
const corners = (st: Stage): Corner[] => st.segs.filter((g): g is Corner => g.type === 'c');
const g = {} as Ground;
const obstaclesNear = (st: Stage, x: number, z: number, r: number): number[] => {
  const out: number[] = [], l = st.obst.list;
  for (let i = 0; i < l.length; i += 3) if (Math.hypot(l[i]! - x, l[i + 1]! - z) < r) out.push(i);
  return out;
};

test('only the stages that ask for them have parts, each as many as asked, and each is called', () => {
  for (const def of COURSES) if (!def.road) assert.equal(generateStage(def).parts, undefined, def.id);
  for (const st of [mill, switchbacks]) {
    const p = st.parts!, r = st.def.road!, cs = corners(st), calls = st.notes.flatMap(n => [n.text, ...n.sub.split(' · ')]);
    const count = (what: string): number => calls.filter(c => c === what).length;
    assert.equal(p.dips.length, r.dips ?? 0); assert.equal(count('DIP'), p.dips.length);
    assert.equal(p.bumps.length, r.bumps ?? 0); assert.equal(count('BUMPS'), p.bumps.length);
    assert.equal(p.narrows.filter(n => !n.bridge).length, r.narrows ?? 0); assert.equal(count('NARROWS'), r.narrows ?? 0);
    assert.equal(p.bridges.length, r.bridges ?? 0); assert.equal(count('OVER BRIDGE'), p.bridges.length);
    assert.equal(cs.filter(c => c.junction).length, r.junctions ?? 0); assert.equal(count('AT JUNCTION'), r.junctions ?? 0);
    assert.equal(p.side.length, r.junctions ?? 0);
    assert.equal(cs.filter(c => c.drop).length, r.drops ?? 0); assert.equal(count('CARE DROP'), r.drops ?? 0);
    assert.equal(count('DON\'T CUT'), cs.filter(c => c.cut === 'dont').length); assert.equal(p.apex.length / 3, cs.filter(c => c.cut === 'dont').length);
    assert.equal(count('CUT'), cs.filter(c => c.cut === 'cut').length);
    assert.ok(cs.some(c => c.cut === 'cut') && cs.some(c => c.cut === 'dont'), `${st.def.id}: corners to cut and not to`);
  }
});

test('a dip is a crest upside down, and the pace takes it where it adds no more than the gravity to the load', () => {
  const plain = generateStage({ ...MILL, road: undefined });
  for (const d of mill.parts!.dips) {
    for (let i = Math.ceil((d.s - d.w) / DS); i <= Math.floor((d.s + d.w) / DS); i++) {
      const q = Math.cos((i * DS - d.s) / d.w * Math.PI / 2);
      assert.ok(Math.abs(mill.py[i]! - plain.py[i]! + d.h * q * q) < 1e-4, `the dip at ${d.s.toFixed(0)}, ${i * DS} m`);
    }
    const kappa = d.h * Math.PI ** 2 / (2 * d.w * d.w), i = Math.round(d.s / DS);
    for (const env of [EARTH, MOON]) {
      const pace = buildPace(mill, setUpFor(ELECTRIC, env.gravity), env), most = Math.sqrt(DIP_LOAD * env.gravity / kappa);
      assert.ok(pace.vref[i]! <= most * (1 + 1e-6), `${env.id}: ${pace.vref[i]} at the dip against ${most}`);
    }
  }
  // the car at the autopilot's speed: at the bottom its wheels carry m (g + v²κ), and some more as its springs overshoot
  const race = createRace(mill, CLASSIC, EARTH, { aids: true, auto: true }), drive = autopilot(0.9), seen = new Map<number, { v: number; most: number }>();
  for (let t = 0; t < 120000 && race.phase !== 'done'; t++) {
    const was = race.car.s;
    raceStep(race, race.phase === 'run' ? drive(race) : { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false }, STEP); race.events.length = 0;
    const c = race.car;
    mill.parts!.dips.forEach((d, k) => {
      if (Math.abs(c.s - d.s) > d.w / 2) return;
      const e = seen.get(k) ?? { v: 0, most: 0 }; seen.set(k, e);
      e.most = Math.max(e.most, c.wheel.reduce((a, w) => a + w.load, 0));
      if (was < d.s && c.s >= d.s) e.v = c.speed;
    });
  }
  assert.equal(seen.size, mill.parts!.dips.length);
  for (const [k, e] of seen) {
    const d = mill.parts!.dips[k]!, want = CLASSIC.mass * (EARTH.gravity + e.v * e.v * d.h * Math.PI ** 2 / (2 * d.w * d.w)), r = e.most / want;
    assert.ok(r > 0.97 && r < 1.3, `the dip at ${d.s.toFixed(0)} at ${e.v.toFixed(1)} m/s: ${r.toFixed(3)} of m (g + v²κ)`);
  }
});

test('narrow places and bridges are narrow; a bridge has parapets that stop a car, over a gully', () => {
  const p = mill.parts!;
  for (const w of p.narrows) {
    const i = Math.round((w.s0 + w.s1) / 2 / DS);
    assert.equal(mill.hw[i], Math.fround(w.bridge ? BRIDGE_HW : NARROW_HW));
  }
  for (const b of p.bridges) {
    for (let s = b.s0; s <= b.s1; s += 1) for (const sg of [-1, 1]) {
      const q = roadAt(mill, s), d = sg * (q.hw + 0.45);
      assert.ok(obstaclesNear(mill, q.x - q.tz * d, q.z + q.tx * d, 0.7).length > 0, `a parapet at ${s.toFixed(0)}, ${sg}`);
    }
    const q = roadAt(mill, (b.s0 + b.s1) / 2);
    for (const sg of [-1, 1]) {
      const d = sg * 20; groundAt(mill, q.x - q.tz * d, q.z + q.tx * d, q.i, g);
      assert.ok(q.y - g.h > 0.7 * b.depth, `the gully under the bridge at ${b.s0.toFixed(0)}: ${(q.y - g.h).toFixed(1)} m below, of ${b.depth.toFixed(1)}`);
    }
  }
});

test('a junction\'s side road is road, level, and clear; a drop falls away outside; a corner not to cut has its rock', () => {
  const p = mill.parts!;
  for (const r of p.side) for (let a = 30; a < r.len; a += 10) {
    const x = r.x + r.tx * a, z = r.z + r.tz * a;
    groundAt(mill, x, z, -1, g);
    assert.equal(g.zone, ZONE_ROAD, `the side road, ${a} m along`);
    assert.ok(Math.abs(g.h - r.y) < 0.08 * a + 0.5, `its grade: ${(g.h - r.y).toFixed(2)} m in ${a} m`);
    assert.equal(obstaclesNear(mill, x, z, r.hw).length, 0, 'nothing stands on it');
  }
  assert.ok(onSideRoad(p, p.side[0]!.x + p.side[0]!.tx * 50, p.side[0]!.z + p.side[0]!.tz * 50) > 49);
  for (const c of corners(switchbacks).filter(c => c.drop)) {
    const dr = switchbacks.parts!.drops.find(d => d.s0 === c.s0 - 10)!, q = roadAt(switchbacks, (c.s0 + c.s1) / 2), d = -c.dir * (q.hw + 25);
    groundAt(switchbacks, q.x - q.tz * d, q.z + q.tx * d, -1, g);
    assert.ok(q.y - g.h > 0.6 * dr.depth, `the drop at ${c.s0.toFixed(0)}: ${(q.y - g.h).toFixed(1)} m below the road, of ${dr.depth.toFixed(1)}`);
  }
  for (const st of [mill, switchbacks]) {
    corners(st).filter(c => c.cut === 'dont').forEach((c, k) => {
      const q = roadAt(st, (c.s0 + c.s1) / 2), x = st.parts!.apex[k * 3]!, z = st.parts!.apex[k * 3 + 1]!, r = st.parts!.apex[k * 3 + 2]!;
      const d = (x - q.x) * -q.tz + (z - q.z) * q.tx;
      assert.ok(Math.sign(d) === c.dir && Math.abs(Math.abs(d) - r - q.hw - APEX_GAP) < 1e-3, 'inside, at the apex');
      assert.ok(obstaclesNear(st, x, z, 0.01).length > 0, 'it stops a car');
    });
    for (const c of corners(st).filter(c => c.cut === 'cut')) {
      const i = Math.round((c.s0 + c.s1) / 2 / DS);
      assert.equal(c.dir > 0 ? st.dr[i] : st.dl[i], 0, 'no ditch inside a corner to cut');
    }
  }
});

test('the hairpins up a slope: eight, stacked a hairpin\'s width apart, climbing at the grade', () => {
  const c = switchbacks.parts!.climbs[0]!, pins = corners(switchbacks).filter(g => g.sev === 0 && g.s0 >= c.s0 - 1 && g.s1 <= c.s1 + 1);
  assert.equal(pins.length, SWITCH.road!.lacets!.hairpins);
  const rise = (switchbacks.py[Math.round(c.s1 / DS)]! - switchbacks.py[Math.round(c.s0 / DS)]!) / (c.s1 - c.s0);
  assert.ok(Math.abs(rise - c.grade) < 0.03, `the stack rises ${(100 * rise).toFixed(1)}% on average`);
  // the middle of each leg, and the nearest point of the next leg: a hairpin's width apart, higher by the road between
  for (let k = 0; k + 2 < pins.length; k++) {
    const a = roadAt(switchbacks, (pins[k]!.s1 + pins[k + 1]!.s0) / 2), b = roadAt(switchbacks, (pins[k + 1]!.s1 + pins[k + 2]!.s0) / 2);
    const apart = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(apart > 2 * LACET_R - 4 && apart < 2 * LACET_R + 8, `legs ${k} and ${k + 1}: ${apart.toFixed(1)} m apart`);
    assert.ok(b.y - a.y > 4, `leg ${k + 1} is ${(b.y - a.y).toFixed(1)} m above leg ${k}`);
  }
});

test('the autopilot drives both stages with no reset and no damage, on Earth and on the Moon', () => {
  for (const st of [mill, switchbacks]) for (const [env, v] of [[EARTH, RALLY_CAR], [MOON, setUpFor(ELECTRIC, MOON.gravity)]] as const) {
    const s = env === EARTH ? st : generateStage(st.def, env.land);
    const race = createRace(s, v, env, { aids: true, auto: true }), drive = autopilot(0.9);
    let resets = 0;
    for (let t = 0; t < 200000 && race.phase !== 'done'; t++) {
      raceStep(race, race.phase === 'run' ? drive(race) : { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false }, STEP);
      for (const e of race.events) if (e.type === 'reset') resets++;
      race.events.length = 0;
    }
    assert.ok(race.result, `${st.def.id} on ${env.id}: finished`);
    assert.equal(resets, 0, `${st.def.id} on ${env.id}: resets`);
    assert.equal(race.car.damage, 0, `${st.def.id} on ${env.id}: damage`);
  }
});

test('a change of surface: past it the road is the other surface\'s, the tyre grips it as that surface\'s own less a tenth, and the pace knows', () => {
  const p = switchbacks.parts!, ch = p.change!, q0 = roadAt(switchbacks, ch.s - 20), q1 = roadAt(switchbacks, ch.s + 20);
  assert.equal(ch.surface, 'gravel'); assert.equal(switchbacks.def.surface, 'tarmac');
  assert.equal(groundAt(switchbacks, q0.x, q0.z, q0.i, g).zone, ZONE_ROAD);
  assert.equal(groundAt(switchbacks, q1.x, q1.z, q1.i, g).zone, ZONE_OTHER);
  assert.equal(switchbacks.notes.filter(n => n.text === 'ONTO GRAVEL').length, 1);
  for (const rain of [false, true]) {
    const env = rain ? inConditions(EARTH, { weather: 'rain', hour: 'day' }) : EARTH, c = makeCar(switchbacks, RALLY_CAR, env);
    assert.deepEqual(c.ground[ZONE_OTHER], GROUND.gravel[0]);
    assert.equal(c.tyre.grip[ZONE_OTHER]!.mu, RALLY_CAR.tyres.gravel.grip[0].mu * OTHER_SURFACE * (rain ? WET.gravel : 1));
    assert.equal(c.tyre.grip[ZONE_OTHER]!.kp, RALLY_CAR.tyres.gravel.grip[0].kp);
  }
  // the pace: the same road without the change, slower past it by the square root of the grips' ratio where a corner sets it
  const same = generateStage({ ...SWITCH, road: { ...SWITCH.road!, change: undefined } }), a = buildPace(switchbacks, RALLY_CAR, EARTH), b = buildPace(same, RALLY_CAR, EARTH);
  const ratio = Math.sqrt(RALLY_CAR.tyres.gravel.pace * OTHER_SURFACE / RALLY_CAR.tyres.tarmac.pace);
  for (let i = 0; i < Math.floor(ch.s / DS) - 200; i++) assert.equal(a.vref[i], b.vref[i]);
  let slowest = -1;
  for (let i = Math.ceil(ch.s / DS) + 50; i < Math.round(switchbacks.finishS / DS); i++) if (slowest < 0 || b.vref[i]! < b.vref[slowest]!) slowest = i;
  assert.ok(Math.abs(a.vref[slowest]! / b.vref[slowest]! / ratio - 1) < 1e-5, `the slowest corner past it: ${(a.vref[slowest]! / b.vref[slowest]!).toFixed(5)} against ${ratio.toFixed(5)}`);
  // the steering's lock and the aids follow the road under the car: past the change, the gravel tyre's slip angle
  const car = makeCar(switchbacks, RALLY_CAR, EARTH), lock = (s: number): number => { placeCar(car, s, 0); return steerLock(car, 20); };
  const slip = (S: { tanAp: number }): number => LOCK_SLIP * Math.atan(S.tanAp);
  assert.ok(Math.abs(lock(ch.s - 20) - lock(ch.s + 20) - (slip(RALLY_CAR.tyres.tarmac.grip[0]) - slip(RALLY_CAR.tyres.gravel.grip[0]))) < 1e-12);
  // a road that changes its surface has no patches: theirs are the stage's own road's ruts and stones
  assert.throws(() => generateStage({ ...SWITCH, patches: { loose: 0.3 } }), RangeError);
  // on each land the road past it is as the land has it: snow on LHS 1140 b's, its loose ground on the Moon
  assert.equal(generateStage(SWITCH, LHS_1140_B.land).parts!.change!.surface, 'snow');
  assert.equal(generateStage(SWITCH, MOON.land).parts!.change!.surface, 'gravel');
});
