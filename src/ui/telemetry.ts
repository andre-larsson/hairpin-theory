// The testing mode's readout, as data: what the page shows beside the HUD while the handling is looked at (?debug in
// the address, or T). The tools for testing the handling of docs/PLAN.md, steps 9 to 14: the steering from the stick
// to the front wheels, the hits with what each broke, each wheel and the car as the step has them, and the forces in
// the step: each tyre's grip and how much of it is used, the weight, the downforce and the drag. No DOM here, so the
// tests run it; the page draws it (src/ui/telemetry-view.ts).

import { steerLock, type Car, type Hurt, type Seen, type SeenWheel, type Wheel } from '../sim/physics.ts';
import { vdot } from '../sim/util.ts';
import type { Race } from '../game/race.ts';
import { clockAt, type Recording, type Replay } from '../game/replay.ts';
import { degrees, formatTime, gearOf } from './hud.ts';

const DEG = 180 / Math.PI;

/** How the cabin's steering wheel is drawn (src/render/car-view.ts: STEERING_RATIO, STEERING_MOST): it turns `ratio`
 *  times the front wheels' angle, and no more than `most` rad either way. */
export interface Drawn { ratio: number; most: number }
const drawnAngle = (steerAngle: number, d: Drawn): number => Math.max(-d.most, Math.min(d.most, steerAngle * d.ratio));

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
  /** The car: its speed, its yaw rate, its revs and its gear; and, while it drives, the forces on it (step 13). */
  car: Line[];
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
 *  drawn steering wheel turns as `drawn` says. Each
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
      { label: 'Drawn', share: drawnAngle(car.steerAngle, drawn) / Math.PI, text: angleText(drawnAngle(car.steerAngle, drawn)) },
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
 *  body, and the wing's where it has one, with the share of the weight they add; and the air's drag. */
export function forceLines(car: Car): Line[] {
  const weight = car.spec.mass * car.env.gravity, w = car.wheel.filter(x => x.contact && x.load > 0);
  const load = w.reduce((t, x) => t + x.load, 0), grip = w.reduce((t, x) => t + x.fMax, 0), share = (n: number): string => weight > 0 ? ` (${(100 * n / weight).toFixed(n < 0.1 * weight ? 1 : 0)}%)` : '';
  return [
    { label: 'Weight', value: kN(weight) },
    { label: 'Grip', value: load > 0 ? '×' + (grip / load).toFixed(2) : '–' },
    { label: 'Down', value: kN(car.airDown) + share(car.airDown) },
    ...(car.spec.wing ? [{ label: 'Wing', value: kN(car.wingDown) + share(car.wingDown) }] : []),
    { label: 'Drag', value: kN(car.airDrag) },
  ];
}

/** The yaw rate of a car that drives, rad/s to its left. */
export const yawOf = (car: Pick<Car, 'w' | 'up'>): number => vdot(car.w, car.up);

/** How many hits the panel lists while the car is driven, and after the finish. */
const HITS_DRIVING = 4, HITS_AFTER = 14;

/** The testing mode's readout of a race. `rec` is its record; `stick` and `asked` are as steeringOf takes them. */
export function telemetryOf(race: Race, rec: Recording, stick: number, asked: number, drawn: Drawn): Telemetry {
  const s = steeringOf(race.car, stick, asked, drawn), over = race.phase === 'finish' || race.phase === 'done';
  const car = race.car, heat = !!car.spec.tyreHeat;
  return {
    replay: false, steering: s.bars, lock: s.lock, hits: hitsOf(rec, rec.ticks, over ? HITS_AFTER : HITS_DRIVING),
    wheels: car.wheel.map((w: Wheel, i) => wheelProbe(w, i, heat ? w.tyreTemp : null, w)), car: [...carLines(car, yawOf(car)), ...forceLines(car)],
  };
}

/** The testing mode's readout of a moment of a replay: the record keeps the front wheels' angle, not the stick, the
 *  steering or the aid, so the wheels are on the scale of the car's whole lock (and the drawn wheel of a half turn).
 *  The hits are those up to the moment. The record keeps the wheels but for their tyres' heat, and the yaw rate. */
export function replayTelemetry(replay: Replay, drawn: Drawn): Telemetry {
  const car = replay.car, most = car.spec.maxLock;
  return {
    replay: true,
    steering: [
      { label: 'Wheels', share: car.steerAngle / most, text: angleText(car.steerAngle) },
      { label: 'Drawn', share: drawnAngle(car.steerAngle, drawn) / Math.PI, text: angleText(drawnAngle(car.steerAngle, drawn)) },
    ],
    lock: angleText(most).slice(1),
    hits: hitsOf(replay.rec, Math.floor(replay.tick), HITS_DRIVING),
    wheels: car.wheel.map((w, i) => wheelProbe(w, i, null)), car: carLines(car, replay.yaw),
  };
}
