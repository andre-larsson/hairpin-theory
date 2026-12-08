// The driver's choice (src/game/choice.ts): every address resolves as the page resolved it before there was a menu,
// a choice goes to an address and back, and the menu's rows step over what cannot be chosen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RALLIES } from '../src/game/rally.ts';
import { CHOICE_KEYS, FIRST_CHOICE, aboutRun, choiceOf, rallyKeyOf, paramsOf, reasonsOf, resolve, rowsOf, sameChoice, stepRow, type Choice } from '../src/game/choice.ts';
import { bestKey } from '../src/game/best.ts';
import { EARTH, HOURS, WEATHERS, WORLDS, inConditions, notOffered, underDome } from '../src/sim/environment.ts';
import { engineRuns } from '../src/sim/physics.ts';
import { COURSES } from '../src/sim/stage.ts';
import { clamp } from '../src/sim/util.ts';
import { VEHICLES, setUpFor, withWing, type Vehicle } from '../src/sim/vehicle.ts';

/** How the page read an address before the menu (src/main.ts at 31f5ccb), word for word. */
function before(query: URLSearchParams) {
  const world = WORLDS.find(w => w.id === query.get('world')) ?? EARTH;
  const def = COURSES[clamp(Math.round(+(query.get('stage') ?? 0)) || 0, 0, COURSES.length - 1)]!;
  const askedWeather = WEATHERS.find(w => w === query.get('weather')) ?? 'clear', askedHour = HOURS.find(h => h === query.get('hour')) ?? 'day';
  const unoffered = notOffered(world, def.surface, !!def.dome, askedWeather, askedHour);
  const conditions = unoffered ? { weather: 'clear', hour: 'day' } as const : { weather: askedWeather, hour: askedHour };
  const env = def.dome ? underDome(world) : inConditions(world, conditions);
  const wing = query.has('wing') ? clamp(+(query.get('wing') || 1) || 0, 0, 1) : -1;
  const setUp = (v: Vehicle): Vehicle => withWing(query.get('setup') === 'earth' ? v : setUpFor(v, env.gravity), wing);
  const runs = (v: Vehicle): boolean => engineRuns(setUp(v), env);
  const asked = VEHICLES.find(v => v.id === query.get('car')) ?? VEHICLES[0]!, base = runs(asked) ? asked : VEHICLES.find(runs)!;
  const key = bestKey(def.id, env.id, base.id + (wing < 0 ? '' : `+wing${Math.round(wing * 100)}`), query.get('setup') !== 'earth');
  return { def, world, env, conditions, unoffered, base, vehicle: setUp(base), key, refused: VEHICLES.filter(v => !runs(v)).map(v => v.id) };
}

// the addresses that AGENTS.md names, and some that name things wrongly
const ADDRESSES = [
  '', 'setup=earth', 'world=lhs1140b', 'wing=0.5', 'weather=rain&hour=night', 'stage=5', 'stage=3', 'stage=1&world=moon&car=electric',
  'camera=bonnet', 'at=1200', 'world=moon', 'world=moon&stage=3&car=classic', 'world=mars&car=front&setup=earth', 'world=titan&wing=1',
  'stage=1&weather=rain', 'stage=2&weather=fog&hour=low', 'world=moon&weather=rain', 'stage=4&hour=night', 'stage=7&world=lhs1140b',
  'stage=99', 'stage=-3', 'stage=x', 'stage=2.6', 'world=pluto', 'car=bus', 'wing', 'wing=', 'wing=x', 'wing=7', 'wing=0', 'weather=snow', 'hour=dusk',
];

test('every address resolves as the page resolved it before the menu', () => {
  for (const a of ADDRESSES) {
    const q = new URLSearchParams(a), was = before(q), r = resolve(choiceOf(q));
    assert.equal(r.def, was.def, a); assert.equal(r.world, was.world, a); assert.deepEqual(r.env, was.env, a); assert.deepEqual(r.conditions, was.conditions, a);
    assert.equal(r.unoffered, was.unoffered, a); assert.equal(r.base, was.base, a); assert.deepEqual(r.vehicle, was.vehicle, a);
    assert.equal(r.key, was.key, a); assert.deepEqual([...r.refused.keys()], was.refused, a);
  }
});

test('a choice goes to an address and back, and the first choice is the bare address', () => {
  assert.deepEqual(paramsOf(FIRST_CHOICE), []);
  for (const a of ADDRESSES) {
    const c = choiceOf(new URLSearchParams(a)), p = paramsOf(c);
    assert.ok(sameChoice(choiceOf(new URLSearchParams(p)), c), a);
    assert.ok(p.every(([k]) => (CHOICE_KEYS as readonly string[]).includes(k)), a);
  }
});

test('the rows: what runs is current, a car that cannot run is struck with the reason, and a step passes over it', () => {
  const moon: Choice = { ...FIRST_CHOICE, world: 'moon', car: 'classic', weather: 'rain' }, rows = rowsOf(moon), row = (l: string) => rows.find(r => r.label === l)!;
  assert.deepEqual(rows.map(r => r.label), ['stage', 'dome', 'way', 'rally', 'world', 'car', 'wing', 'weather', 'hour', 'setup']);
  assert.equal(rows.reduce((n, r) => n + r.items.length, 0), COURSES.length + 2 + RALLIES.length + WORLDS.length + VEHICLES.length + 4 + 3 + 3 + 2);
  // on the Moon only the electric car runs, and it is current though the address asked for another
  const cars = row('car');
  assert.deepEqual(cars.items.filter(i => i.current).map(i => i.choice.car), ['electric']);
  assert.deepEqual(cars.items.filter(i => i.off).map(i => i.choice.car), ['rally-car', 'classic', 'front']);
  assert.equal(stepRow(cars.items, 1), -1, 'nothing else can be chosen');
  assert.deepEqual(reasonsOf(cars), ['Its engine needs oxygen in the air, and the air of Moon has too little.']);
  // the weather asked is not offered: the run is clear, and rain and fog are struck for one reason
  assert.equal(row('weather').items.find(i => i.current)!.name, 'Clear');
  assert.equal(reasonsOf(row('weather')).length, 1);
  // under a dome every car runs; the stage row has nothing current, and a step goes to its first or its last
  const dome = rowsOf({ ...moon, stage: 3 });
  assert.ok(dome.find(r => r.label === 'car')!.items.every(i => !i.off));
  const stages = dome.find(r => r.label === 'stage')!;
  assert.ok(stages.items.every(i => !i.current));
  const step = (row: typeof stages, dir: 1 | -1) => row.items[stepRow(row.items, dir)]!;
  assert.equal(step(stages, 1).choice.stage, 0); assert.equal(step(stages, -1).choice.stage, COURSES.length - 1);
  // steps go round past the ends
  const worlds = rowsOf(FIRST_CHOICE).find(r => r.label === 'world')!;
  assert.equal(step(worlds, -1).choice.world, WORLDS[WORLDS.length - 1]!.id);
  assert.equal(step(worlds, 1).choice.world, 'moon');
  // on Earth's snow course rain is struck and fog is not: a step from Clear goes to Fog
  const snow = rowsOf({ ...FIRST_CHOICE, stage: 1 }).find(r => r.label === 'weather')!;
  assert.equal(step(snow, 1).name, 'Fog');
  // a rally: its row is current and the stages' rows are not, and choosing a stage leaves it
  const rally = rowsOf({ ...FIRST_CHOICE, rally: RALLIES[1]!.id, stage: 1 }), rallies = rally.find(r => r.label === 'rally')!;
  assert.ok(rally[0]!.items.every(i => !i.current) && rallies.items[1]!.current);
  assert.equal(rally[0]!.items[0]!.choice.rally, '');
  assert.equal(choiceOf(new URLSearchParams(paramsOf(rallies.items[0]!.choice))).rally, RALLIES[0]!.id);
  // the way: a rally drives its stages as they are, so both are struck there
  assert.ok(rally.find(r => r.label === 'way')!.items.every(i => i.off && !i.current));
  const back = rowsOf({ ...FIRST_CHOICE, reverse: true }).find(r => r.label === 'way')!;
  assert.deepEqual(back.items.map(i => i.current), [false, true]);
  assert.equal(resolve({ ...FIRST_CHOICE, reverse: true }).key, 'north-cut-reverse/earth/rally-car/own');
  assert.deepEqual(paramsOf({ ...FIRST_CHOICE, reverse: true }), [['reverse', '1']]);
  assert.equal(choiceOf(new URLSearchParams('reverse')).reverse, true); assert.equal(choiceOf(new URLSearchParams('reverse=0')).reverse, false);
  assert.equal(resolve({ ...FIRST_CHOICE, reverse: true, rally: RALLIES[0]!.id }).def.id, 'north-cut', 'a rally\'s stage as it is');
  // a rally's best time is kept under one key whichever of its stages is chosen: SNOW AND ICE in the rain, whose
  // frost-line is driven clear (no rain on snow) and its other courses in the rain
  for (const x of RALLIES) {
    const c: Choice = { ...FIRST_CHOICE, rally: x.id, weather: 'rain' }, keys = new Set(COURSES.map((_, stage) => rallyKeyOf({ ...c, stage })));
    assert.equal(keys.size, 1, x.id); assert.ok([...keys][0]!.includes('earth-rain'), [...keys][0]);
  }
  assert.equal(aboutRun(resolve({ ...FIRST_CHOICE, stage: 1, world: 'moon' })), 'FROST LINE · 5.1 km of regolith');
});
