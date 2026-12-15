// The chart of the worlds (src/game/atlas.ts): every world is on it once and the custom world once, the keys reach
// each from every other and nothing else, nothing drawn meets anything else or leaves the chart at any size the page
// draws it, the order along it is the order of the distances as NASA's fact sheets and Gaia have them, the distances
// are on one log scale, the colours are the game's own, and a world's card says what the rest of the game does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALONG, ATLAS, CHART, CUSTOM, GAP, NOTE, ORBITS, SMALL, SMALL_CHART, SMALL_PER_CHAR, atlasStep, customLines, customOf, labelOf, nameSize, named, ringOf, worldFacts, type Body } from '../src/game/atlas.ts';
import { FIRST_CHOICE, resolve } from '../src/game/choice.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS, inConditions, ownWorld, underDome } from '../src/sim/environment.ts';
import { PLACES, dayOf, lightAt } from '../src/render/light.ts';
import { VEHICLES } from '../src/sim/vehicle.ts';

type Box = [number, number, number, number];
const meet = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** Whether a circle and a box share any point. */
const circleMeets = (x: number, y: number, r: number, b: Box): boolean => Math.hypot(x - Math.max(b[0], Math.min(x, b[2])), y - Math.max(b[1], Math.min(y, b[3]))) < r;
const byId = (id: string): Body => { const b = ATLAS.find(x => x.id === id); assert.ok(b, id); return b; };
const pickable = ATLAS.filter(b => b.world || b.id === CUSTOM).map(b => b.id);
const KEYS = ['left', 'right', 'up', 'down'] as const;
/** The page's lettering in chart units, from a chart drawn 2.5 times as wide as it is in units (a large screen) to one
 *  drawn 300 pixels wide with 13 px lettering (a small phone). */
const SIZES = [12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 66];

test('every world is on the chart once, and the custom world once', () => {
  for (const w of WORLDS) {
    const on = ATLAS.filter(b => b.world === w.id);
    assert.equal(on.length, 1, w.id);
    assert.equal(on[0]!.id, w.id);
    assert.equal(on[0]!.name, w.name);
  }
  assert.equal(ATLAS.filter(b => b.kind === 'custom').length, 1);
  assert.equal(ATLAS.filter(b => b.id === CUSTOM).length, 1);
  assert.equal(new Set(ATLAS.map(b => b.id)).size, ATLAS.length, 'ids are each once');
  assert.deepEqual([...ALONG].sort(), WORLDS.map(w => w.id).sort());
});

test('the keys reach every world and the custom world from every other, and nothing else', () => {
  for (const from of pickable) {
    const seen = new Set([from]), queue = [from];
    while (queue.length) {
      const at = queue.shift()!;
      for (const k of KEYS) {
        const to = atlasStep(at, k);
        assert.ok(pickable.includes(to), `${at} ${k} goes to ${to}`);
        if (!seen.has(to)) { seen.add(to); queue.push(to); }
      }
    }
    assert.deepEqual([...seen].sort(), [...pickable].sort(), `from ${from}`);
  }
  // from what cannot be chosen, or from nothing, the keys go to what can
  for (const from of [...ATLAS.map(b => b.id), '', 'nowhere']) for (const k of KEYS) assert.ok(pickable.includes(atlasStep(from, k)), `${from} ${k}`);
  // up is the custom world from every world, and down comes back
  for (const w of ALONG) { assert.equal(atlasStep(w, 'up'), CUSTOM); assert.equal(atlasStep(w, 'down'), w); }
  assert.ok(ALONG.includes(atlasStep(CUSTOM, 'down')));
});

test('left and right go along the chart, left to right, in the order of the distances', () => {
  // walk from the left end to the right end
  let at = ALONG[2]!;
  for (let i = 0; i < 10; i++) at = atlasStep(at, 'left');
  const walk = [at];
  for (let i = 0; i < 10; i++) { at = atlasStep(at, 'right'); if (at !== walk[walk.length - 1]) walk.push(at); }
  assert.deepEqual(walk, [...ALONG]);
  const xs = walk.map(id => byId(id).x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b), 'the keys go left to right');
  // the mean distances from the Sun, m, written again from NASA's Planetary Fact Sheet (Earth 149.6, Mars 228.0,
  // Saturn 1432.0 × 10^6 km), a moon at its planet's plus its own from it (the Moon 0.3844 × 10^6 km, Titan 1.22187 ×
  // 10^6 km), and LHS 1140 at 1 / 0.0668287" parsecs; in their order, the five as the keys go
  const pc = 3.0857e16, far: Record<string, number> = { earth: 149.6e9, moon: 149.6e9 + 0.3844e9, mars: 228.0e9, titan: 1432.0e9 + 1.22187e9, lhs1140b: pc / 0.0668287 };
  assert.deepEqual([...ALONG].sort((a, b) => far[a]! - far[b]!), walk);
});

test('the planets are drawn round the Sun in the order of their distances, on one log scale, and b round its star on the same', () => {
  // NASA's Planetary Fact Sheet, "Distance from Sun (10^6 km)"
  const table: [string, number][] = [['mercury', 57.9], ['venus', 108.2], ['earth', 149.6], ['mars', 228.0], ['jupiter', 778.5], ['saturn', 1432.0], ['uranus', 2867.0], ['neptune', 4515.0]];
  const sun = byId('sun'), out = (b: Body, c: Body): number => Math.hypot(b.x - c.x, b.y - c.y);
  const r = table.map(([id]) => out(byId(id), sun));
  assert.deepEqual(r, [...r].sort((a, b) => a - b), 'farther out in the order of the table');
  const xs = table.map(([id]) => byId(id).x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b), 'and farther right');
  // a log scale: the drawn distance is a + k log d, the same k for every pair
  const k = (r[7]! - r[0]!) / Math.log10(table[7]![1] / table[0]![1]);
  for (let i = 1; i < 7; i++) assert.ok(Math.abs(r[i]! - (r[0]! + k * Math.log10(table[i]![1] / table[0]![1]))) < 1e-9, table[i]![0]);
  // LHS 1140 b, 0.0946 au out (Cadieux et al. 2024), on the same scale from its star; 1 au is 149.598 × 10^6 km
  const b = out(byId('lhs1140b'), byId('lhs1140'));
  assert.ok(Math.abs(b - (r[0]! + k * Math.log10(0.0946 * 149.598 / table[0]![1]))) < 0.05, `b at ${b}`);
  assert.ok(b < r[0]!, 'b goes nearer its star than Mercury goes to the Sun');
  // and LHS 1140 is past the break, past everything of the Sun's
  const star = byId('lhs1140');
  for (const [id] of table) assert.ok(byId(id).x < GAP.x && GAP.x < star.x - star.r, id);
  // the moons beside their planets: nearer them than to any other body
  for (const [moon, planet] of [['moon', 'earth'], ['titan', 'saturn']] as const) {
    const m = byId(moon), d = out(m, byId(planet));
    for (const c of ATLAS) if (c.id !== moon && c.id !== planet && c.id !== 'sun') assert.ok(out(m, c) > d, `${moon} is nearer ${c.id} than ${planet}`);
  }
});

test('the distance at the break is LHS 1140\'s parallax as Gaia measured it, in light-years', () => {
  // 66.8287 mas (Gaia DR3); a parsec is 3.26156 light-years
  assert.equal(GAP.text, `${(1 / 0.0668287 * 3.26156).toFixed(1)} light-years`);
  assert.equal(GAP.text, '48.8 light-years');
});

test('nothing drawn meets anything else, and all of it is on the chart, at every size', () => {
  for (const rem of SIZES) {
    // the discs, with the ring that marks a world the keys are on, and the circles a click finds a world in
    const rim = (b: Body): number => pickable.includes(b.id) ? ringOf(b, rem) : b.r;
    for (const a of ATLAS) for (const c of ATLAS) {
      if (a.id >= c.id) continue;
      assert.ok(Math.hypot(a.x - c.x, a.y - c.y) > rim(a) + rim(c), `${a.id} and ${c.id} meet at ${rem}`);
      if (pickable.includes(a.id) && pickable.includes(c.id)) assert.ok(Math.hypot(a.x - c.x, a.y - c.y) > a.r + c.r + 32, `${a.id} and ${c.id}: a click could find both`);
    }
    for (const b of ATLAS) {
      if (b.id === 'sun') continue;
      assert.ok(b.x - rim(b) > 0 && b.y - rim(b) > 0 && b.x + rim(b) < CHART[0] && b.y + rim(b) < CHART[1], `${b.id} leaves the chart at ${rem}`);
    }
    // the names and the lines: the custom world's longest, the distance at the break and the note
    const longest = [EARTH, MOON, MARS, TITAN, LHS_1140_B].map(w => customLines(customOf(ownWorld(w, 12.5, w.airDensity * 0.25, 50)))).sort((a, b) => b.join('').length - a.join('').length)[0]!;
    const boxes: [string, Box][] = ATLAS.filter(b => named(b, rem)).map(b => [b.id, labelOf(b, rem * nameSize(b), b.id === CUSTOM && rem <= SMALL_CHART ? [b.name, ...longest] : [b.name]).box]);
    const small = SMALL * rem, gapWidth = GAP.text.length * SMALL_PER_CHAR * small;
    boxes.push(['the distance', [GAP.x - gapWidth / 2, GAP.textY - 0.72 * small, GAP.x + gapWidth / 2, GAP.textY]]);
    const note = NOTE.text + (rem <= SMALL_CHART ? NOTE.more : '');
    boxes.push(['the note', [NOTE.x, NOTE.y - 0.72 * small, NOTE.x + note.length * SMALL_PER_CHAR * small, NOTE.y]]);
    for (const [id, box] of boxes) {
      assert.ok(box[0] >= 0 && box[1] >= 0 && box[2] <= CHART[0] && box[3] <= CHART[1], `${id}'s name leaves the chart at ${rem}: ${box.map(Math.round)}`);
      for (const c of ATLAS) assert.ok(!circleMeets(c.x, c.y, rim(c), box), `${id}'s name meets ${c.id} at ${rem}`);
      for (const [other, o] of boxes) if (other < id) assert.ok(!meet(box, o), `${id}'s and ${other}'s names meet at ${rem}`);
    }
  }
  // drawn small, the bodies that are only there to find the others by are not named, but the Sun, Saturn and LHS 1140
  // are, as a world goes round each
  assert.deepEqual(ATLAS.filter(b => !named(b, 60)).map(b => b.id), ['mercury', 'venus', 'jupiter', 'uranus', 'neptune']);
  assert.ok(ATLAS.every(b => named(b, 20)));
});

test('each orbit goes round the body its body goes round, through its body', () => {
  for (const b of ATLAS.filter(x => x.parent)) {
    const o = ORBITS.find(x => x.body === b.id), p = byId(b.parent);
    assert.ok(o, b.id);
    assert.equal(o.x, p.x); assert.equal(o.y, p.y);
    assert.ok(Math.abs(Math.hypot(b.x - p.x, b.y - p.y) - o.r) < 1e-9);
  }
  assert.equal(ORBITS.length, ATLAS.filter(x => x.parent).length);
});

test('each world\'s disc is its ground in its own light, and its ring its sky, as the game draws them', () => {
  // the ground textures' colours (render/textures.ts), the middle of their two ends: L.FOREST, L.REGOLITH, L.MARS,
  // L.TITAN; and L.SNOW, whose noise leaves it a quarter of the way from its first colour to its second
  const mid = (a: number[], b: number[], t = 0.5): number[] => a.map((x, i) => x + (b[i]! - x) * t);
  const ground: Record<string, number[]> = {
    earth: mid([58, 70, 50], [104, 116, 72]), moon: mid([84, 84, 86], [118, 117, 114]), mars: mid([136, 90, 60], [168, 116, 80]),
    titan: mid([90, 78, 64], [116, 102, 84]), lhs1140b: mid([230, 236, 243], [198, 210, 228], 0.25),
  };
  const hex = (s: string): number[] => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const encode = (x: number): number => Math.round(Math.min(1, Math.max(0, x)) ** (1 / 2.2) * 255);
  for (const w of WORLDS) {
    // gl.ts: the texture decoded as a 2.2 power, times the light on a level surface (the sun's beam on it and the
    // light from above), and encoded again
    const sun = dayOf(PLACES[w.id]!), L = lightAt(PLACES[w.id]!, sun, { snow: w.land.looseSnow, bare: !w.land.plants }), b = byId(w.id);
    const disc = ground[w.id]!.map((c, i) => encode((c / 255) ** 2.2 * (L.sun[i]! * sun[1] + L.sky[i]!)));
    hex(b.colour).forEach((c, i) => assert.ok(Math.abs(c - disc[i]!) <= 1, `${w.id}'s disc ${b.colour}: ${disc}`));
    const sky = L.horizon.map(encode);
    if (w.airDensity > 0) hex(b.sky).forEach((c, i) => assert.ok(Math.abs(c - sky[i]!) <= 1, `${w.id}'s sky ${b.sky}: ${sky}`));
    else assert.equal(b.sky, '', 'no air, no ring');
  }
});

test('a world\'s card says how far it is, its numbers, and the cars that the rest of the game lets run', () => {
  const fact = (w: Parameters<typeof worldFacts>[0], label: string): string => worldFacts(w).find(f => f.label === label)?.value ?? '';
  // as NASA's fact sheets and Gaia have them
  assert.equal(fact(EARTH, 'Distance'), '150 million km from the Sun');
  assert.equal(fact(MOON, 'Distance'), '384,400 km from Earth');
  assert.equal(fact(MARS, 'Distance'), '228 million km from the Sun');
  assert.equal(fact(TITAN, 'Distance'), '1.43 billion km from the Sun');
  assert.equal(fact(LHS_1140_B, 'Distance'), '48.8 light-years away');
  assert.equal(fact(TITAN, 'Body'), 'Moon of Saturn, its largest');
  for (const w of WORLDS) {
    const facts = worldFacts(w), g = facts.find(f => f.label === 'Gravity')!, air = facts.find(f => f.label === 'Air')!;
    // the bars: a share of the most among the five, LHS 1140 b's gravity and Titan's air
    assert.ok(Math.abs(g.share! - w.gravity / LHS_1140_B.gravity) < 1e-12, w.id);
    assert.ok(Math.abs(air.share! - w.airDensity / TITAN.airDensity) < 1e-12, w.id);
    assert.equal(g.value, `${+w.gravity.toPrecision(3)} m/s²`);
    // the cars: those that the choice does not refuse on this world
    const refused = resolve({ ...FIRST_CHOICE, world: w.id }).refused, runs = VEHICLES.filter(v => !refused.has(v.id));
    const cars = fact(w, 'Cars');
    if (runs.length === VEHICLES.length) assert.equal(cars, 'Every car');
    else for (const v of VEHICLES) assert.equal(cars.toLowerCase().includes(v.name.toLowerCase()), runs.includes(v), `${w.id}: ${cars}`);
    // the corners: a tyre holds in proportion to its load, so a speed through a corner goes as √g
    const pc = Math.round(100 * Math.sqrt(w.gravity / 9.81));
    assert.ok(fact(w, 'Driving').startsWith(pc === 100 ? 'Corners at the speed they take on Earth' : pc < 100 ? `Corners at ${pc}% ` : `Corners ${pc - 100}% faster`), `${w.id}: ${fact(w, 'Driving')}`);
    // the ground: what the courses there are on (sim/land.ts)
    assert.ok(fact(w, 'Ground').toLowerCase().startsWith(w.land.looseName.toLowerCase()), `${w.id}: ${fact(w, 'Ground')}`);
  }
  assert.equal(fact(MOON, 'Air'), 'None');
  // below freezing, a minus sign (U+2212), not a hyphen: Titan's 94 K and a world of the driver's own at 50 K
  assert.equal(fact(TITAN, 'By day'), '−179 °C');
  assert.equal(fact(ownWorld(EARTH, EARTH.gravity, EARTH.airDensity, 50), 'By day'), '−223 °C');
  assert.equal(fact(EARTH, 'Cars'), 'Every car');
  // each world's own car is listed on its world, and on no world of the driver's own
  assert.equal(fact(MARS, 'Cars'), 'Electric, fan car and Mars rover only');
  assert.equal(fact(TITAN, 'Cars'), 'Electric, fan car and Titan rover only');
  assert.equal(fact(LHS_1140_B, 'Cars'), 'Electric, fan car and high-gravity car only');
  assert.equal(fact(MOON, 'Cars'), 'Electric, fan car and Moon rover only');
  assert.equal(fact(ownWorld(MOON, 3, 0), 'Cars'), 'Electric and fan car only');
});

test('the custom world: what it is, and its card', () => {
  for (const w of WORLDS) {
    assert.equal(customOf(w), '', w.id);
    assert.equal(customOf(inConditions(w, { weather: 'clear', hour: 'night' })), '', 'a night is the world as it is');
    assert.equal(customOf(underDome(w)), '', 'a dome is the world as it is');
  }
  assert.equal(customOf(ownWorld(MARS, 5, MARS.airDensity * 2)), 'Mars with 5 m/s², air ×2');
  assert.equal(customOf(ownWorld(EARTH, 5, EARTH.airDensity * 0.5, 250)), 'Earth with 5 m/s², air ×½, −23 °C');
  assert.equal(customOf(ownWorld(EARTH, EARTH.gravity, 0)), 'Earth with no air');
  const own = ownWorld(EARTH, 25, EARTH.airDensity * 4), facts = worldFacts(own);
  assert.equal(facts.find(f => f.label === 'Body')!.value, 'Earth with 25 m/s², air ×4');
  assert.equal(facts.find(f => f.label === 'Distance'), undefined, 'a world of your own is nowhere');
  assert.equal(facts.find(f => f.label === 'Gravity')!.share, 1, 'more than the most fills the bar');
  assert.ok(facts.find(f => f.label === 'Driving')!.value.startsWith('Corners 60% faster'));
  // its lines on the chart: none longer than 24 characters, and the words as they were
  for (const text of ['', customOf(ownWorld(LHS_1140_B, 12.5, LHS_1140_B.airDensity * 0.25, 50))]) {
    const lines = customLines(text);
    assert.ok(lines.every(l => l.length <= 24), lines.join(' | '));
    assert.equal(lines.join(' '), text || 'A gravity, an air and a temperature of your own');
  }
});
