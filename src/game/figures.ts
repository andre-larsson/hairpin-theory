// The lab as a game mode (AM of docs/PLAN.md, 2026-12-15): on a test track, practice whose car, world, setup and switches
// change at speed (race.ts: carryRace), with what the meter measures (measure.ts) kept for each way the car was, so
// that one is read beside another. A way the car was is named in words, which are also its key: the car, the world, the
// setup where it is not stock, and the parts of the physics switched off.
import { KIT_STEPS, resolve, tuneRows, type Choice } from './choice.ts';
import { labWords } from './lab.ts';
import { RUN, type Measure } from './measure.ts';
import { KIT_BUILT, TUNE_KEYS } from '../sim/vehicle.ts';

/** The best of each figure measured while the car was one way (`config`): from rest to 100 km/h and over RUN m, s (the
 *  distance where a world's car does not reach 100 km/h on the straight: the Moon, Titan); a stop from 100 km/h, m; the
 *  longest jump, m. */
export interface LabRow { config: string; sprint100?: number; run?: number; stop?: number; jump?: number }
/** How many ways the log keeps, the newest first. Chosen: what the pause's card holds. */
export const LAB_ROWS = 5;

/** A way the car is, in words: "Rear-wheel drive · Mars · gearing longer, aero kit high · no damage". The setup says
 *  only what is not stock; the switches only what is off. */
export function configOf(c: Choice): string {
  const r = resolve(c), rows = tuneRows(c);
  const setup = [
    ...TUNE_KEYS.flatMap((k, i) => c[k] ? [`${rows[i]!.label} ${rows[i]!.items[c[k] + 2]?.name.toLowerCase() ?? c[k]}`] : []),
    ...(c.wing === KIT_BUILT ? [] : [`aero kit ${(KIT_STEPS.find(([, x]) => x === c.wing)?.[0] ?? `${Math.round(c.wing * 100)}%`).toLowerCase()}`]),
    // a fan car's fans' force, as the run's air holds it
    ...(r.vehicle.fan && r.vehicle.fan.force !== resolve({ ...c, fans: 1 }).vehicle.fan?.force ? [`fan force ${Math.round(r.vehicle.fan.force / resolve({ ...c, fans: 1 }).vehicle.fan!.force * 100)}%`] : []),
    // an electric car's motors and battery, where they are not stock (vehicle.ts: withDrive)
    ...(r.vehicle.powertrain === 'electric' && c.drive !== 1 ? [`motors ${Math.round(c.drive * 100)}%`] : []),
  ];
  return [r.base.name, r.home.name, setup.join(', '), labWords(c.lab)].filter(Boolean).join(' · ');
}

/** The log with a figure measured while the car was `config`: kept on that way's row where it is the best there, and
 *  that row put first. A row with nothing measured yet is put first too (`m` null), so that the way driven now leads;
 *  it goes when the car is another way before anything was measured, so that stepping through a setting while driving
 *  does not push out the ways that were measured. */
export function logFigure(log: readonly LabRow[], config: string, m: Measure | null): LabRow[] {
  const row: LabRow = { ...(log.find(x => x.config === config) ?? { config }) };
  const less = (a: number | undefined, b: number): boolean => a === undefined || b < a;
  if (m?.type === 'sprint' && m.to === 100 && less(row.sprint100, m.time)) row.sprint100 = m.time;
  if (m?.type === 'distance' && m.metres === RUN && less(row.run, m.time)) row.run = m.time;
  if (m?.type === 'stop' && less(row.stop, m.distance)) row.stop = m.distance;
  if (m?.type === 'jump' && (row.jump === undefined || m.distance > row.jump)) row.jump = m.distance;
  const measured = (x: LabRow): boolean => [x.sprint100, x.run, x.stop, x.jump].some(v => v !== undefined);
  return [row, ...log.filter(x => x.config !== config && measured(x))].slice(0, LAB_ROWS);
}

/** The log as the card's table: the columns' names, then for each way its words over its figures, the way driven
 *  now (`now`) marked; a dash where nothing was measured. */
export function labTable(log: readonly LabRow[], now: string): { cells: string[]; mark: boolean; head?: boolean }[] {
  if (!log.length) return [];
  const s = (x: number | undefined): string => x === undefined ? '—' : x.toFixed(1) + ' s', m = (x: number | undefined): string => x === undefined ? '—' : x.toFixed(1) + ' m';
  return [
    { cells: ['0–100', `${RUN} m`, 'Stop', 'Jump'], mark: false, head: true },
    ...log.flatMap(x => [{ cells: [x.config], mark: false }, { cells: [s(x.sprint100), s(x.run), m(x.stop), m(x.jump)], mark: x.config === now }]),
  ];
}
