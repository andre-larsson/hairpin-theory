// The menu (src/game/menu.ts), driven with keys: every screen's rows, a list to choose one from that chooses as the
// keys move and puts back on Esc, the screens where the driver sets things, the presets of the setup, and a long walk
// of random keys after which every state still makes sense.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { LESSONS, barOf } from '../src/game/school.ts';
import { choiceLine, clickMenu, garageOf, openMenu, pickBody, pictureOf, pressMenu, screenOf, slideMenu, type MenuContext, type MenuKey, type MenuState } from '../src/game/menu.ts';
import { DEFAULT_PREFS, FOV_STEPS, SHAKE_STEPS } from '../src/game/prefs.ts';
import { FIRST_CHOICE, choiceOf, paramsOf, practises, presetOf, recommendationOf, recommendedChoice, resolve, sameChoice, type Choice } from '../src/game/choice.ts';
import { RALLIES } from '../src/game/rally.ts';
import { WORLDS } from '../src/sim/environment.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, MOUNTAIN_STAGES, ROAD_STAGES, STAGES } from '../src/sim/stage.ts';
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
  const c = s.choice, t = tile(s, c.rally ? 'rally' : c.day && !c.track && !c.test ? 'day' : c.practice ? 'practice' : 'free', ctx), h = c.rally ? pressMenu(t, 'enter', ctx).state : t;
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
  assert.deepEqual(v.rows.map(r => r.id), ['drive', 'day', 'rally', 'free', 'practice', 'school', 'options', 'lab']);
  assert.deepEqual(v.rows.map(r => r.size), ['wide', 'tile', 'tile', 'tile', 'tile', 'tile', 'small', 'small']);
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
  assert.equal(at(['down']), 'day'); assert.equal(at(['down', 'right']), 'rally'); assert.equal(at(['down', 'right', 'right']), 'rally'); assert.equal(at(['down', 'right', 'down']), 'practice');
  assert.equal(at(['down', 'down', 'down']), 'school'); assert.equal(at(['down', 'right', 'down', 'down']), 'school'); assert.equal(at(['down', 'down', 'down', 'down']), 'options');
  assert.equal(at(['down', 'down', 'down', 'down', 'right']), 'lab'); assert.equal(at(['down', 'down', 'down', 'down', 'down']), 'options');
  assert.equal(at(['down', 'right', 'up']), 'drive'); assert.equal(at(['up']), 'drive'); assert.equal(at(['left']), 'drive'); assert.equal(at(['down', 'left']), 'day');
  // moving chooses nothing, so that the picture behind is not built again for each tile
  for (const list of [['down'], ['down', 'right'], ['down', 'down', 'right', 'down', 'left', 'up', 'up']] as MenuKey[][]) assert.equal(keys(s, list).s.choice, s.choice);
  assert.deepEqual(keys(s, ['back']).acts, [], 'with no run, Esc on the home goes nowhere');
  // each tile opens its screen, and Esc there comes back to the tile with the choice as it was
  for (const [id, to, title] of [['day', 'hub', 'Stage of the day'], ['rally', 'event', 'Rally'], ['free', 'hub', 'Time trial'], ['practice', 'hub', 'Practice'], ['school', 'school', 'Driving school'], ['options', 'options', 'Options'], ['lab', 'lab', 'Lab']] as const) {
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

test('a first visit: one tile that drives the sprint, and the way to the home, which has nothing under it', () => {
  const sprint = recommendedChoice({ ...FIRST_CHOICE, short: true }), s = openMenu(sprint, false, true, DEFAULT_PREFS, 'first'), v = screen(s);
  assert.equal(v.id, 'first'); assert.ok(v.tiles); assert.equal(v.card.title, ''); assert.equal(v.back, false);
  assert.deepEqual(v.rows.map(r => [r.id, r.size]), [['drive', 'wide'], ['menu', 'small']]); assert.equal(v.rows[v.focus]!.id, 'drive');
  assert.equal(v.rows[0]!.value, resolve(sprint).def.name); assert.match(v.rows[0]!.tag, /sprint/i);
  // Enter drives the sprint as it is; no key but ↓ moves, and Esc does nothing
  const d = pressMenu(s, 'enter', idle);
  assert.equal(d.act, 'drive'); assert.ok(sameChoice(d.state.choice, sprint)); assert.ok(resolve(d.state.choice).def.km < resolve(FIRST_CHOICE).def.km / 2);
  for (const k of ['up', 'left', 'right', 'back'] as const) { const r = pressMenu(s, k, idle); assert.equal(r.act, 'none'); assert.equal(focused(r.state).id, 'drive'); }
  const m = keys(s, ['down']).s;
  assert.equal(focused(m).id, 'menu'); assert.equal(focused(keys(m, ['up']).s).id, 'drive');
  const home = keys(m, ['enter']).s;
  assert.equal(home.screen, 'home'); assert.equal(home.opened.length, 0); assert.equal(pressMenu(home, 'back', idle).act, 'none');
  // the sprint was to begin with: the home has the stage whole, as recommended
  assert.ok(sameChoice(home.choice, recommendedChoice(FIRST_CHOICE))); assert.equal(home.preset, 'recommended');
  // a full stage is not called a sprint
  assert.equal(screen(openMenu(FIRST_CHOICE, false, true, DEFAULT_PREFS, 'first')).rows[0]!.tag, '');
});

test('what is driven: its rows, START first, and the pause over a run', () => {
  const s = hubOf(openMenu(FIRST_CHOICE, false)), v = screen(s);
  assert.deepEqual(v.rows.map(r => r.label), ['Start', 'World', 'Stage', 'Car', 'Setup', 'Assists', 'Weather', 'Time of day', 'Mode']);
  assert.equal(v.rows[v.focus]!.id, 'start'); assert.ok(v.rows[v.focus]!.action); assert.equal(v.card.title, 'NORTH CUT');
  assert.deepEqual(keys(s, ['enter']).acts, ['drive']);
  // its card is the briefing: the route's stage, the car, the best time, the world in figures and, in a line, how it
  // drives; a custom world and a dome's air have no such line
  assert.deepEqual(v.card.facts.map(f => f.label), ['Car', 'Best']); assert.equal(v.card.lines.length, 2); assert.match(v.card.lines[0]!, /^Earth · 9\.81 m\/s²/);
  const moonCard = screen(hubOf(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false))).card;
  assert.match(moonCard.lines[0]!, /^Moon · 1\.62 m\/s²/); assert.match(moonCard.lines[1]!, /no air/); assert.notEqual(moonCard.lines[1], v.card.lines[1]);
  assert.equal(screen(hubOf(openMenu({ ...FIRST_CHOICE, gravity: 5 }, false))).card.lines.length, 1);
  assert.equal(screen(hubOf(openMenu({ ...FIRST_CHOICE, world: 'moon', stage: COURSES.indexOf(DOME_STAGES[0]!) }, false))).card.lines.length, 1);
  // ↑ ↓ go round past the ends
  assert.equal(focused(keys(s, ['up']).s).id, 'mode'); assert.equal(focused(keys(s, down(9)).s).id, 'start');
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
  const moon = keys(tile(home, 'free', busy), ['down', 'right'], busy).s;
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
  assert.deepEqual([...new Set(v.rows.slice(3).map(r => r.label))], ['Stage', 'On the Moon', 'Under a dome', 'Your own', 'Test track']);
  assert.equal(v.rows[v.focus]!.value, 'NORTH CUT'); assert.ok(v.rows[v.focus]!.current);
  // (the tiles stand two by two: down from the first is the third)
  s = keys(s, ['down']).s;
  assert.equal(resolve(s.choice).def.id, open[2]!.id, 'moving chose it');
  assert.equal(screen(s).footer.split(' · ')[1], open[2]!.name, 'and the foot of the screen says so');
  const put = keys(s, ['back']).s;
  assert.equal(put.screen, 'hub'); assert.equal(focused(put).id, 'stage'); assert.equal(resolve(put.choice).def.id, 'north-cut');
  const kept = keys(s, ['enter']).s;
  assert.equal(kept.screen, 'hub'); assert.equal(resolve(kept.choice).def.id, open[2]!.id);
  // the direction steps, and the stage stays: Esc puts that back too
  const back = keys(hub, ['enter', 'up', 'enter']).s;
  assert.equal(focused(back).value, 'Reverse'); assert.equal(resolve(back.choice).def.id, 'north-cut-reverse');
  // the length steps to the sprint, whose rows say its length; Esc puts that back too
  const sprint = keys(hub, ['enter', 'up', 'right', 'enter']).s;
  assert.equal(focused(sprint).id, 'length'); assert.equal(focused(sprint).value, 'Sprint'); assert.equal(resolve(sprint.choice).def.id, 'north-cut-sprint');
  assert.match(screen(sprint).rows.find(r => r.id === 'course:north-cut')!.detail, /^2\.2 km/); assert.match(screen(sprint).rows.find(r => r.id === 'course:crater-ring')!.detail, /^2\.6 km/);
  assert.match(screen(sprint).footer, /NORTH CUT SPRINT · 2\.2 km/);
  assert.equal(keys(sprint, ['back']).s.choice.short, false);
  // the test tracks, at the foot of the list, on the ground that the row above the list steps through
  const ground = keys(hub, ['enter', 'up', 'right', 'right', 'enter']).s;
  assert.equal(focused(ground).id, 'ground'); assert.equal(focused(ground).value, 'Regolith', 'this hub is on the Moon, whose loose ground is regolith'); assert.equal(ground.choice.ground, 'gravel');
  const strip = keys(ground, ['down', 'down', 'down', 'down', 'down', 'down', 'left']).s;
  assert.equal(focused(strip).id, 'test:strip'); assert.ok(focused(strip).current); assert.equal(resolve(strip.choice).def.id, 'test-strip-gravel');
  assert.match(focused(strip).detail, /^1\.2 km · regolith/); assert.match(screen(strip).card.note, /100 km\/h/); assert.match(screen(strip).footer, /STRAIGHT · 1\.2 km of regolith/);
  // a stage chosen after it leaves the test track
  assert.equal(resolve(keys(strip, ['up']).s.choice).def.test, undefined);
  // the lab, from the home: a part off, said on its tile, kept in the choice and in its address
  const lab = keys(to(openMenu(FIRST_CHOICE, false), 'lab'), ['enter', 'left']).s;
  assert.equal(lab.screen, 'lab'); assert.equal(focused(lab).id, 'damage'); assert.equal(focused(lab).value, 'Off'); assert.equal(lab.choice.lab, 'damage');
  assert.deepEqual(screen(lab).rows.map(r => r.id), ['damage', 'heat', 'air', 'lag', 'done']);
  const two = keys(lab, ['down', 'down', 'left', 'back']).s;
  assert.equal(two.screen, 'home'); assert.equal(two.choice.lab, 'damage.air'); assert.equal(focused(two).value, 'No damage, no air on the body');
  assert.equal(keys(two, ['enter', 'right']).s.choice.lab, 'air');
  assert.equal(keys(back, ['back']).s.choice.reverse, false);
  // under a dome every car runs: the note says so
  const dome = keys(hub, ['enter', 'down', 'down', 'down', 'right']).s;
  assert.equal(resolve(dome.choice).def.id, 'crater-ring'); assert.match(screen(dome).card.note, /every car runs/);
  // the cars on the Moon: three struck with the reason; moving to one chooses nothing and the card says why
  let car = keys(to(openMenu(moon, false), 'car'), ['enter']).s;
  const cars = screen(car);
  assert.deepEqual(cars.rows.map(r => r.id), [...VEHICLES.map(x => 'car:' + x.id), 'own']);
  assert.deepEqual(cars.rows.slice(0, -1).map(r => !!r.off), VEHICLES.map(x => x.id !== 'electric'));
  assert.equal(cars.rows[cars.focus]!.id, 'car:electric');
  // under the cars, the driver's own: not built yet, it is the car that is chosen, as built
  car = keys(car, ['down']).s;
  assert.equal(focused(car).id, 'own'); assert.equal(focused(car).value, 'Not built yet'); assert.equal(car.choice.car, 'electric'); assert.equal(screen(car).card.title, VEHICLES.find(x => x.id === 'electric')!.name);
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
  // from a time trial on a stage the other way: the home's Rally tile, its list (the rallies alone), and on to its hub
  const trial = { ...FIRST_CHOICE, stage: 2, reverse: true };
  let s = tile(openMenu(trial, false), 'rally');
  const v = screen(s);
  assert.equal(v.title, 'Rally'); assert.deepEqual(v.rows.map(r => r.id), RALLIES.map(x => 'rally:' + x.id));
  assert.equal(s.choice.rally, RALLIES[0]!.id); assert.equal(s.choice.reverse, false);
  assert.ok(v.card.lines.length === 1 + RALLIES[0]!.loops.length && v.card.lines[0] === RALLIES[0]!.about && v.card.facts.some(f => f.label === 'Rivals'));
  s = keys(s, ['enter']).s;
  // a rally's hub has a row for which rally: ← → step through them, Enter opens their list and Enter there comes back
  assert.deepEqual(screen(s).rows.map(r => r.label), ['Start', 'Rally', 'World', 'Stage', 'Car', 'Setup', 'Assists', 'Weather', 'Time of day']);
  const row = to(s, 'event');
  assert.equal(focused(row).value, RALLIES[0]!.name); assert.equal(keys(row, ['right']).s.choice.rally, RALLIES[1]!.id); assert.equal(keys(row, ['left']).s.choice.rally, RALLIES[RALLIES.length - 1]!.id);
  const listed = keys(row, ['enter', 'down', 'enter']).s;
  assert.equal(listed.screen, 'hub'); assert.equal(focused(listed).id, 'event'); assert.equal(listed.choice.rally, RALLIES[1]!.id);
  // back on the home, Free drive is the time trial as it was left; its hub has no such row
  const free = tile(keys(s, ['back']).s, 'free');
  assert.deepEqual([free.choice.rally, free.choice.stage, free.choice.reverse], ['', 2, true]); assert.ok(!screen(free).rows.some(r => r.id === 'event'));
  // the stage of the day
  const day = tile(openMenu(FIRST_CHOICE, false), 'day');
  assert.equal(day.choice.day, '2026-12-08'); assert.ok(!screen(day).rows.some(r => r.id === 'event'));
  const st = to(day, 'stage');
  assert.match(focused(st).off, /same for everyone/); assert.equal(screen(st).card.note, focused(st).off);
  assert.equal(keys(st, ['enter']).s.screen, 'hub', 'Enter on a struck row does nothing');
  // a rally's stages are there to read: moving chooses nothing
  const rally = keys(to(openMenu({ ...FIRST_CHOICE, rally: RALLIES[0]!.id }, false), 'stage'), ['enter']).s, rv = screen(rally);
  assert.equal(rv.rows.length, RALLIES[0]!.loops.flat().length);
  assert.deepEqual(rv.rows.filter(r => r.group).map(r => r.group), RALLIES[0]!.loops.map((_, i) => `Section ${i + 1}`));
  assert.ok(sameChoice(keys(rally, ['down', 'down']).s.choice, rally.choice));
});

test('the map: ← → in order of distance, ↑ to the custom world and back; Enter keeps or sets the custom world, Esc leaves the world as it was', () => {
  let s = keys(to(openMenu(FIRST_CHOICE, false), 'world'), ['enter']).s;
  assert.equal(screen(s).chart!.focus, 'earth');
  // the card has a button that says what Enter does, for a pointer: here and on no other screen
  assert.equal(screen(s).confirm, 'Choose Earth'); assert.equal(screen(keys(s, ['right']).s).confirm, 'Choose Moon'); assert.equal(screen(keys(s, ['up']).s).confirm, 'Set the custom world');
  assert.equal(screen(openMenu(FIRST_CHOICE, false)).confirm, ''); assert.equal(screen(hubOf(openMenu(FIRST_CHOICE, false))).confirm, '');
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
  assert.deepEqual(screen(u).rows.filter(r => r.group).map(r => r.group), ['The car on Earth', 'Aero', 'Setup']);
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
  // down the first column of the tiles: three pairs of stages, the two under a dome, then the own stage
  s = keys(s, ['down', 'down', 'down', 'down', 'enter'], ctx).s;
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

test('the result of a time trial: the time as its title, each split against the best before the run, and Retry, Next stage, Watch replay and Main menu', () => {
  // the times written as whole tenths, so that the differences below are sums done by hand
  const clock = (t: number): string => t.toFixed(1), delta = (t: number): string => (t < 0 ? '−' : '+') + Math.abs(t).toFixed(1);
  const fin = { time: 250.5, penalty: 5, splits: [80, 170.25], was: { time: 252, splits: [81.5, 169] }, fresh: true, note: '', standings: [{ name: 'A. RIVAL', time: 249, you: false }, { name: 'YOU', time: 250.5, you: true }], clock, delta };
  const ctx: MenuContext = { ...idle, finish: fin };
  const s = openMenu(FIRST_CHOICE, false, false, DEFAULT_PREFS, 'result'), v = screen(s, ctx);
  assert.equal(v.id, 'result'); assert.equal(v.title, '250.5'); assert.equal(v.sub, 'A new best · −1.5'); assert.ok(v.back);
  assert.deepEqual(v.rows.map(r => r.id), ['retry', 'next', 'replay', 'home']); assert.equal(v.rows[v.focus]!.id, 'retry'); assert.ok(v.rows[0]!.action);
  assert.deepEqual(v.card.facts, [{ label: 'Time', value: '250.5' }, { label: 'Penalties in it', value: '5 s' }, { label: 'The best before', value: '252.0' }]);
  // 80 − 81.5, 170.25 − 169, 250.5 − 252
  assert.deepEqual(v.card.table.map(r => r.cells), [['', 'Time', 'Best'], ['Split 1', '80.0', '−1.5'], ['Split 2', '170.3', '+1.3'], ['Finish', '250.5', '−1.5'], ['Standings'], ['1 · A. RIVAL', '249.0', ''], ['2 · YOU', '250.5', '']]);
  assert.deepEqual(v.card.table.map(r => r.mark), [false, false, false, false, false, false, true]);
  // slower than the best; a first time; a best from before splits were kept; a run that keeps none
  assert.equal(screen(s, { ...idle, finish: { ...fin, time: 255, fresh: false } }).sub, '+3.0 on the best, 252.0');
  const first = screen(s, { ...idle, finish: { ...fin, was: null } });
  assert.equal(first.sub, 'A first best time'); assert.deepEqual(first.card.table.slice(0, 3).map(r => r.cells), [['Split 1', '80.0'], ['Split 2', '170.3'], ['Finish', '250.5']]);
  const old = screen(s, { ...idle, finish: { ...fin, was: { time: 252, splits: [] } } });
  assert.deepEqual(old.card.table[0]!.cells, ['Split 1', '80.0']); assert.equal(old.card.facts[2]!.value, '252.0');
  const kept = screen(s, { ...idle, finish: { ...fin, was: null, fresh: false, note: 'No best time is kept.' } });
  assert.equal(kept.sub, ''); assert.equal(kept.card.note, 'No best time is kept.');
  // Retry starts it again, the replay is asked for, and Esc puts the result away
  assert.deepEqual(keys(s, ['enter'], ctx).acts, ['restart']); assert.deepEqual(keys(s, ['down', 'down', 'enter'], ctx).acts, ['replay']); assert.deepEqual(keys(s, ['back'], ctx).acts, ['back']);
  // Next stage drives the stage after this one in the list, with the same car on the same world; after the last, the first
  const next = pressMenu(pressMenu(s, 'down', ctx).state, 'enter', ctx), list = [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES, ...DOME_STAGES];
  assert.equal(next.act, 'drive'); assert.equal(resolve(next.state.choice).def.id, list[1]!.id); assert.equal(v.rows[1]!.value, list[1]!.name);
  assert.equal(next.state.choice.car, FIRST_CHOICE.car); assert.equal(next.state.choice.world, FIRST_CHOICE.world);
  let c = FIRST_CHOICE; const ids = [resolve(c).def.id];
  for (let i = 0; i < list.length; i++) { c = pressMenu(pressMenu(openMenu(c, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state, 'enter', ctx).state.choice; ids.push(resolve(c).def.id); }
  assert.deepEqual(ids, [...list.map(d => d.id), list[0]!.id]);
  // on Titan its landform is in the round, and a test track goes to the next test track
  const titan = pressMenu(pressMenu(openMenu({ ...FIRST_CHOICE, world: 'titan', stage: COURSES.indexOf(ROAD_STAGES[ROAD_STAGES.length - 1]!) }, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state, 'enter', ctx).state.choice;
  assert.equal(titan.land, LAND_STAGES.find(d => d.world === 'titan')!.id);
  const track = screen(openMenu({ ...FIRST_CHOICE, test: 'strip' }, false, false, DEFAULT_PREFS, 'result'), ctx).rows[1]!;
  assert.equal(track.off, ''); assert.equal(pressMenu(pressMenu(openMenu({ ...FIRST_CHOICE, test: 'strip' }, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state, 'enter', ctx).state.choice.test, 'jumps');
  // the stage of the day and a stage of the driver's own have none after them: the row is struck and Enter does nothing
  for (const one of [{ ...FIRST_CHOICE, day: '2026-12-08' }, { ...FIRST_CHOICE, track: 'gravel' as const }]) {
    const d = pressMenu(openMenu(one, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state;
    assert.ok(focused(d, ctx).off); assert.equal(pressMenu(d, 'enter', ctx).act, 'none'); assert.ok(sameChoice(pressMenu(d, 'enter', ctx).state.choice, one));
  }
  // Main menu is one way: the home, with nothing under it
  const home = keys(s, ['up', 'enter'], ctx).s;
  assert.equal(home.screen, 'home'); assert.equal(home.opened.length, 0); assert.equal(pressMenu(home, 'back', ctx).act, 'none');
  // and a walk from the result: it stays a screen with its keys on a row, and asks for each of its acts
  const R = rng(5), all: MenuKey[] = ['up', 'down', 'left', 'right', 'enter', 'back'], asked = new Set<string>();
  let w = s;
  for (let i = 0; i < 1500; i++) {
    const u = screenOf(w, ctx), way = [...w.opened.map(o => o.screen), w.screen];
    assert.ok(u.focus >= 0 && u.focus < u.rows.length, `${i}: ${u.id}`); assert.ok(way[0] === 'result' || way[0] === 'home', `${i}: ${way.join()}`); assert.ok(way.lastIndexOf('result') <= 0);
    const r = R() < 0.1 ? clickMenu(w, Math.floor(R() * u.rows.length), 0, ctx) : pressMenu(w, all[Math.floor(R() * all.length)]!, ctx);
    asked.add(r.act);
    w = r.act === 'none' && (r.state.screen === 'result' || i % 50) ? r.state : s;
  }
  for (const act of ['restart', 'replay', 'back', 'drive']) assert.ok(asked.has(act), `the walk asked for ${act}`);
});

test('the result of a lesson: the verdict as its title, and Retry, Next lesson, Driving school and Main menu', () => {
  const first = LESSONS[0]!, last = LESSONS[LESSONS.length - 1]!;
  const ctx = (lesson: string, passed: boolean): MenuContext => ({ ...idle, verdict: { lesson, passed, text: passed ? 'Passed · 3.9 s (the bar is 4.5 s)' : 'Not yet · 5.1 s, and the bar is 4.5 s' } });
  const s = openMenu(FIRST_CHOICE, false, false, DEFAULT_PREFS, 'result'), won = ctx(first.id, true), v = screen(s, won);
  assert.equal(v.title, 'Passed'); assert.equal(v.sub, '3.9 s (the bar is 4.5 s)'); assert.equal(v.card.title, first.name); assert.deepEqual(v.card.lines, [first.task]);
  assert.deepEqual(v.rows.map(r => r.id), ['retry', 'next', 'school', 'home']); assert.equal(v.rows[1]!.value, LESSONS[1]!.name);
  // passed, the next lesson is the screen's action; not yet, Retry is
  assert.deepEqual(v.rows.map(r => r.action), [false, true, false, false]);
  const lost = screen(s, ctx(first.id, false));
  assert.equal(lost.title, 'Not yet'); assert.equal(lost.sub, '5.1 s, and the bar is 4.5 s'); assert.deepEqual(lost.rows.map(r => r.action), [true, false, false, false]);
  // Retry drives it again; Next lesson asks for the lesson after it
  assert.deepEqual(keys(s, ['enter'], won).acts, ['restart']);
  const next = pressMenu(pressMenu(s, 'down', won).state, 'enter', won);
  assert.equal(next.act, 'lesson'); assert.equal(next.lesson, LESSONS[1]!.id);
  // after the last lesson there is none: the row is struck, and Retry is the action though it passed
  const end = screen(s, ctx(last.id, true));
  assert.ok(end.rows[1]!.off); assert.deepEqual(end.rows.map(r => r.action), [true, false, false, false]);
  assert.equal(pressMenu(pressMenu(s, 'down', ctx(last.id, true)).state, 'enter', ctx(last.id, true)).act, 'none');
  // the school's list, on the lesson, over the home with nothing under that; Esc there is the home
  const school = keys(s, ['down', 'down', 'enter'], won).s;
  assert.equal(school.screen, 'school'); assert.equal(focused(school, won).id, first.id); assert.deepEqual(school.opened.map(o => o.screen), ['home']);
  const home = keys(school, ['back'], won).s;
  assert.equal(home.screen, 'home'); assert.equal(focused(home, won).id, 'school'); assert.equal(pressMenu(home, 'back', won).act, 'none');
  assert.equal(keys(s, ['up', 'enter'], won).s.screen, 'home');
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

test('a time trial\'s stages are tiles, each with the picture of its course on the world chosen; there is a picture for each, and the domes say what they are', () => {
  const st = keys(to(openMenu(FIRST_CHOICE, false), 'stage'), ['enter']).s, v = screen(st);
  assert.ok(v.tiles); assert.equal(focused(st).id, 'course:north-cut'); assert.equal(focused(st).picture, 'north-cut.earth'); assert.equal(v.card.picture, undefined);
  assert.deepEqual(v.rows.slice(0, 3).map(r => [r.id, r.size]), [['direction', 'small'], ['length', 'small'], ['ground', 'small']]);
  assert.ok(v.rows.slice(3).every(r => r.size === 'tile')); assert.ok(v.rows.every(r => !r.group));
  // what each is, on its tile: the two under a dome say so
  assert.deepEqual(v.rows.filter(r => r.label === 'Under a dome').map(r => r.value), DOME_STAGES.map(d => d.name));
  assert.deepEqual(v.rows.filter(r => r.label === 'Test track').length, 3); assert.equal(v.rows.find(r => r.id === 'own')!.picture, undefined);
  // the keys move in two directions and choose as they go; Enter on the small tiles changes how the stages are driven
  const right = keys(st, ['right']).s, down = keys(st, ['down']).s;
  assert.equal(focused(right).id, v.rows[4]!.id); assert.equal(resolve(right.choice).def.id, v.rows[4]!.id.slice(7)); assert.equal(focused(down).id, v.rows[5]!.id);
  const up = keys(st, ['up']).s;
  assert.equal(focused(up).id, 'direction'); assert.equal(focused(keys(up, ['right']).s).id, 'length'); assert.equal(keys(up, ['right']).s.choice.reverse, false);
  assert.equal(keys(up, ['enter']).s.choice.reverse, true); assert.equal(keys(up, ['enter']).s.screen, 'stage');
  // on another world the pictures are that world's, and a landform's its own
  const moon = keys(to(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false), 'stage'), ['enter']).s, mv = screen(moon);
  assert.equal(focused(moon).picture, 'north-cut.moon'); assert.equal(mv.rows.find(r => r.id === 'land:crater-rim')!.picture, 'crater-rim.moon'); assert.equal(mv.rows.find(r => r.id === 'land:crater-rim')!.label, 'On the Moon');
  for (const c of [{ ...FIRST_CHOICE, reverse: true }, { ...FIRST_CHOICE, short: true }, { ...FIRST_CHOICE, short: true, reverse: true }]) assert.equal(pictureOf(resolve(c).def, 'mars'), 'north-cut.mars', resolve(c).def.id);
  assert.equal(pictureOf(resolve({ ...FIRST_CHOICE, world: 'moon', land: 'crater-rim' }).def, 'titan'), 'crater-rim.moon');
  assert.equal(pictureOf(resolve({ ...FIRST_CHOICE, test: 'strip' }).def, 'earth'), ''); assert.equal(pictureOf(resolve({ ...FIRST_CHOICE, track: 'gravel' }).def, 'earth'), '');
  // a file for each course on each world and for each landform on its own, and none besides
  const files = readdirSync(new URL('../src/pictures/', import.meta.url)).map(f => f.replace(/\.jpg$/, '')).sort();
  // and one more for each in every weather and at every hour that is offered there (written out: rain and fog on
  // Earth's open courses, with no rain on snow; dust on Mars's; a low sun and night on the open courses of the four
  // worlds that turn), named for them
  const open = COURSES.filter(d => !d.dome).map(d => d.id), turning = ['earth', 'moon', 'mars', 'titan'], later = ['low', 'night'], all = ['day', ...later];
  const inWeather = [
    ...turning.flatMap(w => [...open.map(id => `${id}.${w}`), ...LAND_STAGES.filter(d => d.world === w).map(d => `${d.id}.${w}`)].flatMap(p => later.map(h => `${p}.clear.${h}`))),
    ...open.flatMap(id => all.flatMap(h => [`${id}.earth.fog.${h}`, ...(id === 'frost-line' ? [] : [`${id}.earth.rain.${h}`]), `${id}.mars.dust.${h}`])),
  ];
  assert.deepEqual(files, [...WORLDS.flatMap(w => COURSES.map(d => `${d.id}.${w.id}`)), ...LAND_STAGES.map(d => `${d.id}.${d.world}`), ...VEHICLES.map(v => 'car.' + v.id), ...inWeather].sort());
  // a tile's picture follows the weather and the hour chosen, as its stage has them: a dome's stays as it is
  const wet = screen(keys(to(openMenu({ ...FIRST_CHOICE, weather: 'rain', hour: 'night' }, false), 'stage'), ['enter']).s).rows;
  assert.equal(wet.find(r => r.id === 'course:north-cut')!.picture, 'north-cut.earth.rain.night'); assert.equal(wet.find(r => r.id === 'course:frost-line')!.picture, 'frost-line.earth.clear.night');
  assert.equal(wet.find(r => r.id === 'course:crater-ring')!.picture, 'crater-ring.earth');
  for (const w of WORLDS) for (const weather of ['clear', 'rain', 'fog', 'dust'] as const) for (const hour of ['day', 'low', 'night'] as const) for (const r of screen(keys(to(openMenu({ ...FIRST_CHOICE, world: w.id, car: 'electric', weather, hour }, false), 'stage'), ['enter']).s).rows) if (r.picture) assert.ok(files.includes(r.picture), r.picture);
  // each car's card has the car's picture, and the driver's own the picture of the car it is built from
  const cars = keys(to(openMenu({ ...FIRST_CHOICE, car: VEHICLES[1]!.id }, false), 'car'), ['enter']).s;
  assert.equal(screen(cars).card.picture, 'car.' + VEHICLES[1]!.id);
  for (const v of VEHICLES) assert.equal(screen({ ...cars, focus: 'car:' + v.id }).card.picture, 'car.' + v.id);
  assert.equal(screen({ ...cars, focus: 'own' }).card.picture, 'car.' + VEHICLES[1]!.id);
  // each world's card on the chart has a picture of that world, and a world of the driver's own the one it is based on
  const chart = keys(to(openMenu({ ...FIRST_CHOICE, world: 'mars', car: 'electric' }, false), 'world'), ['enter']).s;
  assert.equal(chart.screen, 'map');
  for (const w of WORLDS) { const p = screen({ ...chart, focus: w.id }).card.picture ?? ''; assert.ok(p.endsWith('.' + w.id) && files.includes(p), w.id + ': ' + p); }
  // every tile's picture on every world is one of them
  for (const w of WORLDS) for (const r of screen(keys(to(openMenu({ ...FIRST_CHOICE, world: w.id, car: 'electric' }, false), 'stage'), ['enter']).s).rows) if (r.picture) assert.ok(files.includes(r.picture), r.picture);
  // a rally's stages are rows to read, with the stage's picture on the card
  const rally = keys(to(openMenu({ ...FIRST_CHOICE, rally: RALLIES[0]!.id }, false), 'stage'), ['enter']).s;
  assert.equal(screen(rally).tiles, false); assert.ok(files.includes(screen(rally).card.picture ?? ''));
});

test('the driver\'s own cars: up to three, each kept as it was built, and the garage is the one that was kept', () => {
  const first = VEHICLES[0]!, third = VEHICLES[2]!, ids = (s: MenuState): string[] => screen(s).rows.map(r => r.id).filter(id => id.startsWith('own'));
  // one built: more power on the first car
  const one = keys(keys(to(openMenu(FIRST_CHOICE, false), 'car'), ['enter', 'up', 'enter', 'down', 'down', 'right']).s, ['down', 'down', 'down', 'enter']).s;
  assert.equal(one.screen, 'hub'); assert.deepEqual(one.cars, [{ car: first.id, mass: 1, power: one.choice.power, grip: 1 }]); assert.ok(one.choice.power > 1);
  // the second: from the cars, on the place under the first; it starts as the chosen car as built, and is built on the third car, lighter
  const list = keys(one, ['enter']).s;
  assert.deepEqual(ids(list), ['own', 'own:2']);
  const place = keys(list, ['down', 'enter']).s;
  assert.equal(place.screen, 'build'); assert.deepEqual([place.choice.car, place.choice.mass, place.choice.power, place.choice.grip], [first.id, 1, 1, 1]);
  const two = keys(place, ['right', 'right', 'down', 'left']).s;
  assert.equal(two.choice.car, third.id); assert.ok(two.choice.mass < 1); assert.equal(two.choice.power, 1);
  assert.deepEqual(two.cars, [one.cars[0], { car: third.id, mass: two.choice.mass, power: 1, grip: 1 }], 'the first is as it was');
  // the cars then: both, and a place for a third; each chosen is its own build, and only it is the one driven
  const both = keys(keys(two, ['up', 'enter']).s, ['enter']).s, rows = screen(both).rows;
  assert.deepEqual(ids(both), ['own', 'own:2', 'own:3']); assert.equal(focused(both).id, 'own:2');
  assert.deepEqual(rows.slice(4).map(r => [r.value, r.current]), [[first.name, false], [third.name, true], ['Not built yet', false]]);
  const up = keys(both, ['up']).s;
  assert.deepEqual([up.choice.car, up.choice.mass, up.choice.power], [first.id, 1, one.choice.power]); assert.deepEqual(screen(up).rows.slice(4).map(r => r.current), [true, false, false]);
  assert.notEqual(resolve(up.choice).key, resolve(two.choice).key);
  // a third, and then no place for more
  const three = keys(keys(both, ['down', 'enter', 'down', 'down', 'down', 'right']).s, ['down', 'down', 'enter']).s;
  assert.equal(three.screen, 'hub'); assert.equal(three.cars.length, 3); assert.deepEqual(ids(keys(three, ['enter']).s), ['own', 'own:2', 'own:3']); assert.ok(three.choice.grip > 1);
  // the hub's row goes through the four as built and the three
  const seen: string[] = []; let h = three;
  for (let i = 0; i < 7; i++) { h = keys(h, ['right']).s; seen.push(focused(h).value); }
  assert.equal(seen.filter(v => v.startsWith('Your car · ')).length, 3); assert.equal(new Set(seen.map((v, i) => v + '/' + JSON.stringify(garageOf(keys(three, Array<MenuKey>(i + 1).fill('right')).s.choice)))).size, 7);
  // a later visit: the menu opened with the cars that were kept has them, whatever is chosen; a choice that is one of them is that one
  const later = openMenu(FIRST_CHOICE, false, false, DEFAULT_PREFS, '', three.cars);
  assert.deepEqual(later.cars, three.cars); assert.deepEqual(ids(keys(to(later, 'car'), ['enter']).s), ['own', 'own:2', 'own:3']);
  assert.equal(openMenu({ ...FIRST_CHOICE, ...three.cars[1]! }, false, false, DEFAULT_PREFS, '', three.cars).slot, 1);
  // a choice with a build that is not among them is kept too: in a place not built yet, else in the first's
  const fresh = { ...FIRST_CHOICE, grip: 1.1 };
  assert.deepEqual(openMenu(fresh, false, false, DEFAULT_PREFS, '', one.cars).cars, [one.cars[0], garageOf(fresh)]);
  assert.deepEqual(openMenu(fresh, false, false, DEFAULT_PREFS, '', three.cars).cars, [garageOf(fresh), three.cars[1], three.cars[2]]);
});

test('a car of the driver\'s own: a fifth car, one of the four built otherwise, kept while a car as built is chosen', () => {
  const hub = to(openMenu(FIRST_CHOICE, false), 'car'), first = VEHICLES[0]!, second = VEHICLES[1]!;
  assert.equal(focused(hub).value, first.name);
  // the fifth row opens the build, on the car it is based on
  const b = keys(hub, ['enter', 'up', 'enter']).s, v = screen(b);
  assert.equal(v.id, 'build'); assert.deepEqual(v.rows.map(r => r.id), ['based', 'build:mass', 'build:power', 'build:grip', 'reset', 'done']);
  assert.equal(v.rows[0]!.value, first.name); assert.ok(v.rows.slice(1, 4).every(r => r.value === 'Standard' && r.gauge && r.gauge.at === r.gauge.built));
  assert.equal(v.card.title, first.name);
  // the setup has none of it
  assert.ok(!screen(keys(to(openMenu(FIRST_CHOICE, false), 'setup'), ['enter']).s).rows.some(r => r.id.startsWith('build:')));
  // more power: the card's power is the car's as built times the step, and the best time's key is another
  const more = keys(b, ['down', 'down', 'right']).s, kw = (c: typeof v.card): number => parseFloat(c.facts[0]!.value);
  assert.ok(more.choice.power > 1); assert.ok(Math.abs(kw(screen(more).card) / kw(v.card) - more.choice.power) < 0.01); assert.notEqual(resolve(more.choice).key, resolve(FIRST_CHOICE).key);
  // based on another car: the build stays
  const other = keys(more, ['up', 'up', 'right']).s;
  assert.equal(other.choice.car, second.id); assert.equal(other.choice.power, more.choice.power); assert.equal(screen(other).card.title, second.name);
  // Done goes to what is driven, whose row says it is yours
  const done = keys(other, ['up', 'enter']).s;
  assert.equal(done.screen, 'hub'); assert.equal(focused(done).id, 'car'); assert.equal(focused(done).value, `Your car · ${second.name}`);
  // the list: yours is the one chosen, and the four are as built; choosing one of them leaves yours in the garage
  const cars = keys(done, ['enter']).s, rows = screen(cars).rows;
  assert.equal(focused(cars).id, 'own'); assert.deepEqual(rows.map(r => r.current), [false, false, false, false, true, false]); assert.equal(rows[4]!.value, second.name);
  // once it is built there is a place for another, not built yet
  assert.deepEqual(rows.slice(4).map(r => [r.id, r.label, r.value]), [['own', 'Your car', second.name], ['own:2', 'Your car 2', 'Not built yet']]);
  const built = keys(cars, ['up', 'up', 'up']).s;
  assert.equal(focused(built).id, 'car:' + second.id); assert.equal(built.choice.car, second.id); assert.deepEqual([built.choice.mass, built.choice.power, built.choice.grip], [1, 1, 1]);
  assert.deepEqual(screen(built).rows.map(r => r.current), [false, true, false, false, false, false]); assert.equal(resolve(built.choice).key, resolve({ ...FIRST_CHOICE, car: second.id }).key);
  const back = keys(built, ['down', 'down', 'down']).s;
  assert.equal(focused(back).id, 'own'); assert.equal(back.choice.power, more.choice.power); assert.equal(back.choice.car, second.id);
  // on the hub ← → go through the four as built and yours
  const kept = keys(built, ['enter']).s, seen: string[] = [];
  let h = kept;
  for (let i = 0; i < 5; i++) { h = keys(h, ['right']).s; seen.push(focused(h).value); }
  assert.deepEqual(seen, [VEHICLES[2]!.name, VEHICLES[3]!.name, `Your car · ${second.name}`, first.name, second.name]);
  // Reset is the car as built: there is no car of your own then, and the hub's row goes through the four
  const reset = keys(other, ['down', 'down', 'down', 'down', 'enter']).s;
  assert.equal(reset.screen, 'build'); assert.deepEqual([reset.choice.mass, reset.choice.power, reset.choice.grip], [1, 1, 1]);
  assert.equal(screen(keys(reset, ['back']).s).rows[4]!.value, 'Not built yet');
  // on the Moon a car of your own on an engine cannot be chosen
  const moon = keys(to(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false), 'car'), ['enter']).s;
  const struck = screen({ ...moon, cars: [{ car: first.id, mass: 1, power: 1.25, grip: 1 }] }).rows[4]!;
  assert.match(struck.off, /oxygen/);
});

test('a struck row does not step, a number between the steps goes to the step past it, and more air on a world with none is not a custom world', () => {
  // on Earth there is nothing to set the car up for: the row is struck, and ← →, a click and the keys leave it
  const setup = keys(to(openMenu(FIRST_CHOICE, false), 'setup'), ['enter', 'down']).s;
  assert.equal(focused(setup).id, 'gravity'); assert.ok(focused(setup).off); assert.equal(focused(setup).steps, false);
  for (const k of ['left', 'right'] as const) assert.equal(pressMenu(setup, k, idle).state.choice.setUp, FIRST_CHOICE.setUp);
  assert.equal(clickMenu(setup, screen(setup).focus, 0, idle).state.choice.setUp, FIRST_CHOICE.setUp);
  assert.equal(resolve(pressMenu(setup, 'left', idle).state.choice).key, resolve(FIRST_CHOICE).key, 'the best time stays under its key');
  // an address's ?mass=1.1 is between 100% and 120%: the row says it, → is heavier and ← lighter
  const heavy = keys(to(openMenu({ ...FIRST_CHOICE, mass: 1.1 }, false), 'car'), ['enter']).s;
  assert.equal(focused(heavy).id, 'own'); assert.ok(focused(heavy).current);
  const mass = keys(heavy, ['enter', 'down']).s;
  assert.equal(mass.screen, 'build'); assert.equal(focused(mass).id, 'build:mass'); assert.equal(focused(mass).value, '110%');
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
  const stage = keys(hub, ['down', 'down', 'enter'], kept).s;
  assert.ok(screen(stage, kept).card.facts.some(f => f.label === 'Set with' && f.value === 'TC Off · Anti-lag'));
});

test('practice: its tile opens what is driven as practice, Free drive against the clock; paused, the setup, which is kept for the run', () => {
  const home = openMenu(FIRST_CHOICE, false), p = tile(home, 'practice');
  assert.equal(p.choice.practice, true); assert.equal(screen(p).title, 'Practice'); assert.equal(focused(p).id, 'start');
  assert.equal(screen(p).rows.find(r => r.id === 'mode')!.value, 'Practice');
  // no best time is said for it: not on its card, nor on the home's tile that drives it
  const timed: MenuContext = { ...idle, best: () => '04:12.3' };
  assert.deepEqual(screen(p, timed).card.facts.map(f => f.label), ['Car']);
  const back = openMenu({ ...FIRST_CHOICE, practice: true }, false), drive = screen(back, timed).rows[0]!;
  assert.equal(drive.label, 'Drive'); assert.equal(drive.tag, ''); assert.match(drive.detail, /^Practice · /);
  assert.equal(tile(openMenu({ ...FIRST_CHOICE, practice: true }, false), 'free').choice.practice, false);
  // the address keeps it, and a rally or the stage of the day is not practice
  assert.ok(sameChoice(choiceOf(new URLSearchParams(paramsOf({ ...FIRST_CHOICE, practice: true }))), { ...FIRST_CHOICE, practice: true }));
  assert.equal(choiceOf(new URLSearchParams('')).practice, false);
  assert.equal(practises({ ...FIRST_CHOICE, practice: true, rally: RALLIES[0]!.id }), false);
  assert.equal(practises({ ...FIRST_CHOICE, practice: true, day: '2026-12-12' }), false);
  assert.equal(screen(hubOf(openMenu({ ...FIRST_CHOICE, rally: RALLIES[0]!.id }, false))).rows.some(r => r.id === 'mode'), false, 'a rally has no mode');
  assert.equal(tile(openMenu({ ...FIRST_CHOICE, practice: true }, false), 'rally').choice.practice, false, 'and is not practice');
  // the pause: the setup in practice only
  assert.equal(screen(openMenu(FIRST_CHOICE, true), busy).rows.some(r => r.id === 'setup'), false);
  // (main says whether the run behind is practice: a lesson's over a practice choice is not)
  assert.equal(screen(openMenu({ ...FIRST_CHOICE, practice: true }, true), busy).rows.some(r => r.id === 'setup'), false);
  const practising: MenuContext = { ...busy, retune: true };
  const paused = openMenu({ ...FIRST_CHOICE, practice: true }, true), rows = screen(paused, practising).rows.map(r => r.id);
  assert.deepEqual(rows, ['resume', 'restart', 'setup', 'assists', 'options', 'home']);
  // springs a step stiffer, Done or Esc: back on the pause with it (a time trial's pause puts the run's back)
  const setup = keys(to(paused, 'setup', practising), ['enter'], practising).s;
  assert.equal(setup.screen, 'setup');
  const stiffer = keys(to(setup, 'tune:springs', practising), ['right'], practising).s;
  assert.equal(stiffer.choice.springs, paused.choice.springs + 1);
  const done = keys(to(stiffer, 'done', practising), ['enter'], practising).s;
  assert.equal(done.screen, 'pause'); assert.equal(done.choice.springs, paused.choice.springs + 1);
  assert.equal(pressMenu(stiffer, 'back', practising).state.choice.springs, paused.choice.springs + 1);
  assert.equal(focused(done, practising).id, 'setup'); assert.deepEqual(keys(done, ['up', 'up', 'enter'], practising).acts, ['resume']);
  const trial = openMenu(FIRST_CHOICE, true), assists = keys(to(trial, 'assists', busy), ['enter'], busy).s;
  assert.ok(sameChoice(pressMenu({ ...assists, choice: { ...assists.choice, springs: 1 } }, 'back', busy).state.choice, FIRST_CHOICE));
});
