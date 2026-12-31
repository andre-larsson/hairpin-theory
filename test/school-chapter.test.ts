import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { assistOptions } from '../src/game/assists.ts';
import { CHAPTERS, GUIDE_MARGIN, LESSONS, QUIZ_FROM, chapterOf, judgeBox, lessonAssists, lessonOf, quizAnswer, quizFigures, stopFrom, variationsOf, type Lesson } from '../src/game/school.ts';
import { GUIDE_HELD, GUIDE_LET, GUIDE_SLOW, KEYS_LATE, createGuide, stopAt, type Stops } from '../src/game/stops.ts';
import { measureStops } from '../src/game/measure-stops.ts';
import { STEP } from '../src/game/stepper.ts';
import { generateStage } from '../src/sim/world.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN } from '../src/sim/environment.ts';

// The chapter on braking (2026-12-21; docs/notes/game.md, The braking chapter): its steps (the code's variations), the
// stops measured for each, the questions' figures and answers against them, and the guide on the road against stops
// driven.

const L = (id: string): Lesson => lessonOf(id)!;
const KMH = 1 / 3.6;
const brakes = CHAPTERS.find(c => c.id === 'ch-braking')!;
const box = (l: Lesson) => l.goal as Extract<Lesson['goal'], { kind: 'box' }>;

test('the chapter on braking: seven steps of the box, each changing one thing from the one before, each with its stops and a question that says the stop it starts from, in it or in one before it', () => {
  assert.ok(CHAPTERS.includes(brakes));
  const all = variationsOf(brakes);
  assert.deepEqual(all.map(l => l.id), ['braking', 'loose', 'box-earth', 'box-moon', 'box-mars', 'box-titan', 'box-lhs1140b']);
  assert.deepEqual(all.map(l => l.variation), ['Tarmac', 'Gravel', 'Electric car', 'The Moon', 'Mars', 'Titan', 'LHS 1140 b']);
  // together in the list, as the school's list shows them in one row
  const at = LESSONS.indexOf(all[0]!);
  assert.deepEqual(LESSONS.slice(at, at + all.length), all);
  for (const l of LESSONS) assert.equal(chapterOf(l) === brakes, all.includes(l), l.id);
  for (const [i, l] of all.entries()) {
    assert.equal(l.goal.kind, 'box', l.id); assert.ok(l.stops && l.stops.length >= 4, l.id);
    // the stops rise with the speed, and so does the mean deceleration over them, within a little
    for (let k = 1; k < l.stops!.length; k++) assert.ok(l.stops![k]![0] > l.stops![k - 1]![0] && l.stops![k]![1] > l.stops![k - 1]![1], `${l.id} at ${l.stops![k]![0]}`);
    assert.ok(l.stops!.some(([kmh]) => kmh === QUIZ_FROM), `${l.id}: a stop from ${QUIZ_FROM} km/h is measured`);
    const q = l.quiz!, given = L(q.given.lesson);
    assert.ok(all.indexOf(given) >= 0 && all.indexOf(given) <= i, `${l.id}: the stop given is in it or in one before it`);
    // three distances, from the least, and the answer one of them
    assert.equal(q.options.length, 3, l.id); assert.ok(q.options.every((m, k) => k === 0 || m > q.options[k - 1]!), l.id);
    assert.ok(q.answer >= 0 && q.answer < q.options.length, l.id);
    // the question says the stop it starts from, as measured to the metre, and the speeds; so it can be answered with
    // no step before it driven (the user, 2026-12-21)
    assert.equal(q.ask.kind, 'stop'); assert.equal(q.given.probe.kind, 'stop');
    const ask = q.ask.kind === 'stop' ? q.ask.kmh : NaN, from = q.given.probe.kind === 'stop' ? q.given.probe.kmh : NaN, figure = Math.round(stopFrom(given, from)!);
    assert.match(q.question, new RegExp(`from ${from} km/h[^.]* in ${figure} m with the brake held`), `${l.id}: the stop given, ${figure} m`);
    if (ask !== from) assert.match(q.question, new RegExp(`from ${ask} km/h`), `${l.id}: the speed asked of`);
    // the whole distance is asked, and said so (the user, 2026-12-31: "unclear, if it was total breaking distance or additional distance")
    assert.match(q.question, /What is (its|the car's) total braking distance [^?]*\?$/, `${l.id}: the whole distance`);
    assert.ok(l.stops!.some(([kmh]) => kmh === ask), `${l.id}: a stop from ${ask} km/h is measured`);
  }
});

test('the stops as kept are the stops the lesson\'s car makes: flat out to each speed, then the brake held to rest', () => {
  for (const l of variationsOf(brakes)) {
    const r = resolveLesson(FIRST_CHOICE, l), kept = l.stops!;
    const driven = measureStops(r, lessonAssists(l), kept.map(([kmh]) => kmh), 290);
    assert.equal(driven.length, kept.length, `${l.id}: every speed is reached`);
    for (const [k, [kmh, m]] of driven.entries()) assert.ok(Math.abs(m - kept[k]![1]) <= 0.1, `${l.id} from ${kmh} km/h: ${m} m driven, ${kept[k]![1]} m kept`);
  }
});

test('stopAt: the distance from a speed of the table is its own; between two, v² over twice the deceleration read on a line between theirs', () => {
  // a car that stops at 8 m/s² from every speed: v² / 16 everywhere, at the table's speeds and between them
  const even: Stops = [20, 40, 60, 100].map(kmh => [kmh, (kmh * KMH) ** 2 / 16] as const);
  for (const kmh of [5, 20, 30, 40, 55.5, 60, 100, 140]) assert.ok(Math.abs(stopAt(even, kmh * KMH) - (kmh * KMH) ** 2 / 16) < 1e-9, `${kmh} km/h`);
  // each table's own speeds give its own figures
  for (const l of variationsOf(brakes)) for (const [kmh, m] of l.stops!) assert.ok(Math.abs(stopAt(l.stops!, kmh / 3.6) - m) < 1e-9, `${l.id} from ${kmh} km/h`);
  // half way between 40 km/h (8 m/s²) and 60 km/h (12 m/s²), at 50 km/h: 10 m/s²
  const rising: Stops = [[40, (40 * KMH) ** 2 / 16], [60, (60 * KMH) ** 2 / 24]];
  assert.ok(Math.abs(stopAt(rising, 50 * KMH) - (50 * KMH) ** 2 / 20) < 1e-9);
  // under the first speed the first's deceleration, past the last the last's; at rest, nothing
  assert.ok(Math.abs(stopAt(rising, 20 * KMH) - (20 * KMH) ** 2 / 16) < 1e-9); assert.ok(Math.abs(stopAt(rising, 90 * KMH) - (90 * KMH) ** 2 / 24) < 1e-9);
  assert.equal(stopAt(rising, 0), 0); assert.equal(stopFrom(L('braking')), 7.1); assert.equal(stopFrom(L('box-moon')), 45.7);
});

test('each question\'s answer is the distance closest to the stop measured, by a clear margin; and what the questions and the reasons say holds', () => {
  for (const l of variationsOf(brakes)) {
    const q = l.quiz!, stop = quizFigures(l)![0], off = q.options.map(m => Math.abs(m - stop)), near = Math.min(...off);
    assert.equal(off.indexOf(near), q.answer, `${l.id}: ${stop} m, the options ${q.options.join(', ')}`);
    // within a tenth of it, and the next closest at least twice as far from it
    assert.ok(near <= 0.1 * stop, `${l.id}: ${q.options[q.answer]} m for ${stop} m`);
    assert.ok(off.every((d, k) => k === q.answer || d >= 2 * near), `${l.id}: the next closest is far enough`);
  }
  // the reasons' "how many times": against the stop that the question gives
  const times = (id: string): number => { const [here, there] = quizFigures(L(id))!; return here / there; };
  const within = (id: string, lo: number, hi: number): void => assert.ok(times(id) >= lo && times(id) <= hi, `${id}: ${times(id).toFixed(2)} times`);
  within('braking', 3.2, 4.5);          // twice the speed, roughly four times as far
  within('loose', 1.15, 1.35);          // about a quarter more road
  within('box-earth', 0.85, 1.15);      // about the same distance
  within('box-moon', 5, 7);             // about six times the road
  within('box-mars', 2.2, 2.9);         // about two and a half times the road
  within('box-lhs1140b', 0, 0.9);       // less road
  // what the questions and the reasons say of the cars and the worlds
  const mass = (id: string) => resolveLesson(FIRST_CHOICE, L(id)).vehicle.mass;
  assert.ok(Math.abs(mass('box-earth') - mass('loose') - 170) < 5, 'the electric car is 170 kg heavier');
  assert.ok(Math.abs(MOON.gravity / EARTH.gravity - 1 / 6) < 0.01, 'a sixth'); assert.ok(MARS.gravity / EARTH.gravity > 0.35 && MARS.gravity / EARTH.gravity < 0.45, 'about two fifths');
  assert.ok(EARTH.gravity / TITAN.gravity > 6.5 && EARTH.gravity / TITAN.gravity < 7.5, 'a seventh');
  assert.ok(Math.abs(TITAN.airDensity / EARTH.airDensity - 4.5) < 0.05); assert.ok(LHS_1140_B.gravity / EARTH.gravity > 1.8 && LHS_1140_B.gravity / EARTH.gravity < 2, 'nearly twice');
  // Titan: with its gravity alone, with no air, the car would need some 55 m; its air shortens that
  const titan = resolveLesson(FIRST_CHOICE, L('box-titan')), still = { ...titan, env: { ...titan.env, airDensity: 0 } };
  const [[, airless]] = measureStops(still, lessonAssists(L('box-titan')), [QUIZ_FROM], 290) as [[number, number]];
  assert.ok(Math.abs(airless - 55) <= 2.5, `with no air ${airless} m`); assert.match(L('box-titan').quiz!.why, /some 55 m/);
  assert.ok(airless > stopFrom(L('box-titan'))! * 1.15, 'the air shortens it');
  // LHS 1140 b: not half of Earth's, as its land is below freezing and its loose stuff snow; with it as gravel, the stop
  // goes as one over the gravity (found 2026-12-21)
  const lhs = resolveLesson(FIRST_CHOICE, L('box-lhs1140b')), thawed = { ...lhs, world: { ...lhs.world, land: { ...lhs.world.land, looseSnow: false } } };
  const [[, gravel]] = measureStops(thawed, lessonAssists(L('box-lhs1140b')), [QUIZ_FROM], 290) as [[number, number]];
  assert.ok(Math.abs(gravel / stopFrom(L('box-earth'))! - EARTH.gravity / LHS_1140_B.gravity) < 0.05, `with its loose stuff as gravel ${gravel} m`);
  assert.ok(stopFrom(L('box-lhs1140b'))! > gravel * 1.15, 'the snow lengthens it'); assert.match(L('box-lhs1140b').quiz!.why, /below freezing[^.]*snow/);
});

test('the answer after the run: the guess, right or not, the stop asked of against the one given, and why', () => {
  const moon = L('box-moon'), q = moon.quiz!;
  const found = 'The stop from 40 km/h, brake held: 45.7 m. On Earth: 8.2 m.';
  const said = (pick: number) => { const a = quizAnswer(moon, pick)!; assert.equal(a.question, q.question); assert.deepEqual(a.lines, [found, q.why]); return [a.guess, a.title, ...a.options.map(o => [o.text, o.mark, o.note].join('|'))]; };
  assert.deepEqual(said(q.answer), ['right', 'Your guess: right', '8 m||', '16 m||', '46 m|right|Your guess: right']);
  assert.deepEqual(said(0), ['wrong', 'Your guess: wrong', '8 m|wrong|Your guess', '16 m||', '46 m|right|The closest']);
  assert.deepEqual(said(-1), ['none', 'You made no guess', '8 m||', '16 m||', '46 m|right|The closest'], 'skipped');
  // the first step asks of 80 km/h, from its own stop from 40
  assert.equal(quizAnswer(L('braking'), 1)!.guess, 'right'); assert.equal(quizAnswer(L('braking'), 1)!.lines[0], 'The stop from 80 km/h, brake held: 25.6 m. From 40 km/h: 7.1 m.');
});

test('the guide: where the car stands at rest if the brake is held from now; held, it stays; let go, it follows; at rest, none', () => {
  // (the car 4 m long; 2 m more toward it and 1 m past it)
  const m = { short: 2, long: 1 }, t: Stops = [[20, 2], [100, 50]], g = createGuide(t, 2, m), v = 72 * KMH, d = stopAt(t, v);
  assert.deepEqual(g.step(100, v, 0), [100 + d - 4, 100 + d + 3]); assert.equal(g.held(), false);
  // the brake goes on: it says the same where the car goes on, slowing, until it is let go (held, as the HUD says)
  assert.deepEqual(g.step(100, v, GUIDE_HELD), [100 + d - 4, 100 + d + 3]); assert.equal(g.held(), true);
  assert.deepEqual(g.step(110, v / 2, GUIDE_LET), [100 + d - 4, 100 + d + 3]); assert.equal(g.held(), true);
  const after = g.step(110, v / 2, GUIDE_LET - 0.01)!; assert.equal(g.held(), false);
  assert.ok(Math.abs((after[0] + after[1] + 1) / 2 - (110 + stopAt(t, v / 2))) < 1e-9);
  // a brake not held does not hold it
  assert.deepEqual(g.step(120, v, GUIDE_HELD - 0.01), [120 + d - 4, 120 + d + 3]); assert.deepEqual(g.step(121, v, 0), [121 + d - 4, 121 + d + 3]);
  assert.equal(g.step(130, GUIDE_SLOW - 0.01, 1), null); assert.equal(g.held(), false);
  g.step(100, v, 1); assert.equal(g.held(), true); g.reset(); assert.equal(g.held(), false);
  // on the keys, whose brake goes on more slowly, further by the speed times KEYS_LATE: half of a sixth of a second less
  // half of a thirtieth (physics.ts: BRAKE_ON)
  assert.ok(Math.abs(KEYS_LATE - (1 / 6 - 1 / 30) / 2) < 1e-12);
  assert.deepEqual(createGuide(t, 2, m).step(100, v, 0, true), [100 + d + v * KEYS_LATE - 4, 100 + d + v * KEYS_LATE + 3]);
});

test('braking where the guide says: the car comes to rest within it on every world, at any approach, with a pad or the keys; braking when its front reaches the box\'s end passes the lesson', () => {
  // the most a stop ended short of where the guide said, and past it
  let short = 0, long = 0;
  // (with the keys, whose brake goes on more slowly, the guide says further: until 2026-12-21 it did not, and on the keys
  // the car went past the box on tarmac, on gravel, in the electric car on Earth and on LHS 1140 b)
  for (const keys of [false, true]) for (const l of variationsOf(brakes)) {
    const r = resolveLesson(FIRST_CHOICE, l), st = generateStage(r.def, r.world.land), half = r.vehicle.bumperStep + r.vehicle.bumperR, g = box(l);
    // brake fully once the guide's rest point is at `at` (or its front at the box's end), at a throttle until then
    const drive = (throttle: number, at: (span: readonly [number, number]) => boolean) => {
      const race = createRace(st, r.vehicle, r.env, { aids: true, auto: true, ...assistOptions(lessonAssists(l)) }, r.rivalCar), guide = createGuide(l.stops!, half, GUIDE_MARGIN);
      let braking = false, said = NaN;
      for (let i = 0; i < 60 * 120; i++) {
        const s = race.car.s - race.st.startS;
        if (race.phase === 'run' && !braking) { const look = createGuide(l.stops!, half, GUIDE_MARGIN).step(s, race.car.speedF, 0, keys); if (look && at(look)) braking = true; }
        // the guide as the page reads it: before the tick, with the brake that the tick applies
        const span = race.phase === 'run' ? guide.step(s, race.car.speedF, braking ? 1 : 0, keys) : null;
        if (braking && span) said = (span[0] + GUIDE_MARGIN.short + span[1] - GUIDE_MARGIN.long) / 2;
        raceStep(race, { steer: 0, throttle: race.phase === 'run' && !braking ? throttle : 0, brake: braking ? 1 : 0, handbrake: false, analog: !keys }, STEP);
        race.events.length = 0;
        const verdict = race.phase === 'run' ? judgeBox(l, race.car.s - race.st.startS, half, race.car.speed, race.time + race.penalty) : null;
        if (braking && race.car.speed < 0.3) return { rest: race.car.s - race.st.startS, said, verdict };
      }
      throw new Error(`${l.id}: no stop`);
    };
    // (the margins were chosen from these approaches among others: on gravel, three quarters of the throttle to 120 m on the
    // keys is the shortest, and to 280 m with a pad the longest)
    for (const throttle of [1, 0.75, 0.5]) for (const mid of [120, 240, 280]) {
      const { rest, said } = drive(throttle, s => (s[0] + GUIDE_MARGIN.short + s[1] - GUIDE_MARGIN.long) / 2 >= mid);
      // the car's tail and nose at rest within the guide's ends: its middle within the margins of where it said
      assert.ok(rest >= said - GUIDE_MARGIN.short && rest <= said + GUIDE_MARGIN.long, `${l.id}${keys ? ' on the keys' : ''} at ${throttle} to ${mid} m: at rest at ${rest.toFixed(2)}, the guide said ${said.toFixed(2)}`);
      short = Math.max(short, said - rest); long = Math.max(long, rest - said);
    }
    // flat out until the guide's front is at the box's end: in the box, and within the bar
    const { verdict } = drive(1, s => s[1] >= g.to);
    assert.ok(verdict?.passed, `${l.id}${keys ? ' on the keys' : ''}: ${verdict?.text}`);
  }
  // the margins are as much as the stops need, and not much more
  assert.ok(short > GUIDE_MARGIN.short * 0.8 && long > GUIDE_MARGIN.long * 0.6, `at most ${short.toFixed(2)} m short and ${long.toFixed(2)} m past where the guide said`);
});
