// What the driver sets for the page (src/game/prefs.ts): kept in a store under a key of its own, and read back as it
// was kept; where there is no store, or what is in it is not a setting, the page starts as it would on a first visit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PREFS, SHAKE_STEPS, loadPrefs, savePrefs, shakeName } from '../src/game/prefs.ts';
import type { Store } from '../src/game/best.ts';

const memory = (): Store & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return { kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
};

test('the shake is kept and read back at each step, under one key apart from the best times and the ghosts', () => {
  assert.deepEqual(SHAKE_STEPS, [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5]);
  assert.equal(DEFAULT_PREFS.shake, 1);
  for (const shake of SHAKE_STEPS) {
    const st = memory();
    savePrefs(st, { shake });
    assert.deepEqual(loadPrefs(st), { shake });
    assert.deepEqual([...st.kept.keys()], ['hairpin-theory/prefs']);
  }
  assert.deepEqual(SHAKE_STEPS.map(shakeName), ['Off', '25%', '50%', '75%', '100%', '125%', '150%']);
});

test('with no store, nothing kept, or what is kept not a step, the shake is as on a first visit; a store that refuses is let be', () => {
  assert.deepEqual(loadPrefs(null), DEFAULT_PREFS);
  assert.deepEqual(loadPrefs(memory()), DEFAULT_PREFS);
  for (const bad of ['{', 'null', '7', '[]', '{}', '{"shake":"1"}', '{"shake":0.3}', '{"shake":-1}', '{"shake":2}', '{"shake":null}']) {
    const st = memory(); st.setItem('hairpin-theory/prefs', bad);
    assert.deepEqual(loadPrefs(st), DEFAULT_PREFS, bad);
  }
  const refuses: Store = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
  assert.doesNotThrow(() => savePrefs(refuses, { shake: 0.5 }));
  assert.deepEqual(loadPrefs(refuses), DEFAULT_PREFS);
  assert.doesNotThrow(() => savePrefs(null, { shake: 0.5 }));
});
