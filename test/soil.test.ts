// Soft ground (src/sim/soil.ts), with its laws written out again here, as test/accuracy.test.ts does: a change to the
// model must change the test on purpose. Bekker's rigid wheel with Reece's pressure-sinkage relation (J. Y. Wong,
// Journal of Terramechanics 49 (2012) 49-61, equations 3 to 10), and Mohr-Coulomb shear over the patch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import { DRY_SAND, EARTH_LAND, LUNAR_SOIL, MARS_LAND, MOON_LAND, TITAN_LAND } from '../src/sim/land.ts';
import type { Car } from '../src/sim/physics.ts';
import { TREAD, compaction, shear, sinkage, type Soil } from '../src/sim/soil.ts';
import { GROUND, groundAt, groundOf, type GroundZone } from '../src/sim/stage.ts';
import { ELECTRIC, RALLY_CAR, VEHICLES, setUpFor, type Vehicle } from '../src/sim/vehicle.ts';
import { generateStage } from '../src/sim/world.ts';
import { DOME_STAGES, STAGES } from '../src/sim/stage.ts';
import { launch, makePad, padCar, padVehicle, step } from './pad.ts';

const H = 1 / 240, RAW = { aids: false, auto: false }, IDLE = { steer: 0, throttle: 0, brake: 0, analog: true };
const FRONT_GRIP = 0.96;      // physics.ts: a little less grip in front
const near = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);

/** The laws, again. */
const sinkOf = (s: Soil, g: number, W: number, D: number, b: number): number => {
  const kphi = s.kphi * g / s.g;
  return (3 * W / ((3 - s.n) * (s.kc + b * kphi) * Math.sqrt(D))) ** (2 / (2 * s.n + 1));
};
const pressOf = (s: Soil, g: number, z: number, b: number): number => (s.kc + b * s.kphi * g / s.g) * z ** (s.n + 1) / (s.n + 1);
const shearOf = (s: Soil, W: number, z: number, D: number, b: number): number => b * Math.sqrt(D * z) * s.c + W * Math.tan(s.phi);

test('the laws: sinkage, compaction and shear, and how the gravity changes the sinkage', () => {
  const D = 0.66, W = 500;
  for (const s of [LUNAR_SOIL, DRY_SAND]) for (const g of [1.62, 3.71, 9.81]) {
    const z = sinkage(s, g, W, D, TREAD);
    near(z, sinkOf(s, g, W, D, TREAD), 1e-12, 'sinkage');
    near(compaction(s, g, z, TREAD), pressOf(s, g, z, TREAD), 1e-12, 'compaction');
    near(shear(s, W, z, D, TREAD), shearOf(s, W, z, D, TREAD), 1e-12, 'shear');
  }
  // Wong's equation 10: on a ground with no cohesion, under the same load, the sinkage goes as (g_e / g_x)^(2/(2n+1));
  // with the same mass, the load goes with the gravity, and the sinkage is the same under any gravity
  const loose: Soil = { ...DRY_SAND, kc: 0, c: 0 };
  near(sinkage(loose, MARS.gravity, W, D, TREAD) / sinkage(loose, EARTH.gravity, W, D, TREAD), (EARTH.gravity / MARS.gravity) ** (2 / (2 * loose.n + 1)), 1e-12, 'the same load');
  near(sinkage(loose, MARS.gravity, W * MARS.gravity / EARTH.gravity, D, TREAD), sinkage(loose, EARTH.gravity, W, D, TREAD), 1e-12, 'the same mass');
  // the cohesion holds a light wheel up a little more: on Mars a car sinks a little less than on Earth in the same sand
  assert.ok(sinkage(DRY_SAND, MARS.gravity, W * MARS.gravity / EARTH.gravity, D, TREAD) < sinkage(DRY_SAND, EARTH.gravity, W, D, TREAD));
});

test('the ground off the road is the world\'s soil on the Moon, Mars and Titan, and on Earth as it was', () => {
  for (const [land, env] of [[MOON_LAND, MOON], [MARS_LAND, MARS], [TITAN_LAND, TITAN]] as const) {
    const st = generateStage(STAGES[0]!, land), g = groundOf(st);
    assert.equal(g[2].soil, land.soil, env.id);
    assert.equal(g[0].soil, undefined); assert.equal(g[1].soil, undefined);
  }
  for (const def of STAGES) assert.ok(groundOf(generateStage(def)).every(z => z?.soil === undefined), def.id);
  // a course on frost on Mars keeps its deep frost off the road
  assert.equal(groundOf(generateStage(STAGES[1]!, MARS_LAND))[2].kind, 'deepsnow');
});

/** A car at rest on soft ground on the pad. */
function resting(vehicle: Vehicle, env: Environment, soil: Soil): Car {
  const ground: GroundZone = { kind: 'gravel', rough: 0, drag: 0, heap: 0, soil };
  const c = padCar(makePad('gravel'), padVehicle(setUpFor(vehicle, env.gravity), 'gravel'), env);
  c.ground = [ground, ground, ground];
  c.hold = true;
  for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);      // the Moon's car settles slowly
  return c;
}

test('a car at rest sinks by its load at each wheel, and the tyres stay rigid against the ground', () => {
  for (const [env, soil] of [[MOON, LUNAR_SOIL], [MARS, MARS_LAND.soil!], [TITAN, TITAN_LAND.soil!], [EARTH, DRY_SAND]] as const) {
    for (const vehicle of VEHICLES) {
      const c = resting(vehicle, env, soil), D = 2 * c.spec.R;
      for (const w of c.wheel) {
        near(w.sink, sinkOf(soil, env.gravity, w.load, D, TREAD), 0.002, `${vehicle.id} on ${env.id}: the sinkage at its load`);
        // the pressure under a rigid wheel is the load over the patch, b √(D z): below a tyre's 2 bar, so the tyre is as
        // a rigid wheel to this ground (Wong)
        const p = w.load / (TREAD * Math.sqrt(D * w.sink));
        assert.ok(p < 200e3, `${vehicle.id} on ${env.id}: ${(p / 1000).toFixed(0)} kPa under the tyre`);
      }
    }
  }
  // the body sits lower than on firm ground by about what the wheels sank
  const firm = padCar(makePad('gravel'), padVehicle(setUpFor(RALLY_CAR, MOON.gravity), 'gravel'), MOON);
  firm.hold = true;
  for (let i = 0; i < 6 / H; i++) step(firm, IDLE, RAW, H);
  const soft = resting(RALLY_CAR, MOON, LUNAR_SOIL), sank = soft.wheel.reduce((a, w) => a + w.sink, 0) / 4;
  near(firm.pos[1] - soft.pos[1], sank, 0.05, 'the body sits lower');
});

test('rolling through it, the car slows by the work of pressing its ruts', () => {
  // in neutral on the Moon (no air): what slows the car is the tyres' own rolling resistance, as on a sealed road (the
  // soil's give is its compaction, and is not counted twice), and the compaction of the soil, against the car's mass
  // and its wheels' inertia (the four-wheel-drive car, whose engine neutral leaves out)
  for (const [env, soil] of [[MOON, LUNAR_SOIL], [MARS, MARS_LAND.soil!]] as const) {
    const c = resting(RALLY_CAR, env, soil), sp = c.spec;
    c.hold = false; c.gear = 0;
    launch(c, 4);
    for (let i = 0; i < 0.5 / H; i++) step(c, IDLE, RAW, H);     // the ruts settle at speed
    const v0 = c.speed, t = 1;
    let expected = 0;
    for (let i = 0; i < t / H; i++) {
      for (const w of c.wheel) expected += (sp.tyres.tarmac.grip[0].rr * w.load + compaction(soil, env.gravity, w.sink, TREAD)) * H;
      step(c, IDLE, RAW, H);
    }
    const lost = v0 - c.speed, mass = sp.mass + 4 * sp.wheelI / (sp.R * sp.R);
    // Mars's air, at 4 m/s, takes 0.01% of it
    near(lost, expected / mass, 0.03, `${env.id}: the speed lost in ${t} s`);
    assert.ok(lost > 0.1, `${env.id}: it slows (${lost.toFixed(3)} m/s in ${t} s)`);
  }
});

test('on Earth\'s grass a car slows by its rolling resistance alone, as much at 20 m/s as at 5', () => {
  // in neutral, in Earth's gravity with no air: what slows the car is the tyres' rolling resistance on the ground off
  // the road, a share of the load that does not grow with the speed (car tyres: 0.010 to 0.015 on concrete, 0.30 on
  // sand, Gillespie p. 117); its bumps are taken away, so that the dampers take nothing
  const off = groundOf(generateStage(STAGES[0]!))[2], env = { ...EARTH, airDensity: 0 };
  assert.equal(off.kind, 'grass');
  const lost: number[] = [];
  for (const v of [5, 20]) {
    const c = padCar(makePad('gravel'), RALLY_CAR, env), sp = c.spec, ground = { ...off, rough: 0 };
    c.ground = [ground, ground, ground];
    c.hold = true;
    for (let i = 0; i < 2 / H; i++) step(c, IDLE, RAW, H);
    c.hold = false; c.gear = 0;
    launch(c, v);
    for (let i = 0; i < 0.3 / H; i++) step(c, IDLE, RAW, H);
    const v0 = c.speed, t = 1;
    let expected = 0;
    for (let i = 0; i < t / H; i++) {
      for (const w of c.wheel) { assert.equal(w.zone, 2); expected += c.tyre.grip[2].rr * w.load * H; }
      step(c, IDLE, RAW, H);
    }
    const mass = sp.mass + 4 * sp.wheelI / (sp.R * sp.R);
    near(v0 - c.speed, expected / mass, 0.03, `the speed lost in ${t} s from ${v} m/s`);
    lost.push(v0 - c.speed);
  }
  near(lost[1]!, lost[0]!, 0.03, 'the speed lost at 20 m/s against at 5');
  const rr = RALLY_CAR.tyres.gravel.grip[2]!.rr;
  assert.ok(rr > 0.015 && rr < 0.3, `between concrete's and sand's: ${rr}`);
});

test('on locked wheels it slows by what the soil holds as it shears', () => {
  // Titan's gravity with its air taken away: its thick air would take 4% of what the soil does at this speed
  for (const [env, soil] of [[MOON, LUNAR_SOIL], [{ ...TITAN, airDensity: 0 }, TITAN_LAND.soil!]] as const) {
    const c = resting(ELECTRIC, env, soil), fall = c.tyre.grip[2].fall;
    c.hold = false; c.gear = 0;
    launch(c, 6);
    for (const w of c.wheel) w.omega = 0;
    for (let i = 0; i < 0.3 / H; i++) step(c, { ...IDLE, brake: 1 }, RAW, H);
    const v0 = c.speed;
    let expected = 0;
    for (let i = 0; i < 0.5 / H; i++) {
      // a locked wheel slides past its peak, where the tyre's law gives fall + (1 - fall) 2ρ/(1 + ρ²) of the most that
      // the ground holds, at its slip ρ
      for (const w of c.wheel) {
        const rho = w.slip, share = fall + (1 - fall) * 2 * rho / (1 + rho * rho);
        expected += ((w.front ? FRONT_GRIP : 1) * share * shearOf(soil, w.load, w.sink, 2 * c.spec.R, TREAD) + c.spec.tyres.tarmac.grip[0].rr * w.load + pressOf(soil, env.gravity, w.sink, TREAD)) * H;
      }
      step(c, { ...IDLE, brake: 1 }, RAW, H);
    }
    assert.ok(c.speed > 0.5, 'still sliding');
    near(v0 - c.speed, expected / c.spec.mass, 0.03, `${env.id}: the speed lost on locked wheels`);
  }
});

test('Titan\'s soil bears what the penetrometer of Huygens met, 50 to 500 kPa under its tip of 1 to 2 cm²; Earth\'s dry sand, which it was, bears less', () => {
  // Bekker's pressure under a plate, written out again, with the frictional modulus by the gravity (Reece): p = (kc / b
  // + kφ g / g_soil) zⁿ, b the radius of a circular plate (NASA TM-20250006958, equation 1)
  const bear = (s: Soil, z: number, area: number): number => (s.kc / Math.sqrt(area / Math.PI) + s.kphi * TITAN.gravity / s.g) * z ** s.n;
  for (const area of [1e-4, 2e-4]) for (const z of [0.02, 0.05]) {
    const p = bear(TITAN_LAND.soil!, z, area);
    assert.ok(p > 50e3 && p < 500e3, `${(p / 1000).toFixed(0)} kPa ${z * 100} cm down under ${area * 1e4} cm²`);
    assert.ok(bear(DRY_SAND, z, area) < 50e3);
  }
  assert.notEqual(TITAN_LAND.soil, DRY_SAND); assert.equal(MARS_LAND.soil!.kphi, DRY_SAND.kphi, 'Mars still sinks as dry sand');
});

test('under a dome the ground off the road is the world\'s soil, the floor still planted; on Earth it is grass, as it was', () => {
  for (const land of [MOON_LAND, MARS_LAND, TITAN_LAND]) for (const def of DOME_STAGES) {
    const st = generateStage(def, land), g = groundOf(st);
    assert.equal(g[2].soil, land.soil, `${def.id} on ${land.id}`);
    assert.equal(g[0].soil, undefined); assert.equal(g[1].soil, undefined);
    assert.ok(st.land.plants && st.land.id === 'dome');
  }
  for (const def of DOME_STAGES) { const g = groundOf(generateStage(def, EARTH_LAND)); assert.equal(g[2].kind, 'grass'); assert.equal(g[2].soil, undefined); }
});

test('deep ground holds a wheel by its load: its drag goes with the gravity, and is as it was on Earth', () => {
  // in neutral with no air, on level ground with a drag of D N per m/s at a wheel (as Earth's deep snow has it per
  // m/s) and no bumps: the car slows by its tyres' rolling resistance and by D g / 9.81 times the speed at each wheel
  const D = 40, ground: GroundZone = { kind: 'snow', rough: 0, drag: D, heap: 0 };
  for (const env of [{ ...EARTH, airDensity: 0 }, MOON]) {
    const c = padCar(makePad('gravel'), padVehicle(setUpFor(RALLY_CAR, env.gravity), 'gravel'), env), sp = c.spec;
    c.ground = [ground, ground, ground];
    c.hold = true;
    for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);
    c.hold = false; c.gear = 0;
    launch(c, 10);
    for (let i = 0; i < 0.3 / H; i++) step(c, IDLE, RAW, H);
    const v0 = c.speed, t = 1;
    let expected = 0;
    for (let i = 0; i < t / H; i++) {
      for (const w of c.wheel) expected += (c.tyre.grip[0].rr * w.load + D * env.gravity / 9.81 * c.speed) * H;
      step(c, IDLE, RAW, H);
    }
    const mass = sp.mass + 4 * sp.wheelI / (sp.R * sp.R);
    near(v0 - c.speed, expected / mass, 0.03, `${env.id}: the speed lost in ${t} s`);
  }
});

test('deep snow holds a car by its load, whatever its speed, and a wheel that leads by the snow it sets moving', () => {
  // In neutral with no air, on level deep snow with no bumps, going forward and backing: the car slows by the deep-snow
  // tyre's rolling resistance and, at each wheel that leads (the front ones going forward, the rear ones backing), by
  // the momentum of the snow in its way: 37 cm at 200 kg/m³ pressed to 500 kg/m³ (Richmond 1995) is a rut z = 22 cm
  // deep, the tyre takes up 200 b z kg a metre, and its front, turning about the ground, sends it off at v z / (2R).
  const z = 0.37 * (1 - 200 / 500), ground: GroundZone = { ...GROUND.snow[2], rough: 0, heap: 0 };
  assert.equal(ground.drag, 0, 'no drag by the speed');
  for (const env of [{ ...EARTH, airDensity: 0 }, { ...LHS_1140_B, airDensity: 0 }]) for (const way of [1, -1]) {
    const v = setUpFor(RALLY_CAR, env.gravity), c = padCar(makePad('snow'), padVehicle(v, 'snow', { road: v.tyres.snow.grip[2] }), env), sp = c.spec;
    c.ground = [ground, ground, ground];
    c.hold = true;
    for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);
    c.hold = false; c.gear = 0;
    launch(c, 20 * way);
    for (let i = 0; i < 0.3 / H; i++) step(c, IDLE, RAW, H);
    const v0 = c.speed, t = 1, k = 200 * TREAD * z * z / (2 * sp.R);
    let expected = 0, snow = 0;
    for (let i = 0; i < t / H; i++) {
      for (const w of c.wheel) {
        expected += c.tyre.grip[0].rr * w.load * H;
        if (w.front === way > 0) { expected += k * c.speed * c.speed * H; snow += k * c.speed * c.speed * H; }
      }
      step(c, IDLE, RAW, H);
    }
    const mass = sp.mass + 4 * sp.wheelI / (sp.R * sp.R);
    assert.ok(snow > 0.25 * expected, 'the snow is a good share of it');
    near(v0 - c.speed, expected / mass, 0.03, `${env.id}, ${way > 0 ? 'forward' : 'backing'}: the speed lost in ${t} s`);
  }
});

test('a wheel sinks into deep snow to its rut\'s floor, whatever its load, and climbs out of it as it rolls on', () => {
  // 37 cm at 200 kg/m³ pressed to 500 kg/m³ (Richmond 1995): the rut's floor is z = 22 cm under the snow's top. A car that
  // stands on it stands z lower than on firm snow, on every world; driven from it onto firm snow, its wheels climb out
  // over about a tyre's radius rolled, not at once.
  const z = 0.37 * (1 - 200 / 500), deep: GroundZone = { ...GROUND.snow[2], rough: 0, heap: 0 }, firm: GroundZone = { ...GROUND.snow[1], rough: 0, heap: 0, drag: 0 };
  for (const env of [EARTH, LHS_1140_B]) for (const base of [RALLY_CAR, ELECTRIC]) {
    const v = setUpFor(base, env.gravity), height = (ground: GroundZone): { y: number; c: Car } => {
      const pad = makePad('snow'), c = padCar(pad, padVehicle(v, 'snow', { road: v.tyres.snow.grip[2] }), env);
      c.ground = [ground, ground, ground]; c.hold = true;
      for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);
      return { y: c.pos[1], c };
    };
    const { y: yDeep, c } = height(deep), { y: yFirm } = height(firm);
    for (const w of c.wheel) {
      assert.ok(Math.abs(w.sink - z) < 1e-6, `${env.id}, ${base.id}: sunk ${w.sink} m`);
      const top = groundAt(c.st, w.cpx, w.cpz, -1, {} as never).h;
      assert.ok(Math.abs(top - w.cpy - z) < 2e-3, `${env.id}, ${base.id}: the wheel meets the snow ${top - w.cpy} m under its top`);
    }
    near(yFirm - yDeep, z, 0.01, `${env.id}, ${base.id}: the car stands lower by the rut`);
    // onto firm snow at 10 m/s: a tyre's radius takes 0.03 s, and the wheel is still part of the way down after a tick
    c.hold = false; c.gear = 0; launch(c, 10);
    for (let i = 0; i < 0.2 / H; i++) step(c, IDLE, RAW, H);
    c.ground = [firm, firm, firm];
    step(c, IDLE, RAW, H);
    for (const w of c.wheel) assert.ok(w.sink > 0.5 * z && w.sink < z, `${env.id}, ${base.id}: after a tick on firm snow ${w.sink} m`);
    for (let i = 0; i < 0.5 / H; i++) step(c, IDLE, RAW, H);
    for (const w of c.wheel) assert.ok(w.sink < 1e-3, `${env.id}, ${base.id}: after 5 m on firm snow ${w.sink} m`);
  }
});

test('in deep snow a point of the body that leads presses the snow under it and sets the snow before it moving', () => {
  // A car whose lowest points are 0.42 m under its centre, in neutral with no air on level deep snow: they reach 12 cm
  // into the snow over the rut's floor. Each that leads is held back by (e + ρ v²) w p v / (v + 0.1) (chosen: w = 0.8 m
  // of the body's width, 0.1 m/s), with p how deep it is in the snow and e the work to press a cubic metre of it,
  // Richmond's equation 4 for a wheel of 0.31 m over the section b z it presses; one that follows is not held.
  const z = 0.37 * (1 - 200 / 500), arc = 0.31 * Math.acos(1 - z / 0.31), e = 68.083 * (200 * arc * TREAD) ** 0.9135 / (TREAD * z);
  near(e, 19200, 0.01, 'the snow\'s strength, J/m³');
  const ground: GroundZone = { ...GROUND.snow[2], rough: 0, heap: 0 };
  for (const way of [1, -1]) {
    const low = { ...RALLY_CAR, hull: RALLY_CAR.hull.map((p): [number, number, number] => [p[0], p[1] < 0 ? -0.42 : p[1], p[2]]) };
    const c = padCar(makePad('snow'), padVehicle(low, 'snow', { road: low.tyres.snow.grip[2] }), { ...EARTH, airDensity: 0 }), sp = c.spec;
    c.ground = [ground, ground, ground]; c.hold = true;
    for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);
    c.hold = false; c.gear = 0;
    // from 8 m/s, for as long as the nose, which the snow pitches down, stays over the rut's floor
    launch(c, 8 * way);
    const v0 = Math.abs(c.speed), t = 0.25, k = 200 * TREAD * z * z / (2 * sp.R);
    let expected = 0, body = 0, deepest = 0;
    for (let i = 0; i < t / H; i++) {
      const v = Math.abs(c.speed);
      for (const w of c.wheel) {
        expected += c.tyre.grip[0].rr * w.load * H;
        if (w.front === way > 0) expected += k * v * v * H;
      }
      for (const p of sp.hull) {
        const x = c.pos[0] + c.right[0] * p[0] + c.up[0] * p[1] - c.fwd[0] * p[2], y = c.pos[1] + c.right[1] * p[0] + c.up[1] * p[1] - c.fwd[1] * p[2];
        const zz = c.pos[2] + c.right[2] * p[0] + c.up[2] * p[1] - c.fwd[2] * p[2];
        const under = groundAt(c.st, x, zz, -1, {} as never).h - y, leads = (x - c.pos[0]) * c.vel[0] + (zz - c.pos[2]) * c.vel[2] > 0;
        if (under > 0) deepest = Math.max(deepest, under);
        if (under > 0 && leads) { const f = (e + 200 * v * v) * 0.8 * Math.min(under, z) * v / (v + 0.1) * H; expected += f; body += f; }
      }
      step(c, IDLE, RAW, H);
    }
    const mass = sp.mass + 4 * sp.wheelI / (sp.R * sp.R);
    assert.ok(deepest > 0.12 && deepest < z, `the lowest points ${deepest} m into the snow`);
    assert.ok(body > 0.5 * expected, 'the body takes most of it');
    near(v0 - c.speed, expected / mass, 0.04, `${way > 0 ? 'forward' : 'backing'}: the speed lost in ${t} s`);
  }
});
