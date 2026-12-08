// What the page shows of the heat of the brakes, the motors and the tyres, and of the battery's charge
// (sim/physics.ts warms and cools them, and draws on it). No DOM here, so the tests can run it.

import { batteryGive, hotShare, packGive, packTake, tyreShare, type Car } from '../sim/physics.ts';

export interface Heat {
  /** The hottest brake, °C, and whether a brake fades. */
  brake: number; fading: boolean;
  /** In an electric car, the hottest motor, °C, and whether a motor is held back; null in a car with an engine. */
  motor: number | null; held: boolean;
  /** The coolest and the hottest tyre, °C, and whether a tyre grips less for being cold or hot; null where the car's
   *  tyres have no tyreHeat. */
  tyres: [cool: number, hot: number] | null; tyreCold: boolean; tyreHot: boolean;
  /** Of the battery's capacity, the share it holds, and whether it is low enough to give the motors less; null in a
   *  car with no battery. */
  charge: number | null; low: boolean;
  /** The battery's pack, °C, and whether it gives or takes less for being cold, or for being too hot; null where the
   *  pack's heat is not followed. */
  pack: number | null; packCold: boolean; packHot: boolean;
}

/** The hottest brake and, in an electric car, the hottest motor, in °C, the tyres and the battery, and whether heat
 *  or a low charge takes from them now. */
export function heatOf(car: Car): Heat {
  const sp = car.spec;
  let brake = -Infinity, fading = false;
  for (const w of car.wheel) { brake = Math.max(brake, w.brakeTemp); if (hotShare(w.brakeTemp, w.front ? sp.brakeHeatF : sp.brakeHeatR) < 1) fading = true; }
  let tyres: Heat['tyres'] = null, tyreCold = false, tyreHot = false;
  if (car.tyreWindow) {
    let cool = Infinity, hot = -Infinity;
    for (const w of car.wheel) {
      cool = Math.min(cool, w.tyreTemp); hot = Math.max(hot, w.tyreTemp);
      if (tyreShare(w.tyreTemp, car.tyreBase, car.tyreWindow) < 1) { if (w.tyreTemp - car.tyreBase < car.tyreWindow.warm) tyreCold = true; else tyreHot = true; }
    }
    tyres = [cool - 273.15, hot - 273.15];
  }
  const out: Heat = { brake: brake - 273.15, fading, motor: null, held: false, tyres, tyreCold, tyreHot, charge: null, low: false, pack: null, packCold: false, packHot: false };
  if (sp.powertrain !== 'electric') return out;
  let motor = -Infinity, held = false;
  if (sp.front) { motor = Math.max(motor, car.motorTemp[0]); if (hotShare(car.motorTemp[0], sp.front.heat) < 1) held = true; }
  if (sp.rear) { motor = Math.max(motor, car.motorTemp[1]); if (hotShare(car.motorTemp[1], sp.rear.heat) < 1) held = true; }
  out.motor = motor - 273.15; out.held = held;
  if (sp.battery) { out.charge = car.charge / sp.battery.capacity; out.low = batteryGive(car) < 1; }
  if (sp.battery?.heat) {
    const less = packGive(car) < 1 || packTake(car) < 1;
    out.pack = car.packTemp - 273.15; out.packHot = less && car.packTemp > sp.battery.heat.hot; out.packCold = less && !out.packHot;
  }
  return out;
}
/** What the driver must know of the heat and the charge: that the brakes fade, that the motors are held back, that the
 *  battery is low or too hot, or that the tyres are too hot. (Cold tyres, at the start of every stage, and a cold
 *  battery, in a cold world, the readout shows.) */
export function heatWarning(car: Car): string {
  const h = heatOf(car);
  return h.fading ? 'The brakes are fading: they are too hot' : h.held ? 'The motors are held back: they are too hot'
    : h.low ? 'The battery is low: the motors give less' : h.packHot ? 'The battery is too hot: the motors give less'
    : h.tyreHot ? 'The tyres are too hot: they grip less' : '';
}
