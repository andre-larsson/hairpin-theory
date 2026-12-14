// Soft ground (src/sim/soil.ts), with its laws written out again here, as test/accuracy.test.ts does: a change to the
// model must change the test on purpose. Bekker's rigid wheel with Reece's pressure-sinkage relation (J. Y. Wong,
// Journal of Terramechanics 49 (2012) 49-61, equations 3 to 10), and Mohr-Coulomb shear over the patch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARTH, LHS_1140_B, MARS, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import { DRY_SAND, EARTH_LAND, LUNAR_SOIL, MARS_LAND, MOON_LAND, MUD_SOIL, PEAT, TILLED_SOIL, TITAN_LAND } from '../src/sim/land.ts';
import { makeCar, placeCar, type Car } from '../src/sim/physics.ts';
import { TREAD, compaction, shear, sinkage, type Soil } from '../src/sim/soil.ts';
import { DS, GROUND, MUD_DEPTH, groundAt, groundOf, type GroundZone } from '../src/sim/stage.ts';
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
    near(compaction(s, g, z, TREAD, D), pressOf(s, g, z, TREAD), 1e-12, 'compaction');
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

test('peat under a mat: the load and the compaction of Wong\'s law for muskeg, over a rigid wheel\'s patch', () => {
  // p = kp z + 4 mm z² / Dh over the patch b by √(D z), integrated from the wheel's bottom to where it enters the
  // ground, where the ground is z - x² / D deep: ∫ z' dx = ⅔ z l, ∫ z'² dx = 8/15 z² l; Dh = 4 b l / (2 (b + l))
  const { kp, mm } = PEAT.mat!, D = 0.62;
  for (const W of [500, 2600, 3300]) {
    const z = sinkage(PEAT, 9.81, W, D, TREAD), l = Math.sqrt(D * z), dh = 4 * TREAD * l / (2 * (TREAD + l));
    near(TREAD * (kp * 2 / 3 * z * l + 4 * mm / dh * 8 / 15 * z * z * l), W, 1e-9, `the load that ${z.toFixed(3)} m holds`);
    near(compaction(PEAT, 9.81, z, TREAD, D), TREAD * (kp * z * z / 2 + 4 * mm * z ** 3 / (3 * dh)), 1e-12, 'its compaction');
    near(shear(PEAT, W, z, D, TREAD), shearOf(PEAT, W, z, D, TREAD), 1e-12, 'its shear');
  }
  // a car's wheel sinks past its mat's 10 cm (Rahman et al. 2005: there it bogs)
  assert.ok(sinkage(PEAT, 9.81, 3000, D, TREAD) > 0.1);
});

test('the ground off the road is the world\'s soil on the Moon, Mars and Titan, and on Earth as it was', () => {
  for (const [land, env] of [[MOON_LAND, MOON], [MARS_LAND, MARS], [TITAN_LAND, TITAN]] as const) {
    const st = generateStage(STAGES[0]!, land), g = groundOf(st);
    assert.equal(g[2].soil, land.soil, env.id);
    assert.equal(g[0].soil, undefined); assert.equal(g[1].soil, undefined);
  }
  // on Earth the road, its verge and the land beyond have none; the fields and the moor (since 2026-12-15 on these too,
  // AX) are soils of their own
  for (const def of STAGES) { const g = groundOf(generateStage(def)); assert.ok(g.slice(0, 3).every(z => z?.soil === undefined), def.id); }
  // a course on frost on Mars: its frost is microns thick, on the soil, and its verge loose stuff under the frost
  const frost = groundOf(generateStage(STAGES[1]!, MARS_LAND));
  assert.equal(frost[2].soil, MARS_LAND.soil); assert.equal(frost[2].layer, undefined);
  assert.equal(frost[1].layer, GROUND.gravel[1].layer);
});

/** A car at rest on soft ground on the pad. */
function resting(vehicle: Vehicle, env: Environment, soil: Soil): Car {
  const ground: GroundZone = { kind: 'gravel', rough: 0, heap: 0, soil };
  const c = padCar(makePad('gravel'), padVehicle(setUpFor(vehicle, env.gravity), 'gravel'), env);
  c.ground = [ground, ground, ground];
  c.hold = true;
  for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);      // the Moon's car settles slowly
  return c;
}

test('a car at rest sinks by its load at each wheel, and the tyres stay rigid against the ground', () => {
  for (const [env, soil] of [[MOON, LUNAR_SOIL], [MARS, MARS_LAND.soil!], [TITAN, TITAN_LAND.soil!], [EARTH, DRY_SAND], [EARTH, TILLED_SOIL], [EARTH, MUD_SOIL], [EARTH, PEAT]] as const) {
    for (const vehicle of VEHICLES) {
      const c = resting(vehicle, env, soil), D = 2 * c.spec.R;
      for (const w of c.wheel) {
        const want = soil.mat ? sinkage(soil, env.gravity, w.load, D, TREAD) : sinkOf(soil, env.gravity, w.load, D, TREAD);
        near(w.sink, want, 0.002, `${vehicle.id} on ${env.id}: the sinkage at its load`);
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
  // (in a ploughed field and on moor, which hold a car back by a third of its weight and more, from 8 m/s for 0.6 s,
  // while it is well over 1 m/s, under which the resistance fades out to rest)
  const earth = { ...EARTH, airDensity: 0 };
  for (const [env, soil, v, t] of [[MOON, LUNAR_SOIL, 4, 1], [MARS, MARS_LAND.soil!, 4, 1], [earth, TILLED_SOIL, 8, 0.6], [earth, PEAT, 8, 0.6]] as const) {
    const c = resting(RALLY_CAR, env, soil), sp = c.spec;
    c.hold = false; c.gear = 0;
    launch(c, v);
    for (let i = 0; i < 0.5 / H; i++) step(c, IDLE, RAW, H);     // the ruts settle at speed
    const v0 = c.speed;
    if (env === earth) assert.ok(v0 - 4.5 * t > 1, `${env.id}: ${v0} m/s`);
    let expected = 0;
    for (let i = 0; i < t / H; i++) {
      for (const w of c.wheel) expected += (sp.tyres.tarmac.grip[0].rr * w.load + compaction(soil, env.gravity, w.sink, TREAD, 2 * sp.R)) * H;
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

/** Richmond's equation 4, again: what snow of density ρ holds a wheel that leads back by, N, with an arc a in it. */
const richmond = (rho: number, a: number, b: number): number => 68.083 * (rho * a * b) ** 0.9135;
/** A layer's rut, again: depth h pressed from ρ to ρf (Richmond's equation 1). */
const rutOf = (h: number, rho: number, rhoF: number): number => h * (1 - rho / rhoF);

test('the layers: deep snow and the verges\' snow, by Richmond, and the verges\' gravel', () => {
  // the snow's strength is Richmond's equation 4 for a wheel of 0.31 m over the section b z it presses
  const snow = (h: number, rho: number): { rut: number; e: number } => {
    const z = rutOf(h, rho, 500), a = 0.31 * Math.acos(1 - z / 0.31);
    return { rut: z, e: richmond(rho, a, TREAD) / (TREAD * z) };
  };
  const deep = GROUND.snow[2].layer!, verge = GROUND.snow[1].layer!, want = snow(0.37, 200);
  near(deep.rut, want.rut, 1e-12, 'the deep snow\'s rut'); near(deep.strength, want.e, 1e-12, 'the deep snow\'s strength');
  near(deep.strength, 19200, 0.01, 'the deep snow\'s strength, J/m³');
  const w = snow(verge.depth, verge.density);
  near(verge.rut, w.rut, 1e-12, 'the verge\'s rut'); near(verge.strength, w.e, 1e-12, 'the verge\'s strength');
  assert.ok(verge.rut < deep.rut, 'the verge\'s snow is shallower');
  near(verge.rut, 0.09, 1e-9, 'the verge\'s rut, m'); near(verge.strength, 30100, 0.01, 'the verge\'s strength, J/m³');
  // the gravel: 5 cm at 1510 kg/m³, shrunk by a fifth; pressing it is in the verge's tyre's rolling resistance
  const gravel = GROUND.gravel[1].layer!;
  near(gravel.rut, rutOf(0.05, 1510, 1510 / 0.8), 1e-12, 'the verge\'s gravel\'s rut');
  near(gravel.rut, 0.01, 1e-9, 'the verge\'s gravel\'s rut, m');
  assert.equal(gravel.strength, 0);
  assert.equal(GROUND.tarmac[1].layer, gravel);
});

test('a layer holds a wheel that leads by its strength and the stuff it sets moving, one that follows by its tyre', () => {
  // In neutral with no air, on a level layer with no bumps, going forward and backing: the car slows by the zone's tyre
  // rolling resistance at every wheel and, at each wheel that leads (the front ones going forward, the rear ones
  // backing), by the work of pressing the rut, e b z, and the momentum of what is in its way: the tyre takes up ρ b z kg
  // a metre, and its front, turning about the ground, sends it off at v z / (2R). Neither goes with the gravity.
  for (const [surface, zone] of [['snow', 2], ['snow', 1], ['gravel', 1]] as const) {
    const ground: GroundZone = { ...GROUND[surface][zone], rough: 0, heap: 0 }, L = ground.layer!, z = rutOf(L.depth, L.density, L.pressed);
    for (const env of [{ ...EARTH, airDensity: 0 }, { ...LHS_1140_B, airDensity: 0 }]) for (const way of [1, -1]) {
      const v = setUpFor(RALLY_CAR, env.gravity), grip = v.tyres[surface].grip[zone];
      const c = padCar(makePad(surface), padVehicle(v, surface, { road: grip }), env), sp = c.spec;
      c.ground = [ground, ground, ground];
      c.hold = true;
      for (let i = 0; i < 6 / H; i++) step(c, IDLE, RAW, H);
      for (const w of c.wheel) near(w.sink, z, 1e-6, `${surface} ${zone}, ${env.id}: sunk`);
      c.hold = false; c.gear = 0;
      launch(c, 20 * way);
      for (let i = 0; i < 0.3 / H; i++) step(c, IDLE, RAW, H);
      const v0 = c.speed, t = 1, k = L.density * TREAD * z * z / (2 * sp.R), press = L.strength * TREAD * z;
      let expected = 0, layer = 0;
      for (let i = 0; i < t / H; i++) {
        for (const w of c.wheel) {
          expected += grip.rr * w.load * H;
          if (w.front === way > 0) { const f = (press + k * c.speed * c.speed) * H; expected += f; layer += f; }
        }
        step(c, IDLE, RAW, H);
      }
      const mass = sp.mass + 4 * sp.wheelI / (sp.R * sp.R);
      if (surface === 'snow') assert.ok(layer > 0.25 * expected, `${surface} ${zone}: the snow is a good share of it`);
      near(Math.abs(v0 - c.speed), expected / mass, 0.03, `${surface} ${zone}, ${env.id}, ${way > 0 ? 'forward' : 'backing'}: the speed lost in ${t} s`);
    }
  }
});

test('a wheel sinks into deep snow to its rut\'s floor, whatever its load, and climbs out of it as it rolls on', () => {
  // 37 cm at 200 kg/m³ pressed to 500 kg/m³ (Richmond 1995): the rut's floor is z = 22 cm under the snow's top. A car that
  // stands on it stands z lower than on firm snow, on every world; driven from it onto firm snow, its wheels climb out
  // over about a tyre's radius rolled, not at once.
  const z = 0.37 * (1 - 200 / 500), deep: GroundZone = { ...GROUND.snow[2], rough: 0, heap: 0 }, firm: GroundZone = { ...GROUND.snow[0], rough: 0, heap: 0 };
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
        if (w.front === way > 0) expected += (e * TREAD * z + k * v * v) * H;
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

test('in mud on the road a wheel sinks by its load, as into the wettest clayey soil', () => {
  // BASALT YARD has mud in its dips: a car set down where the mud is whole sinks into it as Bekker's law has it
  // (the mud is deeper than that, MUD_DEPTH)
  const st = generateStage(DOME_STAGES.find(d => d.id === 'basalt-yard')!, EARTH_LAND), p = st.patch!;
  const i = p.mud.findIndex((_, k) => k > 3 && k < st.n - 3 && [-3, -2, -1, 0, 1, 2, 3].every(j => p.mud[k + j] === 1));
  assert.ok(i > 0, 'a dip full of mud');
  const v = setUpFor(RALLY_CAR, EARTH.gravity), c = makeCar(st, v, EARTH);
  placeCar(c, i * DS, p.line[i]!);
  c.hold = true;
  for (let k = 0; k < 4 / H; k++) step(c, IDLE, RAW, H);
  for (const w of c.wheel) {
    const z = sinkOf(MUD_SOIL, EARTH.gravity, w.load, 2 * c.spec.R, TREAD);
    assert.ok(z < MUD_DEPTH, 'short of the road\'s bed');
    near(w.sink, z, 0.01, `sunk ${w.sink.toFixed(4)} m`);
  }
});

test('rolling through mud, a car loses the speed that pressing its ruts takes over what the same road without mud takes', () => {
  // the same stage with its mud taken away is the same road, slopes and all: the difference in the speed lost is the
  // work of pressing the mud, Bekker's resistance, at each wheel that has sunk into it
  const st = generateStage(DOME_STAGES.find(d => d.id === 'basalt-yard')!, EARTH_LAND), p = st.patch!;
  const i = p.mud.findIndex((_, k) => k > 3 && k < st.n - 7 && [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6].every(j => p.mud[k + j] === 1));
  assert.ok(i > 0, 'a dip full of mud');
  const dry = { ...st, patch: { ...p, mud: new Float32Array(p.mud.length) } };
  const v = setUpFor(RALLY_CAR, EARTH.gravity), t = 0.4;
  const roll = (stage: typeof st): { lost: number; work: number; mass: number } => {
    const c = makeCar(stage, v, EARTH), sp = c.spec;
    placeCar(c, i * DS, p.line[i]!);
    c.hold = true;
    for (let k = 0; k < 4 / H; k++) step(c, IDLE, RAW, H);
    c.hold = false; c.gear = 0;
    launch(c, 8);
    let work = 0;
    for (let k = 0; k < t / H; k++) {
      if (stage !== dry) for (const w of c.wheel) work += compaction(MUD_SOIL, EARTH.gravity, w.sink, TREAD, 2 * sp.R) * H;
      step(c, IDLE, RAW, H);
    }
    return { lost: 8 - c.speed, work, mass: sp.mass + 4 * sp.wheelI / (sp.R * sp.R) };
  };
  const wet = roll(st), plain = roll(dry);
  assert.ok(wet.work > 0, 'the wheels sank');
  near(wet.lost - plain.lost, wet.work / wet.mass, 0.06, `the speed the mud took in ${t} s`);
});
