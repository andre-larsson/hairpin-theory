// The car as three.js objects: the body, the brake lamps, the wiper, four wheels, a soft shadow on the ground, and the
// cabin that the cockpit camera sees: its shell, the steering wheel, the dials' needles and the gear's digit, its glass
// and the drops of rain on the screen. The soft shadow is the sky that the car hides from the ground under it, so it is
// as dark as the sky's share of the light: none on the Moon. (The sun's shadow is the depth map's.) The wiper sweeps in
// the rain and is parked when it is dry (glass.ts). A ghost is the body, the parked wiper and the wheels alone, seen
// through. What each car's body is and what moves on it is in car-body.ts: the fan car's rotors turn, a rover's arms,
// springs and fenders follow its wheels, and the Moon rover, which is open, has no glass, no wiper and no shell, and
// shows its crew, its steering wheel and its dials from outside too.

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Matrix4, Mesh, Vector3, type Material, type Object3D } from 'three';
import { FLAT_DROP, type Dent, type Seen } from '../sim/physics.ts';
import { groundAt, type Ground } from '../sim/stage.ts';
import { TAU, clamp, type Quat, type Vec3 } from '../sim/util.ts';
import type { TyreMaterial, Vehicle } from '../sim/vehicle.ts';
import { NO_SHADOW_LAYER, dropGeometry, dropMaterial, glassMaterial, meshGeometry, worldMaterial, type World } from './gl.ts';
import { PAINT_GLOSS } from './brdf.ts';
import { OUTER, SCREEN, WIPER, dropQuads, onScreen, wiperAngle } from './glass.ts';
import {
  ARM_AT, FANS, FAN_TURN, SPRING_AT, tyreHalf, buildArm, buildBrakeGlow, buildCarBody, buildCrew, buildFan, buildFender, buildStrut, buildWheel, exhaustOf, isOpen, onArms,
} from './car-body.ts';
import { MeshB, type MeshData } from './mesh.ts';
import {
  CG, DIALS, DIAL_SPEED, FLAME, PANEL_AT, PANEL_LEAN, SEGMENTS, WHEEL_HUB, WHEEL_LEAN, buildFlame, flameSize, buildCockpit, buildDials, buildGlass, buildNeedle, buildSegments, buildSteeringWheel,
  buildWiper, gearSign, needleAngle,
} from './models.ts';
import { L } from './theme.ts';
import { FLAT_SEGMENTS, cracks, crush, dress, flatten, fold, pressWith, subdivide, type Press } from './dents.ts';

/** How wide a crack in the screen is drawn, m (chosen: a few pixels from the seat). */
const CRACK_WIDTH = 0.0015;
/** How far the steering wheel turns to each side with the steering full over, rad: it is drawn from the steering as
 *  the driver asks for it (`Seen.steer`, the stick or the keys after their smoothing), not from the front wheels,
 *  whose angle has the steering aid's correction in it and less lock at speed (docs/PLAN.md, 8). Chosen: as far as
 *  it turned at most before 2026-12-14, when it turned 9 times the front wheels' angle up to this. */
export const STEERING_TURN = 2.6;
/** How much of what is behind a ghost it hides. */
const GHOST_ALPHA = 0.42;
/** The most drops drawn on the screen at once. */
const MOST_DROPS = 1000;
/** The drops stand this far out of the body's own pane, on the glass's outside, m (chosen: clear of it). */
const DROP_LIFT = 0.002;

export interface CarView {
  /** The car and its shadow: add it to the scene. */
  group: Group;
  /** Puts the car where the simulation has it. `brake`: the lamps are lit. `shown`: false hides it. `cabin`: the eye
   *  is in the driver's seat. `time`: seconds in all, for the wiper, the drops and the flame. `bang`: the strength of
   *  an anti-lag bang in this frame (game/bangs.ts), 0 for none: a flame at the exhaust. */
  update(car: Seen, brake: boolean, shown: boolean, cabin: boolean, time: number, bang?: number): void;
  /** Frees what the car holds on the graphics card. */
  dispose(): void;
}
export interface GhostView {
  group: Group;
  /** Puts the ghost at a place; null hides it. `like` is a car of its vehicle, for where its wheels hang. */
  update(at: { pos: Vec3; q: Quat } | null, like: Seen): void;
  dispose(): void;
}

/** The mesh with every vertex let through by `alpha`. */
function seenThrough(d: MeshData, alpha: number): MeshData {
  const verts = d.verts.slice();
  for (let i = 0; i < d.nv; i++) verts[i * 32 + 27] = alpha * 255;
  return { ...d, verts };
}

/** A holder for the wiper, at its pivot on the screen, with the screen's axes: x across, y up the glass, z into the
 *  car. The wiper in it turns about z. */
function wiperHolder(wiper: Object3D): Group {
  const holder = new Group(), at = onScreen(WIPER.at[0], WIPER.at[1], OUTER), v = (p: Vec3): Vector3 => new Vector3(p[0], p[1], p[2]);
  holder.position.set(at[0], at[1] - CG, at[2]);
  holder.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(v(SCREEN.across), v(SCREEN.up), v(SCREEN.out).negate()));
  holder.add(wiper);
  return holder;
}

/** What hangs between a rover's frame and its wheels, made by `part`: an arm, a spring and a fender for each. `place`
 *  puts wheel i's with its hub at x, y, z of the body and turned by `steer`. Nothing for a car whose wheels are under it. */
function wheelGear(vehicle: Vehicle, part: (d: MeshData) => Mesh): (i: number, x: number, y: number, z: number, steer: number) => void {
  if (!onArms(vehicle)) return () => {};
  const four = (d: MeshData): Mesh[] => { const first = part(d); return [first, ...[1, 2, 3].map(() => { const m = first.clone(); first.parent!.add(m); return m; })]; };
  const arms = four(buildArm()), struts = four(buildStrut()), fenders = four(buildFender(vehicle));
  const reach = (m: Mesh, from: readonly [number, number], x: number, y: number, z: number): void => {
    const side = Math.sign(x), dx = x - side * from[0], dy = y - (from[1] - CG);
    m.position.set(side * from[0], from[1] - CG, z); m.rotation.z = Math.atan2(dy, dx); m.scale.x = Math.hypot(dx, dy);
  };
  return (i, x, y, z, steer) => {
    const inner = x - Math.sign(x) * 0.1;      // to the hub's inside
    reach(arms[i]!, ARM_AT, inner, y, z); reach(struts[i]!, SPRING_AT, inner, y + 0.03, z);
    fenders[i]!.position.set(x, y, z); fenders[i]!.rotation.y = steer;
  };
}

/** What lays the blows on the bodywork (physics.ts: Dent) on the body's mesh `shell` and its brake lamps' `glow`
 *  (dents.ts): given the car's list of blows each frame, it does nothing while the list is the one it last laid. A
 *  whole car keeps its body's own mesh; at the first blow the body is cut (subdivide) into a mesh of its own, and a
 *  list that only adds blows to the last is pressed onto the body as it was, the rest from the whole body again. */
function denter(shell: Mesh, glow: Mesh, plain: MeshData, keep: <T extends BufferGeometry>(o: T) => T): (dents: readonly Dent[]) => void {
  const whole = shell.geometry, glowBase = (glow.geometry.getAttribute('position').array as Float32Array).slice();
  let shown: readonly Dent[] = [], cut: { geo: BufferGeometry; base: Float32Array; pressed: Float32Array; nrm: Int8Array; col: Uint8Array; presses: Press[] } | null = null;
  return dents => {
    if (dents === shown) return;
    const glowAt = glow.geometry.getAttribute('position'), gp = glowAt.array as Float32Array;
    if (!dents.length) { shell.geometry = whole; gp.set(glowBase); glowAt.needsUpdate = true; shown = dents; return; }
    if (!cut) {
      const geo = keep(meshGeometry(subdivide(plain))), base = (geo.getAttribute('position').array as Float32Array).slice();
      cut = { geo, base, pressed: base.slice(), nrm: (geo.getAttribute('normal').array as Int8Array).slice(), col: (geo.getAttribute('color').array as Uint8Array).slice(), presses: [] };
    }
    const more = shell.geometry === cut.geo && shown.length > 0 && dents.length > shown.length && shown.every((d, i) => dents[i] === d);
    if (!more) { cut.pressed.set(cut.base); cut.presses = []; }
    cut.presses.push(...crush(cut.pressed, more ? dents.slice(shown.length) : dents));
    const g = cut.geo, at = g.getAttribute('position'), pos = at.array as Float32Array;
    pos.set(cut.pressed);
    dress(pos, fold(cut.base, pos), cut.nrm, cut.col, g.getAttribute('normal').array as Int8Array, g.getAttribute('color').array as Uint8Array);
    at.needsUpdate = true; g.getAttribute('normal').needsUpdate = true; g.getAttribute('color').needsUpdate = true; g.computeBoundingSphere();
    gp.set(glowBase); pressWith(gp, cut.presses); fold(glowBase, gp); glowAt.needsUpdate = true;
    shell.geometry = g; shown = dents;
  };
}

/** `skyShare`: the share of the light on level ground that comes from the sky, not the sun's beam. `rain`: it rains
 *  on the car, so the wiper sweeps and drops stand on the screen. */
export function createCarView(vehicle: Vehicle, world: World, skyShare: number, rain: boolean, tyres: TyreMaterial['id'] = 'rubber'): CarView {
  const group = new Group(), body = new Group(), owned: (BufferGeometry | Material)[] = [];
  const keep = <T extends BufferGeometry | Material>(o: T): T => { owned.push(o); return o; };
  const bodyData = buildCarBody(vehicle), shell = new Mesh(keep(meshGeometry(bodyData)), keep(worldMaterial(world, { gloss: PAINT_GLOSS })));
  body.add(shell);
  const lit = (k: number, dry = false): Material => keep(worldMaterial(world, { amb: new Vector3(k, k, k), sunCol: new Vector3(0, 0, 0), dry }));
  const glow = new Mesh(keep(meshGeometry(buildBrakeGlow(vehicle))), lit(1.5));
  glow.layers.set(NO_SHADOW_LAYER); body.add(glow);
  const dent = denter(shell, glow, bodyData, keep);
  const open = isOpen(vehicle), pipe = exhaustOf(vehicle);
  // anti-lag's flame at the pipe, lit by itself and laid over what is behind it
  const flame = new Mesh(keep(meshGeometry(buildFlame())), keep(worldMaterial(world, { amb: new Vector3(2.5, 2.5, 2.5), sunCol: new Vector3(0, 0, 0), blend: true })));
  flame.layers.set(NO_SHADOW_LAYER); if (pipe) flame.position.set(pipe[0], pipe[1] - CG, pipe[2]); flame.visible = false; body.add(flame);
  let bangAt = -1e9, bangPower = 0;
  const wheelG = keep(meshGeometry(buildWheel(vehicle, tyres))), wheelM = keep(worldMaterial(world));      // one of each, for the four wheels
  const wheels = [0, 1, 2, 3].map(() => { const w = new Mesh(wheelG, wheelM); w.rotation.order = 'YXZ'; body.add(w); return w; });
  // a flat tyre's wheel: a mesh of its own, flattened where it meets the ground as it turns (dents.ts: flatten)
  const flatData = buildWheel(vehicle, tyres, FLAT_SEGMENTS), flats: (BufferGeometry | null)[] = [null, null, null, null];
  let flatBase: Float32Array | null = null;
  const flatFor = (i: number): BufferGeometry => {
    let g = flats[i];
    if (!g) { g = flats[i] = keep(meshGeometry(flatData)); flatBase ??= (g.getAttribute('position').array as Float32Array).slice(); }
    return g;
  };
  const onBody = (d: MeshData): Mesh => { const m = new Mesh(keep(meshGeometry(d)), wheelM); body.add(m); return m; };
  const gear = wheelGear(vehicle, onBody);
  const rotorG = vehicle.fan ? keep(meshGeometry(buildFan())) : null;
  const rotors = rotorG ? FANS.map(at => { const m = new Mesh(rotorG, wheelM); m.position.set(at[0], at[1] - CG, at[2]); body.add(m); return m; }) : [];
  const crew = open ? onBody(buildCrew()) : null;
  const wiper = new Mesh(keep(meshGeometry(buildWiper())), wheelM);
  wiper.rotation.z = WIPER.park; if (!open) body.add(wiperHolder(wiper));
  group.add(body);

  // the cabin, drawn only from the seat: it casts no shadow of its own, and it is lit by the sky alone. Until
  // 2026-12-14 the sun's beam lit it where the sun's map put no shadow of the body on it, and its faces lie a few cm
  // inside the body's, against texels of 11 cm, so the shadow came and went in stripes over them as the car moved
  // (docs/PLAN.md, 2). The rain does not reach it, so it is never wet: before, the land's wet made what faced up darker
  // and glossy by how far it faced up in the world, which changed as the car pitched and rolled
  const cabin = new Group(), plain = keep(worldMaterial(world, { dry: true, sunCol: new Vector3(0, 0, 0) }));
  const inCabin = (d: MeshData, m: Material, to: Group = cabin): Mesh => { const o = new Mesh(keep(meshGeometry(d)), m); o.layers.set(NO_SHADOW_LAYER); to.add(o); return o; };
  if (!open) inCabin(buildCockpit(vehicle), plain);
  const steering = inCabin(buildSteeringWheel(), open ? wheelM : plain);      // in the open the sun lights it
  steering.position.set(WHEEL_HUB[0], WHEEL_HUB[1] - CG, WHEEL_HUB[2]); steering.rotation.order = 'XYZ';
  // the instruments are lit by themselves, so that they read at night
  const panel = new Group(), dialM = lit(0.9, true), electric = vehicle.powertrain === 'electric';
  const revsMost = electric ? Math.max(vehicle.front?.maxRpm ?? 0, vehicle.rear?.maxRpm ?? 0) : vehicle.redline / 0.9;
  panel.position.set(PANEL_AT[0], PANEL_AT[1] - CG, PANEL_AT[2]); panel.rotation.x = -PANEL_LEAN;
  inCabin(buildDials(electric ? 2 : 0.9), dialM, panel);
  const needles = DIALS.map(x => { const n = inCabin(buildNeedle(), dialM, panel); n.position.x = x; return n; });
  const segments = buildSegments().map(d => inCabin(d, dialM, panel));
  cabin.add(panel);
  // the glass, over everything else: what it lets through, then what it adds (gl.ts: glassMaterial); and before it the
  // drops on the screen's outside, in the rain
  const glassG = keep(meshGeometry(buildGlass())), toCar = new Matrix4(), lift = new Matrix4().makeTranslation(0, CG, 0);
  if (!open) (['through', 'added'] as const).forEach((pass, i) => {
    const m = new Mesh(glassG, keep(glassMaterial(world, pass, toCar)));
    m.layers.set(NO_SHADOW_LAYER); m.renderOrder = 10 + i; cabin.add(m);
  });
  const dropAt = new Float32Array(MOST_DROPS * 12), drops = new Float32Array(MOST_DROPS * 3), dropG = keep(dropGeometry(dropAt));
  const dropMesh = new Mesh(dropG, keep(dropMaterial(world)));
  dropMesh.layers.set(NO_SHADOW_LAYER); dropMesh.renderOrder = 9; dropMesh.frustumCulled = false; dropMesh.visible = rain && !open; cabin.add(dropMesh);
  cabin.visible = open; body.add(cabin);
  // the screen's cracks, from the seat (dents.ts: cracks): thin lines in the glass, lit by the light they scatter, over
  // the glass and the drops; laid again when the blows change
  const crackM = keep(worldMaterial(world, { amb: new Vector3(1.1, 1.1, 1.1), sunCol: new Vector3(0, 0, 0), dry: true, blend: true }));
  let crackMesh: Mesh | null = null, crackedBy: readonly Dent[] = [];
  const crack = (dents: readonly Dent[]): void => {
    if (dents === crackedBy || open) return;
    crackedBy = dents;
    if (crackMesh) { cabin.remove(crackMesh); crackMesh.geometry.dispose(); crackMesh = null; }
    const lines = cracks(dents);
    if (!lines.length) return;
    const mb = new MeshB(), half = CRACK_WIDTH / 2, inside = -0.001, at = (x: number, w: number): Vec3 => { const p = onScreen(x, w, inside); return [p[0], p[1] - CG, p[2]]; };
    mb.layer = L.WHITE; mb.col = [0.9, 0.92, 0.95]; mb.alpha = 0.6;
    for (let i = 0; i < lines.length; i += 4) {
      const x0 = lines[i]!, w0 = lines[i + 1]!, x1 = lines[i + 2]!, w1 = lines[i + 3]!, l = Math.hypot(x1 - x0, w1 - w0) || 1, px = -(w1 - w0) / l * half, pw = (x1 - x0) / l * half;
      mb.quad(at(x0 - px, w0 - pw), at(x1 - px, w1 - pw), at(x1 + px, w1 + pw), at(x0 + px, w0 + pw));
    }
    crackMesh = new Mesh(meshGeometry(mb.data()), crackM);
    crackMesh.layers.set(NO_SHADOW_LAYER); crackMesh.renderOrder = 12; crackMesh.frustumCulled = false; cabin.add(crackMesh);
  };

  // the shadow: nine points laid on the ground, darker the nearer the car is to it
  const sg = keep(new BufferGeometry()), pos = new Float32Array(27), col = new Uint8Array(36), uv = new Float32Array(18), nrm = new Int8Array(27), misc = new Uint8Array(36), idx: number[] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const k = j * 3 + i; uv[k * 2] = i / 2; uv[k * 2 + 1] = j / 2; nrm[k * 3 + 1] = 127; misc[k * 4] = L.SHADOW; misc[k * 4 + 1] = L.SHADOW; }
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; idx.push(a, a + 3, a + 4, a, a + 4, a + 1); }
  const posA = new BufferAttribute(pos, 3), colA = new BufferAttribute(col, 4, true);
  posA.setUsage(DynamicDrawUsage); colA.setUsage(DynamicDrawUsage);
  sg.setAttribute('position', posA); sg.setAttribute('color', colA); sg.setAttribute('uv', new BufferAttribute(uv, 2));
  sg.setAttribute('normal', new BufferAttribute(nrm, 3, true)); sg.setAttribute('misc', new BufferAttribute(misc, 4, false)); sg.setIndex(idx);
  const sm = keep(worldMaterial(world, { blend: true })); sm.polygonOffset = true; sm.polygonOffsetFactor = -2; sm.polygonOffsetUnits = -2;
  const shadow = new Mesh(sg, sm); shadow.frustumCulled = false; shadow.renderOrder = 1; shadow.layers.set(NO_SHADOW_LAYER);
  group.add(shadow);

  const g = {} as Ground;
  let fanAngle = 0, fanTime = 0;
  return {
    group,
    update(car, brake, shown, inside, time, bang = 0) {
      group.visible = shown;
      if (!shown) return;
      const sp = car.spec;
      dent(car.parts.dents); crack(car.parts.dents);
      body.position.set(car.pos[0], car.pos[1], car.pos[2]); body.quaternion.set(car.q[0], car.q[1], car.q[2], car.q[3]);
      glow.visible = brake;
      if (bang > 0) { bangAt = time; bangPower = bang; }
      const fire = flameSize(time - bangAt, bangPower);
      flame.visible = fire > 0 && !!pipe;
      if (fire > 0) flame.scale.set(FLAME.wide * (0.5 + 0.5 * fire), FLAME.wide * (0.5 + 0.5 * fire), FLAME.long * fire);
      if (rain) wiper.rotation.z = wiperAngle(time);
      // the rotors turn as fast as the fans do (physics.ts: fanSpin), slowed as FAN_TURN says, against each other
      if (rotors.length) { fanAngle = (fanAngle + Math.max(0, Math.min(1, time - fanTime)) * FAN_TURN * car.fanSpin) % TAU; fanTime = time; }
      for (const [i, m] of rotors.entries()) m.rotation.z = (i ? 1 : -1) * fanAngle;
      if (crew) crew.visible = !inside;
      car.wheel.forEach((w, i) => {
        const m = wheels[i]!;
        m.position.set(w.lx, sp.top - (w.free - w.comp), w.lz);
        const turn = w.front ? -car.steerAngle : -car.parts.rearToe[i - 2]!;
        m.rotation.set(-w.angle, turn, 0);
        gear(i, w.lx, m.position.y, w.lz, turn);
        // a flat tyre: the wheel on its rim, its tread flat on the ground and its sidewalls bulging there
        if (car.parts.flat[i]! > 0) {
          const g = flatFor(i), at = g.getAttribute('position');
          flatten(flatBase!, w.angle, sp.R, FLAT_DROP * car.parts.flat[i]!, tyreHalf(vehicle), at.array as Float32Array);
          at.needsUpdate = true; m.geometry = g;
        } else m.geometry = wheelG;
      });
      cabin.visible = inside || open;
      if (cabin.visible) {
        // the wheel faces the driver, so a turn to the right is clockwise to the eye: against its own axis
        steering.rotation.set(-WHEEL_LEAN, 0, -clamp(car.steer, -1, 1) * STEERING_TURN);
        needles[0]!.rotation.z = needleAngle(Math.abs(car.rpm) / revsMost);
        needles[1]!.rotation.z = needleAngle(Math.abs(car.speedF) / DIAL_SPEED);
        const on = SEGMENTS[gearSign(car.gear, electric)] ?? '';
        segments.forEach((s, i) => { s.visible = on.includes('abcdefg'[i]!); });
        body.updateMatrix(); toCar.copy(body.matrix).invert().premultiply(lift);      // the group stands at the world's origin
        if (rain && !open) {
          // each drop a square on the glass's outside, as wide as the drop (glass.ts)
          const n = dropQuads(time, drops, OUTER + DROP_LIFT, CG, dropAt);
          dropG.setDrawRange(0, n * 6); dropG.getAttribute('position').needsUpdate = true;
        }
      }
      let dark = 0, ok = true;
      for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3; i++) {
        const lx = (i - 1) * 1.25, lz = (j - 1) * 2.45, k = j * 3 + i;
        const x = car.pos[0] + car.right[0] * lx - car.fwd[0] * lz, z = car.pos[2] + car.right[2] * lx - car.fwd[2] * lz;
        const h = groundAt(car.st, x, z, car.hint, g).h;
        if (h !== h) { ok = false; break; }
        if (!k) dark = clamp(1 - (car.pos[1] - h - 0.5) / 4, 0, 1) * skyShare;
        pos[k * 3] = x; pos[k * 3 + 1] = h + 0.05; pos[k * 3 + 2] = z; col[k * 4 + 3] = dark * 255;
      }
      shadow.visible = ok;
      posA.needsUpdate = true; colA.needsUpdate = true;
    },
    dispose() { for (const o of owned) o.dispose(); crackMesh?.geometry.dispose(); },
  };
}

/** The best run's car, seen through: its body and its wheels as they hang at rest, with no shadow. */
export function createGhostView(vehicle: Vehicle, world: World, tyres: TyreMaterial['id'] = 'rubber'): GhostView {
  const group = new Group(), owned: (BufferGeometry | Material)[] = [];
  const keep = <T extends BufferGeometry | Material>(o: T): T => { owned.push(o); return o; };
  const through = keep(worldMaterial(world, { blend: true }));
  const part = (d: MeshData): Mesh => { const m = new Mesh(keep(meshGeometry(seenThrough(d, GHOST_ALPHA))), through); m.layers.set(NO_SHADOW_LAYER); m.renderOrder = 4; group.add(m); return m; };
  part(buildCarBody(vehicle));
  if (isOpen(vehicle)) part(buildCrew());
  else { const wiper = part(buildWiper()); wiper.rotation.z = WIPER.park; group.add(wiperHolder(wiper)); }
  if (vehicle.fan) for (const at of FANS) part(buildFan()).position.set(at[0], at[1] - CG, at[2]);
  const gear = wheelGear(vehicle, part);
  const wheel = buildWheel(vehicle, tyres), wheels = [0, 1, 2, 3].map(() => part(wheel));
  group.visible = false;
  return {
    group,
    update(at, like) {
      group.visible = !!at;
      if (!at) return;
      group.position.set(at.pos[0], at.pos[1], at.pos[2]); group.quaternion.set(at.q[0], at.q[1], at.q[2], at.q[3]);
      like.wheel.forEach((w, i) => { const y = like.spec.top - (w.free - w.rest); wheels[i]!.position.set(w.lx, y, w.lz); gear(i, w.lx, y, w.lz, 0); });
    },
    dispose() { for (const o of owned) o.dispose(); },
  };
}
