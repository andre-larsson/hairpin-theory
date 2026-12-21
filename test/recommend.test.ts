// The recommended setup (src/game/recommend.ts): the aero kit and the driver's setup for a car on a world. Held to what
// does not come from its formula: the kit as built everywhere, and a why that says what it does there (nothing with no
// air); every setting one that the menu offers; the same answer for the same car, gravity and air whatever the world
// is called; the basis's numbers written out again from the laws; and what was measured with tools/drive.ts
// (docs/notes/menu-recommend.md): the setup as built on every world, but for stronger motors on Titan and the fan force
// that the air allows, the kit at Medium against off, Low and High, and a race driven again here where High is slower
// than as built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, presetOf, recommendationOf, recommendedChoice, resolve, type Choice } from '../src/game/choice.ts';
import { basisOf, kitAreas, recommendedFor } from '../src/game/recommend.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { EVENTS } from '../src/game/rally.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS, ownWorld, underDome, type Environment } from '../src/sim/environment.ts';
import { engineRuns } from '../src/sim/physics.ts';
import { COURSES, DS, LAND_STAGES, type Surface } from '../src/sim/stage.ts';
import { ELECTRIC, FAN, FAN_CAR, KIT_BUILT, KIT_FLOOR, RALLY_CAR, TUNE_KEYS, TUNE_MOST, VEHICLES, WING_KIT, packPace, setUpFor, withBuild, withKit, withTune, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { autopilot, keysDriver, runRace } from './support.ts';

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };

const SURFACES: Surface[] = ['gravel', 'snow', 'tarmac'];
/** The settings of the aero kit that the menu offers: Off, Low, Medium, High. */
const WINGS = [-1, 0, 0.5, 1];

/** Every world as it is and under its dome, and worlds of the driver's own from the least gravity to the most and from
 *  no air to four times Titan's. */
const AIRS: Environment[] = [...WORLDS, ...WORLDS.map(underDome),
  ...[1, 1.62, 3.71, 9.81, 18, 25].flatMap(g => [0, 0.02, 0.3, 1.2, 2.4, 5.4, 21.6].map(a => ownWorld(a ? EARTH : MOON, g, a || 0)))];

test('the kit as built, for any car, gravity, air and ground; with no air, it says, it does nothing', () => {
  for (const env of AIRS) for (const v of VEHICLES) for (const s of SURFACES) {
    const r = recommendedFor(setUpFor(v, env.gravity), env, s);
    assert.equal(r.wing, KIT_BUILT, `${env.id} ${v.id} ${s}`);
    if (!(env.airDensity > 0)) assert.match(r.why.wing, /no air it does nothing/);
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
    assert.deepEqual(Object.keys(r.why).sort(), ['wing', ...TUNE_KEYS, ...(v.fan ? ['fans'] : []), ...(v.powertrain === 'electric' ? ['drive'] : [])].sort(), at);
    // the fans' force: the strongest of the setup's steps (half to four times) that the air lets them press with, on a car
    // set up for the gravity; at full speed they press with `most` ρ / 1.2 in thinner air and at full power with `most`
    // ∛(ρ / 1.2) in thicker (the fan's law and the leak's, written out again)
    const k = env.airDensity / 1.2, reach = v.fan ? v.fan.most * Math.min(k, Math.cbrt(k)) : 0;
    assert.equal(r.fans, v.fan && v.setupGravity === env.gravity ? Math.max(1, ...[0.5, 0.75, 1, 1.5, 2, 3, 4].filter(x => x * v.fan!.force <= reach)) : 1, at);
    for (const [k, why] of Object.entries(r.why)) {
      assert.ok(why.length > 20 && why.length < 140 && !why.includes('\n'), `${at}: ${k}: "${why}"`);
      // a line is for the driver: what is recommended, not the runs it was found by (the user, 2026-12-14)
      assert.doesNotMatch(why, /both drivers|runs a stage|one run differs|kg\/m|\d m\/s(?!²)/, `${at}: ${k}: "${why}" tells of the testing`);
      // a setting's line names it first; the car as built is "Stock" (the user, 2026-12-14: AT of docs/PLAN.md)
      const named = k === 'ride' ? 'ride height' : k === 'brakes' ? 'front brakes' : k === 'diff' ? 'differentials' : k === 'fans' ? 'fan force' : k === 'drive' ? 'motors and battery' : k;
      assert.match(why, k === 'wing' ? /^Aero kit at Medium, as built: / : new RegExp(`^(Stock ${named}|${named[0]!.toUpperCase() + named.slice(1)})[ :.,]`), `${at}: ${k}: "${why}"`);
      assert.doesNotMatch(why, /NaN|Infinity|undefined/, `${at}: ${k}: "${why}"`);
    }
  }
});

test('stronger motors where the air ends the car\'s speed and it can use them: on Titan\'s own road, and for the fan car on all of Titan\'s', () => {
  // the air's drag at the top speed against the motors' power there, worked out again: ½ ρ v³ (the body's and the kit's drag area)
  const held = (c: Choice): boolean => { const r = resolve({ ...c, drive: 1 }), v = r.vehicle; return 0.5 * r.env.airDensity * v.paceTop ** 3 * (v.cdA + kitAreas(v).drag) > v.pacePower * packPace(v, r.env.temperature); };
  for (const car of ['electric', 'fan', 'moon-rover', 'mars-rover', 'titan-rover', 'high-g']) for (const w of WORLDS) for (const land of ['', ...LAND_STAGES.map(d => d.id)]) for (const way of [{}, { reverse: true }, { short: true }]) {
    const c: Choice = { ...FIRST_CHOICE, car, world: w.id, land, ...way }, r = resolve(c), laid = r.onLand.id.startsWith('dune-corridor');
    if (r.base.id !== car) continue;
    const want = w.id === 'titan' && (laid || car === 'fan') ? 2 : 1, rec = recommendedChoice(c), at = `${car} on ${w.id} ${r.onLand.id}`;
    assert.equal(rec.drive, want, at); assert.equal(held(c), w.id === 'titan', at); assert.equal(presetOf(rec), 'recommended', at);
    assert.match(recommendationOf(c).why.drive!, want === 2 ? /^Motors and battery: 22\.5 kW and 7\.78 kWh, twice the stock power/ : /^Stock motors/);
  }
  const titan: Choice = { ...FIRST_CHOICE, car: 'fan', world: 'titan' };
  // under a dome, in Earth's air, not; as set up on Earth, with twenty times the power, not; in a rally, whose setup is one for all of its stages, not
  assert.equal(recommendedChoice({ ...titan, stage: COURSES.findIndex(d => d.dome) }).drive, 1); assert.equal(recommendedChoice({ ...titan, land: 'dune-corridor', setUp: false }).drive, 1);
  for (const x of EVENTS) assert.equal(recommendedChoice({ ...titan, land: 'dune-corridor', rally: x.id }).drive, 1, x.id);
  // and it is worth it there: the autopilot in the electric car, as the page has it, is faster and stays on the road
  const run = (drive: number) => { const r = resolve({ ...titan, car: 'electric', land: 'dune-corridor', drive }), race = createRace(generateStage(r.onLand, r.env.land), r.vehicle, r.env, { aids: true, auto: true }); let top = 0; const drive9 = autopilot(0.9), { resets } = runRace(race, q => { top = Math.max(top, race.car.speed); return drive9(q); }); return { time: race.result!.time, resets, top: top * 3.6 }; };
  const stock = run(1), strong = run(2);
  assert.equal(strong.resets, 0); assert.ok(strong.time < 0.95 * stock.time, `${strong.time} s against ${stock.time}`); assert.ok(strong.top > stock.top + 7, `${strong.top} km/h against ${stock.top}`);
});

test('the fan force: the strongest step the air allows, as measured on every world, for the fan car set up for its gravity', () => {
  // driven at every step on all five worlds, every course both ways (docs/notes/menu-recommend.md): 400% under the Moon's
  // and Titan's domes and in Titan's own air, 300% under Mars's (the air allows 3.15 times), Stock elsewhere
  const want: Record<string, number> = { 'moon dome': 4, 'mars dome': 3, 'titan dome': 4, 'titan open': 4 }, dome = COURSES.findIndex(d => !!d.dome);
  for (const w of WORLDS) for (const stage of [0, dome]) for (const setUp of [true, false]) {
    const c: Choice = { ...FIRST_CHOICE, car: 'fan', world: w.id, stage, setUp }, r = resolve(c), rec = recommendedChoice(c), at = `${w.id} ${r.def.id}${setUp ? '' : ' as on Earth'}`;
    const step = setUp ? want[`${w.id} ${r.def.dome ? 'dome' : 'open'}`] ?? 1 : 1;
    assert.equal(rec.fans, step, at); assert.equal(presetOf(rec), 'recommended', at);
    // the choice gets all of that force: the air does not hold it to less (choice.ts: fansIn)
    const v = resolve(rec).vehicle, stock = resolve({ ...rec, fans: 1 }).vehicle;
    assert.equal(v.fan!.force, stock.fan!.force * step, at);
    // its line says with what share of the car's weight they press there, and at stock; the kit's line says the same share
    const share = (x: number): string => `${+(x * stock.fan!.force / (v.mass * r.env.gravity) * 100).toPrecision(2)}%`, why = recommendationOf(c).why;
    if (step > 1) {
      assert.equal(why.fans, `Fan force at ${step * 100}%: the fans press with ${share(step)} of the car's weight, where stock is ${share(1)}, for more grip in every corner.`, at);
      assert.ok(why.wing.endsWith(`; its fans press with ${share(step)} at any speed.`), `${at}: ${why.wing}`);
    } else assert.match(why.fans!, /^Stock fan force/, at);
  }
  // and it is worth it there: the autopilot under the Moon's dome is quicker by more than a tenth, and stays on the road
  const yard: Choice = { ...FIRST_CHOICE, car: 'fan', world: 'moon', stage: COURSES.findIndex(d => d.id === 'basalt-yard') };
  const run = (fans: number) => { const r = resolve({ ...yard, fans }), race = createRace(generateStage(r.onLand, r.env.land), r.vehicle, r.env, { aids: true, auto: true }), { resets } = runRace(race, autopilot(0.9)); return { time: race.result!.time, resets }; };
  const stock = run(1), strong = run(recommendedChoice(yard).fans);
  assert.equal(strong.resets, 0); assert.ok(strong.time < 0.9 * stock.time, `${strong.time} s against ${stock.time}`);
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

test('the basis: the speed the car reaches, the kit\'s grip and drag there, and its gears, from the laws written out again', () => {
  for (const env of [EARTH, TITAN, LHS_1140_B, underDome(MOON)]) for (const v0 of VEHICLES) {
    const v = setUpFor(v0, env.gravity);
    if (!engineRuns(v, env)) continue;
    const b = basisOf(v, env), at = `${env.id} ${v.id}`;
    // the kit as built: the floor's areas and the wing at half, lift coefficient 0.65, its drag its profile's and the
    // induced, cl² / (π e AR)
    const cl = 0.65, lift = KIT_FLOOR.clA + WING_KIT.area * cl, kd = KIT_FLOOR.cdA + WING_KIT.area * (0.04 + cl * cl / (Math.PI * 0.85 * 4.5));
    assert.equal(withKit(v, KIT_BUILT).wing!.cl, cl);
    // where the drag of the body and the kit takes all the power, ½ ρ v³ (cdA + the kit's) = P; no faster than its top
    assert.ok(b.reach <= v.paceTop + 1e-9, at);
    const drag = 0.5 * env.airDensity * b.reach ** 3 * (v.cdA + kd);
    assert.ok(b.reach < v.paceTop - 1e-9 ? Math.abs(drag / b.power - 1) < 1e-9 : drag <= b.power, at);
    const q = 0.5 * env.airDensity * b.reach * b.reach;
    assert.ok(Math.abs(b.grip - q * lift / (v.mass * env.gravity)) < 1e-12, at);
    assert.ok(Math.abs(b.drag - q * kd * b.reach / b.power) < 1e-12, at);
  }
  // set up for its gravity, a car under a dome is Earth's car with every speed by the square root of the gravity, so the
  // kit's share of the weight, ½ ρ v² A / m g, is the same under every dome
  const earth = basisOf(RALLY_CAR, EARTH);
  for (const w of WORLDS) {
    const b = basisOf(setUpFor(RALLY_CAR, w.gravity), underDome(w));
    assert.ok(Math.abs(b.reach / earth.reach - Math.sqrt(w.gravity / EARTH.gravity)) < 1e-9, w.id);
    assert.ok(Math.abs(b.grip - earth.grip) < 1e-9 && Math.abs(b.drag - earth.drag) < 1e-9, w.id);
  }
  // in thicker air the kit's grip grows; with none, it and its drag are nothing; on Mars's own air, under a hundredth
  assert.ok(basisOf(ELECTRIC, ownWorld(EARTH, 9.81, 2.4)).grip > basisOf(ELECTRIC, EARTH).grip);
  assert.deepEqual([basisOf(ELECTRIC, MOON).grip, basisOf(ELECTRIC, MOON).drag], [0, 0]);
  assert.ok(basisOf(setUpFor(ELECTRIC, MARS.gravity), MARS).grip < 0.01);
  assert.match(recommendedFor(setUpFor(ELECTRIC, MARS.gravity), MARS, 'gravel').why.wing, /too thin/);
  // a car of the driver's own build: lighter, the kit's share of its weight is more
  assert.ok(basisOf(withBuild(RALLY_CAR, { mass: 0.6, power: 1, grip: 1 }), EARTH).grip > earth.grip);
});

test('measured: no step of the setup made both drivers quicker, and the wing at half is for a sealed road with air enough and not too much load on the rear', () => {
  // docs/notes/menu-recommend.md: each step of each setting, every car that runs, both drivers: as built everywhere
  for (const env of [...WORLDS, ...WORLDS.map(underDome)]) for (const v0 of VEHICLES) for (const s of SURFACES) {
    const v = setUpFor(v0, env.gravity);
    if (!engineRuns(v, env)) continue;
    assert.deepEqual(recommendedFor(v, env, s).tune, { ride: 0, springs: 0, brakes: 0, diff: 0, gearing: 0 }, `${env.id} ${v.id} ${s}`);
  }
  // the kit, measured on 2026-12-15 with tools/drive.ts on Earth, Mars, Titan and LHS 1140 b, every course, car and
  // dome, the autopilot and the keys driver, one run a race at each setting, with the page's reference speeds, which
  // know the kit's air: the median race against the kit off (the keys driver's resets off, Low, Medium, High)
  const MEASURED: [Environment, string][] = [
    [EARTH, 'autopilot Low −0.9%, Medium −1.2%, High −1.5%; keys −0.8%, −1.1%, −1.3% (resets 50, 63, 65, 89)'],
    [MARS, 'autopilot −0.7%, −1.0%, −1.1%; keys −0.1%, −0.5%, −0.9% (3, 12, 4, 10), its domes\' Earth air'],
    [TITAN, 'autopilot −1.0%, −1.3%, −1.5%; keys −2.9%, −1.3%, −1.9% (3, 4, 6, 8)'],
    [LHS_1140_B, 'autopilot −0.9%, −1.1%, −1.3%; keys −0.7%, −0.9%, −1.4% (2, 2, 4, 1)'],
  ];
  for (const [env, what] of MEASURED) for (const v of VEHICLES) for (const s of SURFACES) assert.equal(recommendedFor(setUpFor(v, env.gravity), env, s).wing, KIT_BUILT, `${env.id} ${v.id} ${s}: ${what}`);
});

test('measured: the keys driver goes off the road with the kit at High, which the recommendation leaves as built (the electric car on Titan\'s ridge-road)', () => {
  // Measured with tools/drive.ts on 2026-12-15: off 361.5 s, Low 358.2 s, Medium 357.1 s, all with no reset; High
  // 395.9 s with one. The rear wing alone, before the kit, steep: 365.6 s and 5.3 m off the road. With the tyres' wear
  // (BA), High 378.5 s and 2.4 m off the road. All that on Earth, until the road's width varied (2026-12-15): there High
  // is now no slower and stays on the road, and the keys driver's resets on Earth are 30 as built and 22 at High. On
  // Titan, whose air is four times as dense, they are 4 and 11, and this stage is the same car's there. With the kit's
  // mass (2026-12-17), 18 kg, the car as built takes 952.7 s where it took 951.1, and at High 947.8 s, quicker than
  // as built where it was 5 s slower, but 5.0 m off the road. With the wing meeting the air at an angle (2026-12-21,
  // vehicle.ts: Wing), as built the same, and at High 966.6 s and 4.9 m off the road.
  const st = generateStage(COURSES.find(d => d.id === 'ridge-road')!, TITAN.land), car = setUpFor(ELECTRIC, TITAN.gravity), r = recommendedFor(car, TITAN, 'tarmac');
  const run = (v: Vehicle): { time: number; off: number } => {
    const race = createRace(st, v, TITAN, { aids: true, auto: true }), driver = keysDriver(0.85);
    let off = 0;      // how far past the road's edge it has been, m
    for (let t = 0; race.phase !== 'done' && t < 150000; t++) {
      raceStep(race, race.phase === 'run' ? driver(race) : IDLE, STEP); race.events.length = 0;
      const i = Math.min(st.n - 1, Math.max(0, Math.round(race.car.s / DS)));
      off = Math.max(off, Math.abs(race.car.d) - st.hw[i]!);
    }
    assert.ok(race.result, 'it finishes');
    return { time: race.result.time, off };
  };
  const got = run(withTune(withKit(car, r.wing), r.tune)), high = run(withKit(car, 1));
  assert.ok(Math.abs(got.time - 952.7) < 1 && got.off < 1, `as built: ${got.time} s, ${got.off} m off`);
  assert.ok(Math.abs(high.time - 966.6) < 1 && high.off > 2, `High: ${high.time} s, ${high.off} m off`);
});

test('the fan car\'s card says with what share of its weight its fans press it, which the kit\'s setting does not change', () => {
  // the Spéirling's 2,000 kg on the fan car's 1434 kg with its kit, as recommended: 139% on Earth, said to two figures
  assert.match(recommendedFor(FAN_CAR, EARTH, 'gravel').why.wing, /of its weight; its fans press with 140% at any speed\.$/);
  // on Mars at full speed, as Mars's air to Earth's, on the weight there, with the kit
  const mars = setUpFor(FAN_CAR, MARS.gravity), share = FAN.most * (MARS.airDensity / 1.2) / (withKit(mars, KIT_BUILT).mass * MARS.gravity);
  assert.ok(recommendedFor(mars, MARS, 'gravel').why.wing.endsWith(`; its fans press with ${+(share * 100).toPrecision(2)}% at any speed.`));
  assert.match(recommendedFor(setUpFor(FAN_CAR, MOON.gravity), MOON, 'gravel').why.wing, /no air it does nothing, at any setting, nor do its fans\.$/);
  assert.doesNotMatch(recommendedFor(ELECTRIC, EARTH, 'gravel').why.wing, /fans/);
});
