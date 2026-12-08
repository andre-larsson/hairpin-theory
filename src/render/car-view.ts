// The car as three.js objects: the body, the brake lamps, four wheels, and a soft shadow on the ground. From
// drawCar and carShadow in Loose Gravel's 09-render.js. The soft shadow is the sky that the car hides from the ground
// under it, so it is as dark as the sky's share of the light: none on the Moon. (The sun's shadow is the depth map's.)

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh, Vector3, type Material } from 'three';
import { FLAT_DROP, type Car } from '../sim/physics.ts';
import { groundAt, type Ground } from '../sim/stage.ts';
import { clamp } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import { NO_SHADOW_LAYER, meshGeometry, worldMaterial, type World } from './gl.ts';
import { PAINT_GLOSS } from './brdf.ts';
import { buildBrakeGlow, buildCarBody, buildWheel } from './models.ts';
import { L } from './theme.ts';

export interface CarView {
  /** The car and its shadow: add it to the scene. */
  group: Group;
  /** Puts the car where the simulation has it. `brake`: the lamps are lit. `shown`: false hides it. */
  update(car: Car, brake: boolean, shown: boolean): void;
  /** Frees what the car holds on the graphics card. */
  dispose(): void;
}

/** `skyShare`: the share of the light on level ground that comes from the sky, not the sun's beam. */
export function createCarView(vehicle: Vehicle, world: World, skyShare: number): CarView {
  const group = new Group(), body = new Group(), owned: (BufferGeometry | Material)[] = [];
  const keep = <T extends BufferGeometry | Material>(o: T): T => { owned.push(o); return o; };
  body.add(new Mesh(keep(meshGeometry(buildCarBody(vehicle))), keep(worldMaterial(world, { gloss: PAINT_GLOSS }))));
  const glow = new Mesh(keep(meshGeometry(buildBrakeGlow())), keep(worldMaterial(world, { amb: new Vector3(1.5, 1.5, 1.5), sunCol: new Vector3(0, 0, 0) })));
  glow.layers.set(NO_SHADOW_LAYER); body.add(glow);
  const wheelG = keep(meshGeometry(buildWheel(vehicle))), wheelM = keep(worldMaterial(world));      // one of each, for the four wheels
  const wheels = [0, 1, 2, 3].map(() => { const w = new Mesh(wheelG, wheelM); w.rotation.order = 'YXZ'; body.add(w); return w; });
  group.add(body);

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
    update(car, brake, shown) {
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
