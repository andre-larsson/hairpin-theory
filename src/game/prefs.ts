// What the driver sets for the page, not for a run: how wide the cameras that follow the car see, how far a hit or
// a hard landing shakes them, how the picture adapts to the colour of the light, how hard a gamepad rumbles, the level of each of the driver's aids, how loud the
// co-driver and the other sounds are, how far the other sounds go down while the co-driver speaks, and when the calls
// come. They are kept between visits in a store that the page gives (the browser's
// localStorage), under a key of their own, and are not part of the choice: they are not in the address, nor in the key
// of a best time or a ghost, and changing them rebuilds nothing. Nothing here needs a browser.

import { ASSIST_STEPS, STANDARD } from './assists.ts';
import type { Store } from './best.ts';

/** The field of view, as degrees more or fewer than the chase camera, the cockpit and the bonnet have from the
 *  picture's top to its bottom (camera.ts: 60° to 72° by the speed, 68° and 64°); the cameras beside the road in a
 *  replay keep theirs, which hold the car at one size. A picture's width follows its height by the window's shape, so
 *  a wider window sees more to the sides at each step. Every whole degree from 20 fewer to 20 more, set on a slider
 *  (menu.ts); until 2026-12-11 every 5°, which are among them, so a field of view kept then is read as it was. The
 *  range is chosen. */
export const FOV_STEPS: readonly number[] = Array.from({ length: 41 }, (_, i) => i - 20);
/** The camera's shake, as a share of how far camera.ts turns the picture (SHAKE): none, then by quarters to half as
 *  far again. On a picture wider than 16:9 the camera turns it down further, by the width (camera.ts:
 *  shakeForWidth), so one setting holds as the window's shape changes. The steps are chosen. */
export const SHAKE_STEPS: readonly number[] = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5];
/** The controller's rumble, as a share of what input/rumble.ts asks of a gamepad's motors: off, then by quarters to
 *  all of it. The steps are chosen. */
export const RUMBLE_STEPS: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
/** The co-driver's level and the other sounds', as a share of what they are made at: off, then by quarters to all of
 *  it. Chosen. */
export const LEVEL_STEPS: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
/** How far the other sounds go down while the co-driver speaks, as a share of their level: none, then by quarters to
 *  three quarters. Chosen, and so is the half that the page starts with. */
export const DUCK_STEPS: readonly number[] = [0, 0.25, 0.5, 0.75];
/** When the co-driver calls a note: late, as now, early (game/race.ts: CALL_TIMING). */
export const CALL_STEPS: readonly number[] = [-1, 0, 1];
/** How the picture adapts to the colour of a world's light, as an eye does (render/adapt.ts, BD of docs/PLAN.md):
 *  0 None, as the picture was until 2026-12-14, 1 Partial (half the way), 2 Full, 3 Over time (as an eye, 90% in a
 *  minute). The page starts with Over time, as the user asked on 2026-12-15 (None until then). */
export const ADAPT_STEPS: readonly number[] = [0, 1, 2, 3];
const ADAPT_NAMES = ['None', 'Partial', 'Full', 'Over time'];
/** "None", "Partial", "Full", "Over time". */
export const adaptName = (x: number): string => ADAPT_NAMES[x] ?? 'None';
/** `abs`, `tc` and `steer` are the driver's aids, each at its level, and `damage` how much a hit hurts the car, 0
 *  Realistic and 1 Gentle (assists.ts); the turbo's anti-lag was kept here
 *  too until 2026-12-14, and is the setup's now (choice.ts: Choice.antilag), so a kept one is not read. `voice` is the co-driver's level and `sounds` the rest's (LEVEL_STEPS), `duck` how far the rest go
 *  down while the co-driver speaks, and `calls` when the calls come (docs/PLAN.md, 3). */
export interface Prefs { fov: number; shake: number; adapt: number; rumble: number; abs: number; tc: number; steer: number; damage: number; voice: number; sounds: number; duck: number; calls: number;
  /** The driving school's guide on the road, where the car would stop with the brake held (stops.ts): 1 on, 0 off. */
  guide: number }
export const DEFAULT_PREFS: Prefs = { fov: 0, shake: 1, adapt: 3, rumble: 1, abs: STANDARD, tc: STANDARD, steer: STANDARD, damage: 0, voice: 1, sounds: 1, duck: 0.5, calls: 0, guide: 1 };

const KEY = 'hairpin-theory/prefs';
/** Kept beside the settings as `v`: 3 since 2026-12-15, when the eye's adaptation came to start as Over time: a None
 *  kept before that was kept with any other setting, chosen or not, so it is not read. 2 since 2026-12-14, when the anti-lag came to start on. Every setting is kept
 *  whenever one changes, so a store with no `v` held the anti-lag off as the page started before, chosen or not; the
 *  anti-lag went to the setup the same day (AP of docs/PLAN.md), and a kept one is not read whatever the version. */
const VERSION = 3;

/** What is kept in `store`; each setting that is not there, or is not one of its steps, as the page starts with it. */
export function loadPrefs(store: Store | null): Prefs {
  try {
    const p: unknown = JSON.parse(store?.getItem(KEY) ?? 'null');
    const kept = p && typeof p === 'object' ? p as Partial<Record<keyof Prefs | 'v', unknown>> : {};
    if (kept.adapt === 0 && !(typeof kept.v === 'number' && kept.v >= 3)) delete kept.adapt;
    const step = (k: keyof Prefs, steps: readonly number[]): number => { const x = kept[k]; return typeof x === 'number' && steps.includes(x) ? x : DEFAULT_PREFS[k]; };
    return { fov: step('fov', FOV_STEPS), shake: step('shake', SHAKE_STEPS), adapt: step('adapt', ADAPT_STEPS), rumble: step('rumble', RUMBLE_STEPS), abs: step('abs', ASSIST_STEPS), tc: step('tc', ASSIST_STEPS), steer: step('steer', ASSIST_STEPS), damage: step('damage', [0, 1]),
      voice: step('voice', LEVEL_STEPS), sounds: step('sounds', LEVEL_STEPS), duck: step('duck', DUCK_STEPS), calls: step('calls', CALL_STEPS), guide: step('guide', [0, 1]) };
  } catch { return DEFAULT_PREFS; }
}

/** Keeps them in `store`; where it refuses (a private window, a full disk), the page holds them until it is closed. */
export function savePrefs(store: Store | null, p: Prefs): void {
  try { store?.setItem(KEY, JSON.stringify({ ...p, v: VERSION })); } catch { /* held by the page */ }
}

/** The chase camera's field of view at rest from the picture's top to its bottom, degrees (render/camera.ts: follow;
 *  test/camera.test.ts holds the two the same). The setting is kept as degrees more or fewer than the cameras have
 *  (FOV_STEPS), and said as the chase camera's at rest with it: 40° to 80°, as the user asked on 2026-12-14 ("a
 *  number min-max as most other games seem to have it, where min and max are both positive numbers"); until then it
 *  was said as "Standard", "+10°" or "−5°". The cockpit sees 8° more and the bonnet 4° more. */
export const FOV_BASE = 60;
/** "60°", "70°", "55°". */
export const fovName = (x: number): string => `${FOV_BASE + x}°`;
/** "Off", "75%". */
export const shakeName = (x: number): string => x ? `${Math.round(x * 100)}%` : 'Off';
/** "Late", "Normal", "Early". */
export const callsName = (x: number): string => x < 0 ? 'Late' : x > 0 ? 'Early' : 'Normal';
