// The benchmark (src/game/bench.ts): its figures against frames whose times are written out here, the run it fixes,
// and the result in words.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BENCH, benchFigures, benchHeadline, benchParams, benchRun, benchSections, benchText, browserOf, createBenchLog, limitOf, logFrame, rankOf, refreshOf, software, spreadOf, zoneOf,
  type BenchResult, type BenchSetup,
} from '../src/game/bench.ts';
import { choiceOf, resolve } from '../src/game/choice.ts';
import { generateStage } from '../src/sim/world.ts';

const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a}, ${b} wanted`);

test('nearest rank: the 0.99 of 100 values is the 99th, the median of 4 the 2nd, of 5 the 3rd', () => {
  const hundred = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(rankOf(hundred, 0.99), 99); assert.equal(rankOf(hundred, 0.5), 50); assert.equal(rankOf(hundred, 1), 100);
  assert.equal(rankOf([1, 2, 3, 4], 0.5), 2); assert.equal(rankOf([1, 2, 3, 4, 5], 0.5), 3);
  assert.ok(Number.isNaN(rankOf([], 0.5)));
});

test('at 60 frames a second: 60 FPS, 16.7 ms at every rank, no hitch', () => {
  const s = spreadOf(Array(120).fill(1000 / 60));
  near(s.fps, 60, 'frames a second'); near(s.mean, 1000 / 60, 'mean'); near(s.median, 1000 / 60, 'median'); near(s.p99, 1000 / 60, '99%');
  near(s.low, 60, '1% low'); near(s.worst, 1000 / 60, 'worst'); near(s.seconds, 2, 'seconds');
  assert.equal(s.frames, 120); assert.equal(s.hitches, 0);
});

test('two frames of 50 ms among 198 of 10 ms: the worst, the 99% rank and two hitches', () => {
  // 200 frames: the 99% rank is the 198th, still 10 ms; with three long frames it would be the first long one
  const ms = [...Array(100).fill(10), 50, ...Array(98).fill(10), 50] as number[];
  const s = spreadOf(ms);
  near(s.seconds, (198 * 10 + 2 * 50) / 1000, 'seconds'); near(s.fps, 200 / 2.08, 'frames a second'); near(s.mean, 2080 / 200, 'mean');
  near(s.median, 10, 'median'); near(s.p99, 10, '99%'); near(s.worst, 50, 'worst'); assert.equal(s.hitches, 2);
  const three = spreadOf([...ms.slice(1), 50, 50].slice(0, 200));
  near(three.p99, 50, 'three long frames in 200: the 99% rank is long'); near(three.low, 20, '1% low');
  // 1.5 times the median exactly is no hitch, a little more is one
  assert.equal(spreadOf([10, 10, 10, 15]).hitches, 0); assert.equal(spreadOf([10, 10, 10, 15.1]).hitches, 1);
});

test('the refresh from the still frames, whatever a few long ones, and from timestamps rounded to the millisecond', () => {
  near(refreshOf([...Array(50).fill(1000 / 144), 30, 40, 25]), 144, '144 Hz');
  near(refreshOf(Array(60).fill(1000 / 60)), 60, '60 Hz');
  // a second of frames at 144 and 240 Hz whose times are whole milliseconds: their median alone would say 143 and 250
  for (const hz of [144, 240, 165]) {
    const t = Array.from({ length: hz + 1 }, (_, k) => Math.round(k * 1000 / hz)), gaps = t.slice(1).map((x, i) => x - t[i]!);
    assert.ok(Math.abs(refreshOf(gaps) - hz) < 0.5, `${hz} Hz from whole milliseconds: ${refreshOf(gaps)}`);
  }
});

test('what holds the frames back: frames a second 95% of the refresh or more, else the work against the median frame', () => {
  const at = (median: number) => spreadOf(Array(10).fill(median));
  assert.equal(limitOf(at(1000 / 144), 2, 144), 'refresh');
  assert.equal(limitOf(at(1000 / (144 * 0.951)), 2, 144), 'refresh');
  assert.equal(limitOf(at(1000 / (144 * 0.949)), 2, 144), 'drawing');
  // frames at the refresh but for one in ten that missed it: 10 frames in 11 refreshes, 91% of it
  assert.equal(limitOf(spreadOf([...Array(9).fill(1000 / 144), 2000 / 144]), 2, 144), 'drawing');
  assert.equal(limitOf(at(20), 16, 144), 'processor');
  assert.equal(limitOf(at(20), 15.9, 144), 'drawing');
  // a refresh not measured holds nothing back
  assert.equal(limitOf(at(1000 / 60), 1, NaN), 'drawing');
});

test('the figures of a log: by zone in the order driven, the work, the share drawn and the draw calls of a drawn frame', () => {
  const log = createBenchLog();
  // 30 frames in the forest at 20 ms, then 20 in the fields at 10 ms; every frame drawn but two in the fields
  for (let i = 0; i < 30; i++) logFrame(log, 20, 4, 'forest', { calls: 300, triangles: 2e6 });
  for (let i = 0; i < 20; i++) logFrame(log, 10, i === 5 ? 9 : 3, 'farmland', i < 2 ? null : { calls: 200, triangles: 1e6 });
  const f = benchFigures(log, 144);
  assert.deepEqual(f.zones.map(z => z.zone), ['forest', 'farmland']);
  near(f.zones[0]!.spread.fps, 50, 'forest'); near(f.zones[1]!.spread.fps, 100, 'fields');
  near(f.all.fps, 50 / 0.8, 'all'); near(f.all.median, 20, 'the median of all: the 25th of 50, past the 20 frames of 10 ms');
  near(f.work.mean, (30 * 4 + 19 * 3 + 9) / 50, 'work'); near(f.work.worst, 9, 'the most work'); near(f.work.p99, 9, '99% of the work');
  near(f.drawn, 48 / 50, 'drawn'); near(f.calls, (30 * 300 + 18 * 200) / 48, 'calls'); near(f.triangles, (30 * 2e6 + 18 * 1e6) / 48, 'triangles');
  assert.equal(f.limit, 'drawing');
});

test('the address of the benchmark drives NORTH CUT on Earth, clear, by day, in the four-wheel-drive car', () => {
  const q = new URLSearchParams(benchParams('5')), run = resolve(choiceOf(q));
  assert.equal(run.def.id, 'north-cut'); assert.equal(run.world.id, 'earth'); assert.equal(run.vehicle.id, 'rally-car');
  assert.equal(run.conditions.weather, 'clear'); assert.equal(run.conditions.hour, 'day'); assert.equal(run.def.reverse ?? false, false);
  assert.equal(q.get('at'), '1500'); assert.equal(q.get('auto'), '0.9'); assert.equal(q.get('camera'), 'chase'); assert.equal(q.get('bench'), '5');
  assert.equal(new URLSearchParams(benchParams(null)).get('bench'), '');
  assert.match(benchRun(run, 75), /^NORTH CUT · Earth · clear, by day · .+ · chase camera · the autopilot at 0\.9 from 1\.5 km, 75 s after GO$/);
});

test('the stretch it drives has forest, fields and the village, in that order', () => {
  const run = resolve(choiceOf(new URLSearchParams(benchParams(null)))), st = generateStage(run.def, run.world.land);
  const from = st.startS + BENCH.from, zones: string[] = [];
  for (let s = from; s < from + 1700; s += 10) { const z = zoneOf(st, s); if (zones[zones.length - 1] !== z) zones.push(z); }
  assert.deepEqual(zones.slice(0, 3), ['forest', 'farmland', 'village']);
});

test('the browser from its user agent, and a renderer in software', () => {
  assert.equal(browserOf('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'), 'Chrome 143 on Linux');
  assert.equal(browserOf('Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0'), 'Firefox 146 on Linux');
  assert.equal(browserOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0'), 'Edge 143 on Windows');
  assert.equal(browserOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'), 'Safari 18.2 on macOS');
  assert.equal(browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'), 'Safari 18.2 on iOS');
  assert.equal(browserOf('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.0.0 Safari/537.36'), 'Headless Chrome 143 on Linux');
  assert.equal(browserOf('something else'), 'something else');
  assert.ok(software('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'));
  assert.ok(software('llvmpipe (LLVM 17.0.6, 256 bits)'));
  assert.ok(!software('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)'));
});

const SETUP: BenchSetup = {
  gpu: 'NVIDIA GeForce RTX 3060/PCIe/SSE2', agent: 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0', cores: 16, memory: null,
  screen: [2560, 1440], scale: 1, refresh: 143.9, canvas: [2560, 1300], ratio: 1, buffer: [2560, 1300], samples: 4,
  settings: 'field of view 60°', build: 'abc1234', date: '2026-12-16 12:00 UTC',
};

test('the result in words: measured, by zone, the machine, the picture and the run; a stopped run says why and has no figures', () => {
  const log = createBenchLog();
  for (let i = 0; i < 100; i++) logFrame(log, 12.5, 4, i < 40 ? 'forest' : 'farmland', { calls: 400, triangles: 1.5e6 });
  const done: BenchResult = { figures: benchFigures(log, 143.9), why: '', setup: SETUP, run: 'NORTH CUT', seconds: BENCH.seconds };
  assert.equal(benchHeadline(done), '80 FPS on average · 1% low 80 FPS');
  const sections = benchSections(done);
  assert.deepEqual(sections.map(x => x.title), ['Measured', 'By zone', 'Machine', 'Picture', 'Run']);
  assert.deepEqual(sections[1]!.rows, [['Forest', '1 s · 80 FPS · 1% low 80'], ['Fields', '1 s · 80 FPS · 1% low 80']]);
  const text = benchText(done);
  for (const part of ['Firefox 146 on Linux', '2560 × 1300 px (3.3 Mpx)', '4× multisampling', '144 Hz, measured', 'abc1234', 'the drawing (the graphics card']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('not to be compared'));
  const short = benchText({ ...done, seconds: 5 });
  assert.ok(short.includes('not the fixed 75 s'));
  const stopped: BenchResult = { ...done, figures: null, why: 'the window lost focus' };
  assert.match(benchHeadline(stopped), /^Stopped: the window lost focus\./);
  assert.deepEqual(benchSections(stopped).map(x => x.title), ['Machine', 'Picture', 'Run']);
});
