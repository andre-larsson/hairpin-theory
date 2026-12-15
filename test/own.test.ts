// What the driver makes: a world with a gravity and an air of the driver's own (environment.ts: ownWorld), a stage of
// the driver's own (src/game/own.ts) and a car of the driver's own build (vehicle.ts: withBuild); and the choice that
// names them (src/game/choice.ts). With nothing changed each is the thing itself; changed, each does what it says, and
// the autopilot drives it at the ends of its ranges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARS_AIR, airOf } from '../src/audio/air.ts';
import { CHOICE_KEYS, FIRST_CHOICE, aboutRun, buildRows, celsius, choiceOf, paramsOf, planetRows, planetWhy, resolve, rowsOf, sameChoice, stepRow, trackRows, type Choice } from '../src/game/choice.ts';
import { dayStage } from '../src/game/daily.ts';
import { FIRST_TRACK, TRACK_KM, TRACK_LAYOUTS, TRACK_STEPS, TRACK_STEP_KEYS, ownStage, trackOf, type Track } from '../src/game/own.ts';
import { createRace } from '../src/game/race.ts';
import { RALLIES } from '../src/game/rally.ts';
import { dustOf } from '../src/render/dust.ts';
import { PLACES, placeOf } from '../src/render/light.ts';
import { EARTH, MARS, MOON, DOME_TEMPERATURE, OWN_AIR_MOST, OWN_GRAVITY, OWN_TEMPERATURE, TITAN, WORLDS, inConditions, notOffered, ownWorld, underDome } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { engineRuns, type Car, type Input, type Options } from '../src/sim/physics.ts';
import { BARE_EARTH_LAND } from '../src/sim/land.ts';
import { DOME_STAGES, STAGES, buildStage, otherWay } from '../src/sim/stage.ts';
import { BUILD_KEYS, BUILD_RANGE, CLASSIC, ELECTRIC, KIT_BUILT, RALLY_CAR, STANDARD, VEHICLES, limitSpeed, setUpFor, withBuild, withKit, type Build, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { makePad, padCar, padVehicle, step } from './pad.ts';
import { autopilot, runRace } from './support.ts';

const NOTHING: Input = { steer: 0, throttle: 0, brake: 0, analog: true };
const RAW: Options = { aids: false, auto: false }, H = 1 / 240, PAD = makePad('gravel');
const build = (b: Partial<Build>): Build => ({ ...STANDARD, ...b });
const q = (address: string): Choice => choiceOf(new URLSearchParams(address));

test('an Earth with no air is bare: nothing grows, on any surface; with any air, or under a dome, it does', () => {
  const bare = ownWorld(EARTH, 9.81, 0);
  assert.equal(bare.land, BARE_EARTH_LAND); assert.equal(bare.land.plants, false); assert.equal(bare.land.snow, true);
  assert.equal(ownWorld(EARTH, 9.81, 0.3).land, EARTH.land, 'thin air');
  assert.equal(ownWorld(EARTH, 5, 0).land, BARE_EARTH_LAND, 'another gravity');
  assert.equal(ownWorld(MARS, 3.71, 0).land, MARS.land);
  for (const def of STAGES) {
    const st = generateStage(def, bare.land), earth = generateStage(def, EARTH.land);
    assert.equal(st.inst.spruce.count + st.inst.birch.count, 0, def.id); assert.ok(earth.inst.spruce.count > 1000, def.id);
    assert.ok(st.inst.rock.count > 0 && st.inst.fern.count > 0 && st.inst.tuft.count > 0, 'boulders and stones');
    assert.ok(st.obst.list.length < earth.obst.list.length, 'fewer to hit');
    assert.equal(st.def.surface, def.surface); assert.equal(st.def.label, def.label);
  }
  // under a dome the floor is planted, and the air is the dome's
  const dome = generateStage(DOME_STAGES[0]!, underDome(bare).land);
  assert.equal(dome.land.plants, true); assert.deepEqual(dome.inst.fern.data, generateStage(DOME_STAGES[0]!, EARTH.land).inst.fern.data, 'as under any dome');
  const r = resolve({ ...FIRST_CHOICE, air: 0, car: 'electric' });
  assert.equal(r.world.land, BARE_EARTH_LAND); assert.equal(r.onLand.label, r.def.label);
});

test('a world of the driver\'s own: the world itself with its own numbers; its gas with its oxygen in proportion; no air stays none', () => {
  for (const w of WORLDS) assert.equal(ownWorld(w, w.gravity, w.airDensity), w, w.id);
  const e = ownWorld(EARTH, 4.9, 2.4);
  assert.equal(e.id, 'earth-g4.9-a2.4'); assert.equal(e.gravity, 4.9); assert.equal(e.airDensity, 2.4);
  assert.ok(Math.abs(e.oxygen - 2 * EARTH.oxygen) < 1e-15); assert.equal(e.land, EARTH.land); assert.equal(e.temperature, EARTH.temperature); assert.equal(e.name, 'Earth');
  assert.equal(ownWorld(EARTH, 9.81, 0).id, 'earth-a0'); assert.equal(ownWorld(EARTH, 9.81, 0).oxygen, 0);
  assert.equal(ownWorld(MARS, 20, MARS.airDensity).id, 'mars-g20');
  // the Moon has no gas to make thicker
  assert.equal(ownWorld(MOON, MOON.gravity, 3), MOON); assert.equal(ownWorld(MOON, 5, 3).airDensity, 0); assert.equal(ownWorld(MOON, 5, 3).id, 'moon-g5');
  assert.throws(() => ownWorld(EARTH, 0, 1.2), RangeError); assert.throws(() => ownWorld(EARTH, 5, -1), RangeError);
  // under a dome, the dome's air under the world's own gravity
  const d = underDome(ownWorld(MARS, 20, 0.08));
  assert.equal(d.gravity, 20); assert.equal(d.airDensity, EARTH.airDensity); assert.equal(d.id, 'mars-g20-a0.08-dome');
  // an engine breathes air twice as thick as well as Earth's, and does not run in a tenth of it
  assert.ok(engineRuns(RALLY_CAR, ownWorld(EARTH, 9.81, 2.4))); assert.ok(!engineRuns(RALLY_CAR, ownWorld(EARTH, 9.81, 0.12)));
  // no weather there, but its hours
  assert.equal(notOffered(e, 'gravel', false, 'rain', 'day'), 'A world of your own has clear weather.');
  assert.equal(notOffered(e, 'gravel', false, 'clear', 'day'), ''); assert.equal(notOffered(e, 'gravel', false, 'clear', 'night'), '');
  assert.equal(inConditions(e, { weather: 'clear', hour: 'night' }).id, 'earth-g4.9-a2.4-night');
});

test('a world of the driver\'s own may have its own temperature by day: its hours keep their share of it, and a dome its 20 °C', () => {
  for (const w of WORLDS) assert.equal(ownWorld(w, w.gravity, w.airDensity, w.temperature), w, w.id);
  const cold = ownWorld(EARTH, 9.81, 1.2, 250);
  assert.equal(cold.id, 'earth-t250'); assert.equal(cold.temperature, 250); assert.equal(cold.gravity, 9.81); assert.equal(cold.oxygen, EARTH.oxygen); assert.equal(cold.land, EARTH.land);
  assert.ok(Math.abs(cold.hours!.night - 250 * 278 / 288) < 1e-9 && Math.abs(cold.hours!.low - 250 * 283 / 288) < 1e-9);
  assert.equal(ownWorld(EARTH, 4.9, 2.4, 251.26).id, 'earth-g4.9-a2.4-t251.3'); assert.equal(ownWorld(MOON, 1.62, 5, 100).id, 'moon-t100');
  assert.equal(ownWorld(EARTH, 5, 1.2).hours, EARTH.hours, 'with the world\'s own temperature, its own hours');
  assert.equal(ownWorld(TITAN, 1.35, 5.4, 200).hours!.night, 200);
  assert.throws(() => ownWorld(EARTH, 9.81, 1.2, 0), RangeError);
  const night = inConditions(cold, { weather: 'clear', hour: 'night' });
  assert.equal(night.id, 'earth-t250-night'); assert.equal(night.temperature, cold.hours!.night);
  assert.match(notOffered(cold, 'gravel', false, 'fog', 'day'), /world of your own/);
  // a dome keeps its air at 20 °C; on Earth as it is, and with another gravity only, a dome holds the air that is there
  const dome = underDome(cold);
  assert.equal(dome.id, 'earth-t250-dome'); assert.equal(dome.temperature, DOME_TEMPERATURE); assert.equal(dome.airDensity, EARTH.airDensity);
  assert.equal(underDome(EARTH), EARTH); assert.equal(underDome(ownWorld(EARTH, 5, 1.2)).temperature, 288);
  assert.equal(underDome(ownWorld(MARS, 3.71, 0.02, 150)).temperature, DOME_TEMPERATURE);
  // what goes by the world finds it
  assert.equal(placeOf(cold), PLACES.earth); assert.equal(dustOf(generateStage(STAGES[0]!), cold).rho, dustOf(generateStage(STAGES[0]!), EARTH).rho);
  // the address and the choice: in K, within its range, kept apart in the best times; 0 is the world's own
  const c = choiceOf(new URLSearchParams('temperature=250&car=electric')), r = resolve(c);
  assert.equal(c.temperature, 250); assert.equal(r.world.id, 'earth-t250'); assert.equal(r.env.temperature, 250); assert.match(r.key, /\/earth-t250\//);
  assert.deepEqual(paramsOf(c), [['car', 'electric'], ['temperature', '250']]); assert.deepEqual(paramsOf(FIRST_CHOICE), []);
  assert.equal(choiceOf(new URLSearchParams('temperature=5')).temperature, OWN_TEMPERATURE[0]); assert.equal(choiceOf(new URLSearchParams('temperature=999')).temperature, OWN_TEMPERATURE[1]);
  for (const bad of ['temperature=0', 'temperature=-40', 'temperature=x', 'temperature']) assert.equal(choiceOf(new URLSearchParams(bad)).temperature, 0, bad);
  assert.equal(resolve(choiceOf(new URLSearchParams('temperature=250&hour=night'))).env.id, 'earth-t250-night');
  assert.equal(resolve(choiceOf(new URLSearchParams('temperature=250&weather=rain&hour=low'))).env.id, 'earth-t250-low', 'no weather there, but the hour');
  assert.equal(resolve(choiceOf(new URLSearchParams('world=moon&temperature=120&stage=3'))).env.temperature, DOME_TEMPERATURE, 'under a dome, the dome\'s');
  // the electric car has less power there, and the car with an engine its own
  const st = generateStage(STAGES[0]!);
  assert.ok(buildPace(st, r.vehicle, r.env).refTime > buildPace(st, r.vehicle, EARTH).refTime);
  const gas = resolve(choiceOf(new URLSearchParams('temperature=250')));
  assert.equal(buildPace(st, gas.vehicle, gas.env).refTime, buildPace(st, gas.vehicle, EARTH).refTime);
  // the menu's planet row: changed, and as it is again
  const row = rowsOf(c).find(x => x.label === 'planet')!;
  assert.equal(row.items.find(i => i.current)!.name, 'Own'); assert.equal(row.items[0]!.choice.temperature, 0);
});

test('what goes by the world finds a world of the driver\'s own: its gas, its dust and its light, which goes by its air', () => {
  assert.equal(airOf(ownWorld(MARS, 20, 0.08)).gas, MARS_AIR); assert.equal(airOf(ownWorld(MARS, 20, 0.08)).density, 0.08);
  assert.equal(airOf(ownWorld(EARTH, 9.81, 0)).gas, null);
  assert.equal(dustOf(generateStage(STAGES[0]!, MOON.land), ownWorld(MOON, 5, 0)).rho, 3100, 'the Moon\'s regolith');
  assert.equal(dustOf(generateStage(STAGES[1]!, MARS.land), ownWorld(MARS, 5, 0.01)).rho, 1560, 'Mars\'s frost');
  // the light: the world's own as it is; no air, a black sky and no clouds; else the optical depth by the air over a
  // square metre (the density over the gravity), and the extinction at the ground (τ/H) by the density alone
  for (const w of WORLDS) assert.equal(placeOf(w), PLACES[w.id], w.id);
  assert.equal(placeOf(underDome(MOON)), PLACES.moon);
  const earth = PLACES.earth!, air = earth.air!;
  const bare = placeOf(ownWorld(EARTH, 9.81, 0));
  assert.equal(bare.air, null); assert.equal(bare.clouds, false); assert.equal(bare.au, 1);
  for (const [g, rho] of [[4.905, 1.2], [9.81, 2.4], [19.62, 0.6], [25, 4.8]] as const) {
    const p = placeOf(ownWorld(EARTH, g, rho)), a = p.air!, more = rho / 1.2 * 9.81 / g;
    for (let c = 0; c < 3; c++) {
      assert.ok(Math.abs(a.tau[c]! / air.tau[c]! - more) < 1e-12, `${g} ${rho}`);
      assert.ok(Math.abs(a.tau[c]! / a.height / (air.tau[c]! / air.height) - rho / 1.2) < 1e-12, `${g} ${rho}: the extinction at the ground`);
    }
    assert.deepEqual(a.albedo, air.albedo); assert.equal(p.clouds, true);
  }
  assert.equal(placeOf(ownWorld(TITAN, 5, TITAN.airDensity)).air!.tau[1], PLACES.titan!.air!.tau[1]! * TITAN.gravity / 5);
  assert.equal(placeOf(ownWorld(MOON, 5, 0)), PLACES.moon, 'the Moon has no air to change');
});

test('a stage of the driver\'s own: the same numbers give the same course, each number another; the middle steps are north-cut\'s', () => {
  const first = ownStage(FIRST_TRACK), north = STAGES[0]!;
  assert.deepEqual(ownStage(FIRST_TRACK), first);
  assert.equal(first.id, 'own-gravel-5-1-0.0.0.0.0.0.0'); assert.equal(first.name, 'OWN STAGE'); assert.equal(first.label, 'GRAVEL'); assert.equal(first.km, 5);
  for (const k of ['hw', 'relief', 'A1', 'L1', 'A2', 'L2', 'climb', 'straight', 'trees', 'birch', 'rocks'] as const) assert.equal(first[k], north[k], k);
  assert.deepEqual(first.sev, north.sev); assert.equal(first.crests, 3); assert.equal(first.road, undefined);
  assert.ok(!first.dome && !first.valley && !first.patches && !first.form && !first.reverse);
  // every number is in the id, and changes the course
  const ids = new Set([first.id]);
  const other = (t: Partial<Track>): void => { const d = ownStage({ ...FIRST_TRACK, ...t }); assert.ok(!ids.has(d.id), d.id); ids.add(d.id); assert.notDeepEqual({ ...d, id: '' }, { ...first, id: '' }, d.id); };
  other({ surface: 'tarmac' }); other({ surface: 'snow' }); other({ km: 7.3 }); other({ layout: 2 });
  for (const k of TRACK_STEP_KEYS) for (let v = TRACK_STEPS[k][0]; v <= TRACK_STEPS[k][1]; v++) if (v) other({ [k]: v });
  // more in the road goes with the length; drops only where there are hills
  assert.deepEqual(ownStage({ ...FIRST_TRACK, extras: 2, km: 5.6 }).road, { dips: 4, bumps: 3, narrows: 2, bridges: 3, junctions: 3, drops: 0, cuts: 0.35 });
  assert.equal(ownStage({ ...FIRST_TRACK, extras: 2, km: 11.2, hills: 1 }).road!.drops, 10); assert.equal(ownStage({ ...FIRST_TRACK, extras: 2, km: 11.2 }).road!.dips, 8);
  assert.equal(ownStage({ ...FIRST_TRACK, crests: 1, km: 12 }).crests, 12); assert.equal(ownStage({ ...FIRST_TRACK, crests: -1 }).crests, 0);
  // numbers out of their ranges are taken into them
  assert.deepEqual(trackOf({ surface: 'snow', km: 99, layout: 0, corners: 9, width: -9, hills: 0.4, crests: NaN, extras: -1, trees: 7, villages: 3 }),
    { surface: 'snow', km: TRACK_KM[1], layout: 1, corners: 2, width: -1, hills: 0, crests: 0, extras: 0, trees: 2, villages: 1 });
  assert.equal(trackOf({ ...FIRST_TRACK, km: 0.2 }).km, TRACK_KM[0]); assert.equal(trackOf({ ...FIRST_TRACK, km: 7.26 }).km, 7.3); assert.equal(trackOf({ ...FIRST_TRACK, layout: 1e9 }).layout, TRACK_LAYOUTS);
  assert.notEqual(first.seed, dayStage('2026-12-08').seed);
});

test('the roads of own stages are built to their length at the ends of every step, the other way and on every world\'s land', () => {
  const ends: Partial<Track>[] = [{}, { km: TRACK_KM[0] }, { km: TRACK_KM[1] }, { corners: 2, width: -1, hills: 1, crests: 1, extras: 2 }, { corners: -2, width: 1, hills: -1, crests: -1, trees: 2 }];
  for (const k of TRACK_STEP_KEYS) for (const v of TRACK_STEPS[k]) if (v) ends.push({ [k]: v });
  ends.forEach((t, i) => {
    for (const layout of [1, 2, 3 + i]) {
      const def = ownStage({ ...FIRST_TRACK, ...t, layout, surface: (['gravel', 'tarmac', 'snow'] as const)[(i + layout) % 3]! }), st = buildStage(def);
      assert.ok(Math.abs(st.finishS - st.startS - def.km * 1000) < 1, def.id);
      if (layout === 1) assert.equal(buildStage(otherWay(def)).finishS - buildStage(otherWay(def)).startS, st.finishS - st.startS, def.id);
    }
  });
  const much = ownStage({ ...FIRST_TRACK, extras: 2, hills: 1, km: 8 }), parts = buildStage(much).parts!;
  assert.ok(parts.dips.length > 0 && parts.bumps.length > 0 && parts.bridges.length > 0 && parts.drops.length > 0 && parts.side.length > 0);
  for (const w of WORLDS) assert.ok(generateStage(much, w.land).grid, w.id);
});

test('the autopilot drives own stages as it drives the courses: the first, and the ends of the steps, on Earth and the Moon', () => {
  const runs: [Partial<Track>, typeof EARTH, Vehicle][] = [
    [{}, EARTH, RALLY_CAR],
    [{ surface: 'snow', corners: -2, width: 1, hills: -1, crests: -1, trees: 2 }, EARTH, CLASSIC],
    [{ surface: 'tarmac', corners: 2, width: -1, hills: 1, crests: 1, extras: 2 }, MOON, setUpFor(ELECTRIC, MOON.gravity)],
  ];
  for (const [t, env, v] of runs) {
    const def = ownStage({ ...FIRST_TRACK, ...t }), race = createRace(generateStage(def, env.land), v, env, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9), 400000);
    assert.ok(race.result, def.id); assert.equal(resets, 0, def.id);
    const k = race.result!.time / race.pace.refTime;
    assert.ok(k > 1.08 && k < 1.2, `${def.id} on ${env.id}: ${k.toFixed(3)} times the pace`);
  }
});

/** The car standing on the pad after 2 s, held as at the start line. */
function rested(v: Vehicle): Car {
  const c = padCar(PAD, padVehicle(v, 'gravel'), EARTH);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, NOTHING, RAW, H);
  return c;
}

test('a car of the driver\'s own build: standard is the car itself; the mass, the power and the grip each scale what they say', () => {
  for (const v of VEHICLES) {
    assert.equal(withBuild(v, STANDARD), v);
    // the mass: the body and what is sized for the weight; the engine and the tyres' grip stay
    const m = withBuild(v, build({ mass: 1.6 })), su = m.setups.gravel, was = v.setups.gravel;
    assert.equal(m.mass, v.mass * 1.6); assert.deepEqual(m.I, v.I.map(i => i * 1.6));
    assert.equal(su.kf, was.kf * 1.6); assert.equal(su.arbR, was.arbR * 1.6); assert.equal(su.cgH, was.cgH); assert.equal(su.bump, was.bump);
    assert.ok(Math.abs(su.cb / Math.sqrt(su.kf * m.mass) - was.cb / Math.sqrt(was.kf * v.mass)) < 1e-12, 'the dampers\' share of critical');
    assert.equal(m.brakeF, v.brakeF * 1.6); assert.equal(m.handbrake, v.handbrake * 1.6); assert.equal(m.diffRMax, v.diffRMax * 1.6);
    assert.equal(m.tyres.tarmac.load, v.tyres.tarmac.load * 1.6); assert.deepEqual(m.tyres.tarmac.grip, v.tyres.tarmac.grip);
    assert.equal(m.pacePower, v.pacePower); assert.equal(m.paceTop, v.paceTop); assert.equal(m.bumpStop, v.bumpStop);
    // the power: the torque or the motors, and the pace's; its top speed by the cube root, within what the gearing reaches
    const p = withBuild(v, build({ power: 2 })), less = withBuild(v, build({ power: 0.5 }));
    assert.equal(p.pacePower, v.pacePower * 2); assert.equal(p.mass, v.mass);
    assert.ok(p.paceTop >= v.paceTop && p.paceTop <= v.paceTop * Math.cbrt(2) && p.paceTop <= Math.max(v.paceTop, 0.97 * limitSpeed(v)), v.id);
    assert.equal(less.paceTop, v.paceTop * Math.cbrt(0.5));
    if (v.powertrain === 'combustion' && p.powertrain === 'combustion') { assert.deepEqual(p.torque, v.torque.map(([rpm, nm]) => [rpm, nm * 2])); assert.equal(p.final, v.final); }
    if (v.powertrain === 'electric' && p.powertrain === 'electric') { assert.equal(p.rear!.torque, v.rear!.torque * 2); assert.equal(p.front!.power, v.front!.power * 2); assert.equal(p.rear!.regenTorque, v.rear!.regenTorque); }
    // the grip: every ground's, and the pace's
    const g = withBuild(v, build({ grip: 1.3 }));
    for (const s of ['gravel', 'snow', 'tarmac'] as const) { assert.equal(g.tyres[s].pace, v.tyres[s].pace * 1.3); g.tyres[s].grip.forEach((z, i) => assert.equal(z!.mu, v.tyres[s].grip[i]!.mu * 1.3)); assert.equal(g.tyres[s].load, v.tyres[s].load); }
    assert.equal(g.tyres.gravel.grip[0].kp, v.tyres.gravel.grip[0].kp);
    // it is set up for another gravity as the car itself is
    assert.ok(Math.abs(setUpFor(m, MOON.gravity).setups.gravel.kf / (setUpFor(v, MOON.gravity).setups.gravel.kf * 1.6) - 1) < 1e-12);
  }
  assert.ok(Math.abs(limitSpeed(RALLY_CAR) - 7400 / (0.92 * 4.3) * Math.PI / 30 * 0.31) < 1e-9); assert.ok(Math.abs(limitSpeed(ELECTRIC) - 16000 / 9 * Math.PI / 30 * 0.31) < 1e-9);
});

test('a heavier or a lighter car rests at the same height; the pace is quicker with more grip and more power, slower with more mass', () => {
  for (const v of [RALLY_CAR, ELECTRIC]) {
    const y0 = rested(v).pos[1];
    for (const mass of BUILD_RANGE.mass) assert.ok(Math.abs(rested(withBuild(v, build({ mass }))).pos[1] - y0) < 1e-4, `${v.id} mass ${mass}`);
  }
  const st = generateStage(STAGES[0]!), time = (b: Partial<Build>): number => buildPace(st, withBuild(RALLY_CAR, build(b)), EARTH).refTime, t0 = time({});
  assert.ok(time({ grip: 1.3 }) < 0.92 * t0 && time({ grip: 0.7 }) > 1.1 * t0);
  assert.ok(time({ power: 2 }) < t0 && time({ power: 0.5 }) > t0); assert.ok(time({ mass: 1.6 }) > t0 && time({ mass: 0.6 }) < t0);
  // more power for as much more mass is the same pace, but for the top speed
  assert.ok(Math.abs(time({ power: 1.6, mass: 1.6 }) / t0 - 1) < 0.01);
});

test('each of the build\'s numbers changes how the car drives: a short run on the pad', () => {
  const run = (v: Vehicle): number[] => {
    const c = padCar(PAD, padVehicle(v, 'gravel'), EARTH);
    for (let i = 0; i < 3.5 / H; i++) step(c, i < 2 / H ? { steer: 0.1, throttle: 1, brake: 0, analog: true } : { steer: 0.5, throttle: 0, brake: 0.7, analog: true }, RAW, H);
    return [...c.pos, ...c.vel, ...c.w];
  };
  for (const v of [RALLY_CAR, ELECTRIC]) {
    const base = run(v);
    for (const k of BUILD_KEYS) for (const x of [0.85, 1.2]) assert.ok(run(withBuild(v, build({ [k]: x }))).some((y, i) => Math.abs(y - base[i]!) > 1e-3), `${v.id}: ${k} ${x}`);
  }
});

test('the autopilot drives a course at each end of each of the build\'s numbers, and under the most gravity in the thickest air', () => {
  const st = generateStage(DOME_STAGES[0]!);
  for (const k of BUILD_KEYS) for (const x of BUILD_RANGE[k]) {
    const race = createRace(st, withBuild(RALLY_CAR, build({ [k]: x })), EARTH, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9));
    assert.ok(race.result, `${k} ${x}: it finishes`); assert.equal(resets, 0, `${k} ${x}`);
    const ratio = race.result!.time / race.pace.refTime;
    assert.ok(ratio > 1.05 && ratio < 1.25, `${k} ${x}: ${ratio.toFixed(3)} times the pace`);
  }
  const world = ownWorld(EARTH, OWN_GRAVITY[1], EARTH.airDensity * OWN_AIR_MOST);
  const race = createRace(generateStage(STAGES[0]!), setUpFor(RALLY_CAR, world.gravity), world, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9));
  assert.ok(race.result); assert.equal(resets, 0); assert.equal(race.car.damage, 0);
  assert.ok(race.result!.time / race.pace.refTime > 1.05 && race.result!.time / race.pace.refTime < 1.25);
});

test('the choice: the address names a stage, a world and a build of the driver\'s own, each in the best time\'s key; as they are, nothing changes', () => {
  assert.equal(resolve(FIRST_CHOICE).key, 'north-cut/earth/rally-car/own'); assert.deepEqual(paramsOf(FIRST_CHOICE), []);
  // a stage
  const t = q('track=snow&km=7.26&layout=42&corners=2&width=-1&hills=1&crests=-1&extras=2&trees=1&villages=1');
  assert.equal(resolve(t).def.id, 'own-snow-7.3-42-2.-1.1.-1.2.1.1'); assert.equal(resolve(t).key, 'own-snow-7.3-42-2.-1.1.-1.2.1.1/earth/rally-car/own');
  assert.deepEqual(paramsOf(t), [['track', 'snow'], ['km', '7.3'], ['layout', '42'], ['corners', '2'], ['width', '-1'], ['hills', '1'], ['crests', '-1'], ['extras', '2'], ['trees', '1'], ['villages', '1']]);
  assert.deepEqual(paramsOf(q('track=gravel')), [['track', 'gravel']]); assert.equal(resolve(q('track=gravel')).def.id, ownStage(FIRST_TRACK).id);
  assert.equal(q('track=mud&km=9').track, ''); assert.equal(q('track=mud&km=9').km, FIRST_TRACK.km, 'with no track, its numbers are the first');
  assert.equal(q('track=tarmac&km=x&layout=-4&corners=7').km, 5); assert.equal(q('track=tarmac&km=x&layout=-4&corners=7').layout, 1); assert.equal(q('track=tarmac&corners=7').corners, 2);
  assert.equal(resolve({ ...t, reverse: true }).def.id, 'own-snow-7.3-42-2.-1.1.-1.2.1.1-reverse');
  assert.equal(resolve({ ...t, world: 'moon' }).onLand.label, 'REGOLITH');
  // it runs in place of a course, a day's stage and a landform's, but not in a rally
  assert.equal(resolve({ ...t, day: '2026-12-08', world: 'moon', land: 'crater-rim', stage: 2 }).def.id, resolve({ ...t, world: 'moon' }).def.id);
  assert.equal(resolve({ ...t, rally: RALLIES[0]!.id }).def.id, 'north-cut');
  assert.equal(aboutRun(resolve({ ...t, day: '2026-12-08' })), 'OWN STAGE · 7.3 km of snow', 'it is not called the stage of the day');
  // a world
  const w = q('world=mars&gravity=4.2&air=2'), r = resolve(w);
  assert.equal(r.home, MARS); assert.equal(r.world.gravity, 4.2); assert.equal(r.world.airDensity, 2 * MARS.airDensity); assert.equal(r.env, r.world);
  assert.equal(r.key, 'north-cut/mars-g4.2-a0.04/electric/own'); assert.deepEqual(paramsOf(w), [['world', 'mars'], ['gravity', '4.2'], ['air', '2']]);
  assert.equal(r.vehicle.setupGravity, 4.2, 'the car is set up for it');
  assert.equal(resolve(q('gravity=4.2&setup=earth')).vehicle.setupGravity, 9.81);
  assert.equal(q('gravity=0.2').gravity, OWN_GRAVITY[0]); assert.equal(q('gravity=99').gravity, OWN_GRAVITY[1]); assert.equal(q('gravity=x').gravity, 0); assert.equal(q('gravity=-3').gravity, 0);
  assert.equal(q('air=99').air, OWN_AIR_MOST); assert.equal(q('air=-1').air, 0); assert.equal(q('air=x').air, 1); assert.equal(q('air').air, 1);
  assert.equal(resolve(q('gravity=9.81')).world, EARTH, 'the world\'s own gravity is the world'); assert.equal(resolve(q('world=moon&air=3')).world, MOON);
  // Earth with no air: only the electric car runs, and there is no weather; under a dome, Earth's air and every car
  const bare = resolve(q('air=0&weather=rain'));
  assert.deepEqual([...bare.refused.keys()], ['rally-car', 'classic', 'front']); assert.equal(bare.base, ELECTRIC); assert.equal(bare.conditions.weather, 'clear'); assert.ok(bare.unoffered);
  assert.ok([...bare.refused.values()][0]!.includes('the air here'));
  const dome = resolve(q('air=0&gravity=20&stage=3'));
  assert.equal(dome.refused.size, 0); assert.equal(dome.env.airDensity, EARTH.airDensity); assert.equal(dome.env.gravity, 20); assert.equal(dome.key, 'crater-ring/earth-g20-a0-dome/rally-car/own');
  // a build: the car's key, and the rivals drive it
  const b = q('car=classic&mass=1.2&power=1.5&grip=0.85'), rb = resolve(b);
  assert.equal(rb.key, 'north-cut/earth/classic+mass120+power150+grip85/own'); assert.deepEqual(paramsOf(b), [['car', 'classic'], ['mass', '1.2'], ['power', '1.5'], ['grip', '0.85']]);
  assert.deepEqual(rb.vehicle, withKit(withBuild(CLASSIC, { mass: 1.2, power: 1.5, grip: 0.85 }), KIT_BUILT)); assert.deepEqual(rb.rivalCar, rb.vehicle); assert.equal(rb.base, CLASSIC);
  assert.notDeepEqual(resolve({ ...b, springs: 1 }).vehicle, rb.vehicle); assert.deepEqual(resolve({ ...b, springs: 1 }).rivalCar, rb.vehicle);
  assert.equal(resolve({ ...b, springs: 1, wing: 0.5 }).key, 'north-cut/earth/classic+springs1+mass120+power150+grip85/own');
  assert.deepEqual([q('mass=9').mass, q('mass=0.1').mass, q('power=x').power, q('grip=0').grip, q('grip=1.234').grip], [BUILD_RANGE.mass[1], BUILD_RANGE.mass[0], 1, BUILD_RANGE.grip[0], 1.23]);
  // every one of them goes to its address and back, in the choice's keys
  for (const c of [t, w, b, q('track=tarmac&gravity=25&air=4&mass=0.6&power=2&grip=1.3&world=titan&car=electric&reverse')]) {
    const p = paramsOf(c);
    assert.ok(sameChoice(choiceOf(new URLSearchParams(p)), c)); assert.ok(p.every(([k]) => (CHOICE_KEYS as readonly string[]).includes(k)));
  }
});

test('the menu: a row for the track, the planet and the build, each as it is or the driver\'s own; and the rows of their screens', () => {
  const row = (c: Choice, l: string) => rowsOf(c).find(x => x.label === l)!, at = (c: Choice, l: string) => row(c, l).items.map(i => [i.name, i.current]);
  assert.deepEqual(at(FIRST_CHOICE, 'track'), [['Course', true], ['Own', false]]);
  assert.deepEqual(at(FIRST_CHOICE, 'planet'), [['As it is', true], ['Change', false]]);
  assert.deepEqual(at(FIRST_CHOICE, 'build'), [['Standard', true], ['Change', false]]);
  // the track: Own chooses it on gravel and leaves a rally, a day and a landform; a course, a day or a rally leaves it
  const rally: Choice = { ...FIRST_CHOICE, rally: RALLIES[0]!.id, day: '2026-12-08', land: 'crater-rim' }, own = row(rally, 'track').items[1]!.choice;
  assert.deepEqual([own.track, own.rally, own.day, own.land], ['gravel', '', '', '']);
  assert.deepEqual(at(own, 'track'), [['Course', false], ['Own', true]]);
  assert.ok(row(own, 'stage').items.every(i => !i.current) && row(own, 'dome').items.every(i => !i.current), 'no course is current');
  for (const l of ['stage', 'dome', 'rally']) assert.ok(row(own, l).items.every(i => i.choice.track === ''), l);
  assert.equal(rowsOf(own, '2026-12-09').find(x => x.label === 'stage')!.items.at(-1)!.choice.track, '');
  assert.equal(row(own, 'track').items[0]!.choice.track, '');
  // its numbers are kept while a course is chosen
  const kept = row({ ...own, track: 'snow', km: 8 }, 'track').items[0]!.choice;
  assert.equal(kept.km, 8); assert.equal(row(kept, 'track').items[1]!.choice.km, 8);
  assert.equal(row({ ...own, world: 'moon', land: 'crater-rim' }, 'stage').items.find(i => i.name === 'CRATER RIM')!.current, false);
  // the planet and the build: what runs is current, and the first item is the thing as it is
  const changed: Choice = { ...FIRST_CHOICE, gravity: 5, air: 2, mass: 1.2 };
  assert.deepEqual(at(changed, 'planet'), [['As it is', false], ['Own', true]]); assert.deepEqual(at(changed, 'build'), [['Standard', false], ['Own', true]]);
  assert.equal(resolve(row(changed, 'planet').items[0]!.choice).world, EARTH); assert.equal(row(changed, 'planet').items[0]!.choice.mass, 1.2);
  assert.equal(row(changed, 'build').items[0]!.choice.mass, 1); assert.equal(row(changed, 'build').items[0]!.choice.gravity, 5);
  assert.deepEqual(at({ ...FIRST_CHOICE, world: 'moon', air: 2 }, 'planet'), [['As it is', true], ['Change', false]], 'the Moon\'s air cannot change');
  assert.equal(row(changed, 'world').items.filter(i => i.current).map(i => i.name).join(), 'Earth');
  assert.equal(row(changed, 'world').items[1]!.choice.gravity, 5, 'another world keeps the gravity');
  assert.ok(row(changed, 'weather').items.slice(1).every(i => i.off));
  // the screens' rows
  const tr = trackRows({ ...own, track: 'tarmac', km: 8, layout: 3, corners: -2, trees: 2 });
  assert.deepEqual(tr.map(x => x.label), ['surface', 'length', 'layout', 'corners', 'width', 'hills', 'crests', 'in the road', 'trees', 'villages']);
  assert.deepEqual(tr.map(x => x.items.find(i => i.current)?.name), ['Tarmac', '8 km', '3', 'Fastest', 'Ordinary', 'Rolling', 'Some', 'Nothing more', 'Open land', 'None']);
  assert.equal(tr[0]!.items[2]!.choice.track, 'tarmac'); assert.equal(tr[0]!.items[1]!.choice.track, 'snow'); assert.equal(tr[3]!.items[4]!.choice.corners, 2);
  assert.ok(trackRows({ ...own, km: 7.3, layout: 42 }).slice(1, 3).every(x => x.items.every(i => !i.current)), 'a length or a layout of the address is none of the rows\'');
  for (const x of tr) for (const i of x.items) assert.equal(resolve(i.choice).def.id.startsWith('own-'), true);
  const pl = planetRows(changed);
  assert.deepEqual(pl.map(x => x.label), ['gravity', 'air', 'temperature']);
  assert.deepEqual(pl.map(x => x.items.find(i => i.current)?.name), ['5', '×2', 'As it is']); assert.equal(pl[0]!.items[0]!.choice.gravity, 0);
  assert.ok(pl[2]!.items.slice(1).every(i => i.choice.temperature >= OWN_TEMPERATURE[0] && i.choice.temperature <= OWN_TEMPERATURE[1]) && pl[2]!.items.some(i => i.choice.temperature === OWN_TEMPERATURE[0]) && pl[2]!.items.some(i => i.choice.temperature === OWN_TEMPERATURE[1]));
  assert.equal(planetRows({ ...changed, temperature: 250 })[2]!.items.find(i => i.current)!.name, '\u221223 °C'); assert.equal(celsius(288), '15 °C');
  assert.equal(planetWhy(changed).length, 3); assert.match(planetWhy({ ...changed, temperature: 253, hour: 'night' })[2]!, /Now \u2212\d+ °C at this hour/);
  assert.ok(pl[0]!.items.slice(1).every(i => i.choice.gravity >= OWN_GRAVITY[0] && i.choice.gravity <= OWN_GRAVITY[1]) && pl[1]!.items.every(i => i.choice.air >= 0 && i.choice.air <= OWN_AIR_MOST));
  const moon = planetRows({ ...FIRST_CHOICE, world: 'moon', air: 2 })[1]!;
  assert.deepEqual(moon.items.filter(i => !i.off).map(i => i.name), ['As it is']); assert.ok(moon.items.find(i => !i.off)!.current); assert.equal(stepRow(moon.items, 1), -1);
  const bu = buildRows(changed);
  assert.deepEqual(bu.map(x => x.label), ['mass', 'power', 'tyres\' grip']); assert.deepEqual(bu.map(x => x.items.find(i => i.current)?.name), ['120%', 'Standard', 'Standard']);
  for (const [n, k] of BUILD_KEYS.entries()) assert.ok(bu[n]!.items.every(i => i.choice[k] >= BUILD_RANGE[k][0] && i.choice[k] <= BUILD_RANGE[k][1]) && bu[n]!.items.some(i => i.choice[k] === BUILD_RANGE[k][0]) && bu[n]!.items.some(i => i.choice[k] === BUILD_RANGE[k][1]), k);
});
