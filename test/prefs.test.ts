// What the driver sets for the page (src/game/prefs.ts): kept in a store under a key of its own, and read back as it
// was kept; where there is no store, or what is in it is not a setting, the page starts as it would on a first visit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALL_STEPS, DEFAULT_PREFS, DUCK_STEPS, FOV_STEPS, LEVEL_STEPS, RUMBLE_STEPS, SHAKE_STEPS, callsName, fovName, loadPrefs, savePrefs, shakeName, type Prefs } from '../src/game/prefs.ts';
import type { Store } from '../src/game/best.ts';

const memory = (): Store & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return { kept, getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
};
const holding = (text: string): Store => { const st = memory(); st.setItem('hairpin-theory/prefs', text); return st; };

test('the field of view and the shake are kept and read back at each step, under one key apart from the best times and the ghosts', () => {
  // every whole degree from −20 to 20, in order, so the steps of 5° kept before 2026-12-11 are among them
  assert.equal(FOV_STEPS.length, 41); assert.equal(FOV_STEPS[0], -20);
  FOV_STEPS.forEach((x, i) => { if (i) assert.equal(x - FOV_STEPS[i - 1]!, 1); });
  for (const old of [-20, -15, -10, -5, 0, 5, 10, 15, 20]) assert.ok(FOV_STEPS.includes(old), `${old}°`);
  assert.deepEqual(SHAKE_STEPS, [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5]);
  assert.deepEqual(DEFAULT_PREFS, { fov: 0, shake: 1, adapt: 3, rumble: 1, abs: 2, tc: 2, steer: 2, damage: 0, voice: 1, sounds: 1, duck: 0.5, calls: 0, guide: 1 });
  // the driving school's guide on the road (since 2026-12-21): kept off, read back off; a store from before has it on
  for (const guide of [0, 1]) { const st = memory(); savePrefs(st, { ...DEFAULT_PREFS, guide }); assert.equal(loadPrefs(st).guide, guide); }
  { const st = memory(); st.setItem('hairpin-theory/prefs', JSON.stringify({ fov: 3, v: 3 })); assert.equal(loadPrefs(st).guide, 1); assert.equal(loadPrefs(st).fov, 3); }
  assert.deepEqual(RUMBLE_STEPS, [0, 0.25, 0.5, 0.75, 1]);
  const every: Prefs[] = FOV_STEPS.flatMap(fov => SHAKE_STEPS.flatMap(shake => RUMBLE_STEPS.map(rumble => ({ ...DEFAULT_PREFS, fov, shake, rumble }))));
  for (const p of every) {
    const st = memory();
    savePrefs(st, p);
    assert.deepEqual(loadPrefs(st), p);
    assert.deepEqual([...st.kept.keys()], ['hairpin-theory/prefs']);
  }
  // said as the chase camera's at rest: from 40° to 80°, both of them more than none
  assert.deepEqual([-20, -15, -1, 0, 1, 7, 20].map(fovName), ['40°', '45°', '59°', '60°', '61°', '67°', '80°']);
  assert.deepEqual(SHAKE_STEPS.map(shakeName), ['Off', '25%', '50%', '75%', '100%', '125%', '150%']);
});

test('with no store, nothing kept, or what is kept not a step, each setting is as on a first visit; a store that refuses is let be', () => {
  assert.deepEqual(loadPrefs(null), DEFAULT_PREFS);
  assert.deepEqual(loadPrefs(memory()), DEFAULT_PREFS);
  for (const bad of ['{', 'null', '7', '[]', '{}', '{"shake":"1"}', '{"shake":0.3}', '{"shake":-1}', '{"shake":2}', '{"shake":null}',
    '{"fov":"5"}', '{"fov":2.5}', '{"fov":-21}', '{"fov":21}', '{"fov":-25}', '{"fov":25}', '{"fov":null}', '{"fov":0.25,"shake":5}', '{"rumble":0.3}', '{"rumble":1.25}', '{"rumble":"1"}']) {
    assert.deepEqual(loadPrefs(holding(bad)), DEFAULT_PREFS, bad);
  }
  // one that is a step is kept beside one that is not, or is not there: as a visit before the field of view kept it
  assert.deepEqual(loadPrefs(holding('{"shake":0.75}')), { ...DEFAULT_PREFS, fov: 0, shake: 0.75, rumble: 1 });
  assert.deepEqual(loadPrefs(holding('{"fov":-10}')), { ...DEFAULT_PREFS, fov: -10, shake: 1, rumble: 1 });
  assert.deepEqual(loadPrefs(holding('{"fov":15,"shake":0.3}')), { ...DEFAULT_PREFS, fov: 15, shake: 1, rumble: 1 });
  assert.deepEqual(loadPrefs(holding('{"fov":7.5,"shake":0.5}')), { ...DEFAULT_PREFS, fov: 0, shake: 0.5, rumble: 1 });
  assert.deepEqual(loadPrefs(holding('{"fov":7,"shake":0.5}')), { ...DEFAULT_PREFS, fov: 7, shake: 0.5, rumble: 1 });
  // the rumble on its own, as a store from before it was kept has none
  assert.deepEqual(loadPrefs(holding('{"fov":7,"shake":0.5,"rumble":0.25}')), { ...DEFAULT_PREFS, fov: 7, shake: 0.5, rumble: 0.25 });
  assert.deepEqual(loadPrefs(holding('{"rumble":0}')), { ...DEFAULT_PREFS, fov: 0, shake: 1, rumble: 0 });
  // each aid at its level, on its own; a level that is none of them is Standard
  for (const k of ['abs', 'tc', 'steer'] as const) for (const x of [0, 1, 2, 3]) assert.deepEqual(loadPrefs(holding(JSON.stringify({ [k]: x }))), { ...DEFAULT_PREFS, [k]: x });
  // the anti-lag was kept here until 2026-12-14 and is the setup's now (AP of docs/PLAN.md): a kept one is not read,
  // whatever its version, and the rest are read as they were
  assert.ok(!('antilag' in DEFAULT_PREFS));
  for (const old of ['{"antilag":0}', '{"antilag":1}', '{"fov":10,"antilag":0,"v":1}', '{"antilag":0,"v":2}']) assert.ok(!('antilag' in loadPrefs(holding(old))), old);
  assert.deepEqual(loadPrefs(holding('{"fov":10,"tc":0,"antilag":0,"v":2}')), { ...DEFAULT_PREFS, fov: 10, tc: 0 });
  { const st = memory(); savePrefs(st, DEFAULT_PREFS); assert.equal(JSON.parse(st.kept.get('hairpin-theory/prefs')!).v, 3); assert.ok(!('antilag' in JSON.parse(st.kept.get('hairpin-theory/prefs')!))); }
  // the eye's adaptation starts as Over time since 2026-12-15: a None kept before was kept with any other setting and
  // is not read, one chosen since is, and so is any other step whenever it was kept
  for (const old of ['{"adapt":0}', '{"adapt":0,"v":2}']) assert.equal(loadPrefs(holding(old)).adapt, 3, old);
  for (const x of [1, 2]) assert.equal(loadPrefs(holding(`{"adapt":${x},"v":2}`)).adapt, x);
  for (const adapt of [0, 1, 2, 3]) { const st = memory(); savePrefs(st, { ...DEFAULT_PREFS, adapt }); assert.equal(loadPrefs(st).adapt, adapt); }
  for (const bad of ['{"abs":4}', '{"tc":-1}', '{"steer":1.5}', '{"abs":"0"}', '{"damage":2}', '{"damage":true}']) assert.deepEqual(loadPrefs(holding(bad)), DEFAULT_PREFS, bad);
  // the damage (AY of docs/PLAN.md): Realistic as the page starts, Gentle kept and read back; a store from before has none
  assert.equal(loadPrefs(holding('{"damage":1}')).damage, 1); assert.equal(loadPrefs(holding('{"fov":10}')).damage, 0);
  // the sound's levels and the calls, each at its step on its own; a store from before they were kept has none
  for (const [k, steps] of [['voice', LEVEL_STEPS], ['sounds', LEVEL_STEPS], ['duck', DUCK_STEPS], ['calls', CALL_STEPS]] as const) {
    for (const x of steps) {
      const st = memory(); savePrefs(st, { ...DEFAULT_PREFS, [k]: x });
      assert.deepEqual(loadPrefs(st), { ...DEFAULT_PREFS, [k]: x }, `${k} ${x}`);
    }
  }
  for (const bad of ['{"voice":0.3}', '{"sounds":2}', '{"duck":1}', '{"duck":"0.5"}', '{"calls":2}', '{"calls":0.5}']) assert.deepEqual(loadPrefs(holding(bad)), DEFAULT_PREFS, bad);
  assert.deepEqual(CALL_STEPS.map(callsName), ['Late', 'Normal', 'Early']);
  const refuses: Store = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
  assert.doesNotThrow(() => savePrefs(refuses, { ...DEFAULT_PREFS, fov: 5, shake: 0.5, rumble: 1 }));
  assert.deepEqual(loadPrefs(refuses), DEFAULT_PREFS);
  assert.doesNotThrow(() => savePrefs(null, { ...DEFAULT_PREFS, fov: 5, shake: 0.5, rumble: 1 }));
});
