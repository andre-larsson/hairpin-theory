// What the driver sets for the page (src/game/prefs.ts): kept in a store under a key of its own, and read back as it
// was kept; where there is no store, or what is in it is not a setting, the page starts as it would on a first visit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PREFS, FOV_STEPS, SHAKE_STEPS, fovName, loadPrefs, savePrefs, shakeName, type Prefs } from '../src/game/prefs.ts';
import type { Store } from '../src/game/best.ts';

const memory = (): Store & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return { kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
};
const holding = (text: string): Store => { const st = memory(); st.setItem('hairpin-theory/prefs', text); return st; };

test('the field of view and the shake are kept and read back at each step, under one key apart from the best times and the ghosts', () => {
  assert.deepEqual(FOV_STEPS, [-20, -15, -10, -5, 0, 5, 10, 15, 20]);
  assert.deepEqual(SHAKE_STEPS, [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5]);
  assert.deepEqual(DEFAULT_PREFS, { fov: 0, shake: 1 });
  const every: Prefs[] = FOV_STEPS.flatMap(fov => SHAKE_STEPS.map(shake => ({ fov, shake })));
  for (const p of every) {
    const st = memory();
    savePrefs(st, p);
    assert.deepEqual(loadPrefs(st), p);
    assert.deepEqual([...st.kept.keys()], ['hairpin-theory/prefs']);
  }
  assert.deepEqual(FOV_STEPS.map(fovName), ['−20°', '−15°', '−10°', '−5°', 'Standard', '+5°', '+10°', '+15°', '+20°']);
  assert.deepEqual(SHAKE_STEPS.map(shakeName), ['Off', '25%', '50%', '75%', '100%', '125%', '150%']);
});

test('with no store, nothing kept, or what is kept not a step, each setting is as on a first visit; a store that refuses is let be', () => {
  assert.deepEqual(loadPrefs(null), DEFAULT_PREFS);
  assert.deepEqual(loadPrefs(memory()), DEFAULT_PREFS);
  for (const bad of ['{', 'null', '7', '[]', '{}', '{"shake":"1"}', '{"shake":0.3}', '{"shake":-1}', '{"shake":2}', '{"shake":null}',
    '{"fov":"5"}', '{"fov":3}', '{"fov":-25}', '{"fov":25}', '{"fov":null}', '{"fov":0.25,"shake":5}']) {
    assert.deepEqual(loadPrefs(holding(bad)), DEFAULT_PREFS, bad);
  }
  // one that is a step is kept beside one that is not, or is not there: as a visit before the field of view kept it
  assert.deepEqual(loadPrefs(holding('{"shake":0.75}')), { fov: 0, shake: 0.75 });
  assert.deepEqual(loadPrefs(holding('{"fov":-10}')), { fov: -10, shake: 1 });
  assert.deepEqual(loadPrefs(holding('{"fov":15,"shake":0.3}')), { fov: 15, shake: 1 });
  assert.deepEqual(loadPrefs(holding('{"fov":7,"shake":0.5}')), { fov: 0, shake: 0.5 });
  const refuses: Store = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
  assert.doesNotThrow(() => savePrefs(refuses, { fov: 5, shake: 0.5 }));
  assert.deepEqual(loadPrefs(refuses), DEFAULT_PREFS);
  assert.doesNotThrow(() => savePrefs(null, { fov: 5, shake: 0.5 }));
});
