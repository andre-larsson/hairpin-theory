import type { Environment } from '../sim/environment.ts';
import { raceProgress, raceTime, type Race } from '../game/race.ts';

/** Writes the world's name and its numbers into an element. */
export function showEnvironment(el: HTMLElement, env: Environment): void {
  const name = document.createElement('b');
  name.textContent = env.id;
  el.replaceChildren(name, ` gravity ${env.gravity} m/s² · air ${env.airDensity} kg/m³`);
}

/** "03:12.4" */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const tenths = Math.floor(seconds * 10 + 1e-6), m = Math.floor(tenths / 600), s = tenths / 10 - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}

const PLACES = ['1st', '2nd', '3rd'];
const place = (n: number): string => PLACES[n - 1] ?? n + 'th';

export interface RaceReadout {
  /** Shows the race as it is now. `call` is the co-driver's last pacenote. */
  show(race: Race, call: string): void;
}

/** A row of numbers for a race: the clock, the speed, the gear and how far along the stage the car is. */
export function createRaceReadout(el: HTMLElement): RaceReadout {
  const cell = (label: string): HTMLElement => {
    const box = document.createElement('div'), name = document.createElement('span'), value = document.createElement('b');
    name.textContent = label; box.append(name, value); el.append(box);
    return value;
  };
  el.replaceChildren();
  const time = cell('time'), speed = cell('km/h'), gear = cell('gear'), stage = cell('stage'), note = cell('call');
  const set = (at: HTMLElement, text: string): void => { if (at.textContent !== text) at.textContent = text; };
  return {
    show(race, call) {
      const car = race.car, result = race.result;
      set(time, race.phase === 'countdown' ? (race.count > 3 ? 'ready' : String(Math.ceil(race.count))) : formatTime(raceTime(race)));
      set(speed, String(Math.round(Math.abs(car.speedF) * 3.6)));
      set(gear, car.gear < 0 ? 'R' : car.gear === 0 ? 'N' : String(car.gear));
      set(stage, Math.round(100 * Math.min(1, Math.max(0, raceProgress(race)))) + ' %');
      set(note, result ? `finish · ${place(result.standings.findIndex(s => s.you) + 1)} of ${result.standings.length}` : call || '–');
    },
  };
}
