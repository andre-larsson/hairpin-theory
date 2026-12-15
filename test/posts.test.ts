// A fence's post that gives way (src/sim/physics.ts: breaks; the plan's Z): struck faster than POST_HOLDS it breaks,
// takes from the car J = POST_WORK / v + POST_MASS v along the way out of it, and is gone for the rest of the run; a
// replay shows it broken from the tick it broke. The answers: momentum (a car's centre of mass changes its speed by
// J / m whatever the point the impulse acts at), the law written out again, and a twin car with no post.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import { createRecording, createReplay, record } from '../src/game/replay.ts';
import { STEP } from '../src/game/stepper.ts';
import { buildRoadsideMesh } from '../src/render/roadside.ts';
import { EARTH } from '../src/sim/environment.ts';
import { carStep, placeCar, POST_HOLDS, POST_HURT, POST_MASS, POST_WORK, type Car, type Input } from '../src/sim/physics.ts';
import { COURSES, STAGES, projectStage, type Projection, type RoadsideThing, type Stage } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { makePad, padCar, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

/** A car settled on the pad and set going straight ahead at v m/s, in neutral. */
function going(pad: Stage, v: number): Car {
  const c = padCar(pad, RALLY_CAR, EARTH);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, NOTHING, RAW, H);
  c.hold = false; c.gear = 0;
  c.vel = [c.fwd[0] * v, 0, c.fwd[2] * v]; c.speed = v; c.speedF = v;
  for (const w of c.wheel) w.omega = v / c.spec.R;
  return c;
}
/** A fence's post on the pad `ahead` m straight ahead of the car, which gives way. */
function post(pad: Stage, c: Car, ahead: number): number {
  const x = c.pos[0] + c.fwd[0] * ahead, z = c.pos[2] + c.fwd[2] * ahead, o = pad.obst.list.length;
  pad.obst.list.push(x, z, 0.07); pad.obst.w = 1 << 20;
  const k = Math.floor(x / 8) + Math.floor(z / 8) * pad.obst.w;
  pad.obst.map.set(k, [...pad.obst.map.get(k) ?? [], o]);
  (pad.obst.gives ??= new Map()).set(o, 0);
  return o;
}
const along = (c: Car): number => c.vel[0] * c.fwd[0] + c.vel[2] * c.fwd[2];

test('a post struck faster than it holds breaks, and takes from the car the work to break it and the post\'s momentum', () => {
  for (const v of [6, 12, 20, 30]) {
    const a = makePad('tarmac'), b = makePad('tarmac'), car = going(a, v), twin = going(b, v), o = post(a, car, 4);
    let broke: { at: number; v: number } | null = null, tick = -1;
    for (let i = 0; i < 240 && !broke; i++) {
      carStep(car, NOTHING, H, RAW); step(twin, NOTHING, RAW, H);
      for (const e of car.events) if (e.type === 'broke') { broke = e; tick = i; }
      car.events.length = 0;
    }
    assert.ok(broke && broke.at === o && car.broken.has(o), `at ${v} m/s it did not break`);
    // struck square on by the front circle: the speed into it is the car's, and the centre of mass loses J / m
    assert.ok(Math.abs(broke.v - along(twin)) < 1e-3 * v, `struck at ${broke.v}, going ${along(twin)}`);
    const J = POST_WORK / broke.v + POST_MASS * broke.v, lost = along(twin) - along(car);
    assert.ok(J < broke.v * car.spec.mass / 2, 'less than stops the car');
    assert.ok(Math.abs(lost - J / car.spec.mass) < 1e-6 * J / car.spec.mass, `at ${v} m/s it lost ${lost} m/s, not ${J / car.spec.mass}`);
    // and goes on through where it stood, as fast as its twin less about that, the post gone (its wheels, which turned
    // on as fast as before, give back a little of it as they slow to the ground's speed)
    for (let i = tick; i < 240; i++) { carStep(car, NOTHING, H, RAW); step(twin, NOTHING, RAW, H); car.events.length = 0; }
    const after = along(twin) - along(car);
    assert.ok(after > 0.85 * J / car.spec.mass && after <= J / car.spec.mass * 1.001, `at ${v} m/s: ${after} m/s lost after, of ${J / car.spec.mass}`);
    assert.equal(car.broken.size, 1);
  }
});

test('a post that breaks hurts the car as a hit at a quarter of the speed it came at; slower, it stands', () => {
  for (const [v, harm] of [[25, 1], [25, 0.5], [12, 1]] as const) {
    const pad = makePad('tarmac'), c = going(pad, v);
    post(pad, c, 4);
    let at = 0;
    for (let i = 0; i < 240 && !c.broken.size; i++) { carStep(c, NOTHING, H, { ...RAW, harm }); for (const e of c.events) if (e.type === 'broke') at = e.v; c.events.length = 0; }
    // the hit's speed, as it hurts: past 2.5 m/s a share of 0.035 a metre a second (physics.ts: hitAt)
    const hurts = at * POST_HURT * harm;
    assert.ok(Math.abs(c.damage - Math.max(0, (hurts - 2.5) * 0.035)) < 1e-12, `at ${v} m/s, harm ${harm}: damage ${c.damage}`);
  }
  // a car that creeps into it at 2.5 m/s, slower than it holds: it stands, and stops the car as a tree would
  const pad = makePad('tarmac'), c = going(pad, POST_HOLDS - 0.5), o = post(pad, c, 3);
  for (let i = 0; i < 480; i++) step(c, NOTHING, RAW, H);
  assert.ok(!c.broken.has(o), 'it broke');
  const x = pad.obst.list[o]!, z = pad.obst.list[o + 1]!;
  assert.ok((x - c.pos[0]) * c.fwd[0] + (z - c.pos[2]) * c.fwd[2] > c.spec.bumperStep, 'the car came through it');
});

test('every fence\'s post of a stage gives way, and nothing else does', () => {
  let posts = 0;
  for (const def of COURSES) {
    const st = generateStage(def), g = st.obst.gives ?? new Map<number, number>(), o = st.obst.list;
    for (const [at, i] of g) {
      const t = st.roadside[i]!;
      assert.equal(t.kind, 'fence', def.id);
      assert.ok(o[at] === t.x && o[at + 1] === t.z, `${def.id}: a post that is not where its obstacle is`);
    }
    const fences = st.roadside.filter(t => t.kind === 'fence').length;
    assert.equal(g.size, fences, `${def.id}: ${g.size} posts that give way of ${fences}`);
    posts += fences;
  }
  assert.ok(posts > 500, `${posts} posts in all`);
});

test('each post\'s span of the roadside\'s mesh is its post, and its rails\' span runs to the next post', () => {
  const run: RoadsideThing[] = [0, 1, 2].map(k => ({ kind: 'fence', x: 100 + 2.5 * k, y: 0, z: 100, ax: 1, az: 0, len: k < 2 ? 2.5 : 0, y1: 0, n: 0 }));
  const m = buildRoadsideMesh({ roadside: run })!, dv = new DataView(m.mesh.verts.buffer, m.mesh.verts.byteOffset), idx = m.mesh.idx;
  const xs = (from: number, to: number): number[] => Array.from(idx.subarray(from, to), i => dv.getFloat32(i * 32, true));
  for (const [k, t] of run.entries()) {
    const s = m.spans.get(t)!;
    assert.ok(s[1] > s[0], 'a post');
    for (const x of xs(s[0], s[1])) assert.ok(Math.abs(x - t.x) < 0.2, `post ${k}: a vertex at ${x}`);
    if (t.len) { assert.ok(s[3] > s[2]); for (const x of xs(s[2], s[3])) assert.ok(x > t.x - 0.2 && x < t.x + t.len + 0.2, `rails ${k}: a vertex at ${x}`); }
    else assert.equal(s[3], s[2], 'the last post has no rails');
  }
  // between them, every index of the run
  const all = run.flatMap(t => { const s = m.spans.get(t)!; return [s[1] - s[0], s[3] - s[2]]; }).reduce((a, b) => a + b);
  assert.equal(all, idx.length);
});

test('a replay shows a post broken from the tick it broke, and whole before', () => {
  // NORTH CUT, which has fields with fences since 2026-12-15 (AX); after GO the car is put beside a post (the second: short of the first it meets another) and sent at it
  const st = generateStage(STAGES[0]!), race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: false }), rec = createRecording(race.car);
  const [, at] = [...st.obst.gives!.keys()], x = st.obst.list[at!]!, z = st.obst.list[at! + 1]!;
  const g = { i: -1, t: 0, d: 0, s: 0 } as Projection;
  projectStage(st, x, z, -1, g);
  let tick = 0, sent = false, brokeAt = -1;
  for (; tick < 2000 && brokeAt < 0; tick++) {
    if (race.phase === 'run' && !sent) {
      // beside the road where the post is, 2 m short of it across, and sliding at it at 12 m/s
      const c = race.car, side = Math.sign(g.d), from = g.d - side * (c.spec.bumperR + 0.07 + 2);
      placeCar(c, g.s, from);
      const dx = x - c.pos[0], dz = z - c.pos[2], l = Math.hypot(dx, dz);
      c.vel = [dx / l * 12, 0, dz / l * 12];
      sent = true;
    }
    raceStep(race, IDLE, STEP);
    record(rec, race);
    if (race.events.some(e => e.type === 'broke' && e.at === at)) brokeAt = tick;
    race.events.length = 0;
  }
  assert.ok(brokeAt > 0, 'the post did not break');
  const replay = createReplay(rec);
  assert.ok(!replay.seek(brokeAt - 1).broken.has(at!), 'broken before');
  assert.ok(replay.seek(brokeAt).broken.has(at!), 'whole after');
  assert.ok(replay.seek(0).broken.size === 0, 'broken at the start');
});
