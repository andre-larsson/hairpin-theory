// The aero kit (src/sim/vehicle.ts: withKit), which every car is built with since 2026-12-15: the rear wing with a
// splitter and a floor. Its numbers against the Porsche figures they come from, the load on the axles on the flat pad
// (test/pad.ts), the floor off the ground, and the pace through a corner of one radius.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceOf, paramsOf } from '../src/game/choice.ts';
import { EARTH, MOON, TITAN, type Environment } from '../src/sim/environment.ts';
import { buildPace } from '../src/sim/pace.ts';
import { faceLoss, floorParts, type Car } from '../src/sim/physics.ts';
import { DS, type Road } from '../src/sim/stage.ts';
import { CARS, ELECTRIC, KIT_BUILT, KIT_MASS, RALLY_CAR, VEHICLES, WING_E, WING_KIT, setUpFor, withKit, type Vehicle } from '../src/sim/vehicle.ts';
import { launch, makePad, padCar, padVehicle, step, straight } from './pad.ts';

const H = 1 / 240, PAD = makePad('tarmac');
const RAW = { aids: false, auto: true };
const within = (actual: number, expected: number, rel: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= rel * Math.abs(expected), `${what}: ${actual}, expected ${expected} within ${rel * 100}% (it is ${((actual / expected - 1) * 100).toFixed(3)}% off)`);
const pitch = (c: Car): number => c.w[0] * c.right[0] + c.w[1] * c.right[1] + c.w[2] * c.right[2];
/** The angle at which the air comes up at a car going steadily, from below its nose, rad: its body's pitch against its
 *  path. */
const angleOf = (c: Car): number => Math.atan2(-(c.vel[0] * c.up[0] + c.vel[1] * c.up[1] + c.vel[2] * c.up[2]), c.vel[0] * c.fwd[0] + c.vel[1] * c.fwd[1] + c.vel[2] * c.fwd[2]);

/** The air on a car going straight at v with its body level, written out again: the body's drag along its line and
 *  its downforce where aero puts it; the wing's; and the floor's, at its z, where `floor` says it is on the ground.
 *  `alpha`: the angle at which the air comes up at the wing from below, rad (angleOf), which takes from its lift
 *  coefficient 2π / (1 + 2 / (e A)) for each radian (lifting-line theory). */
function air(v: Vehicle, env: Environment, speed: number, floor: boolean, alpha = 0): { moment: number; drag: number; down: number } {
  const q = 0.5 * env.airDensity * speed * speed, ae = v.aero, w = v.wing, f = v.floor;
  const dragB = q * v.cdA, downB = q * v.clA, dy = ae ? ae.dragY : 0, dz = ae ? v.b - ae.downFront * (v.a + v.b) : 0;
  const cl = w ? w.cl - 2 * Math.PI / (1 + 2 / (WING_E * w.aspect)) * alpha : 0;
  const lift = w ? q * w.area * cl : 0, dragW = w ? q * w.area * (w.cd0 + cl * cl / (Math.PI * WING_E * w.aspect)) : 0;
  const press = f && floor ? q * f.clA : 0, dragF = f ? q * f.cdA : 0;
  return { moment: dragB * dy + downB * dz + (w ? lift * w.z + dragW * w.y : 0) + (f ? press * f.z : 0), drag: dragB + dragW + dragF, down: downB + lift + press };
}

test('the kit: the GT3 RS\'s lift area on the four-wheel-drive car at its steepest, pressing down with 6.5 times its drag', () => {
  // Porsche's 409 kg at 200 km/h, and the GT3's 144 kg, in air of 1.225 kg/m³
  const q = 0.5 * 1.225 * (200 / 3.6) ** 2, rs = 409 * 9.81 / q, gt3 = 144 * 9.81 / q;
  // the GT3's drag area from its top speed, 502 bhp at 199 mph, 0.85 of it at the wheels and 1.2% of 1435 kg rolling;
  // the RS's (517 / 502)(199 / 184)³ times it
  const v = 199 * 0.44704, cd = (502 * 745.7 * 0.85 - 1435 * 9.81 * 0.012 * v) / (0.5 * 1.225 * v ** 3), more = cd * ((517 / 502) * (199 / 184) ** 3 - 1);
  const high = withKit(RALLY_CAR, 1), w = high.wing!, f = high.floor!;
  within(RALLY_CAR.clA + w.area * w.cl + f.clA, rs, 0.02, 'the lift area at the steepest');
  const kitDrag = w.area * (w.cd0 + w.cl * w.cl / (Math.PI * WING_E * w.aspect)) + f.cdA;
  within((w.area * w.cl + f.clA) / kitDrag, (rs - gt3) / more, 0.02, 'the kit\'s lift over its drag');
  // off, the car as it was; as built, the wing at half
  for (const car of VEHICLES) {
    assert.deepEqual(withKit(car, -1), car, car.id + ': off, nothing is fitted');
    assert.equal(withKit(car, KIT_BUILT).wing!.cl, 0.5 * w.cl);
  }
});

test('as built, the downforce of the body, the wing and the floor is shared between the axles as the weight is; the wing steeper puts more on the rear', () => {
  // Σ clA z about the centre of mass, z behind it: none as built, behind it with the wing steep, ahead of it flat
  const moment = (v: Vehicle): number => {
    const dz = v.aero ? v.b - v.aero.downFront * (v.a + v.b) : 0, w = v.wing!, f = v.floor!;
    return v.clA * dz + w.area * w.cl * w.z + f.clA * f.z;
  };
  for (const car of [...VEHICLES, setUpFor(ELECTRIC, TITAN.gravity)]) {
    assert.ok(Math.abs(moment(withKit(car, KIT_BUILT))) < 1e-12, car.id + ': as built');
    assert.ok(moment(withKit(car, 1)) > 0.2 && moment(withKit(car, 0)) < -0.2, car.id + ': High on the rear, Low on the front');
  }
});

/** A car held at `speed` on the pad, its loads averaged over two seconds once it is steady (as test/aero.test.ts), its
 *  bodywork's faces as `faces` says (Parts.faces). */
function cruise(vehicle: Vehicle, env: Environment, speed: number, faces?: [number, number, number, number, number]): { front: number; rear: number; left: number; right: number; H: number; c: Car } {
  const c = padCar(PAD, padVehicle(vehicle, 'tarmac', { road: { rr: 0 } }), env);
  if (faces) c.parts.faces = faces;
  c.hold = true;
  for (let i = 0; i < 480; i++) step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
  c.hold = false; launch(c, speed);
  let front = 0, rear = 0, left = 0, right = 0, height = 0, n = 0;
  const k = Math.sqrt(env.gravity / 9.81);
  for (let i = 0; i < 8 / H; i++) {
    step(c, { steer: straight(c), throttle: Math.max(0, Math.min(1, 0.4 + (speed - c.speedF) * 2 / k)), brake: 0, analog: true }, { aids: true, auto: true }, H);
    if (i < 6 / H) continue;
    front += c.wheel[0].load + c.wheel[1].load; rear += c.wheel[2].load + c.wheel[3].load; height += c.pos[1]; n++;
    left += c.wheel[0].load + c.wheel[2].load; right += c.wheel[1].load + c.wheel[3].load;
  }
  return { front: front / n, rear: rear / n, left: left / n, right: right / n, H: height / n, c };
}

test('on its wheels the floor presses down where it acts, by the air: N_f a − N_r b + D H + the air\'s moment = 0', () => {
  for (const [vehicle, env, speed] of [[withKit(ELECTRIC, KIT_BUILT), EARTH, 35], [withKit(RALLY_CAR, 1), EARTH, 30], [withKit(setUpFor(ELECTRIC, TITAN.gravity), 0), TITAN, 35 * Math.sqrt(TITAN.gravity / 9.81)]] as const) {
    const r = cruise(vehicle, env, speed), what = `${vehicle.id}, the wing at ${vehicle.wing!.cl.toFixed(2)}, in ${env.id}`;
    assert.ok(Math.abs(r.c.speedF - speed) < 0.3, what + ': it holds its speed (' + r.c.speedF + ')');
    const a = air(vehicle, env, r.c.speedF, true, angleOf(r.c)), L = vehicle.a + vehicle.b, W = vehicle.mass * env.gravity + a.down;
    within(r.c.floorDown, 0.5 * env.airDensity * vehicle.floor!.clA * r.c.speedF ** 2, 0.01, what + ': the floor\'s downforce');
    within(r.front + r.rear, W, 0.003, what + ': the weight and the downforce');
    within(r.front, (W * vehicle.b - (a.drag * r.H + a.moment)) / L, 0.01, what + ': on the front axle');
  }
});

// ---- the kit's parts broken with the faces they are on (physics.ts: Damage by face, since 2026-12-18) ----

/** The air as `air` has it, on a car whose faces have lost `loss` (nose, tail, left, right, under) of what is on them,
 *  written out again: the wing's lift coefficient by what the tail left of it, and its induced drag with it; the
 *  floor's downforce less, where each part pressed: the underside's share of all of it, then of the rest the
 *  splitter's 0.3 on the nose, 0.75 m ahead of the front axle, the diffuser's 0.3 on the tail, at the rear axle, and
 *  each side's 0.2, where the floor's two halves put its downforce at its z with the other two. */
function hurtAir(v: Vehicle, env: Environment, speed: number, loss: number[], alpha: number): { moment: number; drag: number; down: number; floor: number } {
  // what is left of the wing lifts by that share of all it would at the angle: (cl − a α)(1 − loss)
  const whole = air({ ...v, wing: { ...v.wing!, cl: v.wing!.cl * (1 - loss[1]!) } }, env, speed, true, alpha * (1 - loss[1]!));
  const f = v.floor!, press = 0.5 * env.airDensity * speed * speed * f.clA, under = press * loss[4]!, rest = press - under;
  const zs = -(v.a + 0.75), zd = v.b, zm = (f.z - 0.3 * zs - 0.3 * zd) / 0.4;
  const lost = [[0.3, zs], [0.3, zd], [0.2, zm], [0.2, zm]].map(([share, z], k) => ({ force: rest * share! * loss[k]!, z: z! }));
  const all = under + lost.reduce((a, l) => a + l.force, 0);
  return { moment: whole.moment - under * f.z - lost.reduce((a, l) => a + l.force * l.z, 0), drag: whole.drag, down: whole.down - all, floor: press - all };
}

test('the floor\'s parts: the splitter, the diffuser and the two halves between them press where the whole floor does, and all of it is the underside\'s', () => {
  for (const car of VEHICLES) {
    const v = withKit(car, KIT_BUILT), f = v.floor!, parts = floorParts(v.a, v.b, f.z), four = parts.slice(0, 4);
    assert.ok(Math.abs(four.reduce((a, p) => a + p.share, 0) - 1) < 1e-12, car.id + ': all of the floor');
    assert.ok(Math.abs(four.reduce((a, p) => a + p.share * p.z, 0) - f.z) < 1e-12, car.id + ': at its z');
    assert.ok(Math.abs(four.reduce((a, p) => a + p.share * p.x, 0)) < 1e-12 && parts[2]!.x < 0 && parts[3]!.x > 0, car.id + ': the left half on the left');
    // the halves under the floor, which is as long as the wheelbase and 0.8 m more (the front-wheel-drive car's at its front axle)
    assert.ok(parts[0]!.z < -v.a && Math.abs(parts[1]!.z - v.b) < 1e-12 && parts[2]!.z > -v.a - 0.4 && parts[2]!.z < v.b + 0.4, car.id + ': the splitter ahead, the diffuser at the rear axle, the halves under the floor: ' + parts[2]!.z);
    assert.deepEqual(parts[4], { share: 1, x: 0, z: f.z });
  }
});

test('a crushed face takes away the kit\'s parts on it: on its wheels the car is pressed and turned by what is left, N_f a − N_r b + D H + the air\'s moment = 0', () => {
  const at = (loss: number): number => (loss * 0.35 + 0.05) * 0.035 * 21.6;      // the share of the bodywork for a loss: its crush over 1.32 m
  const v = withKit(ELECTRIC, KIT_BUILT), speed = 35;
  for (const [faces, what] of [[[at(1), 0, 0, 0, 0], 'the nose wrecked'], [[0, at(0.5), 0, 0, at(0.25)], 'the tail half wrecked and the underside a quarter'], [[0, 0, 0, 0, at(1)], 'the underside wrecked']] as const) {
    const r = cruise(v, EARTH, speed, [...faces]), loss = faces.map(faceLoss), a = hurtAir(v, EARTH, r.c.speedF, loss, angleOf(r.c)), L = v.a + v.b, W = v.mass * EARTH.gravity + a.down;
    assert.ok(Math.abs(r.c.speedF - speed) < 0.3, what + ': it holds its speed (' + r.c.speedF + ')');
    within(r.c.floorDown, a.floor, 0.01, what + ': the floor\'s downforce');
    within(r.c.wingDown, 0.5 * EARTH.airDensity * v.wing!.area * (v.wing!.cl - 2 * Math.PI / (1 + 2 / (WING_E * v.wing!.aspect)) * angleOf(r.c)) * (1 - loss[1]!) * r.c.speedF ** 2, 0.01, what + ': the wing\'s, as the body meets the air');
    within(r.front + r.rear, W, 0.003, what + ': the weight and the downforce');
    within(r.front, (W * v.b - (a.drag * r.H + a.moment)) / L, 0.01, what + ': on the front axle');
  }
  // the nose wrecked takes load off the front, the tail off the rear: at 35 m/s, of the electric car's
  const whole = cruise(v, EARTH, speed), nose = cruise(v, EARTH, speed, [at(1), 0, 0, 0, 0]), tail = cruise(v, EARTH, speed, [0, at(1), 0, 0, 0]);
  assert.ok(nose.front < whole.front - 100 && tail.rear < whole.rear - 300, `front ${whole.front} to ${nose.front}, rear ${whole.rear} to ${tail.rear}`);
  // a side: the wheels on that side lose what its half of the floor pressed with, and the other side as a mirror
  const left = cruise(v, EARTH, speed, [0, 0, at(1), 0, 0]), right = cruise(v, EARTH, speed, [0, 0, 0, at(1), 0]);
  assert.ok(left.left < left.right && right.right < right.left, `left ${left.left} ${left.right}, right ${right.left} ${right.right}`);
  within(left.left, right.right, 0.002, 'the left as the right');
});

test('off the ground the floor presses nothing and the wing still does; both drag', () => {
  // thrown level at 40 m/s in Earth's air with no gravity, as test/aero.test.ts throws a car with a wing
  const world: Environment = { ...EARTH, id: 'no gravity', gravity: 0 }, still: Environment = { ...world, airDensity: 0 };
  const thrown = (vehicle: Vehicle, env: Environment): Car => {
    const c = padCar(PAD, vehicle, env);
    c.pos[1] += 30; launch(c, 40);
    step(c, { steer: 0, throttle: 0, brake: 0, analog: true }, RAW, H);
    return c;
  };
  for (const vehicle of [withKit(RALLY_CAR, KIT_BUILT), withKit(ELECTRIC, 1)]) {
    const c = thrown(vehicle, world), c0 = thrown(vehicle, still), a = air(vehicle, world, 40, false);
    assert.equal(c.floorDown, 0, vehicle.id + ': the floor in the air');
    assert.ok(c.wingDown > 0, vehicle.id + ': the wing in the air');
    within((c0.speed - c.speed) / H, a.drag / vehicle.mass, 1e-3, vehicle.id + ': the deceleration');
    within(pitch(c) - pitch(c0), a.moment / vehicle.I[0] * H, 0.02, vehicle.id + ': the pitch rate after a step, nose up by the wing');
  }
});

test('the kit has its mass, 18 kg, and its parts\' moments, added once and taken away with it; a car built with none has none', () => {
  // the parts written out again (vehicle.ts: KIT_PARTS): the wing 5 kg where its lift acts, the splitter 3 kg 0.75 m
  // ahead of the front axle and 0.35 m below the centre of mass, and the floor 10 kg spread over a plate 1.5 m wide,
  // as long as the wheelbase and 0.8 m more, 0.35 m below it; its moments summed over a grid of 400 by 120 points
  const moments = (v: Vehicle): [number, number, number] => {
    const pts: [number, number, number, number][] = [[5, 0, WING_KIT.y, WING_KIT.z], [3, 0, -0.35, -(v.a + 0.75)]];
    const L = v.a + v.b + 0.8, nz = 400, nx = 120;
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) pts.push([10 / (nz * nx), ((j + 0.5) / nx - 0.5) * 1.5, -0.35, ((i + 0.5) / nz - 0.5) * L]);
    let pitch = 0, yaw = 0, roll = 0;
    for (const [m, x, y, z] of pts) { pitch += m * (y * y + z * z); yaw += m * (x * x + z * z); roll += m * (x * x + y * y); }
    return [pitch, yaw, roll];
  };
  assert.equal(KIT_MASS, 18);
  for (const car of CARS) {
    const kit = withKit(car, KIT_BUILT);
    if (car.bare) { assert.equal(kit, car, car.id + ': built with no kit'); continue; }
    assert.equal(kit.mass, car.mass + 18, car.id);
    const add = moments(car);
    for (let k = 0; k < 3; k++) within(kit.I[k]! - car.I[k]!, add[k]!, 1e-4, `${car.id}: moment ${k}`);
    // set again, the kit's mass is not added twice; off takes it away
    const again = withKit(kit, 1), off = withKit(kit, -1);
    assert.equal(again.mass, kit.mass, car.id); assert.deepEqual(again.I, kit.I, car.id); assert.equal(again.wing!.cl, withKit(car, 1).wing!.cl);
    within(off.mass, car.mass, 1e-12, car.id + ': off'); for (let k = 0; k < 3; k++) within(off.I[k]!, car.I[k]!, 1e-12, car.id + ': off');
    assert.equal(off.floor, undefined); assert.equal(off.wing, undefined);
  }
  // off on a car with none, nothing changes
  assert.equal(withKit(ELECTRIC, -1).mass, ELECTRIC.mass);
});

test('the pace takes a long corner as fast as the kit\'s downforce lets the tyres: v² κ = μ 0.86 (g + kD v²); with no kit, or no air, as before', () => {
  // a road of one radius, 3 km long, with nothing else on it
  const road = (radius: number): Road => {
    const n = Math.round(3000 / DS);
    return { n, kap: new Float32Array(n).fill(1 / radius), crests: [], startS: 0, finishS: (n - 1) * DS, def: { surface: 'tarmac' } } as unknown as Road;
  };
  for (const [car, env, radius] of [[RALLY_CAR, EARTH, 100], [setUpFor(ELECTRIC, TITAN.gravity), TITAN, 60]] as const) {
    const kit = withKit(car, KIT_BUILT), st = road(radius), w = kit.wing!, f = kit.floor!;
    const mu = car.tyres.tarmac.pace * 0.86, kD = 0.5 * env.airDensity * (f.clA + w.area * w.cl) / kit.mass, g = env.gravity;
    const bare = buildPace(st, car, env).vref, fast = buildPace(st, kit, env).vref, end = st.n - 10;
    within(bare[end]!, Math.sqrt(mu * g * radius), 1e-5, `${car.id} on ${env.id}: with no kit`);
    within(fast[end]!, Math.sqrt(mu * g / (1 / radius - mu * kD)), 1e-5, `${car.id} on ${env.id}: with the kit`);
  }
  // on the Moon the kit's air changes nothing: only its mass (KIT_MASS) does
  const moon = setUpFor(ELECTRIC, MOON.gravity), st = road(80);
  assert.deepEqual(buildPace(st, withKit(moon, 1), MOON).vref, buildPace(st, { ...moon, mass: moon.mass + KIT_MASS }, MOON).vref);
});

test('the address: with no ?wing the kit is as built, ?wing=off takes it off, and a setting is the kit\'s', () => {
  const q = (s: string) => choiceOf(new URLSearchParams(s));
  assert.equal(q('').wing, KIT_BUILT); assert.equal(q('wing=off').wing, -1); assert.equal(q('wing=0.8').wing, 0.8); assert.equal(q('wing').wing, 1);
  assert.deepEqual(paramsOf(q('wing=off')), [['wing', 'off']]); assert.deepEqual(paramsOf(q('wing=0.5')), []);
});
