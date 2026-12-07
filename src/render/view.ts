// The picture: a stage, the car and the sky, drawn with three.js in the light of the world (light.ts), with the
// sun's shadows from a depth map that follows the eye (shadow-box.ts).

import {
  DepthTexture, LessEqualCompare, LinearFilter, LinearSRGBColorSpace, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, Scene, Vector3,
  WebGLRenderTarget, WebGLRenderer,
} from 'three';
import type { Car } from '../sim/physics.ts';
import type { Stage } from '../sim/stage.ts';
import { vnorm, type Vec3 } from '../sim/util.ts';
import type { Vehicle } from '../sim/vehicle.ts';
import { createChaser, type CameraMode } from './camera.ts';
import { createCarView, type CarView } from './car-view.ts';
import { NO_SHADOW_LAYER, arrayTexture, createSky, createWorld, depthMaterial, noiseTexture } from './gl.ts';
import { shadowBox } from './shadow-box.ts';
import { createStageView, type StageView } from './stage-view.ts';
import { makeTextures } from './textures.ts';
import { PLACES, lightAt, luminance } from './light.ts';

const SUN = vnorm([0.42, 0.78, 0.46]);      // 51° over the horizon
const FAR = 20000;          // metres: the land far from the road reaches 6 km past the stage (far-land.ts)
const RIDGES: [far: number, near: number] = [25000, 12000];      // how far away the sky's ridges stand, m
// The sun's shadow map: 2048 texels a side over 220 m (11 cm a texel), its middle 70 m ahead of the eye, and deep
// enough for the tallest trees and the steepest land in it. Past its edge the shadows fade out.
const SHADOW_SIZE = 2048, SHADOW_HALF = 110, SHADOW_AHEAD = 70, SHADOW_DEPTH = 1200;
// from the sun camera's clip space (−1..1) to the map's (0..1)
const TO_MAP = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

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
  skyMesh.layers.set(NO_SHADOW_LAYER); camera.layers.enable(NO_SHADOW_LAYER);
  scene.add(skyMesh);
  // the sun's depth map, read with the hardware's comparison (four samples each, filtered)
  const depth = new DepthTexture(SHADOW_SIZE, SHADOW_SIZE);
  depth.compareFunction = LessEqualCompare; depth.minFilter = depth.magFilter = LinearFilter;
  const shadowTarget = new WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthTexture: depth, depthBuffer: true });
  const sunCamera = new OrthographicCamera(-SHADOW_HALF, SHADOW_HALF, SHADOW_HALF, -SHADOW_HALF, 0, SHADOW_DEPTH), depthOnly = depthMaterial(world);
  world.uShadow.value = depth; world.uShadowTexel.value = 2 * SHADOW_HALF / SHADOW_SIZE;
  // Cleared once now, so that the map is made with its comparison on: a shadow sampler bound to a texture that is not
  // made fails every draw, even where the shader does not read it (where the sun casts no shadow).
  renderer.setRenderTarget(shadowTarget); renderer.clear(); renderer.setRenderTarget(null);
  let sunDir: Vec3 = SUN, shadows = false;
  let stage: StageView | null = null, car: CarView | null = null;
  const right = new Vector3(), up = new Vector3(), back = new Vector3();

  return {
    show(st, vehicle, place) {
      if (stage) { scene.remove(stage.group); stage.dispose(); }
      if (car) { scene.remove(car.group); car.dispose(); }
      const L = lightAt(PLACES[place] ?? PLACES.earth!, SUN, { snow: st.def.surface === 'snow', dome: !!st.dome, bare: !st.land.plants });
      world.uSun.value.fromArray(L.sunDir); world.uSunCol.value.fromArray(L.sun); world.uAmb.value.fromArray(L.sky); world.uGround.value.fromArray(L.ground);
      world.uZenith.value.fromArray(L.zenith); world.uHorizon.value.fromArray(L.horizon);
      world.uFogCol.value.fromArray(L.horizon); world.uExt.value.fromArray(L.extinction); world.uCurv.value = L.curvature;
      sky.uHorizon.value.fromArray(L.horizon); sky.uZenith.value.fromArray(L.zenith); sky.uSunDir.value.fromArray(L.sunDir); sky.uSunR.value = L.sunRadius;
      sky.uDisc.value.fromArray(L.disc); sky.uAureole.value.fromArray(L.aureole); sky.uG.value = L.g; sky.uClouds.value = L.clouds ? 1 : 0;
      const level = [0, 1, 2].map(c => L.sun[c]! * L.sunDir[1] + L.sky[c]!);
      sky.uCloud.value.set(level[0]! * 0.8, level[1]! * 0.8, level[2]! * 0.8);      // a cloud spreads 80% of the light it gets
      // a ridge far away: the lit land, through the haze of that much air
      const ridge = (d: number): number[] => [0, 1, 2].map(c => { const k = Math.exp(-L.extinction[c]! * d); return L.ground[c]! * k + L.horizon[c]! * (1 - k); });
      sky.uRidgeFar.value.fromArray(ridge(RIDGES[0])); sky.uRidgeNear.value.fromArray(ridge(RIDGES[1]));
      // a sun that is too faint to see a shadow of casts none: Titan's, and none comes through a dome's panels
      sunDir = L.sunDir; shadows = luminance(L.sun) > 0.05; world.uShadowOn.value = 0;
      stage = createStageView(st, world); car = createCarView(vehicle, world, L.skyShare);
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
      if (shadows) {
        // the box: ahead of the eye, at the car's height
        const ax = -back.x, az = -back.z, l = Math.hypot(ax, az) || 1;
        const b = shadowBox([camera.position.x + ax / l * SHADOW_AHEAD, f.car.pos[1], camera.position.z + az / l * SHADOW_AHEAD], sunDir, SHADOW_HALF, SHADOW_DEPTH, SHADOW_SIZE);
        sunCamera.position.set(b.eye[0], b.eye[1], b.eye[2]); sunCamera.up.set(b.up[0], b.up[1], b.up[2]);
        sunCamera.lookAt(b.eye[0] + b.fwd[0], b.eye[1] + b.fwd[1], b.eye[2] + b.fwd[2]); sunCamera.updateMatrixWorld();
        scene.overrideMaterial = depthOnly;
        renderer.setRenderTarget(shadowTarget); renderer.render(scene, sunCamera);
        scene.overrideMaterial = null; renderer.setRenderTarget(null);
        world.uShadowM.value.multiplyMatrices(TO_MAP, sunCamera.projectionMatrix).multiply(sunCamera.matrixWorldInverse);
        world.uShadowOn.value = 1;
      }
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
