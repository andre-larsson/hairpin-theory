// A rally as an event (src/game/rally.ts): the damage that a stage leaves stays for the next, a service repairs what
// the driver chooses and counts the lateness past its budget, a spare wheel costs its mass to carry and its time to
// fit, and a set of tyres made for another surface grips the road less by a tenth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, raceStep } from '../src/game/race.ts';
import {
  EVENTS, LATE_PER_MINUTE, RALLIES, SPARE_TIME, courseById, courseOf, createRally, legNow, legOf, legsOf, endStage, fitSpare, rallyTime, rallyVehicle, repairsOf, serve, stagesOf, startLoop, startStage,
} from '../src/game/rally.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, notOffered } from '../src/sim/environment.ts';
import { FIRST_CHOICE, legLine, rallyKeyOf, rallyRuns, resolve, type Choice } from '../src/game/choice.ts';
import { buildPace } from '../src/sim/pace.ts';
import { makeCar } from '../src/sim/physics.ts';
import { DS, ROAD_STAGES, STAGES, sprintable } from '../src/sim/stage.ts';
import { CLASSIC, ELECTRIC, OTHER_SURFACE, SPARE_BEHIND, SPARE_MASS, VEHICLES, withSpares } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, runRace } from './support.ts';

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

test('every rally is made of courses, and the first two rallies\' loops need different tyres', () => {
  for (const def of RALLIES) {
    const surfaces = def.loops.map(l => l.map(leg => courseById(legOf(leg).course)?.surface));
    assert.ok(surfaces.flat().every(Boolean), def.id);
    if (RALLIES.indexOf(def) < 2) assert.notDeepEqual(surfaces[0], surfaces[1], def.id);
    assert.equal(stagesOf(createRally(def, 'gravel')), def.loops.flat().length);
    assert.ok(def.about.length > 20 && def.loops.length === 2 && def.loops.every(l => l.length >= 2), def.id);
  }
  assert.equal(new Set(RALLIES.map(r => r.id)).size, RALLIES.length); assert.equal(RALLIES.length, 4, 'four, where there were eight (since 2026-12-17)');
});

test('a stage that fixes its world, its weather, its hour, its direction or its length is driven so, whatever the choice says; the choice stays the rally\'s', () => {
  for (const def of RALLIES) {
    // a choice that says other things than any stage fixes
    const c: Choice = { ...FIRST_CHOICE, rally: def.id, world: 'mars', weather: 'clear', hour: 'day', car: 'electric', reverse: true, short: true, gravity: 5 };
    const runs = rallyRuns(c, def).flat(), legs = legsOf(def);
    assert.equal(runs.length, legs.length);
    runs.forEach((r, i) => {
      const leg = legs[i]!, what = `${def.id} stage ${i + 1}`, course = courseById(leg.course)!;
      assert.equal(r.choice, c, what);
      assert.equal(r.home.id, leg.world ?? 'mars', what);
      if (leg.world) assert.equal(r.world, r.home, `${what}: a world that a stage names is as it is`);
      // what the stage fixes is offered there: nothing is asked for that the course does not have
      assert.equal(notOffered(r.world, r.def.surface, !!r.def.dome, leg.weather ?? 'clear', leg.hour ?? 'day'), '', what);
      if (leg.weather) assert.equal(r.conditions.weather, leg.weather, what);
      if (leg.hour) assert.equal(r.conditions.hour, leg.hour, what);
      assert.equal(!!r.def.reverse, !!leg.reverse, what); assert.equal(!!r.def.short, !!leg.short, what);
      if (leg.short) assert.ok(sprintable(course), what);
      // a course on a world's land is driven on that world
      if (course.world) assert.equal(leg.world, course.world, what);
      // set up for the gravity of the world it is on
      assert.equal(r.vehicle.setupGravity, r.env.gravity, what);
      assert.ok(!r.refused.has(r.base.id), `${what}: ${r.base.id} runs`);
    });
    // one car, the same on every stage, runs them all; a car that one stage refuses is refused on all
    assert.equal(new Set(runs.map(r => r.base.id)).size, 1, def.id);
    for (const r of runs) assert.deepEqual([...r.refused.keys()].sort(), [...runs[0]!.refused.keys()].sort(), def.id);
    assert.ok(VEHICLES.some(v => !runs[0]!.refused.has(v.id)), def.id);
    // the key of its best time is one, whichever stage is asked, and does not change with what the stages fix
    assert.equal(rallyKeyOf(c), rallyKeyOf({ ...c, stage: 3 })); assert.ok(rallyKeyOf(c).includes(def.id));
    // without a stage named, a rally's choice runs its first stage
    assert.equal(resolve(c).def.id, runs[0]!.def.id);
  }
  // the worlds' rally: five worlds, each on its own road (laid for its gravity) but Earth, and only the cars that need no air
  const tour = rallyRuns({ ...FIRST_CHOICE, rally: 'five-worlds' }, RALLIES.find(r => r.id === 'five-worlds')!).flat();
  assert.deepEqual(tour.map(r => r.home.id), ['earth', 'moon', 'mars', 'titan', 'lhs1140b']);
  assert.ok(tour.slice(1).every(r => r.onLand.laying && courseById(r.def.id.replace(/-sprint$/, ''))?.world === r.home.id), 'each world\'s own road');
  assert.equal(tour[0]!.base.id, 'electric'); assert.deepEqual([...tour[0]!.refused.keys()].sort(), ['classic', 'front', 'rally-car']);
  assert.equal(tour[2]!.conditions.weather, 'dust'); assert.equal(tour[0]!.conditions.weather, 'clear');
  // under the domes every car runs, under each world's gravity
  const glass = rallyRuns({ ...FIRST_CHOICE, rally: 'under-glass' }, RALLIES.find(r => r.id === 'under-glass')!).flat();
  assert.equal(glass[0]!.refused.size, 0); assert.equal(glass[0]!.base.id, 'rally-car');
  assert.deepEqual(glass.map(r => Math.round(r.env.gravity * 100) / 100), glass.map(r => Math.round(r.home.gravity * 100) / 100));
  assert.equal(new Set(glass.map(r => r.env.gravity)).size, 4);
  // a day on Earth: rain and fog on gravel, then a low sun and the night on tarmac, every car
  const day = rallyRuns({ ...FIRST_CHOICE, rally: 'round-the-clock' }, RALLIES.find(r => r.id === 'round-the-clock')!).flat();
  assert.deepEqual(day.map(r => [r.home.id, r.conditions.weather, r.conditions.hour, r.def.surface]), [['earth', 'rain', 'day', 'gravel'], ['earth', 'fog', 'day', 'gravel'], ['earth', 'clear', 'low', 'tarmac'], ['earth', 'clear', 'night', 'tarmac']]);
  assert.equal(day[0]!.refused.size, 0);
  // winter: the snow stage there and back, then two sprints on tarmac, the col's with its ice
  const winter = rallyRuns({ ...FIRST_CHOICE, rally: 'snow-and-ice' }, RALLIES.find(r => r.id === 'snow-and-ice')!).flat();
  assert.deepEqual(winter.map(r => [r.def.surface, !!r.def.reverse, !!r.def.short]), [['snow', false, false], ['snow', true, false], ['tarmac', false, true], ['tarmac', true, true]]);
  assert.ok(winter[2]!.def.patches?.ice, 'the col\'s ice'); assert.equal(winter[0]!.refused.size, 0);
  assert.match(legLine(tour[2]!), /^NANEDI CANYON · 5\.6 km of .* · Mars · dust storm$/); assert.equal(legLine(resolve(FIRST_CHOICE)), 'NORTH CUT · 6.4 km of gravel');
});

test('a rally whose stages changed keeps its best time under its revision, so a time over the old stages is not shown; one that did not change keeps its key', () => {
  const key = (id: string, car = 'electric'): string => rallyKeyOf({ ...FIRST_CHOICE, rally: id, car });
  // as the keys were before 2026-12-17: the rally's id alone
  assert.equal(key('under-glass', 'rally-car'), 'rally:under-glass/moon/rally-car/own');
  for (const id of ['snow-and-ice', 'five-worlds']) assert.match(key(id), new RegExp(`^rally:${id}@2/`), id);
  // the portal tracks, raised on 2026-12-21, when their car became one car through every world
  assert.match(key('world-line'), /^rally:world-line@3\//); assert.match(key('world-hops'), /^rally:world-hops@2\//);
  assert.match(key('round-the-clock', 'rally-car'), /^rally:round-the-clock\//, 'a new rally needs none');
  assert.ok(EVENTS.every(x => !x.revision || x.revision >= 2));
});

test('two stages of a rally on two worlds, driven by the autopilot: the car set up for each, and what the first leaves on it stays for the second', () => {
  const def = RALLIES.find(r => r.id === 'under-glass')!, c: Choice = { ...FIRST_CHOICE, rally: def.id }, r = createRally(def, 'tarmac');
  startLoop(r, 'tarmac', 0);
  const gravities: number[] = [];
  for (let leg = 0; leg < 2; leg++) {
    const run = resolve(c, legNow(r)), race = createRace(generateStage(run.def, run.world.land), rallyVehicle(r, run.vehicle), run.env, { aids: true, auto: true }, run.rivalCar);
    startStage(r, race);
    if (leg === 0) race.car.parts.damper[1] = 0.4; else assert.equal(race.car.parts.damper[1], 0.4);
    gravities.push(race.car.env.gravity);
    const { resets } = runRace(race, autopilot(0.85));
    assert.ok(race.result, `${run.def.id} on ${run.home.name}: it finishes, with ${resets} resets`);
    endStage(r, race);
    assert.equal(r.times[leg]!.name, run.def.name);
  }
  assert.equal(r.phase, 'service'); assert.ok(gravities[0]! < 2 && gravities[1]! > 3, `${gravities}`);
});

test('a loop driven by the autopilot: what the first stage leaves on the car stays for the second, and service repairs what is chosen', () => {
  const r = createRally(RALLIES[0]!, 'gravel');
  startLoop(r, 'gravel', 1);
  assert.equal(r.phase, 'stage');
  let firstCar = null, treads: number[] = [];
  for (let leg = 0; leg < 2; leg++) {
    const def = courseOf(r), v = rallyVehicle(r, CLASSIC), race = createRace(generateStage(def), v, EARTH, { aids: true, auto: true });
    assert.equal(race.car.spec.fitted, 'gravel'); assert.equal(race.car.spec.mass, CLASSIC.mass + SPARE_MASS);
    startStage(r, race);
    if (leg === 0) {
      // the first stage breaks a damper and bends an arm, and empties some of the radiator
      race.car.parts.damper[0] = 0.6; race.car.parts.rearToe[1] = 0.01; race.car.parts.radiator = 0.3; race.car.damage = 0.2;
      firstCar = race.car;
    } else {
      assert.notEqual(race.car, firstCar);
      assert.equal(race.car.parts.damper[0], 0.6); assert.equal(race.car.parts.rearToe[1], 0.01); assert.equal(race.car.damage >= 0.2, true);
      assert.ok(race.car.parts.coolant < 1, 'the coolant it lost is still lost');
      assert.deepEqual(race.car.parts.tread, treads, 'the treads as the first stage wore them');
    }
    const { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, `${def.id}: it finishes, with ${resets} resets`);
    endStage(r, race);
    treads = [...r.carried!.parts.tread];
    assert.ok(treads.every(t => t > 0), `the stage wears every tread: ${treads}`);
  }
  assert.equal(r.phase, 'service'); assert.equal(r.loop, 1); assert.equal(r.times.length, 2);
  assert.equal(rallyTime(r), r.times[0]!.time + r.times[1]!.time);
  const repairs = repairsOf(r.carried!, CLASSIC), ids = repairs.map(x => x.id);
  assert.deepEqual(ids.filter(id => id !== 'gearbox'), ['damper0', 'arm1', 'radiator', 'body']);
  // within the budget: no penalty; the parts not chosen stay broken
  const minutes = serve(r, ['damper0', 'radiator'], CLASSIC);
  assert.equal(minutes, 18); assert.equal(r.late, 0);
  assert.equal(r.carried!.parts.damper[0], 0); assert.equal(r.carried!.parts.coolant, 1); assert.equal(r.carried!.parts.rearToe[1], 0.01);
  assert.equal(r.phase, 'tyres');
  // a new set of tyres for the second loop: tarmac, and no spare
  r.carried!.parts.flat[2] = 1;
  startLoop(r, 'tarmac', 0);
  assert.equal(r.carried!.parts.flat[2], 0, 'a new set has no flat');
  assert.deepEqual(r.carried!.parts.tread, [0, 0, 0, 0], 'and new treads');
  assert.equal(courseOf(r).id, 'switchbacks');
  assert.equal(rallyVehicle(r, CLASSIC).mass, CLASSIC.mass);
});

test('service of the bodywork beats out its dents and its faces with the damage, and leaves the rest', () => {
  const r = createRally(RALLIES[0]!, 'gravel');
  r.phase = 'service';
  const car = makeCar(generateStage(STAGES[0]!), CLASSIC, EARTH);
  car.parts.faces = [0.2, 0.05, 0, 0.1, 0.01]; car.parts.radiator = 0.3;
  car.parts.dents = [{ x: 0, y: 0, z: -2, nx: 0, ny: 0, nz: 1, ax: 0, ay: 1, az: 0, wide: 0.15, share: 0.2 }];
  r.carried = { damage: 0.36, pull: 0, parts: car.parts, charge: car.charge, full: 0, pack: car.packTemp };
  serve(r, ['body'], CLASSIC);
  assert.equal(r.carried.damage, 0); assert.deepEqual(r.carried.parts.faces, [0, 0, 0, 0, 0]); assert.deepEqual(r.carried.parts.dents, []);
  assert.equal(r.carried.parts.radiator, 0.3);
});

test('service: the minutes past the budget are a penalty, a minute or part of one at a time; the battery charges by the charger\'s power', () => {
  const r = createRally({ ...RALLIES[0]!, service: 20 }, 'gravel');
  r.phase = 'service';
  const car = makeCar(generateStage(STAGES[0]!), ELECTRIC, EARTH);
  car.parts.damper = [1, 1, 1, 0]; car.parts.gearbox = 0.5; car.charge = ELECTRIC.battery!.capacity * 0.2;
  r.carried = { damage: 0, pull: 0, parts: car.parts, charge: car.charge, full: ELECTRIC.battery!.capacity, pack: car.packTemp };
  const all = repairsOf(r.carried, ELECTRIC), charge = all.find(x => x.id === 'charge')!;
  assert.equal(charge.minutes, Math.ceil(ELECTRIC.battery!.capacity * (ELECTRIC.battery!.start - 0.2) / 50e3 / 60));
  const minutes = serve(r, all.map(x => x.id), ELECTRIC);
  assert.equal(minutes, 3 * 8 + 20 + charge.minutes);
  assert.equal(r.late, LATE_PER_MINUTE * Math.ceil(minutes - 20));
  assert.equal(r.carried.charge, ELECTRIC.battery!.capacity * ELECTRIC.battery!.start);
});

test('a spare: fitted only with the car standing and a flat, in the place of the worst flat, and the clock runs on', () => {
  const r = createRally(RALLIES[0]!, 'gravel');
  startLoop(r, 'gravel', 2);
  const race = createRace(generateStage(courseOf(r)), rallyVehicle(r, CLASSIC), EARTH, { aids: true, auto: true });
  startStage(r, race);
  assert.equal(fitSpare(r, race), false, 'before GO, with no flat');
  // before GO, a flat the last stage left: the spare goes on, and the time goes on the clock
  race.car.parts.flat[1] = 1;
  assert.equal(fitSpare(r, race), true); assert.equal(race.time, SPARE_TIME); assert.equal(r.spares, 1);
  while (race.phase === 'countdown') raceStep(race, IDLE, STEP);
  assert.ok(race.time >= SPARE_TIME, 'GO keeps it');
  r.spares = 2;
  assert.equal(fitSpare(r, race), false, 'no flat');
  race.car.parts.flat[3] = 1; race.car.parts.tread[3] = 0.5;
  const t = race.time;
  assert.equal(fitSpare(r, race), true);
  assert.equal(race.car.parts.flat[3], 0); assert.equal(race.car.parts.tread[3], 0, 'the spare is new'); assert.equal(r.spares, 1); assert.equal(race.time, t + SPARE_TIME);
  race.car.parts.flat[0] = 1; race.car.vel = [10, 0, 0]; race.car.speed = 10;
  assert.equal(fitSpare(r, race), false, 'moving');
  // two spares weigh 40 kg and sit behind the centre of mass
  const two = withSpares(CLASSIC, 2);
  assert.equal(two.mass, CLASSIC.mass + 2 * SPARE_MASS); assert.equal(two.I[1], CLASSIC.I[1] + 2 * SPARE_MASS * SPARE_BEHIND ** 2); assert.equal(two.I[2], CLASSIC.I[2]);
  assert.equal(withSpares(CLASSIC, 0), CLASSIC);
});

test('tyres made for another surface grip its road less by a tenth, keep their own compound, and the pace knows', () => {
  const tarmac = generateStage(STAGES[2]!), own = makeCar(tarmac, CLASSIC, EARTH), gravel = makeCar(tarmac, { ...CLASSIC, fitted: 'gravel' }, EARTH);
  assert.equal(gravel.tyre.grip[0].mu, own.tyre.grip[0].mu * OTHER_SURFACE);
  assert.deepEqual(gravel.tyre.grip[1], own.tyre.grip[1], 'off the road the ground sets the grip');
  assert.deepEqual(gravel.tyreWindow, CLASSIC.tyreHeat!.window.gravel);
  assert.deepEqual(makeCar(tarmac, { ...CLASSIC, fitted: 'tarmac' }, EARTH).tyre, own.tyre, 'the stage\'s own tyres are the default');
  const a = buildPace(tarmac, CLASSIC, EARTH), b = buildPace(tarmac, { ...CLASSIC, fitted: 'gravel' }, EARTH);
  assert.ok(b.refTime > a.refTime && b.refTime < a.refTime / Math.sqrt(OTHER_SURFACE) * 1.001, `${b.refTime} against ${a.refTime}`);
  const i = a.vref.indexOf(Math.min(...a.vref.slice(Math.round(tarmac.startS / DS) + 100, Math.round(tarmac.finishS / DS))));
  assert.ok(Math.abs(b.vref[i]! / a.vref[i]! - Math.sqrt(OTHER_SURFACE)) < 1e-5, 'the slowest corner, slower by the square root');
  // on switchbacks, which turns to gravel, gravel tyres grip its tarmac less and its gravel fully
  const sw = generateStage(ROAD_STAGES[1]!), onGravel = makeCar(sw, { ...CLASSIC, fitted: 'gravel' }, EARTH), onTarmac = makeCar(sw, CLASSIC, EARTH);
  assert.equal(onGravel.tyre.grip[3]!.mu, CLASSIC.tyres.gravel.grip[0].mu);
  assert.equal(onTarmac.tyre.grip[3]!.mu, CLASSIC.tyres.gravel.grip[0].mu * OTHER_SURFACE);
  assert.equal(onGravel.tyre.grip[0].mu, CLASSIC.tyres.tarmac.grip[0].mu * OTHER_SURFACE);
});

test('a rally as a path: its stages in order with a service between the loops and the finish; what is driven is behind with its time, and one step is where the rally is', async () => {
  const { RALLIES, createRally, rallyPath, legsOf, courseById } = await import('../src/game/rally.ts');
  for (const def of RALLIES) {
    const all = rallyPath(def, null), stages = def.loops.reduce((n, l) => n + l.length, 0);
    // a count: every stage, a service for each loop but the last, and the finish; with no rally under way, all ahead
    assert.equal(all.length, stages + def.loops.length - 1 + 1, def.id);
    assert.deepEqual(all.filter(p => p.kind === 'stage').map(p => p.label.replace(/ SPRINT$/, '')), legsOf(def).map(l => courseById(l.course)!.name));
    assert.ok(all.every(p => p.state === 'next' && p.time === null)); assert.equal(all[all.length - 1]!.kind, 'finish');
    // the services stand after each loop's last stage
    let at = 0;
    def.loops.slice(0, -1).forEach(l => { at += l.length; assert.equal(all[at]!.kind, 'service'); at++; });
    // walked through by hand, as the rally's phases go: at each moment one step is now, those before it done, those after it ahead
    const r = createRally(def, 'gravel'), check = (now: number, what: string): void => {
      const p = rallyPath(def, r);
      assert.deepEqual(p.map(x => x.state), p.map((_, i) => i < now ? 'done' : i === now ? 'now' : 'next'), `${def.id}: ${what}`);
    };
    let step = 0, driven = 0;
    def.loops.forEach((loop, l) => {
      r.phase = 'tyres'; r.loop = l; r.leg = 0; check(step, 'tyres');
      loop.forEach((_, k) => {
        r.phase = 'stage'; r.leg = k; check(step, 'stage');
        r.times.push({ course: '', name: 'DRIVEN ' + driven, time: 100 + driven, penalty: 0, rivals: [] }); driven++; step++;
      });
      if (l + 1 < def.loops.length) { r.phase = 'service'; r.loop = l + 1; r.leg = 0; check(step, 'service'); r.served.push(10); step++; }
    });
    r.phase = 'done'; r.loop = def.loops.length; check(step, 'done');
    // a stage driven has the name it was driven under and its time
    const done = rallyPath(def, r).filter(p => p.kind === 'stage');
    assert.deepEqual(done.map(p => [p.label, p.time]), done.map((_, i) => ['DRIVEN ' + i, 100 + i]));
  }
});
