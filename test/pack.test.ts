// The battery's pack as a part that heat goes into (sim/vehicle.ts: BatteryHeat, PACK, packGives, packTakes,
// packStart, packPace; sim/physics.ts: packGive, packTake): cold cells give the motors less and take back less, a pack
// too hot is held back, its resistance and its heater warm it, and the pace takes what it gives as it starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carriedOf, carryInto } from '../src/game/rally.ts';
import { DOME_TEMPERATURE, EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS, underDome, type Environment } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { makeCar, packGive, packTake, placeCar, type Car } from '../src/sim/physics.ts';
import { STAGES } from '../src/sim/stage.ts';
import { ELECTRIC, PACK, VEHICLES, packGives, packPace, packStart, packTakes, type ElectricVehicle, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { heatOf, heatWarning } from '../src/ui/heat.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
const near = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);
const at = (temperature: number): Environment => ({ ...EARTH, id: 'earth at ' + temperature, temperature });
/** The car with its pack's case sealed: what goes into the pack stays. */
const sealed = (v: ElectricVehicle): ElectricVehicle => ({ ...v, battery: { ...v.battery!, heat: { ...v.battery!.heat!, hA: 0, still: 0, eA: 0 } } });
function settled(vehicle: Vehicle, env: Environment): Car {
  const c = padCar(makePad('tarmac'), vehicle, env);
  c.hold = true;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  c.hold = false;
  return c;
}

test('a pack gives and takes all where it is warm, less where it is cold, and nothing where it is too hot', () => {
  const h = PACK;
  for (const t of [h.take[1], 293, 300, h.hot]) { assert.equal(packGives(h, t), 1, t + ' K'); assert.equal(packTakes(h, t), 1, t + ' K'); }
  assert.equal(packGives(h, h.give[1]), 1); assert.ok(packTakes(h, h.give[1]) < 1, 'cold cells take a charge worse than they give one');
  near(packGives(h, 263), 2 / 3, 1e-12, 'at −10 °C it gives'); near(packTakes(h, 263), 1 / 6, 1e-12, 'and takes');
  near(packGives(h, 253), 1 / 2, 1e-12, 'at −20 °C it gives'); assert.equal(packTakes(h, 253), 0);
  assert.equal(packGives(h, h.give[0]), 0); assert.equal(packGives(h, 94), 0); assert.equal(packTakes(h, h.take[0]), 0);
  near(packGives(h, (h.hot + h.limit) / 2), 0.5, 1e-12, 'half way to its limit'); near(packTakes(h, (h.hot + h.limit) / 2), 0.5, 1e-12, 'and takes');
  assert.equal(packGives(h, h.limit), 0); assert.equal(packTakes(h, 400), 0);
  // each falls steadily to its ends
  for (let t = 200; t < 340; t++) for (const f of [packGives, packTakes]) {
    const a = f(h, t), b = f(h, t + 1);
    assert.ok(a >= 0 && a <= 1); assert.ok(t < h.hot ? b >= a : b <= a, `${t} K`);
  }
});

test('a stage starts with the pack at the world\'s temperature, within what it is held at while the car stands', () => {
  const st = generateStage(STAGES[0]!);
  assert.equal(packStart(PACK, 288), 288); assert.equal(packStart(PACK, 94), PACK.hold[0]); assert.equal(packStart(PACK, 330), PACK.hold[1]);
  for (const w of WORLDS) for (const env of [w, underDome(w)]) {
    const c = makeCar(st, ELECTRIC, env);
    assert.equal(c.packTemp, Math.min(PACK.hold[1], Math.max(PACK.hold[0], env.temperature)), env.id);
    assert.equal(packGive(c), packGives(PACK, c.packTemp)); assert.equal(packTake(c), packTakes(PACK, c.packTemp));
  }
  // Earth by day, every dome and the Moon by day: all that the motors ask for, to the last bit
  for (const env of [EARTH, underDome(MOON), underDome(MARS), underDome(TITAN), underDome(LHS_1140_B), MOON]) {
    const c = makeCar(st, ELECTRIC, env);
    assert.equal(packGive(c), 1, env.id); assert.equal(packTake(c), 1, env.id); assert.equal(packPace(ELECTRIC, env.temperature), 1, env.id);
  }
  assert.equal(underDome(MARS).temperature, DOME_TEMPERATURE);
  // the cold worlds, the pack held at 263 K: two thirds of the current, a sixth taken back
  for (const env of [MARS, TITAN]) {
    const c = makeCar(st, ELECTRIC, env);
    near(packGive(c), 2 / 3, 1e-12, env.id); near(packTake(c), 1 / 6, 1e-12, env.id); near(packPace(ELECTRIC, env.temperature), 2 / 3, 1e-12, env.id);
  }
  // LHS 1140 b at 267 K, over what the pack is held at: (267 − 223) / 60 of the current, (267 − 258) / 30 taken back
  const lhs = makeCar(st, ELECTRIC, LHS_1140_B);
  near(packGive(lhs), 44 / 60, 1e-12, 'lhs1140b'); near(packTake(lhs), 9 / 30, 1e-12, 'lhs1140b'); near(packPace(ELECTRIC, LHS_1140_B.temperature), 44 / 60, 1e-12, 'lhs1140b');
  // a car with an engine has no pack, and one whose pack's heat is not followed gives all
  for (const v of VEHICLES) if (v.powertrain !== 'electric') {
    assert.equal(packPace(v, 94), 1); const c = makeCar(st, v, at(250)); assert.equal(packGive(c), 1); assert.equal(packTake(c), 1); assert.equal(c.packTemp, 250);
  }
  const plain: ElectricVehicle = { ...ELECTRIC, battery: { ...ELECTRIC.battery!, heat: undefined } };
  assert.equal(packPace(plain, 94), 1); assert.equal(packGive(makeCar(st, plain, TITAN)), 1); assert.equal(heatOf(makeCar(st, plain, TITAN)).pack, null);
});

test('the pace takes what the pack gives as it starts: slower in the cold where the power sets it, the same where the pack is warm', () => {
  const st = generateStage(STAGES[0]!);
  const warm = buildPace(st, ELECTRIC, EARTH), cold = buildPace(st, ELECTRIC, at(263)), colder = buildPace(st, ELECTRIC, at(150));
  assert.deepEqual(buildPace(st, ELECTRIC, at(300)).vref, warm.vref);
  assert.ok(cold.refTime > warm.refTime * 1.003, `${cold.refTime} s cold, ${warm.refTime} s warm`);
  assert.ok(cold.vref.every((v, i) => v <= warm.vref[i]!) && cold.vref.some((v, i) => v < warm.vref[i]! * 0.95), 'nowhere faster, and somewhere slower by a twentieth');
  assert.deepEqual(colder.vref, cold.vref, 'below what the pack is held at, the start is the same');
  // as a car with that share of the power
  assert.deepEqual(cold.vref, buildPace(st, { ...ELECTRIC, pacePower: ELECTRIC.pacePower * packGives(PACK, 263), battery: { ...ELECTRIC.battery!, heat: undefined } }, at(263)).vref);
  for (const v of VEHICLES) if (v.powertrain !== 'electric') assert.deepEqual(buildPace(st, v, at(263)).vref, buildPace(st, v, EARTH).vref, v.id);
});

test('what goes through the pack warms it by its share, and on Earth by day nothing else does and nothing is drawn for it', () => {
  const car = sealed(ELECTRIC), h = car.battery!.heat!, c = settled(padVehicle(car, 'tarmac'), EARTH);
  assert.equal(c.packTemp, 288, 'at rest it stays as it is');
  let e0 = c.charge, t0 = c.packTemp;
  for (let i = 0; i < 4 / H; i++) step(c, { ...IDLE, throttle: 1 }, RAW, H);
  assert.ok(c.packTemp > t0 + 0.05, 'it warms');
  near(h.cap * (c.packTemp - t0), h.loss * (e0 - c.charge), 1e-9, 'by its share of what the motors drew');
  // and of what they give back, which warms it too
  for (let i = 0; i < 0.1 / H; i++) step(c, IDLE, RAW, H);
  e0 = c.charge; t0 = c.packTemp;
  for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
  assert.ok(c.charge > e0, 'the motors give back');
  near(h.cap * (c.packTemp - t0), h.loss * (c.charge - e0), 1e-9, 'by its share of what they gave back');
  // the car as it is drives on Earth as one whose pack's heat is not followed, to the last bit
  const run = (v: ElectricVehicle): number[] => {
    const k = settled(padVehicle(v, 'tarmac'), EARTH);
    for (let i = 0; i < 6 / H; i++) step(k, { ...IDLE, throttle: i < 4 / H ? 1 : 0 }, RAW, H);
    return [k.speed, k.charge, k.pos[2], k.motorTemp[0], k.motorTemp[1]];
  };
  assert.deepEqual(run(ELECTRIC), run({ ...ELECTRIC, battery: { ...ELECTRIC.battery!, heat: undefined } }));
});

test('a cold pack\'s heater warms it from its charge, until it takes back all', () => {
  const car = sealed(ELECTRIC), h = car.battery!.heat!, c = settled(padVehicle(car, 'tarmac'), at(250));
  assert.equal(heatOf(c).packCold, true);
  const e0 = c.charge, t0 = c.packTemp;
  c.hold = true;
  for (let i = 0; i < 60 / H; i++) step(c, IDLE, RAW, H);
  near(e0 - c.charge, h.heater * 60, 1e-9, 'a minute of the heater, drawn');
  near(h.cap * (c.packTemp - t0), h.heater * 60, 1e-9, 'and all of it in the cells');
  // warm, the heater is off; and with nothing left it cannot run
  c.packTemp = h.take[1]; const e1 = c.charge;
  for (let i = 0; i < 1 / H; i++) step(c, IDLE, RAW, H);
  assert.equal(c.charge, e1); assert.equal(c.packTemp, h.take[1]);
  c.packTemp = 263; c.charge = 0;
  for (let i = 0; i < 1 / H; i++) step(c, IDLE, RAW, H);
  assert.equal(c.charge, 0); assert.equal(c.packTemp, 263);
  // in its case, in Titan's cold and thick air, the heater and the car's own driving keep it warming (tools/drive.ts)
  const loss = (PACK.hA * (5.4 * 13 / (1.2 * 30)) ** 0.8 + PACK.still) * (263 - 94);
  assert.ok(loss < PACK.heater, `through the case on Titan at 13 m/s: ${loss.toFixed(0)} W`);
});

test('with a cold pack the car pulls less where its power sets the pull, and its motors brake it less', () => {
  // from 20 m/s on the flat with the throttle open for three seconds; then with it closed from 15 m/s
  const pull = (env: Environment): number => { const c = settled(padVehicle(ELECTRIC, 'tarmac'), env); launch(c, 20); for (let i = 0; i < 3 / H; i++) step(c, { ...IDLE, throttle: 1 }, RAW, H); return c.speed * c.speed - 400; };
  const coast = (env: Environment): number => { const c = settled(padVehicle(ELECTRIC, 'tarmac'), env); launch(c, 15); for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H); return 15 - c.speed; };
  const noAir = (t: number): Environment => ({ ...at(t), airDensity: 0 });
  const warm = pull(noAir(288)), cold = pull(noAir(263));
  near(cold / warm, 2 / 3, 0.01, 'of the energy of motion that it gains warm, what it gains cold');
  near(pull(noAir(150)), cold, 1e-3, 'in a colder world, where the pack is held at −10 °C while the car stands, as much');
  const none: ElectricVehicle = { ...ELECTRIC, front: { ...ELECTRIC.front!, regenTorque: 0 }, rear: { ...ELECTRIC.rear!, regenTorque: 0 } };
  const rolling = ((): number => { const c = settled(padVehicle(none, 'tarmac'), noAir(288)); launch(c, 15); for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H); return 15 - c.speed; })();
  const w = coast(noAir(288)) - rolling, k = coast(noAir(263)) - rolling;
  assert.ok(w > 0.5, 'warm, the motors brake it'); assert.ok(k > w * 0.1 && k < w * 0.25, `cold they take back ${(k / w).toFixed(2)} of that: about a sixth`);
});

test('a pack too hot is held back, and the driver is told; a cold one the readout shows', () => {
  const st = generateStage(STAGES[0]!), c = makeCar(st, ELECTRIC, EARTH);
  assert.deepEqual([heatOf(c).pack!.toFixed(2), heatOf(c).packCold, heatOf(c).packHot], ['14.85', false, false]); assert.equal(heatWarning(c), '');
  c.packTemp = 270; assert.ok(heatOf(c).packCold && !heatOf(c).packHot); assert.equal(heatWarning(c), '', 'a cold pack is shown, not warned of');
  c.packTemp = 285; assert.ok(heatOf(c).packCold, 'it gives all, but does not yet take all back');
  c.packTemp = PACK.hot + 5; assert.ok(heatOf(c).packHot && !heatOf(c).packCold); assert.match(heatWarning(c), /battery is too hot/);
  near(packGive(c), 2 / 3, 1e-12, 'held back'); near(packTake(c), 2 / 3, 1e-12, 'both ways');
  // a reset keeps it, and a rally carries it to the next stage, within what it is held at
  c.packTemp = 301; placeCar(c, st.startS + 500, 0); assert.equal(c.packTemp, 301);
  const next = makeCar(st, ELECTRIC, MARS); assert.equal(next.packTemp, 263);
  carryInto(next, carriedOf(c)); assert.equal(next.packTemp, 301);
  c.packTemp = 325; carryInto(next, carriedOf(c)); assert.equal(next.packTemp, PACK.hold[1]);
});
