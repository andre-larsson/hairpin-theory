// The driving school's notebook (since 2026-12-21, for the chapter on braking: school.ts, CHAPTERS): what the driver has
// done in each variation of a chapter, kept between visits under the best times' version (best.ts: BEST_VERSION), as the
// figures change with the driving: the shortest stop from the quiz's speed with the brake held (school.ts: QUIZ_FROM),
// the car's speed along the strip in the run that set the lesson's best time, the last answer to its quiz and
// whether it was right, and a pass in a run with the step's guide or look on, which keeps no best time. And the speed along the strip of a run as it is driven (createTrace). Nothing here needs a browser.

import { BEST_VERSION, type Store } from './best.ts';

/** A step's page: `stop`, m; `trace`, the car's speed, km/h, every TRACE_STEP m from the start line, as far as it
 *  went; `answer`, the option chosen (its place among the quiz's options) and whether it was right. Kept as `answer`
 *  since the questions' answers became distances (2026-12-21): a `guess` kept before, the place of an answer in words,
 *  is not read. `passed`: the lesson's key (school.ts: lessonKey) when it was passed with its guide or look on, so that
 *  a lesson made another task later (its edition) is not passed by it (the advisor asked). */
export interface Page { stop?: number; trace?: number[]; answer?: { pick: number; right: boolean }; passed?: string }
export interface Notebook {
  /** A lesson's page, by the lesson's id: empty where nothing is kept. */
  page(lesson: string): Page;
  /** A stop from the quiz's speed with the brake held, m: kept if it is the shortest. */
  stop(lesson: string, metres: number): void;
  /** The speeds along the strip of the run that set the lesson's best time. */
  trace(lesson: string, speeds: readonly number[]): void;
  /** The answer to the lesson's quiz, the option's place, and whether it was right: the last is kept. A question
   *  skipped (a place under 0) keeps nothing, so that it is asked again. */
  guess(lesson: string, pick: number, right: boolean): void;
  /** A pass in a run with the step's guide or look on, under the lesson's key (lessonKey). */
  pass(lesson: string, key: string): void;
}

/** The step along the strip at which a run's speed is kept, m. Chosen: 61 figures over the school's straight. */
export const TRACE_STEP = 5;
const KEY = `hairpin-theory/notebook/${BEST_VERSION}`;

const number = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** A page as it was kept, with anything that is not as a page has it left out. */
function pageOf(x: unknown): Page {
  if (!x || typeof x !== 'object') return {};
  const p = x as Record<string, unknown>, g = p.answer as Record<string, unknown> | undefined;
  return {
    ...(number(p.stop) && p.stop > 0 ? { stop: p.stop } : {}),
    ...(Array.isArray(p.trace) && p.trace.every(number) ? { trace: p.trace as number[] } : {}),
    ...(g && typeof g === 'object' && Number.isInteger(g.pick) && (g.pick as number) >= 0 && typeof g.right === 'boolean' ? { answer: { pick: g.pick as number, right: g.right } } : {}),
    ...(typeof p.passed === 'string' && p.passed ? { passed: p.passed } : {}),
  };
}

/** The notebook in `store`, or in memory where there is none or it refuses (a private window, a full disk). */
export function createNotebook(store: Store | null): Notebook {
  const pages = new Map<string, Page>();
  try {
    const kept: unknown = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (kept && typeof kept === 'object') for (const [id, p] of Object.entries(kept)) pages.set(id, pageOf(p));
  } catch { /* nothing kept that can be read */ }
  const save = (): void => { try { store?.setItem(KEY, JSON.stringify(Object.fromEntries(pages))); } catch { /* held by the page */ } };
  const change = (id: string, f: (p: Page) => Page): void => { pages.set(id, f(pages.get(id) ?? {})); save(); };
  return {
    page: id => pages.get(id) ?? {},
    stop(id, metres) { if (number(metres) && metres > 0 && !(metres >= (pages.get(id)?.stop ?? Infinity))) change(id, p => ({ ...p, stop: metres })); },
    trace(id, speeds) { if (speeds.length && speeds.every(number)) change(id, p => ({ ...p, trace: [...speeds] })); },
    guess(id, pick, right) { if (Number.isInteger(pick) && pick >= 0) change(id, p => ({ ...p, answer: { pick, right } })); },
    pass(id, key) { if (key && pages.get(id)?.passed !== key) change(id, p => ({ ...p, passed: key })); },
  };
}

/** A run's speed along the strip as it is driven: `step` a tick at a time with the car's middle, m past the start line,
 *  and its speed, km/h; `speeds` what it has kept, one every TRACE_STEP m from the start line (the speed of the first
 *  tick at or past each). */
export interface Trace { step(s: number, kmh: number): void; speeds(): number[]; reset(): void }
export function createTrace(): Trace {
  let kept: number[] = [];
  return {
    step(s, kmh) { while (s >= kept.length * TRACE_STEP) kept.push(kmh); },
    speeds: () => kept.slice(),
    reset() { kept = []; },
  };
}

/** Speeds along a strip of `length` m with a box from `box[0]` to `box[1]` m past the start line, for a chapter's result
 *  (menu.ts): each line the speed, km/h, every `step` m from the start line, its name, and whether it is this run's. */
export interface SpeedChart { length: number; step: number; box: readonly [from: number, to: number]; lines: { name: string; speeds: readonly number[]; mark: boolean }[] }
/** The chart's box, 100 wide and SPEEDS_HIGH high, as an SVG's viewBox has it. */
export const SPEEDS_HIGH = 40;
/** A chart drawn in a box 100 wide and SPEEDS_HIGH high, down from the top: each line's points ("x,y x,y"), the box
 *  across, and the speed at the top, km/h, a round 20 over the fastest (src/ui/speeds.ts draws it). */
export function speedDrawing(c: SpeedChart): { lines: { name: string; points: string; mark: boolean }[]; box: [number, number]; top: number } {
  const top = Math.max(20, Math.ceil(Math.max(0, ...c.lines.flatMap(l => l.speeds)) / 20) * 20);
  const x = (m: number): number => Math.max(0, Math.min(100, m / c.length * 100)), f = (n: number): string => n.toFixed(2);
  return {
    lines: c.lines.map(l => ({ name: l.name, mark: l.mark, points: l.speeds.map((v, i) => `${f(x(i * c.step))},${f(SPEEDS_HIGH - Math.max(0, v) / top * SPEEDS_HIGH)}`).join(' ') })),
    box: [x(c.box[0]), x(c.box[1])], top,
  };
}
