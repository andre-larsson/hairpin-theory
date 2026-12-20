// The driver's choice (src/game/choice.ts): every address resolves as the page resolved it before there was a menu,
// a choice goes to an address and back, and the menu's rows step over what cannot be chosen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RALLIES } from '../src/game/rally.ts';
import { CHOICE_KEYS, FIRST_CHOICE, aboutRun, choiceOf, onWorld, ownCourses, rallyKeyOf, paramsOf, reasonsOf, recommendationOf, resolve, rowsOf, sameChoice, stepRow, type Choice } from '../src/game/choice.ts';
import { bestKey } from '../src/game/best.ts';
import { EARTH, HOURS, WEATHERS, WORLDS, inConditions, notOffered, underDome } from '../src/sim/environment.ts';
import { engineRuns } from '../src/sim/physics.ts';
import { COURSES, LAND_STAGES } from '../src/sim/stage.ts';
import { clamp } from '../src/sim/util.ts';
import { KIT_BUILT, VEHICLES, WORLD_CARS, setUpFor, withDrive, withKit, withSkyPanel, type Vehicle } from '../src/sim/vehicle.ts';

/** How the page read an address before the menu (src/main.ts at 31f5ccb), word for word but for the aero kit, which
 *  took the rear wing's place on 2026-12-15 (src/sim/vehicle.ts: withKit): with no ?wing the kit is as built, with
 *  ?wing=off there is none, and a setting is the kit's; its key is "+kitoff" or "+kit" and the setting where it is not
 *  as built; and the electric cars' motors and battery, sized for the gravity since 2026-12-17 (withDrive), and their
 *  panel that faces the sky on a world whose air cannot carry their motors' heat since 2026-12-20 (withSkyPanel). */
function before(query: URLSearchParams) {
  const world = WORLDS.find(w => w.id === query.get('world')) ?? EARTH;
  const def = COURSES[clamp(Math.round(+(query.get('stage') ?? 0)) || 0, 0, COURSES.length - 1)]!;
  const askedWeather = WEATHERS.find(w => w === query.get('weather')) ?? 'clear', askedHour = HOURS.find(h => h === query.get('hour')) ?? 'day';
  const unoffered = notOffered(world, def.surface, !!def.dome, askedWeather, askedHour);
  const conditions = unoffered ? { weather: 'clear', hour: 'day' } as const : { weather: askedWeather, hour: askedHour };
  const env = def.dome ? underDome(world) : inConditions(world, conditions);
  const wing = !query.has('wing') ? KIT_BUILT : query.get('wing') === 'off' ? -1 : clamp(+(query.get('wing') || 1) || 0, 0, 1);
  const setUp = (v: Vehicle): Vehicle => withSkyPanel(withKit(query.get('setup') === 'earth' ? v : setUpFor(withDrive(v, 1, env.gravity), env.gravity), wing), env);
  const runs = (v: Vehicle): boolean => engineRuns(setUp(v), env);
  const asked = VEHICLES.find(v => v.id === query.get('car')) ?? VEHICLES[0]!, base = runs(asked) ? asked : VEHICLES.find(runs)!;
  const key = bestKey(def.id, env.id, base.id + (wing === KIT_BUILT ? '' : wing < 0 ? '+kitoff' : `+kit${Math.round(wing * 100)}`), query.get('setup') !== 'earth');
  return { def, world, env, conditions, unoffered, base, vehicle: setUp(base), key, refused: VEHICLES.filter(v => !runs(v)).map(v => v.id) };
}

// the addresses that AGENTS.md names, and some that name things wrongly
const ADDRESSES = [
  '', 'setup=earth', 'world=lhs1140b', 'wing=0.5', 'weather=rain&hour=night', 'stage=5', 'stage=3', 'stage=1&world=moon&car=electric',
  'camera=bonnet', 'at=1200', 'world=moon', 'world=moon&stage=3&car=classic', 'world=mars&car=front&setup=earth', 'world=titan&wing=1',
  'stage=1&weather=rain', 'stage=2&weather=fog&hour=low', 'world=moon&weather=rain', 'world=mars&weather=dust', 'world=titan&weather=dust', 'world=mars&weather=dust&hour=low', 'weather=dust', 'world=moon&weather=dust', 'stage=4&hour=night', 'stage=7&world=lhs1140b',
  'stage=99', 'stage=-3', 'stage=x', 'stage=2.6', 'world=pluto', 'car=bus', 'wing', 'wing=', 'wing=x', 'wing=7', 'wing=0', 'wing=off', 'world=titan&wing=off', 'weather=snow', 'hour=dusk',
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
  assert.deepEqual(rows.map(r => r.label), ['stage', 'dome', 'track', 'way', 'rally', 'world', 'planet', 'car', 'build', 'wing', 'weather', 'hour', 'setup']);
  // on the Moon its crater rim is offered after the courses; the track, the planet and the build have two items each,
  // as the setup has
  assert.equal(rows.reduce((n, r) => n + r.items.length, 0), COURSES.length + LAND_STAGES.filter(d => d.world === 'moon').length + 2 + 2 + RALLIES.length + WORLDS.length + 2 + VEHICLES.length + WORLD_CARS.filter(v => v.home === 'moon').length + 2 + 4 + 4 + 3 + 2);
  // on the Moon only the electric car, the fan car and the Moon rover run (the rover is made for it and offered only
  // there), and the first is current though the address asked for another
  const cars = row('car');
  assert.deepEqual(cars.items.filter(i => i.current).map(i => i.choice.car), ['electric']);
  assert.deepEqual(cars.items.filter(i => i.off).map(i => i.choice.car), ['rally-car', 'classic', 'front']);
  assert.equal(cars.items[stepRow(cars.items, 1)]!.choice.car, 'fan', 'the fan car is the other that can be chosen');
  assert.deepEqual(reasonsOf(cars), ['Its engine needs more oxygen than the air here has.']);
  // the weather asked is not offered: the run is clear; rain and fog are struck for one reason, and dust for its own
  assert.equal(row('weather').items.find(i => i.current)!.name, 'Clear');
  assert.deepEqual(reasonsOf(row('weather')), ['Rain and fog are Earth\'s alone.', 'Dust hangs in air, and there is none here.']);
  // on Mars a storm of dust is offered, by day and at night, and kept apart; on Earth it is struck
  const mars = rowsOf({ ...FIRST_CHOICE, world: 'mars', weather: 'dust', hour: 'night' }).find(r => r.label === 'weather')!;
  assert.deepEqual(mars.items.map(i => [i.name, i.current, !!i.off]), [['Clear', false, false], ['Rain', false, true], ['Fog', false, true], ['Dust', true, false]]);
  const storm = resolve(choiceOf(new URLSearchParams('world=mars&weather=dust&hour=night')));
  assert.equal(storm.env.id, 'mars-dust-night'); assert.equal(storm.unoffered, ''); assert.equal(storm.key, 'north-cut/mars-dust-night/electric/own');
  assert.deepEqual(paramsOf(storm.choice), [['world', 'mars'], ['weather', 'dust'], ['hour', 'night']]);
  assert.match(resolve({ ...FIRST_CHOICE, weather: 'dust' }).unoffered, /deserts/);
  assert.equal(resolve({ ...FIRST_CHOICE, world: 'titan', weather: 'dust', stage: 3 }).conditions.weather, 'clear', 'none under a dome');
  // under a dome every car runs; the stage row has nothing current, and a step goes to its first or its last
  const dome = rowsOf({ ...moon, stage: 3 });
  assert.ok(dome.find(r => r.label === 'car')!.items.every(i => !i.off));
  const stages = dome.find(r => r.label === 'stage')!;
  assert.ok(stages.items.every(i => !i.current));
  const step = (row: typeof stages, dir: 1 | -1) => row.items[stepRow(row.items, dir)]!;
  assert.equal(step(stages, 1).choice.stage, 0); assert.equal(step(stages, -1).choice.land, 'crater-rim');
  assert.equal(stages.items[stages.items.length - 2]!.choice.stage, COURSES.length - 1);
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
  // a rally's best time is kept under one key whichever of its stages is chosen, and whatever world, weather and
  // hour the choice names: a rally fixes them (since 2026-12-14)
  for (const x of RALLIES) {
    const c: Choice = { ...FIRST_CHOICE, rally: x.id }, keys = new Set(COURSES.map((_, stage) => rallyKeyOf({ ...c, stage })));
    assert.equal(keys.size, 1, x.id);
    assert.equal(rallyKeyOf({ ...c, world: 'mars', weather: 'rain', hour: 'night', gravity: 5, air: 2 }), [...keys][0], x.id);
    if (RALLIES.indexOf(x) < 2) assert.match([...keys][0]!.split('/')[1]!, /^earth(-(rain|fog|low|night))*$/, 'Earth as it is, in the weather and at the hour of its stages');
  }
  assert.equal(aboutRun(resolve({ ...FIRST_CHOICE, stage: 1, world: 'moon' })), 'FROST LINE · 5.1 km of regolith');
});

test('a course on a landform runs on any world, from the row or the address, and the world row takes it to the next world\'s own', () => {
  const rim: Choice = { ...FIRST_CHOICE, world: 'moon', land: 'crater-rim', stage: 2 };
  assert.equal(resolve(rim).def.id, 'crater-rim'); assert.equal(resolve(rim).key, 'crater-rim/moon/electric/own');
  assert.equal(aboutRun(resolve(rim)), 'CRATER RIM · 5.2 km of regolith');
  assert.deepEqual(paramsOf(rim), [['stage', '2'], ['world', 'moon'], ['land', 'crater-rim']]);
  assert.ok(sameChoice(choiceOf(new URLSearchParams(paramsOf(rim))), rim));
  assert.equal(choiceOf(new URLSearchParams('land=nowhere')).land, '');
  // on another world it runs there, on that world's land and under its own best time (until 2026-12-18 the stage the
  // choice held ran there); in a rally, the rally's; the other way, its own other way
  assert.equal(resolve({ ...rim, world: 'earth' }).def.id, 'crater-rim'); assert.equal(aboutRun(resolve({ ...rim, world: 'earth' })), 'CRATER RIM · 5.2 km of gravel');
  assert.match(resolve({ ...rim, world: 'earth' }).key, /^crater-rim\/earth\//);
  assert.equal(resolve({ ...rim, rally: RALLIES[0]!.id }).def.id, 'north-cut', 'a rally\'s choice runs its first stage, whatever stage or landform the choice holds');
  assert.equal(resolve({ ...rim, reverse: true }).def.id, 'crater-rim-reverse');
  // the rows: current on the Moon; on Titan its own and the one chosen from the Moon
  const stages = (c: Choice) => rowsOf(c).find(r => r.label === 'stage')!.items;
  assert.deepEqual(stages(rim).filter(i => i.current).map(i => i.name), ['CRATER RIM']);
  assert.deepEqual(stages({ ...rim, world: 'titan' }).filter(i => i.choice.land).map(i => i.name), ['CRATER RIM', 'DUNE CORRIDOR']);
  assert.deepEqual(stages({ ...rim, world: 'titan', land: '' }).filter(i => i.choice.land).map(i => i.name), ['DUNE CORRIDOR']);
  // the world row: made for the Moon, it goes to each world's own, and on Earth to the Earth's course the choice holds
  const worlds = rowsOf(rim).find(r => r.label === 'world')!.items, on = (w: string) => worlds.find(i => i.choice.world === w)!.choice;
  assert.equal(on('titan').land, 'dune-corridor'); assert.equal(on('moon').land, 'crater-rim'); assert.equal(on('earth').land, ''); assert.equal(resolve(on('earth')).def.id, 'ridge-road');
  assert.equal(stages(rim)[0]!.choice.land, '', 'a course in the row leaves it');
  // what each course is made for: Earth's are Earth's, a dome's none (it is for any world)
  for (const c of COURSES) assert.equal(c.world, c.dome ? undefined : 'earth', c.id);
});

test('a world chosen in the menu takes a course made for the world it leaves to its own, and leaves the rest as they are', () => {
  const at = (c: Choice): string => resolve(c).def.id, cut: Choice = { ...FIRST_CHOICE, car: 'electric' };
  // every world has a course of its own, and each world's are laid for it
  for (const w of WORLDS) { const own = ownCourses(w.id); assert.ok(own.length >= 1, w.id); assert.ok(own.every(d => d.world === w.id)); }
  assert.deepEqual(ownCourses('earth').map(d => d.id), ['north-cut', 'frost-line', 'ridge-road', 'col-descent', 'mill-race', 'switchbacks']);
  // from Earth's own to each world's own, and back to the Earth's course it was
  const own: Record<string, string> = { earth: 'north-cut', moon: 'crater-rim', mars: 'nanedi-canyon', titan: 'dune-corridor', lhs1140b: 'ice-coast' };
  for (const w of WORLDS) assert.equal(at(onWorld(cut, w.id)), own[w.id], w.id);
  const mill = { ...cut, stage: COURSES.findIndex(d => d.id === 'mill-race') };
  assert.equal(at(onWorld(onWorld(mill, 'moon'), 'earth')), 'mill-race');
  assert.equal(at(onWorld(onWorld(onWorld(mill, 'moon'), 'mars'), 'earth')), 'mill-race', 'through other worlds, Earth\'s course is kept');
  // the driver's own gravity, air and temperature are left behind
  assert.deepEqual([onWorld({ ...cut, gravity: 4 }, 'mars').gravity, onWorld({ ...cut, air: 2 }, 'mars').air], [0, 1]);
  // a course from another world stays, until the world left is its own
  const dunes: Choice = { ...cut, world: 'moon', land: 'dune-corridor' };
  assert.equal(at(onWorld(dunes, 'mars')), 'dune-corridor'); assert.equal(at(onWorld(dunes, 'earth')), 'dune-corridor');
  assert.equal(at(onWorld({ ...dunes, world: 'titan' }, 'mars')), 'nanedi-canyon');
  assert.equal(at(onWorld({ ...cut, world: 'moon' }, 'mars')), 'north-cut', 'Earth\'s, on the Moon, stays');
  // on Earth a course under a dome is none of Earth's own: from the Moon's own, Earth's first
  const ring = COURSES.findIndex(d => d.id === 'crater-ring');
  assert.equal(at(onWorld({ ...cut, stage: ring }, 'moon')), 'crater-ring', 'a dome stays');
  assert.equal(at(onWorld({ ...cut, world: 'moon', land: 'crater-rim', stage: ring }, 'earth')), 'north-cut');
  // the driver's own stage, a test track, a rally and the stage of the day stay; and without following, everything
  for (const c of [{ ...cut, track: 'gravel' as const }, { ...cut, test: 'strip' as const }, { ...cut, rally: RALLIES[0]!.id }, { ...cut, day: '2026-12-09' }]) {
    assert.deepEqual({ ...onWorld(c, 'moon'), world: c.world }, c);
  }
  assert.equal(at(onWorld({ ...cut, world: 'moon', land: 'crater-rim' }, 'mars', false)), 'crater-rim');
});

test('the recommendation for a road laid for its world is made on that world only', () => {
  // DUNE CORRIDOR on Titan has the electric car's motors doubled (recommend.ts: driveOf); laid for Titan, on the Moon
  // it is driven as any other road there
  const rec = (c: Partial<Choice>) => recommendationOf({ ...FIRST_CHOICE, car: 'electric', ...c }).drive;
  assert.equal(rec({ world: 'titan', land: 'dune-corridor' }), 2);
  assert.equal(rec({ world: 'titan', land: 'crater-rim' }), 1);
});
