// The menu (src/game/menu.ts), driven with keys: every screen's rows, a list to choose one from that chooses as the
// keys move and puts back on Esc, the screens where the driver sets things, the presets of the setup, and a long walk
// of random keys after which every state still makes sense.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, barOf } from '../src/game/school.ts';
import { choiceLine, clickMenu, openMenu, pickBody, pressMenu, screenOf, slideMenu, type MenuContext, type MenuKey, type MenuState } from '../src/game/menu.ts';
import { DEFAULT_PREFS, FOV_STEPS, SHAKE_STEPS } from '../src/game/prefs.ts';
import { FIRST_CHOICE, choiceOf, presetOf, recommendationOf, recommendedChoice, resolve, sameChoice, type Choice } from '../src/game/choice.ts';
import { RALLIES } from '../src/game/rally.ts';
import { WORLDS } from '../src/sim/environment.ts';
import { DOME_STAGES, LAND_STAGES, MOUNTAIN_STAGES, ROAD_STAGES, STAGES } from '../src/sim/stage.ts';
import { TUNE_KEYS, VEHICLES } from '../src/sim/vehicle.ts';
import { rng } from '../src/sim/util.ts';

const idle: MenuContext = { today: '2026-12-08', running: false, best: () => '', route: () => null };
const busy: MenuContext = { ...idle, running: true };

/** Presses the keys one after the other; the acts that were asked for, in order. */
function keys(s: MenuState, list: MenuKey[], ctx = idle): { s: MenuState; acts: string[] } {
  const acts: string[] = [];
  for (const k of list) { const r = pressMenu(s, k, ctx); s = r.state; if (r.act !== 'none') acts.push(r.act); }
  return { s, acts };
}
const down = (n: number): MenuKey[] => Array<MenuKey>(n).fill('down');
const screen = (s: MenuState, ctx = idle) => screenOf(s, ctx);
const focused = (s: MenuState, ctx = idle) => { const v = screen(s, ctx); return v.rows[v.focus]!; };
const tile = (s: MenuState, id: string, ctx = idle): MenuState => clickMenu(s, screen(s, ctx).rows.findIndex(r => r.id === id), 0, ctx).state;
/** From the home to the screen of what is driven, as a driver gets there: the tile of the choice's event, and for a
 *  rally, Enter on it in the list. */
function hubOf(s: MenuState, ctx = idle): MenuState {
  const c = s.choice, t = tile(s, c.rally ? 'rally' : c.day && !c.track && !c.test ? 'day' : 'free', ctx), h = c.rally ? pressMenu(t, 'enter', ctx).state : t;
  assert.equal(h.screen, 'hub'); assert.ok(sameChoice(h.choice, c), 'the tile of a choice\'s event leaves the choice as it is');
  return h;
}
/** Moves the keys to a row, by its id; from the home, on the screen that has it: a tile, the options, or what is driven. */
function to(s: MenuState, id: string, ctx = idle): MenuState {
  if (s.screen === 'home') {
    if (screen(s, ctx).rows.some(r => r.id === id)) return { ...s, focus: id };
    s = ['fov', 'shake', 'rumble'].includes(id) ? tile(s, 'options', ctx) : hubOf(s, ctx);
  }
  for (let i = 0; i < 20 && focused(s, ctx).id !== id; i++) s = pressMenu(s, 'down', ctx).state;
  assert.equal(focused(s, ctx).id, id);
  return s;
}

test('the home: its tiles, what the keys do over them, and that they choose on Enter alone', () => {
  const s = openMenu(FIRST_CHOICE, false), v = screen(s);
  assert.deepEqual(v.rows.map(r => r.id), ['drive', 'day', 'rally', 'free', 'school', 'options', 'lab']);
  assert.deepEqual(v.rows.map(r => r.size), ['wide', 'tile', 'tile', 'tile', 'tile', 'small', 'small']);
  assert.ok(v.tiles); assert.equal(v.card.title, '', 'no card on the home'); assert.equal(v.rows[v.focus]!.id, 'drive'); assert.equal(v.back, false);
  // the wide tile is the choice as it is, and drives it
  assert.equal(v.rows[0]!.label, 'Drive'); assert.equal(v.rows[0]!.value, 'NORTH CUT'); assert.equal(v.rows[0]!.detail, 'Earth · 6.4 km of gravel · Four-wheel drive');
  assert.deepEqual(keys(s, ['enter']).acts, ['drive']);
  const timed = screen(s, { ...idle, best: () => '04:12.3' }).rows;
  assert.equal(timed[0]!.label, 'Drive again'); assert.equal(timed[0]!.tag, 'Best 04:12.3'); assert.equal(timed[1]!.tag, 'Best 04:12.3'); assert.equal(v.rows[1]!.tag, 'No time yet');
  // the counts are the lists'
  assert.equal(v.rows[2]!.value, `${RALLIES.length} rallies`);
  assert.equal(v.rows[3]!.detail, `${WORLDS.length} worlds · ${STAGES.length + MOUNTAIN_STAGES.length + ROAD_STAGES.length + DOME_STAGES.length + LAND_STAGES.length} stages · ${VEHICLES.length} cars`);
  // the keys over the tiles: the wide one alone, then two by two, then the small ones; at an edge they stay
  const at = (list: MenuKey[]): string => focused(keys(s, list).s).id;
  assert.equal(at(['down']), 'day'); assert.equal(at(['down', 'right']), 'rally'); assert.equal(at(['down', 'right', 'right']), 'rally'); assert.equal(at(['down', 'right', 'down']), 'school');
  assert.equal(at(['down', 'down', 'down']), 'options'); assert.equal(at(['down', 'right', 'down', 'down']), 'lab'); assert.equal(at(['down', 'down', 'down', 'down']), 'options');
  assert.equal(at(['down', 'right', 'up']), 'drive'); assert.equal(at(['up']), 'drive'); assert.equal(at(['left']), 'drive'); assert.equal(at(['down', 'left']), 'day');
  // moving chooses nothing, so that the picture behind is not built again for each tile
  for (const list of [['down'], ['down', 'right'], ['down', 'down', 'right', 'down', 'left', 'up', 'up']] as MenuKey[][]) assert.equal(keys(s, list).s.choice, s.choice);
  assert.deepEqual(keys(s, ['back']).acts, [], 'with no run, Esc on the home goes nowhere');
  // each tile opens its screen, and Esc there comes back to the tile with the choice as it was
  for (const [id, to, title] of [['day', 'hub', 'Stage of the day'], ['rally', 'event', 'Rally'], ['free', 'hub', 'Time trial'], ['school', 'school', 'Driving school'], ['options', 'options', 'Options'], ['lab', 'lab', 'Lab']] as const) {
    const o = tile(s, id);
    assert.equal(o.screen, to, id); assert.equal(screen(o).title, title); assert.ok(screen(o).back);
    const b = pressMenu(o, 'back', idle).state;
    assert.equal(b.screen, 'home'); assert.equal(focused(b).id, id); assert.equal(b.opened.length, 0);
    // what is set before driving is kept; a list to choose one from, and a screen that sets none of the choice, leave it
    if (to !== 'hub') assert.ok(sameChoice(b.choice, s.choice), id);
  }
  // the stage of the day's tile chooses it; the rally's lists the rallies alone, the first chosen, and Enter goes on to what is driven
  assert.equal(tile(s, 'day').choice.day, idle.today); assert.equal(focused(tile(s, 'day')).id, 'start');
  const r = tile(s, 'rally'), rv = screen(r);
  assert.deepEqual(rv.rows.map(x => x.id), RALLIES.map(x => 'rally:' + x.id)); assert.equal(r.choice.rally, RALLIES[0]!.id); assert.ok(rv.rows[0]!.current);
  const second = keys(r, ['down', 'enter']).s;
  assert.equal(second.screen, 'hub'); assert.equal(second.choice.rally, RALLIES[1]!.id); assert.equal(screen(second).title, 'Rally'); assert.equal(focused(second).id, 'start');
  assert.deepEqual(keys(second, ['enter']).acts, ['drive']);
  const out = pressMenu(second, 'back', idle).state;
  assert.equal(out.screen, 'home'); assert.equal(out.choice.rally, RALLIES[1]!.id, 'what was set before driving is kept'); assert.equal(screen(out).rows[0]!.value, RALLIES[1]!.name);
  // with a rally chosen, the tile opens on it; free drive puts the time trial's stage back
  assert.equal(focused(tile(out, 'rally')).id, 'rally:' + RALLIES[1]!.id);
  assert.equal(tile(out, 'free').choice.rally, ''); assert.equal(tile(out, 'free').choice.stage, FIRST_CHOICE.stage);
});

test('what is driven: its rows, START first, and the pause over a run', () => {
  const s = hubOf(openMenu(FIRST_CHOICE, false)), v = screen(s);
  assert.deepEqual(v.rows.map(r => r.label), ['Start', 'Event', 'World', 'Stage', 'Car', 'Setup', 'Assists', 'Weather', 'Time of day']);
  assert.equal(v.rows[v.focus]!.id, 'start'); assert.ok(v.rows[v.focus]!.action); assert.equal(v.card.title, 'NORTH CUT');
  assert.deepEqual(keys(s, ['enter']).acts, ['drive']);
  // ↑ ↓ go round past the ends
  assert.equal(focused(keys(s, ['up']).s).id, 'hour'); assert.equal(focused(keys(s, down(9)).s).id, 'start');
  // a run paused behind the menu: the pause, on RESUME; Esc goes back to it as it was
  const p = openMenu(FIRST_CHOICE, true), w = screen(p, busy);
  assert.equal(w.id, 'pause'); assert.deepEqual(w.rows.map(r => r.id), ['resume', 'restart', 'assists', 'options', 'home']); assert.equal(w.rows[w.focus]!.id, 'resume'); assert.ok(w.back);
  assert.equal(w.card.title, 'NORTH CUT'); assert.equal(w.tiles, false);
  assert.deepEqual(keys(p, ['enter'], busy).acts, ['resume']); assert.deepEqual(keys(p, ['back'], busy).acts, ['back']);
  assert.deepEqual(keys(p, ['down', 'enter'], busy).acts, ['restart']);
  // a rally's stage is driven once: the row is struck, says why, and asks nothing
  const once: MenuContext = { ...busy, norestart: 'A stage of a rally is driven once.' }, struck = keys(p, ['down'], once).s;
  assert.equal(focused(struck, once).off, once.norestart); assert.equal(screen(struck, once).card.note, once.norestart); assert.deepEqual(keys(struck, ['enter'], once).acts, []);
  // the assists and the options open over the run and come back to their rows
  for (const id of ['assists', 'options'] as const) {
    const o = keys(to(p, id, busy), ['enter'], busy).s;
    assert.equal(o.screen, id); assert.equal(pressMenu(o, 'back', busy).state.screen, 'pause'); assert.equal(focused(pressMenu(o, 'back', busy).state, busy).id, id);
  }
  // the home from the pause: Esc there comes back to the pause, and the home's tiles drive another run
  const home = keys(to(p, 'home', busy), ['enter'], busy).s;
  assert.equal(home.screen, 'home'); assert.equal(focused(home, busy).id, 'drive'); assert.deepEqual(keys(home, ['enter'], busy).acts, ['drive']);
  assert.equal(pressMenu(home, 'back', busy).state.screen, 'pause'); assert.deepEqual(keys(home, ['back', 'back'], busy).acts, ['back']);
  assert.equal(screen(home, busy).rows[0]!.tag, 'The paused run ends', 'the tile says what driving does to the run');
  // what is set on the way is the next run's: back on the pause, the choice, its card and its foot are the run's again
  const moon = keys(tile(home, 'free', busy), ['down', 'down', 'right'], busy).s;
  assert.equal(moon.choice.world, 'moon'); assert.equal(keys(moon, ['back'], busy).s.choice.world, 'moon', 'kept on the home');
  const again = keys(moon, ['back', 'back'], busy).s;
  assert.equal(again.screen, 'pause'); assert.equal(again.choice, p.choice); assert.equal(again.preset, p.preset); assert.equal(screen(again, busy).footer, w.footer); assert.equal(focused(again, busy).id, 'home');
  // the assists open from what is driven too, and come back there
  const a = keys(to(openMenu(FIRST_CHOICE, false), 'assists'), ['enter']).s;
  assert.equal(a.screen, 'assists'); assert.equal(pressMenu(a, 'back', idle).state.screen, 'hub'); assert.equal(focused(pressMenu(a, 'back', idle).state).id, 'assists');
});

test('the hub steps each row: the five worlds round, the cars past those that cannot run, the weather past what is not offered', () => {
  let s = to(openMenu(FIRST_CHOICE, false), 'world');
  const seen: string[] = [];
  for (let i = 0; i < WORLDS.length; i++) { seen.push(focused(s).value); s = pressMenu(s, 'right', idle).state; }
  assert.deepEqual(seen, WORLDS.map(w => w.name)); assert.equal(s.choice.world, 'earth');
  // on Mars only the electric car runs: the car row has nothing to step to
  s = keys(s, ['right', 'right']).s;
  assert.equal(s.choice.world, 'mars'); s = to(s, 'car');
  assert.equal(focused(s).value, 'Electric');
  assert.equal(pressMenu(s, 'right', idle).state.choice.car, s.choice.car);
  // on Earth, the cars in their order; the weather goes Clear, Rain, Fog and back, past dust, which is struck here
  let e = to(openMenu(FIRST_CHOICE, false), 'car');
  assert.deepEqual([0, 1, 2, 3].map(() => { const v = focused(e).value; e = pressMenu(e, 'right', idle).state; return v; }), VEHICLES.map(v => v.name));
  e = to(e, 'weather');
  assert.deepEqual([0, 1, 2, 3].map(() => { const v = focused(e).value; e = pressMenu(e, 'right', idle).state; return v; }), ['Clear', 'Rain', 'Fog', 'Clear']);
  // Enter on a row that only steps does what → does
  assert.equal(keys(to(openMenu(FIRST_CHOICE, false), 'hour'), ['enter']).s.choice.hour, 'low');
});

test('a list to choose one from: moving chooses, Enter keeps, Esc puts back; what cannot be chosen chooses nothing', () => {
  // the stages: the direction, the seven open stages and this world's landforms, two under a dome, and your own
  const moon: Choice = { ...FIRST_CHOICE, world: 'moon', car: 'electric' }, hub = to(openMenu(moon, false), 'stage');
  let s = keys(hub, ['enter']).s;
  const v = screen(s), open = [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES];
  assert.equal(v.id, 'stage');
  assert.equal(v.rows.length, 3 + open.length + LAND_STAGES.filter(d => d.world === 'moon').length + DOME_STAGES.length + 1 + 3);
  assert.deepEqual(v.rows.filter(r => r.group).map(r => r.group), ['Stages', 'Under a dome', 'Your own', 'Test tracks']);
  assert.equal(v.rows[v.focus]!.label, 'NORTH CUT'); assert.ok(v.rows[v.focus]!.current);
  s = keys(s, ['down', 'down']).s;
  assert.equal(resolve(s.choice).def.id, open[2]!.id, 'moving chose it');
  assert.equal(screen(s).footer.split(' · ')[1], open[2]!.name, 'and the foot of the screen says so');
  const put = keys(s, ['back']).s;
  assert.equal(put.screen, 'hub'); assert.equal(focused(put).id, 'stage'); assert.equal(resolve(put.choice).def.id, 'north-cut');
  const kept = keys(s, ['enter']).s;
  assert.equal(kept.screen, 'hub'); assert.equal(resolve(kept.choice).def.id, open[2]!.id);
  // the direction steps, and the stage stays: Esc puts that back too
  const back = keys(hub, ['enter', 'up', 'up', 'up', 'right']).s;
  assert.equal(focused(back).value, 'Reverse'); assert.equal(resolve(back.choice).def.id, 'north-cut-reverse');
  // the length steps to the sprint, whose rows say its length; Esc puts that back too
  const sprint = keys(hub, ['enter', 'up', 'up', 'right']).s;
  assert.equal(focused(sprint).id, 'length'); assert.equal(focused(sprint).value, 'Sprint'); assert.equal(resolve(sprint.choice).def.id, 'north-cut-sprint');
  assert.match(screen(sprint).rows.find(r => r.id === 'course:north-cut')!.value, /^2\.2 km/); assert.match(screen(sprint).rows.find(r => r.id === 'course:crater-ring')!.value, /^2\.6 km/);
  assert.match(screen(sprint).footer, /NORTH CUT SPRINT · 2\.2 km/);
  assert.equal(keys(sprint, ['back']).s.choice.short, false);
  // the test tracks, at the foot of the list, on the ground that the row above the list steps through
  const ground = keys(hub, ['enter', 'up', 'right']).s;
  assert.equal(focused(ground).id, 'ground'); assert.equal(focused(ground).value, 'Regolith', 'this hub is on the Moon, whose loose ground is regolith'); assert.equal(ground.choice.ground, 'gravel');
  const strip = keys(ground, ['up', 'up', 'up', 'up', 'up']).s;
  assert.equal(focused(strip).id, 'test:strip'); assert.ok(focused(strip).current); assert.equal(resolve(strip.choice).def.id, 'test-strip-gravel');
  assert.match(focused(strip).value, /^1\.2 km · regolith/); assert.match(screen(strip).card.note, /100 km\/h/); assert.match(screen(strip).footer, /STRAIGHT · 1\.2 km of regolith/);
  // a stage chosen after it leaves the test track
  assert.equal(resolve(keys(strip, ['down', 'down', 'down', 'down', 'down', 'down']).s.choice).def.test, undefined);
  // the lab, from the home: a part off, said on its tile, kept in the choice and in its address
  const lab = keys(to(openMenu(FIRST_CHOICE, false), 'lab'), ['enter', 'left']).s;
  assert.equal(lab.screen, 'lab'); assert.equal(focused(lab).id, 'damage'); assert.equal(focused(lab).value, 'Off'); assert.equal(lab.choice.lab, 'damage');
  assert.deepEqual(screen(lab).rows.map(r => r.id), ['damage', 'heat', 'air', 'lag', 'done']);
  const two = keys(lab, ['down', 'down', 'left', 'back']).s;
  assert.equal(two.screen, 'home'); assert.equal(two.choice.lab, 'damage.air'); assert.equal(focused(two).value, 'No damage, no air on the body');
  assert.equal(keys(two, ['enter', 'right']).s.choice.lab, 'air');
  assert.equal(keys(back, ['back']).s.choice.reverse, false);
  // under a dome every car runs: the note says so
  const dome = keys(hub, ['enter', ...down(open.length + 1)]).s;
  assert.equal(resolve(dome.choice).def.id, 'crater-ring'); assert.match(screen(dome).card.note, /every car runs/);
  // the cars on the Moon: three struck with the reason; moving to one chooses nothing and the card says why
  let car = keys(to(openMenu(moon, false), 'car'), ['enter']).s;
  const cars = screen(car);
  assert.deepEqual(cars.rows.map(r => !!r.off), VEHICLES.map(x => x.id !== 'electric'));
  assert.equal(cars.rows[cars.focus]!.id, 'car:electric');
  car = keys(car, ['down']).s;
  assert.equal(focused(car).id, 'car:rally-car'); assert.equal(car.choice.car, 'electric');
  assert.match(screen(car).card.note, /oxygen/);
  assert.equal(keys(car, ['enter']).s.screen, 'car', 'Enter on what cannot be chosen does nothing');
  // the car's card: power, mass and power per tonne, each with a bar against the largest of the four
  const earth = keys(to(openMenu(FIRST_CHOICE, false), 'car'), ['enter']).s, facts = screen(earth).card.facts;
  assert.deepEqual(facts.map(f => f.label), ['Power', 'Mass', 'Per tonne']);
  assert.match(facts[2]!.value, /^\d+ kW$/);
  assert.ok(facts.every(f => f.share! > 0 && f.share! <= 1));
  assert.equal(Math.max(...VEHICLES.map((_, i) => screen(keys(earth, down(i)).s).card.facts[1]!.share!)), 1);
});

test('the event: a rally keeps the time trial\'s stage for when it comes back; the stage of the day is today\'s, and its stage row is struck', () => {
  let s = to(openMenu({ ...FIRST_CHOICE, stage: 2, reverse: true }, false), 'event');
  s = keys(s, ['enter']).s;
  const v = screen(s);
  assert.deepEqual(v.rows.map(r => r.id), ['trial', ...RALLIES.map(x => 'rally:' + x.id), 'day']);
  s = keys(s, ['down']).s;
  assert.equal(s.choice.rally, RALLIES[0]!.id); assert.equal(s.choice.reverse, false);
  assert.ok(screen(s).card.lines.length === 1 + RALLIES[0]!.loops.length && screen(s).card.lines[0] === RALLIES[0]!.about && screen(s).card.facts.some(f => f.label === 'Rivals'));
  s = keys(s, ['up', 'enter']).s;
  assert.deepEqual([s.choice.rally, s.choice.stage, s.choice.reverse], ['', 2, true]);
  // the stage of the day
  const day = keys(to(openMenu(FIRST_CHOICE, false), 'event'), ['enter', 'up', 'enter']).s;
  assert.equal(day.choice.day, '2026-12-08');
  const st = to(day, 'stage');
  assert.match(focused(st).off, /same for everyone/); assert.equal(screen(st).card.note, focused(st).off);
  assert.equal(keys(st, ['enter']).s.screen, 'hub', 'Enter on a struck row does nothing');
  // a rally's stages are there to read: moving chooses nothing
  const rally = keys(to(openMenu({ ...FIRST_CHOICE, rally: RALLIES[0]!.id }, false), 'stage'), ['enter']).s, rv = screen(rally);
  assert.equal(rv.rows.length, RALLIES[0]!.loops.flat().length);
  assert.deepEqual(rv.rows.filter(r => r.group).map(r => r.group), RALLIES[0]!.loops.map((_, i) => `Loop ${i + 1}`));
  assert.ok(sameChoice(keys(rally, ['down', 'down']).s.choice, rally.choice));
});

test('the map: ← → in order of distance, ↑ to the custom world and back; Enter keeps or sets the custom world, Esc leaves the world as it was', () => {
  let s = keys(to(openMenu(FIRST_CHOICE, false), 'world'), ['enter']).s;
  assert.equal(screen(s).chart!.focus, 'earth');
  const order: string[] = [];
  for (let i = 0; i < 5; i++) { order.push(s.choice.world); s = pressMenu(s, 'right', idle).state; }
  assert.deepEqual(order, ['earth', 'moon', 'mars', 'titan', 'lhs1140b']);
  assert.equal(s.choice.world, 'lhs1140b', 'the chart ends there');
  s = keys(s, ['left', 'left']).s;
  assert.equal(s.choice.world, 'mars');
  // the custom world: based on Mars, a gravity of your own; back on the map it is what is chosen
  s = keys(s, ['up']).s;
  assert.equal(screen(s).chart!.focus, 'custom'); assert.equal(s.choice.world, 'mars');
  s = keys(s, ['enter']).s;
  assert.equal(s.screen, 'custom');
  s = keys(s, ['down', 'right', 'right']).s;
  assert.ok(s.choice.gravity > 0);
  assert.equal(screen(s).card.title, 'Mars · custom');
  assert.ok(screen(s).card.facts.some(f => f.label === 'Gravity' && f.value === `${s.choice.gravity} m/s²`), 'the card has the gravity that results');
  s = keys(s, ['back']).s;
  assert.equal(s.screen, 'map'); assert.equal(screen(s).chart!.chosen, 'custom'); assert.match(screen(s).chart!.custom, /^Mars with/);
  // to Earth and back up to the custom world: it is as it was set
  const g = s.choice.gravity;
  s = keys(s, ['down']).s;
  assert.equal(s.choice.gravity, 0);
  s = keys(s, ['up']).s;
  assert.equal(s.choice.gravity, g);
  assert.equal(keys(s, ['enter', 'back', 'down', 'enter']).s.choice.gravity, 0, 'Enter on a world keeps it as it is');
  // Enter in the custom world keeps it and goes on back to the hub, on the world's row
  const kept = keys(s, ['enter', 'enter']).s;
  assert.equal(kept.screen, 'hub'); assert.equal(focused(kept).id, 'world'); assert.equal(focused(kept).value, 'Mars · custom'); assert.equal(kept.choice.gravity, g);
  assert.equal(kept.opened.length, 1, 'the home under it');
  assert.equal(keys(s, ['back']).s.choice.world, 'earth', 'Esc leaves the world as it was');
  assert.equal(keys(s, ['back']).s.choice.gravity, 0);
  // a click on a world chooses it; a second click keeps it
  const m = keys(to(openMenu(FIRST_CHOICE, false), 'world'), ['enter']).s, once = pickBody(m, 'titan', idle).state;
  assert.equal(once.choice.world, 'titan'); assert.equal(once.screen, 'map');
  assert.equal(pickBody(once, 'titan', idle).state.screen, 'hub');
});

test('the cards say each thing once: a world\'s on the map, a stage\'s with its route', () => {
  // a world: its name, what it is under it, its facts once each, and how it drives as the note
  for (const id of ['earth', 'moon', 'mars', 'titan', 'lhs1140b', 'custom']) {
    let s = keys(to(openMenu(FIRST_CHOICE, false), 'world'), ['enter']).s;
    for (let i = 0; i < 6 && screen(s).chart!.focus !== id; i++) s = pressMenu(s, id === 'custom' ? 'up' : 'right', idle).state;
    const card = screen(s).card, labels = card.facts.map(f => f.label);
    assert.deepEqual(labels, id === 'custom' ? ['Gravity', 'Air', 'By day', 'Ground', 'Cars'] : ['Distance', 'Gravity', 'Air', 'By day', 'Ground', 'Cars'], id);
    assert.ok(card.sub && !card.facts.some(f => f.value === card.sub), `${id}: what it is, once`);
    assert.match(card.note, /^Corners /, id);
  }
  // a stage: the route says how far it climbs and descends, so the facts do not
  const ctx: MenuContext = { ...idle, route: () => ({ up: 78, down: 70 }) as unknown as ReturnType<MenuContext['route']> };
  const st = keys(to(openMenu(FIRST_CHOICE, false), 'stage', ctx), ['enter'], ctx).s, card = screen(st, ctx).card;
  assert.ok(card.route); assert.deepEqual(card.facts.map(f => f.label), ['Length', 'Ground', 'Best']);
});

test('the setup: a new visit\'s choice is the recommendation, which follows the world; a change is your own until a preset is chosen', () => {
  const rec = (c: Choice) => { const r = recommendationOf(c); return [r.wing, ...TUNE_KEYS.map(k => r.tune[k])]; };
  const set = (c: Choice) => [c.wing, ...TUNE_KEYS.map(k => c[k])];
  let s = openMenu(FIRST_CHOICE, false, true);
  assert.equal(s.preset, 'recommended'); assert.deepEqual(set(s.choice), rec(s.choice));
  for (const w of ['moon', 'mars', 'titan', 'lhs1140b']) {
    s = pressMenu(to(s, 'world'), 'right', idle).state;
    assert.equal(s.choice.world, w); assert.deepEqual(set(s.choice), rec(s.choice), w);
  }
  // an address means what it names: the menu opens on it as it is, and says what it is
  const named = choiceOf(new URLSearchParams('springs=2&wing=0.6'));
  assert.ok(sameChoice(openMenu(named, false).choice, named)); assert.equal(openMenu(named, false).preset, presetOf(named));
  // the setup's screen: a steep wing makes it your own, and it stays so on another world: on the Moon, where with no
  // air a wing does nothing and cannot be the recommendation
  let u = keys(to(openMenu(FIRST_CHOICE, false, true), 'setup'), ['enter']).s;
  assert.deepEqual(screen(u).rows.filter(r => r.group).map(r => r.group), ['The car on Earth', 'Aero', 'Setup', 'Build']);
  assert.match(focused(keys(u, ['down']).s).off, /built for Earth/, 'on Earth there is no other gravity to set the car up for');
  u = keys(u, ['down', 'down', 'right', 'right', 'right', 'right']).s;
  assert.equal(focused(u).id, 'wing'); assert.equal(u.choice.wing, 1, 'the gauge stops at its end'); assert.equal(u.preset, 'own');
  u = keys(u, ['enter']).s;
  assert.equal(u.screen, 'hub'); assert.equal(focused(u).value, 'Your own');
  u = keys(u, ['up', 'up', 'up', 'right']).s;
  assert.equal(u.choice.world, 'moon'); assert.equal(u.choice.wing, 1, 'your own stays on another world');
  // the presets step round: the recommendation, as built, and your own again
  u = to(u, 'setup');
  const all = [u, ...[1, 2, 3].map(n => keys(u, Array<MenuKey>(n).fill('right')).s)];
  assert.deepEqual(all.map(x => x.preset), ['own', 'recommended', 'built', 'own']);
  assert.deepEqual(set(all[1]!.choice), rec(all[1]!.choice));
  assert.deepEqual(set(all[2]!.choice), [-1, 0, 0, 0, 0, 0]);
  assert.equal(all[3]!.choice.wing, 1);
  // the wing's gauge: four steps, None as built, from a setting between steps to the next step that way
  const w = keys(to(openMenu(named, false), 'setup'), ['enter', 'down', 'down']).s;
  assert.equal(focused(w).id, 'wing'); assert.deepEqual(focused(w).gauge, { steps: 4, at: -1, built: 0 });
  assert.equal(pressMenu(w, 'right', idle).state.choice.wing, 1); assert.equal(pressMenu(w, 'left', idle).state.choice.wing, 0.5);
  // a click on a setting's row steps it, and the setup screen stays open
  const c = clickMenu(w, screen(w).rows.findIndex(r => r.id === 'tune:ride'), 0, idle).state;
  assert.equal(c.screen, 'setup'); assert.equal(c.choice.ride, named.ride + 1);
});

test('the setup\'s cards: what being set up for the gravity changes on the car, and each recommendation with its reason', () => {
  const moon: Choice = { ...FIRST_CHOICE, world: 'moon', car: 'electric' }, s = keys(to(openMenu(moon, false, true), 'setup'), ['enter']).s;
  // the preset's card: each of the six with its reason, a sentence that names it
  const preset = screen(s).card, rec = recommendationOf(s.choice);
  assert.equal(preset.title, 'Recommended for the Moon');
  assert.deepEqual(preset.lines, [rec.why.wing, ...TUNE_KEYS.map(k => rec.why[k])]);
  ['rear wing', 'ride height', 'springs', 'brakes', 'differentials', 'gearing'].forEach((name, i) => assert.ok(preset.lines[i]!.toLowerCase().startsWith('the ' + name) || preset.lines[i]!.toLowerCase().startsWith('no ' + name), preset.lines[i]));
  // the set up row: as on Earth and for the Moon, by the gravity's share and its square root (vehicle.ts: setUpFor)
  const g = keys(s, ['down']).s, card = screen(g).card, r = 1.62 / 9.81, num = (cell: string): number => +cell.replace(/[^\d.]/g, '');
  assert.equal(focused(g).id, 'gravity'); assert.deepEqual(card.table[0]!.cells, ['', 'As on Earth', 'For the Moon']);
  const row = (label: string): string[] => card.table.find(t => t.cells[0] === label)!.cells;
  const near = (got: number, want: number, label: string): void => assert.ok(Math.abs(got / want - 1) < 0.06, `${label}: ${got}, not ${want}`);
  const ev = VEHICLES.find(v => v.id === 'electric')!;
  near(num(row('Springs, front')[1]!), ev.setups.gravel.kf / 1000, 'springs as on Earth');
  near(num(row('Springs, front')[2]!), ev.setups.gravel.kf / 1000 * r, 'springs set up');
  near(num(row('Dampers, front')[2]!) / num(row('Dampers, front')[1]!), Math.sqrt(r), 'dampers');
  near(num(row('Brakes, front')[2]!) / num(row('Brakes, front')[1]!), r, 'brakes');
  near(num(row('Power')[2]!) / num(row('Power')[1]!), r * Math.sqrt(r), 'power');
  near(num(row('Geared for')[2]!) / num(row('Geared for')[1]!), Math.sqrt(r), 'gearing');
  // set up, the car rests where it rests on Earth; on Earth's springs it stands higher under the Moon's weight
  assert.equal(row('Centre of mass')[2], `${Math.round(ev.setups.gravel.cgH * 100)} cm up`);
  const L = ev.a + ev.b, lift = (9.81 - 1.62) * ev.mass / 2 / L * (ev.b ** 2 / ev.setups.gravel.kf + ev.a ** 2 / ev.setups.gravel.kr) / L;
  assert.equal(row('Centre of mass')[1], `${Math.round((ev.setups.gravel.cgH + lift) * 100)} cm up`);
  // on a setting's row with the preset the recommendation: its reason, and no figure that says it again
  const ride = keys(s, ['down', 'down', 'down']).s;
  assert.equal(focused(ride).id, 'tune:ride'); assert.deepEqual(screen(ride).card.lines, [rec.why.ride]); assert.deepEqual(screen(ride).card.facts, []);
});

test('a stage of your own: Enter on it opens its screen; its changes are kept, back to the stages and to the hub', () => {
  const routes: string[] = [];
  const ctx: MenuContext = { ...idle, route: def => { routes.push(def.id); return null; } };
  let s = keys(to(openMenu(FIRST_CHOICE, false), 'stage', ctx), ['enter'], ctx).s;
  // up from the first stage, past the three rows above the list and round to its foot: the test tracks, then the own stage
  s = keys(s, ['up', 'up', 'up', 'up', 'up', 'up', 'up', 'enter'], ctx).s;
  assert.equal(s.screen, 'own'); assert.equal(s.choice.track, 'gravel');
  s = keys(s, ['down', 'right'], ctx).s;
  assert.equal(focused(s, ctx).label, 'Length'); assert.equal(s.choice.km, 6);
  screen(s, ctx);
  assert.ok(routes.includes(resolve(s.choice).def.id), 'the card asks for the route of the stage that results');
  s = keys(s, ['back'], ctx).s;
  assert.equal(s.screen, 'stage'); assert.equal(focused(s, ctx).id, 'own');
  s = keys(s, ['enter', 'enter'], ctx).s;
  assert.equal(s.screen, 'hub'); assert.equal(focused(s, ctx).value, 'Own stage'); assert.equal(resolve(s.choice).def.km, 6);
});

test('the camera\'s shake: a setting under the choice, by quarters from none to half as much again, which the choice and Esc leave alone', () => {
  const s = to(openMenu(FIRST_CHOICE, false), 'shake'), row = focused(s);
  assert.equal(row.label, 'Shake'); assert.equal(row.group, ''); assert.equal(row.value, '100%'); assert.ok(row.steps);
  assert.deepEqual(row.gauge, { steps: 7, at: 4, built: 4 });
  assert.match(screen(s).card.note, /shakes the picture/);
  // → to the end, where it stays; ← to Off, where it stays; Enter and a click do what → does
  const right = (n: number, from = s): MenuState => keys(from, Array<MenuKey>(n).fill('right')).s;
  assert.deepEqual([1, 2, 3].map(n => focused(right(n)).value), ['125%', '150%', '150%']);
  const off = keys(s, Array<MenuKey>(6).fill('left')).s;
  assert.equal(focused(off).value, 'Off'); assert.equal(off.prefs.shake, 0); assert.deepEqual(focused(off).gauge, { steps: 7, at: 0, built: 4 });
  assert.equal(keys(off, ['enter']).s.prefs.shake, 0.25); assert.equal(clickMenu(off, screen(off).focus, 0, idle).state.prefs.shake, 0.25);
  // it is not the choice: the same choice, the same line at the foot, and nothing for the page to do but keep it
  const half = keys(s, ['left', 'left']).s;
  assert.equal(half.prefs.shake, 0.5); assert.equal(half.choice, s.choice); assert.equal(choiceLine(half.choice), choiceLine(s.choice));
  assert.deepEqual(keys(s, ['left', 'enter'], busy).acts, []);
  // Esc on a screen that chooses one thing puts the choice back, and leaves the shake as it was set
  const car = to(keys(half, ['back']).s, 'car'), was = car.choice.car, other = keys(car, ['enter', 'down']).s;
  assert.notEqual(other.choice.car, was);
  const back = keys(other, ['back']).s;
  assert.equal(back.choice.car, was); assert.equal(back.prefs.shake, 0.5);
  // the menu opens on what the page kept; from a share between the steps, ← → go to the step past it
  assert.equal(focused(to(openMenu(FIRST_CHOICE, false, false, { ...DEFAULT_PREFS, shake: 0.75 }), 'shake')).value, '75%');
  const between = to(openMenu(FIRST_CHOICE, false, false, { ...DEFAULT_PREFS, shake: 0.6 }), 'shake');
  assert.equal(focused(between).value, '60%'); assert.equal(focused(between).gauge!.at, -1);
  assert.equal(pressMenu(between, 'right', idle).state.prefs.shake, 0.75); assert.equal(pressMenu(between, 'left', idle).state.prefs.shake, 0.5);
});

test('the field of view: a setting under the choice, on a slider by the degree from 20° fewer to 20° more, apart from the shake, which the choice and Esc leave alone', () => {
  const s = to(openMenu(FIRST_CHOICE, false), 'fov'), row = focused(s);
  assert.equal(row.label, 'FOV'); assert.equal(row.group, 'Camera'); assert.equal(row.value, 'Standard'); assert.ok(row.steps);
  assert.deepEqual(row.gauge, { steps: 41, at: 20, built: 20, slider: true });
  assert.match(screen(s).card.note, /field of view/);
  // the shake's row under it, in the same group
  assert.equal(screen(s).rows[screen(s).focus + 1]!.id, 'shake');
  // → to the end, where it stays; ← to the other end, where it stays; Enter and a click do what → does
  const right = (n: number): MenuState => keys(s, Array<MenuKey>(n).fill('right')).s;
  assert.deepEqual([1, 2, 20, 21].map(n => focused(right(n)).value), ['+1°', '+2°', '+20°', '+20°']);
  const narrow = keys(s, Array<MenuKey>(21).fill('left')).s;
  assert.equal(focused(narrow).value, '\u221220°'); assert.equal(narrow.prefs.fov, -20); assert.deepEqual(focused(narrow).gauge, { steps: 41, at: 0, built: 20, slider: true });
  assert.equal(keys(narrow, ['enter']).s.prefs.fov, -19); assert.equal(clickMenu(narrow, screen(narrow).focus, 0, idle).state.prefs.fov, -19);
  assert.equal(clickMenu(s, screen(s).focus, -1, idle).state.prefs.fov, -1);
  // it is not the choice, nor the shake: the same choice, the same line at the foot, and nothing for the page to do
  const wide = right(10);
  assert.equal(wide.prefs.fov, 10); assert.equal(wide.prefs.shake, s.prefs.shake); assert.equal(wide.choice, s.choice); assert.equal(choiceLine(wide.choice), choiceLine(s.choice));
  assert.deepEqual(keys(s, ['right', 'enter'], busy).acts, []);
  assert.equal(keys(wide, ['down', 'left']).s.prefs.fov, 10, 'the shake steps on its own');
  // Esc on a screen that chooses one thing puts the choice back, and leaves the field of view as it was set
  const car = to(keys(wide, ['back']).s, 'car'), was = car.choice.car, back = keys(keys(car, ['enter', 'down']).s, ['back']).s;
  assert.equal(back.choice.car, was); assert.equal(back.prefs.fov, 10);
  // the menu opens on what the page kept; from a number between the steps, ← → go to the step past it
  assert.equal(focused(to(openMenu(FIRST_CHOICE, false, false, { ...DEFAULT_PREFS, fov: -10, shake: 1, rumble: 1 }), 'fov')).value, '\u221210°');
  const between = to(openMenu(FIRST_CHOICE, false, false, { ...DEFAULT_PREFS, fov: 7.5, shake: 1, rumble: 1 }), 'fov');
  assert.equal(focused(between).gauge!.at, -1);
  assert.equal(pressMenu(between, 'right', idle).state.prefs.fov, 8); assert.equal(pressMenu(between, 'left', idle).state.prefs.fov, 7);
});

test('the field of view\'s slider: a press along it sets the degree nearest there, from any row, and a key held goes on only there', () => {
  const hub = keys(tile(openMenu(FIRST_CHOICE, false), 'options'), ['up']).s, rows = screen(hub).rows, fov = rows.findIndex(r => r.id === 'fov'), shake = rows.findIndex(r => r.id === 'shake');
  assert.equal(screen(hub).rows[screen(hub).focus]!.id, 'done');
  // along the track, −20° at its left end and +20° at its right: the step nearest `share` of the way, 40 steps in all
  for (const [share, want] of [[0, -20], [1, 20], [0.25, -10], [0.6, 4], [0.61, 4], [0.62, 5], [-1, -20], [2, 20]] as const) {
    const r = slideMenu(hub, fov, share, idle);
    assert.equal(r.state.prefs.fov, want, `at ${share}`); assert.equal(r.act, 'none');
    assert.equal(screen(r.state).rows[screen(r.state).focus]!.id, 'fov', 'the keys go to the slider');
    assert.equal(r.state.choice, hub.choice);
  }
  // in the middle, as it is: the keys go to it and nothing else changes
  const mid = slideMenu(hub, fov, 0.5, idle).state;
  assert.equal(mid.prefs, hub.prefs); assert.equal(focused(mid).id, 'fov');
  // a row that does not slide: the keys go to it, and it keeps its setting
  const s2 = slideMenu(hub, shake, 0.9, idle).state;
  assert.equal(focused(s2).id, 'shake'); assert.equal(s2.prefs, hub.prefs);
  // a key that the keyboard repeats: ← → on the slider go on; elsewhere it does nothing more
  const on = to(hub, 'fov');
  assert.equal(pressMenu(on, 'right', idle, true).state.prefs.fov, 1); assert.equal(pressMenu(on, 'left', idle, true).state.prefs.fov, -1);
  assert.equal(pressMenu(on, 'down', idle, true).state, on); assert.equal(pressMenu(on, 'enter', idle, true).state, on);
  const world = to(openMenu(FIRST_CHOICE, false), 'world'), shaken = to(hub, 'shake');
  assert.equal(pressMenu(world, 'right', idle, true).state, world, 'a held key does not run through the worlds');
  assert.equal(pressMenu(shaken, 'left', idle, true).state, shaken, 'nor through the shake\'s steps');
  assert.equal(pressMenu(shaken, 'left', idle).state.prefs.shake, 0.75, 'which a key pressed steps');
});

test('a long walk of random keys and clicks: every state shows a screen, with its keys on one of its rows and as deep as its place', () => {
  const R = rng(17), all: MenuKey[] = ['up', 'down', 'left', 'right', 'enter', 'back'];
  let s = openMenu(FIRST_CHOICE, false, true), drives = 0, ctx = idle;
  const seen = new Set<string>();
  for (let i = 0; i < 6000; i++) {
    if (i % 400 === 0) ctx = ctx === idle ? busy : idle;
    const v = screenOf(s, ctx);
    assert.ok(v.focus >= 0 && v.focus < v.rows.length, `${i}: ${v.id}`);
    // the way here: from the home or the pause, through no screen twice, and the pause is nowhere but first
    const way = [...s.opened.map(o => o.screen), s.screen];
    assert.ok(way[0] === 'home' || way[0] === 'pause', `${i}: ${way.join()}`); assert.equal(new Set(way).size, way.length, `${i}: ${way.join()}`); assert.ok(way.lastIndexOf('pause') <= 0);
    seen.add(s.screen);
    assert.doesNotThrow(() => resolve(s.choice));
    if (s.preset === 'recommended') assert.ok(sameChoice(s.choice, recommendedChoice(s.choice)), `${i}: the recommendation followed`);
    assert.ok(SHAKE_STEPS.includes(s.prefs.shake), `${i}: the shake at ${s.prefs.shake}`);
    assert.ok(FOV_STEPS.includes(s.prefs.fov), `${i}: the field of view at ${s.prefs.fov}`);
    const r = R() < 0.1 ? clickMenu(s, Math.floor(R() * v.rows.length), (Math.floor(R() * 3) - 1) as -1 | 0 | 1, ctx) : pressMenu(s, all[Math.floor(R() * all.length)]!, ctx);
    if (r.act === 'drive') drives++;
    s = r.state;
  }
  assert.ok(drives > 0);
  // and from the pause, over a run: the same, and on the pause the choice is the run's
  let p = openMenu(FIRST_CHOICE, true), asked = new Set<string>();
  for (let i = 0; i < 3000; i++) {
    const v = screenOf(p, busy), way = [...p.opened.map(o => o.screen), p.screen];
    assert.ok(v.focus >= 0 && v.focus < v.rows.length, `${i}: ${v.id}`);
    assert.equal(way[0], 'pause', `${i}: ${way.join()}`); assert.equal(new Set(way).size, way.length, `${i}: ${way.join()}`);
    if (p.screen === 'pause') assert.ok(sameChoice(p.choice, FIRST_CHOICE), `${i}: the pause has the run's choice`);
    seen.add(p.screen);
    const r = R() < 0.1 ? clickMenu(p, Math.floor(R() * v.rows.length), (Math.floor(R() * 3) - 1) as -1 | 0 | 1, busy) : pressMenu(p, all[Math.floor(R() * all.length)]!, busy);
    asked.add(r.act);
    // the page closes the menu on these; the walk goes on from the pause
    p = r.act === 'none' ? r.state : openMenu(FIRST_CHOICE, true);
  }
  for (const act of ['resume', 'restart', 'back', 'drive']) assert.ok(asked.has(act), `the walk asked for ${act}`);
  assert.ok(seen.has('pause'));
  for (const id of ['home', 'hub', 'event', 'map', 'custom', 'stage', 'car', 'setup', 'assists', 'lab', 'school', 'options']) assert.ok(seen.has(id), `the walk came to ${id}`);
});

test('a struck row does not step, a number between the steps goes to the step past it, and more air on a world with none is not a custom world', () => {
  // on Earth there is nothing to set the car up for: the row is struck, and ← →, a click and the keys leave it
  const setup = keys(to(openMenu(FIRST_CHOICE, false), 'setup'), ['enter', 'down']).s;
  assert.equal(focused(setup).id, 'gravity'); assert.ok(focused(setup).off); assert.equal(focused(setup).steps, false);
  for (const k of ['left', 'right'] as const) assert.equal(pressMenu(setup, k, idle).state.choice.setUp, FIRST_CHOICE.setUp);
  assert.equal(clickMenu(setup, screen(setup).focus, 0, idle).state.choice.setUp, FIRST_CHOICE.setUp);
  assert.equal(resolve(pressMenu(setup, 'left', idle).state.choice).key, resolve(FIRST_CHOICE).key, 'the best time stays under its key');
  // an address's ?mass=1.1 is between 100% and 120%: the row says it, → is heavier and ← lighter
  const mass = keys(to(openMenu({ ...FIRST_CHOICE, mass: 1.1 }, false), 'setup'), ['enter', 'up', 'up', 'up', 'up']).s;
  assert.equal(focused(mass).id, 'build:mass'); assert.equal(focused(mass).value, '110%');
  assert.equal(pressMenu(mass, 'right', idle).state.choice.mass, 1.2); assert.equal(pressMenu(mass, 'left', idle).state.choice.mass, 1);
  // and ?gravity=4.2 is between 3.5 and 5
  const world: Choice = { ...FIRST_CHOICE, world: 'mars', car: 'electric', gravity: 4.2 };
  const custom = keys(to(openMenu(world, false), 'world'), ['enter', 'enter', 'down']).s;
  assert.equal(custom.screen, 'custom'); assert.equal(focused(custom).id, 'gravity');
  assert.equal(pressMenu(custom, 'right', idle).state.choice.gravity, 5); assert.equal(pressMenu(custom, 'left', idle).state.choice.gravity, 3.5);
  // twice the air of the Moon, which has none, is the Moon as it is, and is named so
  const moon = openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric', air: 2 }, false), hub = screen(to(moon, 'world'));
  assert.equal(hub.rows[hub.focus]!.value, 'Moon'); assert.doesNotMatch(hub.footer, /custom/i);
  assert.equal(screen(keys(to(moon, 'world'), ['enter']).s).chart!.chosen, 'moon');
});

test('the driving school: the hub counts the lessons passed, the screen lists them, and Enter asks the page for the lesson', () => {
  const passed: MenuContext = { ...idle, figure: l => l.id === 'launch' ? 5.21 : null, bar: l => barOf(l, 100) };
  const hub = screen(openMenu(FIRST_CHOICE, false), passed).rows.find(r => r.id === 'school')!;
  assert.equal(hub.detail, `1 of ${LESSONS.length} passed`); assert.equal(hub.value, 'BRAKING', 'the next lesson');
  assert.equal(screen(openMenu(FIRST_CHOICE, false)).rows.find(r => r.id === 'school')!.detail, `0 of ${LESSONS.length} passed`);
  const all = screen(openMenu(FIRST_CHOICE, false), { ...idle, figure: () => 1 }).rows.find(r => r.id === 'school')!;
  assert.equal(all.value, 'All passed'); assert.equal(all.detail, `${LESSONS.length} of ${LESSONS.length} passed`);
  // opened: on the first lesson that is not passed
  let s = openMenu(FIRST_CHOICE, false);
  s = tile(s, 'school', passed);
  const v = screen(s, passed);
  assert.equal(v.id, 'school'); assert.equal(v.title, 'Driving school'); assert.deepEqual(v.rows.map(r => r.id), LESSONS.map(l => l.id));
  assert.equal(v.rows[0]!.value, 'Passed · 5.2 s'); assert.equal(v.rows[1]!.value, 'Not passed'); assert.equal(v.rows[v.focus]!.id, 'braking');
  assert.equal(v.card.title, 'BRAKING'); assert.match(v.card.sub, /^STRAIGHT · Earth/); assert.deepEqual(v.card.lines, [LESSONS[1]!.task, LESSONS[1]!.tip]);
  assert.deepEqual(v.card.facts, [{ label: 'Bar', value: '42.0 m' }, { label: 'Best', value: 'Not passed yet' }]);
  const r = pressMenu(s, 'enter', passed);
  assert.equal(r.act, 'lesson'); assert.equal(r.lesson, 'braking'); assert.equal(r.state.choice, s.choice, 'the choice is as it was');
  // a lesson on a stage: its bar from the pace, as a time; with no pace to ask, as a share
  const corners = screen(keys(s, ['down', 'down', 'down'], passed).s, passed).card;
  assert.equal(corners.title, 'CORNERS'); assert.match(corners.sub, /^NORTH CUT SPRINT/); assert.equal(corners.facts[0]!.value, '2:22.9');
  assert.equal(screen(keys(s, ['down', 'down', 'down']).s).card.facts[0]!.value, '70% of the pace');
  assert.equal(pressMenu(s, 'back', passed).state.screen, 'home');
});

test('a best time on a card says which assists it was set with, where that is known', () => {
  const kept: MenuContext = { ...idle, best: () => '05:12.3', bestAids: () => 'TC Off · Anti-lag' }, old: MenuContext = { ...idle, best: () => '05:12.3' };
  const hub = hubOf(openMenu(FIRST_CHOICE, false));
  assert.deepEqual(screen(hub, kept).card.facts.slice(-2), [{ label: 'Best', value: '05:12.3' }, { label: 'Set with', value: 'TC Off · Anti-lag' }]);
  assert.equal(screen(hub, old).card.facts.some(f => f.label === 'Set with'), false);
  assert.equal(screen(hub, { ...idle, bestAids: () => 'Standard' }).card.facts.some(f => f.label === 'Set with'), false, 'no time, nothing to say');
  const stage = keys(hub, ['down', 'down', 'down', 'enter'], kept).s;
  assert.ok(screen(stage, kept).card.facts.some(f => f.label === 'Set with' && f.value === 'TC Off · Anti-lag'));
});
