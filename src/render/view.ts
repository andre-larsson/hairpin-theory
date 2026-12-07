// The picture: a stage, the car and the sky, drawn with three.js in Loose Gravel's look.

import { LinearSRGBColorSpace, Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Car } from '../sim/physics.ts';
import type { Stage } from '../sim/stage.ts';
import { vnorm } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import { createChaser, type CameraMode } from './camera.ts';
import { createCarView, type CarView } from './car-view.ts';
import { arrayTexture, createSky, createWorld, noiseTexture } from './gl.ts';
import { createStageView, type StageView } from './stage-view.ts';
import { makeTextures } from './textures.ts';
import { PLACES, lightAt } from './light.ts';

const SUN = vnorm([0.42, 0.78, 0.46]);      // 51° over the horizon
const FAR = 20000;          // metres: the land far from the road reaches 6 km past the stage (far-land.ts)
const RIDGES: [far: number, near: number] = [25000, 12000];      // how far away the sky's ridges stand, m

export interface Frame {
  car: Car;
  /** Seconds since the last frame, and seconds in all (for the wind and the clouds). */
  dt: number; time: number;
  camera: CameraMode;
  /** The brake lamps are lit. */
  brake: boolean;
  /** Put the camera straight behind the car: at a start and after a reset. */
  snap: boolean;
}
export interface View {
  /** Builds the picture of a stage and of the car that drives it, in the light of the world (`PLACES` in light.ts;
   *  under a dome, the dome's). It replaces the stage that was shown. */
  show(st: Stage, vehicle: Vehicle, world: string): void;
  draw(frame: Frame): void;
  /** Fits the picture to the size the canvas has on the page. */
  resize(): void;
}

/** Throws when the browser has no WebGL 2. */
export function createView(canvas: HTMLCanvasElement): View {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace;      // the shaders write the colours of the textures as they are
  const textures = makeTextures();
  const world = createWorld(arrayTexture(textures, Math.min(4, renderer.capabilities.getMaxAnisotropy())));
  const { sky, material: skyMaterial, geometry: skyGeometry } = createSky(noiseTexture(textures));

  const scene = new Scene(), camera = new PerspectiveCamera(62, 1, 0.3, FAR), chaser = createChaser();
  const skyMesh = new Mesh(skyGeometry, skyMaterial); skyMesh.frustumCulled = false; skyMesh.renderOrder = -1;
  scene.add(skyMesh);
  let stage: StageView | null = null, car: CarView | null = null;
  const right = new Vector3(), up = new Vector3(), back = new Vector3();

  return {
    show(st, vehicle, place) {
      if (stage) { scene.remove(stage.group); stage.dispose(); }
      if (car) { scene.remove(car.group); car.dispose(); }
      const L = lightAt(PLACES[place] ?? PLACES.earth!, SUN, { snow: st.def.surface === 'snow', dome: !!st.dome });
      world.uSun.value.fromArray(L.sunDir); world.uSunCol.value.fromArray(L.sun); world.uAmb.value.fromArray(L.sky); world.uGround.value.fromArray(L.ground);
      world.uFogCol.value.fromArray(L.horizon); world.uExt.value.fromArray(L.extinction); world.uCurv.value = L.curvature;
      sky.uHorizon.value.fromArray(L.horizon); sky.uZenith.value.fromArray(L.zenith); sky.uSunDir.value.fromArray(L.sunDir); sky.uSunR.value = L.sunRadius;
      sky.uDisc.value.fromArray(L.disc); sky.uAureole.value.fromArray(L.aureole); sky.uG.value = L.g; sky.uClouds.value = L.clouds ? 1 : 0;
      const level = [0, 1, 2].map(c => L.sun[c]! * L.sunDir[1] + L.sky[c]!);
      sky.uCloud.value.set(level[0]! * 0.8, level[1]! * 0.8, level[2]! * 0.8);      // a cloud spreads 80% of the light it gets
      // a ridge far away: the lit land, through the haze of that much air
      const ridge = (d: number): number[] => [0, 1, 2].map(c => { const k = Math.exp(-L.extinction[c]! * d); return L.ground[c]! * k + L.horizon[c]! * (1 - k); });
      sky.uRidgeFar.value.fromArray(ridge(RIDGES[0])); sky.uRidgeNear.value.fromArray(ridge(RIDGES[1]));
      stage = createStageView(st, world); car = createCarView(vehicle, world);
      scene.add(stage.group, car.group);
    },
    draw(f) {
      if (!stage || !car) return;
      chaser.follow(camera, f.car, f.camera, f.dt, f.snap);
      camera.updateMatrixWorld();
      camera.matrixWorld.extractBasis(right, up, back);
      const tan = Math.tan(camera.fov * Math.PI / 360);
      sky.uR.value.copy(right); sky.uU.value.copy(up); sky.uF.value.copy(back).negate(); sky.uTan.value.set(tan * camera.aspect, tan); sky.uTime.value = f.time;
      world.uEye.value.copy(camera.position); world.uTime.value = f.time;
      stage.update(camera.position.x, camera.position.z);
      car.update(f.car, f.brake, true);
      renderer.render(scene, camera);
    },
    resize() {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
  };
}
