// The testing mode's readout, as data: what the page shows beside the HUD while the handling is looked at (?debug in
// the address, or T). The tools for testing the handling of docs/PLAN.md, steps 9 to 14: the steering from the stick
// to the front wheels. No DOM here, so the tests run it; the page draws it (src/ui/telemetry-view.ts).

import { steerLock, type Car, type Seen } from '../sim/physics.ts';

const DEG = 180 / Math.PI;

/** A bar that grows from its middle: `share` of its half width, −1 to 1, to the right for more than 0 (it is drawn
 *  no longer than its half width); and what it stands for, in words. */
export interface Bar { label: string; share: number; text: string }

export interface Telemetry {
  /** From a replay's record, which keeps less than the car that drives. */
  replay: boolean;
  /** The steering, from the stick to the front wheels, each on the scale of the lock at the car's speed; and the
   *  lock, in words. */
  steering: Bar[]; lock: string;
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
 *  drawn steering wheel turns `ratio` times the front wheels' angle (src/render/car-view.ts: STEERING_RATIO). Each
 *  is on the scale of the lock at the car's speed, so that the steering and the wheels are the same bar with no aid;
 *  the drawn wheel is on the scale of a half turn. */
export function steeringOf(car: Car, stick: number, asked: number, ratio: number): { bars: Bar[]; lock: string } {
  const lock = steerLock(car, car.speedF);
  return {
    bars: [
      { label: 'Stick', share: stick, text: shareText(stick) },
      { label: 'Asked', share: asked, text: shareText(asked) },
      { label: 'Steer', share: car.steer, text: shareText(car.steer) },
      { label: 'Aid', share: car.aid / lock, text: angleText(car.aid) },
      { label: 'Wheels', share: car.steerAngle / lock, text: angleText(car.steerAngle) },
      { label: 'Drawn', share: car.steerAngle * ratio / Math.PI, text: angleText(car.steerAngle * ratio) },
    ],
    lock: angleText(lock).slice(1),
  };
}

/** The testing mode's readout of a car that drives. `stick` and `asked` are as steeringOf takes them. */
export function telemetryOf(car: Car, stick: number, asked: number, ratio: number): Telemetry {
  const s = steeringOf(car, stick, asked, ratio);
  return { replay: false, steering: s.bars, lock: s.lock };
}

/** The testing mode's readout of a moment of a replay: the record keeps the front wheels' angle, not the stick, the
 *  steering or the aid, so the wheels are on the scale of the car's whole lock (and the drawn wheel of a half turn). */
export function replayTelemetry(car: Seen, ratio: number): Telemetry {
  const most = car.spec.maxLock;
  return {
    replay: true,
    steering: [
      { label: 'Wheels', share: car.steerAngle / most, text: angleText(car.steerAngle) },
      { label: 'Drawn', share: car.steerAngle * ratio / Math.PI, text: angleText(car.steerAngle * ratio) },
    ],
    lock: angleText(most).slice(1),
  };
}
