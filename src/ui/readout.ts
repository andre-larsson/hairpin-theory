import type { Environment } from '../sim/environment.ts';
import type { Seen } from '../sim/physics.ts';
import type { Moment } from '../game/replay.ts';
import type { Best } from '../game/best.ts';
import { raceProgress, raceTime, type Race } from '../game/race.ts';
import { damageText } from './damage.ts';
import { heatOf } from './heat.ts';

/** Writes where the car is and the numbers of that place into an element. */
export function showEnvironment(el: HTMLElement, place: string, env: Environment): void {
  const name = document.createElement('b');
  name.textContent = place;
  // to the hundredth: 9.81, 1.2 and 0.02 as they are written, a gravity worked out from a planet's mass and radius as 18.33
  const n = (x: number): number => +x.toFixed(2);
  el.replaceChildren(name, ` gravity ${n(env.gravity)} m/s² · air ${n(env.airDensity)} kg/m³ · ${degrees(env.temperature - 273.15)} °C`);
}

/** "03:12.4" */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const tenths = Math.floor(seconds * 10 + 1e-6), m = Math.floor(tenths / 600), s = tenths / 10 - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}

/** "+1.2" or "−0.8": a time against the best. */
export function formatDelta(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  return (tenths < 0 ? '\u2212' : '+') + (Math.abs(tenths) / 10).toFixed(1);
}

/** "215" or "−179": a temperature in whole degrees, with the minus sign. */
const degrees = (c: number): string => { const r = Math.round(c); return (r < 0 ? '\u2212' : '') + Math.abs(r); };

const PLACES = ['1st', '2nd', '3rd'];
const place = (n: number): string => PLACES[n - 1] ?? n + 'th';
export { place as ordinal };

/** "3rd, 1.2 s behind M. VIRTASALO", or in first place "1st, 2.3 s ahead of E. HALLGREN": where a time stands among
 *  the rivals' (rivals.ts: Gap). */
export function formatGap(g: { place: number; ahead: { name: string; gap: number } | null; behind: { name: string; gap: number } | null }): string {
  const s = (t: number): string => (Math.round(t * 10) / 10).toFixed(1) + ' s';
  return place(g.place) + (g.ahead ? `, ${s(g.ahead.gap)} behind ${g.ahead.name}` : g.behind ? `, ${s(g.behind.gap)} ahead of ${g.behind.name}` : '');
}

export interface RaceReadout {
  /** Shows the race as it is now. `message` is what the driver must know now; `best` is the best before this run. */
  show(race: Race, message: string, best: Best | null): void;
  /** Shows a moment of a replay: the clock, the speed, the gear, how far along the stage the car is and the last split,
   *  as they were then. The cells for what the record does not keep are put away. */
  replay(moment: Moment, car: Seen, message: string): void;
}

/** A row of numbers for a race: the clock, the speed, the gear, how far along the stage the car is, the last split
 *  against the best run's, the best time, the hottest brake and motor, the tyres, the battery, the call and what is
 *  broken. */
export function createRaceReadout(el: HTMLElement): RaceReadout {
  const cell = (label: string): HTMLElement => {
    const box = document.createElement('div'), name = document.createElement('span'), value = document.createElement('b');
    name.textContent = label; box.append(name, value); el.append(box);
    return value;
  };
  el.replaceChildren();
  const time = cell('time'), speed = cell('km/h'), gear = cell('gear'), stage = cell('stage'), split = cell('split'), best = cell('best');
  const brakes = cell('brakes °C'), motor = cell('motor °C'), tyres = cell('tyres °C'), battery = cell('battery'), note = cell('call'), hurt = cell('damage'), msg = cell('');
  msg.parentElement!.className = 'message'; note.parentElement!.className = 'call'; split.parentElement!.className = 'split'; hurt.parentElement!.className = 'damage';
  for (const live of [best, brakes, motor, tyres, battery, note, hurt]) live.parentElement!.classList.add('live');
  const gearOf = (car: Seen): string => car.gear < 0 ? 'R' : car.gear === 0 ? 'N' : car.spec.powertrain === 'electric' ? 'D' : String(car.gear);
  const set = (at: HTMLElement, text: string): void => { if (at.textContent !== text) at.textContent = text; };
  return {
    show(race, message, record) {
      const car = race.car, result = race.result;
      el.classList.remove('replay');
      set(time, race.phase === 'countdown' ? (race.count > 3 ? 'ready' : String(Math.ceil(race.count))) : formatTime(raceTime(race)));
      set(speed, String(Math.round(Math.abs(car.speedF) * 3.6)));
      set(gear, gearOf(car));
      set(stage, Math.round(100 * Math.min(1, Math.max(0, raceProgress(race)))) + ' %');
      // the last split, or at the finish the time, against the same point of the best run
      const i = race.splits.length, at = result ? result.time : race.splits[i - 1], than = result ? record?.time : record?.splits[i - 1];
      set(split, at === undefined ? '–' : than === undefined ? formatTime(at) : `${formatTime(at)} ${formatDelta(at - than)}`);
      set(best, record ? formatTime(record.time) : '–');
      const heat = heatOf(car);
      set(brakes, degrees(heat.brake)); brakes.classList.toggle('hot', heat.fading);
      set(motor, heat.motor === null ? '–' : degrees(heat.motor)); motor.classList.toggle('hot', heat.held);
      // the coolest and the hottest tyre; cold ones grip less until they warm, and so do ones too hot
      set(tyres, heat.tyres === null ? '–' : `${degrees(heat.tyres[0])} / ${degrees(heat.tyres[1])}`);
      tyres.classList.toggle('cold', heat.tyreCold); tyres.classList.toggle('hot', heat.tyreHot);
      // the charge, and the pack's temperature where it is followed: cold cells give less and take back less until they warm
      set(battery, heat.charge === null ? '–' : Math.round(100 * heat.charge) + ' %' + (heat.pack === null ? '' : ' · ' + degrees(heat.pack) + ' °C'));
      battery.classList.toggle('hot', heat.low || heat.packHot); battery.classList.toggle('cold', heat.packCold && !heat.low);
      // the call that the car is coming to, and the one after it: a note that is called later must not hide an earlier one
      const calls = race.called.slice(0, 2).map(n => n.sub ? `${n.text} · ${n.sub}` : n.text).join('  →  ');
      set(note, result ? `${place(result.standings.findIndex(s => s.you) + 1)} of ${result.standings.length}` : calls || '–');
      set(hurt, damageText(car) || '–');
      set(msg, message);
    },
    replay(m, car, message) {
      el.classList.add('replay');
      set(time, m.phase === 'countdown' ? (m.count > 3 ? 'ready' : String(Math.ceil(m.count))) : formatTime(m.clock));
      set(speed, String(Math.round(Math.abs(car.speedF) * 3.6)));
      set(gear, gearOf(car));
      set(stage, Math.round(100 * Math.min(1, Math.max(0, m.progress))) + ' %');
      const at = m.result ?? m.splits[m.splits.length - 1];
      set(split, at === undefined ? '–' : formatTime(at));
      set(msg, message);
    },
  };
}
