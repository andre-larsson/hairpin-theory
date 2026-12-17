// A stage's route as a small map (src/game/route.ts): held to the stage's own road, read here from its samples (px, py,
// pz, every DS m) and its gates, and to the race's rule for the splits, written out again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLATTEST, MAP, STRIP_WANDER, routeDrawing, routeOf, scaleBar, splitAt, stripAt, stripOf, type Point, type Route } from '../src/game/route.ts';
import { MARS, MOON } from '../src/sim/environment.ts';
import { COURSES, DS, LAND_STAGES, ROAD_STAGES, STAGES, otherWay, type Road, type Stage, type StageDef } from '../src/sim/stage.ts';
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

test('the splits are where the race takes them, at even parts of the way, in order along the line', () => {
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
    // race.ts takes split n when the car is n/3 of the way from the start line to the finish, for n = 1 and 2; on the
    // crater rim and the dune n/5, for n = 1 to 4
    const parts = /^(crater-rim|dune-corridor|nanedi-canyon)/.test(name) ? 5 : 3;
    assert.equal(along.length, parts - 1, name);
    assert.ok(along.every((a, i) => !i || a > along[i - 1]!), name);
    along.forEach((a, i) => assert.ok(Math.abs(a - (i + 1) / parts) < 0.003, `${name}: split ${i + 1} at ${a}`));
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

test('the drawing: the road within a map 100 wide, as tall as the route or a fifth of the width, the marks on it, and the two grounds meeting where the ground changes', () => {
  each((name, st) => {
    const r = routeOf(st), d = routeDrawing(r), [bx, by, bw, bh] = d.box, all = [...d.road, ...d.other.slice(1)];
    assert.deepEqual([bx, by, bw], [-MAP.pad, -MAP.pad, 100 + 2 * MAP.pad], name);
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]), tall = bh - 2 * MAP.pad;
    // the road is in the box, in the middle of it both ways, and touches two sides: it is as large as fits
    assert.ok(Math.min(...xs) > -1e-3 && Math.max(...xs) < 100 + 1e-3 && Math.min(...ys) > -1e-3 && Math.max(...ys) < tall + 1e-3, `${name}: in the box`);
    assert.ok(Math.abs(Math.min(...xs) + Math.max(...xs) - 100) < 1e-3 && Math.abs(Math.min(...ys) + Math.max(...ys) - tall) < 1e-3, `${name}: in the middle`);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 100 - 1e-3 || Math.max(...ys) - Math.min(...ys) > tall - 1e-3, `${name}: as large as fits`);
    assert.ok(tall <= 100 + 1e-6 && tall >= 100 * FLATTEST - 1e-6, `${name}: ${tall} tall`);
    // the same shape as the route's line: a distance on the map is the line's times one number
    const k = dist(d.road[0]!, all[all.length - 1]!) / dist(pair(r, 0), pair(r, r.line.length / 2 - 1));
    assert.ok(Math.abs(dist(d.start, d.finish) / dist(r.start, r.finish) - k) < 1e-4 * k, `${name}: one scale`);
    // each split's tick is 2 × MAP.tick long with the split in its middle
    d.splits.forEach(([a, b]) => assert.ok(Math.abs(dist(a, b) - 2 * MAP.tick) < 1e-9, name));
    // the bar: a round length, its share of the map's whole width what its metres are of the metres across it
    assert.equal(d.bar.metres, scaleBar(d.bar.metres / d.bar.share));
    assert.ok(Math.abs(d.bar.metres / d.bar.share - r.scale * 100 / k * (100 + 2 * MAP.pad) / 100) < 1e-4 * r.scale * 100 / k, `${name}: the bar's share`);
    // the height: from the left edge to the right, between the foot (10) and the top
    assert.equal(d.top[0]![0], 0); assert.equal(d.top[d.top.length - 1]![0], 100);
    assert.ok(d.top.every(p => p[1] <= 10 && p[1] >= 0.5 - 1e-9), `${name}: the profile in its box`);
    if (r.change) { assert.ok(d.other.length > 1, name); assert.deepEqual(d.other[0], d.road[d.road.length - 1], `${name}: the two grounds meet`); assert.deepEqual(d.topOther[0], d.topFirst[d.topFirst.length - 1]); }
    else assert.equal(d.other.length, 0, name);
  });
  // a cut part of the way between two points is on the line between them, and in both parts
  const line: Point[] = [[0, 0], [10, 0], [10, 10]], [a, b] = splitAt(line, 1.25);
  assert.deepEqual(a, [[0, 0], [10, 0], [10, 2.5]]); assert.deepEqual(b, [[10, 2.5], [10, 10]]);
  assert.deepEqual(splitAt(line, -1), [line, []]);
});

// ---- the road unrolled into a strip, for the HUD ----

/** A road of its own: n samples DS apart along it, at (x(i), z(i)), flat. Enough of a road for routeOf. */
const madeRoad = (n: number, x: (i: number) => number, z: (i: number) => number): Road => {
  const px = Float32Array.from({ length: n }, (_, i) => x(i)), pz = Float32Array.from({ length: n }, (_, i) => z(i));
  const tx = px.map((_, i) => (px[Math.min(i + 1, n - 1)]! - px[Math.max(i - 1, 0)]!)), tz = pz.map((_, i) => (pz[Math.min(i + 1, n - 1)]! - pz[Math.max(i - 1, 0)]!));
  return { def: {}, n, startS: 0, finishS: (n - 1) * DS, px, py: new Float32Array(n), pz, tx, tz } as unknown as Road;
};

test('the strip runs up from the start line at its foot to the finish at its top, evenly along the road, both ends on its middle', () => {
  each((name, st) => {
    const strip = stripOf(st), n = strip.line.length;
    assert.equal(strip.length, st.finishS - st.startS, name);
    strip.line.forEach(([, y], k) => assert.ok(Math.abs(y - (100 - 100 * k / (n - 1))) < 1e-9, `${name}: sample ${k} at ${y}`));
    assert.ok(Math.abs(strip.line[0]![0]) < 1e-3 && Math.abs(strip.line[n - 1]![0]) < 1e-3, `${name}: the ends on the middle`);
    assert.ok(strip.line.every(([x]) => Math.abs(x) <= STRIP_WANDER + 1e-9), `${name}: within the wander`);
    // the splits a third and two thirds of the way up (race.ts), or every fifth, and a place at a share of the way at that height
    assert.deepEqual(strip.splits.map(p => +p[1].toFixed(9)), /^(crater-rim|dune-corridor|nanedi-canyon)/.test(name) ? [80, 60, 40, 20] : [+(200 / 3).toFixed(9), +(100 / 3).toFixed(9)], name);
    assert.ok(dist(stripAt(strip, 0), strip.line[0]!) < 1e-9 && dist(stripAt(strip, 1), strip.line[n - 1]!) < 1e-9, `${name}: the ends`);
    for (const share of [0.001, 0.25, 0.5, 0.77, 0.999]) assert.ok(Math.abs(stripAt(strip, share)[1] - 100 * (1 - share)) < 1e-9, `${name}: at ${share}`);
  });
});

test('across, the strip is how far the road lies from the line between its ends, to the right of the way it runs, at one scale', () => {
  each((name, st) => {
    // a sample of the strip on every other road sample: strip sample k is road sample i0 + 2k
    const [i0, i1] = ends(st), strip = stripOf(st, (i1 - i0) / 2 + 1), len = st.finishS - st.startS;
    // the road's own distance from the line between the start line and the finish, seen from above with north up:
    // to the right of the way from the one to the other is east of a road that runs north (x east, z south)
    const ax = st.px[i0]!, az = st.pz[i0]!, dx = st.px[i1]! - ax, dz = st.pz[i1]! - az, d = Math.hypot(dx, dz);
    const off = strip.line.map((_, k) => ((st.px[i0 + 2 * k]! - ax) * -dz + (st.pz[i0 + 2 * k]! - az) * dx) / d);
    const most = Math.max(...off.map(Math.abs)), scale = Math.min(100 / len, STRIP_WANDER / most);
    strip.line.forEach(([x], k) => assert.ok(Math.abs(x - off[k]! * scale) < 2e-3, `${name}: sample ${k}, ${x} against ${off[k]! * scale}`));
    // a road that wanders far is drawn to the wander's edge; one that wanders little at the scale it has along
    const widest = Math.max(...strip.line.map(([x]) => Math.abs(x)));
    if (most * 100 / len > STRIP_WANDER) assert.ok(Math.abs(widest - STRIP_WANDER) < 1e-9, name); else assert.ok(Math.abs(widest - most * 100 / len) < 1e-6, name);
  });
  // the other way: the same strip turned end over end, and mirrored, as its right is the first way's left
  const a = stripOf(stages.get('switchbacks')!), b = stripOf(stages.get('switchbacks the other way')!), n = a.line.length;
  for (let k = 0; k < n; k++) assert.ok(Math.abs(a.line[k]![0] + b.line[n - 1 - k]![0]) < 1e-4, `sample ${k}: ${a.line[k]![0]} and ${b.line[n - 1 - k]![0]}`);
});

test('the strip of a road of its own: a bend to the east is to the right, one too wide is drawn narrower, and a loop goes by north', () => {
  // 1 km north, bending out to the east by A and back: at one scale, A is A / 10 of the strip's 100
  const n = 501, bend = (a: number): Road => madeRoad(n, i => a * Math.sin(Math.PI * i / (n - 1)), i => -i * DS), len = (n - 1) * DS;
  const small = stripOf(bend(30), 101), west = stripOf(bend(-30), 101), wide = stripOf(bend(200), 101);
  small.line.forEach(([x], k) => {
    const shape = Math.sin(Math.PI * k / 100);
    assert.ok(Math.abs(x - 30 * shape * 100 / len) < 1e-3, `sample ${k}: ${x}`);
    assert.ok(Math.abs(west.line[k]![0] + x) < 1e-4, `sample ${k}: west is left`);
    assert.ok(Math.abs(wide.line[k]![0] - STRIP_WANDER * shape) < 1e-3, `sample ${k}: ${wide.line[k]![0]}, drawn narrower`);
  });
  // a ring that ends where it starts, round to the east: no way from the start to the finish, so north stands for it,
  // and the ring lies east of its start, as wide as the wander lets it be
  const ring = madeRoad(n, i => 100 * (1 - Math.cos(2 * Math.PI * i / (n - 1))), i => -100 * Math.sin(2 * Math.PI * i / (n - 1)));
  stripOf(ring, 101).line.forEach(([x], k) => assert.ok(Math.abs(x - STRIP_WANDER * (1 - Math.cos(2 * Math.PI * k / 100)) / 2) < 1e-3, `sample ${k}: ${x}`));
});
