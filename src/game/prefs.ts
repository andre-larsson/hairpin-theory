// What the driver sets for the page, not for a run: how far a hit or a hard landing shakes the camera. It is kept
// between visits in a store that the page gives (the browser's localStorage), under a key of its own, and is not part
// of the choice: it is not in the address, nor in the key of a best time or a ghost, and changing it rebuilds nothing.
// Nothing here needs a browser.

import type { Store } from './best.ts';

/** The camera's shake, as a share of how far camera.ts turns the picture (SHAKE): none, then by quarters to half as
 *  far again. On a picture wider than 16:9 the camera turns it down further, by the width (camera.ts:
 *  shakeForWidth), so one setting holds as the window's shape changes. The steps are chosen. */
export const SHAKE_STEPS: readonly number[] = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5];
export interface Prefs { shake: number }
export const DEFAULT_PREFS: Prefs = { shake: 1 };

const KEY = 'hairpin-theory/prefs';

/** What is kept in `store`; where nothing is, or what is there is not a step, what the page starts with. */
export function loadPrefs(store: Store | null): Prefs {
  try {
    const p: unknown = JSON.parse(store?.getItem(KEY) ?? 'null');
    const shake = p && typeof p === 'object' ? (p as Prefs).shake : undefined;
    return typeof shake === 'number' && SHAKE_STEPS.includes(shake) ? { shake } : DEFAULT_PREFS;
  } catch { return DEFAULT_PREFS; }
}

/** Keeps them in `store`; where it refuses (a private window, a full disk), the page holds them until it is closed. */
export function savePrefs(store: Store | null, p: Prefs): void {
  try { store?.setItem(KEY, JSON.stringify(p)); } catch { /* held by the page */ }
}

/** "Off", "75%". */
export const shakeName = (x: number): string => x ? `${Math.round(x * 100)}%` : 'Off';
