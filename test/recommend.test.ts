// The recommended setup (src/game/recommend.ts): the rear wing and the driver's setup for a car on a world. Held to
// what does not come from its formula: with no air, no wing; every setting one that the menu offers; the same answer
// for the same car, gravity and air whatever the world is called; the basis's numbers written out again from the laws;
// and what was measured with tools/drive.ts (docs/notes/menu-recommend.md): the setup as built on every world, the wing
// at half where drivers who use its grip were quicker and went off no more, the
// time that the wing saves a driver who uses its grip, and a race driven again here where the recommendation is not
// slower than as built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basisOf, recommendedFor, wingSaves } from '../src/game/recommend.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS, ownWorld, underDome, type Environment } from '../src/sim/environment.ts';
import { engineRuns } from '../src/sim/physics.ts';
import { COURSES, DS, type Surface } from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, FRONT_DRIVE, RALLY_CAR, TUNE_KEYS, TUNE_MOST, VEHICLES, WING_KIT, setUpFor, withBuild, withTune, withWing, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { keysDriver } from './support.ts';

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

const SURFACES: Surface[] = ['gravel', 'snow', 'tarmac'];
/** The settings of the wing that the menu offers: none, flat, half, steep. */
const WINGS = [-1, 0, 0.5, 1];

/** Every world as it is and under its dome, and worlds of the driver's own from the least gravity to the most and from
 *  no air to four times Titan's. */
const AIRS: Environment[] = [...WORLDS, ...WORLDS.map(underDome),
  ...[1, 1.62, 3.71, 9.81, 18, 25].flatMap(g => [0, 0.02, 0.3, 1.2, 2.4, 5.4, 21.6].map(a => ownWorld(a ? EARTH : MOON, g, a || 0)))];

test('with no air there is no wing, for any car, gravity and ground', () => {
  for (const g of [1, 1.62, 3.71, 9.81, 25]) for (const world of [ownWorld(MOON, g, 0), ownWorld(EARTH, g, 0)]) for (const v of VEHICLES) for (const s of SURFACES) {
    const r = recommendedFor(setUpFor(v, g), world, s);
    assert.equal(r.wing, -1, `${world.id} ${v.id} ${s}`);
    assert.match(r.why.wing, /^No rear wing/);
  }
});

test('every setting is one that the menu offers, and each has one line of why that names it and says nothing of how it was found', () => {
  for (const env of AIRS) for (const v0 of VEHICLES) for (const setUp of [true, false]) for (const s of SURFACES) {
    const v = setUp ? setUpFor(v0, env.gravity) : v0;
    if (!engineRuns(v, env)) continue;
    const r = recommendedFor(v, env, s), at = `${env.id} ${v.id} ${s}${setUp ? '' : ' as on Earth'}`;
    assert.ok(WINGS.includes(r.wing), `${at}: wing ${r.wing}`);
    assert.deepEqual(Object.keys(r.tune).sort(), [...TUNE_KEYS].sort(), at);
    for (const k of TUNE_KEYS) assert.ok(Number.isInteger(r.tune[k]) && Math.abs(r.tune[k]) <= TUNE_MOST, `${at}: ${k} ${r.tune[k]}`);
    assert.deepEqual(Object.keys(r.why).sort(), ['wing', ...TUNE_KEYS].sort(), at);
    for (const [k, why] of Object.entries(r.why)) {
      assert.ok(why.length > 20 && why.length < 140 && !why.includes('\n'), `${at}: ${k}: "${why}"`);
      // a line is for the driver: what is recommended, not the runs it was found by (the user, 2026-12-14)
      assert.doesNotMatch(why, /both drivers|runs a stage|one run differs|kg\/m|\d m\/s(?!²)/, `${at}: ${k}: "${why}" tells of the testing`);
      // a setting's line names it first; the car as built is "Stock" (the user, 2026-12-14: AT of docs/PLAN.md)
      const named = k === 'ride' ? 'ride height' : k === 'brakes' ? 'front brakes' : k === 'diff' ? 'differentials' : k;
      assert.match(why, k === 'wing' ? /^(No rear wing|Rear wing at half): / : new RegExp(`^(Stock ${named}|${named[0]!.toUpperCase() + named.slice(1)})[ :.,]`), `${at}: ${k}: "${why}"`);
      assert.doesNotMatch(why, /NaN|Infinity|undefined/, `${at}: ${k}: "${why}"`);
    }
  }
});

test('it is a function of its arguments alone: a world of the driver\'s own with a world\'s gravity and air gets that world\'s', () => {
  // the electric car needs no oxygen, so its world is only its gravity, its air and its temperature
  for (const w of [MOON, MARS, TITAN, LHS_1140_B]) for (const s of SURFACES) {
    const own = ownWorld(EARTH, w.gravity, w.airDensity, w.temperature), v = setUpFor(ELECTRIC, w.gravity);
    assert.notEqual(own.id, w.id);
    assert.deepEqual(recommendedFor(v, own, s), recommendedFor(v, w, s), `${w.id} ${s}`);
  }
  // an engine needs the oxygen: under a dome it has Earth's on every world
  for (const g of [MOON.gravity, TITAN.gravity]) for (const v0 of VEHICLES) {
    const v = setUpFor(v0, g);
    assert.deepEqual(recommendedFor(v, underDome(ownWorld(EARTH, g, EARTH.airDensity, 293)), 'tarmac'), recommendedFor(v, underDome(g === MOON.gravity ? MOON : TITAN), 'tarmac'), v.id);
  }
  // the same arguments, the same answer; and the arguments are left as they were
  const v = setUpFor(RALLY_CAR, MARS.gravity), before = JSON.stringify(v);
  assert.deepEqual(recommendedFor(v, underDome(MARS), 'gravel'), recommendedFor(v, underDome(MARS), 'gravel'));
  assert.equal(JSON.stringify(v), before);
});

test('the basis: the speed the car reaches, the wing\'s grip and drag there, and its gears, from the laws written out again', () => {
  for (const env of [EARTH, TITAN, LHS_1140_B, underDome(MOON)]) for (const v0 of VEHICLES) {
    const v = setUpFor(v0, env.gravity);
    if (!engineRuns(v, env)) continue;
    const b = basisOf(v, env), at = `${env.id} ${v.id}`;
    // where the body's drag takes all the power, ½ ρ v³ cdA = P; the car goes no faster than either that or its top speed
    assert.ok(b.reach <= v.paceTop + 1e-9, at);
    const drag = 0.5 * env.airDensity * b.reach ** 3 * v.cdA;
    assert.ok(b.reach < v.paceTop - 1e-9 ? Math.abs(drag / b.power - 1) < 1e-9 : drag <= b.power, at);
    // the wing at half: lift coefficient 0.65, and its drag its profile's and the induced, cl² / (π e AR)
    const cl = 0.65, q = 0.5 * env.airDensity * b.reach * b.reach * WING_KIT.area;
    assert.ok(Math.abs(b.grip - q * cl / (v.mass * env.gravity)) < 1e-12, at);
    assert.ok(Math.abs(b.drag - q * (0.04 + cl * cl / (Math.PI * 0.85 * 4.5)) * b.reach / b.power) < 1e-12, at);
    // the wing does what the basis says it does, in the car's own numbers: half its steepest lift
    assert.equal(withWing(v, 0.5).wing!.cl, cl);
    // its downforce L, 1.55 m behind the centre of mass, shared by the axles as a lever shares a load: the rear takes
    // L (a + 1.55) / (a + b) of its m g a / (a + b), the front L (b − 1.55) / (a + b) of its m g b / (a + b)
    const L = q * cl, wb = v.a + v.b, mg = v.mass * env.gravity;
    assert.ok(Math.abs(b.rear - L * (v.a + 1.55) / wb / (mg * v.a / wb)) < 1e-12, at);
    assert.ok(Math.abs(b.front - L * (v.b - 1.55) / wb / (mg * v.b / wb)) < 1e-12, at);
    // the wing sits behind the rear axle of every car, so it lifts the front
    if (env.airDensity > 0) assert.ok(b.rear > b.grip && b.front < 0, at);
  }
  // set up for its gravity, a car under a dome is Earth's car with every speed by the square root of the gravity, so the
  // wing's share of the weight, ½ ρ v² A cl / m g, is the same under every dome
  const earth = basisOf(RALLY_CAR, EARTH);
  for (const w of WORLDS) {
    const b = basisOf(setUpFor(RALLY_CAR, w.gravity), underDome(w));
    assert.ok(Math.abs(b.reach / earth.reach - Math.sqrt(w.gravity / EARTH.gravity)) < 1e-9, w.id);
    assert.ok(Math.abs(b.grip - earth.grip) < 1e-9 && Math.abs(b.drag - earth.drag) < 1e-9, w.id);
  }
  // in thicker air the wing's grip and drag both grow; with none, both are nothing
  assert.ok(basisOf(ELECTRIC, ownWorld(EARTH, 9.81, 2.4)).grip > basisOf(ELECTRIC, EARTH).grip);
  assert.deepEqual([basisOf(ELECTRIC, MOON).grip, basisOf(ELECTRIC, MOON).drag], [0, 0]);
  // a car of the driver's own build: lighter, the wing's share of its weight is more
  assert.ok(basisOf(withBuild(RALLY_CAR, { mass: 0.6, power: 1, grip: 1 }), EARTH).grip > earth.grip);
});

test('measured: no step of the setup made both drivers quicker, and the wing at half is for a sealed road with air enough and not too much load on the rear', () => {
  // docs/notes/menu-recommend.md: each step of each setting, every car that runs, both drivers: as built everywhere
  for (const env of [...WORLDS, ...WORLDS.map(underDome)]) for (const v0 of VEHICLES) for (const s of SURFACES) {
    const v = setUpFor(v0, env.gravity);
    if (!engineRuns(v, env)) continue;
    assert.deepEqual(recommendedFor(v, env, s).tune, { ride: 0, springs: 0, brakes: 0, diff: 0, gearing: 0 }, `${env.id} ${v.id} ${s}`);
  }
  // the wing at half against none, nine runs a race, with drivers whose reference speeds have the air in them: where
  // they were quicker and went off no more often it is recommended, and elsewhere not
  const thick = ownWorld(LHS_1140_B, 9.81, 5.4), dense = ownWorld(EARTH, 4, 4.8), soup = ownWorld(TITAN, 1.35, 21.6);
  const MEASURED: [Environment, readonly Vehicle[], Surface, number, string][] = [
    [EARTH, VEHICLES, 'tarmac', 0.5, '0.20% to 0.36% quicker on col-descent, switchbacks and crater-ring, no more runs off'],
    [LHS_1140_B, [ELECTRIC], 'tarmac', 0.5, '0.18% and 0.21% quicker on col-descent and switchbacks, none off'],
    [underDome(MOON), VEHICLES, 'tarmac', 0.5, '0.26% quicker on crater-ring, none off'],
    [underDome(MARS), VEHICLES, 'tarmac', 0.5, '0.25% quicker on crater-ring, none off'],
    [underDome(LHS_1140_B), VEHICLES, 'tarmac', 0.5, '0.10% to 1.24% quicker on crater-ring, none off'],
    [TITAN, [ELECTRIC], 'tarmac', 0.5, '0.23% quicker, 5 runs of 63 off with it and without'],
    [thick, [ELECTRIC], 'tarmac', 0.5, '0.69% quicker, none off'],
    [dense, VEHICLES, 'tarmac', -1, '23 runs of 108 off where none were'],
    [soup, [ELECTRIC], 'tarmac', -1, '0.83% slower, 16 runs of 27 off against 5'],
    [TITAN, [ELECTRIC], 'gravel', -1, '1.16% slower on gravel and snow, 29 runs of 36 off against 19'],
    [TITAN, [ELECTRIC], 'snow', -1, 'the same'],
    [EARTH, VEHICLES, 'gravel', -1, 'north-cut and mill-race: from 15% quicker to 83% slower, off in most runs either way'],
    [EARTH, VEHICLES, 'snow', -1, 'frost-line: from 0.4% quicker to 1.2% slower'],
    [MARS, [ELECTRIC], 'tarmac', -1, 'the air is too thin: no time saved'],
    [MOON, [ELECTRIC], 'tarmac', -1, 'no air'],
  ];
  for (const [env, cars, s, wing, what] of MEASURED) for (const v of cars) assert.equal(recommendedFor(setUpFor(v, env.gravity), env, s).wing, wing, `${env.id} ${v.id} ${s}: ${what}`);
});

test('measured: the time that the wing at half saves a driver who uses its grip is what the basis says, to a fifth', () => {
  // Measured on 2026-12-08: the time of the reference speeds with the air in them (tools/drive.ts: airPace) with the
  // wing at half against none, the share saved, the mean over the world's open stages, or over the two domes for the
  // Moon's (docs/notes/menu-recommend.md)
  const MEASURED: [Environment, Vehicle, number][] = [
    [EARTH, RALLY_CAR, 0.0031], [EARTH, CLASSIC, 0.0033], [EARTH, FRONT_DRIVE, 0.0034], [EARTH, ELECTRIC, 0.0027],
    [underDome(MOON), RALLY_CAR, 0.0028], [LHS_1140_B, ELECTRIC, 0.0025], [TITAN, ELECTRIC, 0.0099], [MARS, ELECTRIC, 0],
  ];
  for (const [env, v, saved] of MEASURED) {
    const x = wingSaves(basisOf(setUpFor(v, env.gravity), env));
    assert.ok(Math.abs(x - saved) <= 0.2 * saved + 2e-4, `${env.id} ${v.id}: ${(100 * x).toFixed(2)}% against ${(100 * saved).toFixed(2)}% measured`);
  }
});

test('measured: the keys driver is slower and goes off with the steep wing that the recommendation turns down (the electric car on Earth\'s ridge-road)', () => {
  // Measured with tools/drive.ts on 2026-12-08: as built, 361.5 s with no reset, and 361.3 to 361.6 s at skills a
  // ten-thousandth to four either side of 0.85; with the wing steep, 911.2 s and 22 resets. Since a wheel meets the
  // ground where its line does (2026-12-10, v8), at those nine skills: as built the same; steep, slower in all nine
  // and off the road in all nine, 369.2 to 898.6 s (median 397.9) with 1 to 22 resets (median 2), and at 0.85 370.2 s
  // with one; the same nine before v8, 366.0 to 995.8 s (median 720.4) with 0 to 27 (median 17). Since the verges hold
  // a car by their loose stuff and not by its speed (2026-12-14), at 0.85: as built 361.5 s, never 0.7 m past the
  // road's edge; steep 365.6 s, 5.3 m off the road and more than a metre off it for 5.3 s, and back on it with no
  // reset. The game's keys driver does not use a wing's grip: the steep wing is driven against the car with the
  // recommended setup and no wing.
  const st = generateStage(COURSES.find(d => d.id === 'ridge-road')!, EARTH.land), r = recommendedFor(ELECTRIC, EARTH, 'tarmac');
  const run = (v: Vehicle): { time: number; off: number } => {
    const race = createRace(st, v, EARTH, { aids: true, auto: true }), driver = keysDriver(0.85);
    let off = 0;      // how far past the road's edge it has been, m
    for (let t = 0; race.phase !== 'done' && t < 150000; t++) {
      raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP); race.events.length = 0;
      const i = Math.min(st.n - 1, Math.max(0, Math.round(race.car.s / DS)));
      off = Math.max(off, Math.abs(race.car.d) - st.hw[i]!);
    }
    assert.ok(race.result, 'it finishes');
    return { time: race.result.time, off };
  };
  const got = run(withTune(ELECTRIC, r.tune)), steep = run(withWing(ELECTRIC, 1));
  assert.notEqual(r.wing, 1, 'the wing is never recommended steep');
  assert.ok(Math.abs(got.time - 361.5) < 0.5 && got.off < 1, `as built: ${got.time} s, ${got.off} m off`);
  assert.ok(steep.time > got.time && steep.off > 3, `steep: ${steep.time} s, ${steep.off} m off`);
});
