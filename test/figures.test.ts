// The lab's figures (src/game/figures.ts): each way the car was, in words, with the best of what was measured of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE } from '../src/game/choice.ts';
import { LAB_ROWS, configOf, labTable, logFigure, type LabRow } from '../src/game/figures.ts';

const LAB = { ...FIRST_CHOICE, practice: true, test: 'strip' as const };

test('a way the car is, in words: the car, the world, what of the setup is not stock, and what of the physics is off', () => {
  assert.equal(configOf(LAB), 'Four-wheel drive · Earth');
  assert.equal(configOf({ ...LAB, car: 'classic', gearing: -1, wing: 1 }), 'Rear-wheel drive · Earth · gearing longer, aero kit high');
  assert.equal(configOf({ ...LAB, car: 'electric', world: 'mars', brakes: 1 }).replace(/\d+%/, 'N%'), 'Electric · Mars · front brakes N%');
  assert.equal(configOf({ ...LAB, wing: -1, lab: 'damage.air' }), 'Four-wheel drive · Earth · aero kit off · no damage, no aerodynamics');
  // a car that does not run there is named as the one that does
  assert.equal(configOf({ ...LAB, world: 'moon' }), 'Electric · Moon');
});

test('the log keeps the best of each figure for each way, the way last measured first, and no more than its rows', () => {
  let log = logFigure([], 'A', { type: 'sprint', to: 100, time: 5.2 });
  log = logFigure(log, 'A', { type: 'sprint', to: 100, time: 5.6 });
  log = logFigure(log, 'A', { type: 'sprint', to: 200, time: 20 });
  assert.deepEqual(log, [{ config: 'A', sprint100: 5.2 }], 'the slower time and the 200 are not kept');
  log = logFigure(log, 'B', { type: 'stop', from: 100, distance: 40.2, time: 2.9 });
  log = logFigure(log, 'B', { type: 'stop', from: 100, distance: 39.1, time: 2.8 });
  log = logFigure(log, 'B', { type: 'jump', distance: 12, air: 0.6 });
  log = logFigure(log, 'B', { type: 'jump', distance: 9, air: 0.5 });
  log = logFigure(log, 'B', { type: 'distance', metres: 400, time: 14.1, speed: 40 });
  log = logFigure(log, 'B', { type: 'distance', metres: 402.336, time: 13.9, speed: 41 });
  assert.deepEqual(log, [{ config: 'B', stop: 39.1, jump: 12, run: 14.1 }, { config: 'A', sprint100: 5.2 }]);
  // a way with nothing measured yet leads; A again comes first with what it had
  assert.deepEqual(logFigure(log, 'C', null).map(x => x.config), ['C', 'B', 'A']);
  assert.deepEqual(logFigure(log, 'A', null)[0], { config: 'A', sprint100: 5.2 });
  // stepped through while driving, the ways with nothing measured go as they are left, and those measured stay
  let many: LabRow[] = log;
  for (let i = 0; i < 10; i++) many = logFigure(many, 'X' + i, null);
  assert.deepEqual(many.map(x => x.config), ['X9', 'B', 'A']);
  for (let i = 0; i < 10; i++) many = logFigure(many, 'X' + i, { type: 'jump', distance: 5, air: 0.4 });
  assert.equal(many.length, LAB_ROWS); assert.equal(many[0]!.config, 'X9');
});

test('the log as the card\'s table: the columns, then each way\'s words over its figures, the way driven now marked', () => {
  assert.deepEqual(labTable([], 'A'), []);
  const t = labTable([{ config: 'B', stop: 39.14, jump: 12 }, { config: 'A', sprint100: 5.21 }], 'A');
  assert.deepEqual(t.map(r => r.cells), [['0–100', '400 m', 'Stop', 'Jump'], ['B'], ['—', '—', '39.1 m', '12.0 m'], ['A'], ['5.2 s', '—', '—', '—']]);
  assert.deepEqual(t.map(r => r.mark), [false, false, false, false, true]); assert.equal(t[0]!.head, true);
});
