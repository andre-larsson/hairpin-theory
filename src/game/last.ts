// The last drive: the choice the driver last drove, kept between visits in the store that the page gives (the
// browser's localStorage), so that a later visit opens on it and one press drives it again. It is kept as the address
// would name it (choice.ts: paramsOf), so that it is read back by the same rules as an address: what a later version
// no longer knows is the first choice's. Nothing here needs a browser.
//
// Until 2026-12-14 the driver's own cars were kept here too (`hairpin-theory/garage`), up to three, each one of the
// four built otherwise; the menu no longer builds a car (menu.ts: carLines), so they are not read, and a last drive
// kept with a build is read as the car as built.

import type { Store } from './best.ts';
import { choiceOf, paramsOf, type Choice } from './choice.ts';

const KEY = 'hairpin-theory/last';

/** The choice last driven, or null on a first visit (or where the store has none that can be read). */
export function loadLast(store: Store | null): Choice | null {
  try {
    const p: unknown = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (!Array.isArray(p)) return null;
    const pairs = new Map<string, string>();
    for (const x of p) if (Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') pairs.set(x[0], x[1]);
    // a build of the driver's own, from before the menu stopped building one, is left out
    for (const k of ['mass', 'power', 'grip']) pairs.delete(k);
    return choiceOf({ get: k => pairs.get(k) ?? null, has: k => pairs.has(k) });
  } catch { return null; }
}

/** Keeps a choice as the last driven; where the store refuses, the next visit is as a first one. */
export function saveLast(store: Store | null, c: Choice): void {
  try { store?.setItem(KEY, JSON.stringify(paramsOf(c))); } catch { /* not kept */ }
}
