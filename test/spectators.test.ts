// Spectators (docs/PLAN.md, W; src/sim/world.ts: spectators; src/game/race.ts: towardCrowd): where they stand,
// measured against every sample of the road and not by what placed them; on which lands; and a car driven at them,
// which is put back on the road before any part of it reaches anyone, for 15 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PENALTY, RESET_PENALTY, createRace, raceStep, type ResetReason } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH } from '../src/sim/environment.ts';
import { BARE_EARTH_LAND, LHS_1140_B_LAND, MARS_LAND, MOON_LAND, TITAN_LAND } from '../src/sim/land.ts';
import { placeCar } from '../src/sim/physics.ts';
import { COURSES, DOME_STAGES, STAGES, type Crowd, type Stage } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { RING_MORE, generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
const courses = COURSES.filter(d => !d.test);
const stages = new Map<string, Stage>(courses.map(d => [d.id, generateStage(d)]));

test('each crowd\'s ring keeps 3 m from the edge of every leg of the road, and its people stand inside it', () => {
  for (const st of stages.values()) {
    assert.ok(st.crowds.length >= 4, `${st.def.id}: ${st.crowds.length} crowds`);
    for (const c of st.crowds) {
      let least = Infinity;
      for (let i = 0; i < st.n; i++) least = Math.min(least, Math.hypot(st.px[i]! - c.x, st.pz[i]! - c.z) - st.hw[i]!);
      assert.ok(least - c.ring >= 3 - 1e-9, `${st.def.id}: a ring ${(least - c.ring).toFixed(2)} m from the road's edge`);
      assert.ok(Math.abs(c.ring - c.r - 1.5) < 1e-12, `${st.def.id}: a ring ${c.ring - c.r} m wider than its group`);
    }
    let people = 0;
    for (const it of [st.people.stand, st.people.sit]) for (let k = 0; k < it.count; k++, people++) {
      const x = it.data[k * 8]!, z = it.data[k * 8 + 2]!;
      assert.ok(st.crowds.some(c => Math.hypot(x - c.x, z - c.z) <= c.r + 0.01), `${st.def.id}: someone outside every group`);
    }
    assert.ok(people >= st.crowds.length * 2, `${st.def.id}: ${people} people in ${st.crowds.length} crowds`);
  }
});

test('off Earth no one stands, in the open or under a dome, and a camera on a stand is where a group would be (AU)', () => {
  const counts: number[] = [];
  for (const def of courses) for (const land of [MOON_LAND, MARS_LAND, TITAN_LAND, LHS_1140_B_LAND, BARE_EARTH_LAND]) {
    const st = generateStage(def, land), cams = st.people.cameras;
    assert.equal(st.crowds.length + st.people.stand.count + st.people.sit.count, 0, `${def.id} on ${land.id}`);
    counts.push(cams.count);
    for (let k = 0; k < cams.count; k++) {
      const x = cams.data[k * 8]!, z = cams.data[k * 8 + 2]!;
      // as far from the road's edge as a group's ring, at its smallest (1.6 m, and 1.5 m more), keeps 3 m from it
      let least = Infinity, at = 0;
      for (let i = 0; i < st.n; i++) { const d = Math.hypot(st.px[i]! - x, st.pz[i]! - z) - st.hw[i]!; if (d < least) { least = d; at = i; } }
      assert.ok(least >= 3 + 1.5 + 1.6 - 1e-9, `${def.id} on ${land.id}: a camera ${least.toFixed(2)} m from the road's edge`);
      // facing the road: its front, (sin a, cos a), toward a part of it as near as its nearest give or take 15 m (on
      // the inside of a hairpin the other leg may be the nearer)
      const fx = cams.data[k * 8 + 5]!, fz = cams.data[k * 8 + 4]!;
      let faces = false;
      for (let i = 0; i < st.n && !faces; i++) {
        const rx = st.px[i]! - x, rz = st.pz[i]! - z;
        faces = Math.hypot(rx, rz) - st.hw[i]! <= least + 15 && (fx * rx + fz * rz) / Math.hypot(rx, rz) > 0.9;
      }
      assert.ok(faces, `${def.id} on ${land.id}: a camera that faces away from the road, ${least.toFixed(1)} m from it at ${at}`);
      // and on the ground, where no tree or rock stands
      for (let i = 0; i < st.obst.list.length; i += 3) assert.ok(Math.hypot(st.obst.list[i]! - x, st.obst.list[i + 1]! - z) >= st.obst.list[i + 2]! + 0.6, `${def.id}: a camera in a tree`);
    }
  }
  assert.ok(counts.filter(n => n >= 4).length >= counts.length * 0.9, 'cameras on most courses: ' + counts.join(' '));
  // on Earth, in the open and under a dome, the groups and no camera
  for (const def of courses) assert.equal(stages.get(def.id)!.people.cameras.count, 0, def.id);
  for (const def of DOME_STAGES) {
    const earth = generateStage(def), moon = generateStage(def, MOON_LAND);
    assert.ok(earth.crowds.length > 0 && earth.people.cameras.count === 0, `${def.id} under a dome on Earth`);
    assert.ok(moon.crowds.length === 0 && moon.people.cameras.count > 0, `${def.id} under a dome on the Moon`);
  }
});

test('the ring is wider than its group by more than a car goes in a tick', () => {
  // the fastest any car went on the eight courses was 46 m/s (tools/drive.ts, 2026-12-14); 70 m/s for a margin
  assert.ok(RING_MORE > 70 * STEP, `${RING_MORE} m against ${70 * STEP} m`);
});

test('a car driven at a crowd is put back on the road before any part of it reaches anyone, for 15 s', () => {
  assert.equal(PENALTY.spectator, 15);
  for (const why of ['driver', 'rolled', 'off-road'] as const) assert.equal(PENALTY[why], RESET_PENALTY);
  const st = stages.get(STAGES[0]!.id)!, R = RALLY_CAR.bumperR;
  // a crowd away from the gates whose way from the road is clear of trees and rocks
  const clear = (c: Crowd, x: number, z: number): boolean => {
    const l = st.obst.list, dx = c.x - x, dz = c.z - z, len = Math.hypot(dx, dz);
    for (let i = 0; i < l.length; i += 3) {
      const t = Math.max(0, Math.min(1, ((l[i]! - x) * dx + (l[i + 1]! - z) * dz) / (len * len)));
      if (Math.hypot(l[i]! - x - dx * t, l[i + 1]! - z - dz * t) < l[i + 2]! + 2) return false;
    }
    return true;
  };
  let tried = 0;
  for (const c of st.crowds) {
    if (c.s < st.startS + 100 || c.s > st.finishS - 100) continue;
    const race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), car = race.car;
    while (race.phase !== 'run') raceStep(race, NOTHING, STEP);
    placeCar(car, c.s, 0);
    if (!clear(c, car.pos[0], car.pos[2])) continue;
    // sent at the crowd's middle at 25 m/s, sliding
    const dx = c.x - car.pos[0], dz = c.z - car.pos[2], l = Math.hypot(dx, dz);
    car.vel[0] = dx / l * 25; car.vel[2] = dz / l * 25;
    const penalty = race.penalty, resets: ResetReason[] = [];
    let least = Infinity;
    for (let i = 0; i < 300 && !resets.length; i++) {
      raceStep(race, NOTHING, STEP);
      for (const e of race.events) if (e.type === 'reset') resets.push(e.why);
      race.events.length = 0;
      if (resets.length) break;
      for (let k = -1; k <= 1; k++) least = Math.min(least, Math.hypot(car.pos[0] + car.fwd[0] * k * RALLY_CAR.bumperStep - c.x, car.pos[2] + car.fwd[2] * k * RALLY_CAR.bumperStep - c.z) - R);
    }
    // (a car that the ditch rolls on its way is put back for that, short of the crowd)
    if (resets[0] === 'rolled' && least > c.ring) continue;
    assert.deepEqual(resets, ['spectator'], `at ${c.s.toFixed(0)} m`);
    assert.equal(race.penalty - penalty, 15);
    // no part of the car came among the people, nor within the ring less a tick's way
    assert.ok(least > c.r, `the car came within ${least.toFixed(2)} m of the crowd's middle, whose people stand to ${c.r.toFixed(2)} m`);
    assert.ok(least > c.ring - 25 * STEP - 1e-9, `${least.toFixed(2)} m, the ring ${c.ring.toFixed(2)} m`);
    // and it is on the road, at a standstill
    const v = Math.hypot(car.vel[0], car.vel[1], car.vel[2]);
    assert.ok(Math.abs(car.d) < 1 && v < 0.5, `put back ${car.d.toFixed(2)} m across the road at ${v.toFixed(2)} m/s`);
    tried++;
  }
  assert.ok(tried >= 3, `${tried} crowds tried`);
});

test('a crowd stands on the inside of every hairpin', () => {
  let count = 0;
  for (const st of stages.values()) for (const c of st.segs) {
    if (c.type !== 'c' || c.sev !== 0) continue;
    const k = st.crowds.find(k => k.s >= c.s0 && k.s <= c.s1);
    assert.ok(k, `${st.def.id}: no crowd at the hairpin at ${(c.s0 - st.startS).toFixed(0)} m`);
    // on its inside: the side the corner turns to (right of the way (tx, tz) is (−tz, tx))
    const i = Math.round(k.s / 2), side = Math.sign((k.x - st.px[i]!) * -st.tz[i]! + (k.z - st.pz[i]!) * st.tx[i]!);
    assert.equal(side, c.dir, `${st.def.id}: a crowd on the outside of a hairpin`);
    count++;
  }
  assert.ok(count >= 25, `${count} hairpins`);
});

test('the autopilot drives SWITCHBACKS, its nine hairpins with a crowd inside each, and is never put back for them', () => {
  const st = stages.get('switchbacks')!, race = createRace(st, RALLY_CAR, EARTH, { aids: true, auto: true }), drive = autopilot(0.9);
  let crowd = 0;
  for (let i = 0; i < 40000 && race.phase !== 'done'; i++) {
    raceStep(race, race.phase === 'run' ? drive(race) : NOTHING, STEP);
    for (const e of race.events) if (e.type === 'reset' && e.why === 'spectator') crowd++;
    race.events.length = 0;
  }
  assert.ok(race.result, 'it finishes');
  assert.equal(crowd, 0);
});
