// The testing mode's readout, as data: what the page shows beside the HUD while the handling is looked at (?debug in
// the address, or T). The tools for testing the handling of docs/PLAN.md, steps 9 to 14: the steering from the stick
// to the front wheels, and the hits with what each broke. No DOM here, so the tests run it; the page draws it
// (src/ui/telemetry-view.ts).

import { steerLock, type Car, type Hurt } from '../sim/physics.ts';
import type { Race } from '../game/race.ts';
import { clockAt, type Recording, type Replay } from '../game/replay.ts';
import { formatTime } from './hud.ts';

const DEG = 180 / Math.PI;

/** How the cabin's steering wheel is drawn (src/render/car-view.ts: STEERING_RATIO, STEERING_MOST): it turns `ratio`
 *  times the front wheels' angle, and no more than `most` rad either way. */
export interface Drawn { ratio: number; most: number }
const drawnAngle = (steerAngle: number, d: Drawn): number => Math.max(-d.most, Math.min(d.most, steerAngle * d.ratio));

/** A bar that grows from its middle: `share` of its half width, −1 to 1, to the right for more than 0 (it is drawn
 *  no longer than its half width); and what it stands for, in words. */
export interface Bar { label: string; share: number; text: string }

export interface Telemetry {
  /** From a replay's record, which keeps less than the car that drives. */
  replay: boolean;
  /** The steering, from the stick to the front wheels, each on the scale of the lock at the car's speed; and the
   *  lock, in words. */
  steering: Bar[]; lock: string;
  /** The hits so far that broke something, the latest last ("Hit 12.0 m/s at 84 m: body +31% · flat FL"), at most
   *  as many as there is room for; how many more there were; and how many broke nothing. */
  hits: { lines: string[]; more: number; light: number };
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

const CORNERS = ['FL', 'FR', 'RL', 'RR'], ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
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

/** How many hits the panel lists while the car is driven, and after the finish. */
const HITS_DRIVING = 4, HITS_AFTER = 14;

/** The testing mode's readout of a race. `rec` is its record; `stick` and `asked` are as steeringOf takes them. */
export function telemetryOf(race: Race, rec: Recording, stick: number, asked: number, drawn: Drawn): Telemetry {
  const s = steeringOf(race.car, stick, asked, drawn), over = race.phase === 'finish' || race.phase === 'done';
  return { replay: false, steering: s.bars, lock: s.lock, hits: hitsOf(rec, rec.ticks, over ? HITS_AFTER : HITS_DRIVING) };
}

/** The testing mode's readout of a moment of a replay: the record keeps the front wheels' angle, not the stick, the
 *  steering or the aid, so the wheels are on the scale of the car's whole lock (and the drawn wheel of a half turn).
 *  The hits are those up to the moment. */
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
  };
}
