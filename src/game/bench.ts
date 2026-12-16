// The benchmark (?bench, docs/notes/testing.md): one run that is the same on every machine, measured frame by frame,
// and its result in words. The page drives it and times each frame (src/main.ts); here are what is fixed, the figures
// from the frames, and the result as rows, with no DOM, so that the tests hold the figures to frames written out.
//
// The run: NORTH CUT on Earth, clear, by day, in the four-wheel-drive car as built, driven by the autopilot at 0.9 of
// the pace from 1.5 km along, for 75 s of the race's clock after GO, seen from the chase camera looking ahead, with the
// driver's settings as they come (field of view, shake, eye adaptation, the aids), no ghost and no sound. The run ends
// on the race's clock, not the page's, so a slow machine draws the same road as a fast one, in more time. In Node the
// autopilot drives it through the end of the forest (about 20 s), the fields (about 35 s) and the village (measured on
// 2026-12-16; the road and the zones are those of the code then).
//
// Before the countdown the picture is held still for a second, and the screen's refresh is measured from the frames
// then, in which nothing is drawn: no frame comes faster than the refresh, so a run at the refresh says only that the
// machine has time to spare. The countdown is not measured: the first pictures of a stage compile its shaders.

import { COURSES, DS, ZONE_KINDS, type Stage } from '../sim/stage.ts';
import type { Run } from './choice.ts';

/** What is fixed: the course, how far along it the run starts (m), how long it is measured (s of the race's clock after
 *  GO), the autopilot's share of the pace, the camera, and how long the picture is held still for the refresh (s). All
 *  chosen: a stretch with each of Earth's zones but the moor, short enough to run again. */
export const BENCH = { course: 'north-cut', from: 1500, seconds: 75, skill: 0.9, camera: 'chase', idle: 1 } as const;

/** The keys of the address that drives the benchmark, from the value of the `bench` that asked for it: the run's keys
 *  alone, so that nothing else in the address (a car, the weather, the testing mode, ?slow) changes it. `bench=5`
 *  measures 5 s, for testing. */
export function benchParams(asked: string | null): [key: string, value: string][] {
  const stage = Math.max(0, COURSES.findIndex(c => c.id === BENCH.course));
  return [['stage', String(stage)], ['world', 'earth'], ['car', 'rally-car'], ['weather', 'clear'], ['hour', 'day'],
    ['at', String(BENCH.from)], ['auto', String(BENCH.skill)], ['camera', BENCH.camera], ['bench', asked ?? '']];
}

/** The zone of the stage where the car is (ZONE_KINDS): forest on a stage that is forest throughout. */
export const zoneOf = (st: Stage, s: number): string => st.zone ? ZONE_KINDS[st.zone[Math.max(0, Math.min(st.n - 1, Math.round(s / DS)))]!] ?? 'forest' : 'forest';

/** The frames of a run as they were measured: each frame's length from the last (ms), the page's own work in it (ms),
 *  the zone it was in, and of the frames that drew a picture, how many, and their draw calls and triangles together. */
export interface BenchLog { ms: number[]; work: number[]; zones: string[]; drawn: number; calls: number; triangles: number }
export const createBenchLog = (): BenchLog => ({ ms: [], work: [], zones: [], drawn: 0, calls: 0, triangles: 0 });
export function logFrame(log: BenchLog, ms: number, work: number, zone: string, drew: { calls: number; triangles: number } | null): void {
  log.ms.push(ms); log.work.push(work); log.zones.push(zone);
  if (drew) { log.drawn++; log.calls += drew.calls; log.triangles += drew.triangles; }
}

/** The value at a share of a list sorted from least to most, by nearest rank: the 0.99 of 100 frames is the 99th. */
export function rankOf(sorted: readonly number[], share: number): number {
  if (!sorted.length) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(share * sorted.length) - 1))]!;
}

/** A frame this many times the median or longer is a hitch. Chosen: at the screen's refresh, a frame that missed one
 *  refresh is twice the median, and one a little late is not a hitch. */
export const HITCH = 1.5;

/** Frame lengths, ms, as figures: how many, over how long (s), frames a second, a frame's length on average, at the
 *  median, at 99% (one frame in a hundred is this long or longer) and at its longest; the frames a second at 99% (the
 *  "1% low"); and the frames longer than HITCH times the median (hitches). */
export interface Spread { frames: number; seconds: number; fps: number; mean: number; median: number; p99: number; low: number; worst: number; hitches: number }
export function spreadOf(ms: readonly number[]): Spread {
  const sorted = [...ms].sort((a, b) => a - b), sum = ms.reduce((a, b) => a + b, 0), median = rankOf(sorted, 0.5), p99 = rankOf(sorted, 0.99);
  return { frames: ms.length, seconds: sum / 1000, fps: ms.length * 1000 / sum, mean: sum / ms.length, median, p99, low: 1000 / p99, worst: sorted[sorted.length - 1] ?? NaN, hitches: ms.filter(x => x > HITCH * median).length };
}

/** The screen's refresh, Hz, from the lengths of frames in which nothing was drawn (ms): the mean of those within a
 *  quarter of the median, so that a late frame does not count and timestamps that the browser rounds to the
 *  millisecond (Firefox) still give the refresh: at 144 Hz they come 7, 7, 7 and 6 ms apart. */
export function refreshOf(idle: readonly number[]): number {
  const median = rankOf([...idle].sort((a, b) => a - b), 0.5), near = idle.filter(x => Math.abs(x - median) <= 0.25 * median);
  return 1000 * near.length / near.reduce((a, b) => a + b, 0);
}

/** What holds the frames back, as the figures suggest it: the screen's refresh (frames a second 95% of it or more, and
 *  so the machine has time to spare); the processor (the page's work in a frame 80% or more of the median); else the
 *  drawing, on the graphics card or in the browser's own process for it, which the page's work does not count. Chosen
 *  bounds: a guess from the figures, not a measurement of the graphics card. */
export type Limit = 'refresh' | 'processor' | 'drawing';
export function limitOf(all: Spread, work: number, refresh: number): Limit {
  if (all.fps >= 0.95 * refresh) return 'refresh';
  return work >= 0.8 * all.median ? 'processor' : 'drawing';
}

/** The figures of a run: over all its frames and by zone in the order driven; the page's work on average, at 99% and
 *  at its longest (ms); the share of frames drawn; draw calls and triangles in a drawn frame on average; what holds
 *  the frames back. */
export interface BenchFigures {
  all: Spread; zones: { zone: string; spread: Spread }[];
  work: { mean: number; p99: number; worst: number };
  drawn: number; calls: number; triangles: number; limit: Limit;
}
export function benchFigures(log: BenchLog, refresh: number): BenchFigures {
  const all = spreadOf(log.ms), work = [...log.work].sort((a, b) => a - b), mean = log.work.reduce((a, b) => a + b, 0) / log.work.length;
  const order = [...new Set(log.zones)];
  return {
    all, zones: order.map(zone => ({ zone, spread: spreadOf(log.ms.filter((_, i) => log.zones[i] === zone)) })),
    work: { mean, p99: rankOf(work, 0.99), worst: work[work.length - 1] ?? NaN },
    drawn: log.drawn / log.ms.length, calls: log.drawn ? log.calls / log.drawn : 0, triangles: log.drawn ? log.triangles / log.drawn : 0,
    limit: limitOf(all, mean, refresh),
  };
}

/** What the page tells of the machine and the picture, which no run can fix: the graphics card as the browser names
 *  it, the browser's user agent, the processor's threads and the memory as the browser rounds it (GB, or null where it
 *  does not say), the screen in CSS pixels, its scale and the refresh measured (Hz); the canvas in CSS pixels, the pixel
 *  ratio it is drawn at, the drawing buffer in pixels, the antialiasing's samples; the driver's settings that change
 *  the picture, in words; the build and when the run was. */
export interface BenchSetup {
  gpu: string; agent: string; cores: number; memory: number | null;
  screen: readonly [number, number]; scale: number; refresh: number;
  canvas: readonly [number, number]; ratio: number; buffer: readonly [number, number]; samples: number;
  settings: string; build: string; date: string;
}

/** A run's result: its figures, or why it stopped before its end; the run in words; how long it was asked to be (s). */
export interface BenchResult { figures: BenchFigures | null; why: string; setup: BenchSetup; run: string; seconds: number }

/** The run in one line: "NORTH CUT · Earth · clear, by day · Four-wheel drive · chase camera · the autopilot at 0.9 from
 *  1.5 km, 75 s after GO". */
export const benchRun = (r: Run, seconds: number): string =>
  `${r.def.name} · ${r.world.name} · ${r.conditions.weather}, by ${r.conditions.hour} · ${r.vehicle.name} · ${BENCH.camera} camera · the autopilot at ${BENCH.skill} from ${BENCH.from / 1000} km, ${seconds} s after GO`;

/** The browser and the system, from the user agent: "Chrome 143 on Linux"; the agent as it is where it names neither. */
export function browserOf(agent: string): string {
  const v = (re: RegExp): string => agent.match(re)?.[1] ?? '';
  const name = v(/Firefox\/(\d+)/) ? 'Firefox ' + v(/Firefox\/(\d+)/) : v(/Edg\/(\d+)/) ? 'Edge ' + v(/Edg\/(\d+)/) : v(/OPR\/(\d+)/) ? 'Opera ' + v(/OPR\/(\d+)/)
    : v(/HeadlessChrome\/(\d+)/) ? 'Headless Chrome ' + v(/HeadlessChrome\/(\d+)/) : v(/Chrome\/(\d+)/) ? 'Chrome ' + v(/Chrome\/(\d+)/)
    : v(/Version\/([\d.]+).*Safari/) ? 'Safari ' + v(/Version\/([\d.]+).*Safari/) : '';
  const system = /Windows/.test(agent) ? 'Windows' : /iPhone|iPad/.test(agent) ? 'iOS' : /Mac OS X/.test(agent) ? 'macOS' : /Android/.test(agent) ? 'Android' : /CrOS/.test(agent) ? 'ChromeOS' : /Linux/.test(agent) ? 'Linux' : '';
  return name ? name + (system ? ' on ' + system : '') : agent;
}

/** Whether the browser draws in software, with no graphics card: its figures say nothing of one. */
export const software = (gpu: string): boolean => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu);

const ms = (x: number): string => `${x.toFixed(1)} ms`;
const whole = (x: number): string => Number.isFinite(x) ? String(Math.round(x)) : '–';
const ZONE_NAMES: Readonly<Record<string, string>> = { forest: 'Forest', farmland: 'Fields', village: 'Village', moor: 'Moor' };
const LIMITS: Readonly<Record<Limit, string>> = {
  refresh: 'the screen\'s refresh (the machine has time to spare)',
  processor: 'the processor (the page\'s work fills most of each frame)',
  drawing: 'the drawing (the graphics card, or the browser\'s process for it)',
};

/** The result's headline: the frames a second on average and at 1% low, or that it stopped and why. */
export const benchHeadline = (r: BenchResult): string => r.figures
  ? `${whole(r.figures.all.fps)} FPS on average · 1% low ${whole(r.figures.all.low)} FPS`
  : `Stopped: ${r.why}. Run it again, and leave the window alone while it runs.`;

/** The result as sections of rows, a label and a value each: what was measured, by zone, the machine, the picture and
 *  the run. A run that stopped before its end has no figures, and says why. */
export function benchSections(r: BenchResult): { title: string; rows: [string, string][] }[] {
  const s = r.setup, f = r.figures, out: { title: string; rows: [string, string][] }[] = [];
  if (f) {
    const a = f.all;
    out.push({ title: 'Measured', rows: [
      ['Frames a second', `${a.fps.toFixed(1)} on average · ${whole(a.low)} at 1% low`],
      ['A frame', `${ms(a.mean)} on average · median ${ms(a.median)}`],
      ['The longest', `1% at ${ms(a.p99)} or more · worst ${ms(a.worst)}`],
      ['Hitches', `${a.hitches} of ${a.frames} frames over ${HITCH} times the median`],
      ['The page\'s work', `${ms(f.work.mean)} a frame · 1% at ${ms(f.work.p99)} or more · worst ${ms(f.work.worst)}`],
      ['Drawn', `${Math.round(100 * f.drawn)}% of frames · ${whole(f.calls)} draw calls · ${(f.triangles / 1e6).toFixed(2)} M triangles a frame`],
      ['Held back by', LIMITS[f.limit]],
      ['Measured over', `${a.seconds.toFixed(1)} s of the page's clock for ${r.seconds} s of the race's`],
    ] });
    out.push({ title: 'By zone', rows: f.zones.map(z => [ZONE_NAMES[z.zone] ?? z.zone, `${z.spread.seconds.toFixed(0)} s · ${whole(z.spread.fps)} FPS · 1% low ${whole(z.spread.low)}`]) });
  }
  out.push({ title: 'Machine', rows: [
    ['Graphics', s.gpu + (software(s.gpu) ? ' · drawn in software, not by a graphics card' : '')],
    ['Browser', browserOf(s.agent)],
    ['Processor', `${s.cores} threads` + (s.memory ? ` · ${s.memory} GB of memory or more` : '')],
    ['Screen', `${s.screen[0]} × ${s.screen[1]} · scale ${+s.scale.toFixed(2)} · ${Number.isFinite(s.refresh) ? whole(s.refresh) + ' Hz, measured' : 'refresh not measured'}`],
  ] });
  out.push({ title: 'Picture', rows: [
    ['Drawn at', `${s.buffer[0]} × ${s.buffer[1]} px (${(s.buffer[0] * s.buffer[1] / 1e6).toFixed(1)} Mpx) · the window ${s.canvas[0]} × ${s.canvas[1]} at a pixel ratio of ${+s.ratio.toFixed(2)}`],
    ['Antialiasing', s.samples ? `${s.samples}× multisampling` : 'none'],
    ['Settings', s.settings],
  ] });
  out.push({ title: 'Run', rows: [
    ['Driven', r.run + (r.seconds === BENCH.seconds ? '' : ` (not the fixed ${BENCH.seconds} s: not to be compared)`)],
    ['Build', `${s.build} · ${s.date}`],
  ] });
  return out;
}

/** The result as plain text, to copy and paste. */
export const benchText = (r: BenchResult): string =>
  ['Hairpin Theory benchmark', benchHeadline(r), ...benchSections(r).flatMap(x => ['', x.title, ...x.rows.map(([k, v]) => `  ${k}: ${v}`)])].join('\n');
