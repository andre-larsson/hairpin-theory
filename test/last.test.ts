// The last drive, kept between visits: what is kept is read back as the same choice, a first visit has none, and a
// store that holds something else gives none.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRST_CHOICE, sameChoice, type Choice } from '../src/game/choice.ts';
import { loadLast, saveLast } from '../src/game/last.ts';
import { RALLIES } from '../src/game/rally.ts';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };

test('the last drive is read back as it was kept; a first visit, and a store with something else, have none', () => {
  assert.equal(loadLast(null), null); assert.equal(loadLast(store()), null);
  const choices: Choice[] = [
    FIRST_CHOICE, { ...FIRST_CHOICE, short: true }, { ...FIRST_CHOICE, world: 'moon', car: 'electric', stage: 3, wing: 0.5, springs: 1 },
    { ...FIRST_CHOICE, rally: RALLIES[0]!.id }, { ...FIRST_CHOICE, track: 'tarmac', km: 4, gravity: 5, air: 2, mass: 1.2 }, { ...FIRST_CHOICE, test: 'jumps', ground: 'gravel', weather: 'rain', hour: 'night' },
  ];
  for (const c of choices) {
    const s = store(); saveLast(s, c);
    const back = loadLast(s);
    assert.ok(back && sameChoice(back, c), JSON.stringify(c));
    assert.equal(s.m.size, 1); assert.ok([...s.m.keys()][0]!.startsWith('hairpin-theory/'));
  }
  // the last kept is the one read
  const s = store(); saveLast(s, choices[2]!); saveLast(s, choices[3]!);
  assert.ok(sameChoice(loadLast(s)!, choices[3]!));
  // what is not a kept choice gives none, and a store that refuses is not an error
  for (const text of ['', '{', '{"stage":1}', '"x"', '7']) { const t = store(); t.m.set('hairpin-theory/last', text); assert.equal(loadLast(t), null, text); }
  assert.doesNotThrow(() => saveLast({ getItem: () => null, setItem: () => { throw new Error('full'); } }, FIRST_CHOICE));
  assert.equal(loadLast({ getItem: () => { throw new Error('private'); }, setItem: () => {} }), null);
});
