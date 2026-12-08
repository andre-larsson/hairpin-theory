// The ghost: the best run's car at each moment of the race's clock, made from a record, kept as text in a store
// within a budget, and shown only beside the best time it belongs to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEST_VERSION, type Store } from '../src/game/best.ts';
import { GHOST_HZ, createGhosts, decodeGhost, encodeGhost, ghostAt, ghostClock, ghostOf, type Ghost } from '../src/game/ghost.ts';
import { RESET_PENALTY, RUN_OFF, createRace, raceReset, raceStep, raceTime, type Race } from '../src/game/race.ts';
import { createRecording, record, type Recording } from '../src/game/replay.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH } from '../src/sim/environment.ts';
import type { Input } from '../src/sim/physics.ts';
import { DOME_STAGES, type Stage } from '../src/sim/stage.ts';
import type { Quat, Vec3 } from '../src/sim/util.ts';
import { CLASSIC } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot } from './support.ts';

const IDLE: Input = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
let yard: Stage | undefined;
const stage = (): Stage => yard ??= generateStage(DOME_STAGES.find(d => d.id === 'basalt-yard')!);

/** A race by the autopilot with its record, and where the car was at each tick with the ghost's clock then. */
function drive(resetAt = -1, most = 40000): { race: Race; rec: Recording; path: { clock: number; pos: Vec3 }[] } {
  const race = createRace(stage(), CLASSIC, EARTH, { aids: true, auto: true }), rec = createRecording(race.car), driver = autopilot(0.9), path: { clock: number; pos: Vec3 }[] = [];
  for (let tick = 0; race.phase !== 'done' && tick < most; tick++) {
    if (tick === resetAt) raceReset(race);
    raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP);
    record(rec, race); race.events.length = 0;
    if (race.phase !== 'countdown') path.push({ clock: ghostClock(race), pos: [...race.car.pos] as Vec3 });
  }
  return { race, rec, path };
}
let whole: ReturnType<typeof drive> | undefined;
const run = (): ReturnType<typeof drive> => whole ??= drive();
const far = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const place = (): { pos: Vec3; q: Quat } => ({ pos: [0, 0, 0], q: [0, 0, 0, 1] });

test('a ghost is where the car was at each moment of the race\'s clock', () => {
  const { race, rec, path } = run(), g = ghostOf(rec)!, at = place();
  assert.equal(g.time, race.result!.time, 'the result\'s own number');
  assert.equal(g.n, Math.floor((race.result!.time + (rec.ticks - 1 - rec.finishTick) * STEP) * GHOST_HZ + 1e-3) + 1, 'a place for each tenth of a second, to the result');
  assert.deepEqual(g.cuts, []);
  assert.ok(path.at(-1)!.clock > race.result!.time + RUN_OFF - 0.05, 'the clock goes on past the line');
  let worst = 0, between = 0;
  for (const p of path) {
    if (p.clock > (g.n - 1) / GHOST_HZ) { assert.equal(ghostAt(g, p.clock, at), false, 'past its last place it is gone'); continue; }
    assert.ok(ghostAt(g, p.clock, at), `at ${p.clock} s`);
    const d = far(at.pos, p.pos), kept = Math.abs(p.clock * GHOST_HZ - Math.round(p.clock * GHOST_HZ)) < 0.02;
    if (kept) worst = Math.max(worst, d); else between = Math.max(between, d);
    assert.ok(Math.abs(Math.hypot(...at.q) - 1) < 1e-6);
  }
  assert.ok(worst < 0.05, `at the moments it keeps, within 5 cm: ${worst}`);
  assert.ok(between < 0.05, `between them, within 5 cm: ${between}`);
  // before GO it stands where it was at GO, and after its run it is gone
  assert.ok(ghostAt(g, 0, at)); assert.ok(far(at.pos, path[0]!.pos) < 0.02);
  assert.equal(ghostAt(g, (g.n - 1) / GHOST_HZ + 1e-3, at), false);
  assert.equal(ghostAt(g, 1e6, at), false);
});

test('the ghost goes by the clock of the race that is driven', () => {
  const race = createRace(stage(), CLASSIC, EARTH, { aids: true, auto: true }), driver = autopilot(0.9);
  assert.equal(ghostClock(race), 0);
  while (race.phase === 'countdown') { raceStep(race, IDLE, STEP); if (race.phase === 'countdown') assert.equal(ghostClock(race), 0); }
  for (let i = 0; i < 300; i++) raceStep(race, driver(race), STEP);
  assert.equal(ghostClock(race), raceTime(race));
  raceReset(race);
  assert.equal(ghostClock(race), race.time + RESET_PENALTY, 'a driver who is put back sees the ghost go on by the penalty');
});

test('a ghost that was put back on the road stands still through its penalty, and is then where it was put', () => {
  const resetAt = 283 + 900, { rec, path } = drive(resetAt), g = ghostOf(rec)!, at = place();
  const i = path.findIndex((p, k) => k > 0 && p.clock - path[k - 1]!.clock > 1), before = path[i - 1]!, after = path[i]!;
  assert.ok(Math.abs(after.clock - before.clock - RESET_PENALTY - STEP) < 1e-9 && far(before.pos, after.pos) > 0.5);
  assert.equal(g.cuts.length, 1);
  assert.equal(g.cuts[0], Math.ceil(after.clock * GHOST_HZ - 1e-9), 'the first place it keeps after the penalty');
  for (const t of [before.clock + 0.2, before.clock + 2.5, after.clock - 0.15]) {
    assert.ok(ghostAt(g, t, at));
    assert.ok(far(at.pos, before.pos) < 0.05, `${t - before.clock} s into the penalty it stands where it stopped: ${far(at.pos, before.pos)} m off`);
  }
  // nothing joins the two places: just before the first place it keeps after the penalty, it is still at the old one
  assert.ok(ghostAt(g, g.cuts[0]! / GHOST_HZ - 0.01, at)); assert.ok(far(at.pos, before.pos) < 0.05);
  assert.ok(ghostAt(g, g.cuts[0]! / GHOST_HZ, at));
  const then = path.find(p => p.clock >= g.cuts[0]! / GHOST_HZ - 1e-9)!;
  assert.ok(far(at.pos, then.pos) < 0.05, 'and then where the car was put, and on from there');
});

test('a run with no finish has no ghost', () => {
  const { rec } = drive(-1, 2000);
  assert.equal(ghostOf(rec), null);
  assert.equal(ghostOf(createRecording(run().race.car)), null);
});

test('a ghost goes to text and back as it is, in characters that any store keeps', () => {
  const { rec } = run(), g = ghostOf(rec)!, text = encodeGhost({ ...g, cuts: [3, 40] }), back = decodeGhost(text)!;
  assert.equal(back.time, g.time); assert.equal(back.n, g.n); assert.deepEqual(back.cuts, [3, 40]);
  assert.deepEqual(back.pos, g.pos); assert.deepEqual(back.q, g.q);
  const places = (JSON.parse(text) as { places: string }).places;
  assert.equal(places.length, Math.ceil(g.n * 20 * 8 / 15), 'fifteen bits to a character');
  for (let i = 0; i < places.length; i++) { const c = places.charCodeAt(i); assert.ok(c >= 0x20 && c < 0xd800, 'no control character and no half of a pair'); }
  assert.ok(text.length < g.n * 12, `${text.length} characters for ${g.n} places`);
  // every count of bytes packs and unpacks
  for (let n = 1; n <= 16; n++) {
    const small: Ghost = { time: 1.5, n, pos: Float32Array.from({ length: n * 3 }, (_, i) => i * 1000.25 - 7), q: Int16Array.from({ length: n * 4 }, (_, i) => (i * 7919) % 65536 - 32768), cuts: [] };
    assert.deepEqual(decodeGhost(encodeGhost(small)), small, `${n} places`);
  }
});

test('what is not a ghost is not read as one', () => {
  const { rec } = run(), o = JSON.parse(encodeGhost(ghostOf(rec)!)) as { time: number; n: number; cuts: number[]; places: string };
  const bad: unknown[] = [null, 'x', {}, { ...o, n: o.n + 1 }, { ...o, n: 0 }, { ...o, time: 0 }, { ...o, time: 'fast' }, { ...o, cuts: 'none' }, { ...o, cuts: [0.5] },
    { ...o, places: o.places.slice(1) }, { ...o, places: '\u0001' + o.places.slice(1) }, { ...o, places: '\ud800' + o.places.slice(1) }, { ...o, places: 7 }];
  for (const b of bad) assert.equal(decodeGhost(JSON.stringify(b)), null, JSON.stringify(b).slice(0, 60));
  assert.equal(decodeGhost('{'), null); assert.equal(decodeGhost(null), null);
  // a place that is no number: 0x7fc00000 is a float's NaN
  const nan: Ghost = { time: 2, n: 1, pos: new Float32Array([NaN, 0, 0]), q: new Int16Array([0, 0, 0, 32767]), cuts: [] };
  assert.equal(decodeGhost(encodeGhost(nan)), null);
});

const memoryStore = (): Store & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: k => { map.delete(k); } };
};
const small = (time: number, n = 4): Ghost => ({ time, n, pos: Float32Array.from({ length: n * 3 }, (_, i) => i + time), q: Int16Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? 32767 : 0), cuts: [] });
const NAME = `hairpin-theory/ghost/${BEST_VERSION}/`, LIST = 'hairpin-theory/ghost/list';

test('a ghost is kept with its best time, and shown beside that time alone', () => {
  const store = memoryStore(), a = createGhosts(store);
  assert.equal(a.get('north-cut/earth/classic/own', 300), null);
  a.put('north-cut/earth/classic/own', small(300));
  assert.deepEqual(a.get('north-cut/earth/classic/own', 300), small(300));
  assert.equal(a.get('north-cut/earth/classic/own', 299.98), null, 'another time than the ghost\'s');
  assert.equal(a.get('north-cut/moon/classic/own', 300), null, 'another key');
  assert.deepEqual(createGhosts(store).get('north-cut/earth/classic/own', 300), small(300), 'the next visit has it');
  a.put('north-cut/earth/classic/own', small(290));
  assert.equal(createGhosts(store).get('north-cut/earth/classic/own', 300), null);
  assert.deepEqual(createGhosts(store).get('north-cut/earth/classic/own', 290), small(290));
  assert.equal((JSON.parse(store.map.get(LIST)!) as unknown[]).length, 1, 'one ghost for a key');
});

test('past the budget the oldest ghosts go', () => {
  const store = memoryStore(), one = encodeGhost(small(100, 50)).length, g = createGhosts(store, one * 3 + 10);
  for (const k of ['a', 'b', 'c']) g.put(k, small(100, 50));
  assert.deepEqual([...store.map.keys()].sort(), [LIST, NAME + 'a', NAME + 'b', NAME + 'c'].sort());
  g.put('d', small(100, 50));
  assert.deepEqual([...store.map.keys()].sort(), [LIST, NAME + 'b', NAME + 'c', NAME + 'd'].sort(), 'the oldest went');
  g.put('b', small(90, 50));      // a new best for b makes it the newest
  g.put('e', small(100, 50));
  assert.deepEqual([...store.map.keys()].sort(), [LIST, NAME + 'b', NAME + 'd', NAME + 'e'].sort());
  const next = createGhosts(store, one * 3 + 10);
  assert.equal(next.get('c', 100), null); assert.deepEqual(next.get('b', 90), small(90, 50));
  // one that is larger than the whole budget is kept in memory only, and takes nothing out of the store
  const before = [...store.map.keys()].sort();
  g.put('huge', small(100, 400));
  assert.deepEqual([...store.map.keys()].sort(), before, 'what was kept is still kept');
  assert.deepEqual(next.get('b', 90), small(90, 50)); assert.deepEqual(createGhosts(store, one * 3 + 10).get('d', 100), small(100, 50));
  assert.deepEqual(g.get('huge', 100), small(100, 400));
  // a larger ghost of a course that has one in the store takes that one out: it is another run's
  g.put('d', small(80, 400));
  assert.equal(store.map.has(NAME + 'd'), false); assert.equal(createGhosts(store, one * 3 + 10).get('d', 100), null);
  // memory keeps the ghosts of the last eight courses of a visit
  const m = createGhosts(null);
  for (let i = 0; i < 10; i++) m.put('k' + i, small(10 + i));
  assert.equal(m.get('k0', 10), null); assert.equal(m.get('k1', 11), null); assert.deepEqual(m.get('k2', 12), small(12)); assert.deepEqual(m.get('k9', 19), small(19));
});

test('a store that refuses does not stop the game, and leaves no ghost of an older run beside a new best', () => {
  for (const store of [null, { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } } as Store]) {
    const g = createGhosts(store);
    g.put('k', small(250));
    assert.deepEqual(g.get('k', 250), small(250), 'kept in memory');
  }
  // a store that takes the first ghost and is then full: the new best's ghost is not kept, and the old one is taken out
  const store = memoryStore(), take = store.setItem.bind(store);
  createGhosts(store).put('k', small(300));
  store.setItem = (k, v) => { if (k.startsWith(NAME)) throw new Error('full'); take(k, v); };
  const g = createGhosts(store);
  g.put('k', small(290));
  assert.equal(store.map.has(NAME + 'k'), false, 'the older run\'s ghost is gone from the store');
  assert.deepEqual(g.get('k', 290), small(290), 'this visit has the new one');
  assert.equal(createGhosts(store).get('k', 290), null); assert.equal(createGhosts(store).get('k', 300), null);
  // a store that is full until something goes: the oldest go until it takes the new one
  const tight = memoryStore(), put = tight.setItem.bind(tight);
  const t = createGhosts(tight);
  t.put('a', small(1)); t.put('b', small(2));
  tight.setItem = (k, v) => { if (k.startsWith(NAME) && [...tight.map.keys()].filter(x => x.startsWith(NAME) && x !== k).length > 1) throw new Error('full'); put(k, v); };
  t.put('c', small(3)); t.put('d', small(4));
  assert.deepEqual([...tight.map.keys()].filter(x => x.startsWith(NAME)).sort(), [NAME + 'c', NAME + 'd']);
});

test('the ghosts of best times that no longer count are freed, and a store that cannot take things out is emptied of them', () => {
  const store = memoryStore(), old = 'hairpin-theory/ghost/v0/north-cut';
  store.map.set(old, 'x'.repeat(1000)); store.map.set(LIST, JSON.stringify([{ key: old, chars: 1000 }, 'junk', { key: 7 }]));
  const g = createGhosts(store);
  assert.equal(store.map.has(old), false);
  g.put('k', small(5));
  assert.deepEqual(JSON.parse(store.map.get(LIST)!), [{ key: NAME + 'k', chars: encodeGhost(small(5)).length }]);
  const map = new Map<string, string>(), plain: Store = { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
  const p = createGhosts(plain, encodeGhost(small(1)).length + 5);
  p.put('a', small(1)); p.put('b', small(1));
  assert.equal(map.get(NAME + 'a'), ''); assert.equal(createGhosts(plain).get('a', 1), null); assert.deepEqual(createGhosts(plain).get('b', 1), small(1));
  map.set(LIST, '{not a list'); assert.deepEqual(createGhosts(plain).get('b', 1), small(1));
});
