// The wheels' marks (src/render/tracks.ts): counted against the distance driven, laid where the wheels were, as wide
// as a tyre, darker where the tread slides, none of rubber from a wheel that rolls or on a wet road, and gone when
// the car is put somewhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testStage } from '../src/game/proving.ts';
import { createRace, raceStep, type Race } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH } from '../src/sim/environment.ts';
import { RALLY_CAR } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { MARK, MAX_MARKS, RUT_DEEP, TRACK_HALF, TRACK_LIFT, TRACK_STEP, clearTracks, createTracks, layTracks, markOf, takeFresh } from '../src/render/tracks.ts';
import { LUNAR_SOIL } from '../src/sim/land.ts';

const drive = (race: Race, ticks: number, each: () => void, input = { steer: 0, throttle: 0.5, brake: 0, handbrake: false, analog: true }): void => {
  for (let i = 0; i < ticks; i++) { raceStep(race, race.phase === 'run' ? input : { ...input, throttle: 0 }, STEP); race.events.length = 0; each(); }
};
const start = (surface: 'gravel' | 'tarmac' | 'snow', aids = true): Race => {
  const race = createRace(generateStage(testStage('strip', surface)), RALLY_CAR, EARTH, { aids, auto: true });
  while (race.phase !== 'run') { raceStep(race, { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: true }, STEP); race.events.length = 0; }
  return race;
};

test('how dark a mark is: loose ground is marked by a wheel that rolls and more by one that slides; a hard road only by rubber, dry', () => {
  for (const kind of ['gravel', 'snow', 'deepsnow', 'grass']) {
    const roll = markOf(kind, false, 0, 1, false), slide = markOf(kind, false, 8, 1, false);
    assert.ok(roll > 0 && slide > roll * 2 && slide <= 0.6, `${kind}: ${roll}, ${slide}`);
    assert.equal(markOf(kind, false, 8, 1, true), slide, 'wet or dry');
  }
  assert.equal(markOf('gravel', false, 8, 1, false), MARK.gravel); assert.equal(markOf('gravel', false, 0, 1, false), MARK.gravel * MARK.rolling);
  assert.equal(markOf('tarmac', true, 0, 1, false), MARK.gravel * MARK.rolling, 'a soil is loose whatever its kind');
  assert.equal(markOf('tarmac', false, 0, 1, false), 0); assert.equal(markOf('tarmac', false, 1.5, 1, false), 0);
  assert.equal(markOf('tarmac', false, 8, 1, false), MARK.rubber); assert.equal(markOf('tarmac', false, 8, 0.5, false), MARK.rubber / 2);
  assert.equal(markOf('tarmac', false, 8, 1, true), 0, 'none in the wet');
  for (let v = 0; v < 10; v += 0.5) assert.ok(markOf('tarmac', false, v + 0.5, 1, false) >= markOf('tarmac', false, v, 1, false));
});

test('on gravel four wheels lay a quad each step of the way, where they were and a tyre wide', () => {
  const race = start('gravel'), t = createTracks(), from = race.car.pos[0], at = [...race.car.pos];
  let fresh = 0;
  assert.deepEqual(takeFresh(t), [[0, MAX_MARKS]], 'new: all of it is sent once');
  drive(race, 600, () => { layTracks(t, race.car, false); for (const [, n] of takeFresh(t)) fresh += n; });
  const gone = Math.hypot(race.car.pos[0] - at[0]!, race.car.pos[2] - at[2]!);
  assert.ok(gone > 50, `it drove ${gone} m`);
  // each wheel: a quad for each TRACK_STEP and what one frame overshoots it by; the first step of each lays none
  const most = 4 * gone / TRACK_STEP, v = race.car.speed * STEP;
  assert.ok(t.laid <= most && t.laid >= 4 * gone / (TRACK_STEP + v) - 8, `${t.laid} quads over ${gone} m (at most ${most})`);
  assert.equal(fresh, t.laid); assert.equal(t.next, t.laid);
  for (let k = 0; k < t.laid; k++) {
    const p = t.pos.subarray(k * 12, k * 12 + 12), s = t.shade.subarray(k * 4, k * 4 + 4);
    // its two ends are a tyre wide, and it is as long as the wheel went
    assert.ok(Math.abs(Math.hypot(p[0]! - p[3]!, p[1]! - p[4]!, p[2]! - p[5]!) - 2 * TRACK_HALF) < 1e-4);
    assert.ok(Math.abs(Math.hypot(p[6]! - p[9]!, p[7]! - p[10]!, p[8]! - p[11]!) - 2 * TRACK_HALF) < 1e-4);
    const long = Math.hypot(p[9]! - p[0]!, p[10]! - p[1]!, p[11]! - p[2]!);
    assert.ok(long >= TRACK_STEP - 1e-3 && long < TRACK_STEP + 2, `quad ${k} is ${long} m long`);
    assert.ok(s[0]! >= MARK.gravel * MARK.rolling - 1e-6 && s[3]! <= MARK.gravel + 1e-6 && s[0] === s[1] && s[2] === s[3]);
  }
  // the last quads end under the wheels
  const ends = [...Array(4).keys()].map(i => Math.min(...race.car.wheel.map(w => Math.hypot(t.pos[(t.laid - 1 - i) * 12 + 6]! - w.cpx, t.pos[(t.laid - 1 - i) * 12 + 8]! - w.cpz))));
  assert.ok(Math.max(...ends) < TRACK_STEP + v + TRACK_HALF * 2, `${ends}`);
  assert.ok(from !== race.car.pos[0] || at[2] !== race.car.pos[2]);
  // put somewhere else, the marks go
  race.car.pos[0] += 50; layTracks(t, race.car, false);
  assert.equal(t.laid, 0); assert.ok(t.shade.every(x => x === 0)); assert.deepEqual(takeFresh(t), [[0, MAX_MARKS]]);
});

test('on dry tarmac a wheel that rolls leaves nothing; locked wheels leave rubber, and none in the wet', () => {
  const marks = (wet: boolean): { rolling: number; braking: number; darkest: number } => {
    const race = start('tarmac', false), t = createTracks();
    drive(race, 420, () => layTracks(t, race.car, wet));
    const rolling = t.laid;
    // the brake and the handbrake held, with no anti-lock: the wheels slide
    drive(race, 120, () => layTracks(t, race.car, wet), { steer: 0, throttle: 0, brake: 1, handbrake: true, analog: true });
    return { rolling, braking: t.laid - rolling, darkest: Math.max(...t.shade) };
  };
  const dry = marks(false), wet = marks(true);
  assert.ok(dry.rolling < 40, `${dry.rolling} quads from the launch alone`);
  assert.ok(dry.braking > 40 && dry.darkest > 0.6 * MARK.rubber && dry.darkest <= Math.fround(MARK.rubber), `${dry.braking} quads of rubber, the darkest ${dry.darkest}`);
  assert.equal(wet.rolling + wet.braking, 0);
});

test('the ring keeps the last quads and says which were written, across its end', () => {
  const t = createTracks(); takeFresh(t);
  t.next = MAX_MARKS - 2; t.first = MAX_MARKS - 2; t.fresh = 5;
  assert.deepEqual(takeFresh(t), [[MAX_MARKS - 2, 2], [0, 3]]); assert.deepEqual(takeFresh(t), []);
  t.first = 7; t.fresh = 3; assert.deepEqual(takeFresh(t), [[7, 3]]);
  t.fresh = MAX_MARKS; assert.deepEqual(takeFresh(t), [[0, MAX_MARKS]]);
  clearTracks(t); assert.deepEqual(takeFresh(t), [[0, MAX_MARKS]]);
});

test('on a soil and in deep snow a wheel leaves a rut: its mark as dark as the rut is deep, laid over the rut at the ground\'s top', () => {
  // the mark, written out again: at least MARK.rut times the depth over RUT_DEEP, all of it from RUT_DEEP down
  const roll = MARK.gravel * MARK.rolling, snow = MARK.snow * MARK.rolling;
  for (const rut of [0, 0.01, 0.03, RUT_DEEP, 0.15, 0.22]) {
    assert.equal(markOf('gravel', true, 0, 1, false, rut), Math.max(roll, MARK.rut * Math.min(1, rut / RUT_DEEP)), `${rut} m`);
    assert.equal(markOf('deepsnow', false, 0, 1, false, rut), Math.max(snow, MARK.rut * Math.min(1, rut / RUT_DEEP)), `${rut} m of snow`);
  }
  assert.equal(markOf('gravel', false, 0, 1, false, 0), roll, 'no rut, no more than a rolling mark');
  assert.equal(markOf('gravel', true, 8, 1, false, 0.03), Math.max(MARK.gravel, MARK.rut / 2), 'a slide marks it as before');
  // a car whose wheels have sunk 4 cm into the Moon's soil, moved along by hand: each quad's far end is the contact
  // point moved up the car's axis by the mark's lift and the rut's depth
  const race = start('gravel'), car = race.car, t = createTracks(), sink = 0.04;
  car.ground = car.ground.map(z => z && { ...z, soil: LUNAR_SOIL }) as typeof car.ground;
  for (const w of car.wheel) { w.contact = true; w.sink = sink; w.slipX = 0; w.slipY = 0; }
  for (let k = 0; k < 3; k++) {
    for (const w of car.wheel) { w.cpx += car.fwd[0] * 0.5; w.cpy += car.fwd[1] * 0.5; w.cpz += car.fwd[2] * 0.5; }
    car.pos[0] += car.fwd[0] * 0.5; car.pos[1] += car.fwd[1] * 0.5; car.pos[2] += car.fwd[2] * 0.5;
    layTracks(t, car, false);
  }
  assert.equal(t.laid, 4);
  car.wheel.forEach((w, i) => {
    const p = t.pos.subarray(i * 12, i * 12 + 12), mid = [(p[6]! + p[9]!) / 2, (p[7]! + p[10]!) / 2, (p[8]! + p[11]!) / 2];
    const up = (mid[0]! - w.cpx) * car.up[0] + (mid[1]! - w.cpy) * car.up[1] + (mid[2]! - w.cpz) * car.up[2];
    assert.ok(Math.abs(up - (TRACK_LIFT + sink)) < 1e-5, `wheel ${i}: ${up} m up`);
    assert.ok(Math.abs(t.shade[i * 4 + 2]! - MARK.rut * sink / RUT_DEEP) < 1e-6, `${t.shade[i * 4 + 2]}`);
  });
});
