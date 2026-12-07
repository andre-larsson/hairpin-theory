// What the page shows of the heat of the brakes and the motors (sim/physics.ts warms and cools them). No DOM here,
// so the tests can run it.

import { hotShare, type Car } from '../sim/physics.ts';

/** The hottest brake and, in an electric car, the hottest motor, in °C, and whether heat takes from them now. */
export function heatOf(car: Car): { brake: number; motor: number | null; fading: boolean; held: boolean } {
  const sp = car.spec;
  let brake = -Infinity, fading = false;
  for (const w of car.wheel) { brake = Math.max(brake, w.brakeTemp); if (hotShare(w.brakeTemp, w.front ? sp.brakeHeatF : sp.brakeHeatR) < 1) fading = true; }
  if (sp.powertrain !== 'electric') return { brake: brake - 273.15, motor: null, fading, held: false };
  let motor = -Infinity, held = false;
  if (sp.front) { motor = Math.max(motor, car.motorTemp[0]); if (hotShare(car.motorTemp[0], sp.front.heat) < 1) held = true; }
  if (sp.rear) { motor = Math.max(motor, car.motorTemp[1]); if (hotShare(car.motorTemp[1], sp.rear.heat) < 1) held = true; }
  return { brake: brake - 273.15, motor: motor - 273.15, fading, held };
}
/** What the driver must know of the heat: that the brakes fade, or that the motors are held back. */
export function heatWarning(car: Car): string {
  const h = heatOf(car);
  return h.fading ? 'The brakes are fading: they are too hot' : h.held ? 'The motors are held back: they are too hot' : '';
}
