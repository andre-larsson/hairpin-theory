// The setup's preview (asked for on 2026-12-17: "when changing car setup, can you add a live preview that shows how car
// parameters are updated as a result of changing the setup, showing how the parameters change in a constant view"):
// the car's figures as the setup makes them, each with how far it is from the same figure of the car as built (the
// Stock preset), which the setup's screen shows whatever row the keys are on (menu.ts: Screen.preview). Numbers only,
// each read from the car's own numbers and the world's: the menu makes the two cars (choice.ts: resolve).
//
// What every row of the setup moves: the preset all of them; the gravity's setup the springs, the dampers, the brakes,
// the differentials, the power, the gearing, the tyres and an electric car's mass and pack; the aero kit the mass, the
// downforce, the drag and where the downforce acts; the ride height the centre of mass; the springs the springs and
// the dampers; the front brakes their share; the differentials their couplings; the gearing the speed that the last
// gear or the motors reach; the anti-lag its own row; the motors the power, the pack and the mass; the fans' force what
// they press with.

import { EARTH, type Environment } from '../sim/environment.ts';
import type { Surface } from '../sim/stage.ts';
import { WING_E, fanPress, limitSpeed, type Vehicle } from '../sim/vehicle.ts';

/** A figure of a car: its name and its value, a number in `unit` or words where it is none (no air to press with, the
 *  anti-lag on or off). `sig`: the significant digits that its value is given to (those of the stock car's value, so
 *  that the car and how far it is from stock are given to the same place); `whole`, to whole units whatever its size. */
export interface Figure { label: string; value: number | string; unit: string; sig?: number; whole?: boolean }

/** The speed at which the air's figures are given, on Earth, m/s (chosen: a fast corner on a stage). On another world
 *  every speed of the car is smaller by the square root of the gravity's ratio (vehicle.ts: setUpFor), so the same
 *  corner is taken at this times that root, and the figures are given there: 41 km/h on the Moon, 61 on Mars. */
export const AIR_SPEED = 100 / 3.6;
/** The speed at which the air's figures are given in a world of gravity `g`, m/s, to a whole km/h. */
export const airSpeed = (g: number): number => Math.round(AIR_SPEED * Math.sqrt(g / EARTH.gravity) * 3.6) / 3.6;

/** The power of a car, W: its engine's most, from its torque's points, or its motors' together. */
export function powerOf(v: Vehicle): number {
  return v.powertrain === 'electric' ? (v.front?.power ?? 0) + (v.rear?.power ?? 0) : Math.max(...v.torque.map(([rpm, nm]) => nm * rpm * Math.PI / 30));
}
/** How high the centre of mass rests above where makeCar (physics.ts) puts it for the gravity that the car is set up
 *  for, under a gravity `g`, m: the springs press in under the weight's difference, front and rear by the axles'
 *  shares. */
export function restsAt(v: Vehicle, surface: Surface, g: number): number {
  const su = v.setups[surface], L = v.a + v.b, k = (v.setupGravity - g) * v.mass / 2 / L;
  return su.cgH + (v.b * k * v.b / su.kf + v.a * k * v.a / su.kr) / L;
}
/** The most that the differentials' couplings pass, of the one that passes most, N·m. */
export const couplingOf = (v: Vehicle): number => Math.max(v.diffFMax, v.diffRMax, v.powertrain === 'combustion' ? v.diffCMax : 0);
/** How long an electric car's pack feeds its motors flat out, s: what it holds over what they draw at all their power. */
export function flatOutFor(v: Vehicle): number {
  if (v.powertrain !== 'electric' || !v.battery) return 0;
  const drawn = [v.front, v.rear].reduce((p, m) => p + (m ? m.power / m.efficiency : 0), 0);
  return drawn > 0 ? v.battery.capacity / drawn : 0;
}

/** The car's lift area, m²: its body's, its wing's and its floor's with all four wheels on the ground (physics.ts). */
export const liftArea = (v: Vehicle): number => v.clA + (v.wing ? v.wing.area * v.wing.cl : 0) + (v.floor ? v.floor.clA : 0);
/** The car's drag area, m²: its body's, its wing's (with the drag that its lift brings) and its floor's. */
export function dragArea(v: Vehicle): number {
  const w = v.wing;
  return v.cdA + (w ? w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) : 0) + (v.floor ? v.floor.cdA : 0);
}
/** Of the car's downforce, the share on the front axle: the body's where it acts (its downFront, or at the centre of
 *  mass), the wing's and the floor's where they press, by the lever to the rear axle. Null with no lift area. */
export function downFront(v: Vehicle): number | null {
  const L = v.a + v.b, at = (z: number): number => (v.b - z) / L;
  const parts: [number, number][] = [
    [v.clA, v.aero ? v.aero.downFront : at(0)],
    ...(v.wing ? [[v.wing.area * v.wing.cl, at(v.wing.z)] as [number, number]] : []),
    ...(v.floor ? [[v.floor.clA, at(v.floor.z)] as [number, number]] : []),
  ];
  const all = parts.reduce((s, [a]) => s + a, 0);
  return all > 0 ? parts.reduce((s, [a, f]) => s + a * f, 0) / all : null;
}

/** The figures of a car `v` in a world `env` on a road of `surface`, in the order the preview gives them: the same rows
 *  for every setting of one car in one world, so that none comes or goes as the setup changes. `antilag`: the
 *  anti-lag's setting, for a car with a turbo (it is the race's, not the car's: choice.ts). */
export function carFigures(v: Vehicle, env: Environment, surface: Surface, antilag?: boolean): Figure[] {
  const g = env.gravity, weight = v.mass * g, rho = env.airDensity, speed = airSpeed(g), q = 0.5 * rho * speed * speed, kmh = Math.round(speed * 3.6);
  const power = powerOf(v), front = downFront(v), brakes = v.brakeF + v.brakeR;
  const share = (force: number): Pick<Figure, 'value' | 'unit' | 'sig'> => force > 0 ? { value: force / weight * 100, unit: '% of weight', sig: 2 } : { value: 'None', unit: '' };
  return [
    { label: 'Mass', value: v.mass, unit: 'kg', whole: true },
    { label: 'Power', value: power / 1000, unit: 'kW' },
    { label: 'Power to weight', value: power / v.mass, unit: 'W/kg' },
    { label: 'Geared for', value: limitSpeed(v) * 3.6, unit: 'km/h', whole: true },
    { label: `Downforce, ${kmh} km/h`, ...share(q * liftArea(v)) },
    { label: `Drag, ${kmh} km/h`, ...share(q * dragArea(v)) },
    // (where the air presses at all: on a world with none, there is nothing to share)
    ...(rho > 0 ? [{ label: 'Downforce on front', ...(front === null || !(q * liftArea(v) > 0) ? { value: 'None', unit: '' } : { value: front * 100, unit: '%', whole: true }) }] : []),
    ...(v.fan ? [{ label: 'Fans press with', ...share(fanPress(v.fan, rho)) }] : []),
    { label: 'Centre of mass', value: restsAt(v, surface, g) * 100, unit: 'cm up', whole: true },
    { label: 'Springs, front', value: v.setups[surface].kf / 1000, unit: 'N/mm' },
    { label: 'Springs, rear', value: v.setups[surface].kr / 1000, unit: 'N/mm' },
    { label: 'Dampers, front', value: v.setups[surface].cb / 1000, unit: 'kN·s/m' },
    { label: 'Front brakes', value: v.brakeF / brakes * 100, unit: '%', whole: true },
    { label: 'Brake torque', value: brakes, unit: 'N·m' },
    { label: 'Differentials', value: couplingOf(v), unit: 'N·m' },
    { label: 'Tyres made for', value: v.tyres[surface].load / 1000, unit: 'kN' },
    ...(v.powertrain === 'electric' && v.battery ? [
      { label: 'Battery', value: v.battery.capacity / 3.6e6, unit: 'kWh' },
      { label: 'Flat out for', value: flatOutFor(v) / 60, unit: 'min', whole: true },
    ] : []),
    ...(antilag === undefined ? [] : [{ label: 'Anti-lag', value: antilag ? 'On' : 'Off', unit: '' }]),
  ];
}

/** The place a figure's value is given to, as a power of ten: units where it is whole, else its significant digits'
 *  last (1198 to tens with three digits, 32.4 to tenths, 139 to tens with two: 140, as the recommendation says it). */
export function roundingOf(f: Figure): number {
  if (typeof f.value !== 'number' || f.whole || !(Math.abs(f.value) > 0)) return 0;
  return Math.floor(Math.log10(Math.abs(f.value))) - (f.sig ?? 3) + 1;
}
/** A number rounded to the place 10^`e`, as shown: no zeros at its end past the point, and a minus sign: "40", "6.61",
 *  "1270", "−12". */
const rounded = (x: number, e: number): number => +(Math.round(x / 10 ** e) * 10 ** e).toFixed(Math.max(0, -e));
const shown = (x: number): string => { const t = x.toString(); return t.startsWith('-') ? '\u2212' + t.slice(1) : t; };
/** A value with its unit: "1198 kg", "64%", "None". */
const withUnit = (n: string, unit: string): string => unit ? (unit.startsWith('%') ? n + unit : `${n} ${unit}`) : n;
/** A figure in words, to the place 10^`e` (its own where none is given). */
export function valueText(f: Figure, e = roundingOf(f)): string {
  return typeof f.value === 'number' ? withUnit(shown(rounded(f.value, e)), f.unit) : f.value;
}

/** A row of the preview, as the card's table has one (menu.ts: Card['table']). */
export interface PreviewRow { cells: string[]; mark: boolean; head?: boolean }
/** The preview: under a row that names the columns, each of the figures of the car as set up (`now`) and how far it is
 *  from the same figure of the car as built (`stock`), both given to the stock figure's place, the difference as the
 *  difference of what is shown, in the figure's unit, which the cell beside it names (so that the table fits beside the
 *  rows); a row is marked where the car's figure is not stock's. */
export function previewTable(stock: readonly Figure[], now: readonly Figure[]): PreviewRow[] {
  return [
    { cells: ['', 'Now', 'vs Stock'], mark: false, head: true },
    ...now.map(f => {
      const s = stock.find(x => x.label === f.label), e = s ? roundingOf(s) : roundingOf(f);
      const text = valueText(f, e), was = s ? valueText(s, e) : '';
      const by = typeof f.value === 'number' && typeof s?.value === 'number' ? rounded(rounded(f.value, e) - rounded(s.value, e), e) : 0;
      const step = by ? (by > 0 ? '+' : '') + shown(by) : '';
      return { cells: [f.label, text, step], mark: text !== was };
    }),
  ];
}
