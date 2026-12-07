// The cameras that follow the car. From cameraDrive in Loose Gravel's 09-render.js. The cockpit is not ported yet.

import type { PerspectiveCamera } from 'three';
import type { Car } from '../sim/physics.ts';
import { groundAt, type Ground } from '../sim/stage.ts';
import { TAU, clamp, vadd, vnorm, vscale, type Vec3 } from '../sim/util.ts';
import { CG } from './models.ts';

export const CAMERAS = ['chase', 'bonnet'] as const;
export type CameraMode = typeof CAMERAS[number];

export interface Chaser {
  /** Moves the camera for this frame. `snap` puts it straight behind the car, as at a start or after a reset. */
  follow(camera: PerspectiveCamera, car: Car, mode: CameraMode, dt: number, snap: boolean): void;
}

function angDiff(a: number, b: number): number { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

export function createChaser(): Chaser {
  const g = {} as Ground;
  let yaw = 0, h = 0, last: CameraMode | '' = '';
  return {
    follow(camera, car, mode, dt, snap) {
      const P = car.pos;
      let eye: Vec3, at: Vec3, up: Vec3 = [0, 1, 0], fov: number, near: number;
      if (mode === 'chase') {
        const hd = Math.atan2(car.fwd[0], -car.fwd[2]);
        let target = hd;
        if (car.speedF > 6) target = hd + clamp(angDiff(Math.atan2(car.vel[0], -car.vel[2]), hd), -0.6, 0.6) * 0.4;
        if (snap || last !== mode) { yaw = target; h = P[1] + 2.0; }
        yaw += angDiff(target, yaw) * Math.min(1, dt * 7);
        const dx = Math.sin(yaw), dz = -Math.cos(yaw), dist = 5.3 + Math.min(1.4, car.speed * 0.03);
        h += (P[1] + 2.0 - h) * Math.min(1, dt * 9);
        const ex = P[0] - dx * dist, ez = P[2] - dz * dist, gh = groundAt(car.st, ex, ez, car.hint, g).h;
        eye = [ex, Math.max(h, (gh === gh ? gh : -1e9) + 0.7), ez];
        at = [P[0] + dx * 5, P[1] + 0.7, P[2] + dz * 5];
        fov = 60 + Math.min(12, car.speed * 0.2); near = 0.3;
      } else {
        const l: Vec3 = [0, 1.1 - CG, -1.0], down = 0.9;
        eye = [P[0] + car.right[0] * l[0] + car.up[0] * l[1] - car.fwd[0] * l[2], P[1] + car.right[1] * l[0] + car.up[1] * l[1] - car.fwd[1] * l[2], P[2] + car.right[2] * l[0] + car.up[2] * l[1] - car.fwd[2] * l[2]];
        at = [eye[0] + car.fwd[0] * 10 - car.up[0] * down, eye[1] + car.fwd[1] * 10 - car.up[1] * down, eye[2] + car.fwd[2] * 10 - car.up[2] * down];
        up = vnorm(vadd(vscale(car.up, 0.7), [0, 0.3, 0]));
        fov = 64; near = 0.2;
      }
      last = mode;
      camera.position.set(eye[0], eye[1], eye[2]); camera.up.set(up[0], up[1], up[2]); camera.lookAt(at[0], at[1], at[2]);
      if (camera.fov !== fov || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
    },
  };
}
