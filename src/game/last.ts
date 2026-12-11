// The last drive: the choice the driver last drove, kept between visits in the store that the page gives (the
// browser's localStorage), so that a later visit opens on it and one press drives it again. It is kept as the address
// would name it (choice.ts: paramsOf), so that it is read back by the same rules as an address: what a later version
// no longer knows is the first choice's. Nothing here needs a browser.

import type { Store } from './best.ts';
import { FIRST_CHOICE, choiceOf, paramsOf, type Choice } from './choice.ts';
import { GARAGE_MOST, garageOf, type Garage } from './menu.ts';

const KEY = 'hairpin-theory/last';

/** The choice last driven, or null on a first visit (or where the store has none that can be read). */
export function loadLast(store: Store | null): Choice | null {
  try {
    const p: unknown = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (!Array.isArray(p)) return null;
    const pairs = new Map<string, string>();
    for (const x of p) if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') pairs.set(x[0], x[1]);
    return choiceOf({ get: k => pairs.get(k) ?? null, has: k => pairs.has(k) });
  } catch { return null; }
}

/** Keeps a choice as the last driven; where the store refuses, the next visit is as a first one. */
export function saveLast(store: Store | null, c: Choice): void {
  try { store?.setItem(KEY, JSON.stringify(paramsOf(c))); } catch { /* not kept */ }
}

const GARAGE_KEY = 'hairpin-theory/garage';

/** The cars of the driver's own, as they were kept: each read back by the rules of an address, so that a car or a
 *  number that a later version no longer has is the first choice's; none on a first visit. */
export function loadGarage(store: Store | null): Garage[] {
  try {
    const p: unknown = JSON.parse(store?.getItem(GARAGE_KEY) ?? 'null');
    if (!Array.isArray(p)) return [];
    return p.slice(0, GARAGE_MOST).filter(Array.isArray).map((car: unknown[]) => {
      const pairs = new Map<string, string>();
      for (const x of car) if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') pairs.set(x[0], x[1]);
      return garageOf(choiceOf({ get: k => pairs.get(k) ?? null, has: k => pairs.has(k) }));
    });
  } catch { return []; }
}

/** Keeps the cars of the driver's own. */
export function saveGarage(store: Store | null, cars: readonly Garage[]): void {
  try { store?.setItem(GARAGE_KEY, JSON.stringify(cars.map(g => paramsOf({ ...FIRST_CHOICE, ...g })))); } catch { /* not kept */ }
}
