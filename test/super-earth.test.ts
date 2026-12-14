// LHS 1140 b (src/sim/environment.ts), a super-Earth: its gravity from its mass and radius, its air and its
// temperature (assumptions, as the code says), its land of snow on ice, its red dwarf's light, and the sound of its
// nitrogen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GASES, airOf, speedIn } from '../src/audio/air.ts';
import { PLACES, SOLAR_CONSTANT, SUN_RADIUS_1AU, SUN_TEMPERATURE, lightAt, planck, starLight } from '../src/render/light.ts';
import { themeOf } from '../src/render/theme.ts';
import { createRace, raceStep } from '../src/game/race.ts';
import { STEP } from '../src/game/stepper.ts';
import { EARTH, GM_EARTH, LHS_1140_B, R_EARTH, WORLDS, underDome } from '../src/sim/environment.ts';
import { engineRuns, makeCar } from '../src/sim/physics.ts';
import { GROUND, MOUNTAIN_STAGES, STAGES, groundOf } from '../src/sim/stage.ts';
import { ELECTRIC, VEHICLES, setUpFor } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import type { Vec3 } from '../src/sim/util.ts';
import { autopilot } from './support.ts';

const SUN = ((): Vec3 => { const s: Vec3 = [0.4, Math.sin(51 * Math.PI / 180), 0.5], l = Math.hypot(...s); return [s[0] / l, s[1] / l, s[2] / l]; })();

test('its gravity is G M / R² from the measured mass and radius: 1.87 times Earth\'s, more than any other world here', () => {
  // 5.60 ± 0.19 Earth masses, 1.730 ± 0.025 Earth radii (Cadieux et al. 2024): 18.3 ± 0.8 m/s²
  assert.equal(LHS_1140_B.gravity, GM_EARTH * 5.60 / (1.730 * R_EARTH) ** 2);
  assert.ok(Math.abs(LHS_1140_B.gravity - 18.33) < 0.01 && Math.abs(LHS_1140_B.gravity / 9.80665 - 1.87) < 0.005, String(LHS_1140_B.gravity));
  // the nominal Earth itself comes to its own gravity at the equator, before the spin takes its 0.3%
  assert.ok(Math.abs(GM_EARTH / R_EARTH ** 2 - 9.80) < 0.01);
  assert.ok(WORLDS.every(w => w === LHS_1140_B || w.gravity <= LHS_1140_B.gravity / 1.8));
});

test('its air is nitrogen with no oxygen: only the electric car runs outside a dome, every car under one', () => {
  assert.ok(LHS_1140_B.oxygen === 0 && LHS_1140_B.airDensity > EARTH.airDensity && LHS_1140_B.temperature === 267);
  // 1 bar of nitrogen at 267 K, as an ideal gas: within 0.1% of NIST's
  assert.ok(Math.abs(1e5 * 0.0280134 / (8.314462618 * 267) / LHS_1140_B.airDensity - 1) < 0.001);
  for (const car of VEHICLES) {
    assert.equal(engineRuns(setUpFor(car, LHS_1140_B.gravity), LHS_1140_B), car.powertrain === 'electric', car.id);
    assert.ok(engineRuns(setUpFor(car, LHS_1140_B.gravity), underDome(LHS_1140_B)), car.id + ' under a dome');
  }
});

test('its land is snow on ice: a course on gravel is on snow, a sealed road runs through snow, and the road is Earth\'s', () => {
  const surfaces = [...STAGES, ...MOUNTAIN_STAGES].map(def => { const st = generateStage(def, LHS_1140_B.land); return [def.id, st.def.surface, st.def.label]; });
  assert.deepEqual(surfaces, [['north-cut', 'snow', 'SNOW'], ['frost-line', 'snow', 'SNOW'], ['ridge-road', 'tarmac', 'TARMAC'], ['col-descent', 'tarmac', 'TARMAC']]);
  for (const def of [...STAGES, ...MOUNTAIN_STAGES]) {
    const st = generateStage(def, LHS_1140_B.land), earth = generateStage(def);
    assert.deepEqual([st.px, st.pz, st.py], [earth.px, earth.pz, earth.py], def.id + ': the same road');
    const g = groundOf(st), car = makeCar(st, setUpFor(ELECTRIC, LHS_1140_B.gravity), LHS_1140_B), own = ELECTRIC.tyres[st.def.surface];
    assert.deepEqual([g[1], g[2]], [GROUND.snow[1], GROUND.snow[2]], def.id + ': snow off the road');
    // where the ground is snow the tyres grip as on snow; on the road, as on the road
    assert.deepEqual([car.tyre.grip[1], car.tyre.grip[2]], [ELECTRIC.tyres.snow.grip[1], ELECTRIC.tyres.snow.grip[2]], def.id + ': the grip off the road');
    assert.equal(car.tyre.grip[0], own.grip[0], def.id + ': the grip on the road');
    assert.ok(st.inst.spruce.count === 0 && st.inst.birch.count === 0, def.id + ': nothing grows');
    assert.ok(themeOf(st.def, st.land).ground === themeOf({ ...st.def, surface: 'snow' }, st.land).ground, def.id + ': it looks of snow');
  }
});

test('its star is a red dwarf\'s: 0.43 of the light Earth gets, red, from a disc 2.3 times as wide as the Sun\'s', () => {
  const place = PLACES.lhs1140b!, star = place.star!;
  // the Sun's own light is white: exactly one in every channel
  assert.deepEqual(starLight(SUN_TEMPERATURE, 1), [1, 1, 1]);
  // Stefan-Boltzmann: (T/T☉)⁴ (R/R☉)² / a², against Cadieux et al.'s 0.43 ± 0.03
  const s = (star.temperature / SUN_TEMPERATURE) ** 4 * star.radius ** 2 / place.au ** 2;
  assert.ok(Math.abs(s - 0.43) < 0.01, String(s));
  // the black body's spectrum integrated over wavelength is the fourth power of its temperature
  const total = (T: number): number => { let sum = 0; for (let um = 0.05; um < 200; um *= 1.002) sum += planck(um, T) * um * Math.log(1.002); return sum; };
  assert.ok(Math.abs(total(star.temperature) / total(SUN_TEMPERATURE) / (star.temperature / SUN_TEMPERATURE) ** 4 - 1) < 1e-3);
  // in the visible, less: 0.19, 0.10 and 0.04 of what the Sun gives Earth in red, green and blue
  const t = starLight(star.temperature, star.radius).map(x => x / place.au ** 2), [r, g, b] = [t[0]!, t[1]!, t[2]!];
  assert.ok(r > 0.18 && r < 0.19 && g > 0.1 && g < 0.105 && b > 0.04 && b < 0.045, t.join(' '));
  const L = lightAt(place, SUN, { snow: true, bare: true });
  assert.ok(L.disc[0] === 1 && L.disc[1] > 0.5 && L.disc[1] < 0.6 && L.disc[2] < 0.25, 'an orange disc: ' + L.disc);
  assert.ok(Math.abs(L.sunRadius / SUN_RADIUS_1AU - 2.28) < 0.01, String(L.sunRadius / SUN_RADIUS_1AU));
  // its beam on a surface that faces it, before the exposure: 0.43 × 1361 W/m² in all, less what the air takes
  assert.ok(L.sun[0] > L.sun[1] && L.sun[1] > L.sun[2] && L.sun[1] / L.exposure < 0.105 * SOLAR_CONSTANT);
  // its thin air, half Earth's column, scatters little: a dark sky, its shade lit mostly by the snow and the sky
  assert.ok(L.skyShare < 0.1 && L.skyShare > 0.03, String(L.skyShare));
  // under a dome its own light comes through the glass: the orange beam and the sky as in the open
  const D = lightAt(place, SUN, { dome: true }), open = lightAt(place, SUN);
  assert.deepEqual([D.sun, D.sky], [open.sun, open.sky]); assert.ok(D.sun[0] > D.sun[1] && D.sun[1] > D.sun[2]);
});

test('every world has its own light and, where its air is not Earth\'s, its own gas', () => {
  for (const w of WORLDS) {
    assert.ok(PLACES[w.id], w.id + ': a place for the light');
    if (w.airDensity > 0 && w !== EARTH) assert.equal(airOf(w).gas, GASES[w.id], w.id + ': its own gas');
  }
  // sound in nitrogen at 267 K: √(γRT/M), against NIST's 333.144 m/s
  const air = airOf(LHS_1140_B), g = GASES.lhs1140b!;
  assert.ok(Math.abs(Math.sqrt(g.gamma * 8.314462618 * 267 / 0.0280134) / air.speed - 1) < 0.002 && air.speed === speedIn(g, 267));
});

test('the electric car on its mountain stage: the descent heats the brakes past where Earth\'s do, at a pace √1.87 as fast', () => {
  const st = generateStage(MOUNTAIN_STAGES[0]!, LHS_1140_B.land), car = setUpFor(VEHICLES.find(v => v.powertrain === 'electric')!, LHS_1140_B.gravity);
  const r = createRace(st, car, LHS_1140_B, { aids: true, auto: true });
  const drive = autopilot(0.9), IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, analog: false };
  let hot = 0, resets = 0, ticks = 0;
  while (r.phase !== 'done' && ticks++ < 60000) {
    raceStep(r, r.phase === 'run' ? drive(r) : IDLE, STEP);
    for (const e of r.events) if (e.type === 'reset') resets++;
    r.events.length = 0;
    for (const w of r.car.wheel) hot = Math.max(hot, w.brakeTemp);
  }
  assert.ok(r.result && resets === 0 && r.car.damage === 0, 'finished, clean');
  const k = r.result.time / r.pace.refTime;
  // 1.11 until the drag of deep ground went with the gravity (2026-12-12): the autopilot has a wheel on the snow of the
  // verge half the time, which holds it 1.87 times as hard here
  assert.ok(k > 1.08 && k < 1.17, `${k.toFixed(3)} times the pace`);
  // on Earth the same car's hottest brake is 417 °C; here past 600 °C, toward the fade at 650 °C
  assert.ok(hot > 273.15 + 600, `the hottest brake ${(hot - 273.15).toFixed(0)} °C`);
});
