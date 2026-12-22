// The testing mode's readout, as data: what the page shows beside the HUD while the handling is looked at (?debug in
// the address, or T). The tools for testing the handling of docs/PLAN.md, steps 9 to 14: the steering from the stick
// to the front wheels, the hits with what each broke, each wheel and the car as the step has them, and the forces in
// the step: each tyre's grip and how much of it is used, the weight, the downforce and the drag; and the car's speed
// against the pace's, which the rivals go by, with the time lost to it along the stage. No DOM here, so the tests run
// it; the page draws it (src/ui/telemetry-view.ts).

import { steerLock, type Car, type Hurt, type Seen, type SeenWheel, type Wheel } from '../sim/physics.ts';
import { vdot } from '../sim/util.ts';
import type { Race } from '../game/race.ts';
import { alongAt, clockAt, speedAt, type Recording, type Replay } from '../game/replay.ts';
import type { Pace } from '../sim/pace.ts';
import { DS } from '../sim/stage.ts';
import { degrees, formatTime, gearOf } from './hud.ts';

const DEG = 180 / Math.PI;

/** How the cabin's steering wheel is drawn (src/render/car-view.ts: STEERING_TURN): from the steering as the driver
 *  asks for it (`car.steer`, −1 to 1), `turn` rad either way with it full over. */
export interface Drawn { turn: number }
const drawnAngle = (steer: number, d: Drawn): number => Math.max(-1, Math.min(1, steer)) * d.turn;

/** A bar that grows from its middle: `share` of its half width, −1 to 1, to the right for more than 0 (it is drawn
 *  no longer than its half width); and what it stands for, in words. */
export interface Bar { label: string; share: number; text: string }

/** A wheel as the testing mode shows it: whether it is on the ground; where its slip is on the friction circle,
 *  across (to the wheel's right) and along (the tyre's surface faster than the ground, as under power), each over the
 *  slip at the tyre's peak, so that 1 from the middle is where the tyre grips most; and its numbers in words. */
export interface WheelProbe { name: string; contact: boolean; across: number; along: number; lines: string[] }
/** A number of the car, with its name. */
export interface Line { label: string; value: string }

export interface Telemetry {
  /** From a replay's record, which keeps less than the car that drives. */
  replay: boolean;
  /** The steering, from the stick to the front wheels, each on the scale of the lock at the car's speed; and the
   *  lock, in words. */
  steering: Bar[]; lock: string;
  /** The hits so far that broke something, the latest last ("Hit 12.0 m/s at 84 m: body +31% · flat FL"), at most
   *  as many as there is room for; how many more there were; and how many broke nothing. */
  hits: { lines: string[]; more: number; light: number };
  /** Each wheel, FL, FR, RL, RR (step 12). */
  wheels: WheelProbe[];
  /** The car: its speed, the pace's speed where it is (step 14), its yaw rate, its revs and its gear; and, while it
   *  drives, the forces on it (step 13). */
  car: Line[];
  /** After the finish, and in a replay: the car's speed against the pace's along the stage, and the time it lost to
   *  the pace (step 14). */
  chart: PaceChart | null;
}

/** The car's speed against the pace's along the stage, and the time it lost to the pace by each place. */
export interface PaceChart {
  /** The stage from the start line to the finish line, m. */
  length: number;
  /** A point for each step along the stage: how far from the start line, m; the car's speed the first time it came
   *  there and the pace's speed there, km/h; and the time lost to the pace by then, s: the race's clock, its penalties
   *  in it, less the pace's time from where the car was at GO. */
  points: { at: number; v: number; ref: number; lost: number }[];
  /** Where the car is at a replay's moment, m from the start line; null after the finish. */
  now: number | null;
  /** The pace's time, the car's (to its last point) and what it lost, in words: "pace 04:21.3 · 04:58.0 · +36.7 s".
   *  A run from a place along the stage (?at) is against the pace's time from there. */
  sum: string;
}

/** "+12.3°": an angle in rad, in degrees to a tenth, with its sign. */
export const angleText = (rad: number): string => {
  const d = Math.round(rad * DEG * 10) / 10;
  return (d < 0 ? '−' : d > 0 ? '+' : '') + Math.abs(d).toFixed(1) + '°';
};
/** "+0.42": a share, to the hundredth, with its sign. */
export const shareText = (x: number): string => {
  const r = Math.round(x * 100) / 100;
  return (r < 0 ? '−' : r > 0 ? '+' : '') + Math.abs(r).toFixed(2);
};

/** The steering chain of a car that drives (step 9): the stick as it is held (`stick`; with the keys, or with no pad,
 *  what the driver asks for); what the driver asks for after the dead zone and the curve (`asked`, the input's
 *  steer); the steering after its smoothing (`car.steer`); what the aid added (`car.aid`); and the front wheels'
 *  angle (`car.steerAngle`), which is the steering times the lock, plus the aid, plus the pull of a bent arm. The
 *  drawn steering wheel turns with the steering, as `drawn` says. Each
 *  is on the scale of the lock at the car's speed, so that the steering and the wheels are the same bar with no aid;
 *  the drawn wheel is on the scale of a half turn. */
export function steeringOf(car: Car, stick: number, asked: number, drawn: Drawn): { bars: Bar[]; lock: string } {
  const lock = steerLock(car, car.speedF);
  return {
    bars: [
      { label: 'Stick', share: stick, text: shareText(stick) },
      { label: 'Asked', share: asked, text: shareText(asked) },
      { label: 'Steer', share: car.steer, text: shareText(car.steer) },
      { label: 'Aid', share: car.aid / lock, text: angleText(car.aid) },
      { label: 'Wheels', share: car.steerAngle / lock, text: angleText(car.steerAngle) },
      { label: 'Drawn', share: drawnAngle(car.steer, drawn) / Math.PI, text: angleText(drawnAngle(car.steer, drawn)) },
    ],
    lock: angleText(lock).slice(1),
  };
}

const CORNERS = ['FL', 'FR', 'RL', 'RR'] as const, ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
/** "+31%": a share that a part took, to the whole per cent (to the tenth below a tenth). */
const took = (x: number): string => '+' + (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%';

/** Whether a hit broke anything. */
export const broke = (h: Hurt): boolean => h.body > 0 || h.pull !== 0 || h.radiator > 0 || h.gearbox > 0 || h.lost !== 0 || h.flat.some(f => f > 0) || h.damper.some(d => d > 0) || h.toe.some(t => t !== 0);

/** A hit in words: "Hit 12.0 m/s at 84 m, 00:07.3: body +31% · flat FL · damper FL +36% · steering +1.2°", where
 *  `ground` is a landing that bottomed out, `from` the place of the start line and `clock` the race's clock then. */
export function hitText(h: Hurt, ground: boolean, from: number, clock: number): string {
  const out: string[] = [];
  if (h.body > 0) out.push('body ' + took(h.body));
  h.flat.forEach((f, i) => { if (f > 0) out.push('flat ' + CORNERS[i]); });
  h.damper.forEach((d, i) => { if (d > 0) out.push(`damper ${CORNERS[i]} ${took(d)}`); });
  if (h.pull) out.push('steering ' + angleText(h.pull));
  h.toe.forEach((t, i) => { if (t) out.push(`arm ${CORNERS[i + 2]} ${angleText(t)}`); });
  if (h.radiator > 0) out.push('radiator ' + took(h.radiator));
  if (h.gearbox > 0) out.push('gearbox ' + took(h.gearbox));
  if (h.lost) out.push(ORDINAL.filter((_, g) => h.lost & (1 << g)).join(', ') + ' gone');
  return `${ground ? 'Landing' : 'Hit'} ${h.speed.toFixed(1)} m/s at ${Math.round(h.s - from)} m, ${formatTime(clock)}: ${out.join(' · ') || 'nothing'}`;
}

/** The hits of a record up to a tick (its events keep what each did), in words: the last `most` that broke something,
 *  and how many more there were, and how many broke nothing. */
export function hitsOf(rec: Recording, upTo: number, most: number): Telemetry['hits'] {
  const from = rec.car.st.startS, all: string[] = [];
  let light = 0;
  for (const { tick, event: e } of rec.events) {
    if (tick > upTo) break;
    if (e.type !== 'hit' || !e.hurt) continue;
    if (broke(e.hurt)) all.push(hitText(e.hurt, !!e.ground, from, Math.max(0, clockAt(rec, tick)))); else light++;
  }
  return { lines: all.slice(-most), more: Math.max(0, all.length - most), light };
}

/** "4.6 kN", "305 N", "0.3 N": a force, in kN from 1 kN, else in N (to the tenth below 10 N). */
const kN = (n: number): string => Math.abs(n) >= 999.95 ? (n / 1000).toFixed(1) + ' kN' : Math.abs(n) >= 9.95 ? Math.round(n) + ' N' : n.toFixed(1) + ' N';

/** A wheel as the record and the car both have it: its load, N; its slip, along and across, each over the slip at the
 *  tyre's peak, and their length; how far its spring is pressed in (its travel), m; and `tyre`, its tyre's temperature
 *  in K, where it is followed (null elsewhere, and in a replay, whose record does not keep it). In words: "4.6 kN",
 *  "slip 0.45", "118 mm", "19 °C". `force`, where the car drives (the record keeps none): the most its tyre can grip
 *  with, and of that the share that its force along and across uses ("grip 5.1 kN", "used 78%"). */
export function wheelProbe(w: SeenWheel, i: number, tyre: number | null, force: Pick<Wheel, 'fLong' | 'fSide' | 'fMax'> | null = null): WheelProbe {
  const lines = [kN(w.load), `slip ${w.slip.toFixed(2)}`, `${Math.round(w.comp * 1000)} mm`];
  if (tyre !== null) lines.push(`${degrees(tyre - 273.15)} °C`);
  if (force) lines.push(force.fMax > 0 ? `grip ${kN(force.fMax)}` : 'grip –', force.fMax > 0 ? `used ${Math.round(100 * Math.hypot(force.fLong, force.fSide) / force.fMax)}%` : '');
  return { name: CORNERS[i]!, contact: w.contact, across: w.contact ? w.slipY : 0, along: w.contact ? w.slipX : 0, lines };
}

/** The car's numbers: its speed along itself, km/h; its yaw rate, rad/s to its left (shown in degrees a second, to
 *  the side it turns to); its revs and its gear. */
export function carLines(car: Seen, yaw: number): Line[] {
  const d = Math.round(Math.abs(yaw) * DEG);
  return [
    { label: 'Speed', value: `${Math.round(car.speedF * 3.6)} km/h` },
    { label: 'Yaw', value: d ? `${d}°/s ${yaw > 0 ? 'left' : 'right'}` : '0°/s' },
    { label: 'Revs', value: String(Math.round(car.rpm)) },
    { label: 'Gear', value: gearOf(car) },
  ];
}

/** The forces on a car that drives (step 13): its weight under the world's gravity; its grip, the most its tyres on the
 *  ground could give over the load on them ("×1.08": less grip on Mars is a smaller number); the air's downforce on the
 *  body, and the wing's and the aero kit's floor's where it has them, with the share of the weight they add; and the
 *  air's drag. */
export function forceLines(car: Car): Line[] {
  const weight = car.spec.mass * car.env.gravity, w = car.wheel.filter(x => x.contact && x.load > 0);
  const load = w.reduce((t, x) => t + x.load, 0), grip = w.reduce((t, x) => t + x.fMax, 0), share = (n: number): string => weight > 0 ? ` (${(100 * n / weight).toFixed(n < 0.1 * weight ? 1 : 0)}%)` : '';
  return [
    { label: 'Weight', value: kN(weight) },
    { label: 'Grip', value: load > 0 ? '×' + (grip / load).toFixed(2) : '–' },
    { label: 'Down', value: kN(car.airDown) + share(car.airDown) },
    ...(car.spec.wing ? [{ label: 'Wing', value: kN(car.wingDown) + share(car.wingDown) }] : []),
    ...(car.spec.floor ? [{ label: 'Floor', value: kN(car.floorDown) + share(car.floorDown) }] : []),
    ...(car.spec.fan ? [{ label: 'Fans', value: kN(car.fanDown) + share(car.fanDown) + (car.fanLeak > 1 ? ` · skirts leak ×${car.fanLeak < 10 ? car.fanLeak.toFixed(1) : Math.round(car.fanLeak)}` : '') }] : []),
    { label: 'Drag', value: kN(car.airDrag) },
    // the wind where the car is, and what it and the car's own slide press on its side
    ...(car.wind ? [{ label: 'Wind', value: `${Math.hypot(car.gust[0], car.gust[2]).toFixed(1)} m/s` }, { label: 'Side', value: kN(Math.abs(car.airSide)) + share(Math.abs(car.airSide)) + (Math.abs(car.airSide) < 1 ? '' : car.airSide > 0 ? ' →' : ' ←') }] : []),
  ];
}

/** The pace's speed where the car is, km/h, against the car's: "112 km/h · −8". */
export function paceLine(pace: Pace, car: Seen): Line {
  const ref = pace.vref[Math.max(0, Math.min(pace.vref.length - 1, Math.round(car.s / DS)))]! * 3.6, d = Math.round(car.speed * 3.6 - ref);
  return { label: 'Pace', value: `${Math.round(ref)} km/h · ${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}` };
}

/** How far apart the chart's points are, m: every 10 m, or fewer on a long stage. */
const chartStep = (length: number): number => Math.max(10, length / 240);
const charts = new WeakMap<Recording, { upTo: number; chart: PaceChart }>();

/** The chart of a record against the pace, from GO to `upTo` (and no further than the finish line). */
export function paceChart(rec: Recording, pace: Pace, upTo: number, now: number | null): PaceChart {
  const kept = charts.get(rec);
  if (kept && kept.upTo === upTo) return { ...kept.chart, now };
  const st = rec.car.st, from = st.startS, length = st.finishS - from, step = chartStep(length), v = pace.vref;
  // the pace's time from the start line to each road sample, as paceTime in pace.ts sums it
  const i0 = Math.round(from / DS), i1 = Math.round(st.finishS / DS), T = new Float64Array(i1 - i0 + 1);
  for (let i = i0; i < i1; i++) T[i - i0 + 1] = T[i - i0]! + DS / Math.max(1, (v[i]! + v[i + 1]!) / 2);
  const paceAt = (s: number): number => T[Math.max(0, Math.min(T.length - 1, Math.round(s / DS) - i0))]!;
  const refAt = (s: number): number => v[Math.max(0, Math.min(v.length - 1, Math.round(s / DS)))]! * 3.6;
  const points: PaceChart['points'] = [], last = Math.min(upTo, rec.finishTick >= 0 ? rec.finishTick : rec.ticks - 1);
  // the pace's time is counted from where the car was at GO: the start line, or a place along the stage (?at)
  const zero = rec.goTick >= 0 ? paceAt(alongAt(rec, rec.goTick)) : 0;
  let next = 0;
  for (let tick = Math.max(0, rec.goTick); tick <= last && rec.goTick >= 0; tick++) {
    const s = alongAt(rec, tick), at = s - from;
    if (at < next * step && tick !== rec.finishTick) continue;      // the finish line is a point of its own
    const point = { at: Math.min(at, length), v: speedAt(rec, tick) * 3.6, ref: refAt(s), lost: clockAt(rec, tick) - (paceAt(s) - zero) };
    points.push(point);
    next = Math.floor(at / step) + 1;
  }
  const end = points[points.length - 1], over = rec.finishTick >= 0 && rec.finishTick <= upTo;
  const sum = `pace ${formatTime(pace.refTime - zero)}` + (end ? ` · ${over ? formatTime(clockAt(rec, rec.finishTick)) : formatTime(end.lost + paceAt(end.at + from) - zero)} · ${end.lost < 0 ? '−' : '+'}${Math.abs(end.lost).toFixed(1)} s` : '');
  const chart = { length, points, now: null, sum };
  charts.set(rec, { upTo, chart });
  return { ...chart, now };
}

/** The yaw rate of a car that drives, rad/s to its left. */
export const yawOf = (car: Pick<Car, 'w' | 'up'>): number => vdot(car.w, car.up);

/** The car's lines with the pace's after the speed. */
const withPace = (lines: Line[], pace: Line): Line[] => [lines[0]!, pace, ...lines.slice(1)];

/** How many hits the panel lists while the car is driven, and after the finish. */
const HITS_DRIVING = 4, HITS_AFTER = 14;

/** The testing mode's readout of a race. `rec` is its record; `stick` and `asked` are as steeringOf takes them. Over
 *  the finish line, only the chart against the pace and the hits: the car runs off and parks. */
export function telemetryOf(race: Race, rec: Recording, stick: number, asked: number, drawn: Drawn): Telemetry {
  const pace = race.pace;
  const s = steeringOf(race.car, stick, asked, drawn), over = race.phase === 'finish' || race.phase === 'done';
  const car = race.car, heat = !!car.spec.tyreHeat, hits = hitsOf(rec, rec.ticks, over ? HITS_AFTER : HITS_DRIVING);
  // over the line the car runs off and parks: the chart and the hits, and not the car
  if (over) return { replay: false, steering: [], lock: '', hits, wheels: [], car: [], chart: paceChart(rec, pace, rec.ticks - 1, null) };
  return {
    replay: false, steering: s.bars, lock: s.lock, hits,
    wheels: car.wheel.map((w: Wheel, i) => wheelProbe(w, i, heat ? w.tyreTemp : null, w)), car: withPace(carLines(car, yawOf(car)), paceLine(pace, car)).concat(forceLines(car)),
    chart: null,
  };
}

/** The testing mode's readout of a moment of a replay: the record keeps the steering and the front wheels' angle, not
 *  the stick or the aid, so the wheels are on the scale of the car's whole lock (and the drawn wheel of a half turn).
 *  The hits are those up to the moment. The record keeps the wheels but for their tyres' heat, and the yaw rate. */
export function replayTelemetry(replay: Replay, drawn: Drawn, pace: Pace): Telemetry {
  const car = replay.car, most = car.spec.maxLock;
  return {
    replay: true,
    steering: [
      { label: 'Steer', share: car.steer, text: shareText(car.steer) },
      { label: 'Wheels', share: car.steerAngle / most, text: angleText(car.steerAngle) },
      { label: 'Drawn', share: drawnAngle(car.steer, drawn) / Math.PI, text: angleText(drawnAngle(car.steer, drawn)) },
    ],
    lock: angleText(most).slice(1),
    hits: hitsOf(replay.rec, Math.floor(replay.tick), HITS_DRIVING),
    wheels: car.wheel.map((w, i) => wheelProbe(w, i, null)), car: withPace(carLines(car, replay.yaw), paceLine(pace, car)),
    chart: paceChart(replay.rec, pace, replay.last, car.s - car.st.startS),
  };
}
