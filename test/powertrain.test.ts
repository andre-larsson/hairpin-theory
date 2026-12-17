// The motors and the battery as one setting (vehicle.ts: withDrive, driveFor; the setup's "Motors"), since
// 2026-12-17: each step a share of the power the car has for the gravity, with a pack to match, and the car's mass
// with them. The pack goes as the share's square root, as a stage's energy does (measured: vehicle.ts, driveFor).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, WORLDS } from '../src/sim/environment.ts';
import { carryCar, makeCar } from '../src/sim/physics.ts';
import { CARS, DRIVE_STEPS, ELECTRIC, FAN_CAR, RALLY_CAR, TITAN_ROVER, VEHICLES, WORLD_CARS, fanPress, setUpFor, withDrive, type ElectricVehicle, type Vehicle } from '../src/sim/vehicle.ts';
import { FIRST_CHOICE, choiceOf, paramsOf, rallyKeyOf, resolve, type Choice } from '../src/game/choice.ts';
import { configOf } from '../src/game/figures.ts';
import { openMenu, pressMenu, screenOf, type MenuContext, type MenuState } from '../src/game/menu.ts';
import { carriedOf, chargeIn } from '../src/game/rally.ts';
import { makePad } from './pad.ts';

const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, not ${expected}`);
const power = (v: Vehicle): number => v.powertrain === 'electric' ? (v.front?.power ?? 0) + (v.rear?.power ?? 0) : 0;
const pack = (v: Vehicle): number => v.powertrain === 'electric' ? v.battery!.capacity : 0;
/** The car as the page sets it up for a gravity, with the motors and battery of a step (choice.ts: resolve). */
const sized = (v: Vehicle, share: number, g: number): Vehicle => setUpFor(withDrive(v, share, g), g);
const electric = CARS.filter((v): v is ElectricVehicle => v.powertrain === 'electric');

test('the electric car on Earth as built, and a car made for a world at home, is the car itself; a car with an engine never changes', () => {
  for (const v of [ELECTRIC, FAN_CAR]) assert.equal(withDrive(v, 1, EARTH.gravity), v, v.id);
  for (const v of WORLD_CARS) assert.equal(withDrive(v, 1, v.setupGravity), v, v.id);
  for (const v of VEHICLES.filter(x => x.powertrain === 'combustion')) for (const s of DRIVE_STEPS) assert.equal(withDrive(v, s, MOON.gravity), v, v.id);
});

test('each step: the motors a share of the power set up for the gravity, the pack the share\'s square root of the built one times the gravity\'s ratio, and the mass with them at 2.3 kW/kg and 160 Wh/kg', () => {
  for (const v of electric) for (const w of WORLDS) for (const s of DRIVE_STEPS) {
    const r = w.gravity / v.setupGravity, car = sized(v, s, w.gravity), at = `${v.id} on ${w.id} at ${s}`;
    // written out again: a motor of 3 kW/kg with an inverter of 10 kW/kg, a pack of 160 Wh/kg
    const P = power(v) * s * r ** 1.5, E = pack(v) * Math.sqrt(s) * r, mass = v.mass + (P - power(v)) * (1 / 3000 + 1 / 10000) + (E - pack(v)) / (160 * 3600);
    within(power(car), P, 1e-12, at + ': power'); within(pack(car), E, 1e-12, at + ': pack'); within(car.mass, mass, 1e-12, at + ': mass');
    // a fan car's fans the same share of the weight, but no more than their most (as built, the fan car's are at it)
    const M = mass / v.mass, F = v.fan ? Math.min(v.fan.force * M, v.fan.most) : 0, W = v.mass * v.setupGravity;
    if (v.fan) within(car.fan!.force, F * r, 1e-12, at + ': the fans');
    // what is sized for the weight goes with it, and with the fans' force, as the gravity's setup does
    const load = (mass * v.setupGravity + F) / (W + (v.fan?.force ?? 0));
    within(car.setups.gravel.kf, v.setups.gravel.kf * r * load, 1e-12, at + ': springs'); within(car.brakeF, v.brakeF * r * load, 1e-12, at + ': brakes');
    within(car.tyres.gravel.load, v.tyres.gravel.load * r * load, 1e-12, at + ': tyres'); within(car.I[1], v.I[1] * M, 1e-12, at + ': yaw');
    within(car.setups.gravel.cb, v.setups.gravel.cb * Math.sqrt(r * load) * Math.sqrt(M), 1e-12, at + ': dampers');
  }
  // the electric car on Earth: 220 kW and 40 kWh, 96 kg of motors and 250 kg of pack, in its 1350 kg
  within(sized(ELECTRIC, 0.5, EARTH.gravity).mass, 1350 - 110e3 * (1 / 3000 + 1 / 10000) - (40 - 40 * Math.SQRT1_2) * 3.6e6 / (160 * 3600), 1e-12, 'half on Earth');
  // set up for Titan: 11.2 kW and 5.5 kWh, some 300 kg lighter; for LHS 1140 b 563 kW and 75 kWh, some 360 kg heavier
  within(sized(ELECTRIC, 1, TITAN.gravity).mass, 1050, 0.01, 'Titan'); within(sized(ELECTRIC, 1, LHS_1140_B.gravity).mass, 1712, 0.01, 'LHS 1140 b');
});

test('set up, the car rests at its ride height at every step, as it does as built', () => {
  const pad = makePad('gravel');
  // (a fan car where its fans press with the force they are set up for: where the air is too thin for it, or they
  // are at their most, it rests higher, as it does set up with no step)
  for (const v of [ELECTRIC, FAN_CAR, TITAN_ROVER]) for (const w of v.fan ? [EARTH, TITAN] : [EARTH, MOON, MARS, TITAN, LHS_1140_B]) for (const s of DRIVE_STEPS) {
    const car = sized(v, s, w.gravity), c = makeCar(pad, car, w);
    if (car.fan) assert.equal(fanPress(car.fan, w.airDensity), car.fan.force, `${v.id} on ${w.id} at ${s}: the fans' force`);
    within(c.rideH, v.setups.gravel.cgH, 1e-9, `${v.id} on ${w.id} at ${s}`);
  }
});

test('the motors and the pack as parts that heat: a motor\'s as its power set up, the pack\'s cells and heater as what it holds and its case as that to the 2/3', () => {
  for (const w of [MOON, TITAN, LHS_1140_B]) for (const s of DRIVE_STEPS) {
    const car = sized(ELECTRIC, s, w.gravity) as ElectricVehicle, P = power(car) / power(ELECTRIC), E = pack(car) / pack(ELECTRIC), at = `${w.id} at ${s}`;
    within(car.rear!.heat.cap, ELECTRIC.rear!.heat.cap * P, 1e-12, at + ': motor'); within(car.rear!.heat.hA, ELECTRIC.rear!.heat.hA * P, 1e-12, at + ': motor cooled');
    const h = car.battery!.heat!, h0 = ELECTRIC.battery!.heat!;
    within(h.cap, h0.cap * E, 1e-12, at + ': cells'); within(h.heater, h0.heater * E, 1e-12, at + ': heater'); within(h.hA, h0.hA * E ** (2 / 3), 1e-12, at + ': case');
    assert.equal(h.give, h0.give); assert.equal(car.rear!.efficiency, ELECTRIC.rear!.efficiency);
  }
});

test('the charge goes into a pack of another size as full as it was, and into the same pack as it is', () => {
  const pad = makePad('gravel'), a = makeCar(pad, sized(ELECTRIC, 1, MARS.gravity), MARS), b = makeCar(pad, sized(ELECTRIC, 2, MARS.gravity), MARS), same = makeCar(pad, sized(ELECTRIC, 1, MARS.gravity), MARS);
  a.charge = pack(a.spec) * 0.37;
  carryCar(a, b, { parts: true, heat: true }); within(b.charge, pack(b.spec) * 0.37, 1e-12, 'into a pack twice as big');
  carryCar(a, same, { parts: true, heat: true }); assert.equal(same.charge, a.charge, 'into the same pack');
  // a rally's stage on another world: the next starts as full
  const k = carriedOf(a);
  within(chargeIn(k, sized(ELECTRIC, 1, TITAN.gravity)), pack(sized(ELECTRIC, 1, TITAN.gravity)) * 0.37, 1e-12, 'a rally, to Titan');
  assert.equal(chargeIn(k, a.spec), a.charge);
});

test('the setting: in the address as ?drive, in a best time\'s key for an electric car alone, and in the setup with the car\'s mass under the title', () => {
  const q = (s: string): Choice => choiceOf(new URLSearchParams(s));
  assert.equal(q('').drive, 1); assert.equal(q('drive=2').drive, 2); assert.equal(q('drive=9').drive, 4); assert.equal(q('drive=0').drive, 0.25);
  assert.deepEqual(paramsOf(q('drive=0.5')), [['drive', '0.5']]); assert.deepEqual(paramsOf(q('drive=1')), []);
  assert.match(resolve(q('car=electric&drive=2')).key, /electric\+drive200/); assert.equal(resolve(q('car=rally-car&drive=2')).key, resolve(q('car=rally-car')).key);
  assert.equal(resolve(q('car=electric&world=titan&drive=0.5')).vehicle.mass, sized(ELECTRIC, 0.5, TITAN.gravity).mass + 18);
  // the setup's row: the five steps, named by what they are here, and the car's mass under the title
  const ctx: MenuContext = { today: '2026-12-17', running: false, best: () => '', route: () => null };
  const c: Choice = { ...FIRST_CHOICE, car: 'electric', world: 'titan' };
  let s: MenuState = { ...openMenu(c, false, true), screen: 'setup', focus: 'motors', opened: [] };
  const row = (x: MenuState) => screenOf(x, ctx).rows.find(r => r.id === 'motors')!;
  assert.equal(row(s).value, '11.2 kW · 5.5 kWh'); assert.deepEqual(row(s).gauge, { steps: 5, at: 2, built: 2 });
  assert.equal(screenOf(s, ctx).sub, `Electric · ${Math.round(resolve(c).vehicle.mass)} kg`);
  s = pressMenu(s, 'right', ctx).state;
  assert.equal(s.choice.drive, 2); assert.equal(s.preset, 'own'); assert.equal(row(s).value, '22.5 kW · 7.78 kWh');
  assert.equal(screenOf(s, ctx).sub, `Electric · ${Math.round(sized(ELECTRIC, 2, TITAN.gravity).mass + 18)} kg`);
  // a car with an engine has no such row
  const rally: MenuState = { ...openMenu({ ...FIRST_CHOICE, car: 'rally-car' }, false, true), screen: 'setup', opened: [] };
  assert.equal(screenOf(rally, ctx).rows.find(r => r.id === 'motors'), undefined);
  assert.equal(RALLY_CAR.powertrain, 'combustion');
  // the lab names it in the way the car was, so that runs with other motors are not compared as one; a rally keys it
  assert.match(configOf({ ...c, drive: 2 }), /motors 200%/); assert.doesNotMatch(configOf(c), /motors/); assert.doesNotMatch(configOf({ ...FIRST_CHOICE, drive: 2 }), /motors/);
  assert.notEqual(rallyKeyOf({ ...c, rally: 'round-the-clock', drive: 2 }), rallyKeyOf({ ...c, rally: 'round-the-clock' }));
});
