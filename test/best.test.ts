// Best times: kept by course, world, car and setup, only when faster, and in memory when the store refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestKey, createBestTimes, type Store } from '../src/game/best.ts';
import type { RaceResult } from '../src/game/race.ts';

const result = (time: number, splits = [time / 3, time * 2 / 3]): RaceResult => ({ time, penalty: 0, splits, standings: [] });
const memoryStore = (): Store & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};

test('a best time is kept only when it is faster, with its splits, and the store keeps it for the next visit', () => {
  const store = memoryStore(), key = bestKey('north-cut', 'earth', 'rally-car', true);
  const a = createBestTimes(store);
  assert.equal(a.get(key), null);
  assert.equal(a.offer(key, result(300)), true);
  assert.equal(a.offer(key, result(301)), false, 'slower');
  assert.equal(a.offer(key, result(300)), false, 'as fast');
  assert.equal(a.offer(key, result(290, [95, 190])), true);
  assert.deepEqual(a.get(key), { time: 290, splits: [95, 190] });
  assert.deepEqual(createBestTimes(store).get(key), { time: 290, splits: [95, 190] }, 'the next visit has it');
});

test('a best time belongs to its course, world, car and setup', () => {
  const keys = [bestKey('north-cut', 'earth', 'rally-car', true), bestKey('crater-ring', 'earth', 'rally-car', true), bestKey('crater-ring', 'moon-dome', 'rally-car', true),
    bestKey('crater-ring', 'moon-dome', 'classic', true), bestKey('crater-ring', 'moon-dome', 'classic', false)];
  assert.equal(new Set(keys).size, keys.length);
  const b = createBestTimes(memoryStore());
  b.offer(keys[2]!, result(200));
  for (const k of keys) assert.equal(b.get(k)?.time ?? null, k === keys[2] ? 200 : null, k);
});

test('a store that refuses or holds nonsense does not stop the game: the best is kept in memory', () => {
  const key = bestKey('frost-line', 'mars', 'electric', true);
  const refusing: Store = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
  for (const store of [refusing, null]) {
    const b = createBestTimes(store);
    assert.equal(b.get(key), null);
    assert.equal(b.offer(key, result(250)), true);
    assert.equal(b.get(key)?.time, 250);
  }
  const junk = memoryStore();
  for (const v of ['{', '"x"', '{"time":-1,"splits":[]}', '{"time":10,"splits":["a"]}', '{"time":null,"splits":[]}']) {
    junk.map.set('hairpin-theory/best/v1/' + key, v);
    assert.equal(createBestTimes(junk).get(key), null, v);
  }
});

test('a best time says which aids it was set with: the faster run\'s, whatever the slower one had', () => {
  const store = new Map<string, string>(), a = createBestTimes({ getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } });
  const run = (time: number) => ({ time, penalty: 0, splits: [time / 2], standings: [] });
  assert.equal(a.offer('k', run(300), 'TC Off'), true); assert.equal(a.get('k')!.aids, 'TC Off');
  assert.equal(a.offer('k', run(310), 'Standard'), false); assert.equal(a.get('k')!.aids, 'TC Off', 'a slower run changes nothing');
  assert.equal(a.offer('k', run(290), 'Standard'), true); assert.equal(a.get('k')!.aids, 'Standard');
  // kept in the store, and read back by another visit; a time from before has none
  const b = createBestTimes({ getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } });
  assert.deepEqual(b.get('k'), { time: 290, splits: [145], aids: 'Standard' });
  assert.equal(a.offer('old', run(100)), true); assert.equal('aids' in a.get('old')!, false);
});
