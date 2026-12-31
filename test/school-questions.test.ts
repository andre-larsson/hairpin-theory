// The questions of the driving school's chapters (src/game/school.ts: Quiz, Probe; docs/notes/game.md, The chapters'
// questions): before every step, a question of a figure of its car, which says the figure it starts from. Here: their
// figures are the car's, driven (src/game/measure-probes.ts); each answer is the closest option by a clear margin; and
// what each question and reason says holds, against a law written out again here. The braking chapter's stops are
// test/school-chapter.test.ts's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolveLesson } from '../src/game/choice.ts';
import { CHAPTERS, LESSONS, chapterOf, lessonAssists, lessonOf, optionText, probeName, quizAnswer, quizFigures, variationsOf, type Lesson, type Probe } from '../src/game/school.ts';
import { bendHolds, keptFigure, measureProbe, sprintTime } from '../src/game/measure-probes.ts';
import { STANDARD } from '../src/game/assists.ts';
import { carFigures } from '../src/game/preview.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN } from '../src/sim/environment.ts';
import { fanPress } from '../src/sim/vehicle.ts';

const L = (id: string): Lesson => lessonOf(id)!;
const asked = LESSONS.filter(l => l.quiz && l.quiz.ask.kind !== 'stop');
/** A figure as a question gives it. */
const given = (p: Probe, x: number): string => p.kind === 'sprint' ? `${x.toFixed(1)} s` : p.kind === 'bend' ? `${x} km/h` : p.kind === 'press' ? `about ${Math.round(x)}%` : `${Math.round(x)} m`;
const fig = (id: string): readonly [number, number] => quizFigures(L(id))!;
const ratio = (id: string): number => fig(id)[0] / fig(id)[1];
const within = (what: string, x: number, lo: number, hi: number): void => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(3)}`);

test('every step of every chapter has a question, which gives a figure of its own step or of one before it, with three options from the least', () => {
  for (const l of LESSONS) {
    const q = l.quiz;
    assert.ok(q, `${l.id} has a question`);
    const from = L(q.given.lesson), steps = LESSONS.indexOf(from), here = LESSONS.indexOf(l);
    assert.ok(steps <= here, `${l.id}: the figure given is of its step or of one before it`);
    assert.equal(q.options.length, 3, l.id); assert.ok(q.options.every((m, k) => k === 0 || m > q.options[k - 1]!), l.id);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 3, l.id);
    assert.ok(q.there.length > 0 && q.there[0] === q.there[0]!.toUpperCase(), `${l.id}: the figure given is named`);
    if (q.ask.kind !== 'stop') assert.ok(q.figures, `${l.id}: its figures kept`);
  }
  // the answers' places are spread over the three: none holds half of them (the advisor found 15 of 19 in the middle)
  const at = [0, 1, 2].map(i => LESSONS.filter(l => l.quiz!.answer === i).length);
  assert.ok(at.every(n => n >= 5 && n <= LESSONS.length / 2), `the answers' places: ${at.join(', ')}`);
  // each chapter's note says that there is a guess before each step
  for (const c of CHAPTERS) assert.match(c.note, /Before each, guess/, c.id);
});

test('each question says the figure it starts from, as measured; and its answer is the option closest to the figure asked, by a clear margin', () => {
  for (const l of asked) {
    const q = l.quiz!, [here, there] = fig(l.id);
    assert.ok(q.question.includes(given(q.given.probe, there)), `${l.id}: the question gives ${given(q.given.probe, there)}`);
    if (!Number.isFinite(here)) { assert.equal(q.options[q.answer], Infinity, `${l.id}: never, and the answer says so`); continue; }
    const off = q.options.map(m => Math.abs(m - here)), near = Math.min(...off);
    assert.equal(off.indexOf(near), q.answer, `${l.id}: ${here}, the options ${q.options.join(', ')}`);
    assert.ok(near <= 0.1 * here, `${l.id}: ${q.options[q.answer]} for ${here}`);
    assert.ok(off.every((d, k) => k === q.answer || d >= 2 * near), `${l.id}: the next closest is far enough`);
  }
});

test('the figures kept are the car\'s: driven again, the times, the flights and the kit\'s push are the same, and the car holds each bend\'s speed and not one more', () => {
  for (const l of asked) {
    const q = l.quiz!, kept = q.figures!;
    for (const [i, [lesson, p]] of ([[l, q.ask], [L(q.given.lesson), q.given.probe]] as const).entries()) {
      if (p.kind === 'bend') {
        const run = resolveLesson(FIRST_CHOICE, lesson), aids = lessonAssists(lesson);
        assert.ok(bendHolds(run, aids, p.on, p.rad, kept[i]!), `${l.id}: ${lesson.id} holds ${kept[i]} km/h through ${probeName(p)}`);
        assert.ok(!bendHolds(run, aids, p.on, p.rad, kept[i]! + 1), `${l.id}: ${lesson.id} does not hold ${kept[i]! + 1} km/h through ${probeName(p)}`);
      } else assert.equal(keptFigure(p, measureProbe(lesson, p)), kept[i], `${l.id}: ${lesson.id}, ${probeName(p)}`);
    }
  }  // a speed that the car does not reach is not held: on Titan, with the kit at Medium, the electric car reaches some
  // 45 km/h, and through a bend of 400 m, which its grip holds at far more, it holds 40 and not 60
  const titan = resolveLesson(FIRST_CHOICE, L('wing'), 0.5);
  assert.ok(bendHolds(titan, lessonAssists(L('wing')), 'gravel', 400, 40) && !bendHolds(titan, lessonAssists(L('wing')), 'gravel', 400, 60), 'not a speed it cannot reach');
});

test('the kit\'s push is half the air\'s density times the speed squared times the car\'s lift area, over its weight', () => {
  for (const [id, setting] of [['wing', 0.5], ['corners-earth', undefined]] as const) {
    const r = resolveLesson(FIRST_CHOICE, L(id), setting), v = r.vehicle, ms = 40 / 3.6;
    const area = v.clA + (v.wing ? v.wing.area * v.wing.cl : 0) + (v.floor ? v.floor.clA : 0);
    const push = 0.5 * r.env.airDensity * ms * ms * area / (v.mass * r.env.gravity) * 100;
    assert.ok(Math.abs(measureProbe(L(id), { kind: 'press', kmh: 40, ...(setting !== undefined ? { setting } : {}) }) - push) < 1e-9, id);
  }
});

test('what the questions and their reasons say holds: the laws they name, against the figures measured', () => {
  const g = (w: { gravity: number }) => w.gravity / EARTH.gravity;
  const run = (id: string, setting?: number) => resolveLesson(FIRST_CHOICE, L(id), setting);
  // LAUNCH: twice the speed, about three times as long; the rear-wheel-drive car 200 kg lighter, with more power for its
  // weight
  within('launch: 100 against 50 km/h', ratio('launch'), 2.6, 3.3);
  const power = (id: string) => { const r = run(id), f = carFigures(r.vehicle, r.env, 'tarmac'); return f.find(x => x.label === 'Power')!.value as number; };
  within('the rear-wheel-drive car is 200 kg lighter', run('launch').vehicle.mass - run('rear-launch').vehicle.mass, 195, 205);
  assert.ok(power('rear-launch') / run('rear-launch').vehicle.mass > power('launch') / run('launch').vehicle.mass, 'more power for its weight');
  // flat out with no traction control it spins: with traction control, which eases the throttle, it takes 6.5 s
  const eased = sprintTime(run('rear-launch'), { ...lessonAssists(L('rear-launch')), tc: STANDARD }, 100);
  within('with traction control', eased, 6.45, 6.55); assert.ok(eased < fig('rear-launch')[0] - 0.2, 'spinning loses time'); assert.match(L('rear-launch').quiz!.why, /6\.5 s/);
  // JUMPS: the flight as the square of the speed; the same for a heavier car; as one over the gravity
  within('jumps: 90 against 70 km/h, over (90 / 70)²', ratio('jumps') / (90 / 70) ** 2, 0.95, 1.05);
  within('jumps-earth against the four-wheel-drive car', ratio('jumps-earth'), 0.95, 1.05);
  within('the electric car is 170 kg heavier', run('jumps-earth').vehicle.mass - run('jumps').vehicle.mass, 165, 175);
  within('jumps-mars over 1 / g', ratio('jumps-mars') * g(MARS), 0.9, 1.1); within('Mars: about two fifths', g(MARS), 0.35, 0.45);
  within('jumps-lhs1140b over 1 / g', ratio('jumps-lhs1140b') * g(LHS_1140_B), 0.9, 1.1); within('LHS 1140 b: nearly twice', g(LHS_1140_B), 1.8, 2);
  // CORNERS: the speed as the square root of the radius and of the grip; the weight evens out
  within('corners: 25 against 100 m, over √(1/4)', ratio('corners') / 0.5, 0.95, 1.05);
  within('hairpins: tarmac\'s grip against gravel\'s, about a third more', ratio('hairpins') ** 2, 1.25, 1.4); within('some 15% faster', ratio('hairpins'), 1.12, 1.18);
  within('front-hairpins: about the same', ratio('front-hairpins'), 0.9, 1.05);
  within('corners-earth: about the same', ratio('corners-earth'), 0.93, 1.03);
  within('corners-moon over √g', ratio('corners-moon') / Math.sqrt(g(MOON)), 0.95, 1.05); within('the Moon: a sixth', g(MOON), 1 / 6 - 0.01, 1 / 6 + 0.01);
  within('corners-lhs1140b: about 1.2 times', ratio('corners-lhs1140b'), 1.15, 1.25);
  // (its land's loose stuff is snow, below freezing: with it as gravel, the bend goes as √g, 128 km/h, as the reason says)
  const lhs = run('corners-lhs1140b'), thawed = { ...lhs, world: { ...lhs.world, land: { ...lhs.world.land, looseSnow: false } } };
  assert.equal(lhs.world.land.looseSnow, true); assert.ok(LHS_1140_B.temperature < 273, 'below freezing');
  assert.ok(bendHolds(thawed, lessonAssists(L('corners-lhs1140b')), 'gravel', 100, 128) && !bendHolds(thawed, lessonAssists(L('corners-lhs1140b')), 'gravel', 100, 129), 'with its loose stuff as gravel, 128 km/h');
  within('128 km/h over √g', 128 / fig('corners-lhs1140b')[1] / Math.sqrt(g(LHS_1140_B)), 0.97, 1.03);
  // SNOW: three quarters of the grip, some seven eighths of the speed; two driven wheels of four, about twice as long;
  // the electric car about the same; the fan car's fans press with about 1.4 times its weight, over one and a half times
  // the speed, the grip for its mass 1 + 1.4 times
  within('snow: the grip against gravel\'s', ratio('snow') ** 2, 0.7, 0.8); within('some seven eighths of the speed', ratio('snow'), 0.84, 0.9);
  within('snow-classic: about twice as long', ratio('snow-classic'), 1.7, 2.3);
  within('snow-front: about the same, a little longer', ratio('snow-front'), 1, 1.15);
  within('snow-electric: about the same', ratio('snow-electric'), 0.85, 1.15);
  const fan = run('snow-fan'), press = fanPress(fan.vehicle.fan!, fan.env.airDensity) / (fan.vehicle.mass * fan.env.gravity);
  within('the fans press with about 1.4 times the weight', press, 1.35, 1.45); within('snow-fan: over one and a half times', ratio('snow-fan'), 1.5, 1.8);
  within('about two and a half times the grip for its mass', 1 + press, 2.3, 2.6);
  // SETUP: the shortest gearing as quick to 100 km/h as stock, its top gear ending at 193 km/h; stock reaches 200 in 22 s
  const stock100 = measureProbe(L('gearing'), { kind: 'sprint', kmh: 100, setting: 0 }), stock200 = measureProbe(L('gearing'), { kind: 'sprint', kmh: 200, setting: 0 });
  within('the shortest against stock to 100 km/h', fig('gearing')[1] / stock100, 0.97, 1.03); within('stock to 200 km/h', stock200, 21.5, 22.5);
  // (its top speed, flat out: it reaches 192 km/h and never 194)
  const top = (kmh: number) => measureProbe(L('gearing'), { kind: 'sprint', kmh, setting: 2 });
  assert.ok(Number.isFinite(top(192)) && top(194) === Infinity, 'top gear ends at 193 km/h'); assert.match(L('gearing').quiz!.why, /193 km\/h/); assert.match(L('gearing').tip, /193 km\/h/);
  // the kit on Titan: the air four and a half times as dense, the car a ninth of its weight on Earth, 300 kg lighter, the
  // push some forty times the share
  const titan = run('wing', 0.5), earth = run('corners-earth');
  within('Titan\'s air', TITAN.airDensity / EARTH.airDensity, 4.4, 4.6); within('a seventh of the gravity', 1 / g(TITAN), 6.5, 7.5);
  assert.match(L('wing').tip, /four and a half times as dense/);
  // (the kit at Medium on Earth is the electric car's as built)
  assert.equal(FIRST_CHOICE.wing, 0.5); assert.equal(earth.choice.wing, 0.5);
  within('the car\'s weight on Earth against Titan', earth.vehicle.mass * EARTH.gravity / (titan.vehicle.mass * TITAN.gravity), 8.5, 10);
  within('built 300 kg lighter', earth.vehicle.mass - titan.vehicle.mass, 285, 315);
  within('wing: some forty times', ratio('wing'), 35, 48);
});

test('the answer after the run, of each kind: the guess, the figure asked of and the one given, and why', () => {
  const said = (id: string, pick: number) => { const a = quizAnswer(L(id), pick)!; return [a.title, a.options.filter(o => o.mark).map(o => `${o.text}: ${o.note}`).join(', '), a.lines[0]]; };
  assert.deepEqual(said('corners', 1), ['Your guess: right', '48 km/h: Your guess: right', 'A bend of 25 m on gravel: up to 48 km/h. A bend of 100 m: up to 96 km/h.']);
  assert.deepEqual(said('launch', 0), ['Your guess: wrong', '3.5 s: Your guess, 5 s: The closest', 'From rest to 100 km/h, flat out: 5.0 s. To 50 km/h: 1.7 s.']);
  assert.deepEqual(said('gearing', -1), ['You made no guess', 'Never: The answer', 'From rest to 200 km/h, flat out, in the shortest gearing: never. To 100 km/h: 5.0 s.']);
  assert.deepEqual(said('gearing', 2).slice(0, 2), ['Your guess: right', 'Never: Your guess: right']);
  assert.deepEqual(said('jumps-mars', 2).slice(1), ['46 m: Your guess: right', 'The third jump at 70 km/h: 46.1 m. On Earth: 16.7 m.']);
  assert.deepEqual(said('wing', 1), ['Your guess: wrong', '5% of its weight: Your guess, 40% of its weight: The closest', 'The kit\'s push at 40 km/h, at Medium: 41.3% of its weight. On Earth: 1.0% of its weight.']);
  assert.equal(optionText(L('snow-classic').quiz!, 6.4), '6.4 s');
  // every step's: its answer named, its two figures, its reason
  for (const l of LESSONS) { const a = quizAnswer(l, l.quiz!.answer)!; assert.equal(a.guess, 'right', l.id); assert.equal(a.question, l.quiz!.question); assert.equal(a.lines.length, 2, l.id); assert.equal(a.lines[1], l.quiz!.why, l.id); }
  // a time from rest to a speed is asked as one, where the question gives another speed's (the user, 2026-12-31: "a bit
  // unclear, if it mean time for 0-100 or time for 50-100")
  for (const l of LESSONS) { const { ask, given, question } = l.quiz!; if (ask.kind === 'sprint' && given.probe.kind === 'sprint' && ask.kmh !== given.probe.kmh) assert.ok(question.endsWith(`from rest to ${ask.kmh} km/h?`), l.id); }
});

test('the chapters\' questions are in every chapter, each step\'s own', () => {
  for (const c of CHAPTERS) for (const l of variationsOf(c)) { assert.equal(chapterOf(l), c); assert.ok(l.quiz!.question.endsWith('?'), l.id); }
});
