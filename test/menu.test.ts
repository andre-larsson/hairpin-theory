// The menu (src/game/menu.ts), driven with keys: every screen's rows, a list to choose one from that chooses as the
// keys move and puts back on Esc, the screens where the driver sets things, the presets of the setup, and a long walk
// of random keys after which every state still makes sense.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, barOf, lessonOf, quizAnswer, stopFrom, type Lesson } from '../src/game/school.ts';
import { choiceLine, clickMenu, hoverBody, hoverMenu, liveRows, openMenu, pickBody, pressLive, pressMenu, screenOf, slideMenu, stepBehind, type Card, type MenuContext, type MenuKey, type MenuState } from '../src/game/menu.ts';
import type { Route } from '../src/game/route.ts';
import { DEFAULT_PREFS, FOV_STEPS, SHAKE_STEPS } from '../src/game/prefs.ts';
import { FIRST_CHOICE, choiceOf, inLab, paramsOf, practises, presetOf, recommendationOf, recommendedChoice, resolve, sameChoice, type Choice } from '../src/game/choice.ts';
import { PORTAL_TRACKS, RALLIES } from '../src/game/rally.ts';
import { WORLDS } from '../src/sim/environment.ts';
import { COURSES, DOME_STAGES, LAND_STAGES, MOUNTAIN_STAGES, ROAD_STAGES, STAGES } from '../src/sim/stage.ts';
import { KIT_BUILT, TUNE_KEYS, VEHICLES } from '../src/sim/vehicle.ts';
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
  const c = s.choice, t = tile(s, c.rally ? 'rally' : c.day && !c.track && !c.test ? 'day' : c.practice ? (c.test ? 'lab' : 'practice') : 'free', ctx), h = c.rally ? pressMenu(t, 'enter', ctx).state : t;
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
  assert.deepEqual(v.rows.map(r => r.id), ['drive', 'day', 'rally', 'free', 'practice', 'lab', 'school', 'portals', 'options']);
  assert.deepEqual(v.rows.map(r => r.size), ['wide', 'tile', 'tile', 'tile', 'tile', 'tile', 'tile', 'tile', 'small']);
  // the foot says what the tile the keys are on is (the home has no card), and names no stage
  assert.match(v.footer, /^Start driving/); assert.match(screen(keys(s, ['down', 'right']).s).footer, /^Several stages for one time/); assert.equal(screen(tile(s, 'options')).footer, '');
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
  assert.equal(at(['down', 'down', 'down']), 'lab'); assert.equal(at(['down', 'right', 'down', 'down']), 'school'); assert.equal(at(['down', 'down', 'down', 'down']), 'portals'); assert.equal(at(['down', 'down', 'down', 'down', 'down']), 'options');
  assert.equal(at(['down', 'down', 'down', 'down', 'right']), 'portals'); assert.equal(at(['down', 'down', 'down', 'down', 'down', 'down']), 'options');
  assert.equal(at(['down', 'right', 'up']), 'drive'); assert.equal(at(['up']), 'drive'); assert.equal(at(['left']), 'drive'); assert.equal(at(['down', 'left']), 'day');
  // moving chooses nothing, so that the picture behind is not built again for each tile
  for (const list of [['down'], ['down', 'right'], ['down', 'down', 'right', 'down', 'left', 'up', 'up']] as MenuKey[][]) assert.equal(keys(s, list).s.choice, s.choice);
  assert.deepEqual(keys(s, ['back']).acts, [], 'with no run, Esc on the home goes nowhere');
  // each tile opens its screen, and Esc there comes back to the tile with the choice as it was
  for (const [id, to, title] of [['day', 'hub', 'Stage of the day'], ['rally', 'event', 'Rally'], ['free', 'hub', 'Time trial'], ['practice', 'hub', 'Practice'], ['lab', 'hub', 'Lab'], ['school', 'school', 'Driving school'], ['portals', 'event', 'Portals'], ['options', 'options', 'Options']] as const) {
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
  // Esc on a rally goes back to the rallies, on it; Esc there to the home, with the rally that Enter kept
  const list = pressMenu(second, 'back', idle).state;
  assert.equal(list.screen, 'event'); assert.equal(focused(list).id, 'rally:' + RALLIES[1]!.id);
  assert.equal(keys(r, ['down', 'back']).s.choice.rally, '', 'a rally that was only looked at is not kept');
  const out = pressMenu(list, 'back', idle).state;
  assert.equal(out.screen, 'home'); assert.equal(out.choice.rally, RALLIES[1]!.id, 'what was set before driving is kept'); assert.equal(screen(out).rows[0]!.value, RALLIES[1]!.name);
  // with a rally chosen, the tile opens on it; the time trial puts the time trial's stage back
  assert.equal(focused(tile(out, 'rally')).id, 'rally:' + RALLIES[1]!.id);
  assert.equal(tile(out, 'free').choice.rally, ''); assert.equal(tile(out, 'free').choice.stage, FIRST_CHOICE.stage);
});

test('the portal tracks: a tile of the home to their list and on to the hub, which asks for the car and not the stage, and a result with a time for each world', () => {
  // the tile lists the portal tracks alone, as the rallies' does the rallies, the first chosen; Enter goes on
  const home = openMenu(FIRST_CHOICE, false), list = tile(home, 'portals'), lv = screen(list);
  assert.equal(screen(home).rows.find(r => r.id === 'portals')!.value, `${PORTAL_TRACKS.length} tracks`);
  assert.equal(lv.id, 'event'); assert.equal(lv.title, 'Portals'); assert.deepEqual(lv.rows.map(r => r.id), PORTAL_TRACKS.map(q => 'portals:' + q.id));
  assert.equal(list.choice.rally, PORTAL_TRACKS[0]!.id); assert.ok(lv.rows[0]!.current); assert.equal(lv.card.title, PORTAL_TRACKS[0]!.name);
  assert.match(lv.rows[1]!.value, /^5 worlds · 3\.\d km$/);
  // the second, chosen and kept: Esc from its hub comes back to the list on it, and from there to the home, which names it
  const hops = keys(list, ['down', 'enter']).s;
  assert.equal(hops.screen, 'hub'); assert.equal(hops.choice.rally, PORTAL_TRACKS[1]!.id); assert.equal(screen(hops).title, 'Portals'); assert.equal(screen(hops).card.title, PORTAL_TRACKS[1]!.name);
  const back = pressMenu(hops, 'back', idle).state, out = pressMenu(back, 'back', idle).state;
  assert.equal(back.screen, 'event'); assert.equal(focused(back).id, 'portals:' + PORTAL_TRACKS[1]!.id);
  assert.equal(out.screen, 'home'); assert.equal(out.choice.rally, PORTAL_TRACKS[1]!.id); assert.equal(screen(out).rows.find(r => r.id === 'portals')!.value, PORTAL_TRACKS[1]!.name);
  assert.equal(focused(tile(out, 'portals')).id, 'portals:' + PORTAL_TRACKS[1]!.id);
  const x = PORTAL_TRACKS[0]!, s = keys(list, ['enter']).s, v = screen(s);
  assert.equal(v.id, 'hub'); assert.equal(v.title, 'Portals'); assert.equal(s.choice.rally, x.id); assert.equal(v.card.title, x.name);
  assert.deepEqual(v.rows.map(r => r.id), ['start', 'stage', 'car', 'setup', 'assists']); assert.equal(v.rows[0]!.label, 'Start');
  // the car: from the first choice's, which burns fuel, the one recommended there (recommend.ts: PORTAL_CAR); the list
  // says which it is, and its card why, and why the others do not run (since 2026-12-21: the rovers' springs)
  assert.equal(v.rows.find(r => r.id === 'car')!.value, 'Fan car'); assert.ok(!v.card.facts.some(f => f.label === 'Rivals'));
  const open = (q: MenuState, id: string): MenuState => pressMenu(to(q, id), 'enter', idle).state, cars = screen(open(s, 'car'));
  assert.deepEqual(cars.rows.map(r => r.id), ['car:electric', 'car:fan', 'car:high-g']); assert.deepEqual(cars.rows.map(r => r.value.endsWith(' · recommended')), [false, true, false]);
  assert.match(cars.card.note, /^Recommended here: the quickest car over the whole track\. Built for Earth, and driven as it is on every world here\. .*no air.* The rovers .* LHS 1140 b /);
  // its setup: built for Earth or for LHS 1140 b, the worlds whose build carries it on LHS 1140 b, and the recommendation
  // for the track, the car as built, which says so first
  const su = open(s, 'setup'), setup = screen(su), built = setup.rows.find(r => r.id === 'gravity')!;
  assert.equal(built.label, 'Built for'); assert.equal(built.value, 'Earth'); assert.deepEqual(built.gauge, { steps: 2, at: 0, built: 0 });
  assert.equal(setup.rows.find(r => r.id === 'preset')!.value, 'Recommended');
  assert.equal(setup.card.title, `Recommended for ${x.name}`); assert.match(setup.card.lines[0]!, /^Built for Earth, as it is built/);
  const lhs = pressMenu(to(su, 'gravity'), 'right', idle).state;
  assert.equal(lhs.choice.builtFor, 'lhs1140b'); assert.equal(lhs.preset, 'own'); assert.equal(screen(lhs).rows.find(r => r.id === 'gravity')!.value, 'LHS 1140 b');
  assert.equal(pressMenu(lhs, 'right', idle).state.choice.builtFor, 'lhs1140b', 'no world past the heaviest');
  assert.equal(pressMenu(lhs, 'left', idle).state.choice.builtFor, '', 'Earth, as the car is built');
  // the car made for LHS 1140 b is as it is made: no row
  assert.ok(!screen(open({ ...s, choice: { ...s.choice, car: 'high-g' } }, 'setup')).rows.some(r => r.id === 'gravity'));
  assert.equal(v.card.table.length, x.loops[0]!.length, 'a row for each world, and no service');
  const left = keys(s, ['back', 'back']).s;
  assert.deepEqual(keys(s, ['enter']).acts, ['drive']); assert.equal(left.screen, 'home'); assert.equal(screen(left).rows[2]!.value, `${RALLIES.length} rallies`, 'the Rally tile is not of it');
  // the rallies' list does not have them, and a time trial from one is the stage that was left
  assert.ok(!screen(tile(left, 'rally')).rows.some(r => PORTAL_TRACKS.some(q => r.id.endsWith(q.id)))); assert.equal(tile(left, 'free').choice.rally, '');
  // the pause, and the result: the parts of the time, each against the best run's on that world
  const p = screen(openMenu(s.choice, true), busy); assert.equal(p.rows[1]!.label, 'Restart run');
  const clock = (t: number): string => t.toFixed(1), worlds = ['A', 'B', 'C'], finish = { time: 60, penalty: 0, splits: [10, 30], was: { time: 63, splits: [12, 31] }, fresh: true, note: '', standings: [], worlds, clock, delta: clock };
  const r = screen(openMenu(s.choice, false, false, DEFAULT_PREFS, 'result'), { ...idle, finish });
  assert.deepEqual(r.rows.map(q => q.id), ['retry', 'home'], 'no next stage and no replay'); assert.equal(r.card.title, x.name);
  assert.deepEqual(r.card.table.map(t => t.cells), [['', 'Time', 'Best'], ['A', '10.0', '-2.0'], ['B', '20.0', '1.0'], ['C', '30.0', '-2.0'], ['Finish', '60.0', '-3.0']]);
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
  assert.deepEqual(v.rows.map(r => r.label), ['Start', 'World', 'Stage', 'Car', 'Setup', 'Assists', 'Weather', 'Time of day']);
  // a row is there only where there is something to choose (the user, 2026-12-14): on the Moon no weather, two cars
  // (the electric car and the fan car), and on LHS 1140 b no hour
  const moonRows = screen(hubOf(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false))).rows;
  assert.deepEqual(moonRows.map(r => r.label), ['Start', 'World', 'Stage', 'Car', 'Setup', 'Assists', 'Time of day']);
  assert.ok(moonRows.find(r => r.id === 'car')!.steps); assert.ok(v.rows.find(r => r.id === 'car')!.steps);
  assert.match(screen(to(hubOf(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false)), 'car')).card.note, /burn fuel/);
  assert.deepEqual(screen(hubOf(openMenu({ ...FIRST_CHOICE, world: 'lhs1140b', car: 'electric' }, false))).rows.map(r => r.label), ['Start', 'World', 'Stage', 'Car', 'Setup', 'Assists']);
  assert.ok(v.rows.every(r => !r.off), 'nothing is struck');
  assert.equal(v.rows[v.focus]!.id, 'start'); assert.ok(v.rows[v.focus]!.action); assert.equal(v.card.title, 'NORTH CUT');
  assert.deepEqual(keys(s, ['enter']).acts, ['drive']);
  // its card is the briefing: the route's stage, the car, the best time, the world in figures and, in a line, how it
  // drives; a custom world and a dome's air have no such line
  assert.deepEqual(v.card.facts.map(f => f.label), ['Made for', 'Car', 'Best']); assert.equal(v.card.facts[0]!.value, 'Earth'); assert.equal(v.card.lines.length, 2); assert.match(v.card.lines[0]!, /^Earth · 9\.81 m\/s²/);
  const moonCard = screen(hubOf(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false))).card;
  assert.match(v.card.lines[0]!, / · wind 4 m\/s · /, 'the wind of a clear day'); assert.doesNotMatch(moonCard.lines[0]!, /wind/, 'none on the Moon');
  assert.match(moonCard.lines[0]!, /^Moon · 1\.62 m\/s²/); assert.match(moonCard.lines[1]!, /no air/); assert.notEqual(moonCard.lines[1], v.card.lines[1]);
  assert.equal(screen(hubOf(openMenu({ ...FIRST_CHOICE, gravity: 5 }, false))).card.lines.length, 1);
  assert.equal(screen(hubOf(openMenu({ ...FIRST_CHOICE, world: 'moon', stage: COURSES.indexOf(DOME_STAGES[0]!) }, false))).card.lines.length, 1);
  // ↑ ↓ go round past the ends
  assert.equal(focused(keys(s, ['up']).s).id, 'hour'); assert.equal(focused(keys(s, down(8)).s).id, 'start');
  // a run paused behind the menu: the pause, on RESUME; Esc is Resume (AS of docs/PLAN.md: until 2026-12-14 it went
  // back to the run and left it paused)
  const p = openMenu(FIRST_CHOICE, true), w = screen(p, busy);
  assert.equal(w.id, 'pause'); assert.deepEqual(w.rows.map(r => r.id), ['resume', 'restart', 'change', 'assists', 'options', 'home']); assert.equal(w.rows[w.focus]!.id, 'resume'); assert.ok(w.back);
  assert.equal(w.card.title, 'NORTH CUT'); assert.equal(w.tiles, false);
  assert.deepEqual(keys(p, ['enter'], busy).acts, ['resume']); assert.deepEqual(keys(p, ['back'], busy).acts, ['resume']);
  assert.deepEqual(keys(p, ['down', 'enter'], busy).acts, ['restart']);
  // a rally's stage is driven once: there is no row to start it again, nor to start it in another car
  const once: MenuContext = { ...busy, norestart: 'A stage of a rally is driven once.' };
  assert.deepEqual(screen(p, once).rows.map(r => r.id), ['resume', 'assists', 'options', 'home']);
  // the assists and the options open over the run and come back to their rows
  for (const id of ['assists', 'options'] as const) {
    const o = keys(to(p, id, busy), ['enter'], busy).s;
    assert.equal(o.screen, id); assert.equal(pressMenu(o, 'back', busy).state.screen, 'pause'); assert.equal(focused(pressMenu(o, 'back', busy).state, busy).id, id);
  }
  // the home from the pause: Esc there comes back to the pause, and the home's tiles drive another run
  const home = keys(to(p, 'home', busy), ['enter'], busy).s;
  assert.equal(home.screen, 'home'); assert.equal(focused(home, busy).id, 'drive'); assert.deepEqual(keys(home, ['enter'], busy).acts, ['drive']);
  assert.equal(pressMenu(home, 'back', busy).state.screen, 'pause'); assert.deepEqual(keys(home, ['back', 'back'], busy).acts, ['resume']);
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
  // on Mars only the electric car and the fan car run: the car row steps between them
  s = keys(s, ['right', 'right']).s;
  assert.equal(s.choice.world, 'mars'); s = to(s, 'car');
  assert.equal(focused(s).value, 'Electric');
  assert.equal(pressMenu(s, 'right', idle).state.choice.car, 'fan');
  // on Earth, the cars in their order; the weather goes Clear, Rain, Fog and back, past dust, which is struck here
  let e = to(openMenu(FIRST_CHOICE, false), 'car');
  assert.deepEqual(VEHICLES.map(() => { const v = focused(e).value; e = pressMenu(e, 'right', idle).state; return v; }), VEHICLES.map(v => v.name));
  e = to(e, 'weather');
  assert.deepEqual([0, 1, 2, 3].map(() => { const v = focused(e).value; e = pressMenu(e, 'right', idle).state; return v; }), ['Clear', 'Rain', 'Fog', 'Clear']);
  // Enter on a row that only steps does what → does
  assert.equal(keys(to(openMenu(FIRST_CHOICE, false), 'hour'), ['enter']).s.choice.hour, 'low');
});

test('a list to choose one from: moving chooses, Enter keeps, Esc puts back; what cannot be chosen chooses nothing', () => {
  // the stages on their shelves (since 2026-12-18): those made for this world, under a dome, from other worlds, your
  // own, and the test tracks; on the Moon, NORTH CUT is from another world
  const moon: Choice = { ...FIRST_CHOICE, world: 'moon', car: 'electric' }, hub = to(openMenu(moon, false), 'stage');
  let s = keys(hub, ['enter']).s;
  const v = screen(s), earths = [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES], others = LAND_STAGES.filter(d => d.world !== 'moon');
  assert.equal(v.id, 'stage'); assert.ok(v.tiles);
  assert.deepEqual(v.rows.map(r => r.id), ['shelf:here', 'shelf:dome', 'shelf:away', 'own', 'shelf:test']);
  assert.deepEqual(v.rows.map(r => r.size), ['wide', 'tile', 'tile', 'tile', 'tile']);
  assert.deepEqual(v.rows.map(r => r.value), ['Moon', 'Dome', 'Other worlds', 'Own stage', 'Test tracks']);
  assert.deepEqual(v.rows.map(r => r.label), ['1 stage', `${DOME_STAGES.length} stages`, `${earths.length + others.length} stages`, 'Made by you', '3 tracks']);
  assert.equal(v.rows[0]!.detail, 'CRATER RIM'); assert.equal(v.rows[2]!.detail, 'From 4 worlds');
  assert.equal(focused(s).id, 'shelf:away', 'the keys are on the shelf of what is chosen'); assert.ok(focused(s).current); assert.equal(focused(s).tag, 'NORTH CUT');
  assert.deepEqual(v.rows.filter(r => r.current).map(r => r.id), ['shelf:away']);
  // its card lists its stages, each with the world it is made for, and marks the one chosen
  assert.equal(v.card.title, 'Other worlds'); assert.deepEqual(v.card.table.filter(t => t.mark).map(t => t.cells[0]), ['NORTH CUT']);
  assert.deepEqual(v.card.table.map(t => t.cells[1]), [...earths.map(() => 'Earth'), 'Mars', 'Titan', 'LHS 1140 b']);
  // the keys move over the shelves and choose nothing; Esc goes back with the choice as it was
  const moved = keys(s, ['up', 'down', 'right', 'down']).s;
  assert.equal(focused(moved).id, 'shelf:test'); assert.ok(sameChoice(moved.choice, s.choice));
  assert.equal(keys(s, ['back']).s.screen, 'hub');
  // Enter opens a shelf on the stage chosen; its stages are tiles two by two, each saying what it is made for
  s = keys(s, ['enter']).s;
  const away = screen(s);
  assert.equal(away.id, 'shelf'); assert.equal(away.title, 'Other worlds'); assert.match(away.sub, /^Laid for other worlds/);
  assert.equal(focused(s).id, 'course:north-cut'); assert.ok(focused(s).current);
  assert.deepEqual(away.rows.filter(r => r.size === 'tile').map(r => r.label), [...earths.map(() => 'Earth'), 'Mars', 'Titan', 'LHS 1140 b']);
  assert.match(away.card.note, /^Laid for Earth\. Those laid for the Moon have corners 3\.2 times as wide: this one is tight here\.$/);
  assert.deepEqual(away.card.facts[0], { label: 'Made for', value: 'Earth' });
  // (the tiles stand two by two: down from the first is the third)
  s = keys(s, ['down']).s;
  assert.equal(resolve(s.choice).def.id, earths[2]!.id, 'moving chose it');
  assert.equal(screen(s).footer.split(' · ')[1], earths[2]!.name, 'and the foot of the screen says so');
  const put = keys(s, ['back']).s;
  assert.equal(put.screen, 'stage'); assert.equal(focused(put).id, 'shelf:away'); assert.equal(resolve(put.choice).def.id, 'north-cut', 'Esc put it back');
  const kept = keys(s, ['enter']).s;
  assert.equal(kept.screen, 'hub'); assert.equal(focused(kept).id, 'stage'); assert.equal(resolve(kept.choice).def.id, earths[2]!.id, 'Enter kept it, and went back to what is driven');
  assert.equal(keys(kept, ['back']).s.screen, 'home', 'past the shelves, which were left');
  // a shelf opened that does not hold the stage chosen: on its first, chosen; Esc puts back what was
  const own = keys(hub, ['enter', 'up', 'enter']).s;
  assert.equal(screen(own).title, 'Moon'); assert.equal(focused(own).id, 'land:crater-rim'); assert.equal(resolve(own.choice).def.id, 'crater-rim');
  assert.equal(focused(own).label, '', 'a stage made for this world says nothing of it on its tile');
  assert.equal(screen(own).card.note, '');
  assert.equal(resolve(keys(own, ['back']).s.choice).def.id, 'north-cut');
  // with one stage on its shelf, what is driven steps through none
  const one = keys(own, ['enter']).s;
  assert.equal(focused(one).id, 'stage'); assert.equal(focused(one).steps, false); assert.equal(focused(one).value, 'CRATER RIM');
  assert.equal(focused(hub).steps, true, 'on the shelf of other worlds it steps');
  assert.equal(resolve(keys(hub, ['right']).s.choice).def.id, 'frost-line');
  // the direction steps, and the stage stays: Esc puts that back too
  const back = keys(hub, ['enter', 'enter', 'up', 'enter']).s;
  assert.equal(focused(back).value, 'Reverse'); assert.equal(resolve(back.choice).def.id, 'north-cut-reverse');
  assert.equal(keys(back, ['back']).s.choice.reverse, false);
  // the length steps to the sprint, whose rows say its length; Esc puts that back too
  const sprint = keys(hub, ['enter', 'enter', 'up', 'right', 'enter']).s;
  assert.equal(focused(sprint).id, 'length'); assert.equal(focused(sprint).value, 'Sprint'); assert.equal(resolve(sprint.choice).def.id, 'north-cut-sprint');
  assert.match(screen(sprint).rows.find(r => r.id === 'course:north-cut')!.detail, /^2\.2 km/);
  assert.match(screen(sprint).footer, /NORTH CUT SPRINT · 2\.2 km/);
  assert.equal(keys(sprint, ['back']).s.choice.short, false);
  const domes = keys(hub, ['enter', 'up', 'down', 'enter']).s;
  assert.equal(screen(domes).title, 'Dome'); assert.deepEqual(screen(domes).rows.filter(r => r.size === 'tile').map(r => r.value), DOME_STAGES.map(d => d.name));
  assert.match(screen(domes).card.note, /^Short courses wound to fit under a dome/); assert.deepEqual(screen(domes).card.facts[0], { label: 'Made for', value: 'A dome, on any world' });
  // the test tracks, on the ground that the row over them steps through
  const tests = keys(hub, ['enter', 'down', 'enter']).s;
  assert.equal(screen(tests).title, 'Test tracks'); assert.equal(focused(tests).id, 'test:strip');
  // (over them, the direction, which turns a test track too, and what they are made of: the keys go as they stand)
  assert.deepEqual(screen(tests).rows.filter(r => r.size === 'small').map(r => r.id), ['direction', 'ground']);
  assert.equal(focused(keys(tests, ['up']).s).id, 'direction'); assert.equal(focused(keys(tests, ['up', 'right', 'down']).s).id, 'test:jumps');
  assert.equal(resolve(keys(tests, ['up', 'enter']).s.choice).def.reverse, true);
  const ground = keys(tests, ['up', 'right', 'enter']).s;
  assert.equal(focused(ground).id, 'ground'); assert.equal(focused(ground).value, 'regolith', 'this hub is on the Moon, whose loose ground is regolith'); assert.equal(ground.choice.ground, 'gravel');
  const strip = keys(ground, ['down', 'left']).s;
  assert.equal(focused(strip).id, 'test:strip'); assert.ok(focused(strip).current); assert.equal(resolve(strip.choice).def.id, 'test-strip-gravel');
  assert.match(focused(strip).detail, /^1\.2 km · regolith/); assert.match(screen(strip).card.note, /100 km\/h/); assert.match(screen(strip).footer, /STRAIGHT · 1\.2 km of regolith/);
  assert.deepEqual(screen(strip).card.facts.map(f => f.label), ['Length', 'Ground', 'Best'], 'a test track is made for no world');
  // your own stage: chosen as Enter opens its screen, and kept when that is done
  const mine = keys(hub, ['enter', 'down', 'left', 'enter']).s;
  assert.equal(mine.screen, 'own'); assert.ok(mine.choice.track);
  assert.equal(keys(mine, ['back']).s.screen, 'stage'); assert.ok(keys(mine, ['back', 'back']).s.choice.track, 'Esc keeps it, as on any screen that sets things');
  // and the way it is driven is on its screen
  const way = to(mine, 'direction');
  assert.equal(focused(way).value, 'Forward'); assert.equal(keys(way, ['right']).s.choice.reverse, true); assert.equal(resolve(keys(way, ['right']).s.choice).def.reverse, true);
  // the physics' switches are the lab's (a tile of the home's until 2026-12-14, then practice's until AM): a part off,
  // said on its row, kept in the choice and in its address; a time trial, practice, a rally and the stage of the day
  // are driven with everything on
  const lab = keys(to(tile(openMenu(FIRST_CHOICE, false), 'lab'), 'lab'), ['enter', 'left']).s;
  assert.equal(lab.screen, 'lab'); assert.equal(focused(lab).id, 'damage'); assert.equal(focused(lab).value, 'Off'); assert.equal(lab.choice.lab, 'damage');
  assert.deepEqual(screen(lab).rows.map(r => r.id), ['damage', 'heat', 'air', 'lag', 'done']);
  const two = keys(lab, ['down', 'down', 'left', 'back']).s;
  assert.equal(two.screen, 'hub'); assert.equal(two.choice.lab, 'damage.air'); assert.equal(focused(two).value, 'No damage, no aerodynamics');
  assert.equal(keys(two, ['enter', 'right']).s.choice.lab, 'air');
  const left = keys(two, ['back']).s;
  assert.equal(left.screen, 'home'); assert.equal(left.choice.lab, 'damage.air', 'the lab keeps it');
  for (const id of ['free', 'day', 'rally', 'practice']) assert.equal(tile(left, id).choice.lab, '', id);
  for (const id of ['free', 'practice']) assert.ok(!screen(tile(left, id)).rows.some(r => r.id === 'lab'), id);
  assert.equal(tile(left, 'lab').choice.lab, 'damage.air');
  // under a dome every car runs: the note says so
  const dome = keys(hub, ['enter', 'up', 'down', 'enter']).s;
  assert.equal(resolve(dome.choice).def.id, 'crater-ring'); assert.match(screen(dome).card.note, /Every car runs/);
  // the cars on the Moon: the one that runs there, and the card says once why the others are not there
  const car = keys(to(openMenu(moon, false), 'car'), ['enter']).s, cars = screen(car);
  assert.deepEqual(cars.rows.map(r => r.id), ['car:electric', 'car:fan', 'car:moon-rover']); assert.ok(cars.rows.every(r => !r.off));
  assert.equal(cars.rows[cars.focus]!.id, 'car:electric');
  assert.match(cars.card.note, /oxygen/); assert.match(cars.card.note, /Under a dome they all run/);
  // its mass is the car's as it is driven there as built, with its panel that faces the sky
  const driven = resolve(moon).vehicle;
  assert.ok(driven.powertrain === 'electric' && driven.skyPanel, 'a panel on the Moon');
  assert.equal(cars.card.facts.find(f => f.label === 'Mass')!.value, `${Math.round(driven.mass)} kg`);
  // on Earth the four as built, and nothing is said of the air
  assert.deepEqual(screen(keys(to(openMenu(FIRST_CHOICE, false), 'car'), ['enter']).s).rows.map(r => r.id), VEHICLES.map(x => 'car:' + x.id));
  assert.equal(screen(keys(to(openMenu(FIRST_CHOICE, false), 'car'), ['enter']).s).card.note, '');
  // the car's card: power, mass and power per tonne, each with a bar against the largest of the four
  const earth = keys(to(openMenu(FIRST_CHOICE, false), 'car'), ['enter']).s, facts = screen(earth).card.facts;
  assert.deepEqual(facts.map(f => f.label), ['Power', 'Mass', 'Per tonne']);
  assert.match(facts[2]!.value, /^\d+ kW$/);
  assert.ok(facts.every(f => f.share! > 0 && f.share! <= 1));
  assert.equal(Math.max(...VEHICLES.map((_, i) => screen(keys(earth, down(i)).s).card.facts[1]!.share!)), 1);
});

test('the event: a rally keeps the time trial\'s stage for when it comes back; the stage of the day is today\'s, and has no row for its stage', () => {
  // from a time trial on a stage the other way: the home's Rally tile, its list (the rallies alone), and on to its hub
  const trial = { ...FIRST_CHOICE, stage: 2, reverse: true };
  let s = tile(openMenu(trial, false), 'rally');
  const v = screen(s);
  assert.equal(v.title, 'Rally'); assert.deepEqual(v.rows.map(r => r.id), RALLIES.map(x => 'rally:' + x.id));
  assert.equal(s.choice.rally, RALLIES[0]!.id); assert.equal(s.choice.reverse, false);
  // its card: what it is, and each stage in order, the service between the sections among them
  assert.equal(v.card.sub, RALLIES[0]!.about); assert.ok(v.card.facts.some(f => f.label === 'Rivals')); assert.ok(v.wide);
  assert.deepEqual(v.card.table.map(t => t.cells[0]), ['1 · NORTH CUT', '2 · MILL RACE', 'Service · 30 min', '3 · SWITCHBACKS', '4 · COL DESCENT']);
  assert.deepEqual(v.card.table[0]!.cells, ['1 · NORTH CUT', '6.4 km · gravel · rain']);
  s = keys(s, ['enter']).s;
  // what is driven of a rally: what can be set, and nothing that the rally fixes or the list chose (the user, 2026-12-14)
  assert.deepEqual(screen(s).rows.map(r => r.label), ['Start rally', 'Stages', 'Car', 'Setup', 'Assists']);
  assert.deepEqual(screen(s).card, v.card, 'the same card as on the list'); assert.deepEqual(screen(s).path, []);
  // a rally on five worlds says where and in what each stage is, and its car steps between the two that run on each
  const tour = keys(tile(openMenu(trial, false), 'rally'), ['down', 'down', 'enter']).s, tv = screen(tour);
  assert.equal(tour.choice.rally, 'five-worlds'); assert.equal(tv.rows.find(r => r.id === 'car')!.value, 'Electric'); assert.ok(tv.rows.find(r => r.id === 'car')!.steps);
  assert.deepEqual(tv.card.table.map(t => t.cells[1] ?? ''), ['6.4 km · gravel · Earth', '1.8 km · regolith · Moon', '5.6 km · dust · Mars · dust storm', '', '1.6 km · sand · Titan', '5 km · snow · LHS 1140 b']);
  assert.equal(tv.card.facts.find(f => f.label === 'Where')!.value, '5 worlds'); assert.match(choiceLine(tour.choice), /^FIVE WORLDS · 5 stages · 5 worlds · ELECTRIC$/); assert.equal(tv.footer, '', 'what is driven says it in its rows');
  // a rally fixes its world, its weather and its hour: what the time trial had of them does not reach it
  const far = keys(tile(openMenu({ ...trial, world: 'mars', car: 'electric', weather: 'dust', hour: 'night' }, false), 'rally'), ['enter']).s;
  assert.deepEqual(screen(far).card.table, screen(s).card.table); assert.equal(resolve(far.choice).home.id, 'earth'); assert.deepEqual(resolve(far.choice).conditions, { weather: 'rain', hour: 'day' }, 'the first stage\'s own');
  // back on the home, Time trial is the time trial as it was left
  const free = tile(keys(s, ['back', 'back']).s, 'free');
  assert.deepEqual([free.choice.rally, free.choice.stage, free.choice.reverse], ['', 2, true]); assert.ok(!screen(free).rows.some(r => r.id === 'event'));
  // the stage of the day
  const day = tile(openMenu(FIRST_CHOICE, false), 'day');
  assert.equal(day.choice.day, '2026-12-08'); assert.ok(!screen(day).rows.some(r => r.id === 'event'));
  // the day's stage is one stage: no row asks for it, and the card says which it is
  assert.ok(!screen(day).rows.some(r => r.id === 'stage')); assert.equal(screen(day).card.title, resolve(day.choice).def.name);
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

test('a world chosen takes a stage made for the world it leaves to its own; on the chart, from the choice as the chart opened', () => {
  const at = (s: MenuState): string => resolve(s.choice).def.id, via = (s: MenuState, ids: string[]): MenuState => ids.reduce((t, id) => hoverBody(t, id, idle).state, s);
  const chart = (c: Partial<Choice>): MenuState => keys(to(openMenu({ ...FIRST_CHOICE, car: 'electric', ...c }, false), 'world'), ['enter']).s;
  // DUNE CORRIDOR, made for Titan, chosen on the Moon: it stays on every world, whether the keys passed Titan or not
  const dunes = chart({ world: 'moon', land: 'dune-corridor' });
  assert.equal(dunes.screen, 'map');
  for (const path of [['lhs1140b'], ['titan', 'lhs1140b'], ['titan'], ['earth', 'titan', 'mars']]) assert.equal(at(via(dunes, path)), 'dune-corridor', path.join());
  // the Moon's own goes to each world's own, whichever worlds the keys passed on the way
  const rim = chart({ world: 'moon', land: 'crater-rim' });
  for (const path of [['mars'], ['titan', 'earth', 'mars'], ['lhs1140b', 'mars']]) assert.equal(at(via(rim, path)), 'nanedi-canyon', path.join());
  assert.equal(at(via(rim, ['earth'])), 'north-cut'); assert.equal(at(via(rim, ['mars', 'moon'])), 'crater-rim');
  // each world's card names what is made for it
  assert.ok(screen(via(rim, ['mars'])).card.lines.includes('Made for Mars: NANEDI CANYON.'));
  assert.ok(screen(via(rim, ['earth'])).card.lines.includes('Made for Earth: NORTH CUT, FROST LINE, RIDGE ROAD, COL DESCENT, MILL RACE, SWITCHBACKS.'));
  // Esc puts it back, Enter keeps it
  assert.equal(at(keys(via(rim, ['mars']), ['back']).s), 'crater-rim'); assert.equal(at(keys(via(rim, ['mars']), ['enter']).s), 'nanedi-canyon');
  // the World row of what is driven steps a world at a time, each step a choice: Earth's own to the Moon's, and on
  const hub = to(openMenu({ ...FIRST_CHOICE, car: 'electric' }, false), 'world');
  assert.deepEqual([1, 2, 3, 4, 5].map(n => at(keys(hub, Array<MenuKey>(n).fill('right')).s)), ['crater-rim', 'nanedi-canyon', 'dune-corridor', 'ice-coast', 'north-cut']);
  // the custom world's: its base, with its own gravity kept
  const custom = keys(to(openMenu({ ...FIRST_CHOICE, car: 'electric', gravity: 4 }, false), 'world'), ['enter', 'enter']).s;
  assert.equal(custom.screen, 'custom'); const based = keys(custom, ['right']).s;
  assert.equal(based.choice.world, 'moon'); assert.equal(based.choice.gravity, 4); assert.equal(at(based), 'crater-rim');
});

test('the cards say each thing once: a world\'s on the map, a stage\'s with its route', () => {
  // a world: its name, what it is under it, its facts once each, and how it drives as the note
  for (const id of ['earth', 'moon', 'mars', 'titan', 'lhs1140b', 'custom']) {
    let s = keys(to(openMenu(FIRST_CHOICE, false), 'world'), ['enter']).s;
    for (let i = 0; i < 6 && screen(s).chart!.focus !== id; i++) s = pressMenu(s, id === 'custom' ? 'up' : 'right', idle).state;
    const card = screen(s).card, labels = card.facts.map(f => f.label);
    assert.deepEqual(labels, id === 'custom' ? ['Gravity', 'Air', 'By day', 'Ground', 'Cars'] : ['Distance', 'Gravity', 'Air', 'By day', 'Cars'], id);
    assert.ok(card.sub && !card.facts.some(f => f.value === card.sub), `${id}: what it is, once`);
    assert.match(card.note, /^Corners /, id);
  }
  // a stage: the route says how far it climbs and descends, so the facts do not
  const ctx: MenuContext = { ...idle, route: () => ({ up: 78, down: 70 }) as unknown as ReturnType<MenuContext['route']> };
  const st = keys(to(openMenu(FIRST_CHOICE, false), 'stage', ctx), ['enter', 'enter'], ctx).s, card = screen(st, ctx).card;
  assert.ok(card.route); assert.deepEqual(card.facts.map(f => f.label), ['Made for', 'Length', 'Ground', 'Best']);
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
  // the setup's screen: the aero kit at High makes it your own, and it stays so on another world: on the Moon, where
  // with no air the kit does nothing and the recommendation is as built
  let u = keys(to(openMenu(FIRST_CHOICE, false, true), 'setup'), ['enter']).s;
  assert.deepEqual(screen(u).rows.filter(r => r.group).map(r => r.group), ['Aero', 'Setup', 'Engine'], 'on Earth there is no other gravity to set the car up for, and no row; the turbo\'s anti-lag');
  u = keys(u, ['down', 'right', 'right', 'right', 'right']).s;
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
  assert.deepEqual(set(all[2]!.choice), [KIT_BUILT, 0, 0, 0, 0, 0]);
  assert.equal(all[3]!.choice.wing, 1);
  // the aero kit's gauge: four steps, Medium as built, from a setting between steps to the next step that way
  const w = keys(to(openMenu(named, false), 'setup'), ['enter', 'down']).s;
  assert.equal(focused(w).id, 'wing'); assert.deepEqual(focused(w).gauge, { steps: 4, at: -1, built: 2 });
  assert.equal(pressMenu(w, 'right', idle).state.choice.wing, 1); assert.equal(pressMenu(w, 'left', idle).state.choice.wing, 0.5);
  // a click on a setting's row steps it, and the setup screen stays open
  const c = clickMenu(w, screen(w).rows.findIndex(r => r.id === 'tune:ride'), 0, idle).state;
  assert.equal(c.screen, 'setup'); assert.equal(c.choice.ride, named.ride + 1);
});

test('the setup\'s cards: what being set up for the gravity changes on the car, and each recommendation with its reason', () => {
  const moon: Choice = { ...FIRST_CHOICE, world: 'moon', car: 'electric' }, s = keys(to(openMenu(moon, false, true), 'setup'), ['enter']).s;
  // the preset's card: each of the seven with its reason, a sentence that names it
  const preset = screen(s).card, rec = recommendationOf(s.choice);
  assert.equal(preset.title, 'Recommended for the Moon');
  assert.deepEqual(preset.lines, [rec.why.wing, ...TUNE_KEYS.map(k => rec.why[k]), rec.why.drive]);
  assert.match(preset.lines[6]!, /^Stock motors and battery, 14\.8 kW and 6\.61 kWh: sized for the gravity here, and flat out for 25 minutes\.$/);
  ['aero kit', 'ride height', 'springs', 'brakes', 'differentials', 'gearing'].forEach((name, i) => assert.ok(new RegExp('^(no |stock )?(front )?' + name).test(preset.lines[i]!.toLowerCase()), preset.lines[i]));
  // the set up row: as on Earth and for the Moon, by the gravity's share and its square root (vehicle.ts: setUpFor)
  const g = keys(s, ['down']).s, card = screen(g).card, r = 1.62 / 9.81, num = (cell: string): number => +cell.replace(/[^\d.]/g, '');
  assert.equal(focused(g).id, 'gravity'); assert.deepEqual(card.table[0]!.cells, ['', 'As on Earth', 'For the Moon']);
  const row = (label: string): string[] => card.table.find(t => t.cells[0] === label)!.cells;
  const near = (got: number, want: number, label: string): void => assert.ok(Math.abs(got / want - 1) < 0.06, `${label}: ${got}, not ${want}`);
  const ev = VEHICLES.find(v => v.id === 'electric')!;
  // set up, its motors as r^1.5 and its pack as r, and its mass with them, at 2.3 kW/kg and 160 Wh/kg (vehicle.ts:
  // withDrive); what is sized for the weight with that mass
  const P = 220e3, E = 40 * 3.6e6, mass = ev.mass + (P * r ** 1.5 - P) * (1 / 3000 + 1 / 10000) + (E * r - E) / (160 * 3600), M = mass / ev.mass;
  near(num(row('Springs, front')[1]!), ev.setups.gravel.kf / 1000, 'springs as on Earth');
  near(num(row('Springs, front')[2]!), ev.setups.gravel.kf / 1000 * r * M, 'springs set up');
  near(num(row('Dampers, front')[2]!) / num(row('Dampers, front')[1]!), Math.sqrt(r) * M, 'dampers');
  near(num(row('Brake torque')[2]!) / num(row('Brake torque')[1]!), r * M, 'brakes');
  assert.deepEqual(row('Battery'), ['Battery', '40 kWh', '6.61 kWh']);
  // with the kit's 18 kg and, on the Moon, the panel that faces the sky: 6 kg a square metre, as much as the motors' loss
  // at half their power asks at 120 °C by day on Mars, at most 2.5 m² (vehicle.ts: SKY_PANEL)
  const panel = (power: number): number => 6 * Math.min(2.5, 0.5 * power * (1 / 0.93 - 1) / (0.8 * 5.670374419e-8 * (393 ** 4 - 250 ** 4) - 0.08 * 590 * Math.sin(51 * Math.PI / 180)));
  assert.deepEqual(row('Mass'), ['Mass', `${Math.round(ev.mass + 18 + panel(P))} kg`, `${Math.round(mass + 18 + panel(P * r ** 1.5))} kg`]);
  near(num(row('Power')[2]!) / num(row('Power')[1]!), r * Math.sqrt(r), 'power');
  near(num(row('Geared for')[2]!) / num(row('Geared for')[1]!), Math.sqrt(r), 'gearing');
  // set up, the car rests where it rests on Earth; on Earth's springs it stands higher under the Moon's weight
  assert.equal(row('Centre of mass')[2], `${Math.round(ev.setups.gravel.cgH * 100)} cm up`);
  const L = ev.a + ev.b, lift = (9.81 - 1.62) * (ev.mass + 18 + panel(P)) / 2 / L * (ev.b ** 2 / ev.setups.gravel.kf + ev.a ** 2 / ev.setups.gravel.kr) / L;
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
  assert.equal(row.label, 'Camera shake'); assert.equal(row.group, ''); assert.equal(row.value, '100%'); assert.ok(row.steps);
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

test('the field of view: a setting under the choice, on a slider by the degree from 40° to 80°, apart from the shake, which the choice and Esc leave alone', () => {
  const s = to(openMenu(FIRST_CHOICE, false), 'fov'), row = focused(s);
  assert.equal(row.label, 'Field of view'); assert.equal(row.group, 'Camera'); assert.equal(row.value, '60°'); assert.ok(row.steps);
  assert.deepEqual(row.gauge, { steps: 41, at: 20, built: 20, slider: true });
  assert.match(screen(s).card.note, /chase camera/);
  // the shake's row under it, in the same group
  assert.equal(screen(s).rows[screen(s).focus + 1]!.id, 'shake');
  // → to the end, where it stays; ← to the other end, where it stays; Enter and a click do what → does
  const right = (n: number): MenuState => keys(s, Array<MenuKey>(n).fill('right')).s;
  assert.deepEqual([1, 2, 20, 21].map(n => focused(right(n)).value), ['61°', '62°', '80°', '80°']);
  const narrow = keys(s, Array<MenuKey>(21).fill('left')).s;
  assert.equal(focused(narrow).value, '40°'); assert.equal(narrow.prefs.fov, -20); assert.deepEqual(focused(narrow).gauge, { steps: 41, at: 0, built: 20, slider: true });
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
  assert.equal(focused(to(openMenu(FIRST_CHOICE, false, false, { ...DEFAULT_PREFS, fov: -10, shake: 1, rumble: 1 }), 'fov')).value, '50°');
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
  assert.deepEqual(v.card.facts, [{ label: 'Time', value: '250.5' }, { label: 'Penalties', value: '5 s' }, { label: 'Previous best', value: '252.0' }]);
  // 80 − 81.5, 170.25 − 169, 250.5 − 252
  assert.deepEqual(v.card.table.map(r => r.cells), [['', 'Time', 'Best'], ['Split 1', '80.0', '−1.5'], ['Split 2', '170.3', '+1.3'], ['Finish', '250.5', '−1.5'], ['Standings'], ['1 · A. RIVAL', '249.0', ''], ['2 · YOU', '250.5', '']]);
  assert.deepEqual(v.card.table.map(r => r.mark), [false, false, false, false, false, false, true]);
  // slower than the best; a first time; a best from before splits were kept; a run that keeps none
  assert.equal(screen(s, { ...idle, finish: { ...fin, time: 255, fresh: false } }).sub, '+3.0 off your best, 252.0');
  const first = screen(s, { ...idle, finish: { ...fin, was: null } });
  assert.equal(first.sub, 'A first best time'); assert.deepEqual(first.card.table.slice(0, 3).map(r => r.cells), [['Split 1', '80.0'], ['Split 2', '170.3'], ['Finish', '250.5']]);
  const old = screen(s, { ...idle, finish: { ...fin, was: { time: 252, splits: [] } } });
  assert.deepEqual(old.card.table[0]!.cells, ['Split 1', '80.0']); assert.equal(old.card.facts[2]!.value, '252.0');
  const kept = screen(s, { ...idle, finish: { ...fin, was: null, fresh: false, note: 'No best time is kept.' } });
  assert.equal(kept.sub, ''); assert.equal(kept.card.note, 'No best time is kept.');
  // Retry starts it again, the replay is asked for, and Esc puts the result away
  assert.deepEqual(keys(s, ['enter'], ctx).acts, ['restart']); assert.deepEqual(keys(s, ['down', 'down', 'enter'], ctx).acts, ['replay']); assert.deepEqual(keys(s, ['back'], ctx).acts, ['back']);
  // Next stage drives the stage after this one on its shelf (since 2026-12-18), with the same car on the same world;
  // after the last, the first
  const next = pressMenu(pressMenu(s, 'down', ctx).state, 'enter', ctx), list = [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES];
  assert.equal(next.act, 'drive'); assert.equal(resolve(next.state.choice).def.id, list[1]!.id); assert.equal(v.rows[1]!.value, list[1]!.name);
  assert.equal(next.state.choice.car, FIRST_CHOICE.car); assert.equal(next.state.choice.world, FIRST_CHOICE.world);
  let c = FIRST_CHOICE; const ids = [resolve(c).def.id];
  for (let i = 0; i < list.length; i++) { c = pressMenu(pressMenu(openMenu(c, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state, 'enter', ctx).state.choice; ids.push(resolve(c).def.id); }
  assert.deepEqual(ids, [...list.map(d => d.id), list[0]!.id]);
  // on Titan Earth's stages are from another world, and after Earth's last comes the Moon's; Titan's own is alone on its
  // shelf, with none after it; and a test track goes to the next test track
  const titan = pressMenu(pressMenu(openMenu({ ...FIRST_CHOICE, world: 'titan', stage: COURSES.indexOf(ROAD_STAGES[ROAD_STAGES.length - 1]!) }, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state, 'enter', ctx).state.choice;
  assert.equal(titan.land, LAND_STAGES.find(d => d.world === 'moon')!.id);
  assert.ok(!screen(openMenu({ ...FIRST_CHOICE, world: 'titan', land: 'dune-corridor' }, false, false, DEFAULT_PREFS, 'result'), ctx).rows.some(r => r.id === 'next'));
  const track = screen(openMenu({ ...FIRST_CHOICE, test: 'strip' }, false, false, DEFAULT_PREFS, 'result'), ctx).rows[1]!;
  assert.equal(track.off, ''); assert.equal(pressMenu(pressMenu(openMenu({ ...FIRST_CHOICE, test: 'strip' }, false, false, DEFAULT_PREFS, 'result'), 'down', ctx).state, 'enter', ctx).state.choice.test, 'jumps');
  // the stage of the day and a stage of the driver's own have none after them, and no row for one
  for (const one of [{ ...FIRST_CHOICE, day: '2026-12-08' }, { ...FIRST_CHOICE, track: 'gravel' as const }])
    assert.deepEqual(screen(openMenu(one, false, false, DEFAULT_PREFS, 'result'), ctx).rows.map(r => r.id), ['retry', 'replay', 'home']);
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
  // (the school's last lesson has no next)
  const first = LESSONS[0]!, last = LESSONS[LESSONS.length - 1]!;
  const ctx = (lesson: string, passed: boolean): MenuContext => ({ ...idle, verdict: { lesson, passed, text: passed ? 'Passed · 3.9 s (the bar is 4.5 s)' : 'Not yet · 5.1 s, and the bar is 4.5 s' } });
  const s = openMenu(FIRST_CHOICE, false, false, DEFAULT_PREFS, 'result'), won = ctx(first.id, true), v = screen(s, won);
  // (its question's answer, over the rest: none was chosen; of its facts the best alone)
  assert.equal(v.title, 'Passed'); assert.equal(v.sub, '3.9 s (the bar is 4.5 s)'); assert.equal(v.card.title, first.name); assert.deepEqual(v.card.lines, []);
  assert.deepEqual(v.card.answer, quizAnswer(first, -1)); assert.equal(v.card.answer!.title, 'You made no guess'); assert.deepEqual(v.card.facts.map(f => f.label), ['Best']); assert.ok(v.wide);
  // the run's guess: right, or wrong with the answer beside it
  const guessed = (guess: number) => screen(s, { ...won, verdict: { ...won.verdict!, guess } }).card.answer!;
  assert.equal(guessed(1).title, 'Your guess: right'); assert.equal(guessed(0).title, 'Your guess: wrong'); assert.deepEqual(guessed(0).options.map(o => o.mark), ['wrong', 'right', '']);
  // passed, the next lesson is first and the screen's action (since 2026-12-31, as the user asked); not yet, Retry is
  assert.deepEqual(v.rows.map(r => r.id), ['next', 'retry', 'school', 'home']); assert.equal(v.rows[0]!.label, 'Next lesson'); assert.equal(v.rows[0]!.value, '2 · Rear-wheel drive');
  assert.deepEqual(v.rows.map(r => r.action), [true, false, false, false]);
  const lost = screen(s, ctx(first.id, false));
  assert.equal(lost.title, 'Not yet'); assert.equal(lost.sub, '5.1 s, and the bar is 4.5 s'); assert.deepEqual(lost.rows.map(r => r.id), ['retry', 'next', 'school', 'home']); assert.deepEqual(lost.rows.map(r => r.action), [true, false, false, false]);
  // Retry drives it again; Next lesson starts the one after it from here: its question over the result, which is as it
  // was beneath, and an answer drives it; Esc is the result again
  assert.equal(focused(s, won).id, 'retry'); assert.deepEqual(keys(s, ['enter'], won).acts, ['restart']);
  const next = pressMenu({ ...s, focus: 'next' }, 'enter', won), asked = screen(next.state, won);
  assert.equal(next.act, 'none'); assert.equal(next.state.screen, 'quiz'); assert.deepEqual(next.state.opened.map(o => [o.screen, o.focus]), [['result', 'next']]);
  assert.equal(asked.title, 'Passed'); assert.deepEqual(asked.card, screen({ ...s, focus: 'next' }, won).card); assert.equal(asked.dialog!.over, 'result');
  assert.equal(asked.dialog!.title, 'REAR-WHEEL DRIVE · Guess before you drive'); assert.equal(asked.dialog!.text, LESSONS[1]!.quiz!.question);
  const go = pressMenu(next.state, 'enter', won);
  assert.equal(go.act, 'lesson'); assert.equal(go.lesson, LESSONS[1]!.id); assert.equal(go.guess, 0);
  const put = pressMenu(next.state, 'back', won).state;
  assert.equal(put.screen, 'result'); assert.equal(put.focus, 'next'); assert.equal(screen(put, won).title, 'Passed');
  // its question answered before, it drives at once
  const known: MenuContext = { ...won, notebook: id => id === LESSONS[1]!.id ? { answer: { pick: 2, right: true } } : {} }, straight = pressMenu({ ...s, focus: 'next' }, 'enter', known);
  assert.equal(straight.act, 'lesson'); assert.equal(straight.lesson, LESSONS[1]!.id); assert.equal(straight.guess, undefined); assert.equal(straight.setting, undefined);
  // after the last lesson there is none: no row for one, and Retry is the action though it passed (the wing's result
  // goes back to its setting too)
  const end = screen(s, ctx(last.id, true));
  assert.deepEqual(end.rows.map(r => r.id), ['retry', 'setting', 'school', 'home']); assert.deepEqual(end.rows.map(r => r.action), [true, false, false, false]);
  // the school's list, on the lesson's chapter, over the home with nothing under that; Esc there is the home
  const school = keys(s, ['down', 'enter'], won).s;
  assert.equal(school.screen, 'school'); assert.equal(focused(school, won).id, first.chapter); assert.deepEqual(school.opened.map(o => o.screen), ['home']);
  const home = keys(school, ['back'], won).s;
  assert.equal(home.screen, 'home'); assert.equal(focused(home, won).id, 'school'); assert.equal(pressMenu(home, 'back', won).act, 'none'); assert.equal(pressMenu(home, 'back', won).state.screen, 'home');
  // with the lesson's run still in progress behind (the box: the car at rest, the stage not finished), the pause
  assert.equal(pressMenu(home, 'back', { ...won, running: true }).state.screen, 'pause');
  assert.equal(keys(s, ['up', 'up', 'enter'], won).s.screen, 'home');
});

test('the anti-lag is the setup\'s (AP of docs/PLAN.md): a row of the setup for a car with a turbo, on as the car is built and as recommended, in the address only where it is off, and not in the assists or a best time\'s key', () => {
  // the choice and the address: on unless ?antilag=0, and the bare address is on
  assert.equal(FIRST_CHOICE.antilag, true); assert.equal(choiceOf(new URLSearchParams('')).antilag, true);
  const off: Choice = { ...FIRST_CHOICE, antilag: false };
  assert.deepEqual(paramsOf(off), [['antilag', '0']]); assert.equal(choiceOf(new URLSearchParams('antilag=0')).antilag, false);
  assert.equal(choiceOf(new URLSearchParams('antilag=1')).antilag, true); assert.deepEqual(paramsOf(FIRST_CHOICE), []);
  // one best time whatever the anti-lag (the user, 2026-12-14): it is not in the key
  assert.equal(resolve(off).key, resolve(FIRST_CHOICE).key);
  // the presets: Stock and the recommendation have it on; off, the setup is the driver's own
  assert.equal(recommendedChoice(off).antilag, true); assert.equal(presetOf(off), 'own'); assert.equal(presetOf({ ...off, antilag: true }), presetOf(FIRST_CHOICE));
  // the setup's screen: a row for it with the four-wheel-drive car (a turbo), none for the others; ← turns it off and
  // makes the setup the driver's own, and Stock puts it on again
  const setupOf = (c: Choice): MenuState => keys(to(openMenu(c, false), 'setup'), ['enter']).s;
  const st = setupOf(FIRST_CHOICE), row = (s: MenuState) => screen(s).rows.find(r => r.id === 'antilag');
  assert.equal(st.screen, 'setup'); assert.equal(row(st)?.value, 'On'); assert.equal(row(st)?.gauge?.built, 1);
  for (const v of VEHICLES.filter(x => x.id !== FIRST_CHOICE.car)) assert.equal(row(setupOf({ ...FIRST_CHOICE, car: v.id })), undefined, v.id);
  const turned = keys({ ...st, focus: 'antilag' }, ['left']).s;
  assert.equal(turned.choice.antilag, false); assert.equal(row(turned)?.value, 'Off'); assert.equal(turned.preset, 'own');
  assert.equal(screen(turned).rows.find(r => r.id === 'preset')!.value, 'Your own');
  const rec = keys({ ...turned, focus: 'preset' }, ['right']).s, stock = keys(rec, ['right']).s;
  assert.equal(rec.preset, 'recommended'); assert.equal(rec.choice.antilag, true);
  assert.equal(stock.preset, 'built'); assert.equal(stock.choice.antilag, true);
  // the assists have no row for it
  const aids = keys(to(openMenu(FIRST_CHOICE, false), 'assists'), ['enter']).s;
  assert.deepEqual(screen(aids).rows.map(r => r.id), ['abs', 'tc', 'steer', 'damage', 'done']);
  // the damage (AY of docs/PLAN.md): Realistic, as the page starts; → Gentle, the page's, kept as the aids are, and said
  const gentle = keys({ ...aids, focus: 'damage' }, ['right']).s;
  assert.equal(screen(aids).rows.find(r => r.id === 'damage')!.value, 'Realistic'); assert.equal(gentle.prefs.damage, 1); assert.equal(screen(gentle).rows.find(r => r.id === 'damage')!.value, 'Gentle');
  assert.equal(keys(gentle, ['right']).s.prefs.damage, 1, 'the gauge stops at its end'); assert.ok(sameChoice(gentle.choice, aids.choice), 'the choice is as it was');
  assert.equal(screen(keys(gentle, ['back']).s).rows.find(r => r.id === 'assists')!.value, 'Damage gentle');
});

test('Back goes one level up, always (AS of docs/PLAN.md): the top is the pause while a run is in progress and the home otherwise; on the pause it is Resume, on the home nothing', () => {
  const other: Choice = { ...FIRST_CHOICE, world: 'mars' }, run: MenuContext = { ...busy, runChoice: FIRST_CHOICE };
  // the home with nothing behind: Back does nothing, and no Esc is offered or a back button shown
  const home = openMenu(FIRST_CHOICE, false), hv = screen(home);
  assert.equal(home.screen, 'home'); assert.equal(pressMenu(home, 'back', idle).act, 'none'); assert.equal(pressMenu(home, 'back', idle).state, home);
  assert.ok(!hv.keys.some(k => k.key === 'Esc')); assert.ok(!hv.back);
  // the pause: Back is Resume, and Esc says so
  const pause = openMenu(FIRST_CHOICE, true), pv = screen(pause, run);
  assert.equal(pressMenu(pause, 'back', run).act, 'resume'); assert.deepEqual(pv.keys.find(k => k.key === 'Esc'), { key: 'Esc', does: 'resume' }); assert.ok(pv.back);
  // from any screen, Back goes up one screen at a time to the top, and from there no further
  const deep = keys(to(openMenu(FIRST_CHOICE, false), 'car'), ['enter']).s;
  assert.equal(deep.screen, 'car');
  const up = keys(deep, ['back', 'back', 'back', 'back']);
  assert.equal(up.s.screen, 'home'); assert.deepEqual(up.acts, []);
  // the pause's Main menu, and Back from there: the pause again, on its Main menu row
  const fromPause = keys(pause, ['up', 'enter'], run).s;
  assert.equal(fromPause.screen, 'home');
  const back = keys(fromPause, ['back'], run).s;
  assert.equal(back.screen, 'pause'); assert.equal(back.focus, 'home');
  // a home that a row went to one way (the result's Main menu, the school's list after a lesson, the first visit's
  // Menu) has nothing under it: with a run in progress Back goes up to the pause, on the run's choice, and Back there
  // is Resume; with none it does nothing
  const oneWay = { ...openMenu(other, false), opened: [] }, upTo = pressMenu(oneWay, 'back', run);
  assert.equal(upTo.act, 'none'); assert.equal(upTo.state.screen, 'pause'); assert.equal(upTo.state.focus, 'home'); assert.ok(sameChoice(upTo.state.choice, FIRST_CHOICE), 'the pause has the run\'s choice');
  assert.deepEqual(screen(oneWay, run).keys.find(k => k.key === 'Esc'), { key: 'Esc', does: 'back' }); assert.ok(screen(oneWay, run).back);
  assert.equal(pressMenu(upTo.state, 'back', run).act, 'resume');
  const firstVisit = openMenu(FIRST_CHOICE, false, true, DEFAULT_PREFS, 'first'), menu = keys(firstVisit, ['down', 'enter']).s;
  assert.equal(menu.screen, 'home'); assert.equal(pressMenu(menu, 'back', idle).act, 'none'); assert.equal(pressMenu(menu, 'back', idle).state.screen, 'home');
  assert.equal(pressMenu(firstVisit, 'back', idle).act, 'none');
  // the result hides, to show the car where it stopped, as before: the run behind it is over
  assert.equal(pressMenu(openMenu(FIRST_CHOICE, false, false, DEFAULT_PREFS, 'result'), 'back', idle).act, 'back');
});

test('a long walk of random keys and clicks: every state shows a screen, with its keys on one of its rows and as deep as its place', () => {
  const R = rng(17), all: MenuKey[] = ['up', 'down', 'left', 'right', 'enter', 'back'];
  let s = openMenu(FIRST_CHOICE, false, true), drives = 0, ctx = idle;
  const seen = new Set<string>();
  for (let i = 0; i < 14000; i++) {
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
  for (const act of ['resume', 'restart', 'drive']) assert.ok(asked.has(act), `the walk asked for ${act}`);
  // Back leaves the menu for a run only as Resume: no key leaves it for a run that is still paused (AS)
  assert.ok(!asked.has('back'), 'the walk from the pause left the menu for a paused run');
  assert.ok(seen.has('pause'));
  for (const id of ['home', 'hub', 'event', 'map', 'custom', 'stage', 'car', 'setup', 'assists', 'lab', 'school', 'chapter', 'notebook', 'quiz', 'options']) assert.ok(seen.has(id), `the walk came to ${id}`);
});

test('a time trial\'s stages are tiles on their shelves, each with its route as it is driven on the world chosen (in place of a picture since 2026-12-17)', () => {
  // a route that says what it was asked for: the stage's id and the land's
  const routed: MenuContext = { ...idle, route: (def, land) => ({ of: `${def.id}/${land.id}` }) as unknown as Route };
  const of = (r: { route?: Route } | Card): string => (r.route as unknown as { of: string } | null | undefined)?.of ?? '';
  const top = keys(to(openMenu(FIRST_CHOICE, false), 'stage', routed), ['enter'], routed).s, tv = screen(top, routed);
  // each shelf's tile has the route of its stage that is chosen, or of its first
  assert.deepEqual(tv.rows.map(of), ['north-cut/earth', 'crater-ring/earth', 'crater-rim/earth', `${resolve({ ...FIRST_CHOICE, track: 'gravel' }).def.id}/earth`, 'test-strip-tarmac/earth']);
  const st = keys(top, ['enter'], routed).s, v = screen(st, routed);
  assert.ok(v.tiles); assert.equal(focused(st, routed).id, 'course:north-cut'); assert.equal(of(focused(st, routed)), 'north-cut/earth');
  // how they are driven over them, with no route
  assert.deepEqual(v.rows.filter(r => r.size === 'small').map(r => r.id), ['direction', 'length']);
  assert.ok(v.rows.filter(r => r.size === 'small').every(r => !r.route));
  assert.ok(v.rows.every(r => r.size === 'tile' || r.size === 'small')); assert.ok(v.rows.every(r => !r.group));
  // the keys move in two directions and choose as they go; Enter on the small tiles changes how the stages are driven
  const right = keys(st, ['right'], routed).s, down = keys(st, ['down'], routed).s;
  assert.equal(focused(right, routed).id, v.rows[3]!.id); assert.equal(resolve(right.choice).def.id, v.rows[3]!.id.slice(7)); assert.equal(focused(down, routed).id, v.rows[4]!.id);
  const up = keys(st, ['up'], routed).s;
  assert.equal(focused(up, routed).id, 'direction'); assert.equal(focused(keys(up, ['right'], routed).s, routed).id, 'length'); assert.equal(keys(up, ['right'], routed).s.choice.reverse, false);
  assert.equal(keys(up, ['enter'], routed).s.choice.reverse, true); assert.equal(keys(up, ['enter'], routed).s.screen, 'shelf');
  // on every world, in every way a stage is driven, on every shelf, each tile's route is the one its card has once the
  // keys come to it (the card's is the route of what is chosen: courseCard), and the stage's own, the other way or as a sprint
  let tiles = 0;
  for (const w of WORLDS) for (const reverse of [false, true]) for (const short of [false, true]) {
    const s1 = keys(to(openMenu({ ...FIRST_CHOICE, world: w.id, car: 'electric', reverse, short }, false), 'stage', routed), ['enter'], routed).s;
    for (const shelf of screen(s1, routed).rows.filter(r => r.id.startsWith('shelf:'))) {
      const s0 = keys({ ...s1, focus: shelf.id }, ['enter'], routed).s, rows = screen(s0, routed).rows;
      assert.equal(s0.screen, 'shelf');
      rows.forEach((r, n) => {
        if (r.size !== 'tile') return;
        const there = hoverMenu(s0, n, routed).state, card = screen(there, routed).card;
        assert.ok(of(r), `${w.id} ${r.id}: a route`); assert.equal(of(r), of(card), `${w.id} ${r.id} ${reverse} ${short}`);
        assert.equal(of(r).split('/')[0], resolve(there.choice).def.id); tiles++;
      });
    }
  }
  assert.equal(tiles, WORLDS.length * 4 * (COURSES.length + LAND_STAGES.length + 3), 'every course, every landform and the three test tracks, on every world');
  assert.equal(of(focused(keys(to(openMenu({ ...FIRST_CHOICE, reverse: true }, false), 'stage', routed), ['enter', 'enter'], routed).s, routed)), `${resolve({ ...FIRST_CHOICE, reverse: true }).def.id}/earth`);
  assert.notEqual(resolve({ ...FIRST_CHOICE, reverse: true }).def.id, 'north-cut');
  // on another world the routes are on that world's land, its own landform's among them
  const moon = keys(to(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false), 'stage', routed), ['enter'], routed).s, mv = screen(moon, routed);
  assert.deepEqual(mv.rows.slice(0, 3).map(of), ['crater-rim/moon', 'crater-ring/moon', 'north-cut/moon']);
  // with no route to show, the tiles have none
  assert.ok(screen(st).rows.every(r => !r.route)); assert.ok(screen(top).rows.every(r => !r.route));
  // a rally's stages are rows to read, with the stage's route on the card, on the land of the world it is on
  const rally = keys(to(openMenu({ ...FIRST_CHOICE, rally: RALLIES[0]!.id }, false), 'stage', routed), ['enter'], routed).s, rv = screen(rally, routed);
  assert.equal(rv.tiles, false); assert.ok(rv.rows.every(r => !r.route)); assert.ok(of(rv.card));
});

test('the cars: the five as built and no car of the driver\'s own (the user\'s word, 2026-12-14); a build that an address names is said, and a car chosen is as built', () => {
  const hub = to(openMenu(FIRST_CHOICE, false), 'car');
  assert.equal(focused(hub).value, VEHICLES[0]!.name);
  assert.ok(!screen(keys(hub, ['enter']).s).rows.some(r => r.id.startsWith('own')), 'no row for a car of your own');
  assert.ok(!screen(keys(to(openMenu(FIRST_CHOICE, false), 'setup'), ['enter']).s).rows.some(r => r.id.startsWith('build:')));
  // on the hub ← → go through the five, round
  const seen: string[] = []; let h = hub;
  for (let i = 0; i < VEHICLES.length + 1; i++) { h = keys(h, ['right']).s; seen.push(focused(h).value); }
  assert.deepEqual(seen, [...VEHICLES.slice(1), ...VEHICLES.slice(0, 2)].map(v => v.name));
  // an address's build (?power=1.25) is said on the hub, and is the car that is current in the list
  const built = to(openMenu({ ...FIRST_CHOICE, power: 1.25 }, false), 'car');
  assert.equal(focused(built).value, `${VEHICLES[0]!.name} · built otherwise`);
  const list = keys(built, ['enter']).s;
  assert.equal(focused(list).id, 'car:' + VEHICLES[0]!.id); assert.ok(focused(list).current);
  // a car chosen from the list, or stepped to on the hub, is as built; Esc puts the build back
  const other = keys(list, ['down']).s;
  assert.deepEqual([other.choice.car, other.choice.mass, other.choice.power, other.choice.grip], [VEHICLES[1]!.id, 1, 1, 1]);
  assert.equal(keys(other, ['back']).s.choice.power, 1.25);
  assert.deepEqual([keys(built, ['right']).s.choice.power, focused(keys(built, ['right']).s).value], [1, VEHICLES[1]!.name]);
});

test('a row with nothing to choose is not there, a number between the steps goes to the step past it, and more air on a world with none is not a custom world', () => {
  // on Earth there is nothing to set the car up for: no row, and so nothing that changes the best time's key; on
  // the Moon there is, and it steps
  const setup = keys(to(openMenu(FIRST_CHOICE, false), 'setup'), ['enter']).s;
  assert.ok(!screen(setup).rows.some(r => r.id === 'gravity')); assert.ok(screen(setup).rows.every(r => !r.off));
  const lunar = keys(to(openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric' }, false), 'setup'), ['enter', 'down']).s;
  assert.equal(focused(lunar).id, 'gravity'); assert.equal(focused(lunar).value, 'The Moon'); assert.ok(focused(lunar).steps);
  assert.equal(pressMenu(lunar, 'right', idle).state.choice.setUp, false); assert.equal(focused(pressMenu(lunar, 'right', idle).state).value, 'Earth');
  // an address's ?gravity=4.2 is between 3.5 and 5: → is more and ← less
  const world: Choice = { ...FIRST_CHOICE, world: 'mars', car: 'electric', gravity: 4.2 };
  const custom = keys(to(openMenu(world, false), 'world'), ['enter', 'enter', 'down']).s;
  assert.equal(custom.screen, 'custom'); assert.equal(focused(custom).id, 'gravity');
  assert.equal(pressMenu(custom, 'right', idle).state.choice.gravity, 5); assert.equal(pressMenu(custom, 'left', idle).state.choice.gravity, 3.5);
  // twice the air of the Moon, which has none, is the Moon as it is, and is named so
  const moon = openMenu({ ...FIRST_CHOICE, world: 'moon', car: 'electric', air: 2 }, false), hub = screen(to(moon, 'world'));
  assert.equal(hub.rows[hub.focus]!.value, 'Moon'); assert.doesNotMatch(hub.footer, /custom/i);
  assert.equal(screen(keys(to(moon, 'world'), ['enter']).s).chart!.chosen, 'moon');
});

test('the driving school: the hub counts the lessons passed, the screen lists them, Enter opens a chapter on its steps, and Enter on one asks its question and then the page for it', () => {
  // (the chapter on launching passed, its two steps)
  const passed: MenuContext = { ...idle, figure: l => l.chapter === 'ch-launch' ? 5.21 : null, bar: l => barOf(l, 100) };
  const hub = screen(openMenu(FIRST_CHOICE, false), passed).rows.find(r => r.id === 'school')!;
  assert.equal(hub.detail, `2 of ${LESSONS.length} passed`); assert.equal(hub.value, 'STOP IN THE BOX', 'the next lesson');
  assert.equal(screen(openMenu(FIRST_CHOICE, false)).rows.find(r => r.id === 'school')!.detail, `0 of ${LESSONS.length} passed`);
  const all = screen(openMenu(FIRST_CHOICE, false), { ...idle, figure: () => 1 }).rows.find(r => r.id === 'school')!;
  assert.equal(all.value, 'All passed'); assert.equal(all.detail, `${LESSONS.length} of ${LESSONS.length} passed`);
  // opened: on the first lesson that is not passed
  let s = openMenu(FIRST_CHOICE, false);
  s = tile(s, 'school', passed);
  const v = screen(s, passed);
  // the list: since 2026-12-21 the six chapters, a row each, with no headings; since 2026-12-31 the notebook after them
  assert.equal(v.id, 'school'); assert.equal(v.title, 'Driving school');
  assert.deepEqual(v.rows.map(r => r.id), ['ch-launch', 'ch-braking', 'ch-jumps', 'ch-corners', 'ch-snow', 'ch-setup', 'notebook']); assert.ok(v.rows.every(x => !x.group));
  assert.deepEqual(v.rows.map(r => r.label), ['LAUNCH', 'BRAKING', 'JUMPS', 'CORNERS', 'SNOW', 'SETUP', 'Notebook']);
  assert.deepEqual(v.rows.map(r => r.value), ['2 of 2 passed', '0 of 7 passed', '0 of 4 passed', '0 of 6 passed', '0 of 5 passed', '0 of 2 passed', '']); assert.equal(v.rows[v.focus]!.id, 'ch-braking'); assert.deepEqual(v.keys.map(k => k.does), ['move', 'open', 'back']);
  assert.equal(v.card.title, 'BRAKING'); assert.match(v.card.sub, /^7 steps · Tarmac, Gravel, Electric car, The Moon, Mars, Titan, LHS 1140 b$/);
  assert.deepEqual(v.card.facts, [{ label: 'Passed', value: '0 of 7', share: 0 }, { label: 'Next', value: '1 · Tarmac' }]);
  // Enter opens the chapter on its steps, a row each, at the first not passed (since 2026-12-31, as the user asked:
  // "remove the steps chooser, instead having steps as a submenu"); the card is the step's: what it asks, how it is
  // judged, and what it shows of the physics while it is driven; its tip, which tells its question's answer, once that
  // is answered. Nothing there is set: no row steps
  const r = pressMenu(s, 'enter', passed), b = screen(r.state, passed);
  assert.equal(r.act, 'none'); assert.equal(b.id, 'chapter'); assert.equal(b.title, 'BRAKING'); assert.equal(b.sub, '0 of 7 passed'); assert.ok(b.back); assert.equal(b.dialog, null);
  assert.deepEqual(b.rows.map(x => x.label), ['1 · Tarmac', '2 · Gravel', '3 · Electric car', '4 · The Moon', '5 · Mars', '6 · Titan', '7 · LHS 1140 b']); assert.equal(b.rows[b.focus]!.id, 'braking');
  assert.ok(b.rows.every(x => !x.steps && !x.gauge && !x.value)); assert.equal(b.confirm, 'Start lesson'); assert.deepEqual(b.keys.map(k => k.does), ['move', 'start', 'back']);
  assert.equal(b.card.title, 'STOP IN THE BOX'); assert.equal(b.card.lines.length, 2); assert.equal(b.card.lines[0], lessonOf('braking')!.task); assert.match(b.card.lines[1]!, /stands still with all of it inside the lime box/);
  assert.match(b.card.note, /^On screen: Stopping guide\. White bars on the road ahead show where the car would stop if you braked fully now\./);
  const answered: MenuContext = { ...passed, notebook: id => id === 'braking' ? { answer: { pick: 1, right: true } } : {} };
  assert.deepEqual(screen(r.state, answered).card.lines.slice(2), [lessonOf('braking')!.tip]);
  assert.deepEqual(b.card.facts, [{ label: 'Target', value: '13.7 s' }, { label: 'Best', value: 'Not passed yet' }, { label: 'Assists', value: 'Standard' }]);
  // over a lesson's run the pause has no Assists row, nor Run setup: the lesson fixes them, and its car
  assert.ok(!screen(openMenu(FIRST_CHOICE, true), { ...busy, taught: true }).rows.some(x => x.id === 'assists' || x.id === 'change'));
  assert.ok(screen(openMenu(FIRST_CHOICE, true), busy).rows.some(x => x.id === 'assists'));
  // Enter: its question first, as a dialog; once it is answered, the page is asked for the lesson
  assert.equal(pressMenu(r.state, 'enter', passed).state.screen, 'quiz');
  const go = pressMenu(r.state, 'enter', answered);
  assert.equal(go.act, 'lesson'); assert.equal(go.lesson, 'braking'); assert.equal(go.guess, undefined); assert.equal(go.state.choice, s.choice, 'the choice is as it was');
  // Esc is the list on the chapter's row
  const back = pressMenu(r.state, 'back', passed).state;
  assert.equal(back.screen, 'school'); assert.equal(back.focus, 'ch-braking');
  // a click on a chapter opens it, whichever row the keys were on; the pointer over a step only reads it, a click starts
  // it, and a finger's first tap reads it and its second starts it
  const clicked = clickMenu(s, 4, 0, passed).state, c4 = screen(clicked, passed);
  assert.equal(c4.id, 'chapter'); assert.equal(c4.title, 'SNOW'); assert.equal(c4.rows[c4.focus]!.id, 'snow'); assert.match(c4.card.note, /^On screen: Grip circle\. .*front and the rear/);
  const over = hoverMenu(clicked, 4, passed);
  assert.equal(over.act, 'none'); assert.equal(screen(over.state, passed).id, 'chapter'); assert.equal(screen(over.state, passed).card.sub, 'FROST LINE · Earth · Fan car');
  assert.equal(clickMenu(clicked, 4, 0, passed).state.lesson, 'snow-fan'); assert.equal(clickMenu(clicked, 4, 0, passed).state.screen, 'quiz');
  const tap = clickMenu(clicked, 4, 0, passed, true).state;
  assert.equal(tap.screen, 'chapter'); assert.equal(tap.focus, 'snow-fan'); assert.equal(clickMenu(tap, 4, 0, passed, true).state.screen, 'quiz');
  // a chapter all passed opens on its first step, and a step passed says so with its best time
  const launch = screen(pressMenu({ ...s, focus: 'ch-launch' }, 'enter', passed).state, passed);
  assert.equal(launch.focus, 0); assert.match(launch.card.lines[0]!, /quarter mile \(0\.40 km\)/); assert.equal(launch.sub, '2 of 2 passed'); assert.deepEqual(launch.rows.map(x => x.value), ['Passed · 5.2 s', 'Passed · 5.2 s']);
  // the chapter's card on the list: its steps, how many are passed, and the next; and the notebook's, each chapter's
  const corners = screen(keys(s, ['down', 'down'], passed).s, passed).card;
  assert.equal(corners.title, 'CORNERS'); assert.equal(corners.sub, '6 steps · North Cut, Hairpins, Front-wheel drive, Electric car, The Moon, LHS 1140 b');
  assert.deepEqual(corners.facts, [{ label: 'Passed', value: '0 of 6', share: 0 }, { label: 'Next', value: '1 · North Cut' }]);
  const notes = screen({ ...s, focus: 'notebook' }, passed).card;
  assert.equal(notes.title, 'Notebook'); assert.equal(notes.sub, `2 of ${LESSONS.length} passed`); assert.deepEqual(notes.facts.map(f => [f.label, f.value, f.share]).slice(0, 2), [['LAUNCH', '2 of 2', 1], ['BRAKING', '0 of 7', 0]]); assert.equal(notes.facts.length, 6);
  // a lesson on a stage: its bar from the pace, as a time; with no pace to ask, as a share
  const at = (id: string, ctx = passed) => pressMenu({ ...s, focus: id }, 'enter', ctx).state;
  const north = screen(at('ch-corners'), passed);
  assert.equal(north.card.title, 'CORNERS'); assert.match(north.card.sub, /^NORTH CUT · Earth/); assert.equal(north.card.facts[0]!.value, '2:22.9');
  assert.equal(screen(at('ch-corners', idle)).card.facts[0]!.value, '70% of the pace');
  assert.equal(pressMenu(s, 'back', passed).state.screen, 'home');
  // a lesson's card names its track, world and car
  assert.equal(screen(keys(r.state, ['down', 'down', 'down'], passed).s, passed).card.sub, 'STRAIGHT · Moon · Electric');
});

test('the chapter on braking: a step asks its question as a dialog first, until it is answered; the school\'s notebook; and its result, with the answer and the speeds', () => {
  const won: MenuContext = { ...idle, figure: l => l.chapter === 'ch-launch' ? 5.21 : null };
  // the home's tile opens the list on the chapter's row, the next lesson's
  const list = tile(openMenu(FIRST_CHOICE, false), 'school', won);
  assert.equal(list.screen, 'school'); assert.equal(list.focus, 'ch-braking');
  const s = pressMenu(list, 'enter', won).state, gravel = pressMenu(s, 'down', won).state, v = screen(gravel, won);
  assert.equal(s.focus, 'braking'); assert.equal(gravel.focus, 'loose'); assert.equal(v.card.title, 'BRAKING ON GRAVEL');
  // the question is not on the screen, and the tip, which tells its answer, waits for it
  const quiz = lessonOf('loose')!.quiz!;
  assert.deepEqual(v.card.lines.slice(2), []); assert.ok(!JSON.stringify(v).includes(quiz.question));
  // Enter: the question, as a dialog over the chapter's steps, which are as they were beneath it; the keys go to the
  // dialog's rows, the three distances and Skip, on the first
  const asked = pressMenu(gravel, 'enter', won), d = screen(asked.state, won);
  assert.equal(asked.act, 'none'); assert.equal(asked.state.screen, 'quiz'); assert.equal(d.id, 'quiz');
  assert.deepEqual(d.dialog && { ...d.dialog, rows: d.dialog.rows.map(r => r.label) }, { over: 'chapter', title: 'BRAKING ON GRAVEL · Guess before you drive', text: quiz.question, note: 'Choose the closest. The result gives the answer.', rows: ['5 m', '7 m', '9 m', 'Skip the question'], focus: 0 });
  assert.deepEqual(d.rows, v.rows); assert.equal(d.rows[d.focus]!.id, 'loose'); assert.equal(d.title, v.title); assert.equal(d.sub, v.sub); assert.deepEqual(d.card, v.card);
  assert.deepEqual(d.keys, [{ key: '↑ ↓', does: 'move' }, { key: 'Enter', does: 'choose' }, { key: 'Esc', does: 'back' }]);
  // ↑ ↓ go round its rows; Enter on an answer drives the step with it
  assert.equal(keys(asked.state, ['down', 'down'], won).s.focus, 'a2'); assert.equal(keys(asked.state, ['up'], won).s.focus, 'skip');
  const go = keys(asked.state, ['down', 'down', 'enter'], won);
  const picked = pressMenu({ ...asked.state, focus: 'a2' }, 'enter', won);
  assert.equal(picked.act, 'lesson'); assert.equal(picked.lesson, 'loose'); assert.equal(picked.guess, 2); assert.equal(picked.state.screen, 'chapter'); assert.equal(picked.state.focus, 'loose');
  assert.deepEqual(go.acts.at(-1), 'lesson');
  // Skip drives it with none (−1), and the question is asked again at the next start; a click and the pointer go to
  // the dialog's rows; Esc goes back to the steps, on the step
  const skipped = pressMenu({ ...asked.state, focus: 'skip' }, 'enter', won);
  assert.equal(skipped.act, 'lesson'); assert.equal(skipped.guess, -1);
  assert.equal(clickMenu(asked.state, 1, 0, won).guess, 1); assert.equal(hoverMenu(asked.state, 3, won).state.focus, 'skip');
  const esc = pressMenu(asked.state, 'back', won).state;
  assert.equal(esc.screen, 'chapter'); assert.equal(esc.focus, 'loose'); assert.equal(screen(esc, won).dialog, null);
  // answered before (kept in the notebook): Enter drives it, and the tip is on its card
  const known: MenuContext = { ...won, notebook: id => id === 'loose' ? { answer: { pick: 0, right: false } } : {} };
  assert.equal(pressMenu(gravel, 'enter', known).act, 'lesson'); assert.deepEqual(screen(gravel, known).card.lines.slice(2), [lessonOf('loose')!.tip]);
  // the notebook, from the school's list: every chapter's steps, each chapter under its name, at the first not passed;
  // of braking the driver's own stop from 40 km/h, and on its card what the car can do as bars
  const notes: MenuContext = { ...won, notebook: id => id === 'box-moon' ? { stop: 47.93, answer: { pick: 0, right: false } } : {} };
  const opens = pressMenu({ ...list, focus: 'notebook' }, 'enter', notes).state, whole = screen(opens, notes);
  assert.equal(whole.id, 'notebook'); assert.equal(whole.title, 'Notebook'); assert.equal(opens.focus, 'braking'); assert.deepEqual(whole.rows.map(r => r.id), LESSONS.map(l => l.id));
  assert.deepEqual(whole.rows.filter(r => r.group).map(r => [r.group, r.id]), [['LAUNCH', 'launch'], ['BRAKING', 'braking'], ['JUMPS', 'jumps'], ['CORNERS', 'corners'], ['SNOW', 'snow'], ['SETUP', 'gearing']]);
  const book = keys(opens, ['down', 'down', 'down'], notes).s, nb = { ...screen(book, notes), rows: screen(book, notes).rows.slice(2, 9) };
  assert.equal(book.focus, 'box-moon'); assert.deepEqual(nb.rows.map(r => r.label), ['Tarmac', 'Gravel', 'Electric car', 'The Moon', 'Mars', 'Titan', 'LHS 1140 b']);
  assert.deepEqual(nb.rows.map(r => r.value), ['—', '—', '—', '47.9 m', '—', '—', '—']);
  const most = Math.max(...['braking', 'loose', 'box-earth', 'box-moon', 'box-mars', 'box-titan', 'box-lhs1140b'].map(id => stopFrom(lessonOf(id)!)!), 47.93);
  assert.deepEqual(nb.card.facts[3], { label: 'The Moon', value: '45.7 m · you 47.9 m', share: 45.7 / most }); assert.deepEqual(nb.card.facts[0], { label: 'Tarmac', value: '7.1 m', share: 7.1 / most });
  assert.equal(nb.card.sub, 'Braking · from 40 km/h to a stop'); assert.deepEqual(nb.card.lines.slice(1), ['The Moon: not passed yet.', 'Your guess for the stop from 40 km/h, brake held: 8 m; the closest is 46 m.']);
  // (the first step's question is of 80 km/h)
  const tarmac: MenuContext = { ...won, notebook: id => id === 'braking' ? { answer: { pick: 1, right: true } } : {} };
  assert.equal(screen({ ...book, focus: 'braking' }, tarmac).card.lines.at(-1), 'Your guess for the stop from 80 km/h, brake held: 26 m, right.');
  assert.equal(screen({ ...book, focus: 'box-mars' }, notes).card.lines.at(-1), 'No guess yet.');
  // Enter on a step: its chapter's steps, on it; Esc there is the notebook as it was, and then the list
  const mars = pressMenu({ ...book, focus: 'box-mars' }, 'enter', notes).state;
  assert.equal(mars.screen, 'chapter'); assert.equal(mars.focus, 'box-mars'); assert.equal(screen(mars, notes).title, 'BRAKING');
  const back = pressMenu(mars, 'back', notes).state, out = pressMenu(back, 'back', notes).state;
  assert.equal(back.screen, 'notebook'); assert.equal(back.focus, 'box-mars'); assert.equal(out.screen, 'school'); assert.equal(out.focus, 'notebook');
  // the result: the answer and the guess, the driver's stop from 40 km/h, and the speeds along the strip against the
  // best run in the lesson the quiz compares it with, where one is kept; no table
  const verdict = { lesson: 'box-moon', passed: false, text: 'Not yet · past the box: brake sooner', figure: Infinity, guess: 0, stop: 47.93, trace: [0, 20, 40] };
  const kept: MenuContext = { ...busy, verdict, notebook: id => id === 'box-earth' ? { trace: [0, 50, 90] } : {} };
  const result = screen({ ...openMenu(FIRST_CHOICE, true), screen: 'result' }, kept);
  assert.deepEqual(result.rows.map(r => r.id), ['retry', 'next', 'school', 'home']); assert.equal(result.rows[1]!.label, 'Next lesson'); assert.equal(result.rows[1]!.value, '5 · Mars');
  assert.deepEqual(result.card.answer, quizAnswer(lessonOf('box-moon')!, 0)); assert.equal(result.card.answer!.guess, 'wrong');
  assert.deepEqual(result.card.lines, ['Your stop from 40 km/h with the brake held: 47.9 m; the car can do it in 45.7 m.']);
  assert.deepEqual(result.card.table, []);
  assert.deepEqual(result.card.chart, { length: 300, step: 5, box: [250, 270], lines: [{ name: 'This run', speeds: [0, 20, 40], mark: true }, { name: 'Electric car, your best', speeds: [0, 50, 90], mark: false }] });
  assert.deepEqual(screen({ ...openMenu(FIRST_CHOICE, true), screen: 'result' }, { ...kept, notebook: () => ({}) }).card.chart!.lines.map(l => l.name), ['This run'], 'none kept, this run alone');
});

test('a lesson\'s result: Next lesson is its chapter\'s next step, or the next chapter\'s first, by name; after the school\'s last none', () => {
  const result = (lesson: string, passed: boolean) => screen({ ...openMenu(FIRST_CHOICE, true), screen: 'result' }, { ...busy, verdict: { lesson, passed, text: passed ? 'Passed · 10.0 s' : 'Not yet · 20.0 s' } });
  const next = (lesson: string) => { const r = result(lesson, true).rows.find(x => x.id === 'next'); return r ? [r.label, r.value] : null; };
  assert.deepEqual(result('rear-launch', true).rows.map(r => r.id), ['next', 'retry', 'school', 'home']);
  assert.deepEqual(next('rear-launch'), ['Next lesson', 'BRAKING · Tarmac']); assert.deepEqual(next('snow'), ['Next lesson', '2 · Rear-wheel drive']);
  assert.deepEqual(next('corners-lhs1140b'), ['Next lesson', 'SNOW · Four-wheel drive']); assert.deepEqual(next('snow-fan'), ['Next lesson', 'SETUP · Gearing']); assert.deepEqual(next('box-lhs1140b'), ['Next lesson', 'JUMPS · Four-wheel drive']);
  assert.equal(next('wing'), null);
  // from each, Next lesson starts it: its question over the result, but for the setup's, whose setting is the task
  for (const [i, l] of LESSONS.slice(0, -1).entries()) {
    const ctx: MenuContext = { ...busy, verdict: { lesson: l.id, passed: true, text: 'Passed' } }, to = pressMenu({ ...openMenu(FIRST_CHOICE, false), screen: 'result', focus: 'next' }, 'enter', ctx).state, after = LESSONS[i + 1]!;
    assert.equal(to.lesson, after.id); assert.equal(to.screen, after.setup ? 'lesson' : 'quiz', after.id);
  }
});

test('a lesson of the setup: its screen opens the one setting, as it comes; ← → change it, Start drives it so, and its result goes back to it (step 3 of AR)', () => {
  // (since 2026-12-21 the setup's two lessons are the steps of the chapter SETUP)
  const list = tile(openMenu(FIRST_CHOICE, false), 'school'), setting = (x: ReturnType<typeof screen>) => x.rows.find(r => r.id === 'setting')!;
  const steps = pressMenu({ ...list, focus: 'ch-setup' }, 'enter', idle).state;
  assert.equal(steps.screen, 'chapter'); assert.equal(screen(steps).confirm, 'Open lesson'); assert.deepEqual(screen(steps).keys.map(k => k.does), ['move', 'open', 'back']);
  let s = pressMenu(steps, 'enter', idle).state, v = screen(s);
  assert.equal(v.id, 'lesson'); assert.equal(s.lesson, 'gearing'); assert.equal(v.title, 'THE GEARING'); assert.equal(v.sub, 'Setup · step 1 of 2');
  // (its setting, the one thing to choose in the school, and Start: since 2026-12-31 nothing else)
  assert.deepEqual(v.rows.map(r => r.id), ['setting', 'start']); assert.equal(v.rows[v.focus]!.id, 'setting'); assert.match(screen({ ...s, focus: 'start' }).card.note, /^On screen: Gears\. /);
  assert.equal(setting(v).label, 'Gearing'); assert.equal(setting(v).value, 'Shortest'); assert.match(screen({ ...s, focus: 'setting' }).card.note, /comes with the gearing set to shortest/);
  assert.deepEqual(v.card.facts.at(-1), { label: 'Gearing', value: 'Shortest' });
  // nothing shorter than the shortest; two steps longer is stock, as the setup's screen names it
  assert.equal(pressMenu(s, 'right', idle).state.setting, undefined, 'no step past the end');
  s = keys(s, ['left', 'left']).s; v = screen(s);
  assert.equal(s.setting, 0); assert.equal(setting(v).value, 'Stock'); assert.deepEqual(v.card.facts.at(-1), { label: 'Gearing', value: 'Stock' });
  // Start: its question first, which names the shortest gearing whatever is set; an answer, or a skip, drives it with
  // the gearing set here (the advisor asked that it be kept through the dialog)
  const ask = pressMenu({ ...s, focus: 'start' }, 'enter', idle);
  assert.equal(ask.state.screen, 'quiz'); assert.match(screen(ask.state).dialog!.text, /In its shortest gearing/);
  assert.deepEqual(screen(ask.state).dialog!.rows.map(r => r.label), ['10 s', '22 s', 'Never', 'Skip the question']);
  for (const go of [pressMenu(ask.state, 'enter', idle), keys(ask.state, ['down', 'down', 'down']).s && pressMenu(keys(ask.state, ['down', 'down', 'down']).s, 'enter', idle)]) {
    assert.equal(go.act, 'lesson'); assert.equal(go.lesson, 'gearing'); assert.equal(go.setting, 0); assert.equal(go.state.choice.gearing, FIRST_CHOICE.gearing, 'the driver\'s own setup as it was');
  }
  assert.equal(pressMenu(keys(ask.state, ['down', 'down', 'down']).s, 'enter', idle).guess, -1, 'skipped');
  // a lesson's screen opens with its own setting again; and a lesson with none gives none
  assert.equal(setting(screen(pressMenu({ ...steps, setting: -1 }, 'enter', idle).state)).value, 'Shortest');
  const plain = pressMenu({ ...list, setting: -1, focus: 'ch-launch' }, 'enter', idle).state;
  assert.equal(pressMenu(pressMenu(plain, 'enter', idle).state, 'enter', idle).setting, undefined);
  // the gearing set, Esc and the wing opens with its own as it comes (Off), not the gearing's (the advisor found a
  // setting would go with it)
  const out = pressMenu(s, 'back', idle).state, wing = keys(out, ['down', 'enter']).s;
  assert.equal(out.screen, 'chapter'); assert.equal(out.focus, 'gearing');
  assert.equal(wing.lesson, 'wing'); assert.equal(wing.setting, undefined); assert.equal(setting(screen(wing)).value, 'Off');
  // its result: Change the gearing, back to its screen on the setting, as it was set, over its chapter's steps; Next lesson, the wing's screen, as it comes
  const lost = { ...busy, verdict: { lesson: 'gearing', passed: false, text: 'Not yet', figure: Infinity } };
  const result = screen({ ...s, screen: 'result', opened: [] }, lost);
  assert.deepEqual(result.rows.map(r => r.id), ['retry', 'setting', 'next', 'school', 'home']); assert.equal(result.rows[1]!.label, 'Change the gearing');
  const back = pressMenu({ ...s, screen: 'result', opened: [], focus: 'setting' }, 'enter', lost).state;
  assert.equal(back.screen, 'lesson'); assert.equal(back.focus, 'setting'); assert.equal(setting(screen(back)).value, 'Stock'); assert.deepEqual(back.opened.map(o => [o.screen, o.focus]), [['home', 'school'], ['school', 'ch-setup'], ['chapter', 'gearing']]);
  const after = pressMenu({ ...s, screen: 'result', opened: [], focus: 'next' }, 'enter', lost).state;
  assert.equal(after.screen, 'lesson'); assert.equal(after.lesson, 'wing'); assert.equal(after.focus, 'setting'); assert.equal(setting(screen(after)).value, 'Off');
  // its result with stock set names the gearing its question asked of, the shortest (the advisor found it missing)
  const asked = { ...busy, verdict: { lesson: 'gearing', passed: true, text: 'Passed', figure: 22.2, guess: 2 } };
  assert.equal(s.setting, 0); assert.match(screen({ ...s, screen: 'result', opened: [] }, asked).card.answer!.lines[0]!, /^From rest to 200 km\/h, flat out, in the shortest gearing: never\./);
});

test('THE WING: its one setting is the aero kit, in its four steps from Off; Start drives it so, and its result goes back to it (step 4 of AR)', () => {
  const list = tile(openMenu(FIRST_CHOICE, false), 'school'), setting = (x: ReturnType<typeof screen>) => x.rows.find(r => r.id === 'setting')!;
  // (the setup's second step)
  const s = keys(pressMenu({ ...list, focus: 'ch-setup' }, 'enter', idle).state, ['down', 'enter']).s, v = screen(s);
  assert.equal(v.sub, 'Setup · step 2 of 2'); assert.equal(setting(v).label, 'Aero kit'); assert.equal(setting(v).value, 'Off');
  assert.match(screen({ ...s, focus: 'setting' }).card.note, /comes with the aero kit set to off/);
  assert.match(v.card.lines[1]!, /middle must stay on the road/);
  assert.equal(pressMenu(s, 'left', idle).state.setting, undefined, 'nothing before Off');
  const steps = [1, 2, 3].map(n => keys(s, Array(n).fill('right')).s);
  assert.deepEqual(steps.map(x => [x.setting, setting(screen(x)).value]), [[0, 'Low'], [0.5, 'Medium'], [1, 'High']]);
  assert.equal(pressMenu(steps[2]!, 'right', idle).state.setting, 1, 'nothing past High');
  const go = pressMenu(pressMenu({ ...steps[1]!, focus: 'start' }, 'enter', idle).state, 'enter', idle);
  assert.equal(go.act, 'lesson'); assert.equal(go.lesson, 'wing'); assert.equal(go.setting, 0.5);
  assert.deepEqual(screen(pressMenu({ ...steps[1]!, focus: 'start' }, 'enter', idle).state).dialog!.rows.map(r => r.label).slice(0, 3), ['1% of its weight', '5% of its weight', '40% of its weight']);
  const verdict = { lesson: 'wing', passed: false, text: 'Not yet', figure: Infinity };
  assert.equal(screen({ ...steps[1]!, screen: 'result', opened: [] }, { ...busy, verdict }).rows[1]!.label, 'Change the aero kit');
});

test('a lesson\'s result beside the lesson it repeats: the driver\'s best there, or the game\'s own; the snow in five cars side by side (step 2 of AR)', () => {
  const card = (lesson: string, figure: number, ctx: Partial<MenuContext> = {}) =>
    screen({ ...openMenu(FIRST_CHOICE, true), screen: 'result' }, { ...busy, ...ctx, verdict: { lesson, passed: true, text: 'Passed', figure } }).card.table.map(r => r.cells);
  // with no best there, the game's figure: its rule's, written in the lesson (12.4 s), or its pace
  // (a chapter's variation has no table, since 2026-12-21: its result has the quiz's answer and the speeds along the strip)
  assert.deepEqual(card('jumps-mars', 40), [['', 'Time', ''], ['MARS · JUMPS', '0:40.0', 'this run'], ['EARTH · JUMPS', '0:33.4', 'the game\'s']]);
  assert.deepEqual(card('jumps-mars', 40, { figure: l => l.id === 'jumps-earth' ? 31.5 : null })[2], ['EARTH · JUMPS', '0:31.5', 'your best']);
  assert.deepEqual(card('box-moon', 30.97), []);
  assert.deepEqual(card('corners-moon', 80, { bar: l => barOf(l, 40) })[2], ['EARTH · CORNERS', '0:40.0', 'the pace']);
  assert.deepEqual(card('corners-moon', 80)[2], ['EARTH · CORNERS', '—', ''], 'no pace to ask');
  // the snow: this run, then the four-wheel-drive car's and the three other cars'; this run's row marked
  const snow = screen({ ...openMenu(FIRST_CHOICE, true), screen: 'result' }, { ...busy, verdict: { lesson: 'snow-front', passed: false, text: 'Not yet', figure: 50 } }).card.table;
  assert.deepEqual(snow.map(r => r.cells[0]), ['', 'SNOW · FRONT-WHEEL DRIVE', 'SNOW', 'SNOW · REAR-WHEEL DRIVE', 'SNOW · ELECTRIC', 'SNOW · FAN CAR']);
  assert.deepEqual(snow.map(r => r.mark), [false, true, false, false, false, false]);
  // a lesson of the basics compares with none; a run with no figure says so
  assert.deepEqual(card('braking', 12), []); assert.deepEqual(card('rear-launch', Infinity)[1], ['REAR-WHEEL DRIVE', '—', 'this run']);
});

test('a best time on a card says which assists it was set with, where that is known', () => {
  const kept: MenuContext = { ...idle, best: () => '05:12.3', bestAids: () => 'TC Off · Anti-lag' }, old: MenuContext = { ...idle, best: () => '05:12.3' };
  const hub = hubOf(openMenu(FIRST_CHOICE, false));
  assert.deepEqual(screen(hub, kept).card.facts.slice(-2), [{ label: 'Best', value: '05:12.3' }, { label: 'Set with', value: 'TC Off · Anti-lag' }]);
  assert.equal(screen(hub, old).card.facts.some(f => f.label === 'Set with'), false);
  assert.equal(screen(hub, { ...idle, bestAids: () => 'Standard' }).card.facts.some(f => f.label === 'Set with'), false, 'no time, nothing to say');
  const stage = keys(hub, ['down', 'down', 'enter', 'enter'], kept).s;
  assert.ok(screen(stage, kept).card.facts.some(f => f.label === 'Set with' && f.value === 'TC Off · Anti-lag'));
  // and each stage's tile has its best time
  assert.ok(screen(stage, kept).rows.filter(r => r.size === 'tile').every(r => r.tag === 'Best 05:12.3'));
});

test('Run setup on the pause (the user, 2026-12-18: "go back to run setup and e.g. change car ... even if it would restart the track"): what is driven, over the run, on its Car row; START drives the choice from the start, Esc comes back to the pause with the run\'s choice', () => {
  const p = openMenu(FIRST_CHOICE, true), on = screen(to(p, 'change', busy), busy);
  assert.equal(on.rows[on.focus]!.label, 'Run setup'); assert.match(on.card.note, /Start ends this run/);
  const hub = keys(to(p, 'change', busy), ['enter'], busy);
  assert.deepEqual(hub.acts, [], 'opening it does nothing to the run');
  assert.equal(hub.s.screen, 'hub'); assert.equal(focused(hub.s, busy).id, 'car', 'on Car, so that a second Enter does not end the run');
  assert.ok(sameChoice(hub.s.choice, FIRST_CHOICE)); assert.equal(screen(to(hub.s, 'start', busy), busy).card.note, 'The paused run ends.');
  // another car, and START: the page drives it (main.ts: drive)
  const rwd = keys(hub.s, ['right'], busy).s, go = pressMenu(to(rwd, 'start', busy), 'enter', busy);
  assert.equal(rwd.choice.car, VEHICLES[1]!.id); assert.equal(go.act, 'drive'); assert.equal(go.state.choice.car, VEHICLES[1]!.id);
  // the car's list and another world on the way, then Esc to the pause: the run's choice, on Run setup
  const list = keys(rwd, ['enter'], busy).s;
  assert.equal(list.screen, 'car');
  const moon = keys(to(keys(list, ['back'], busy).s, 'world', busy), ['right'], busy).s;
  assert.equal(moon.choice.world, WORLDS[1]!.id);
  const back = keys(moon, ['back'], busy).s;
  assert.equal(back.screen, 'pause'); assert.equal(focused(back, busy).id, 'change'); assert.equal(back.choice, p.choice); assert.equal(back.preset, p.preset);
  assert.deepEqual(keys(back, ['back'], busy).acts, ['resume'], 'and Esc again goes on with the run');
  // in the lab, what was set on its pause and not yet driven stays set when Run setup is left with Esc
  const lab: MenuContext = { ...busy, retune: true }, inLabRun = openMenu({ ...FIRST_CHOICE, practice: true, test: 'strip', lab: '' }, true);
  const off = keys(to(inLabRun, 'lab', lab), ['enter', 'left', 'back'], lab).s;
  assert.equal(off.choice.lab, 'damage');
  const left = keys(to(keys(to(off, 'change', lab), ['enter'], lab).s, 'car', lab), ['right', 'back'], lab).s;
  assert.equal(left.screen, 'pause'); assert.equal(left.choice.lab, 'damage'); assert.equal(left.choice.car, FIRST_CHOICE.car);
  // a portal track's run has it, and its hub keeps the track
  const portal = openMenu({ ...FIRST_CHOICE, rally: PORTAL_TRACKS[0]!.id }, true), ph = keys(to(portal, 'change', busy), ['enter'], busy).s;
  assert.equal(ph.screen, 'hub'); assert.equal(ph.choice.rally, PORTAL_TRACKS[0]!.id); assert.equal(focused(ph, busy).id, 'car');
});

test('the lab: its tile opens a test track as practice, whose stage row has the test tracks alone; paused, the car and the world step in place, the physics is kept, and the card has the figures (AM)', () => {
  const home = openMenu(FIRST_CHOICE, false), h = tile(home, 'lab');
  assert.equal(h.screen, 'hub'); assert.equal(screen(h).title, 'Lab'); assert.ok(inLab(h.choice)); assert.equal(h.choice.test, 'strip');
  assert.deepEqual(screen(h).rows.map(r => r.id), ['start', 'world', 'stage', 'car', 'setup', 'assists', 'weather', 'hour', 'lab']);
  // ← → on the stage: the test tracks, and nothing else; practice's: the stages, and no test track
  const ids = (s: MenuState): Set<string> => { const out = new Set<string>(); for (let i = 0; i < 40; i++) { out.add(resolve(s.choice).def.id); s = pressMenu(s, 'right', idle).state; } return out; };
  assert.deepEqual([...ids(to(h, 'stage'))].sort(), ['jumps', 'open', 'strip'].map(k => `test-${k}-${h.choice.ground}`));
  assert.ok([...ids(to(tile(home, 'practice'), 'stage'))].every(id => !id.startsWith('test-')));
  // a time trial's steps through the shelf of the stage chosen (since 2026-12-18; until then through every stage and the
  // test tracks): on Earth, Earth's own
  assert.deepEqual([...ids(to(tile(home, 'free'), 'stage'))].sort(), [...STAGES, ...MOUNTAIN_STAGES, ...ROAD_STAGES].map(d => d.id).sort());
  // paused in the lab: the car and the world step in place; Esc resumes with them
  const lab: MenuContext = { ...busy, retune: true }, paused = openMenu(h.choice, true);
  assert.deepEqual(screen(paused, lab).rows.map(r => r.id), ['resume', 'restart', 'change', 'car', 'world', 'setup', 'lab', 'assists', 'options', 'home']);
  // where the page does not retune (a lesson's run over a lab's choice), none of them
  assert.ok(!screen(paused, busy).rows.some(r => ['car', 'world', 'setup', 'lab'].includes(r.id)));
  const car = pressMenu(to(paused, 'car', lab), 'right', lab).state;
  assert.equal(car.screen, 'pause'); assert.equal(car.choice.car, VEHICLES[1]!.id); assert.equal(focused(car, lab).value, VEHICLES[1]!.name);
  const on = pressMenu(car, 'back', lab);
  assert.equal(on.act, 'resume'); assert.equal(on.state.choice.car, VEHICLES[1]!.id);
  const moon = pressMenu(to(paused, 'world', lab), 'right', lab).state;
  assert.equal(moon.choice.world, WORLDS[1]!.id); assert.equal(focused(moon, lab).value, WORLDS[1]!.name); assert.equal(moon.choice.test, 'strip');
  // the physics set from the pause is kept for the run, as the setup is
  const off = keys(to(paused, 'lab', lab), ['enter', 'left', 'back'], lab).s;
  assert.equal(off.screen, 'pause'); assert.equal(off.choice.lab, 'damage');
  // practice's pause has the setup and none of these; a time trial's none
  const practice = openMenu({ ...FIRST_CHOICE, practice: true }, true);
  assert.deepEqual(screen(practice, lab).rows.map(r => r.id).filter(id => ['car', 'world', 'setup', 'lab'].includes(id)), ['setup']);
  // the card: the figures, as the page gives them
  const figures = [{ cells: ['0–100', '400 m', 'Stop', 'Jump'], mark: false, head: true }, { cells: ['A'], mark: false }, { cells: ['5.2 s', '—', '—', '—'], mark: true }];
  assert.deepEqual(screen(paused, { ...lab, figures }).card.table, figures); assert.deepEqual(screen(practice, { ...lab, figures }).card.table, []);
});

test('the lab\'s panel while driving: every row of the lab\'s screens that steps, each stepping as on its own screen, and no track', () => {
  const lab: MenuContext = { ...busy, retune: true }, c: Choice = { ...FIRST_CHOICE, practice: true, test: 'strip' }, s = openMenu(c, true);
  const ids = liveRows(s).map(r => r.id);
  assert.equal(new Set(ids).size, ids.length, 'a row by its id is one row');
  assert.deepEqual(ids, ['drive:car', 'drive:world', 'drive:weather', 'drive:hour', 'setup:preset', 'setup:wing', ...TUNE_KEYS.map(k => 'setup:tune:' + k), 'setup:antilag',
    'physics:damage', 'physics:heat', 'physics:air', 'physics:lag', 'assists:abs', 'assists:tc', 'assists:steer', 'assists:damage']);
  assert.deepEqual(liveRows(s).filter(r => r.group).map(r => r.group), ['Drive', 'Setup', 'Physics', 'Assists']);
  // down goes through them all and round, one at a time, and changes nothing
  let t = s;
  for (const id of [...ids.slice(1), ids[0]!]) { t = pressLive(t, 'down'); assert.deepEqual(liveRows(t).filter(r => r.on).map(r => r.id), [id]); assert.ok(sameChoice(t.choice, s.choice)); }
  assert.equal(liveRows(pressLive(s, 'up')).find(r => r.on)!.id, ids[ids.length - 1]);
  // each row, right and left, against the same row on the screen that the pause opens for it
  const on: Record<string, MenuState> = { drive: openMenu(c, true), setup: pressMenu(to(s, 'setup', lab), 'enter', lab).state, physics: pressMenu(to(s, 'lab', lab), 'enter', lab).state, assists: pressMenu(to(s, 'assists', lab), 'enter', lab).state };
  let moved = 0;
  for (const id of ids.filter(x => !['drive:weather', 'drive:hour'].includes(x))) for (const k of ['right', 'left'] as const) {
    const [group, ...rest] = id.split(':'), a = pressLive({ ...s, focus: id }, k), b = pressMenu({ ...on[group!]!, focus: rest.join(':') }, k, lab).state;
    assert.deepEqual(a.choice, b.choice, `${id} ${k}`); assert.deepEqual(a.prefs, b.prefs, `${id} ${k}`); assert.equal(a.preset, b.preset, `${id} ${k}`);
    assert.equal(liveRows(a).find(r => r.on)!.id, id, 'the keys stay on the row');
    if (!sameChoice(a.choice, s.choice) || a.prefs !== s.prefs) moved++;
  }
  assert.ok(moved >= ids.length - 2, `${moved} changes`);
  // the weather and the hour, which the pause does not have: as the lab's screen of what is driven has them
  const rain = pressLive({ ...s, focus: 'drive:weather' }, 'right'), night = pressLive({ ...s, focus: 'drive:hour' }, 'left');
  assert.notEqual(resolve(rain.choice).conditions.weather, 'clear'); assert.notEqual(resolve(night.choice).conditions.hour, 'day');
  // the recommended setup follows the world, a world's own rows come and go, and the same road is under the car throughout
  const moon = pressLive({ ...s, focus: 'drive:world' }, 'right'), there = liveRows(moon).map(r => r.id);
  assert.ok(sameChoice(moon.choice, recommendedChoice(moon.choice))); assert.ok(there.includes('setup:gravity') && !there.includes('drive:weather') && !there.includes('setup:antilag'));
  let w = s; const draw = rng(7);
  for (let i = 0; i < 400; i++) { w = pressLive(w, (['up', 'down', 'left', 'right'] as const)[Math.floor(draw() * 4)]!); assert.ok(inLab(w.choice)); assert.equal(resolve(w.choice).def.id, resolve(c).def.id); assert.equal(liveRows(w).filter(r => r.on).length, 1); }
});

test('practice: its tile opens what is driven as practice, Time trial against the clock; paused, the setup, which is kept for the run', () => {
  const home = openMenu(FIRST_CHOICE, false), p = tile(home, 'practice');
  assert.equal(p.choice.practice, true); assert.equal(screen(p).title, 'Practice'); assert.equal(focused(p).id, 'start');
  // the tile chose it: no row asks again (until 2026-12-14 a Mode row did)
  assert.ok(!screen(p).rows.some(r => r.id === 'mode')); assert.ok(!screen(tile(home, 'free')).rows.some(r => r.id === 'mode'));
  // no best time is said for it: not on its card, nor on the home's tile that drives it
  const timed: MenuContext = { ...idle, best: () => '04:12.3' };
  assert.deepEqual(screen(p, timed).card.facts.map(f => f.label), ['Made for', 'Car']);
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
  assert.deepEqual(rows, ['resume', 'restart', 'change', 'setup', 'assists', 'options', 'home']);
  // springs a step stiffer, Done or Esc: back on the pause with it (a time trial's pause puts the run's back)
  const setup = keys(to(paused, 'setup', practising), ['enter'], practising).s;
  assert.equal(setup.screen, 'setup');
  const stiffer = keys(to(setup, 'tune:springs', practising), ['right'], practising).s;
  assert.equal(stiffer.choice.springs, paused.choice.springs + 1);
  const done = keys(to(stiffer, 'done', practising), ['enter'], practising).s;
  assert.equal(done.screen, 'pause'); assert.equal(done.choice.springs, paused.choice.springs + 1);
  assert.equal(pressMenu(stiffer, 'back', practising).state.choice.springs, paused.choice.springs + 1);
  assert.equal(focused(done, practising).id, 'setup'); assert.deepEqual(keys(done, ['up', 'up', 'up', 'enter'], practising).acts, ['resume']);
  const trial = openMenu(FIRST_CHOICE, true), assists = keys(to(trial, 'assists', busy), ['enter'], busy).s;
  assert.ok(sameChoice(pressMenu({ ...assists, choice: { ...assists.choice, springs: 1 } }, 'back', busy).state.choice, FIRST_CHOICE));
});

test('the pointer: coming to a row moves the keys there and no more; a click is Enter; a finger\'s first tap on a row of a list to choose from only goes to it', () => {
  const home = openMenu(FIRST_CHOICE, false), at = (id: string): number => screen(home).rows.findIndex(r => r.id === id);
  // over the home's tiles: the foot says what the tile is, and nothing is chosen or opened
  const h = hoverMenu(home, at('rally'), idle).state;
  assert.equal(h.screen, 'home'); assert.equal(focused(h).id, 'rally'); assert.equal(h.choice, home.choice); assert.match(screen(h).footer, /rivals/);
  assert.equal(hoverMenu(h, at('rally'), idle).state, h, 'the same row again is nothing'); assert.equal(hoverMenu(h, 99, idle).state, h);
  // the rallies: the pointer on a rally shows its card, as a key that goes to it, and Esc puts back; a click goes on
  const list = clickMenu(home, at('rally'), 0, idle).state, over = hoverMenu(list, 2, idle).state;
  assert.equal(over.screen, 'event'); assert.equal(over.choice.rally, RALLIES[2]!.id); assert.equal(screen(over).card.title, RALLIES[2]!.name);
  assert.equal(pressMenu(over, 'back', idle).state.choice.rally, '');
  assert.equal(clickMenu(over, 2, 0, idle).state.screen, 'hub'); assert.equal(clickMenu(list, 2, 0, idle).state.choice.rally, RALLIES[2]!.id, 'a click without the pointer\'s coming first is the same');
  // a finger: its first tap on another rally goes to it, and the card has a button; its second, or the button, is Enter
  const tap = clickMenu(list, 3, 0, idle, true).state;
  assert.equal(tap.screen, 'event'); assert.equal(focused(tap).id, 'rally:' + RALLIES[3]!.id); assert.equal(screen(tap).confirm, `Choose ${RALLIES[3]!.name}`); assert.equal(screen(tap).pointed, false);
  assert.equal(clickMenu(tap, 3, 0, idle, true).state.screen, 'hub'); assert.equal(pressMenu(tap, 'enter', idle).state.choice.rally, RALLIES[3]!.id);
  // the cars and the stages likewise; a tile of the home's and a row of what is driven are not lists to choose from
  const cars = keys(to(home, 'car'), ['enter']).s, car = clickMenu(cars, 1, 0, idle, true).state;
  assert.equal(car.screen, 'car'); assert.equal(car.choice.car, VEHICLES[1]!.id); assert.equal(screen(car).confirm, `Choose ${VEHICLES[1]!.name}`); assert.equal(clickMenu(car, 1, 0, idle, true).state.screen, 'hub');
  // (the shelves are not: a tap on one opens it)
  const shelves = keys(to(home, 'stage'), ['enter']).s, dome = clickMenu(shelves, 1, 0, idle, true).state;
  assert.equal(screen(shelves).confirm, ''); assert.equal(dome.screen, 'shelf'); assert.equal(screen(dome).title, 'Dome');
  const stages = keys(to(home, 'stage'), ['enter', 'enter']).s, mill = screen(stages).rows.findIndex(r => r.id === 'course:mill-race'), tapped = clickMenu(stages, mill, 0, idle, true).state;
  assert.equal(tapped.screen, 'shelf'); assert.equal(resolve(tapped.choice).def.id, 'mill-race'); assert.equal(screen(tapped).confirm, 'Choose MILL RACE');
  assert.equal(clickMenu(stages, 0, 0, idle, true).state.choice.reverse, true, 'a tap on Direction turns it at once'); assert.equal(screen({ ...stages, focus: 'direction' }).confirm, '');
  assert.equal(clickMenu(home, at('rally'), 0, idle, true).state.screen, 'event'); assert.equal(clickMenu(to(home, 'start'), 3, 0, idle, true).state.screen, 'car');
  assert.equal(screen(home).confirm, ''); assert.equal(screen(to(home, 'start')).confirm, '');
  // the chart: the pointer on a world shows its card, and a click then keeps it; its button is for every pointer
  const map = keys(to(home, 'world'), ['enter']).s, mars = hoverBody(map, 'mars', idle).state;
  assert.equal(mars.screen, 'map'); assert.equal(screen(mars).chart!.focus, 'mars'); assert.equal(screen(mars).card.title, 'Mars'); assert.ok(screen(mars).pointed);
  assert.equal(hoverBody(mars, 'mars', idle).state, mars); assert.equal(hoverBody(mars, 'jupiter', idle).state, mars);
  const kept = pickBody(mars, 'mars', idle).state;
  assert.equal(kept.screen, 'hub'); assert.equal(kept.choice.world, 'mars'); assert.equal(pressMenu(mars, 'back', idle).state.choice.world, 'earth');
});

test('a chapter\'s notebook with no stops measured: each step\'s time, the game\'s own as a bar, the driver\'s best beside it', () => {
  // (the corners: on a stage, whose game's time is the pace, the bar's share of it; the Moon's pace twice the others')
  const pace = (l: Lesson): number => l.id === 'corners-moon' ? 200 : 100;
  const ctx: MenuContext = { ...idle, figure: l => l.id === 'hairpins' ? 95.24 : null, bar: l => barOf(l, pace(l)) };
  const list = tile(openMenu(FIRST_CHOICE, false), 'school', ctx);
  const corners = pressMenu({ ...list, focus: 'ch-corners' }, 'enter', ctx).state;
  assert.equal(corners.focus, 'corners');
  const book = { ...pressMenu({ ...list, focus: 'notebook' }, 'enter', ctx).state, focus: 'corners' }, all = screen(book, ctx), nb = { ...all, rows: all.rows.filter(r => lessonOf(r.id)!.chapter === 'ch-corners') };
  assert.equal(nb.id, 'notebook'); assert.equal(all.rows[all.focus]!.id, 'corners');
  assert.deepEqual(nb.rows.map(r => r.label), ['North Cut', 'Hairpins', 'Front-wheel drive', 'Electric car', 'The Moon', 'LHS 1140 b']);
  assert.deepEqual(nb.rows.map(r => r.value), ['—', '1:35.2', '—', '—', '—', '—']);
  assert.equal(nb.card.sub, 'Corners · the game\'s time and yours');
  assert.deepEqual(nb.card.facts.map(f => f.value), ['1:40.0', '1:40.0 · you 1:35.2', '1:40.0', '1:40.0', '3:20.0', '1:40.0']);
  for (const [i, f] of nb.card.facts.entries()) assert.ok(Math.abs(f.share! - pace(variations[i]!) / 200) < 1e-9, f.label);
  assert.deepEqual(screen({ ...book, focus: 'hairpins' }, ctx).card.lines.slice(1), ['Hairpins: best 1:35.2.', 'No guess yet.']);
  // a guess kept: its figure with its unit, and what it asked of
  const guessed: MenuContext = { ...ctx, notebook: id => id === 'hairpins' ? { answer: { pick: 0, right: false } } : {} };
  assert.equal(screen({ ...book, focus: 'hairpins' }, guessed).card.lines.at(-1), 'Your guess for a bend of 25 m on tarmac: 48 km/h; the closest is 55 km/h.');
  // with no pace to ask, no time for a step on a stage, and no bar
  assert.deepEqual(screen(book, idle).card.facts.map(f => [f.value, f.share]), variations.map(() => ['—', undefined]));
  // the jumps: the game's time by its rule (a step's par)
  const jumps = screen({ ...book, focus: 'jumps' }, idle);
  assert.deepEqual(jumps.card.facts.map(f => f.value), ['0:30.4', '0:33.4', '0:37.7', '0:33.1']);
  // Enter on a step: its chapter's steps, on it
  const hair = pressMenu({ ...book, focus: 'hairpins' }, 'enter', ctx).state;
  assert.equal(hair.screen, 'chapter'); assert.equal(hair.focus, 'hairpins'); assert.equal(screen(hair, ctx).title, 'CORNERS');
});
const variations = LESSONS.filter(l => l.chapter === 'ch-corners');

test('a lesson passed with no best time, as its guide kept none before, is passed; the picture behind a step is its own', () => {
  // the launch's first step passed with no figure (notebook.ts: Page.passed), its second with a best time
  const ctx: MenuContext = { ...idle, figure: l => l.id === 'rear-launch' ? 6.8 : null, passed: l => l.chapter === 'ch-launch', bar: l => barOf(l, 100) };
  const hub = screen(openMenu(FIRST_CHOICE, false), ctx).rows.find(r => r.id === 'school')!;
  assert.equal(hub.detail, `2 of ${LESSONS.length} passed`); assert.equal(hub.value, 'STOP IN THE BOX', 'the next lesson is the first not passed');
  const list = tile(openMenu(FIRST_CHOICE, false), 'school', ctx);
  assert.equal(screen(list, ctx).rows[0]!.value, '2 of 2 passed'); assert.equal(screen(list, ctx).rows[screen(list, ctx).focus]!.id, 'ch-braking');
  // the launch's steps: the first passed and no best, the second with its time; and so in the notebook
  const launch = pressMenu({ ...list, focus: 'ch-launch' }, 'enter', ctx).state, v = screen(launch, ctx);
  assert.equal(v.card.facts.find(f => f.label === 'Best')!.value, 'Passed · no best time yet'); assert.deepEqual(v.rows.map(r => r.value), ['Passed', 'Passed · 6.8 s']);
  const book = { ...pressMenu({ ...list, focus: 'notebook' }, 'enter', ctx).state, focus: 'launch' }, rows = screen(book, ctx).rows;
  assert.deepEqual(rows.slice(0, 2).map(r => r.value), ['Passed', '6.8 s']);
  assert.ok(screen(book, ctx).card.lines.includes('Four-wheel drive: passed, no best time yet.'), JSON.stringify(screen(book, ctx).card.lines));
  // the picture behind: the step the keys are on in its chapter, on its screen and at its question; the school's list,
  // its notebook, a result and the question asked over one keep it; elsewhere the menu's choice
  const moon: MenuState = { ...launch, lesson: 'box-moon' };
  assert.equal(stepBehind(launch), lessonOf('launch')); assert.equal(stepBehind(pressMenu(launch, 'down', ctx).state), lessonOf('rear-launch'));
  for (const at of ['lesson', 'quiz'] as const) assert.equal(stepBehind({ ...moon, screen: at }), lessonOf('box-moon'), at);
  for (const at of ['school', 'notebook', 'result'] as const) assert.equal(stepBehind({ ...moon, screen: at }), 'keep', at);
  const over = pressMenu({ ...openMenu(FIRST_CHOICE, false), screen: 'result', focus: 'next' }, 'enter', { ...idle, verdict: { lesson: 'loose', passed: true, text: 'Passed' } }).state;
  assert.equal(over.screen, 'quiz'); assert.equal(stepBehind(over), 'keep', 'a question over a result, whose verdict is the run\'s');
  for (const at of ['home', 'hub', 'pause', 'options'] as const) assert.equal(stepBehind({ ...moon, screen: at }), null, at);
});
