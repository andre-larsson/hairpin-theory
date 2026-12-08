// The car as three.js objects: the body, the brake lamps, four wheels, a soft shadow on the ground, and the cabin
// that the cockpit camera sees: its shell, the steering wheel, the dials' needles and the gear's digit. The soft
// shadow is the sky that the car hides from the ground under it, so it is as dark as the sky's share of the light:
// none on the Moon. (The sun's shadow is the depth map's.) A ghost is the body and the wheels alone, seen through.

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, Vector3, type Material } from 'three';
import { FLAT_DROP, type Seen } from '../sim/physics.ts';
import { groundAt, type Ground } from '../sim/stage.ts';
import { clamp, type Quat, type Vec3 } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import { NO_SHADOW_LAYER, meshGeometry, worldMaterial, type World } from './gl.ts';
import { PAINT_GLOSS } from './brdf.ts';
import type { MeshData } from './mesh.ts';
import {
  CG, DIALS, DIAL_SPEED, PANEL_AT, PANEL_LEAN, SEGMENTS, WHEEL_HUB, WHEEL_LEAN, buildBrakeGlow, buildCarBody, buildCockpit, buildDials, buildNeedle, buildSegments, buildSteeringWheel, buildWheel,
  gearSign, needleAngle,
} from './models.ts';
import { L } from './theme.ts';

/** The steering wheel turns this many times as far as the front wheels, and no further than this to each side, rad. */
export const STEERING_RATIO = 9, STEERING_MOST = 2.6;
/** How much of what is behind a ghost it hides. */
const GHOST_ALPHA = 0.42;

export interface CarView {
  /** The car and its shadow: add it to the scene. */
  group: Group;
  /** Puts the car where the simulation has it. `brake`: the lamps are lit. `shown`: false hides it. `cabin`: the eye
   *  is in the driver's seat. */
  update(car: Seen, brake: boolean, shown: boolean, cabin: boolean): void;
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

/** `skyShare`: the share of the light on level ground that comes from the sky, not the sun's beam. */
export function createCarView(vehicle: Vehicle, world: World, skyShare: number): CarView {
  const group = new Group(), body = new Group(), owned: (BufferGeometry | Material)[] = [];
  const keep = <T extends BufferGeometry | Material>(o: T): T => { owned.push(o); return o; };
  body.add(new Mesh(keep(meshGeometry(buildCarBody(vehicle))), keep(worldMaterial(world, { gloss: PAINT_GLOSS }))));
  const lit = (k: number): Material => keep(worldMaterial(world, { amb: new Vector3(k, k, k), sunCol: new Vector3(0, 0, 0) }));
  const glow = new Mesh(keep(meshGeometry(buildBrakeGlow())), lit(1.5));
  glow.layers.set(NO_SHADOW_LAYER); body.add(glow);
  const wheelG = keep(meshGeometry(buildWheel(vehicle))), wheelM = keep(worldMaterial(world));      // one of each, for the four wheels
  const wheels = [0, 1, 2, 3].map(() => { const w = new Mesh(wheelG, wheelM); w.rotation.order = 'YXZ'; body.add(w); return w; });
  group.add(body);

  // the cabin, drawn only from the seat: it casts no shadow of its own, and the body's shadow lies on it
  const cabin = new Group(), plain = keep(worldMaterial(world));
  const inCabin = (d: MeshData, m: Material, to: Group = cabin): Mesh => { const o = new Mesh(keep(meshGeometry(d)), m); o.layers.set(NO_SHADOW_LAYER); to.add(o); return o; };
  inCabin(buildCockpit(vehicle), plain);
  const steering = inCabin(buildSteeringWheel(), plain);
  steering.position.set(WHEEL_HUB[0], WHEEL_HUB[1] - CG, WHEEL_HUB[2]); steering.rotation.order = 'XYZ';
  // the instruments are lit by themselves, so that they read at night
  const panel = new Group(), dialM = lit(0.9), electric = vehicle.powertrain === 'electric';
  const revsMost = electric ? Math.max(vehicle.front?.maxRpm ?? 0, vehicle.rear?.maxRpm ?? 0) : vehicle.redline / 0.9;
  panel.position.set(PANEL_AT[0], PANEL_AT[1] - CG, PANEL_AT[2]); panel.rotation.x = -PANEL_LEAN;
  inCabin(buildDials(electric ? 2 : 0.9), dialM, panel);
  const needles = DIALS.map(x => { const n = inCabin(buildNeedle(), dialM, panel); n.position.x = x; return n; });
  const segments = buildSegments().map(d => inCabin(d, dialM, panel));
  cabin.add(panel); cabin.visible = false; body.add(cabin);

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
  return {
    group,
    update(car, brake, shown, inside) {
      group.visible = shown;
      if (!shown) return;
      const sp = car.spec;
      body.position.set(car.pos[0], car.pos[1], car.pos[2]); body.quaternion.set(car.q[0], car.q[1], car.q[2], car.q[3]);
      glow.visible = brake;
      car.wheel.forEach((w, i) => {
        const m = wheels[i]!;
        m.position.set(w.lx, sp.top - (w.free - w.comp), w.lz);
        m.rotation.set(-w.angle, w.front ? -car.steerAngle : -car.parts.rearToe[i - 2]!, 0);
        // a flat tyre: the wheel on its rim, as much smaller as its corner sits lower
        const r = 1 - FLAT_DROP * car.parts.flat[i]! / sp.R;
        m.scale.set(1, r, r);
      });
      cabin.visible = inside;
      if (inside) {
        // the wheel faces the driver, so a turn to the right is clockwise to the eye: against its own axis
        steering.rotation.set(-WHEEL_LEAN, 0, -clamp(car.steerAngle * STEERING_RATIO, -STEERING_MOST, STEERING_MOST));
        needles[0]!.rotation.z = needleAngle(Math.abs(car.rpm) / revsMost);
        needles[1]!.rotation.z = needleAngle(Math.abs(car.speedF) / DIAL_SPEED);
        const on = SEGMENTS[gearSign(car.gear, electric)] ?? '';
        segments.forEach((s, i) => { s.visible = on.includes('abcdefg'[i]!); });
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
    dispose() { for (const o of owned) o.dispose(); },
  };
}

/** The best run's car, seen through: its body and its wheels as they hang at rest, with no shadow. */
export function createGhostView(vehicle: Vehicle, world: World): GhostView {
  const group = new Group(), owned: (BufferGeometry | Material)[] = [];
  const keep = <T extends BufferGeometry | Material>(o: T): T => { owned.push(o); return o; };
  const through = keep(worldMaterial(world, { blend: true }));
  const part = (d: MeshData): Mesh => { const m = new Mesh(keep(meshGeometry(seenThrough(d, GHOST_ALPHA))), through); m.layers.set(NO_SHADOW_LAYER); m.renderOrder = 4; group.add(m); return m; };
  part(buildCarBody(vehicle));
  const wheel = buildWheel(vehicle), wheels = [0, 1, 2, 3].map(() => part(wheel));
  group.visible = false;
  return {
    group,
    update(at, like) {
      group.visible = !!at;
      if (!at) return;
      group.position.set(at.pos[0], at.pos[1], at.pos[2]); group.quaternion.set(at.q[0], at.q[1], at.q[2], at.q[3]);
      like.wheel.forEach((w, i) => wheels[i]!.position.set(w.lx, like.spec.top - (w.free - w.rest), w.lz));
    },
    dispose() { for (const o of owned) o.dispose(); },
  };
}
