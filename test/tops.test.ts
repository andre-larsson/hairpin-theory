// Obstacles with a height (src/sim/physics.ts: lowestOver, over, land; the plan's AW): each tree, rock, post and stone
// wall has a top, as high as it is drawn, which a car whose lowest point is higher passes over. The answers: the
// models' own highest points; a car that does not turn, in no air, rises and falls as y0 + v t - g t² / 2, and its
// lowest point is its wheels', each hanging at its spring's full length, written out again here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBirch, buildRock, buildSpruce } from '../src/render/models.ts';
import { buildRoadsideMesh } from '../src/render/roadside.ts';
import { buildGateMesh } from '../src/render/stage-mesh.ts';
import { THEMES } from '../src/render/theme.ts';
import { EARTH, type Environment } from '../src/sim/environment.ts';
import { EARTH_LAND, MOON_LAND } from '../src/sim/land.ts';
import { carStep, type Car } from '../src/sim/physics.ts';
import { COURSES, TOPS, groundAt, type Ground, type RoadsideKind, type RoadsideThing, type Stage } from '../src/sim/stage.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage, wallIndex } from '../src/sim/world.ts';
import { makePad, padCar, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, NOTHING = { steer: 0, throttle: 0, brake: 0, analog: true };
const NO_AIR: Environment = { ...EARTH, airDensity: 0 };

/** The highest point of a mesh, m (a vertex is 32 bytes, its position the first three floats). */
function highest(m: { verts: Uint8Array; nv: number }): number {
  const dv = new DataView(m.verts.buffer, m.verts.byteOffset);
  let hi = -Infinity;
  for (let i = 0; i < m.nv; i++) hi = Math.max(hi, dv.getFloat32(i * 32 + 4, true));
  return hi;
}

test('each thing that stops a car is as high as it is drawn', () => {
  const th = THEMES.gravel;
  // the rock the stages draw (render/stage-view.ts: buildRock(th, 3)), the spruce near and far, the birch
  assert.ok(Math.abs(highest(buildRock(th, 3)) - TOPS.rock) < 1e-3, `rock ${highest(buildRock(th, 3))}`);
  for (const lod of [0, 1]) assert.ok(Math.abs(highest(buildSpruce(th, lod)) - TOPS.spruce) < 1e-3, `spruce ${lod}`);
  assert.ok(Math.abs(highest(buildBirch(th)) - TOPS.birch) < 1e-3, `birch ${highest(buildBirch(th))}`);
  // a post, a pole, a chevron and a kilometre post, each alone at its foot at 0
  for (const kind of ['fence', 'pole', 'chevron', 'km'] as const satisfies readonly RoadsideKind[]) {
    const t: RoadsideThing = { kind, x: 100, y: 0, z: 100, ax: 1, az: 0, len: 0, y1: 0, n: 7 };
    const m = buildRoadsideMesh({ roadside: [t] } as unknown as Stage)!;
    assert.ok(Math.abs(highest(m.mesh) - TOPS[kind]) < 1e-3, `${kind}: drawn to ${highest(m.mesh)}, its top ${TOPS[kind]}`);
  }
  // a stone wall's stretch, between its ends at 0
  const wall: RoadsideThing[] = [{ kind: 'stone', x: 100, y: 0, z: 100, ax: 1, az: 0, len: 3, y1: 0, n: 0 }, { kind: 'stone', x: 103, y: 0, z: 100, ax: 1, az: 0, len: 0, y1: 0, n: 0 }];
  assert.ok(Math.abs(highest(buildRoadsideMesh({ roadside: wall } as unknown as Stage)!.mesh) - TOPS.stone) < 1e-3, 'a stone wall');
  // the gates' posts, as high as their banner's top
  const st = generateStage(COURSES[0]!), m = buildGateMesh(st);
  const tops = st.gates.map(g => Math.max(g.yl, g.yr, g.q.y) + TOPS.gate);
  assert.ok(Math.abs(highest(m) - Math.max(...tops)) < 1e-3, `gates ${highest(m)} ${tops}`);
});

test('every obstacle and wall of a stage has its top, over the ground at its foot', () => {
  const tmp = {} as Ground;
  for (const land of [EARTH_LAND, MOON_LAND]) for (const def of COURSES) {
    const st = generateStage(def, land), o = st.obst.list, tops = st.obst.top!;
    assert.equal(tops.length * 3, o.length, `${def.id} on ${land.id}`);
    for (let i = 0; i < tops.length; i++) {
      groundAt(st, o[3 * i]!, o[3 * i + 1]!, -1, tmp);
      // a rock is set into the ground by up to 0.4 of itself, so its top is over the ground by at least a little
      assert.ok(tops[i]! > tmp.h - 0.05 && tops[i]! < tmp.h + 25, `${def.id} on ${land.id}: a top ${tops[i]! - tmp.h} m over the ground`);
    }
    // a post, a pole, a chevron and a kilometre post: their foot and their height, exactly
    for (const t of st.roadside) {
      if (t.kind === 'stone' || t.kind === 'snowpole') continue;
      const k = o.findIndex((x, j) => j % 3 === 0 && x === t.x && o[j + 1] === t.z);
      assert.ok(k >= 0, `${def.id}: a ${t.kind} that is no obstacle`);
      assert.equal(tops[k / 3], t.y + TOPS[t.kind], `${def.id}: a ${t.kind}`);
    }
    const w = st.walls;
    assert.equal((w.top ?? []).length * 5, w.list.length * 2, `${def.id}: the walls' tops`);
  }
  // a village's stone walls stand 0.9 m over their ends' ground, and its houses have no top
  const village = generateStage(COURSES.find(d => d.id === 'mill-race')!), w = village.walls, wt = w.top!;
  let stones = 0, houses = 0;
  for (let i = 0; i < w.list.length; i += 5) {
    if (wt[i / 5 * 2] === Infinity) { houses++; assert.equal(wt[i / 5 * 2 + 1], Infinity); continue; }
    for (const e of [0, 1]) {
      groundAt(village, w.list[i + 2 * e]!, w.list[i + 2 * e + 1]!, -1, tmp);
      assert.ok(Math.abs(wt[i / 5 * 2 + e]! - tmp.h - TOPS.stone) < 0.05, `a stone wall ${wt[i / 5 * 2 + e]! - tmp.h} m high`);
    }
    stones++;
  }
  assert.ok(stones > 10 && houses > 10, `${stones} stretches of stone wall, ${houses} of houses' walls`);
});

/** A car settled on the pad, in no air, then lifted `lift` m and set going ahead at v m/s and up at vy m/s, not turning. */
function thrown(pad: Stage, lift: number, v: number, vy: number): Car {
  const c = padCar(pad, RALLY_CAR, NO_AIR);
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, NOTHING, RAW, H);
  c.hold = false;
  // in neutral, so that no engine turns the car through its wheels as it flies
  c.pos[1] += lift; c.vel = [c.fwd[0] * v, vy, c.fwd[2] * v]; c.w = [0, 0, 0]; c.gear = 0;
  for (const w of c.wheel) w.omega = v / c.spec.R;
  return c;
}
/** The car's lowest point under its centre of mass, written out again: each wheel hangs at its spring's full length
 *  (its mount `top` m up the car, its tyre's bottom `free + R` below that); the lowest of the four. For a car level
 *  to a hair, as a settled car on the pad is. */
const hangs = (c: Car): number => Math.min(...c.wheel.map(w => c.spec.top - w.free - c.spec.R));
/** How far the axles' lowest points are apart in height: the line through them sets the lowest point at a circle's
 *  end, out past the wheels; this is the most that moves it (the margin of the tests below). */
const spread = (c: Car): number => { const f = c.wheel.filter(w => w.front), r = c.wheel.filter(w => !w.front); return Math.abs(Math.min(...f.map(w => w.free)) - Math.min(...r.map(w => w.free))); };

/** A wall across the car's way, `ahead` m ahead of its centre of mass, `r` m to either side of its line, its top at
 *  `left` m on the left end and `right` m on the right, 10 m to either side. */
function wallAcross(pad: Stage, c: Car, ahead: number, r: number, left: number, right: number): void {
  const x = c.pos[0] + c.fwd[0] * ahead, z = c.pos[2] + c.fwd[2] * ahead;
  pad.walls = wallIndex([x - c.right[0] * 10, z - c.right[2] * 10, x + c.right[0] * 10, z + c.right[2] * 10, r], 8, 1 << 20, [left, right]);
}

test('a car thrown high enough passes over a wall 0.9 m high, and one a little lower strikes it (in no air)', () => {
  const v = 15, g = NO_AIR.gravity, D = 8, r = 0.3, top = TOPS.stone;
  for (const [left, right] of [[top, top], [top - 0.4, top + 0.4]] as const)      // level, and across a slope: the top at the car's line is 0.9 m
    for (const clear of [true, false]) {
      const pad = makePad('tarmac'), probe = thrown(pad, 0, v, 0), low0 = probe.pos[1] + hangs(probe), margin = 0.06 + 2 * spread(probe);
      // rising at vy, so that the front circle, which comes first into the wall's reach, is just over or just under its top
      // there: it reaches it when the centre of mass is D - bumperStep - bumperR - r on, at t_in; over the whole crossing
      // the lowest point is least at one end of it, since the throw is a parabola that opens down
      const sp = probe.spec, tIn = (D - sp.bumperStep - sp.bumperR - r) / v, tOut = (D + sp.bumperStep + sp.bumperR + r) / v;
      const vy = 2.5, at = (lift: number, t: number): number => low0 + lift + vy * t - g * t * t / 2;
      const lift = (clear ? top + margin : top - margin) - Math.min(at(0, tIn), clear ? at(0, tOut) : Infinity);
      assert.ok(lift > 0.3, `thrown from ${lift} m up: on its wheels still`);
      const c = thrown(pad, lift, v, vy);
      wallAcross(pad, c, D, r, left, right);
      if (clear) assert.ok(at(lift, tIn) >= top + margin - 1e-9 && at(lift, tOut) >= top + margin - 1e-9);
      let hits = 0;
      const x0 = c.pos[0], z0 = c.pos[2];
      for (let i = 0; i < tOut / H + 2; i++) { carStep(c, NOTHING, H, RAW); hits += c.events.filter(e => e.type === 'hit').length; c.events.length = 0; }
      const gone = Math.hypot(c.pos[0] - x0, c.pos[2] - z0);
      const way = `${left === right ? 'level' : 'across a slope'}, ${clear ? 'over' : 'under'}`;
      if (clear) {
        // over it untouched: on at v, the distance v t, no blow
        assert.equal(c.damage, 0, way);
        assert.ok(Math.abs(Math.hypot(c.vel[0], c.vel[2]) - v) < 1e-6, `${way}: ${Math.hypot(c.vel[0], c.vel[2])} m/s`);
        assert.ok(gone > D + sp.bumperStep + sp.bumperR + r, `${way}: ${gone} m`);
      } else {
        assert.ok(c.damage > 0 && hits > 0, `${way}: no blow`);
        assert.ok(gone < D, `${way}: it came ${gone} m, through the wall`);
      }
    }
});

test('a car on its wheels meets a rock lower than its body, as before', () => {
  // a rock whose top is 0.25 m up, lower than the car's floor: a wheel on the ground is lower still
  const pad = makePad('tarmac'), c = thrown(pad, 0, 12, 0), x = c.pos[0] + c.fwd[0] * 5, z = c.pos[2] + c.fwd[2] * 5;
  pad.obst.list.push(x, z, 0.4); pad.obst.top = [0.25]; pad.obst.w = 1 << 20; pad.obst.map.set(Math.floor(x / 8) + Math.floor(z / 8) * pad.obst.w, [0]);
  for (let i = 0; i < 240; i++) step(c, NOTHING, RAW, H);
  assert.ok(c.damage > 0, 'no blow');
  assert.ok((c.pos[0] - x) * c.fwd[0] + (c.pos[2] - z) * c.fwd[2] < 0, 'through the rock');
});

test('a car that comes down onto a top lands on it, and is not pushed off sideways', () => {
  // a broad rock under the car's middle, its top 1 m up; the car let go 0.3 m over it, still
  const pad = makePad('tarmac'), probe = thrown(pad, 0, 0, 0), top = 1;
  const c = thrown(pad, top + 0.3 - (probe.pos[1] + hangs(probe)), 0, 0), x = c.pos[0], z = c.pos[2];
  pad.obst.list.push(x, z, 0.5); pad.obst.top = [top]; pad.obst.w = 1 << 20; pad.obst.map.set(Math.floor(x / 8) + Math.floor(z / 8) * pad.obst.w, [0]);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 2 / H; i++) { step(c, NOTHING, RAW, H); if (i >= 1.5 / H) { lo = Math.min(lo, c.pos[1]); hi = Math.max(hi, c.pos[1]); } }
  // it rests there, its lowest point on the top, where it was let go: over its last half second it moves by less than
  // a centimetre
  assert.ok(Math.abs(c.pos[1] + hangs(c) - top) < 0.02, `its lowest point ${c.pos[1] + hangs(c)} m up`);
  assert.ok(Math.hypot(c.pos[0] - x, c.pos[2] - z) < 0.05, `moved ${Math.hypot(c.pos[0] - x, c.pos[2] - z)} m`);
  assert.ok(hi - lo < 0.01, `it went up and down by ${hi - lo} m`);
});
