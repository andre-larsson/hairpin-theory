// A stage's route as a small map (src/game/route.ts): held to the stage's own road, read here from its samples (px, py,
// pz, every DS m) and its gates, and to the race's rule for the splits, written out again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeOf, scaleBar, type Route } from '../src/game/route.ts';
import { MARS, MOON } from '../src/sim/environment.ts';
import { COURSES, DS, LAND_STAGES, ROAD_STAGES, STAGES, otherWay, type Stage, type StageDef } from '../src/sim/stage.ts';
import { generateStage } from '../src/sim/world.ts';

const NORTH_CUT = STAGES[0]!, SWITCHBACKS = ROAD_STAGES[1]!, CRATER_RING = COURSES.find(d => d.id === 'crater-ring')!, COL = COURSES.find(d => d.id === 'col-descent')!;
// open, under a dome, with hairpins and a change of ground, the other way, on another world's land and on a landform
const CASES: [string, StageDef, Stage['land'] | undefined][] = [
  ['north-cut', NORTH_CUT, undefined], ['crater-ring', CRATER_RING, undefined], ['switchbacks', SWITCHBACKS, undefined],
  ['switchbacks the other way', otherWay(SWITCHBACKS), undefined], ['col-descent on Mars', COL, MARS.land], ['crater-rim on the Moon', LAND_STAGES[0]!, MOON.land],
];
const stages = new Map(CASES.map(([name, def, land]) => [name, generateStage(def, land)]));
const each = (f: (name: string, st: Stage) => void): void => { for (const [name, st] of stages) f(name, st); };

const pair = (r: Route, k: number): [number, number] => [r.line[k * 2]!, r.line[k * 2 + 1]!];
const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
/** The first and the last road sample of the stage: on every stage here the lines are on samples. */
const ends = (st: Stage): [number, number] => {
  const i0 = st.startS / DS, i1 = st.finishS / DS;
  assert.ok(Number.isInteger(i0) && Number.isInteger(i1), `${st.def.id}: the lines are on road samples`);
  return [i0, i1];
};
/** A route with a sample on every other road sample: route sample k is road sample i0 + 2k. */
const everyOther = (st: Stage): Route => { const [i0, i1] = ends(st); assert.equal((i1 - i0) % 2, 0); return routeOf(st, (i1 - i0) / 2 + 1); };

test('the line starts at the start line and ends at the finish, where the stage puts its gates', () => {
  each((name, st) => {
    const r = routeOf(st), last = r.line.length / 2 - 1;
    assert.deepEqual(pair(r, 0), r.start.map(Math.fround), name); assert.deepEqual(pair(r, last), r.finish.map(Math.fround), name);
    const [a, b] = [st.gates.find(g => g.kind === 'start')!.q, st.gates.find(g => g.kind === 'finish')!.q];
    // from the start to the finish on the map, in metres, east and south, is the gates' own
    assert.ok(Math.abs((r.finish[0] - r.start[0]) * r.scale - (b.x - a.x)) < 0.01, name);
    assert.ok(Math.abs((r.finish[1] - r.start[1]) * r.scale - (b.z - a.z)) < 0.01, name);
  });
});

test('the line fits the square of side 1, reaching across it one way and centred the other', () => {
  each((name, st) => {
    const r = routeOf(st), xs: number[] = [], ys: number[] = [];
    for (let k = 0; k < r.line.length; k += 2) { xs.push(r.line[k]!); ys.push(r.line[k + 1]!); }
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    assert.ok(x0 >= 0 && y0 >= 0 && x1 <= 1 && y1 <= 1, name);
    assert.ok(Math.abs(Math.max(x1 - x0, y1 - y0) - 1) < 1e-6, name);
    assert.ok(Math.abs(x0 + x1 - 1) < 1e-6 && Math.abs(y0 + y1 - 1) < 1e-6, name + ': centred');
    assert.ok(Math.abs(r.size[0] - (x1 - x0)) < 1e-6 && Math.abs(r.size[1] - (y1 - y0)) < 1e-6, name);
  });
});

test('the line keeps the road\'s shape: distances between far samples stand as the road\'s do, north up', () => {
  each((name, st) => {
    const r = everyOther(st), [i0] = ends(st), n = r.line.length / 2;
    const road = (k: number): [number, number] => [st.px[i0 + 2 * k]!, st.pz[i0 + 2 * k]!];
    const ks = [0, Math.floor(n / 3), Math.floor(n / 2), Math.floor(2 * n / 3), n - 1];
    for (const [a, b, c, d] of [[0, 4, 1, 3], [0, 2, 2, 4], [1, 2, 3, 0]] as const) {
      const map = dist(pair(r, ks[a]!), pair(r, ks[b]!)) / dist(pair(r, ks[c]!), pair(r, ks[d]!));
      const own = dist(road(ks[a]!), road(ks[b]!)) / dist(road(ks[c]!), road(ks[d]!));
      assert.ok(Math.abs(map / own - 1) < 1e-4, `${name}: ${map} against the road's ${own}`);
    }
    // north (−z) up and east (+x) to the right, with y down: the map's steps go as the road's
    const [u, v] = [pair(r, 0), pair(r, ks[2]!)], [p, q] = [road(0), road(ks[2]!)];
    assert.ok(Math.abs((v[0] - u[0]) * r.scale - (q[0] - p[0])) < 0.01 && Math.abs((v[1] - u[1]) * r.scale - (q[1] - p[1])) < 0.01, name);
  });
});

test('the line along its samples is as long as the road between the lines, to a percent', () => {
  each((name, st) => {
    const r = routeOf(st);
    let len = 0;
    for (let k = 1; k < r.line.length / 2; k++) len += dist(pair(r, k - 1), pair(r, k));
    const road = (st.finishS - st.startS) / r.scale;
    assert.ok(Math.abs(len / road - 1) < 0.01, `${name}: ${len * r.scale} m against ${st.finishS - st.startS} m`);
  });
});

test('the line cuts no corner: every road sample between the lines is within 0.3 m of it, hairpins too', () => {
  each((name, st) => {
    const r = routeOf(st), [i0, i1] = ends(st), n = r.line.length / 2, step = (st.finishS - st.startS) / (n - 1);
    let worst = 0;
    for (let i = i0; i <= i1; i++) {
      // the road sample is between route samples k and k + 1, as the route takes them evenly along the road
      const k = Math.min(Math.floor((i * DS - st.startS) / step), n - 2), a = pair(r, k).map(v => v * r.scale), b = pair(r, k + 1).map(v => v * r.scale);
      const [ox, oz] = [st.px[i]! - st.px[i0]! + r.start[0] * r.scale, st.pz[i]! - st.pz[i0]! + r.start[1] * r.scale];
      const ab = [b[0]! - a[0]!, b[1]! - a[1]!], t = Math.max(0, Math.min(1, ((ox - a[0]!) * ab[0]! + (oz - a[1]!) * ab[1]!) / (ab[0]! ** 2 + ab[1]! ** 2 || 1)));
      worst = Math.max(worst, Math.hypot(ox - a[0]! - ab[0]! * t, oz - a[1]! - ab[1]! * t));
    }
    assert.ok(worst < 0.3, `${name}: ${worst.toFixed(3)} m off the road`);
  });
});

test('climbed and descended: every rise and every fall of the road between the lines, summed', () => {
  each((name, st) => {
    const r = routeOf(st), [i0, i1] = ends(st);
    let up = 0, down = 0;
    for (let i = i0; i < i1; i++) { const d = st.py[i + 1]! - st.py[i]!; if (d > 0) up += d; else down -= d; }
    assert.ok(Math.abs(r.up - up) < 1e-6 && Math.abs(r.down - down) < 1e-6, `${name}: ${r.up} up and ${r.down} down against ${up} and ${down}`);
    assert.ok(Math.abs(r.up - r.down - (st.py[i1]! - st.py[i0]!)) < 1e-6, name + ': it ends as high as it climbed more than it descended');
  });
  // the mountain stage descends at 7.2% over 10 km (stage.ts: MOUNTAIN_STAGES), so 720 m less what its hills give back
  const col = routeOf(stages.get('col-descent on Mars')!);
  assert.ok(col.down > 690 && col.down < 760 && col.up < 30, `${col.down} down, ${col.up} up`);
});

test('the profile is the road\'s height, fitted into 0 to 1, and its rise the metres between its lowest and highest', () => {
  each((name, st) => {
    const r = everyOther(st), [i0] = ends(st), ys = Array.from(r.profile, (_, k) => st.py[i0 + 2 * k]!), lo = Math.min(...ys), hi = Math.max(...ys);
    assert.equal(r.profile.length, r.line.length / 2, name);
    assert.equal(Math.min(...r.profile), 0, name); assert.equal(Math.max(...r.profile), 1, name);
    assert.ok(Math.abs(r.rise - (hi - lo)) < 1e-4, name);
    r.profile.forEach((p, k) => assert.ok(Math.abs(p - (ys[k]! - lo) / (hi - lo)) < 1e-5, `${name}: sample ${k}`));
  });
});

test('the splits are where the race takes them, a third and two thirds of the way, in order along the line', () => {
  each((name, st) => {
    const r = routeOf(st), n = r.line.length / 2, along: number[] = [];
    let total = 0;
    for (let k = 1; k < n; k++) total += dist(pair(r, k - 1), pair(r, k));
    // how far along the line each split lies: on the first segment that passes within 0.3 m of it (the road bends a
    // little between two samples of the line; two parts of a road keep 25 m apart, stage.ts: traceLayout)
    for (const [i, p] of r.splits.entries()) {
      let s = 0, found = -1;
      for (let k = 1; k < n && found < 0; k++) {
        const a = pair(r, k - 1), b = pair(r, k), ab = dist(a, b), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (ab * ab || 1)));
        if (dist(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) * r.scale < 0.3) {
          found = s + ab * t;
          // the tick is drawn square to the road: its direction is the segment's
          const d = r.splitDirs[i]!;
          assert.ok(Math.abs(Math.hypot(d[0], d[1]) - 1) < 1e-9 && ((b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1]) / ab > 0.99, name);
        }
        s += ab;
      }
      assert.ok(found >= 0, `${name}: split ${i + 1} is on the line`);
      along.push(found / total);
    }
    // race.ts takes split n when the car is n/3 of the way from the start line to the finish, for n = 1 and 2
    assert.equal(along.length, 2, name);
    assert.ok(along[0]! < along[1]!, name);
    along.forEach((a, i) => assert.ok(Math.abs(a - (i + 1) / 3) < 0.003, `${name}: split ${i + 1} at ${a}`));
  });
});

test('a stage that changes its ground part of the way says where; the other way it changes where it changed', () => {
  // switchbacks: tarmac, and gravel from 0.6 of its length on (stage.ts: ROAD_STAGES)
  assert.deepEqual(routeOf(stages.get('switchbacks')!).change, { at: 0.6, surface: 'gravel' });
  const back = routeOf(stages.get('switchbacks the other way')!).change!;
  assert.equal(back.surface, 'tarmac'); assert.ok(Math.abs(back.at - 0.4) < 1e-9);
  assert.equal(routeOf(stages.get('north-cut')!).change, null);
});

test('the other way is the same line backwards, climbing what the stage descended', () => {
  const a = routeOf(stages.get('switchbacks')!), b = routeOf(stages.get('switchbacks the other way')!), n = a.line.length / 2;
  assert.equal(b.line.length / 2, n);
  for (let k = 0; k < n; k++) assert.ok(dist(pair(a, k), pair(b, n - 1 - k)) < 1e-5, `sample ${k}`);
  assert.ok(Math.abs(a.up - b.down) < 1e-6 && Math.abs(a.down - b.up) < 1e-6);
  assert.deepEqual(a.splits.map(p => p.map(v => +v.toFixed(5))), b.splits.map(p => p.map(v => +v.toFixed(5))).reverse(), 'a third from either end');
});

test('a scale bar is 1, 2 or 5 times a power of ten, the longest such that is no more than a fifth of the width', () => {
  const round = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  for (const across of [60, 99, 500, 714, 1000, 2600, 3891, 5097, 6371, 12000, 49999]) {
    const bar = scaleBar(across), most = round.filter(m => m <= across / 5).at(-1);
    assert.equal(bar, most, `${across} m across`);
  }
});
